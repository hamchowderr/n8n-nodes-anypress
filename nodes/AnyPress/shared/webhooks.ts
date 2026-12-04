import { createHmac, timingSafeEqual } from 'crypto';
import type { IDataObject, INodePropertyOptions } from 'n8n-workflow';
import { withUrl } from './site';

/** Every site event the API sends (docs/webhooks.md in the API repository). */
export const SITE_EVENTS: INodePropertyOptions[] = [
	{ name: 'Site Ready', value: 'tenant.ready', description: 'A new site is built and answering' },
	{ name: 'Site Failed', value: 'tenant.failed', description: 'A change still failed after its retries' },
	{ name: 'Site Updated', value: 'tenant.updated', description: 'Its options, size or email packs were applied' },
	{ name: 'Domains Changed', value: 'tenant.domains_changed', description: 'Its domains were applied' },
	{ name: 'Version Changed', value: 'tenant.version_changed', description: 'It moved to another version' },
	{ name: 'Site Suspended', value: 'tenant.suspended', description: 'Taken offline' },
	{ name: 'Site Resumed', value: 'tenant.resumed', description: 'Back online' },
	{ name: 'Moved-In Site Live', value: 'tenant.live', description: 'A site moved in went live: its hold ended' },
	{ name: 'Site Deleted', value: 'tenant.deleted', description: 'The site is gone' },
	{ name: 'Site Restored', value: 'tenant.restored', description: 'A deleted site is back from its backup' },
	{ name: 'Site Rolled Back', value: 'tenant.rolled_back', description: 'A live site went back to one of its backups' },
	{ name: 'Backup Completed', value: 'tenant.backup_completed', description: 'A backup finished, nightly ones included' },
	{ name: 'Backup Failed', value: 'tenant.backup_failed', description: 'A backup failed' },
];

/**
 * Checks a webhook request from AnyPress (Standard Webhooks signing): `v1,` and the base64
 * HMAC-SHA256 of `<webhook-id>.<webhook-timestamp>.<raw body>`, keyed by the base64-decoded part of
 * the secret after `whsec_`. A timestamp more than five minutes off is refused, so an old request
 * can't be sent again.
 */
export function verifySignature(
	secret: string,
	headers: Record<string, string | string[] | undefined>,
	rawBody: string,
	nowSeconds = Date.now() / 1000,
): boolean {
	const header = (name: string) => {
		const value = headers[name];
		return Array.isArray(value) ? value[0] : value;
	};
	const id = header('webhook-id');
	const timestamp = header('webhook-timestamp');
	const signatures = header('webhook-signature');
	if (!id || !timestamp || !signatures || !/^\d+$/.test(timestamp)) return false;
	if (Math.abs(nowSeconds - Number(timestamp)) > 300) return false;
	const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
	const expected = Buffer.from(createHmac('sha256', key).update(`${id}.${timestamp}.${rawBody}`).digest('base64'));
	return signatures.split(' ').some((signature) => {
		const [version, value] = signature.split(',');
		if (version !== 'v1' || !value) return false;
		const given = Buffer.from(value);
		return given.length === expected.length && timingSafeEqual(given, expected);
	});
}

/** One flat item from a webhook event: the event's own fields, then the site's, then its address. */
export function eventToItem(event: IDataObject, eventId: string | undefined): IDataObject {
	const data = (event.data ?? {}) as IDataObject;
	const { tenant, version, ...rest } = data;
	const item: IDataObject = { event: event.type, eventId: eventId ?? null, timestamp: event.timestamp, ...rest };
	if (tenant && typeof tenant === 'object') Object.assign(item, withUrl(tenant as IDataObject));
	if (version && typeof version === 'object') item.version = version;
	return item;
}
