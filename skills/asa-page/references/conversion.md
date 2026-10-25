# Conversion pages

Use this when a page exists to win one action: a booking, an inquiry, a trial, a purchase, a
waitlist signup. Editorial pages, portfolios and brand pieces do not need a funnel imposed on them;
apply only the parts that serve their reader. None of this sets a visual style. The identity,
the business and the art direction decide how each part looks.

Adapted from the `landing-page-design` skill in
[elayadesign/ai-design-skills](https://github.com/elayadesign/ai-design-skills) (MIT). Its fixed
visual system (fonts, spacing, colours, mandatory sections) is deliberately not carried over, and
its advice to invent plausible numbers is replaced by ASA's rule that unconfirmed claims stay
unconfirmed.

## Intake

Collect what is missing in one batch, not one question at a time:

- **Action.** The one primary action, what the visitor gets for taking it, and what counts as a
  conversion.
- **Visitor.** Who arrives, the problem they bring, what they already know, and where they come
  from (an ad, search, a referral, an email to existing customers).
- **Objections.** The two or three reasons a qualified visitor does not act today.
- **Evidence.** Real proof the business can stand behind: named clients, testimonials with
  permission, photographed work, figures with a source, guarantees and cancellation terms.

When an answer is unavailable, state the assumption in one line and continue. Never fill an
evidence gap by inventing it; leave a clearly marked slot for the business to confirm instead.

## Choose the page's shape by the visitor's intent

| Shape | When |
|---|---|
| Short conversion page | High-intent traffic: existing customers, a download, a waitlist, a booking from a referral. Little to explain. |
| Classic opening plus argument | The offer is clear from one strong image or demonstration; the page then answers doubts. The most common case. |
| Long-form story | The visitor must be educated or persuaded past real scepticism before acting. |
| Comparison | The visitor arrived searching for alternatives ("X vs Y", "best for"). |

Name the choice and the reason in the direction note. The shape decides the order of the argument,
not the composition. A long-form story can still be photographic, typographic or interactive.

## The argument

- **One primary action.** Do not place competing actions in the opening. Secondary routes (call,
  directions, portfolio) can exist when they serve a different visitor need.
- **Write the action as a verb plus what they get:** "Book a fitting", "Get the price list",
  "Start the free trial". Avoid "Learn more" and "Submit".
- **Match the source.** Visitors from an ad or an email should recognise its promise and tone in
  the opening.
- **Outcomes before features.** Say what changes for the visitor, then how.
- **Be specific with real facts.** "Alterations returned in five working days" beats "fast
  turnaround", but only when the business offers five days. Specificity is not licence to invent.
- **Put proof beside the claim it supports**, not in a distant testimonial wall.
- **Answer objections as content.** A question-and-answer section works; move it earlier for
  high-friction offers. Answer in plain question and answer form so search and answer engines can
  read it.
- **Reduce risk with what the business actually offers:** a free consultation, a trial, a refund or
  cancellation term. Do not promise a guarantee the business has not confirmed.
- **Repeat the primary action at the end**, with the same wording as the opening.

## Copy hygiene

Write in the business's voice for its customer. Avoid stock filler that marks a page as generated:
"elevate", "seamless", "unleash", "next-gen", "game-changing", "cutting-edge", "unlock the
power". Prefer active voice, plain errors ("Payment failed. Try another card.") and no exclamation
marks in system messages. Names, testimonials and figures are either real and confirmed or visibly
marked as placeholders for the business. Never use Lorem ipsum, "John Doe" or "Acme".

The preview helper reports placeholder text as a finding and listed clichés for review. Rewriting a
flagged phrase is a judgement about this page's voice, not a word substitution.

## Interaction states

Every interactive element needs hover, pressed and visible keyboard focus states. Forms need inline,
specific validation for required fields and email format, and a defined error state. Loading should
resemble the content that will arrive; empty views should offer the next step. Never use
`window.alert()` for errors. A control that does nothing is either connected or visibly disabled.

## Before launch

Pass `--require-launch-ready` to the preview helper when the page is meant to go live. It turns
these gaps into findings: `<title>`, meta description, `og:image`, favicon, `lang` on `<html>`, a
`<main>` landmark, exactly one `h1`, and a skip link as the first focusable element that reaches the
main content. Without the flag they are listed under `launch.gaps` for information.

The helper cannot check the rest; confirm them by hand: privacy and terms links where the business
collects data, cookie consent where the jurisdiction requires it, a branded 404 for a multi-page
site, and a route back from every page.

Search indexing is a decision, not a default. Keep paid-campaign and short-lived offer pages out of
the index (`noindex`). Index evergreen offers whose search intent matches the promise, with a clear
title, meta description and internal links from the business's other pages.

## Direction note additions

When this reference applies, add to the direction note before building: the primary action and its
wording, the chosen page shape and why, the objections the page answers, the real proof available,
and any evidence slots awaiting the business's confirmation.
