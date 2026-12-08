import { createHmac } from 'crypto';
import type { IDataObject, IHookFunctions, IWebhookFunctions } from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import { eventToItem } from '../nodes/AnyPress/shared/webhooks';
import { AnyPressTrigger } from '../nodes/AnyPressTrigger/AnyPressTrigger.node';
import { credentials, httpMock, node, reply } from './helpers/context';

const URL = 'https://n8n.example.com/webhook/abc/webhook';
const SECRET = `whsec_${Buffer.from('test-key-000-test-key-000-000000').toString('base64')}`;
const hooks = new AnyPressTrigger().webhookMethods.default;

function hook(http: ReturnType<typeof httpMock>, staticData: IDataObject, params: IDataObject = {}) {
	const values: IDataObject = { storefront: '', events: ['tenant.ready'], ...params };
	return {
		getWorkflowStaticData: () => staticData,
		getNodeParameter: (name: string, fallback?: unknown) => (name in values ? values[name] : fallback),
		getNodeWebhookUrl: () => URL,
		getWorkflow: () => ({ name: 'Onboarding' }),
		getNode: () => node,
		getCredentials: async () => credentials,
		helpers: { httpRequestWithAuthentication: http },
	} as unknown as IHookFunctions;
}

const call = (http: ReturnType<typeof httpMock>, n = 0) => http.mock.calls[n][1] as IDataObject;

describe('checkExists', () => {
	it('is false with nothing registered, without calling the API', async () => {
		const http = httpMock();
		expect(await hooks.checkExists.call(hook(http, {}))).toBe(false);
		expect(http).not.toHaveBeenCalled();
	});

	it('is true when the endpoint still points here for the same events', async () => {
		const http = httpMock(reply(200, { id: 'w1', url: URL, eventTypes: ['tenant.ready'] }));
		const data = { webhookId: 'w1', webhookSecret: SECRET };
		expect(await hooks.checkExists.call(hook(http, data, { storefront: 'p1' }))).toBe(true);
		expect(call(http)).toMatchObject({ method: 'GET', url: 'https://api.example.com/v1/webhooks/w1', qs: { productId: 'p1' } });
	});

	it('does not trust an endpoint read back without eventTypes, which the API always returns', async () => {
		const http = httpMock(reply(200, { id: 'w1', url: URL }), reply(200));
		expect(await hooks.checkExists.call(hook(http, { webhookId: 'w1', webhookSecret: SECRET }))).toBe(false);
	});

	it('removes an endpoint whose events changed, so create makes a new one', async () => {
		const http = httpMock(reply(200, { id: 'w1', url: URL, eventTypes: ['tenant.ready'] }), reply(200));
		const data: IDataObject = { webhookId: 'w1', webhookSecret: SECRET };
		expect(await hooks.checkExists.call(hook(http, data, { events: ['tenant.ready', 'tenant.failed'] }))).toBe(false);
		expect(call(http, 1)).toMatchObject({ method: 'DELETE', url: 'https://api.example.com/v1/webhooks/w1' });
		expect(data).toEqual({});
	});

	it('forgets an endpoint that is gone (404)', async () => {
		const data: IDataObject = { webhookId: 'w1', webhookSecret: SECRET };
		expect(await hooks.checkExists.call(hook(httpMock(reply(404)), data))).toBe(false);
		expect(data).toEqual({});
	});

	it('does not swallow other answers', async () => {
		const data = { webhookId: 'w1', webhookSecret: SECRET };
		await expect(hooks.checkExists.call(hook(httpMock(reply(401)), data))).rejects.toBeInstanceOf(NodeApiError);
		expect(data.webhookId).toBe('w1');
	});
});

describe('create', () => {
	it('registers this URL for the chosen events and keeps the secret', async () => {
		const http = httpMock(reply(201, { id: 'w1', secret: SECRET }));
		const data: IDataObject = {};
		expect(await hooks.create.call(hook(http, data, { events: ['tenant.ready', 'tenant.failed'] }))).toBe(true);
		expect(call(http)).toMatchObject({
			method: 'POST',
			url: 'https://api.example.com/v1/webhooks',
			body: { url: URL, description: 'n8n: Onboarding', eventTypes: ['tenant.ready', 'tenant.failed'] },
		});
		expect(data).toEqual({ webhookId: 'w1', webhookSecret: SECRET });
	});

	it('fails when the answer has no secret', async () => {
		await expect(hooks.create.call(hook(httpMock(reply(201, { id: 'w1' })), {}))).rejects.toThrow('ID and secret');
	});

	it('passes on a refused registration', async () => {
		const http = httpMock(reply(400, { message: 'Up to 10 webhook endpoints per storefront' }));
		await expect(hooks.create.call(hook(http, {}))).rejects.toThrow('Up to 10');
	});
});

