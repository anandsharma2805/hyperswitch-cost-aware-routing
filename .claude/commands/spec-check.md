---
description: Cross-reference SPEC.md sections against the current implementation and flag drift. Used during development to keep code aligned with the contract that landed in the first commit.
allowed-tools: Read, Grep, Glob, Bash
argument-hint: "[optional: section number, e.g. 5]"
---

You're auditing whether the codebase still satisfies SPEC.md.

## Instructions

1. Read [SPEC.md](../../SPEC.md) end-to-end. Note every numbered section.

2. For each section ($ARGUMENTS narrows to just one if given):
   - Identify the claims it makes (API endpoint, algorithm step, configuration knob, error code, etc.).
   - Locate the implementation: `cost-aware-router/src/**/*.ts` for the engine, `mock-connectors/src/**/*.ts` for the mocks, `config/connectors.yml` for the cost matrix.
   - Verify each claim is honoured. Cite file:line.
   - If a claim is *not* honoured, flag it with **DRIFT:** and propose the smallest fix.

3. Also flag:
   - SPEC sections that don't appear in any test (`cost-aware-router/tests/**/*.test.ts`).
   - Implementation behaviour that *isn't* in SPEC (these are scope creep; either delete or back-fill SPEC).

4. Report as a short markdown table with three columns: SPEC ref, implementation cite, status (✓ / DRIFT / NOT TESTED).

Do NOT propose refactors. The goal is to detect drift, not to redesign.
