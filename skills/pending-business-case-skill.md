# Business Case Skill — Design Notes

**Status:** Ideation — not yet built
**Date:** 2026-02-21

---

## The Problem with Typical PM Business Cases

Most PM business cases are advocacy documents dressed up as analysis. They start with a conclusion ("we should build X") and work backwards to justify it. The financial projections are fiction. The competitive analysis is a slide. The opportunity cost is ignored entirely.

What we want is closer to how investment decisions actually get made — multiple independent lenses, deliberate tension between them, quantitative rigour where it matters, and explicit acknowledgement of uncertainty.

## Proposed Skill Architecture

### The Orchestrator: `/business-case`

This skill doesn't do analysis itself. It:
1. Guides the user through a structured multi-phase process
2. Calls out to other skills at the right moments
3. Maintains state — a living document that accumulates perspectives
4. Tracks which phases are complete, what's outstanding, where there's disagreement between lenses
5. Produces the final artefact (likely a structured page or document)

The phases would be something like:

### Phase 1 — Framing (orchestrator itself)
- What's the opportunity/problem?
- What's the hypothesis?
- What are the options (including do nothing)?
- What's the decision criteria?
- Who are the stakeholders and what do they care about?

This is lightweight — 10 minutes of conversation. The output is a "case frame" that all subsequent skills work from.

### Phase 2 — Internal Lens (existing skills)
- `/okr` — does this align with current objectives? What would it displace?
- `/ptl` — what's the delivery feasibility? Team capacity? Dependencies?
- Sprint/backlog context — opportunity cost of what we'd stop doing
- Stakeholder map — who needs to buy in, what are their concerns?

**Produces:** internal feasibility & opportunity cost assessment

### Phase 3 — External Lens (new or extended skill?)
- Competitive landscape — who else is doing this, who would respond?
- Market dynamics — is this a land-grab or a commodity play?
- Red/blue ocean framing — are we competing or creating?
- Customer/demand view — does the signal database support this?
- Regulatory considerations — does the intelligence DB flag anything?

This is where the market intelligence workspace earns its keep. It could also be a natural `/consult-personal-pa` touchpoint — the PA brings the dispassionate external view, challenges assumptions, stress-tests the competitive analysis.

**Produces:** external opportunity & risk assessment

### Phase 4 — Financial Lens (new capability)
- Revenue model — volume × take rate × conversion, with scenarios
- Cost model — build cost, run cost, opportunity cost
- NPV / IRR / payback period — with explicit discount rate and assumptions
- Sensitivity analysis — what variables matter most?
- Scenarios — base / bull / bear, with named assumptions per scenario

This is the part that's genuinely missing from the current toolkit. It needs a financial modelling capability — not a spreadsheet, but structured enough to produce defensible numbers. The output could be a JSON model that the command centre could visualise.

**Produces:** financial model with scenarios

### Phase 5 — Synthesis & Challenge (orchestrator + PA)
- Bring the three lenses together
- Flag contradictions (e.g. internal says "easy build" but financial model shows weak ROI)
- Explicit go/no-go recommendation with confidence level
- `/consult-personal-pa` for the final stress-test — send the full case for critique

**Produces:** the business case document

---

## Key Design Questions

### 1. Where does the financial model live?

Options:
- A dedicated `/financial-model` skill that can be used independently (not just for business cases — also for pricing analysis, commission optimisation, etc.)
- Embedded in the business case orchestrator
- A Python script that takes assumptions as JSON and produces NPV/IRR/scenarios

Leaning toward a standalone `/financial-model` skill. It has uses beyond business cases, and keeping it separate means the model can be re-run with different assumptions without re-doing the whole case.

### 2. Where does the external lens come from?

The market intelligence databases (personal Notion workspace) are the foundation. But there's a question of whether we need a dedicated `/market-analysis` skill or whether `/consult-personal-pa` covers it. The PA has the right persona for it — dispassionate, strategic, challenging. But the PA is async (separate Claude instance), which adds latency.

Option: a lightweight `/market-scan` skill that pulls from the intelligence databases and frames the competitive view, with `/consult-personal-pa` as the deeper follow-up when the case warrants it.

### 3. How heavyweight should this be?

Not every opportunity needs all five phases. The orchestrator should have tiers:
- **Quick assessment** — phases 1 + 4 (light) only. "Is this worth investigating further?" 30 minutes.
- **Standard case** — all phases, moderate depth. Most decisions. Half a day across multiple sessions.
- **Full case** — all phases, deep analysis, PA consultation, multiple scenarios. For big bets. Multi-day.

### 4. What's the output format?

The business case needs to serve two audiences:
- **You** — the PM making the decision. Needs the full nuance, the uncertainty, the competing perspectives.
- **Stakeholders** — execs who need to approve. Needs the summary, the recommendation, the numbers, the ask.

The orchestrator could produce both: a full structured document (Notion page or local JSON) and a presentation-ready summary (could feed into `/weekly-update` style HTML or a stakeholder brief).

---

## Skill Map — What Exists vs What's Needed

| Skill | Role in business case | Status |
|-------|----------------------|--------|
| `/business-case` | Orchestrator — guides phases, maintains state | **New — to build** |
| `/financial-model` | NPV, IRR, scenarios, sensitivity | **New — to build** |
| `/market-scan` | Competitive landscape, market dynamics from intelligence DBs | **New — to build** (or extend PA) |
| `/okr` | OKR alignment, displacement analysis | Exists |
| `/ptl` | Delivery feasibility, capacity | Exists |
| `/stakeholders` | Buy-in mapping, concern analysis | Exists |
| `/consult-personal-pa` | External critique, stress-test, Bayesian challenge | Exists |
| `/experience-notes` | Lessons from past cases | Exists |
| Market intelligence DBs | Signal data for external lens | Exists (personal Notion workspace) |

Potentially 3 new skills, or 1 orchestrator + 1 financial model if the external lens goes through the PA.

---

## Open Questions

- Does the financial model skill produce JSON (for command centre visualisation) or a formatted document, or both?
- Should business cases be stored in the personal Notion workspace (alongside intelligence) or locally?
- How does the orchestrator maintain state across multiple sessions? (Notion page? Local JSON file?)
- What discount rate / cost of capital assumptions should the financial model default to?
