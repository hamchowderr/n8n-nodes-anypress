import { describe, expect, it } from 'vitest';
import { anyPressApiError } from '../nodes/AnyPress/shared/errors';
import { node } from './helpers/context';

describe('anyPressApiError', () => {
	it.each([
		[401, undefined, 'credential-invalid', "Check 'API Key'"],
		[403, undefined, 'configuration-invalid', 'partner key'],
		[429, { statusCode: 429, message: 'Too many wrong API keys' }, 'rate-limited', 'wait a few minutes'],
		[503, undefined, 'temporarily-unavailable', 'run the node again'],
	])('maps %i with a cause and a fix', (status, body, cause, fix) => {
		const error = anyPressApiError(node, status, body);
		expect(error.httpCode).toBe(String(status));
		expect(error.description).toContain(fix);
		expect(error.failure?.cause).toBe(cause);
	});

	it('names the item', () => {
		expect(anyPressApiError(node, 401, undefined, { itemIndex: 3 }).message).toContain('[item 3]');
	});

	it('turns the missing productId 400 into a storefront hint', () => {
		const error = anyPressApiError(node, 400, {
			statusCode: 400,
			message: 'productId is required with a partner key',
		});
		expect(error.message).toBe('A partner key needs a storefront');
		expect(error.description).toContain("'Storefront Name or ID'");
	});

	it('keeps the API message on other 400s', () => {
		const error = anyPressApiError(node, 400, { statusCode: 400, message: 'Domain a.com is already in use' });
		expect(error.message).toBe('Domain a.com is already in use');
	});

	it('explains a reference clash on 409', () => {
		const error = anyPressApiError(node, 409, {
			statusCode: 409,
			message: 'externalId order-1 is already in use by another store',
		});
		expect(error.message).toContain('order-1');
		expect(error.description).toContain("'Your Reference'");
	});

	it('reads the message from a JSON error body', () => {
		expect(anyPressApiError(node, 404, { statusCode: 404, message: 'Webhook not found' }).message).toBe(
			'Webhook not found',
		);
	});

	it('never uses the banned words in its own copy', () => {
		for (const status of [400, 401, 403, 404, 409, 429, 500, 418]) {
			const error = anyPressApiError(node, status, undefined);
			expect(`${error.message} ${error.description}`).not.toMatch(/\b(error|problem|failure|mistake)\b/i);
		}
	});
});
