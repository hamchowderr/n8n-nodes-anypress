import type { ICredentialType, INodeProperties, INodeType } from 'n8n-workflow';

/**
 * What a saved workflow depends on: names, types, defaults and option values.
 * Display text is left out on purpose, so copy can change freely.
 */
export interface ParameterSurface {
	name: string;
	type: string;
	default: unknown;
	required: boolean;
	options?: string[];
	children?: ParameterSurface[];
	show?: unknown;
}

function parameterSurface(property: INodeProperties): ParameterSurface {
	const surface: ParameterSurface = {
		name: property.name,
		type: property.type,
		default: property.default,
		required: property.required === true,
	};
	if (property.displayOptions?.show) surface.show = property.displayOptions.show;
	const options = property.options ?? [];
	if (['options', 'multiOptions'].includes(property.type)) {
		surface.options = (options as Array<{ value: unknown }>).map((o) => String(o.value));
	} else if (['collection', 'fixedCollection'].includes(property.type)) {
		surface.children = (options as INodeProperties[]).map(parameterSurface);
	}
	return surface;
}

export function nodeSurface(node: INodeType) {
	const d = node.description;
	return {
		name: d.name,
		version: d.version,
		credentials: (d.credentials ?? []).map((c) => c.name),
		webhooks: (d.webhooks ?? []).map((w) => ({ name: w.name, httpMethod: w.httpMethod, path: w.path })),
		loadOptions: Object.keys(node.methods?.loadOptions ?? {}),
		parameters: d.properties.filter((p) => p.type !== 'notice').map(parameterSurface),
	};
}

export function credentialSurface(credential: ICredentialType) {
	return {
		name: credential.name,
		parameters: credential.properties.map(parameterSurface),
	};
}

export type NodeSurface = ReturnType<typeof nodeSurface>;
export type CredentialSurface = ReturnType<typeof credentialSurface>;
