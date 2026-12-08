import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	sleep,
	type IDataObject,
	type IExecuteFunctions,
	type INodeExecutionData,
	type INodeType,
	type INodeProperties,
	type INodeTypeDescription,
	type JsonObject,
} from 'n8n-workflow';
import { storefrontOption, storefrontProperty } from './shared/descriptions';
import { getStorefronts } from './shared/loadOptions';
import { simplifySite, STATUS, withUrl } from './shared/site';
import { anyPressApiRequest, storefrontQuery } from './shared/transport';

const SITE_REF_OPERATIONS = ['get', 'suspend', 'resume', 'delete'];

/** Node 1 and 1.1 keep their optional fields at the top level; 1.2 moved them into collections. */
const UP_TO_1_1 = { '@version': [{ _cnd: { lte: 1.1 } }] };
const FROM_1_2 = { '@version': [{ _cnd: { gte: 1.2 } }] };

/** Create's optional fields in node 1 and 1.1. */
const CREATE_FIELDS: INodeProperties[] = [
	{
		displayName: 'Client Role',
		name: 'role',
		type: 'options',
		options: [
			{ name: 'Administrator', value: 'administrator' },
			{ name: 'Author', value: 'author' },
			{ name: 'Contributor', value: 'contributor' },
			{ name: 'Editor', value: 'editor' },
		],
		default: 'administrator',
		description: "The client's WordPress role",
	},
	{
		displayName: 'Client Username',
		name: 'username',
		type: 'string',
		default: '',
		description: "The client's WordPress username. The email is used when this is empty.",
	},
	{
		displayName: 'Custom Domain',
		name: 'customDomainName',
		type: 'string',
		default: '',
		placeholder: 'e.g. roseandfern.com',
		description: "The client's own domain, if they have one. It can be added later instead.",
	},
	{
		displayName: 'Notify the Owner',
		name: 'notifyOwner',
		type: 'boolean',
		default: false,
		description: 'Whether to email your client when the site is ready, with a link to set their password. Leave it off to tell them yourself.',
	},
	{
		displayName: 'Size',
		name: 'size',
		type: 'options',
		options: [
			{ name: 'Small', value: 'small' },
			{ name: 'Medium', value: 'medium' },
			{ name: 'Large', value: 'large' },
		],
		default: 'small',
	},
	{
		displayName: 'Starting Site Group',
		name: 'groupName',
		type: 'string',
		default: '',
		description: 'Which of your starting sites to copy, by its group name. Empty uses your current one.',
	},
	{
		displayName: 'Version ID',
		name: 'versionId',
		type: 'string',
		default: '',
		description: 'The storefront version to build on. Empty uses the production version.',
	},
	{
		displayName: 'Wait Timeout (Minutes)',
		name: 'waitMinutes',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 60 },
		default: 15,
		description: 'How long Wait Until Ready waits before giving up',
	},
];

/** Create's optional fields from node 1.2: the old ones plus storefront, reference and wait. */
const CREATE_FIELDS_1_2: INodeProperties[] = [
	{
		displayName: 'Client Role',
		name: 'role',
		type: 'options',
		options: [
			{ name: 'Administrator', value: 'administrator' },
			{ name: 'Author', value: 'author' },
			{ name: 'Contributor', value: 'contributor' },
			{ name: 'Editor', value: 'editor' },
		],
		default: 'administrator',
		description: "The client's WordPress role",
	},
	{
		displayName: 'Client Username',
		name: 'username',
		type: 'string',
		default: '',
		description: "The client's WordPress username. The email is used when this is empty.",
	},
	{
		displayName: 'Custom Domain',
		name: 'customDomainName',
		type: 'string',
		default: '',
		placeholder: 'e.g. roseandfern.com',
		description: "The client's own domain, if they have one. It can be added later instead.",
	},
	{
		displayName: 'Notify the Owner',
		name: 'notifyOwner',
		type: 'boolean',
		default: false,
		description: 'Whether to email your client when the site is ready, with a link to set their password. Leave it off to tell them yourself.',
	},
	{
		displayName: 'Size',
		name: 'size',
		type: 'options',
		options: [
			{ name: 'Small', value: 'small' },
			{ name: 'Medium', value: 'medium' },
			{ name: 'Large', value: 'large' },
		],
		default: 'small',
	},
	{
		displayName: 'Starting Site Group',
		name: 'groupName',
		type: 'string',
		default: '',
		description: 'Which of your starting sites to copy, by its group name. Empty uses your current one.',
	},
	{ ...storefrontOption },
	{
		displayName: 'Version ID',
		name: 'versionId',
		type: 'string',
		default: '',
		description: 'The storefront version to build on. Empty uses the production version.',
	},
	{
		displayName: 'Wait Timeout (Minutes)',
		name: 'waitMinutes',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 60 },
		default: 15,
		description: 'How long Wait Until Ready waits before giving up',
	},
	{
		displayName: 'Wait Until Ready',
		name: 'waitUntilReady',
		type: 'boolean',
		default: false,
		description:
			'Whether to wait for the site to be built before going on (usually a few minutes). Off, the node answers at once and the AnyPress Trigger tells you when the site is ready.',
	},
	{
		displayName: 'Your Reference',
		name: 'externalId',
		type: 'string',
		default: '',
		placeholder: 'e.g. order-1042',
		description:
			'Your own ID for the site, such as the order, deal or form entry number. Letters, numbers and dashes only. Sending the same create again answers with the site already made, so a retry never builds a second one. Left empty, AnyPress makes one.',
	},
];

