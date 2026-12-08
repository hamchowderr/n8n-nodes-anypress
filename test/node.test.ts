import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnyPress } from '../nodes/AnyPress/AnyPress.node';
import { credentials, httpMock, node, reply } from './helpers/context';

// Wait Until Ready sleeps 10 s between checks: make sleep instant and move a fake clock instead.
let clock = 0;
vi.mock('n8n-workflow', async (importOriginal) => {
	const actual = await importOriginal<typeof import('n8n-workflow')>();
	return { ...actual, sleep: vi.fn(async (ms: number) => void (clock += ms)) };
});

beforeEach(() => {
	clock = 1_000_000;
	vi.spyOn(Date, 'now').mockImplementation(() => clock);
});
afterEach(() => vi.restoreAllMocks());

const defaults: IDataObject = {
	resource: 'site',
	operation: 'create',
	storefront: '',
	name: 'Rose and Fern',
	externalId: '',
	email: 'nathan@example.com',
	waitUntilReady: false,
	additionalFields: {},
	findBy: 'externalId',
	ref: 'order-1',
	siteId: '',
	takeBackup: true,
};

function run(items: IDataObject[], http: ReturnType<typeof httpMock>, continueOnFail = false) {
	const ctx = {
		getInputData: () => items.map(() => ({ json: {} })),
		getNodeParameter: (name: string, i: number, fallback?: unknown) => {
			const params = { ...defaults, ...items[i] };
			return name in params ? params[name] : fallback;
		},
		getNode: () => node,
		getCredentials: async () => credentials,
		continueOnFail: () => continueOnFail,
		helpers: { httpRequestWithAuthentication: http },
	} as unknown as IExecuteFunctions;
	return new AnyPress().execute.call(ctx);
}

const sent = (http: ReturnType<typeof httpMock>, call = 0) => http.mock.calls[call][1] as IDataObject;

describe('Site: Create', () => {
	it('sends the site and the client login', async () => {
		const http = httpMock(reply(200, { id: 't1', externalId: 'order-1' }));
		const [[item]] = await run(
			[
				{
					externalId: ' order-1 ',
					additionalFields: { username: 'nathan', role: 'editor', size: 'medium', notifyOwner: true, groupName: ' ' },
				},
			],
			http,
		);
		expect(sent(http)).toMatchObject({ method: 'POST', url: 'https://api.example.com/v1/tenants', qs: {} });
		expect(sent(http).body).toEqual({
			name: 'Rose and Fern',
			externalId: 'order-1',
			wordPressUserEmail: 'nathan@example.com',
			wordPressUserName: 'nathan',
			wordPressUserRole: 'editor',
			size: 'medium',
			notifyOwner: true,
		});
		expect(item).toEqual({ json: { id: 't1', externalId: 'order-1' }, pairedItem: { item: 0 } });
	});

	it('uses the email as username and Administrator as role by default', async () => {
		const http = httpMock(reply(200, { id: 't1' }));
		await run([{}], http);
		expect(sent(http).body).toMatchObject({ wordPressUserName: 'nathan@example.com', wordPressUserRole: 'administrator' });
	});

	it('sends productId for a partner key', async () => {
		const http = httpMock(reply(200, { id: 't1' }));
		await run([{ storefront: 'p1' }], http);
		expect(sent(http).qs).toEqual({ productId: 'p1' });
	});

	it('refuses an email that is not one before calling the API', async () => {
		const http = httpMock();
		await expect(run([{ email: 'nathan' }], http)).rejects.toBeInstanceOf(NodeOperationError);
		expect(http).not.toHaveBeenCalled();
	});

	it('waits until the site is ready', async () => {
		const http = httpMock(
			reply(200, { id: 't1' }),
			reply(200, [{ id: 't1', statusCode: 0 }]),
			reply(200, [{ id: 't1', statusCode: 1, domainName: 'rose.anypress.site' }]),
		);
		const [[item]] = await run([{ waitUntilReady: true }], http);
		expect(sent(http, 1).qs).toEqual({ tenantId: 't1' });
		expect(item.json).toMatchObject({ id: 't1', url: 'https://rose.anypress.site', created: { id: 't1' } });
	});

	it('stops waiting when the build failed', async () => {
		const http = httpMock(reply(200, { id: 't1' }), reply(200, [{ id: 't1', statusCode: 2 }]));
		await expect(run([{ waitUntilReady: true }], http)).rejects.toThrow('failed to build');
	});

	it('gives up after the wait timeout', async () => {
		const http = vi.fn(async (_type: string, options: IDataObject) =>
			options.method === 'POST' ? reply(200, { id: 't1' }) : reply(200, [{ id: 't1', statusCode: 0 }]),
		);
		await expect(run([{ waitUntilReady: true, additionalFields: { waitMinutes: 1 } }], http)).rejects.toThrow(
			'not ready in time',
		);
		expect(http.mock.calls.length).toBeLessThanOrEqual(8);
	});
});

