import { ajax } from 'main.core';

import { type AjaxClient } from '../../service/catalog-service';
import {
	type ContractResponse,
	type RegistryDetail,
	type RegistryFilters,
	type RegistryListResponse,
} from '../../types/contracts';

export type RegistryActions = {
	list: string;
	get: string;
	revoke: string;
};

function unwrap<T extends ContractResponse<unknown>>(response: unknown): T
{
	const outer = response as { data?: unknown; errors?: unknown };
	const inner = outer?.data as { data?: unknown; errors?: unknown } | undefined;
	const envelope = (Array.isArray(inner?.errors) ? inner : outer) as T;
	if (!envelope || !Array.isArray(envelope.errors))
	{
		throw new TypeError('Invalid legal registry response');
	}

	return envelope;
}

export class RegistryService
{
	#client: AjaxClient;
	#actions: RegistryActions;

	constructor(actions: RegistryActions, client: AjaxClient = ajax)
	{
		this.#client = client;
		this.#actions = actions;
	}

	async list(filters: RegistryFilters = {}, cursor: number | null = null): Promise<RegistryListResponse>
	{
		return unwrap<RegistryListResponse>(await this.#client.runAction(this.#actions.list, {
			data: { filters, cursor },
		}));
	}

	async get(factId: number): Promise<ContractResponse<RegistryDetail>>
	{
		return unwrap<ContractResponse<RegistryDetail>>(await this.#client.runAction(this.#actions.get, {
			data: { factId },
		}));
	}

	async revoke(factId: number): Promise<ContractResponse<RegistryDetail>>
	{
		return unwrap<ContractResponse<RegistryDetail>>(await this.#client.runAction(this.#actions.revoke, {
			data: { factId },
		}));
	}
}
