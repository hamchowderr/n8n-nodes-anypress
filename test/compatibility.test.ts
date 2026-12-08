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
/**
 * 0.1.1 workflows run as node version 1. A later version may hide a parameter with an
 * '@version' condition, so compare the conditions without it, and only among parameters
 * that version 1 still shows.
 */
function withoutVersion(show: unknown): unknown {
	if (!show || typeof show !== 'object') return show;
	const rest = { ...(show as Record<string, unknown>) };
	delete rest['@version'];
	return Object.keys(rest).length ? rest : undefined;
}

function shownAtVersion1(show: unknown): boolean {
	const conditions = (show as Record<string, unknown> | undefined)?.['@version'];
	if (!Array.isArray(conditions)) return true;
	return conditions.some((c) => {
		if (typeof c === 'number') return c === 1;
		const cnd = (c as { _cnd?: Record<string, number> })._cnd ?? {};
		if ('lte' in cnd) return 1 <= cnd.lte;
		if ('gte' in cnd) return 1 >= cnd.gte;
		if ('eq' in cnd) return cnd.eq === 1;
		return false;
	});
}

function expectCompatible(old: ParameterSurface[], current: ParameterSurface[], path: string) {
	for (const before of old) {
		const key = `${path}${before.name}`;
		const match = current.find(
			(p) =>
				p.name === before.name &&
				shownAtVersion1(p.show) &&
				JSON.stringify(withoutVersion(p.show)) === JSON.stringify(withoutVersion(before.show)),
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
