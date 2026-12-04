import { createHmac } from 'crypto';
import { describe, expect, it } from 'vitest';
import { verifySignature } from '../nodes/AnyPress/shared/webhooks';

// A fake secret: base64 of "test-key-000-test-key-000-000000".
const SECRET = `whsec_${Buffer.from('test-key-000-test-key-000-000000').toString('base64')}`;
const NOW = 1_800_000_000;

function sign(id: string, timestamp: number, body: string, secret = SECRET): string {
	const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
	return `v1,${createHmac('sha256', key).update(`${id}.${timestamp}.${body}`).digest('base64')}`;
}

function headers(id: string, timestamp: number, signature: string) {
	return { 'webhook-id': id, 'webhook-timestamp': String(timestamp), 'webhook-signature': signature };
}

describe('verifySignature', () => {
	const body = '{"type":"tenant.ready","data":{}}';

	it('accepts a request signed with the secret', () => {
		expect(verifySignature(SECRET, headers('msg_1', NOW, sign('msg_1', NOW, body)), body, NOW)).toBe(true);
	});

	it('accepts any matching signature in a space-separated list', () => {
		const list = `v1,bm90LWl0 ${sign('msg_1', NOW, body)}`;
		expect(verifySignature(SECRET, headers('msg_1', NOW, list), body, NOW)).toBe(true);
	});

	it('refuses a changed body', () => {
		expect(verifySignature(SECRET, headers('msg_1', NOW, sign('msg_1', NOW, body)), `${body} `, NOW)).toBe(false);
	});

	it('refuses another secret', () => {
		const other = `whsec_${Buffer.from('another-fake-secret-000').toString('base64')}`;
		expect(verifySignature(SECRET, headers('msg_1', NOW, sign('msg_1', NOW, body, other)), body, NOW)).toBe(false);
	});

	it('refuses a timestamp more than five minutes off', () => {
		const old = NOW - 301;
		expect(verifySignature(SECRET, headers('msg_1', old, sign('msg_1', old, body)), body, NOW)).toBe(false);
	});

	it('refuses missing headers and other versions', () => {
		expect(verifySignature(SECRET, {}, body, NOW)).toBe(false);
		const v2 = sign('msg_1', NOW, body).replace(/^v1,/, 'v2,');
		expect(verifySignature(SECRET, headers('msg_1', NOW, v2), body, NOW)).toBe(false);
	});
});
