import type { IExecuteFunctions, ILoadOptionsFunctions } from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { getStorefronts } from '../nodes/AnyPress/shared/loadOptions';
import { anyPressApiRequest, storefrontQuery } from '../nodes/AnyPress/shared/transport';
import { credentials, httpMock, node, reply } from './helpers/context';

function context(http: ReturnType<typeof httpMock>) {
	return {
		getNode: () => node,
		getCredentials: async () => credentials,
		helpers: { httpRequestWithAuthentication: http },
	};
}

describe('anyPressApiRequest', () => {
	it('signs through the credential and joins the API address', async () => {
		const http = httpMock(reply(200, [{ id: 't1' }]));
		const ctx = context(http) as unknown as IExecuteFunctions;
		const result = await anyPressApiRequest.call(ctx, 'GET', '/v1/tenants', { tenantId: 't1' });
		expect(result).toEqual([{ id: 't1' }]);
		const [credentialType, options] = http.mock.calls[0];
		expect(credentialType).toBe('anyPressApi');
		expect(options).toMatchObject({
			method: 'GET',
			url: 'https://api.example.com/v1/tenants',
			qs: { tenantId: 't1' },
			json: true,
			returnFullResponse: true,
			ignoreHttpStatusErrors: true,
		});
		expect(options).not.toHaveProperty('body');
	});

	it('falls back to the public API address', async () => {
		const http = httpMock(reply(200, {}));
		const ctx = {
			...context(http),
			getCredentials: async () => ({ ...credentials, baseUrl: '' }),
		} as unknown as IExecuteFunctions;
		await anyPressApiRequest.call(ctx, 'POST', '/v1/tenants', {}, { name: 'Rose' });
		expect(http.mock.calls[0][1]).toMatchObject({ url: 'https://api.anypress.io/v1/tenants', body: { name: 'Rose' } });
	});

	it('throws a NodeApiError with httpCode and item on a failed answer', async () => {
		const http = httpMock(reply(409, { statusCode: 409, message: 'externalId x is already in use' }));
		const ctx = context(http) as unknown as IExecuteFunctions;
		const call = anyPressApiRequest.call(ctx, 'POST', '/v1/tenants', {}, {}, { itemIndex: 1 });
		await expect(call).rejects.toBeInstanceOf(NodeApiError);
		await expect(call).rejects.toMatchObject({ httpCode: '409' });
	});
});

describe('storefrontQuery', () => {
	it('sends productId only when a storefront is chosen', () => {
		expect(storefrontQuery('')).toEqual({});
		expect(storefrontQuery('p1')).toEqual({ productId: 'p1' });
	});
});

describe('getStorefronts', () => {
	it('lists a partner account\'s storefronts by name', async () => {
		const http = httpMock(reply(200, [{ id: 'b', name: 'Zinnia' }, { id: 'a', name: 'Aster' }]));
		const ctx = context(http) as unknown as ILoadOptionsFunctions;
		expect(await getStorefronts.call(ctx)).toEqual([
			{ name: 'Aster', value: 'a' },
			{ name: 'Zinnia', value: 'b' },
		]);
	});

	it("offers only the key's own storefront when the key can't list them (403)", async () => {
		const ctx = context(httpMock(reply(403))) as unknown as ILoadOptionsFunctions;
		expect(await getStorefronts.call(ctx)).toEqual([{ name: "This Key's Own Storefront", value: '' }]);
	});

	it('passes other failures on', async () => {
		const ctx = context(httpMock(reply(401))) as unknown as ILoadOptionsFunctions;
		await expect(getStorefronts.call(ctx)).rejects.toMatchObject({ httpCode: '401' });
	});
});
