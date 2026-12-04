import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	IN8nHttpFullResponse,
} from 'n8n-workflow';
import { anyPressApiError, type ErrorContext } from './errors';

export const CREDENTIAL_TYPE = 'anyPressApi';
export const DEFAULT_BASE_URL = 'https://api.anypress.io';

type RequestContext = IExecuteFunctions | ILoadOptionsFunctions | IHookFunctions;

/**
 * The one request helper for both nodes. `path` starts with `/v1`; the credential's API Address
 * is put in front and the credential signs the request (Basic auth). Any answer of 300 or more
 * becomes a NodeApiError from `anyPressApiError`, with `httpCode` set.
 */
export async function anyPressApiRequest<T = unknown>(
	this: RequestContext,
	method: IHttpRequestMethods,
	path: string,
	qs: IDataObject = {},
	body?: IDataObject,
	context: ErrorContext = {},
): Promise<T> {
	const credentials = await this.getCredentials(CREDENTIAL_TYPE);
	const baseUrl = String(credentials.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
	const options: IHttpRequestOptions = {
		method,
		url: `${baseUrl}${path}`,
		qs,
		json: true,
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
	};
	if (body !== undefined) options.body = body;

	const response = (await this.helpers.httpRequestWithAuthentication.call(
		this,
		CREDENTIAL_TYPE,
		options,
	)) as IN8nHttpFullResponse;

	if (response.statusCode >= 300) {
		throw anyPressApiError(this.getNode(), response.statusCode, response.body, context);
	}
	return response.body as T;
}

/** The storefront query a partner key needs on every site and webhook call. A storefront's own key ignores it. */
export function storefrontQuery(storefront: string): IDataObject {
	return storefront ? { productId: storefront } : {};
}

/** The HTTP status a NodeApiError from `anyPressApiRequest` carries, as a string. */
export function httpCodeOf(error: unknown): string | undefined {
	const code = (error as { httpCode?: unknown } | undefined)?.httpCode;
	return code === undefined || code === null ? undefined : String(code);
}
