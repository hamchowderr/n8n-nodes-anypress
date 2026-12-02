---
paths: ["nodes/AnyPressTrigger/**", "test/**/*trigger*"]
---
# Trigger node

- Webhook trigger only. AnyPress has an API to register endpoints (`/v1/webhooks`), so the node registers its own endpoint on activation (`create`), checks it on start (`checkExists`) and removes it on deactivation (`delete`).
- The secret comes back only from the create call; it is stored in `this.getWorkflowStaticData('node')` next to the endpoint ID (keys `webhookId`, `webhookSecret`, kept from 0.1.1).
- Every request is checked against the secret (Standard Webhooks, 5-minute timestamp window) before anything is emitted. A bad or missing signature answers 401 and emits nothing.
- `checkExists`, `create` and `delete` never swallow an unexpected API answer: only a 404 on an endpoint that is already gone is treated as success.
- One item per event, flat: event fields, then the site's fields, then its `url`.
- No `usableAsTool` on the trigger.
