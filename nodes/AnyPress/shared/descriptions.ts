import type { INodeProperties } from 'n8n-workflow';

export const storefrontProperty: INodeProperties = {
	displayName: 'Storefront Name or ID',
	name: 'storefront',
	type: 'options',
	typeOptions: { loadOptionsMethod: 'getStorefronts' },
	default: '',
	description:
		'Partner keys only: which storefront in the account the site belongs to. Leave it on the first choice with a storefront\'s own key. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
};

/** The storefront picker inside an options collection (node 1.2 and trigger 1.1). */
export const storefrontOption: INodeProperties = {
	...storefrontProperty,
	description:
		'Partner keys only: which storefront in the account the site belongs to. Leave it out with a storefront\'s own key. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
};
