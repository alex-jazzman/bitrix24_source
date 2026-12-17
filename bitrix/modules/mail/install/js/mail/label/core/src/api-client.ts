import { ajax } from 'main.core';

import {
	type LabelDto,
	type LabelRuleDto,
	type RuleConditionDto,
	type RuleConditionTypeDto,
} from './types';

class ApiClient
{
	#controller: string = 'mail.label';
	#ruleController: string = 'mail.labelrule';

	async list(mailboxId: number | null = null): Promise<LabelDto[]>
	{
		const config: { method: string, getParameters?: { mailboxId: number } } = { method: 'GET' };
		if (mailboxId !== null)
		{
			config.getParameters = { mailboxId };
		}

		const response = await ajax.runAction(`${this.#controller}.list`, config);

		return response.data.labels;
	}

	async messageLabels(id: string): Promise<number[]>
	{
		const response = await ajax.runAction(`${this.#controller}.messageLabels`, {
			method: 'GET',
			getParameters: { id },
		});

		return response.data.labelIds;
	}

	// POST, unlike messageLabels(): the id list of a group action does not fit a query string.
	async commonMessageLabels(ids: string[]): Promise<number[]>
	{
		const response = await ajax.runAction(`${this.#controller}.commonMessageLabels`, {
			data: { ids },
		});

		return response.data.labelIds;
	}

	/**
	 * An empty color means the default one. A label may be created together with its rules: they are
	 * written with it in one go, so a label carrying rules never appears without them.
	 */
	async add(
		name: string,
		mailboxId: number = 0,
		color: string = '',
		rules: RuleConditionDto[][] = [],
	): Promise<LabelDto>
	{
		const response = await ajax.runAction(`${this.#controller}.add`, {
			data: { name, mailboxId, color, rules },
		});

		return response.data.label;
	}

	// A color left out keeps the one the label has now, an empty one resets it to the default.
	async update(id: number, name: string, color: string | null = null): Promise<LabelDto>
	{
		const data: { id: number, name: string, color?: string } = { id, name };
		if (color !== null)
		{
			data.color = color;
		}

		const response = await ajax.runAction(`${this.#controller}.update`, { data });

		return response.data.label;
	}

	async delete(id: number): Promise<void>
	{
		await ajax.runAction(`${this.#controller}.delete`, {
			data: { id },
		});
	}

	async assign(labelIds: number[], ids: string[]): Promise<string[]>
	{
		const response = await ajax.runAction(`${this.#controller}.assign`, {
			data: { labelIds, ids },
		});

		return response.data.processedIds;
	}

	async unassign(labelIds: number[], ids: string[]): Promise<string[]>
	{
		const response = await ajax.runAction(`${this.#controller}.unassign`, {
			data: { labelIds, ids },
		});

		return response.data.processedIds;
	}

	async rules(labelId: number): Promise<LabelRuleDto[]>
	{
		const response = await ajax.runAction(`${this.#ruleController}.list`, {
			method: 'GET',
			getParameters: { labelId },
		});

		return response.data.rules;
	}

	// Without an id a rule is created, with one it is rewritten whole together with its conditions.
	async saveRule(labelId: number, conditions: RuleConditionDto[], id: number = 0): Promise<LabelRuleDto>
	{
		const response = await ajax.runAction(`${this.#ruleController}.save`, {
			data: { labelId, conditions, id },
		});

		return response.data.rule;
	}

	async deleteRule(id: number): Promise<void>
	{
		await ajax.runAction(`${this.#ruleController}.delete`, {
			data: { id },
		});
	}

	// The only source of the condition set: the client keeps no copy of it.
	async ruleConditionTypes(): Promise<RuleConditionTypeDto[]>
	{
		const response = await ajax.runAction(`${this.#ruleController}.conditionTypes`, {
			method: 'GET',
		});

		return response.data.types;
	}
}

export const apiClient = new ApiClient();