describe('site by reference or ID', () => {
	it('gets a site with its address', async () => {
		const http = httpMock(reply(200, [{ id: 't1', domainName: 'rose.anypress.site' }]));
		const [[item]] = await run([{ operation: 'get' }], http);
		expect(sent(http)).toMatchObject({ method: 'GET', url: 'https://api.example.com/v1/tenants', qs: { externalId: 'order-1' } });
		expect(item.json.url).toBe('https://rose.anypress.site');
	});

	it('says when no site matches', async () => {
		await expect(run([{ operation: 'get' }], httpMock(reply(200, [])))).rejects.toThrow(
			'No site has the reference "order-1" [item 0]',
		);
	});

	it('refuses an empty reference before calling the API', async () => {
		const http = httpMock();
		await expect(run([{ operation: 'get', ref: '  ' }], http)).rejects.toThrow("'Your Reference' is empty");
		expect(http).not.toHaveBeenCalled();
	});

	it.each([
		['suspend', 'POST', '/v1/tenants/suspend', { takeBackup: false }],
		['resume', 'POST', '/v1/tenants/resume', undefined],
		['delete', 'DELETE', '/v1/tenants', undefined],
	])('%s calls %s %s by site ID', async (operation, method, path, body) => {
		const http = httpMock(reply(200, { id: 't1' }));
		const [[item]] = await run([{ operation, findBy: 'tenantId', siteId: 't1', storefront: 'p1', takeBackup: false }], http);
		expect(sent(http)).toMatchObject({ method, url: `https://api.example.com${path}`, qs: { tenantId: 't1', productId: 'p1' } });
		expect(sent(http).body).toEqual(body);
		if (operation === 'delete') expect(item.json).toEqual({ deleted: true, tenantId: 't1' });
	});
});

describe('Simplify (version 1.1)', () => {
	const site = {
		tenantId: 't1',
		id: 't1',
		externalId: 'order-1',
		name: 'Rose and Fern',
		versionId: 'v-1',
		versionName: 'v1.1.68',
		basedOnSnapshotId: 's-1',
		snapshotName: 'Store',
		dateCreated: '2026-12-04T00:36:10Z',
		dateChanged: '2026-12-04T00:39:43Z',
		domainName: 'rose.anypress.site',
		redirectDomains: [],
		statusCode: 1,
		statusName: 'Done',
		size: 'small',
		isSuspended: false,
		dateSuspended: null,
		onHold: false,
		progress: null,
	};
	const lean = {
		id: 't1',
		externalId: 'order-1',
		name: 'Rose and Fern',
		url: 'https://rose.anypress.site',
		statusName: 'Done',
		isSuspended: false,
		size: 'small',
		versionName: 'v1.1.68',
		dateCreated: '2026-12-04T00:36:10Z',
	};

	it('returns only the main fields of a site from Get', async () => {
		const [[item]] = await run(
			[{ operation: 'get', simplify: true }],
			httpMock(reply(200, [site])),
		);
		expect(item.json).toEqual(lean);
	});

	it('returns the finished site without the create answer from Create', async () => {
		const http = httpMock(reply(200, { id: 't1', externalId: 'order-1' }), reply(200, [site]));
		const [[item]] = await run([{ waitUntilReady: true, simplify: true }], http);
		expect(item.json).toEqual(lean);
	});

	it('keeps the full answer when Simplify is off, as version 1 does', async () => {
		const [[item]] = await run(
			[{ operation: 'get', simplify: false }],
			httpMock(reply(200, [site])),
		);
		expect(item.json).toMatchObject({ ...site, url: 'https://rose.anypress.site' });
	});

	it('leaves Suspend, Resume and Delete answers alone', async () => {
		const [[item]] = await run(
			[{ operation: 'resume', simplify: true }],
			httpMock(reply(200, { tenantId: 't1', externalId: 'order-1' })),
		);
		expect(item.json).toEqual({ tenantId: 't1', externalId: 'order-1' });
	});
});

