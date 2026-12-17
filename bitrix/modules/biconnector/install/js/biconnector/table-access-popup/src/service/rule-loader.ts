import { ajax as Ajax } from 'main.core';
import type { ItemOptions } from 'ui.entity-selector';
import { ROW_RULE_ENTITY_ID, RULE_SELECTOR_DIALOG_ID } from '../const';
import type { RuleText } from '../type';

export type RulesAnswer = {
	items: Map<number, ItemOptions>,
	isFailed: boolean,
};

export function missingRuleText(): RuleText
{
	return { text: '', fieldCode: '', isMissing: true };
}

export function failedRuleText(): RuleText
{
	return { text: '', fieldCode: '', isFailed: true };
}

export function itemOptionsToText(options: ItemOptions): RuleText
{
	const customData = (options.customData ?? {}) as Record<string, unknown>;
	const fieldCode = customData.fieldCode;

	return {
		text: String(options.title ?? ''),
		fieldCode: typeof fieldCode === 'string' ? fieldCode : String(options.caption ?? ''),
		description: typeof customData.description === 'string' ? customData.description : '',
	};
}

/**
 * Reads the given rules of a table by their ids, without the list of the table. A rule that is not there, or is of
 * another table, is not among the items; a failed read tells nothing about the rules.
 */
export function loadRules(tableCode: string, ruleIds: number[]): Promise<RulesAnswer>
{
	return Ajax.runAction('ui.entityselector.load', {
		json: {
			dialog: {
				id: RULE_SELECTOR_DIALOG_ID,
				// The server fills only the entities loaded dynamically; the provider then reads the preselected.
				entities: [{
					id: ROW_RULE_ENTITY_ID,
					options: { tableCode, selectedOnly: true },
					dynamicLoad: true,
				}],
				preselectedItems: ruleIds.map((id: number) => [ROW_RULE_ENTITY_ID, id]),
			},
		},
	})
		.then((response: { data?: { dialog?: { items?: ItemOptions[], errors?: unknown[] } } }) => {
			const items: Map<number, ItemOptions> = new Map();
			for (const options of response?.data?.dialog?.items ?? [])
			{
				const id = Number(options.id);
				if (options.entityId === ROW_RULE_ENTITY_ID && !options.hidden && ruleIds.includes(id))
				{
					items.set(id, options);
				}
			}

			return { items, isFailed: (response?.data?.dialog?.errors ?? []).length > 0 };
		})
		.catch(() => ({ items: new Map(), isFailed: true }));
}

/**
 * The texts of the rules of a cell: a rule the server does not know is missing, a failed read keeps the rules.
 */
export function loadRuleTexts(tableCode: string, ruleIds: number[]): Promise<Map<number, RuleText>>
{
	return loadRules(tableCode, ruleIds).then(({ items, isFailed }: RulesAnswer) => {
		const texts: Map<number, RuleText> = new Map();
		for (const ruleId of ruleIds)
		{
			const itemOptions: ItemOptions | undefined = items.get(ruleId);
			if (itemOptions)
			{
				texts.set(ruleId, itemOptionsToText(itemOptions));
			}
			else
			{
				texts.set(ruleId, isFailed ? failedRuleText() : missingRuleText());
			}
		}

		return texts;
	});
}
