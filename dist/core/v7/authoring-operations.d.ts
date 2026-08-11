import type { ArtistryIntent, AssetBinding, ContentObligation, Diagnostic, PageDocument, PageNode, PageProps, PageStyleCommitment, V7Placement } from "./contracts.js";
import { type V7NodeMarks } from "./marks.js";
import type { V7StageGeometry } from "./stage.js";
import type { V7NodeComposition } from "./composition.js";
export type AuthoringOperation = {
    type: "addNode";
    node: PageNode;
    parentId?: string;
    slot?: string;
    index?: number;
} | {
    type: "setProps";
    nodeId: string;
    props: PageProps;
    mode?: "merge" | "replace";
    anchor?: string;
} | {
    type: "replaceNode";
    nodeId: string;
    node: PageNode;
} | {
    type: "moveNode";
    nodeId: string;
    parentId?: string;
    slot?: string;
    index?: number;
} | {
    type: "bindAsset";
    nodeId: string;
    slot: string;
    binding: AssetBinding;
} | {
    type: "setStyleCommitment";
    style: PageStyleCommitment;
    artistry: ArtistryIntent;
    nodes?: PageNode[];
} | {
    type: "setPlacement";
    nodeId: string;
    placement: V7Placement;
} | {
    type: "setMarks";
    nodeId: string;
    marks: V7NodeMarks;
} | {
    type: "setVariant";
    nodeId: string;
    variant: string;
} | {
    type: "setArtistryIntent";
    artistry: ArtistryIntent;
} | {
    type: "setContentInventory";
    obligations: ContentObligation[];
} | {
    type: "setStage";
    stage: V7StageGeometry;
} | {
    type: "setComposition";
    nodeId: string;
    composition: V7NodeComposition | null;
};
export interface AuthoringOperationResult {
    ok: boolean;
    document?: PageDocument;
    diagnostics: Diagnostic[];
}
export type AuthoringValidationMode = "complete" | "draft";
/** Apply one immutable, transactional operation. Invalid mutations never escape as committed state. */
export declare function applyAuthoringOperation(document: PageDocument, operation: AuthoringOperation, options?: {
    validationMode?: AuthoringValidationMode;
}): AuthoringOperationResult;
/** Apply several operations atomically: one failure rolls the whole batch back to the input document. */
export declare function applyAuthoringOperations(document: PageDocument, operations: readonly AuthoringOperation[], options?: {
    validationMode?: AuthoringValidationMode;
}): AuthoringOperationResult;
//# sourceMappingURL=authoring-operations.d.ts.map