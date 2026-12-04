import { describe, expect, it } from 'vitest';
import { AnyPressApi } from '../credentials/AnyPressApi.credentials';
import { AnyPress } from '../nodes/AnyPress/AnyPress.node';
import { AnyPressTrigger } from '../nodes/AnyPressTrigger/AnyPressTrigger.node';
import packageJson from '../package.json';
import v011Credential from './fixtures/v0.1.1/AnyPressApi.json';
import v011Node from './fixtures/v0.1.1/AnyPress.json';
import v011Trigger from './fixtures/v0.1.1/AnyPressTrigger.json';
import {
	credentialSurface,
	nodeSurface,
	type ParameterSurface,
} from './helpers/surface';

/**
 * Saved 0.1.1 workflows must keep working (.claude/rules/compatibility.md).
 * Every parameter 0.1.1 had must still exist under the same name and display
 * conditions, with the same type and default, and every option value it offered.
 * New parameters and new option values are allowed.
 */
function expectCompatible(old: ParameterSurface[], current: ParameterSurface[], path: string) {
	for (const before of old) {
		const key = `${path}${before.name}`;
		const match = current.find(
			(p) => p.name === before.name && JSON.stringify(p.show) === JSON.stringify(before.show),
		);
		expect(match, `${key} (shown for ${JSON.stringify(before.show)}) is missing`).toBeDefined();
		if (!match) continue;
		expect(match.type, `${key} type`).toBe(before.type);
		expect(match.default, `${key} default`).toEqual(before.default);
		if (!before.required) expect(match.required, `${key} became required`).toBe(false);
		for (const value of before.options ?? []) {
			expect(match.options ?? [], `${key} lost option ${value}`).toContain(value);
		}
		if (before.children) expectCompatible(before.children, match.children ?? [], `${key}.`);
	}
}

describe('compatibility with 0.1.1', () => {
	it('keeps the package name and registered files', () => {
		expect(packageJson.name).toBe('n8n-nodes-anypress');
		expect(packageJson.n8n.nodes).toEqual(
			expect.arrayContaining([
				'dist/nodes/AnyPress/AnyPress.node.js',
				'dist/nodes/AnyPressTrigger/AnyPressTrigger.node.js',
			]),
		);
		expect(packageJson.n8n.credentials).toContain('dist/credentials/AnyPressApi.credentials.js');
	});

	it.each([
		['AnyPress', new AnyPress(), v011Node],
		['AnyPress Trigger', new AnyPressTrigger(), v011Trigger],
	])('%s keeps its name, version 1, credential, webhooks and methods', (_, node, old) => {
		const now = nodeSurface(node);
		expect(now.name).toBe(old.name);
		expect([now.version].flat()).toContain(1);
		expect(now.credentials).toEqual(old.credentials);
		expect(now.webhooks).toEqual(old.webhooks);
		expect(now.loadOptions).toEqual(expect.arrayContaining(old.loadOptions));
	});

	it.each([
		['AnyPress', new AnyPress(), v011Node],
		['AnyPress Trigger', new AnyPressTrigger(), v011Trigger],
	])('%s keeps every 0.1.1 parameter', (_, node, old) => {
		expectCompatible(old.parameters as ParameterSurface[], nodeSurface(node).parameters, '');
	});

	it('keeps the credential name and fields', () => {
		const now = credentialSurface(new AnyPressApi());
		expect(now.name).toBe(v011Credential.name);
		expectCompatible(v011Credential.parameters, now.parameters, '');
	});
});