describe('item handling', () => {
	it('keeps going with continueOnFail and pairs every item', async () => {
		const http = httpMock(reply(401), reply(200, [{ id: 't2' }]));
		const [items] = await run([{ operation: 'get' }, { operation: 'get', ref: 'order-2' }], http, true);
		expect(items).toHaveLength(2);
		expect(items[0].json.error).toContain("didn't accept the API key");
		expect(items[0].pairedItem).toEqual({ item: 0 });
		expect(items[1].pairedItem).toEqual({ item: 1 });
	});

	it('throws the API answer as a NodeApiError naming the item', async () => {
		const call = run([{}, {}], httpMock(reply(200, { id: 't1' }), reply(409, { message: 'externalId x is in use' })));
		await expect(call).rejects.toBeInstanceOf(NodeApiError);
		await expect(call).rejects.toThrow('[item 1]');
	});
});

describe('Version 1.2: optional fields in collections', () => {
	/** Version 1.2 has no top-level storefront, reference, wait or backup fields; n8n reads collection fields by path. */
	function run12(params: IDataObject, http: ReturnType<typeof httpMock>) {
		const values: IDataObject = {
			resource: 'site',
			operation: 'create',
			name: 'Rose and Fern',
			email: 'nathan@example.com',
			additionalFields: {},
			options: {},
			findBy: 'externalId',
			ref: 'order-1',
			simplify: false,
			...params,
		};
		const ctx = {
			getInputData: () => [{ json: {} }],
			getNodeParameter: (name: string, _i: number, fallback?: unknown) => {
				const [head, child] = name.split('.');
				const value = values[head];
				if (child === undefined) return value === undefined ? fallback : value;
				const nested = (value as IDataObject | undefined)?.[child];
				return nested === undefined ? fallback : nested;
			},
			getNode: () => ({ ...node, typeVersion: 1.2 }),
			getCredentials: async () => credentials,
			continueOnFail: () => false,
			helpers: { httpRequestWithAuthentication: http },
		} as unknown as IExecuteFunctions;
		return new AnyPress().execute.call(ctx);
	}

	it('Create reads storefront, reference and wait from Additional Fields', async () => {
		const site = { tenantId: 't1', id: 't1', statusCode: 1, domains: ['rose.anypress.site'] };
		const http = httpMock(reply(200, { id: 't1' }), reply(200, [site]));
		await run12({ additionalFields: { storefront: 'p1', externalId: ' order-1 ', waitUntilReady: true } }, http);
		expect(sent(http)).toMatchObject({ method: 'POST', qs: { productId: 'p1' } });
		expect(sent(http).body).toMatchObject({ externalId: 'order-1' });
		expect(sent(http, 1)).toMatchObject({ method: 'GET', qs: { productId: 'p1', tenantId: 't1' } });
	});

	it('Create with nothing added answers at once with no storefront or reference', async () => {
		const http = httpMock(reply(200, { id: 't1' }));
		await run12({}, http);
		expect(http).toHaveBeenCalledTimes(1);
		expect(sent(http).qs).toEqual({});
		expect(sent(http).body).not.toHaveProperty('externalId');
	});

	it('Suspend backs up first unless Options turns it off', async () => {
		const on = httpMock(reply(200, { id: 't1' }));
		await run12({ operation: 'suspend' }, on);
		expect(sent(on).body).toEqual({ takeBackup: true });

		const off = httpMock(reply(200, { id: 't1' }));
		await run12({ operation: 'suspend', options: { takeBackup: false, storefront: 'p1' } }, off);
		expect(sent(off).body).toEqual({ takeBackup: false });
		expect(sent(off).qs).toMatchObject({ productId: 'p1' });
	});

	it('Get reads the storefront from Options', async () => {
		const http = httpMock(reply(200, [{ id: 't1' }]));
		await run12({ operation: 'get', options: { storefront: 'p1' } }, http);
		expect(sent(http).qs).toEqual({ productId: 'p1', externalId: 'order-1' });
	});
});
