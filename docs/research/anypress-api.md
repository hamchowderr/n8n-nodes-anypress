# AnyPress API: what the nodes use

Source of truth: `hamchowderr/waas-provisioning-api` at `85377b8` (2026-12-01), files `openapi/waas-provisioning-api.yaml`, `openapi/webhooks.yaml` and `docs/webhooks.md`. Read on 2026-12-02. Recheck these files before adding or changing an operation (`.claude/rules/vendor-docs-first.md`).

## 1. Connection

| Item | Value |
|---|---|
| Base URL | `https://api.anypress.io` (credential field `baseUrl`, trailing slashes removed) |
| Auth | HTTP Basic: API key as username, secret as password. Applied by the credential's `authenticate`. |
| Key kinds | Storefront key: works on its own storefront. Partner key: works on every storefront of a reseller account and needs `productId` in the query on site and webhook calls. |
| Credential test | `GET /v1/basesnapshots` (answers for both key kinds with no storefront chosen) |

## 2. Endpoints the nodes call

| Node operation | Method and path | Query | Body | Answer |
|---|---|---|---|---|
| Storefront list (load options) | `GET /v1/products` | none | none | `[{ id, name, … }]`; 403 for a storefront key |
| Site: Create | `POST /v1/tenants` | `productId`? | `CreateTenantParams`: `name` (required), `externalId`, `wordPressUserEmail`, `wordPressUserName`, `wordPressUserRole`, `customDomainName`, `size`, `groupName`, `versionId`, `notifyOwner` | `CreateTenantCommandResult` (`id`, `externalId`, `baseDomain`, `customDomain`) |
| Site: Get, and Create's wait loop | `GET /v1/tenants` | `tenantId` or `externalId`, `productId`? | none | array of `GetTenantQueryResult`; empty when nothing matches |
| Site: Suspend | `POST /v1/tenants/suspend` | ref, `productId`? | `{ takeBackup }` | site |
| Site: Resume | `POST /v1/tenants/resume` | ref, `productId`? | none | site |
| Site: Delete | `DELETE /v1/tenants` | ref, `productId`? | none | 200 |
| Trigger: create | `POST /v1/webhooks` | `productId`? | `{ url, description, eventTypes }` | 201 `{ id, secret, … }`; `secret` only here |
| Trigger: checkExists | `GET /v1/webhooks/{id}` | `productId`? | none | endpoint; 404 when gone |
| Trigger: delete | `DELETE /v1/webhooks/{id}` | `productId`? | none | 200; 404 when gone |

`GetTenantQueryResult` fields: `tenantId`, `id`, `externalId`, `name`, `versionId`, `versionName`, `basedOnSnapshotId`, `snapshotName`, `snapshotGroupName`, `dateCreated`, `dateChanged`, `domainName`, `redirectDomains`, `statusCode`, `statusName`, `isSuspended`, `dateSuspended`, `size`, `storagePacks`, `care`, `keepsOwnCode`, `waitingForSite`, `onHold`, `progress`. The node adds `url` (`https://` + `domainName`).

`statusCode`: 0 pending, 1 done, 2 failed, 3 removing.

## 3. Errors

- Body `ExceptionResult`: `{ statusCode, message }`.
- 400: validation; `message` says why (for example `productId is required with a partner key`, `Domain <domain> is already in use`).
- 401 / 403: no body. 403 also means a storefront key on a partner-only route.
- 404: webhook endpoint gone.
- 409 on create: `externalId <id> is already in use by another store`, or the site with that reference is being removed.
- 429: `Too many wrong API keys from this address. Try again in a few minutes`, with `Retry-After`.
- 5xx and 502/503 on some domain routes: temporary.

## 4. Idempotency

`POST /v1/tenants` with an `externalId` already used by the same storefront, and the same `name` (and `customDomainName`, `versionId`, `snapshotId`, `groupName` where given), answers 200 with the existing site. A retried workflow never builds a second site.

## 5. Webhooks

- Body `{ type, timestamp, data }`. Site events carry `data.tenant` (same fields as `GET /v1/tenants`), backup events add `backupId`, `tenant.failed` adds `action`.
- Event types the trigger offers: `tenant.ready`, `tenant.failed`, `tenant.updated`, `tenant.domains_changed`, `tenant.version_changed`, `tenant.suspended`, `tenant.resumed`, `tenant.live`, `tenant.deleted`, `tenant.restored`, `tenant.rolled_back`, `tenant.backup_completed`, `tenant.backup_failed`. Not offered: `version.*`, `webhook.test`.
- Signing: Standard Webhooks. Headers `webhook-id` (same on every retry), `webhook-timestamp` (Unix seconds; reject more than 5 minutes off), `webhook-signature` (space-separated `v1,<base64 HMAC-SHA256 of "<id>.<timestamp>.<raw body>">`, keyed by the base64-decoded secret after `whsec_`).
- Limits: 10 endpoints per storefront; URLs must be public `https://`.

## 6. Not covered yet

Endpoints a later version could add, all under `/v1/tenants` with the same `tenantId`/`externalId` ref: update options (`PUT`), move to a version, go live, restore, backups (list, create), domains (list, add, remove, set main, availability, search, buy), email packs, storage packs, sign-in link, handoff. Also `GET /v1/tenants` without a ref (a Site: Get Many).
