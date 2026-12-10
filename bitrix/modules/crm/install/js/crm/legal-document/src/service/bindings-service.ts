import { ajax } from 'main.core';

import { type ContractResponse, type FormBindings } from '../types/contracts';
import { type AjaxClient } from './catalog-service';

export type BindingsActions = {
	getByForm: string;
	save: string;
};

export class BindingsService
{
	#client: AjaxClient;
	#actions: BindingsActions;

	constructor(actions: BindingsActions, client: AjaxClient = ajax)
	{
		this.#client = client;
		this.#actions = actions;
	}

	async getByForm(formId: number): Promise<ContractResponse<FormBindings>>
	{
		const response = await this.#client.runAction(this.#actions.getByForm, { data: { formId } });

		return this.#unwrap<FormBindings>(response);
	}

	async save(formId: number, legalDocuments: FormBindings): Promise<ContractResponse<{ sourceRevision: number }>>
	{
		const response = await this.#client.runAction(this.#actions.save, { data: { formId, legalDocuments } });

		return this.#unwrap<{ sourceRevision: number }>(response);
	}

	#unwrap<T>(response: unknown): ContractResponse<T>
	{
		const outer = response as { data?: unknown; errors?: unknown };
		const inner = outer?.data as { data?: unknown; errors?: unknown } | undefined;
		const envelope = (Array.isArray(inner?.errors) ? inner : outer) as ContractResponse<T>;
		if (!envelope || !Array.isArray(envelope.errors))
		{
			throw new TypeError('Invalid legal bindings response');
		}

		return envelope;
	}
}
