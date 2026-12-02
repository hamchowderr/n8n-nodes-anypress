---
paths: ["nodes/**", "credentials/**", "test/**", "docs/research/**"]
---
# Vendor docs are the source of truth

- Before adding or changing an operation, look up that exact endpoint in `docs/research/anypress-api.md` and the API contract in `hamchowderr/waas-provisioning-api` (`openapi/*.yaml`, `docs/*.md`). Method, path, required and optional fields, enum values, pagination and documented errors come from there, not from memory.
- n8n parameter `name`s are camelCase, but request body and query keys use the API's exact field names. Enum option values are the API's exact strings. Defaults match the API's defaults.
- Never infer an endpoint or field from another product, an SDK's naming, or another community node. If the docs are ambiguous, check the live API on the test account, then write the verified behaviour into `docs/research/` and the "Verified quirks" list in `anypress-api.md`, with the date.
- No vendor SDK and no runtime `dependencies`. Use declarative routing or `this.helpers.httpRequestWithAuthentication`.
- UI copy uses AnyPress's UI terms (site, storefront), not its API terms (tenant, product).
