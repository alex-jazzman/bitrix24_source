/* eslint-disable no-param-reassign */
import { createStore, type Store as VuexStore } from 'ui.vue3.vuex';
import {
	type TableAccessState,
	type TableRightCode,
	type TableRights,
	MAX_RULES,
	addRule,
	removeRule,
	toggle,
} from './model/table-access-value';
import type { RuleText, RuleView, TableAccessAppState } from './type';

export class Store
{
	// eslint-disable-next-line max-lines-per-function
	static buildStore(defaultValues: TableAccessAppState): VuexStore<TableAccessAppState>
	{
		return createStore({
			state(): TableAccessAppState
			{
				return defaultValues;
			},
			getters: {
				rules(state: TableAccessAppState): RuleView[]
				{
					return state.value.ruleIds.map((id: number): RuleView => {
						const ruleText: RuleText | undefined = state.texts.get(id);

						return {
							id,
							text: ruleText?.text ?? '',
							fieldCode: ruleText?.fieldCode ?? '',
							description: ruleText?.description ?? '',
							isLoading: !ruleText,
							isMissing: ruleText?.isMissing === true,
							isFailed: ruleText?.isFailed === true,
						};
					});
				},
				// A deleted rule is dropped on apply and holds no place; a rule whose text failed to load is kept.
				missingRuleIds(state: TableAccessAppState): Set<number>
				{
					return new Set(state.value.ruleIds.filter((id: number): boolean => {
						return state.texts.get(id)?.isMissing === true;
					}));
				},
				ruleCount(state: TableAccessAppState, getters: { missingRuleIds: Set<number> }): number
				{
					return state.value.ruleIds.length - getters.missingRuleIds.size;
				},
				isRuleLimitReached(state: TableAccessAppState, getters: { ruleCount: number }): boolean
				{
					return getters.ruleCount >= MAX_RULES;
				},
				canAddRule(state: TableAccessAppState, getters: { isRuleLimitReached: boolean }): boolean
				{
					return !state.isReadOnly && !getters.isRuleLimitReached;
				},
				// A rule deleted elsewhere has no link to keep: the cell drops it.
				result(state: TableAccessAppState): TableAccessState
				{
					const ruleIds: number[] = state.value.ruleIds.filter((id: number): boolean => {
						return state.texts.get(id)?.isMissing !== true;
					});

					return { ...state.value, ruleIds };
				},
			},
			mutations: {
				// The first own state starts from the rights the table inherits; then it keeps the last own ones.
				setInherited(state: TableAccessAppState, isInherited: boolean): void
				{
					const rights: TableRights | null = state.hasOwnRights ? null : state.group.rights;
					state.value = { ...state.value, ...(isInherited ? {} : rights), isInherited };
					state.hasOwnRights = state.hasOwnRights || !isInherited;
					state.areRightsMixed = false;
				},
				// The roles held different rights: the own rights of all of them start empty, as the window shows them.
				startOwnRights(state: TableAccessAppState): void
				{
					state.value = { ...state.value, view: false, edit: false, export: false, isInherited: false };
					state.hasOwnRights = true;
					state.areRightsMixed = false;
				},
				setRight(state: TableAccessAppState, { code, isOn }: { code: TableRightCode, isOn: boolean }): void
				{
					state.value = toggle(state.value, code, isOn);
				},
				addRule(state: TableAccessAppState, { id, text }: { id: number, text: RuleText }): void
				{
					const missingIds = new Set(state.value.ruleIds.filter((ruleId: number): boolean => {
						return state.texts.get(ruleId)?.isMissing === true;
					}));
					state.value = addRule(state.value, id, missingIds);
					state.texts.set(id, text);
					state.keepRoleRules = false;
				},
				removeRule(state: TableAccessAppState, id: number): void
				{
					state.value = removeRule(state.value, id);
					state.keepRoleRules = false;
				},
				// Kept, the rights of the roles stay as they are: the rights of the window are shown empty.
				setKeepRoleRights(state: TableAccessAppState, isKept: boolean): void
				{
					state.areRightsMixed = isKept;
					if (isKept)
					{
						state.value = { ...state.value, isInherited: false, view: false, edit: false, export: false };
					}
				},
				// Kept, the rules of the roles stay as they are: the rules chosen in the window are dropped.
				setKeepRoleRules(state: TableAccessAppState, isKept: boolean): void
				{
					state.keepRoleRules = isKept;
					if (isKept)
					{
						state.value = { ...state.value, ruleIds: [] };
					}
				},
				// A failed load says nothing new of a rule whose text is known already.
				mergeTexts(state: TableAccessAppState, texts: Map<number, RuleText>): void
				{
					for (const [ruleId, text] of texts)
					{
						const known: RuleText | undefined = state.texts.get(ruleId);
						if (text.isFailed && known && !known.isFailed)
						{
							continue;
						}

						state.texts.set(ruleId, text);
					}
				},
			},
		});
	}
}
