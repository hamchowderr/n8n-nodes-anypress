---
paths: ["nodes/**", "credentials/**", "test/**", "docs/research/**"]
---
# AnyPress API facts

The facts every request has to respect. Full detail: `docs/research/anypress-api.md`. The API's own source and contract live in `hamchowderr/waas-provisioning-api` (`openapi/waas-provisioning-api.yaml`, `openapi/webhooks.yaml`, `docs/webhooks.md`). Add each newly verified quirk below, with the date and how it was verified.

- Base URL `https://api.anypress.io`, all routes under `/v1`. The credential's API Address can point at a self-hosted copy.
- Auth: HTTP Basic, API key as username and secret as password. A storefront key works on its own storefront. A partner key works on every storefront of a reseller account and needs `productId` in the query on every site and webhook call (400 `productId is required with a partner key` without it).
- Credential test: `GET /v1/basesnapshots`, which answers for both key kinds with no storefront picked.
- Storefront list: `GET /v1/products`. A storefront key gets 403 there.
- Sites are "tenants" in the API. UI copy says "site" and "storefront", never "tenant" or "product".
- Errors: `{ statusCode, message }` (`ExceptionResult`). 401 and 403 have no body. 409 on create means the `externalId` belongs to a different site.
- Create is idempotent on `externalId`: the same create again answers 200 with the site already made.
- Site `statusCode`: 0 pending, 1 done, 2 failed, 3 removing.
- Webhooks follow Standard Webhooks (`webhook-id`, `webhook-timestamp`, `webhook-signature`); the secret (`whsec_…`) is returned only by the create call. Up to 10 endpoints per storefront. URLs must be public `https://`.
- Verified quirks: none yet.
- No workarounds (Chowderr, 2026-12-04). Follow the API contract as written. No fallbacks for answers the contract rules out. If the API misbehaves, verify it against the contract and the live API, then report it to Chowderr (and fix it in waas-provisioning-api); don't route around it in the node.
