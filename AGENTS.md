# AI-assisted contribution guidelines

AI-assisted development is allowed. LLM-only "vibe coding" is not.

The person submitting a change remains its author and is responsible for it.
Before submitting, the author must be able to explain in their own words:

- what behavior or architecture problem is being solved;
- what was changed and why this approach was chosen;
- which invariants, APIs, or user-facing behavior may be affected;
- which alternatives or trade-offs were considered;
- what was actually verified and what remains uncertain.

Using an LLM to explore code, suggest designs, write code, or review a diff is
fine. Submitting generated output that the author has not read, questioned,
and understood is not. A review by another model does not replace the author's
own review.

These rules apply to both human contributors and coding agents.

## Turning requests into concrete work

Do not implement vague wishes such as "optimize this", "make it work", or
"refactor everything" as a substitute for requirements.

For non-trivial work, first inspect the relevant implementation and tests, then
state:

- the observed problem and supporting evidence;
- the intended behavior and acceptance criteria;
- the planned scope and what is explicitly out of scope;
- assumptions that still need confirmation.

Clearly distinguish confirmed facts from hypotheses. If multiple solutions
require a product or compatibility decision, ask before editing. Do not invent
requirements, benchmarks, or user intent.

## Making changes

- Prefer the smallest coherent change that solves the stated problem.
- Read existing code before modifying it. Follow local architecture and naming
  instead of introducing a parallel abstraction.
- Do not perform drive-by refactors or reformatting unrelated to the task.
- Preserve other uncommitted changes; never reset or overwrite them.
- Do not remove exports, change public behavior, add dependencies, or raise
  compatibility requirements without explaining why. Call out breaking changes
  and migration steps explicitly.
- Fix production code rather than weakening tests or changing expected values
  just to make checks pass. Regression tests should fail before the fix and
  pass after it.
- Comments should explain intent, invariants, or non-obvious trade-offs rather
  than restating the code.

## Verification and handoff

Run the checks relevant to the change. The root scripts are:

- `pnpm lint` — Biome lint with automatic fixes.
- `pnpm format` — Biome formatting with writes across the workspace.
- `pnpm ci:lint` — lint without applying fixes; this is the CI-style check.
- `pnpm run ci:test:libs` and `pnpm run ci:build:libs` — library tests/builds.
- `pnpm run release:plan:check` — validates Nx release plans.

The auto-fixing commands scan the whole workspace. Check the resulting diff and
do not include unrelated formatting changes. When in doubt, run Biome only on
the files you changed and inspect `git diff`.

If a public package changed in a way that requires a release plan, add one with
`pnpm nx release plan` or manually under `.nx/version-plans`, following the
repository's existing format and choosing the bump level from the actual API
impact. Then run the release plan check.

Never claim a check passed unless it was run successfully. In the final
handoff, report:

- what changed and why;
- user-facing and breaking impacts;
- commands actually run and their results;
- known limitations or unverified areas.

The explanation should be concise but complete enough that the author could
answer follow-up questions about the implementation without delegating back
to the model.
