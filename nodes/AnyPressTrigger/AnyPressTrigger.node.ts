import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IHookFunctions,
	type INodeType,
	type INodeTypeDescription,
	type IWebhookFunctions,
	type IWebhookResponseData,
	type JsonObject,
} from 'n8n-workflow';
import { storefrontOption, storefrontProperty } from '../AnyPress/shared/descriptions';
import { getStorefronts } from '../AnyPress/shared/loadOptions';
import { anyPressApiRequest, httpCodeOf, storefrontQuery } from '../AnyPress/shared/transport';
import { eventToItem, SITE_EVENTS, verifySignature } from '../AnyPress/shared/webhooks';

interface StaticData {
	webhookId?: string;
	webhookSecret?: string;
}

export class AnyPressTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'AnyPress Trigger',
		name: 'anyPressTrigger',
		icon: { light: 'file:../../icons/anypress.svg', dark: 'file:../../icons/anypress.dark.svg' },
		group: ['trigger'],
		version: [1, 1.1],
		defaultVersion: 1.1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description: 'Starts the workflow when an AnyPress site is ready, fails, is suspended and more',
		defaults: {
			name: 'AnyPress Trigger',
		},
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'anyPressApi', required: true }],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			// Version 1 keeps the storefront at the top level; 1.1 moved it into Options.
			{ ...storefrontProperty, displayOptions: { show: { '@version': [1] } } },
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				required: true,
				options: SITE_EVENTS,
				default: ['tenant.ready'],
				description:
					'Which site events start the workflow. AnyPress sends only to https addresses on the public internet (see the README).',
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: { show: { '@version': [{ _cnd: { gte: 1.1 } }] } },
				options: [{ ...storefrontOption }],
			},
		],
	};

	methods = {
		loadOptions: { getStorefronts },
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const data = this.getWorkflowStaticData('node') as StaticData;
				if (!data.webhookId) return false;
				const storefront = storefrontQuery(storefrontOf(this));
				let endpoint: IDataObject | undefined;
				try {
					endpoint = (await anyPressApiRequest.call(
						this,
						'GET',
						`/v1/webhooks/${encodeURIComponent(data.webhookId)}`,
						storefront,
					)) as IDataObject;
				} catch (error) {
					if (httpCodeOf(error) !== '404') throw asApiError(this, error);
				}
				if (endpoint && data.webhookSecret && matches(endpoint, this)) return true;
				// Out of date (another URL, other events, or no secret kept): remove it, so it neither
				// keeps sending nor counts toward the storefront's 10 endpoints, and let create() make a new one.
				if (endpoint) await removeEndpoint(this, data.webhookId, storefront);
				delete data.webhookId;
				delete data.webhookSecret;
				return false;
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const storefront = storefrontQuery(storefrontOf(this));
				const eventTypes = this.getNodeParameter('events', []) as string[];
				try {
					const endpoint = (await anyPressApiRequest.call(this, 'POST', '/v1/webhooks', storefront, {
						url: this.getNodeWebhookUrl('default') as string,
						description: `n8n: ${this.getWorkflow().name ?? 'workflow'}`.slice(0, 200),
						eventTypes,
					})) as IDataObject;
					if (typeof endpoint.id !== 'string' || typeof endpoint.secret !== 'string') {
						throw new NodeOperationError(this.getNode(), "AnyPress didn't return the webhook's ID and secret", {
							description: 'Turn the workflow off and on again. If it keeps happening, write to support@anypress.io.',
						});
					}
					const data = this.getWorkflowStaticData('node') as StaticData;
					data.webhookId = endpoint.id;
					data.webhookSecret = endpoint.secret;
				} catch (error) {
					throw asApiError(this, error);
				}
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const data = this.getWorkflowStaticData('node') as StaticData;
				if (data.webhookId) {
					const storefront = storefrontQuery(storefrontOf(this));
					await removeEndpoint(this, data.webhookId, storefront);
				}
				delete data.webhookId;
				delete data.webhookSecret;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const req = this.getRequestObject();
		const data = this.getWorkflowStaticData('node') as StaticData;
		const raw = (req as { rawBody?: Buffer }).rawBody;
		if (!raw) {
			// Standard Webhooks signs the raw body; a body rebuilt from parsed JSON can't be checked against it.
			throw new NodeOperationError(this.getNode(), "n8n didn't pass the request's raw body, so its signature can't be checked", {
				description: 'Turn the workflow off and on again. If it keeps happening, report it with your n8n version.',
			});
		}
		const rawBody = raw.toString('utf8');

		if (!data.webhookSecret || !verifySignature(data.webhookSecret, req.headers, rawBody)) {
			const res = this.getResponseObject();
			res.status(401).json({ message: 'The webhook signature does not match' });
			return { noWebhookResponse: true };
		}

		const event = JSON.parse(rawBody) as IDataObject;
		const eventId = req.headers['webhook-id'];
		return {
			workflowData: [
				this.helpers.returnJsonArray([eventToItem(event, Array.isArray(eventId) ? eventId[0] : eventId)]),
			],
		};
	}
}

/** The storefront picked on the node: top level in version 1, in Options from 1.1. */
function storefrontOf(hook: IHookFunctions): string {
	const name = hook.getNode().typeVersion < 1.1 ? 'storefront' : 'options.storefront';
	return hook.getNodeParameter(name, '') as string;
}

/** Whether a registered endpoint still points at this node, for the events it now listens to. */
function matches(endpoint: IDataObject, hook: IHookFunctions): boolean {
	if (endpoint.url !== hook.getNodeWebhookUrl('default')) return false;
	const wanted = [...(hook.getNodeParameter('events', []) as string[])].sort();
	// The API always returns eventTypes (WebhookEndpoint in openapi/webhooks.yaml). Anything else doesn't match.
	if (!Array.isArray(endpoint.eventTypes)) return false;
	const registered = [...(endpoint.eventTypes as string[])].sort();
	return JSON.stringify(registered) === JSON.stringify(wanted);
}

/** Deletes an endpoint. One that is already gone (removed on the dashboard, say) is what we wanted. */
async function removeEndpoint(hook: IHookFunctions, id: string, storefront: IDataObject): Promise<void> {
	try {
		await anyPressApiRequest.call(hook, 'DELETE', `/v1/webhooks/${encodeURIComponent(id)}`, storefront);
	} catch (error) {
		if (httpCodeOf(error) !== '404') throw asApiError(hook, error);
	}
}

function asApiError(hook: IHookFunctions, error: unknown): NodeApiError | NodeOperationError {
	return error instanceof NodeApiError || error instanceof NodeOperationError
		? error
		: new NodeApiError(hook.getNode(), error as JsonObject);
}

