---
paths: ["nodes/**", "credentials/**", "package.json", "test/**"]
---
# Compatibility with 0.1.1

0.1.1 is on npm and in users' workflows. A saved workflow stores node type names, parameter names and values, and credential type names. Changing any of them breaks it.

- Never rename: package `n8n-nodes-anypress`; node `name`s `anyPress` and `anyPressTrigger`; credential `name` `anyPressApi` and its fields `apiKey`, `apiSecret`, `baseUrl`; any parameter `name` or option `value` that 0.1.1 has.
- Never change a 0.1.1 parameter's default: n8n does not save parameters left at their default, so a new default silently changes old workflows.
- New parameters and operations are fine. A change in behaviour for existing workflows needs light versioning (`version: [1, 1.1]` and `@version` in `displayOptions`).
- The trigger keeps `webhookId` and `webhookSecret` in node static data. Active 0.1.1 workflows already hold them, so keep those keys.
- `test/compatibility.test.ts` pins all of this against `test/fixtures/v0.1.1/`. A failing compatibility test means a breaking change, not an outdated fixture.