describe('delete', () => {
	it('removes the endpoint and forgets it', async () => {
		const data: IDataObject = { webhookId: 'w1', webhookSecret: SECRET };
		const http = httpMock(reply(200));
		expect(await hooks.delete.call(hook(http, data))).toBe(true);
		expect(call(http)).toMatchObject({ method: 'DELETE', url: 'https://api.example.com/v1/webhooks/w1' });
		expect(data).toEqual({});
	});

	it('treats an endpoint that is already gone as removed', async () => {
		const data: IDataObject = { webhookId: 'w1', webhookSecret: SECRET };
		expect(await hooks.delete.call(hook(httpMock(reply(404)), data))).toBe(true);
	});

	it('does not swallow other answers', async () => {
		const data = { webhookId: 'w1', webhookSecret: SECRET };
		await expect(hooks.delete.call(hook(httpMock(reply(503)), data))).rejects.toBeInstanceOf(NodeApiError);
		expect(data.webhookId).toBe('w1');
	});
});

describe('webhook', () => {
	const body = JSON.stringify({
		type: 'tenant.ready',
		timestamp: '2026-12-02T09:00:00Z',
		data: { tenant: { id: 't1', domainName: 'rose.anypress.site' } },
	});

	function request(
		signature: (timestamp: string) => string,
		staticData: IDataObject = { webhookId: 'w1', webhookSecret: SECRET },
		withRawBody = true,
	) {
		const timestamp = String(Math.floor(Date.now() / 1000));
		const res = { status: vi.fn(() => res), json: vi.fn(() => res) };
		const ctx = {
			getRequestObject: () => ({
				rawBody: withRawBody ? Buffer.from(body) : undefined,
				body: JSON.parse(body),
				headers: { 'webhook-id': 'msg_1', 'webhook-timestamp': timestamp, 'webhook-signature': signature(timestamp) },
			}),
			getResponseObject: () => res,
			getNode: () => ({ name: 'AnyPress Trigger', type: 'n8n-nodes-anypress.anyPressTrigger' }),
			getWorkflowStaticData: () => staticData,
			helpers: { returnJsonArray: (items: IDataObject[]) => items.map((json) => ({ json })) },
		} as unknown as IWebhookFunctions;
		return { ctx, res };
	}

	const signed = (timestamp: string) => {
		const key = Buffer.from(SECRET.replace(/^whsec_/, ''), 'base64');
		return `v1,${createHmac('sha256', key).update(`msg_1.${timestamp}.${body}`).digest('base64')}`;
	};

	it('emits one flat item for a signed event', async () => {
		const { ctx } = request(signed);
		const result = await new AnyPressTrigger().webhook.call(ctx);
		expect(result.workflowData).toEqual([
			[
				{
					json: {
						event: 'tenant.ready',
						eventId: 'msg_1',
						timestamp: '2026-12-02T09:00:00Z',
						id: 't1',
						domainName: 'rose.anypress.site',
						url: 'https://rose.anypress.site',
					},
				},
			],
		]);
	});

	it('answers 401 and emits nothing for a bad signature', async () => {
		const { ctx, res } = request(() => 'v1,bm90LWl0');
		const result = await new AnyPressTrigger().webhook.call(ctx);
		expect(result).toEqual({ noWebhookResponse: true });
		expect(res.status).toHaveBeenCalledWith(401);
	});

	it('refuses to check a signature without the raw body', async () => {
		const { ctx } = request(signed, undefined, false);
		await expect(new AnyPressTrigger().webhook.call(ctx)).rejects.toThrow("didn't pass the request's raw body");
	});

	it('answers 401 when no secret is kept', async () => {
		const { ctx, res } = request(signed, {});
		await new AnyPressTrigger().webhook.call(ctx);
		expect(res.status).toHaveBeenCalledWith(401);
	});
});

describe('eventToItem', () => {
	it('keeps backup and failure details next to the site', () => {
		expect(
			eventToItem({ type: 'tenant.failed', timestamp: 't', data: { action: 'create', tenant: { id: 't1' } } }, undefined),
		).toEqual({ event: 'tenant.failed', eventId: null, timestamp: 't', action: 'create', id: 't1', url: null });
	});
});

describe('Version 1.1: storefront in Options', () => {
	it('registers the endpoint on the storefront picked in Options', async () => {
		const http = httpMock(reply(201, { id: 'w1', secret: SECRET }));
		const ctx = hook(http, {}, { options: { storefront: 'p1' } });
		const v11 = {
			...ctx,
			getNode: () => ({ ...node, typeVersion: 1.1 }),
			getNodeParameter: (name: string, fallback?: unknown) =>
				name === 'options.storefront' ? 'p1' : ctx.getNodeParameter(name, fallback),
		} as unknown as IHookFunctions;
		expect(await hooks.create.call(v11)).toBe(true);
		expect(call(http)).toMatchObject({ method: 'POST', qs: { productId: 'p1' } });
	});
});
