import { ajax } from 'main.core';

import {
	type CardDraft,
	type CardRecord,
	type CardSaveResult,
	type CardSchema,
	type ContractResponse,
} from '../types/contracts';

export type AjaxClient = {
	runAction(action: string, config: { data: Record<string, unknown> }): Promise<unknown>;
};

export type CatalogActions = {
	get: string;
	schema: string;
	save: string;
	list: string;
	publish?: string;
	archiveVersion?: string;
	createDraft?: string;
};

export type CardSaveRequest = {
	documentId: number | null;
	versionId: number | null;
	expectedRevision: number | null;
	draft: CardDraft;
};

function unwrap<T>(response: unknown): ContractResponse<T>
{
	const outer = response as { data?: unknown; errors?: unknown };
	const inner = outer?.data as { data?: unknown; errors?: unknown } | undefined;
	const envelope = (Array.isArray(inner?.errors) ? inner : outer) as ContractResponse<T>;
	if (!envelope || !Array.isArray(envelope.errors))
	{
		throw new TypeError('Invalid legal document response');
	}

	return envelope;
}

export class CatalogService
{
	#client: AjaxClient;
	#actions: CatalogActions;

	constructor(actions: CatalogActions, client: AjaxClient = ajax)
	{
		this.#client = client;
		this.#actions = actions;
	}

	async get(documentId: number, versionId?: number | null): Promise<ContractResponse<CardRecord>>
	{
		const data: Record<string, unknown> = { documentId };
		if (versionId !== undefined)
		{
			data.versionId = versionId;
		}

		return unwrap(await this.#client.runAction(this.#actions.get, { data }));
	}

	async schema(): Promise<ContractResponse<CardSchema>>
	{
		return unwrap(await this.#client.runAction(this.#actions.schema, { data: {} }));
	}

	async list(filters: Record<string, unknown>, cursor: number | null = null): Promise<ContractResponse<CardRecord[]>>
	{
		return unwrap(await this.#client.runAction(this.#actions.list, { data: { filters, cursor } }));
	}

	async save(request: CardSaveRequest): Promise<ContractResponse<CardSaveResult>>
	{
		return unwrap(await this.#client.runAction(this.#actions.save, { data: request }));
	}

	async publish(documentId: number, versionId: number, expectedRevision: number)
		: Promise<ContractResponse<CardSaveResult>>
	{
		return unwrap(await this.#client.runAction(this.#transitionAction('publish'), {
			data: { documentId, versionId, expectedRevision },
		}));
	}

	async archiveVersion(documentId: number, versionId: number, expectedRevision: number)
		: Promise<ContractResponse<CardSaveResult>>
	{
		return unwrap(await this.#client.runAction(this.#transitionAction('archiveVersion'), {
			data: { documentId, versionId, expectedRevision },
		}));
	}

	async createDraft(documentId: number, sourceVersionId: number): Promise<ContractResponse<CardSaveResult>>
	{
		return unwrap(await this.#client.runAction(this.#transitionAction('createDraft'), {
			data: { documentId, sourceVersionId },
		}));
	}

	#transitionAction(name: 'publish' | 'archiveVersion' | 'createDraft'): string
	{
		const action = this.#actions[name];
		if (!action)
		{
			throw new TypeError(`Missing catalog action: ${name}`);
		}

		return action;
	}
}
