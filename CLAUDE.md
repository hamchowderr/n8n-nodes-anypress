@AGENTS.md

# n8n-nodes-anypress — project rules

## What this is

- n8n community nodes for AnyPress, the WordPress-sites-as-a-service platform (api.anypress.io). Package `n8n-nodes-anypress`, repo `otaku-solutions/n8n-nodes-anypress`, MIT.
- Moved here from `hamchowderr/waas-provisioning-api` (`integrations/n8n`), where 0.1.1 was built and published to npm on 2026-10-24. 0.1.1 users must keep working: see `.claude/rules/compatibility.md`.
- Shape: one action node (`nodes/AnyPress`, programmatic: Create can wait for the build), one webhook trigger (`nodes/AnyPressTrigger`, registers its own endpoint), one credential (`credentials/AnyPressApi.credentials.ts`, key + secret over Basic auth).
- Target: verified community node, installable on n8n Cloud.

## Read first

- `AGENTS.md` and `.agents/*.md`: n8n's own guidance on nodes, credentials, properties and versioning. Not repeated here; do not edit them.
- `.claude/rules/*.md`: AnyPress API facts, 0.1.1 compatibility, vendor docs first, node UX, credentials and secrets, the build/lint/test gate, release and publish, branching.
- `docs/n8n-node-checklist.md`: n8n's full requirement list with this package's status. `docs/n8n/` holds the n8n docs and lint rules it was built from.
- `docs/research/anypress-api.md`: the endpoints the nodes call and where they are specified.

## Commands

`npm run dev` | `build` | `lint` | `lint:fix` | `test` | `release` (rules for each are in `.claude/rules/`).

## Work tracking

Beads (`bd`, prefix `anypress`, DoltHub remote `chowderr/anypress`). Start with `bd list --status in_progress`, then `bd ready`. Push beads with `bd dolt push` after every change.
