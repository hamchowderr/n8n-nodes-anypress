<div align="center">

# 🚀 n8n-nodes-anypress

### A paid order becomes a live WordPress site, with no one clicking anything.

**n8n nodes for [AnyPress](https://anypress.io), the WordPress-sites-as-a-service platform.** Create a client's site from a form, a payment or a CRM step, wait for it to be built, and start a workflow the moment it's ready. Suspend it when a payment fails, resume it when the payment clears, delete it when the client leaves.

[![npm](https://img.shields.io/npm/v/n8n-nodes-anypress?logo=npm&color=CB3837)](https://www.npmjs.com/package/n8n-nodes-anypress)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](#-license)
[![n8n: 2.46.1+](https://img.shields.io/badge/n8n-2.46.1%2B-EA4B71?logo=n8n&logoColor=white)](#-compatibility)
[![n8n Cloud ready](https://img.shields.io/badge/n8n%20Cloud-ready-EA4B71)](#-compatibility)
[![Runtime deps: 0](https://img.shields.io/badge/runtime%20deps-0-brightgreen)](package.json)
[![Website](https://img.shields.io/badge/website-anypress.io-111)](https://anypress.io)

</div>

---

## ⚡ What it does

Two nodes and one credential:

- **AnyPress** creates, gets, suspends, resumes and deletes sites.
- **AnyPress Trigger** starts a workflow when a site is ready, fails, is suspended, resumed, deleted, restored or backed up. It registers its own webhook with AnyPress when the workflow is turned on, removes it when the workflow is turned off, and checks the signature on every request.

Put them after anything n8n can listen to:

> _"When a Stripe checkout is paid, build the client's site and email them the link."_ · _"When an invoice fails, take the site offline. When it's paid, bring it back."_ · _"When a site is ready, add the client to FluentCRM and post in Slack."_

---

## 💬 What a run looks like

<details>
<summary><b>Stripe checkout paid → site built → client emailed</b>, click to expand</summary>

**Workflow:**

```
Stripe Trigger ──► AnyPress: Create ──► Send Email
(checkout paid)    Your Reference = {{ $json.data.object.id }}
                   Client Email   = {{ $json.data.object.customer_details.email }}
                   Wait Until Ready = on
```

**AnyPress: Create** returns once the site answers:

```json
{
  "id": "a90e70f9-17bb-4187-b3e0-3db647880ea0",
  "externalId": "cs_live_a1B2c3",
  "name": "Nathan's Bakery",
  "statusName": "Done",
  "isSuspended": false,
  "domainName": "t-a90e70f9.stores.anypress.site",
  "url": "https://t-a90e70f9.stores.anypress.site"
}
```

**Send Email** uses `{{ $json.url }}`. If Stripe sends the event twice, the second Create answers with the same site instead of building another.

</details>

<details>
<summary><b>AnyPress Trigger: a site is ready</b>, click to expand</summary>

```json
{
  "event": "tenant.ready",
  "eventId": "b116f297-09ba-4fa3-b149-951821220b6b",
  "timestamp": "2026-12-04T00:58:17.465Z",
  "tenantId": "a90e70f9-17bb-4187-b3e0-3db647880ea0",
  "externalId": "cs_live_a1B2c3",
  "statusName": "Done",
  "url": "https://t-a90e70f9.stores.anypress.site"
}
```

`eventId` is the same on every retry, so you can drop repeats.

</details>

> Illustrative. The fields come from the AnyPress API and vary with your storefront.

---

## 🎯 Why use it?

- **🔁 Safe to retry.** Give Create **Your Reference** (an order or deal number) and a retried workflow never builds two sites.
- **⏳ Wait or listen.** Turn on **Wait Until Ready** to get the finished site and its `url` in the same step, or let the trigger start the next workflow when the build is done.
- **🔐 Signed webhooks.** The trigger checks AnyPress's signature on every request and refuses anything unsigned.
- **🧹 Cleans up after itself.** Turning a trigger workflow off removes its webhook, so nothing keeps sending to a dead address.
- **🏪 Partner keys.** One reseller key covers every storefront in the account: pick the storefront on each node, under **Additional Fields** on Create and **Options** everywhere else.
- **🤖 Ready for AI agents.** Use the node as a tool under n8n's AI Agent. Simplify keeps its answers short.
- **📦 No runtime dependencies.** Installable on n8n Cloud.

---

## 🧠 How it works

```
   Form · Stripe · CRM · any n8n trigger
                    │
                    ▼
        ┌───────────────────────┐   POST /v1/tenants
        │   AnyPress: Create    │──────────────────────►  AnyPress API
        │  (Your Reference)     │   same reference =       builds the site
        └───────────┬───────────┘   same site
                    │ Wait Until Ready: polls until Done
                    ▼
          the site, with its url
                                      tenant.ready, .suspended, .deleted …
        ┌───────────────────────┐   signed webhook
        │   AnyPress Trigger    │◄──────────────────────  AnyPress API
        │ (checks signature)    │
        └───────────┬───────────┘
                    ▼
          next workflow: email, CRM, Slack …
```

---

## 📦 Install

In n8n, open **Settings**, **Community nodes**, **Install**, and enter `n8n-nodes-anypress`. See n8n's [community nodes guide](https://docs.n8n.io/integrations/community-nodes/installation/) for self-hosted installs.

## ✅ Compatibility

Needs n8n 2.46.1 or later (the oldest version these nodes are tested on). Works on n8n Cloud and self-hosted n8n.

Version 0.1.1 was built in [waas-provisioning-api](https://github.com/hamchowderr/waas-provisioning-api/tree/main/integrations/n8n). Workflows made with it keep working.

---

## 🔑 Credentials

Add an **AnyPress API** credential:

| Field | What to enter |
|---|---|
| API Key | A key from [app.anypress.io](https://app.anypress.io) under **API keys**, or a partner key for a reseller account |
| API Secret | The secret shown once when the key was made |
| API Address | Leave it as `https://api.anypress.io` |

A storefront's own key works on that storefront. A partner key works on every storefront in a reseller account: pick the storefront on each node, under **Additional Fields** on Create and **Options** on the other operations and the trigger.

---

## 🛠️ Operations

| Operation | What it does |
|---|---|
| Create | Builds a site from your starting site. Under **Additional Fields**, **Your Reference** (an order or deal number, say) makes a repeat create answer with the site already made, so a retried workflow never builds two. Turn on **Wait Until Ready**, also under Additional Fields, to wait for the build, or use the trigger |
| Get | The site, its status and its address, by your reference or its site ID |
| Suspend | Takes the site offline, backing it up first (turn off **Back Up First** under Options to skip the backup) |
| Resume | Brings it back online |
| Delete | Deletes it. Its backups are kept, so it can be restored |

Get and Create have **Simplify**, on by default. It returns the site's main fields (ID, reference, name, `url`, status, suspended, size, version, created date). Turn it off for everything AnyPress sends. AnyPress nodes already in your workflows keep returning everything.

## 📡 Trigger

Pick the events to listen for (Site Ready by default):

| Event | When |
|---|---|
| Site Ready | A new site is built and answering |
| Site Failed | A change still failed after its retries |
| Site Updated | Its options, size or email packs were applied |
| Domains Changed | Its domains were applied |
| Version Changed | It moved to another version |
| Site Suspended / Site Resumed | Taken offline / back online |
| Moved-In Site Live | A site moved in went live: its hold ended |
| Site Deleted / Site Restored | The site is gone / back from its backup |
| Site Rolled Back | A live site went back to one of its backups |
| Backup Completed / Backup Failed | A backup finished (nightly ones included) / failed |

Each item has the event, its id (the same on every retry), the time, and the site with its `url`.

AnyPress only sends to `https://` addresses on the public internet, so the trigger needs an n8n that is reachable from outside, such as n8n Cloud or a self-hosted n8n behind its own domain.

---

## 🧾 Example workflow: Stripe payments into a Back Office store

A site with no server of its own (a site builder, a static site) can still keep a Back Office store's FluentCRM in step with its Stripe payments. [workflows/back-office-stripe.json](workflows/back-office-stripe.json) is a ready-made n8n workflow for this, using n8n's own Stripe nodes. No AnyPress node is needed. Each payment becomes tags on the customer's contact, and a "Tag Applied" automation in FluentCRM can start emails from them:

| Stripe event | Tags added | Tags taken off |
|---|---|---|
| `checkout.session.completed` (paid) | Customer, the plan | Trial, Trial Ending, Cancelled, Checkout Abandoned |
| `invoice.paid` | Customer | Cancelled, Payment Failed, Past Due |
| `invoice.payment_failed` | Payment Failed | |
| `customer.subscription.updated` (plan or status changed) | The new plan; Past Due when late | The old plan; Past Due and Payment Failed once active again |
| `customer.subscription.trial_will_end` | Trial Ending | |
| `customer.subscription.deleted` | Cancelled | Customer, the plan, Past Due |
| `charge.refunded` (in full) | Refunded | Customer |
| `charge.dispute.created` | Disputed | |

<details>
<summary><b>Set it up</b>, click to expand</summary>

1. In n8n, open **Workflows**, choose **Import from File** and pick the file.
2. In **Stripe Trigger**, **Get the customer** and **Get the charge**, choose your Stripe credential. A restricted key works if it can read customers and charges and write webhook endpoints. On activation, n8n adds the webhook to Stripe by itself and checks Stripe's signature on every event.
3. In FluentCRM, go to **Settings** > **Incoming Webhooks** and make a webhook. Leave its tags and lists empty: FluentCRM adds a webhook's own tags to any update that brings none, which would undo what this workflow leaves alone. In **Shape the update**, paste its address into `WEBHOOK_URL`. The address is the webhook's key, so keep it in n8n only. It must start with `https://`. Rename any tag in `TAGS` to match the tags you already use.
4. Set `metadata.plan` (for example `Pro`) on your Stripe Checkout Sessions and subscriptions, and the plan's name becomes a tag.
5. Activate the workflow.

Subscription events and disputes carry no email, so the workflow looks up the customer or the charge in Stripe first. A Stripe customer who was deleted has no email any more, and that run fails with a plain reason. Stripe doesn't promise to send events in order, so the workflow keeps when each contact's tags last changed, and a late event leaves alone any tag a newer one already changed (its other tags still change). Without this, a late "paid" could undo a cancel. Two limits: events created in the same second can't be told apart, so both apply in the order they arrive; and n8n saves the workflow's stored times as a whole when a run finishes, so runs that overlap can cross or lose each other's times. For a busy app, keep the times in your own database with the [TypeScript SDK](https://github.com/hamchowderr/waas-provisioning-api/blob/main/sdk/typescript/README.md#back-office-payments-from-your-own-app) instead. A run also fails when FluentCRM doesn't take an update, for example when the address is wrong. Failed runs show in **Executions**, and in your error workflow if you have one.

n8n's Stripe Trigger can't pick `checkout.session.async_payment_succeeded` (a bank debit that clears days later) or `checkout.session.expired` (a checkout left unfinished, tagged Checkout Abandoned). To use them, pick `*` (every event) in the trigger's events. The workflow handles both and ignores every other event. If your app has its own server, the [TypeScript SDK](https://github.com/hamchowderr/waas-provisioning-api/blob/main/sdk/typescript/README.md#back-office-payments-from-your-own-app) does the same job in code.

</details>

---

## ❓ FAQ

- **Do I need an AnyPress account?** Yes. The nodes act on your storefront through the AnyPress API, with a key from [app.anypress.io](https://app.anypress.io).
- **What if my workflow runs twice?** Give Create a **Your Reference**. A second Create with the same reference answers with the site already made.
- **How long does a build take?** Usually a few minutes. **Wait Until Ready** waits up to 15 minutes by default (set Wait Timeout under Additional Fields, up to 60 minutes). For longer waits, use the trigger.
- **Does the trigger work on my laptop's n8n?** Only if it's reachable from the internet over `https://`. AnyPress can't send to `localhost`.
- **Is a deleted site gone for good?** No. Its backups are kept, so it can be restored.
- **I use 0.1.1. Will my workflows break?** No. Node names, parameters and defaults from 0.1.1 are kept, and a test checks them on every change.

---

## 🗺️ Roadmap

- 📝 **n8n verification:** submit to the n8n Creator Portal so the nodes show up in n8n Cloud's node panel.
- 🔧 **More site operations:** update a site, change its domains or version, and take or restore a backup, as the API offers them.

---

## 🤝 Contributing

```sh
npm install
npm run dev     # n8n with these nodes, hot reload
npm run build && npm run lint && npm test
```

Project rules are in [`CLAUDE.md`](CLAUDE.md) and `.claude/rules/`, and n8n's requirement list with this package's status is in [docs/n8n-node-checklist.md](docs/n8n-node-checklist.md). The endpoints the nodes call are listed in [docs/research/anypress-api.md](docs/research/anypress-api.md).

Issue tracking runs on **bd (beads)**: `bd ready` to find work, `bd create` to file it.

---

## 📚 Resources

- [AnyPress docs: automation guides](https://shop.anypress.io/docs-category/automation/)
- [Automation recipes](https://anypress.io/automate)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/)
- Questions: **support@anypress.io**

---

## 🙏 Acknowledgments

- **[n8n](https://n8n.io/)** for the workflow platform and the `@n8n/node-cli` toolchain these nodes are built and linted with.
- **[Standard Webhooks](https://www.standardwebhooks.com/)** for the signature scheme the trigger checks.

---

## 📜 License

**MIT.** Copyright © 2026 Otaku Solutions.
