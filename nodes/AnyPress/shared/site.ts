import type { IDataObject } from 'n8n-workflow';

/** A site's `statusCode` in the API. */
export const STATUS = { Pending: 0, Done: 1, Failed: 2, Removing: 3 } as const;

/** A site as the API lists it, plus its address with https:// in front. */
export function withUrl(tenant: IDataObject): IDataObject {
	const domain = tenant.domainName;
	return { ...tenant, url: typeof domain === 'string' && domain ? `https://${domain}` : null };
}

/** The fields of a site most workflows and AI agents need, for the Simplify option. */
const SIMPLE_FIELDS = [
	'id',
	'externalId',
	'name',
	'url',
	'statusName',
	'isSuspended',
	'size',
	'versionName',
	'dateCreated',
] as const;

/** A site with only its main fields. A Create answered before the build finished keeps its ID and reference. */
export function simplifySite(site: IDataObject): IDataObject {
	const simple: IDataObject = {};
	for (const field of SIMPLE_FIELDS) {
		if (site[field] !== undefined) simple[field] = site[field];
	}
	return simple;
}