export class AnyPress implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'AnyPress',
		name: 'anyPress',
		icon: { light: 'file:../../icons/anypress.svg', dark: 'file:../../icons/anypress.dark.svg' },
		group: ['output'],
		version: [1, 1.1, 1.2],
		defaultVersion: 1.2,
		subtitle: '={{$parameter["operation"] + ": site"}}',
		description: 'Create and manage WordPress sites on AnyPress',
		defaults: {
			name: 'AnyPress',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'anyPressApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [{ name: 'Site', value: 'site' }],
				default: 'site',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['site'] } },
				options: [
					{
						name: 'Create',
						value: 'create',
						description:
							'Build a new WordPress site for a client from your starting site. Returns the site and its ID; with Wait Until Ready, also its web address (URL).',
						action: 'Create a site',
					},
					{
						name: 'Delete',
						value: 'delete',
						description: 'Delete a site by its reference or ID. Its backups are kept, so it can be restored.',
						action: 'Delete a site',
					},
					{
						name: 'Get',
						value: 'get',
						description: "Get a site's status and web address (URL) by its reference or ID",
						action: 'Get a site',
					},
					{
						name: 'Resume',
						value: 'resume',
						description: 'Bring a suspended site back online, by its reference or ID',
						action: 'Resume a site',
					},
					{
						name: 'Suspend',
						value: 'suspend',
						description: 'Take a site offline by its reference or ID until it is resumed, backing it up first',
						action: 'Suspend a site',
					},
				],
				default: 'create',
			},
			{ ...storefrontProperty, displayOptions: { show: { resource: ['site'], ...UP_TO_1_1 } } },

			// Create
			{
				displayName: 'Site Name',
				name: 'name',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'e.g. Rose and Fern',
				description:
					'Up to 30 characters, starting and ending with a letter or number. The free address is made from it, for example rose-and-fern.anypress.site.',
				displayOptions: { show: { resource: ['site'], operation: ['create'] } },
			},
			{
				displayName: 'Your Reference',
				name: 'externalId',
				type: 'string',
				default: '',
				placeholder: 'e.g. order-1042',
				description:
					'Your own ID for the site, such as the order, deal or form entry number. Letters, numbers and dashes only. Sending the same create again answers with the site already made, so a retry never builds a second one. Left empty, AnyPress makes one.',
				displayOptions: { show: { resource: ['site'], operation: ['create'], ...UP_TO_1_1 } },
			},
			{
				displayName: 'Client Email',
				name: 'email',
				type: 'string',
				required: true,
				placeholder: 'e.g. nathan@example.com',
				default: '',
				description: 'Makes a WordPress login for your client with this email. Every site needs one.',
				displayOptions: { show: { resource: ['site'], operation: ['create'] } },
			},
			{
				displayName: 'Wait Until Ready',
				name: 'waitUntilReady',
				type: 'boolean',
				default: false,
				description:
					'Whether to wait for the site to be built before going on (usually a few minutes). Off, the node answers at once and the AnyPress Trigger tells you when the site is ready.',
				displayOptions: { show: { resource: ['site'], operation: ['create'], ...UP_TO_1_1 } },
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: { resource: ['site'], operation: ['create'], ...UP_TO_1_1 } },
				options: CREATE_FIELDS,
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: { resource: ['site'], operation: ['create'], ...FROM_1_2 } },
				options: CREATE_FIELDS_1_2,
			},

			// Get, suspend, resume, delete
			{
				displayName: 'Find Site By',
				name: 'findBy',
				type: 'options',
				options: [
					{ name: 'Your Reference', value: 'externalId' },
					{ name: 'Site ID', value: 'tenantId' },
				],
				default: 'externalId',
				description: 'Whether to find the site by the reference it was created with, or by its AnyPress site ID',
				displayOptions: { show: { resource: ['site'], operation: SITE_REF_OPERATIONS } },
			},
			{
				displayName: 'Your Reference',
				name: 'ref',
				type: 'string',
				required: true,
				default: '',
				description: 'The reference the site was created with',
				displayOptions: { show: { resource: ['site'], operation: SITE_REF_OPERATIONS, findBy: ['externalId'] } },
			},
			{
				displayName: 'Site ID',
				name: 'siteId',
				type: 'string',
				required: true,
				default: '',
				description: "The site's ID, as Create or the trigger gave it",
				displayOptions: { show: { resource: ['site'], operation: SITE_REF_OPERATIONS, findBy: ['tenantId'] } },
			},
			{
				displayName: 'Back Up First',
				name: 'takeBackup',
				type: 'boolean',
				default: true,
				description: 'Whether to take a full backup before the site goes offline',
				displayOptions: { show: { resource: ['site'], operation: ['suspend'], ...UP_TO_1_1 } },
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: { show: { resource: ['site'], operation: ['get', 'resume', 'delete'], ...FROM_1_2 } },
				options: [{ ...storefrontOption }],
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: { show: { resource: ['site'], operation: ['suspend'], ...FROM_1_2 } },
				options: [
					{
						displayName: 'Back Up First',
						name: 'takeBackup',
						type: 'boolean',
						default: true,
						description: 'Whether to take a full backup before the site goes offline. It is on unless set off here.',
					},
					{ ...storefrontOption },
				],
			},
			{
				displayName: 'Simplify',
				name: 'simplify',
				type: 'boolean',
				default: true,
				description: 'Whether to return a simplified version of the response instead of the raw data',
				displayOptions: {
					show: { resource: ['site'], operation: ['create', 'get'], '@version': [{ _cnd: { gte: 1.1 } }] },
				},
			},
		],
	};

	methods = {
		loadOptions: { getStorefronts },
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i) as string;
				const storefront = storefrontQuery(optional.call(this, 'storefront', i, '') as string);
				let result: IDataObject;

				if (operation === 'create') {
					result = await createSite.call(this, i, storefront);
				} else {
					const findBy = this.getNodeParameter('findBy', i) as 'externalId' | 'tenantId';
					const value = (
						this.getNodeParameter(findBy === 'externalId' ? 'ref' : 'siteId', i) as string
					).trim();
					if (!value) {
						const field = findBy === 'externalId' ? 'Your Reference' : 'Site ID';
						throw new NodeOperationError(this.getNode(), `'${field}' is empty [item ${i}]`, {
							itemIndex: i,
							description: `Enter the site's ${findBy === 'externalId' ? 'reference' : 'ID'}, or map it from an earlier node.`,
						});
					}
					const ref = { ...storefront, [findBy]: value };
					const context = { itemIndex: i };

					if (operation === 'get') {
						const tenant = await getSite.call(this, ref, i);
						if (!tenant) {
							const label = findBy === 'externalId' ? 'reference' : 'site ID';
							throw new NodeOperationError(this.getNode(), `No site has the ${label} "${value}" [item ${i}]`, {
								itemIndex: i,
								description: "Check 'Find Site By' and the value, and the storefront if you use a partner key. A deleted site isn't found.",
							});
						}
						result = withUrl(tenant);
					} else if (operation === 'suspend') {
						const takeBackup = optional.call(this, 'takeBackup', i, true) as boolean;
						result = (await anyPressApiRequest.call(
							this,
							'POST',
							'/v1/tenants/suspend',
							ref,
							{ takeBackup },
							context,
						)) as IDataObject;
					} else if (operation === 'resume') {
						result = (await anyPressApiRequest.call(
							this,
							'POST',
							'/v1/tenants/resume',
							ref,
							undefined,
							context,
						)) as IDataObject;
					} else if (operation === 'delete') {
						await anyPressApiRequest.call(this, 'DELETE', '/v1/tenants', ref, undefined, context);
						result = { deleted: true, [findBy]: value };
					} else {
						throw new NodeOperationError(this.getNode(), `The operation "${operation}" is not supported`, {
							itemIndex: i,
						});
					}
				}

				if ((operation === 'create' || operation === 'get') && this.getNodeParameter('simplify', i, false)) {
					result = simplifySite(result);
				}
				returnData.push({ json: result, pairedItem: { item: i } });
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				// API answers already arrive as NodeApiError; anything else is wrapped so n8n shows it well.
				throw error instanceof NodeOperationError || error instanceof NodeApiError
					? error
					: new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}

		return [returnData];
	}
}

