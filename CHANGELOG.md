# Changelog

## 0.3.0 (2026-12-08)

Changes from n8n's review. Workflows made with earlier versions keep working: their nodes stay on the old versions and keep their fields where they were.

- AnyPress node version 1.2: the optional fields moved into collections. On Create, **Storefront**, **Your Reference** and **Wait Until Ready** are under Additional Fields. On Get, Suspend, Resume and Delete, **Storefront** (and **Back Up First** on Suspend, still on unless turned off) is under Options.
- AnyPress Trigger version 1.1: **Storefront** is under Options.
- The trigger no longer shows a notice about https addresses; the README explains it.

## 0.2.1 (2026-12-05)

- New icon: the AnyPress A in white on the AnyPress colour tile, the same in light and dark mode.

## 0.2.0 (2026-12-05)

First release from hamchowderr/n8n-nodes-anypress. Workflows made with 0.1.1 keep working.

- Ready for AI agents: the AnyPress node works as a tool under n8n's AI Agent, and each operation says what it needs and returns.
- Node version 1.1 adds Simplify to Get and Create, on by default: the site's 9 main fields. Nodes already in workflows stay on version 1 and keep the full answer.
- Create with Wait Until Ready returns the finished site with its `url`; a repeat Create with the same reference returns the site already made.
- AnyPress Trigger: checks the signature over the raw request body only, and re-registers its webhook when the registered events don't match.
- Clearer errors, naming the item and saying how to fix it.
- Releases publish through npm Trusted Publishing and staged publishing, with provenance.

## 0.1.1

First release on npm (0.1.0 was never published: its build failed in CI).

- AnyPress node: create, get, suspend, resume and delete sites, with storefront keys and partner keys.
- AnyPress Trigger: site events, with the webhook registered and removed by the node and every request's signature checked.
