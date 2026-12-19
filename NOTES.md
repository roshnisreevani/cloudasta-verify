# Cloudasta Verify: how it works, tests and limitations

Cloudasta Verify prototypes the source-of-truth component of Cloudasta's Brain (Task 1). The employee provides the situation, and the records provide the institutional knowledge.

## Architecture

One standalone `index.html` with three separate script blocks. It has no backend and no build step, and makes no network calls (fonts load from Google Fonts when online and fall back to system fonts offline).

1. **`#data`**: fictional people, clients, the five questions and 32 records. Each record states what the document says (`says`, `value` or `covers`), its status, its effective dates, its owner and contact, a one-line summary, and the original excerpt or spreadsheet rows. No record states the answer to a question.
2. **`#engine`**: pure, deterministic functions with no page access. `evaluate(data, question, client, inputs)` returns the status, a plain answer, the section contents, supporting records with explanations, contacts and an email draft. `recordsFor` is the only path from data to decision: it returns company-wide records plus that client's records.
3. **`#ui`**: renders the screens. All text is inserted as text, never as HTML. The data object is frozen.

## Rules, as implemented

| Brief rule | Implementation |
|---|---|
| 1. Current, approved, applicable first | Only records with status *signed* or *approved* that are in effect on Dec 18, 2026, for this client or company-wide, can set an answer. |
| 2. Signed agreements govern their scope | For scope and support questions (`governedBy: 'agreement'`), signed agreements decide. An approved internal plan that disagrees is flagged for correction (Brightwater scope), not treated as a conflict. |
| 3. Transcripts and emails give context only | Requests, discussions and drafts are "Context only". They appear in records and emails but never decide. |
| 4. Expired documents are history | Expired or replaced records are shown as history and never used. |
| 5. Format never decides | `source` (Docs, PDF, Sheets…) is display-only. A test swaps formats and gets the same result. |
| 6. Newer isn't automatically better | Recency never breaks a tie. Only an explicit "replaces" link from a current record does. Mutual "replaces" links cancel out. |
| 7. Equal conflicts need a person | Two or more equally authoritative records with different answers produce "Conflicting records", with both owners contacted. |
| 8. Missing isn't rejection | A missing approval gives "Approval needed", which is different from "Approval declined". Silence in an agreement is "Not stated in agreement", never "No". |
| 9. Never another client's records | Enforced in `recordsFor`. Approvals also carry `covers.client`, as a second check. |
| 10. Never invent | A missing client fact (Brightwater's migration type) is reported as a gap, and the account owner is asked to add it. |

**Approvals** count only for the exact client and percentage (`covers`). Harbor's approved 20% does not cover 30%, or 18%. **Dates** you propose are compared with the approved calendar. A different date gives "Different date approved". If it is a date that was replaced, the answer says so.

## What the data demonstrates (default inputs; discount 20%)

| Question | Larkfield Logistics | Harbor & Pine Legal | Brightwater Clinics |
|---|---|---|---|
| Timeline | Verified: 7 days (Standard per SOW; 2023 guide replaced) | Verified: 15 days (Enterprise) | Missing migration type |
| Discount | Approval pending | Verified (20% approved) | Approval needed (none on file) |
| Shared drives | Conflicting records (SOW vs Order Form) | Verified: included | Verified: not included; plan needs correcting |
| Migration date | Readiness pending | Verified: Feb 1 (rescheduled) | No approved date (client request only) |
| Weekend support | Not stated in agreement (old one expired) | Verified: included | No current agreement (old expired, renewal starts Jan 1) |

## Test results

`node tests/run-tests.js` runs the real data and engine blocks from `index.html`. **75 passed, 0 failed.** Full output: `tests/test-results.txt`.

Coverage includes:
- all 15 question × client combinations;
- 15% vs 15.01%;
- 20% → 30% and 18% not covered by a 20% approval;
- an injected cross-client approval rejected;
- missing vs declined approvals;
- expired, replaced and future-dated documents, including expiry on the check date itself;
- conflicting agreements, explicit replacement and mutual replacement;
- the agreement governing an internal plan;
- missing and conflicting client facts;
- five proposed-date cases;
- client isolation;
- no other client named in any result;
- recalculation after edits;
- record accuracy (amounts, thresholds, dates and types match the excerpt text);
- the contact person and email content for each situation, with all email bodies distinct;
- 12 invalid inputs;
- determinism and data immutability.

**Mutation check:** when I deliberately broke the exact-amount rule (approvals cover any amount), 6 tests failed. That's the 20% → 90% bug from the earlier version.

**Checked by hand in a browser** (real clicks and typing where noted):
- search and Enter (typed);
- validation for a missing client and an empty discount (clicked);
- Larkfield 20% result (typed);
- Harbor 20% → Edit details → 30%;
- client remembered across questions;
- switching client;
- invalid discounts;
- 22 January and a past date;
- expanding records (clicked);
- the email draft: subject edited by typing, Copy clicked, the copied text checked, the fallback when copying is blocked, and Close returning focus;
- phone layout at 375 px with no sideways scroll;
- no console errors.

## Deliberate choices

- **Primary buttons use navy text on Cloudasta blue (#00AEEF).** White on #00AEEF is 2.5:1 and fails WCAG AA. Navy on blue is 5.6:1. All status colors are 6.6:1 or higher. Blue text and links use a darker #00709F.
- **Not carried over from Second Look:** the simulation panel, the per-rule reasoning dump, the old layout and wording, and the dark theme.
- **"Open in email app"** uses `mailto:` and depends on the computer having an email app. The draft can always be copied.

## Limitations

- **It doesn't read documents.** Results depend on each record being tagged correctly (status, dates, claim). A mislabelled record gives a confident wrong answer. Every answer names its records and owners so it can be checked.
- **It only weighs the records it holds.** A document missing from retrieval can't be detected.
- **Five fixed questions.** Search is keyword filtering, not language understanding.
- **One active project per client.** Clients with several projects would need the employee to pick one.
- **Exact-amount approvals.** Whether an approved 20% should also cover 18% is a pricing-policy decision. It is deliberately not assumed.
- **No automated interface tests.** The interface was checked by hand, as listed above.
