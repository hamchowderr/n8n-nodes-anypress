import type { IN8nHttpFullResponse, INode } from 'n8n-workflow';
import { vi } from 'vitest';

export const node: INode = {
	id: 'node-1',
	name: 'AnyPress',
	type: 'n8n-nodes-anypress.anyPress',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

export const credentials = {
	apiKey: 'test-key-000',
	apiSecret: 'test-secret-000',
	baseUrl: 'https://api.example.com/',
};

/** A full response, as `httpRequestWithAuthentication` returns with `returnFullResponse`. */
export function reply(statusCode: number, body: unknown = {}): IN8nHttpFullResponse {
	return { statusCode, body, headers: {} } as IN8nHttpFullResponse;
}

/** `helpers.httpRequestWithAuthentication` answering each call with the next reply. */
export function httpMock(...replies: IN8nHttpFullResponse[]) {
	const mock = vi.fn();
	for (const r of replies) mock.mockResolvedValueOnce(r);
	return mock;
}
