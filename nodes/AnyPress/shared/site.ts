import type { IDataObject } from 'n8n-workflow';

/** A site's `statusCode` in the API. */
export const STATUS = { Pending: 0, Done: 1, Failed: 2, Removing: 3 } as const;

/** A site as the API lists it, plus its address with https:// in front. */
export function withUrl(tenant: IDataObject): IDataObject {
	const domain = tenant.domainName;
	return { ...tenant, url: typeof domain === 'string' && domain ? `https://${domain}` : null };
}