/**
 * Reads an optional field. Node 1 and 1.1 have it at the top level; from 1.2 it is in
 * 'Additional Fields' on Create and in 'Options' on the other operations.
 */
function optional(this: IExecuteFunctions, name: string, i: number, fallback: unknown): unknown {
	if (this.getNode().typeVersion < 1.2) return this.getNodeParameter(name, i, fallback);
	const collection = this.getNodeParameter('operation', i) === 'create' ? 'additionalFields' : 'options';
	return this.getNodeParameter(`${collection}.${name}`, i, fallback);
}

async function getSite(
	this: IExecuteFunctions,
	ref: IDataObject,
	itemIndex: number,
): Promise<IDataObject | undefined> {
	const tenants = (await anyPressApiRequest.call(
		this,
		'GET',
		'/v1/tenants',
		ref,
		undefined,
		{ itemIndex },
	)) as IDataObject[];
	return tenants[0];
}

async function createSite(this: IExecuteFunctions, i: number, storefront: IDataObject): Promise<IDataObject> {
	const email = (this.getNodeParameter('email', i, '') as string).trim();
	const externalId = (optional.call(this, 'externalId', i, '') as string).trim();
	const extra = this.getNodeParameter('additionalFields', i, {}) as {
		role?: string;
		username?: string;
		customDomainName?: string;
		notifyOwner?: boolean;
		size?: string;
		groupName?: string;
		versionId?: string;
		waitMinutes?: number;
	};

	const body: IDataObject = { name: (this.getNodeParameter('name', i) as string).trim() };
	if (!body.name) {
		throw new NodeOperationError(this.getNode(), `'Site Name' is empty [item ${i}]`, {
			itemIndex: i,
			description: 'Enter a name of up to 30 letters, numbers and spaces.',
		});
	}
	if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
		throw new NodeOperationError(this.getNode(), `'Client Email' isn't an email address [item ${i}]`, {
			itemIndex: i,
			description: `"${email}" was given. Enter the client's email, for example nathan@example.com.`,
		});
	}
	if (externalId) body.externalId = externalId;
	if (email) {
		body.wordPressUserEmail = email;
		body.wordPressUserName = extra.username?.trim() || email;
		body.wordPressUserRole = extra.role || 'administrator';
	}
	for (const field of ['customDomainName', 'size', 'groupName', 'versionId'] as const) {
		const value = extra[field]?.trim();
		if (value) body[field] = value;
	}
	if (extra.notifyOwner) body.notifyOwner = true;

	const created = (await anyPressApiRequest.call(
		this,
		'POST',
		'/v1/tenants',
		storefront,
		body,
		{ itemIndex: i },
	)) as IDataObject;
	if (!optional.call(this, 'waitUntilReady', i, false)) return created;

	const deadline = Date.now() + (extra.waitMinutes ?? 15) * 60_000;
	const ref = { ...storefront, tenantId: created.id as string };
	for (;;) {
		const tenant = await getSite.call(this, ref, i);
		if (tenant?.statusCode === STATUS.Done) return { ...withUrl(tenant), created };
		if (tenant?.statusCode === STATUS.Failed) {
			throw new NodeOperationError(this.getNode(), `The site "${body.name as string}" failed to build`, {
				itemIndex: i,
				description: 'AnyPress has been told. Try again, or write to support@anypress.io.',
			});
		}
		if (Date.now() + 10_000 > deadline) {
			throw new NodeOperationError(this.getNode(), `The site "${body.name as string}" was not ready in time`, {
				itemIndex: i,
				description: 'It is still being built. Use Get later, or the AnyPress Trigger, to find out when it is ready.',
			});
		}
		await sleep(10_000);
	}
}
