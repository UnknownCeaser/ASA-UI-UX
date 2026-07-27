export type V7LayoutAlignmentFindingKind =
  | "column-baseline-desync"
  | "heading-body-gap"
  | "element-element-overlap";

export interface V7LayoutAlignmentRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface V7LayoutAlignmentFinding {
  kind: V7LayoutAlignmentFindingKind;
  container: string;
  owner: string;
  other?: string;
  actual: number;
  expected: number;
  delta: number;
  ownerRect: V7LayoutAlignmentRect;
  otherRect?: V7LayoutAlignmentRect;
}

export interface V7LayoutAlignmentReport {
  schemaVersion: 1;
  root: string;
  containerCount: number;
  overlapContainerCount: number;
  sequenceCount: number;
  findings: readonly V7LayoutAlignmentFinding[];
}

export interface V7LayoutAlignmentOptions {
  rootSelector?: string;
  tolerance?: number;
  maximumFindings?: number;
}

/**
 * Checks governed multi-column and heading/body flow invariants independently from glyph overlap.
 * Deliberately expressive grids must opt in through data-asa-alignment-grid; ArticleBody remains a
 * built-in governed target for documents produced before that attribute was introduced.
 */
export function inspectV7LayoutAlignment(options: V7LayoutAlignmentOptions = {}): V7LayoutAlignmentReport {
  const rootSelector = options.rootSelector ?? ".asa-v7-page";
  const tolerance = Math.max(0, options.tolerance ?? 4);
  const maximumFindings = Math.max(1, Math.floor(options.maximumFindings ?? 100));
  const root = document.querySelector<HTMLElement>(rootSelector);
  if (!root) return {
    schemaVersion: 1,
    root: rootSelector,
    containerCount: 0,
    overlapContainerCount: 0,
    sequenceCount: 0,
    findings: [],
  };

  type Rect = V7LayoutAlignmentRect;
  const rounded = (value: number): number => Math.round(value * 10) / 10;
  const rectangle = (value: DOMRect): Rect => ({
    left: rounded(value.left),
    top: rounded(value.top),
    right: rounded(value.right),
    bottom: rounded(value.bottom),
    width: rounded(value.width),
    height: rounded(value.height),
  });
  const visible = (element: HTMLElement): boolean => {
    const style = getComputedStyle(element);
    const box = element.getBoundingClientRect();
    return style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) > 0 && box.width > 0 && box.height > 0;
  };
  const identity = (element: HTMLElement): string => {
    const node = element.closest<HTMLElement>("[data-asa-node]");
    const prefix = node?.dataset.asaNode ? `[data-asa-node=${node.dataset.asaNode}]` : rootSelector;
    const parts: string[] = [];
    let current: HTMLElement | null = element;
    while (current && current !== node && current !== root) {
      const tag = current.tagName.toLowerCase();
      const classes = [...current.classList].filter((value) => value.startsWith("asa-v7-")).slice(0, 2);
      const siblings = current.parentElement
        ? [...current.parentElement.children].filter((candidate) => candidate.tagName === current!.tagName)
        : [];
      const position = siblings.length > 1 ? `:nth-of-type(${siblings.indexOf(current) + 1})` : "";
      parts.unshift(`${tag}${classes.map((value) => `.${value}`).join("")}${position}`);
      current = current.parentElement;
    }
    return parts.length > 0 ? `${prefix}>${parts.join(">")}` : prefix;
  };
  const number = (value: string): number => {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const flowElements = (sequence: HTMLElement): { heading: HTMLElement; body: HTMLElement } | undefined => {
    const heading = [...sequence.children].find((element): element is HTMLElement =>
      element instanceof HTMLElement && /^H[1-6]$/.test(element.tagName) && visible(element));
    if (!heading) return undefined;
    const body = heading.nextElementSibling;
    if (!(body instanceof HTMLElement) || !body.matches("[data-asa-flow-body],.asa-v7-article-prose") || !visible(body)) return undefined;
    return { heading, body };
  };
  const findings: V7LayoutAlignmentFinding[] = [];
  const keys = new Set<string>();
  const addFinding = (finding: V7LayoutAlignmentFinding): void => {
    const key = `${finding.kind}|${finding.container}|${finding.owner}|${finding.other ?? ""}`;
    if (!keys.has(key) && findings.length < maximumFindings) {
      keys.add(key);
      findings.push(finding);
    }
  };

  const containers = [...root.querySelectorAll<HTMLElement>("[data-asa-alignment-grid],.asa-v7-article-sections")]
    .filter(visible)
    .sort((left, right) => identity(left).localeCompare(identity(right)));
  let sequenceCount = 0;
  for (const container of containers) {
    const containerId = identity(container);
    const containerStyle = getComputedStyle(container);
    const rowLayout = containerStyle.display === "grid" ||
      (containerStyle.display === "flex" && !containerStyle.flexDirection.startsWith("column"));
    const children = [...container.children].filter((element): element is HTMLElement =>
      element instanceof HTMLElement && visible(element));

    if (rowLayout) {
      for (let leftIndex = 0; leftIndex < children.length; leftIndex += 1) {
        const left = children[leftIndex]!;
        const leftRect = rectangle(left.getBoundingClientRect());
        for (let rightIndex = leftIndex + 1; rightIndex < children.length; rightIndex += 1) {
          const right = children[rightIndex]!;
          const rightRect = rectangle(right.getBoundingClientRect());
          const horizontallySeparate = leftRect.right <= rightRect.left + tolerance || rightRect.right <= leftRect.left + tolerance;
          const verticallyRelated = Math.min(leftRect.bottom, rightRect.bottom) - Math.max(leftRect.top, rightRect.top) > tolerance;
          if (!horizontallySeparate || !verticallyRelated) continue;
          const delta = Math.abs(leftRect.top - rightRect.top);
          if (delta > tolerance) {
            const owner = leftRect.top > rightRect.top ? left : right;
            const other = owner === left ? right : left;
            const ownerRect = owner === left ? leftRect : rightRect;
            const otherRect = owner === left ? rightRect : leftRect;
            addFinding({
              kind: "column-baseline-desync",
              container: containerId,
              owner: identity(owner),
              other: identity(other),
              actual: ownerRect.top,
              expected: otherRect.top,
              delta: rounded(delta),
              ownerRect,
              otherRect,
            });
          }
          const leftFlow = flowElements(left);
          const rightFlow = flowElements(right);
          if (leftFlow && rightFlow) {
            const leftBodyRect = rectangle(leftFlow.body.getBoundingClientRect());
            const rightBodyRect = rectangle(rightFlow.body.getBoundingClientRect());
            const bodyDelta = Math.abs(leftBodyRect.top - rightBodyRect.top);
            if (bodyDelta > tolerance) {
              const owner = leftBodyRect.top > rightBodyRect.top ? leftFlow.body : rightFlow.body;
              const other = owner === leftFlow.body ? rightFlow.body : leftFlow.body;
              const ownerRect = owner === leftFlow.body ? leftBodyRect : rightBodyRect;
              const otherRect = owner === leftFlow.body ? rightBodyRect : leftBodyRect;
              addFinding({
                kind: "column-baseline-desync",
                container: containerId,
                owner: identity(owner),
                other: identity(other),
                actual: ownerRect.top,
                expected: otherRect.top,
                delta: rounded(bodyDelta),
                ownerRect,
                otherRect,
              });
            }
          }
        }
      }
    }

    for (const sequence of children) {
      const flow = flowElements(sequence);
      if (!flow) continue;
      const { heading, body } = flow;
      sequenceCount += 1;
      const headingRect = rectangle(heading.getBoundingClientRect());
      const bodyRect = rectangle(body.getBoundingClientRect());
      const sequenceStyle = getComputedStyle(sequence);
      const headingStyle = getComputedStyle(heading);
      const bodyStyle = getComputedStyle(body);
      const layoutGap = sequenceStyle.display === "grid" || sequenceStyle.display === "flex" ? number(sequenceStyle.rowGap) : 0;
      const expectedGap = Math.max(0, layoutGap + number(headingStyle.marginBottom) + number(bodyStyle.marginTop));
      const actualGap = bodyRect.top - headingRect.bottom;
      const delta = actualGap - expectedGap;
      if (delta <= tolerance) continue;
      addFinding({
        kind: "heading-body-gap",
        container: containerId,
        owner: identity(body),
        other: identity(heading),
        actual: rounded(actualGap),
        expected: rounded(expectedGap),
        delta: rounded(delta),
        ownerRect: bodyRect,
        otherRect: headingRect,
      });
    }
  }

  const overlapContainers = [...root.querySelectorAll<HTMLElement>("[data-asa-overlap-policy]")]
    .filter((element) => visible(element) &&
      element.dataset.asaOverlapPolicy !== "allow" &&
      getComputedStyle(element).getPropertyValue("--asa-element-overlap-policy").trim() !== "allow")
    .sort((left, right) => identity(left).localeCompare(identity(right)));
  type ElementOverlapCandidate = {
    container: HTMLElement;
    left: HTMLElement;
    right: HTMLElement;
    leftRect: Rect;
    rightRect: Rect;
    overlap: Rect;
  };
  const overlapCandidates: ElementOverlapCandidate[] = [];
  for (const container of overlapContainers) {
    const children = [...container.children].filter((element): element is HTMLElement =>
      element instanceof HTMLElement && visible(element) && element.dataset.asaOverlapAllow !== "true");
    for (let leftIndex = 0; leftIndex < children.length; leftIndex += 1) {
      const left = children[leftIndex]!;
      const leftRect = rectangle(left.getBoundingClientRect());
      for (let rightIndex = leftIndex + 1; rightIndex < children.length; rightIndex += 1) {
        const right = children[rightIndex]!;
        const rightRect = rectangle(right.getBoundingClientRect());
        const overlapLeft = Math.max(leftRect.left, rightRect.left);
        const overlapTop = Math.max(leftRect.top, rightRect.top);
        const overlapRight = Math.min(leftRect.right, rightRect.right);
        const overlapBottom = Math.min(leftRect.bottom, rightRect.bottom);
        const overlapWidth = overlapRight - overlapLeft;
        const overlapHeight = overlapBottom - overlapTop;
        if (overlapWidth <= tolerance || overlapHeight <= tolerance) continue;
        overlapCandidates.push({
          container,
          left,
          right,
          leftRect,
          rightRect,
          overlap: {
            left: rounded(overlapLeft),
            top: rounded(overlapTop),
            right: rounded(overlapRight),
            bottom: rounded(overlapBottom),
            width: rounded(overlapWidth),
            height: rounded(overlapHeight),
          },
        });
      }
    }
  }
  const priorScrollX = window.scrollX;
  const priorScrollY = window.scrollY;
  overlapCandidates.sort((left, right) =>
    left.overlap.top - right.overlap.top || left.overlap.left - right.overlap.left ||
    identity(left.container).localeCompare(identity(right.container)));
  try {
    for (const candidate of overlapCandidates) {
      const fractions = [.2, .5, .8] as const;
      const genuinelyIntersects = fractions.some((xFraction) => fractions.some((yFraction) => {
        const documentX = priorScrollX + candidate.overlap.left + candidate.overlap.width * xFraction;
        const documentY = priorScrollY + candidate.overlap.top + candidate.overlap.height * yFraction;
        const maximumScrollY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        window.scrollTo(priorScrollX, Math.max(0, Math.min(documentY - window.innerHeight / 2, maximumScrollY)));
        const viewportX = Math.min(window.innerWidth - .5, Math.max(.5, documentX - window.scrollX));
        const viewportY = Math.min(window.innerHeight - .5, Math.max(.5, documentY - window.scrollY));
        const stack = document.elementsFromPoint(viewportX, viewportY);
        return stack.includes(candidate.left) && stack.includes(candidate.right);
      }));
      if (!genuinelyIntersects) continue;
      addFinding({
        kind: "element-element-overlap",
        container: identity(candidate.container),
        owner: identity(candidate.right),
        other: identity(candidate.left),
        actual: rounded(candidate.overlap.width * candidate.overlap.height),
        expected: 0,
        delta: rounded(Math.min(candidate.overlap.width, candidate.overlap.height)),
        ownerRect: candidate.rightRect,
        otherRect: candidate.leftRect,
      });
    }
  } finally {
    window.scrollTo(priorScrollX, priorScrollY);
  }

  findings.sort((left, right) =>
    left.kind.localeCompare(right.kind) || left.container.localeCompare(right.container) ||
    left.owner.localeCompare(right.owner) || (left.other ?? "").localeCompare(right.other ?? ""));
  return {
    schemaVersion: 1,
    root: rootSelector,
    containerCount: containers.length,
    overlapContainerCount: overlapContainers.length,
    sequenceCount,
    findings,
  };
}
