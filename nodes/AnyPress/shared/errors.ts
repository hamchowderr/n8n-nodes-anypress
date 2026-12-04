import type { Failure, IDataObject, INode, JsonObject } from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

export interface ErrorContext {
	itemIndex?: number;
}

function asObject(body: unknown): IDataObject {
	if (body && typeof body === 'object' && !Array.isArray(body)) return body as IDataObject;
	if (typeof body === 'string' && body.trim().startsWith('{')) {
		try {
			return JSON.parse(body) as IDataObject;
		} catch {
			return { message: body };
		}
	}
	return typeof body === 'string' && body !== '' ? { message: body } : {};
}

function withItem(message: string, itemIndex?: number): string {
	return itemIndex === undefined ? message : `${message} [item ${itemIndex}]`;
}

/**
 * Builds the NodeApiError for an AnyPress answer that isn't a success. The API answers
 * `{ statusCode, message }` (ExceptionResult); 401 and 403 have no body.
 * The message says what happened; the description says how to fix it (n8n UX guidelines).
 */
export function anyPressApiError(
	node: INode,
	statusCode: number,
	responseBody: unknown,
	context: ErrorContext = {},
): NodeApiError {
	const body = asObject(responseBody);
	const vendorMessage = typeof body.message === 'string' ? body.message : '';
	const { itemIndex } = context;
	const build = (message: string, description: string, failure?: Failure) =>
		new NodeApiError(node, { ...body, httpCode: String(statusCode) } as JsonObject, {
			message: withItem(message, itemIndex),
			description,
			httpCode: String(statusCode),
			itemIndex,
			...(failure ? { failure } : {}),
		});

	if (statusCode === 401) {
		return build(
			"AnyPress didn't accept the API key and secret",
			"Check 'API Key' and 'API Secret' in the credential. The secret is shown only once, when the key is made; if it is lost, make a new key at app.anypress.io.",
			{ cause: 'credential-invalid' },
		);
	}

	if (statusCode === 403) {
		return build(
			"The API key isn't allowed to do this",
			"A storefront's own key works only on that storefront. To work on other storefronts in a reseller account, use a partner key and choose the storefront in 'Storefront Name or ID'.",
			{ cause: 'configuration-invalid' },
		);
	}

	if (statusCode === 400 && /productId/i.test(vendorMessage)) {
		return build(
			'A partner key needs a storefront',
			"Choose the storefront in 'Storefront Name or ID', then run the node again.",
		);
	}

	if (statusCode === 404) {
		return build(
			vendorMessage || "AnyPress couldn't find that",
			'Check the ID in the node parameters. It may have been deleted.',
			{ cause: 'configuration-invalid' },
		);
	}

	if (statusCode === 409) {
		return build(
			vendorMessage || 'That reference is already in use',
			"'Your Reference' already belongs to another site, or that site is being removed. Use a different reference, or Get the site that has it.",
		);
	}

	if (statusCode === 400 || statusCode === 422) {
		return build(
			vendorMessage || "AnyPress didn't accept the data sent",
			'Check the values in the node parameters and run the node again.',
		);
	}

	if (statusCode === 429) {
		return build(
			'AnyPress is limiting requests from this address',
			'Too many requests were sent with a wrong API key. Check the credential, wait a few minutes and run the node again.',
			{ cause: 'rate-limited' },
		);
	}

	if (statusCode >= 500) {
		return build(
			`AnyPress couldn't complete the request (HTTP ${statusCode})`,
			'Wait a moment and run the node again. If it keeps happening, write to support@anypress.io.',
			{ cause: 'temporarily-unavailable' },
		);
	}

	return build(
		vendorMessage || `AnyPress answered HTTP ${statusCode}`,
		'Check the node parameters and the credential, then run the node again.',
	);
}
