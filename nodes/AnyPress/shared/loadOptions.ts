import { NodeApiError } from 'n8n-workflow';
import type { ILoadOptionsFunctions, INodePropertyOptions, JsonObject } from 'n8n-workflow';
import { anyPressApiRequest, httpCodeOf } from './transport';

/**
 * The storefronts in a reseller account, for a partner key. A storefront's own key can't list
 * storefronts (403): it only ever works on its own, so the one choice is that.
 */
export async function getStorefronts(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const own: INodePropertyOptions = { name: "This Key's Own Storefront", value: '' };
	let products: Array<{ id: string; name: string }>;
	try {
		products = (await anyPressApiRequest.call(this, 'GET', '/v1/products')) as typeof products;
	} catch (error) {
		if (httpCodeOf(error) === '403') return [own];
		throw error instanceof NodeApiError ? error : new NodeApiError(this.getNode(), error as JsonObject);
	}
	return products
		.map((p) => ({ name: p.name, value: p.id }))
		.sort((a, b) => a.name.localeCompare(b.name));
}
