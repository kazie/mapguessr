# Mapguessr: notes for Claude

See README.md for what this is, and docs/ARCHITECTURE.md for how the parts fit together.

## Spoilers: the owner plays this game

**Answers are the spoiler.** Never print a real question's place, coordinates, Wikidata id, explanation or source quote
in chat, summaries, or commands whose output lands in the main conversation. That rules out reading `data/*.db`,
`.q-work/` and draft JSON there. Ids of questions can give the answer away too, so report counts by region, category,
tone, difficulty and frame level instead. Work on real questions happens inside subagents, which report counts only.
Test fixtures and `content/fake-questions.json` are made up and fine to read.

## Conventions

- pnpm workspace, Node 26. The server and scripts run `.ts` directly through type stripping: erasable TypeScript only
  (no enums, no parameter properties) and `.ts` extensions in relative imports.
- `packages/shared` is the contract between server and client. The server decides everything; the client only draws
  the view it is sent.
- Nothing about a question's place may reach a client before the reveal, and its frame not before the map opens.
- Coordinates come from Wikidata through a script. No language model ever writes one into a question.
- No requests to other hosts at runtime: fonts, sprites and map files are served by the game.
- The page never scrolls sideways at 360 px. Respect `prefers-reduced-motion`.
- `pnpm check` runs formatting, lint, types and unit tests.
