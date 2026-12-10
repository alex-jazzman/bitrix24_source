import { defineStore } from 'ui.vue3.pinia';
import { toRaw } from 'ui.vue3';
import { Type } from 'main.core';
import { Feature, FeatureCode } from 'bizprocdesigner.feature';

import {
	editorAPI,
	type NodeFilterCheckResult,
	type NodeFilterFoundItems,
	type NodeFilterItemValues,
	type ValueRecord,
} from '../api';
import { type Block } from '../types';
import { documentFieldsCache } from '../utils/document-fields-cache';

import { type SelectedGridViewGroup } from '../../entities/node-data-inspector';

// The snapshot record and the on-demand record are one shape (DTO-01); the name stays for the
// panel surfaces that already read it.
export type LastRunValue = ValueRecord;

export type FoundItemValuesView = {
	values: NodeFilterItemValues | null,
	loading: boolean,
	errorCode: string | null,
};

type NodeDataInspectorStoreState = {
	block: Block | null,
	countRowsOnPage: number,
	currentPageNumber: number,
	selectedGridViewGroup: SelectedGridViewGroup | null,
	lastValues: { [expression: string]: LastRunValue },
	lastValuesLoading: boolean,
	lastValuesGeneration: number,
	lastValuesKey: string,
	lastValuesInvalidations: number,
	foundItems: { [expression: string]: NodeFilterFoundItems },
	foundItemsLoading: { [expression: string]: boolean },
	foundItemsErrors: { [expression: string]: string | null },
	selectedFoundItemIds: { [expression: string]: string },
	foundItemsGeneration: number,
	foundItemsRequestGenerations: { [expression: string]: number },
	foundItemValuesCache: { [cacheKey: string]: NodeFilterItemValues },
	foundItemValuesLoading: { [cacheKey: string]: boolean },
	foundItemValuesErrors: { [cacheKey: string]: string | null },
	foundItemValuesRequestGenerations: { [cacheKey: string]: number },
	foundItemsFocusRequest: { expression: string, id: number } | null,
	checkedFilters: { [expression: string]: true },
}

// The early exit reads the error maps by value, so a refusal without a code must not look like
// "nothing went wrong".
const UNKNOWN_REFUSAL_CODE = 'UNKNOWN';

const isSavedTemplate = (templateId: number): boolean => Type.isNumber(templateId) && templateId > 0;

const isLastRunValuesRequestAllowed = (templateId: number): boolean => {
	return isSavedTemplate(templateId) && Feature.instance().isAvailable(FeatureCode.lastRunValues);
};

// The request in flight, shared by the opens of the panel that come before its answer.
let pendingLastValues: { key: string, promise: Promise<void> } | null = null;

const getLastValuesKey = (templateId: number, blockId: string): string => `${templateId}|${blockId}`;

// A node may hold several filters, so values are kept apart by expression and item ordinal.
const getFoundItemValuesCacheKey = (expression: string, itemId: string): string => `${expression}|${itemId}`;

export const CHECK_SOURCE = 'check';

let lastFoundItemsFocusRequestId = 0;

export const useNodeDataInspectorStore = defineStore('bizprocdesigner-node-data-inspector-store', {
	state: (): NodeDataInspectorStoreState => ({
		block: null,
		blockDefinitionId: undefined,
		contextGeneration: 0,
		countRowsOnPage: 10,
		currentPageNumber: 1,
		selectedGridViewGroup: null,
		activityData: null,
		lastValues: {},
		lastValuesLoading: false,
		lastValuesGeneration: 0,
		lastValuesKey: '',
		lastValuesInvalidations: 0,
		foundItems: {},
		foundItemsLoading: {},
		foundItemsErrors: {},
		selectedFoundItemIds: {},
		foundItemsGeneration: 0,
		foundItemsRequestGenerations: {},
		foundItemValuesCache: {},
		foundItemValuesLoading: {},
		foundItemValuesErrors: {},
		foundItemValuesRequestGenerations: {},
		foundItemsFocusRequest: null,
		checkedFilters: {},
	}),
	getters: {
		foundItemValues: (
			state: NodeDataInspectorStoreState,
		): ((expression: string, itemId: string) => FoundItemValuesView) => {
			return (expression: string, itemId: string): FoundItemValuesView => {
				const cacheKey = getFoundItemValuesCacheKey(expression, itemId);

				return {
					values: state.foundItemValuesCache[cacheKey] ?? null,
					loading: state.foundItemValuesLoading[cacheKey] === true,
					errorCode: state.foundItemValuesErrors[cacheKey] ?? null,
				};
			};
		},
	},
	actions: {
		setBlock(block: Block, definitionId: ?string = undefined): void
		{
			this.contextGeneration += 1;
			this.blockDefinitionId = definitionId;
			this.block = block;
			this.resetGridView();
			this.activityData = null;
			// The panel is not unmounted on a switch of the node, so nothing else would drop them.
			this.resetFoundItems();
		},
		captureContext()
		{
			return {
				generation: this.contextGeneration,
				definitionId: this.blockDefinitionId ?? null,
				blockId: this.block?.id,
				block: toRaw(this.block),
			};
		},
		isContextCurrent(context)
		{
			return context?.generation === this.contextGeneration
				&& context.definitionId === (this.blockDefinitionId ?? null)
				&& context.blockId === this.block?.id
				&& context.block === toRaw(this.block);
		},
		setActivityData(activityData, context = undefined): void
		{
			if (context !== undefined && !this.isContextCurrent(context))
			{
				return;
			}
			this.activityData = activityData;
		},
		setCountRowsOnPage(count: number): void
		{
			this.countRowsOnPage = count;
		},
		setCurrentPageNumber(pageNumber: number): void
		{
			this.currentPageNumber = pageNumber;
		},
		resetPagination(): void
		{
			this.countRowsOnPage = 10;
			this.currentPageNumber = 1;
		},
		resetGridView(): void
		{
			this.selectedGridViewGroup = null;
			this.resetPagination();
		},
		selectGridViewGroup(group: NodeDataInspectorStoreState['selectedGridViewGroup']): void
		{
			this.selectedGridViewGroup = group;
			this.resetPagination();
		},
		// The selected group rebuilt with the same rows: the table stays on its page.
		refreshGridViewGroup(group: NodeDataInspectorStoreState['selectedGridViewGroup']): void
		{
			this.selectedGridViewGroup = group;
		},
		// The snapshot of a node is requested once and kept until resetLastValues() invalidates it or
		// another node or template asks for its own.
		async loadLastValues(templateId: number, blockId: string = ''): Promise<void>
		{
			if (!isLastRunValuesRequestAllowed(templateId))
			{
				return;
			}

			const key = getLastValuesKey(templateId, blockId);
			if (this.lastValuesKey === key)
			{
				return;
			}

			if (pendingLastValues?.key === key)
			{
				await pendingLastValues.promise;

				return;
			}

			// values of another node must not be shown even for the moment of the request
			this.lastValuesKey = '';
			this.lastValues = {};
			this.lastValuesGeneration += 1;
			const generation = this.lastValuesGeneration;
			const request = this.requestLastValues(templateId, blockId, generation);
			pendingLastValues = { key, promise: request };

			try
			{
				await request;
			}
			finally
			{
				if (pendingLastValues?.promise === request)
				{
					pendingLastValues = null;
				}
			}
		},
		async requestLastValues(templateId: number, blockId: string, generation: number): Promise<void>
		{
			this.lastValuesLoading = true;
			try
			{
				const values = await editorAPI.getLastRunValues(
					Type.isStringFilled(blockId) ? { templateId, blockId } : { templateId },
				);

				// a reset or a request of another node while this one was in flight turns the answer
				// into a snapshot nobody waits for anymore, so it is dropped
				if (generation === this.lastValuesGeneration)
				{
					this.lastValues = values;
					// The api answers an empty map for a failed request as well, and a failure must not be
					// kept: only a non-empty snapshot is reused.
					this.lastValuesKey = Object.keys(values).length > 0 ? getLastValuesKey(templateId, blockId) : '';
				}
			}
			finally
			{
				if (generation === this.lastValuesGeneration)
				{
					this.lastValuesLoading = false;
				}
			}
		},
		// A loaded list, a refused one and a request in flight are all answers: the list is read anew
		// only after a reset.
		async loadFoundItems(templateId: number, expression: string): Promise<void>
		{
			if (!isLastRunValuesRequestAllowed(templateId) || !Type.isStringFilled(expression))
			{
				return;
			}

			if (
				this.foundItems[expression]
				|| this.foundItemsErrors[expression]
				|| this.foundItemsLoading[expression]
			)
			{
				return;
			}

			// An item is addressed by its ordinal in the list being replaced, so a fresh list
			// invalidates the values requests of this expression - and only of it.
			this.foundItemsGeneration += 1;
			this.invalidateFoundItemValues(expression);
			const generation = this.foundItemsGeneration;
			const context = this.captureContext();
			// Kept per expression: the list of one filter must not invalidate the answer of another.
			this.foundItemsRequestGenerations[expression] = generation;

			this.foundItemsLoading[expression] = true;
			try
			{
				const response = await editorAPI.getNodeFilterFoundItems({ templateId, expression });

				if (this.isContextCurrent(context) && this.foundItemsRequestGenerations[expression] === generation)
				{
					this.foundItems[expression] = response;
					this.foundItemsErrors[expression] = null;
					this.selectedFoundItemIds[expression] = response.items[0]?.id ?? '';
				}
			}
			catch (error)
			{
				if (this.isContextCurrent(context) && this.foundItemsRequestGenerations[expression] === generation)
				{
					this.foundItemsErrors[expression] = error?.code ?? UNKNOWN_REFUSAL_CODE;
				}
			}
			finally
			{
				if (this.isContextCurrent(context) && this.foundItemsRequestGenerations[expression] === generation)
				{
					this.foundItemsLoading[expression] = false;
				}
			}
		},
		startFilterCheck(expression: string): void
		{
			this.forgetFoundItems(expression);
			this.checkedFilters[expression] = true;
			this.foundItemsLoading[expression] = true;
		},
		setCheckResult(expression: string, result: NodeFilterCheckResult): void
		{
			const documentType = Type.isArrayFilled(result.documentType) ? result.documentType : null;
			this.foundItemsGeneration += 1;
			this.foundItemsRequestGenerations[expression] = this.foundItemsGeneration;
			this.dropFoundItemValues(expression);
			this.foundItems[expression] = {
				state: result.state,
				items: result.items,
				hasMore: result.hasMore,
				source: CHECK_SOURCE,
				...(Type.isStringFilled(result.checkId) ? { checkId: result.checkId } : {}),
				documentType,
			};
			this.foundItemsErrors[expression] = null;
			this.foundItemsLoading[expression] = false;
			this.selectedFoundItemIds[expression] = result.items[0]?.id ?? '';
			if (documentType)
			{
				void documentFieldsCache.fetchFields(documentType);
			}
		},
		restoreFoundItems(templateId: number, expression: string): Promise<void>
		{
			this.forgetFoundItems(expression);

			return this.loadFoundItems(templateId, expression);
		},
		forgetFoundItems(expression: string): void
		{
			this.foundItemsGeneration += 1;
			this.foundItemsRequestGenerations[expression] = this.foundItemsGeneration;
			this.dropFoundItemValues(expression);
			delete this.foundItems[expression];
			delete this.foundItemsErrors[expression];
			delete this.foundItemsLoading[expression];
			delete this.selectedFoundItemIds[expression];
			delete this.checkedFilters[expression];
		},
		selectFoundItem(expression: string, itemId: string): void
		{
			const items = this.foundItems[expression]?.items ?? [];
			if (!items.some((item) => item.id === itemId))
			{
				return;
			}

			this.selectedFoundItemIds[expression] = itemId;
		},
		// Values are kept until a reset. Without the refusal in the early exit, coming back to an item
		// whose request failed would repeat it on its own.
		async loadFoundItemValues(
			templateId: number,
			expression: string,
			itemId: string,
			fields: Array<string>,
		): Promise<void>
		{
			const list = this.foundItems[expression];
			const isCheckList = list?.source === CHECK_SOURCE;
			const isAllowed = isCheckList ? isSavedTemplate(templateId) : isLastRunValuesRequestAllowed(templateId);
			if (!isAllowed || !Type.isStringFilled(expression) || !Type.isStringFilled(itemId))
			{
				return;
			}

			const cacheKey = getFoundItemValuesCacheKey(expression, itemId);
			if (this.foundItemValuesCache[cacheKey] || this.foundItemValuesErrors[cacheKey])
			{
				return;
			}

			// Kept per item, like the generations of the lists: filters of one node request their
			// values at the same time, and one counter for all of them would let the last request
			// throw away the answers of the others - silently, with no data and no error to retry.
			const context = this.captureContext();
			const generation = (this.foundItemValuesRequestGenerations[cacheKey] ?? 0) + 1;
			this.foundItemValuesRequestGenerations[cacheKey] = generation;

			this.foundItemValuesLoading[cacheKey] = true;
			try
			{
				const values = await editorAPI.getNodeFilterItemValues({
					templateId,
					expression,
					itemId,
					fields,
					...(isCheckList ? { source: CHECK_SOURCE, checkId: list.checkId } : {}),
				});

				if (this.isContextCurrent(context) && this.foundItemValuesRequestGenerations[cacheKey] === generation)
				{
					this.foundItemValuesCache[cacheKey] = values;
					this.foundItemValuesErrors[cacheKey] = null;
				}
			}
			catch (error)
			{
				if (this.isContextCurrent(context) && this.foundItemValuesRequestGenerations[cacheKey] === generation)
				{
					this.foundItemValuesErrors[cacheKey] = error?.code ?? UNKNOWN_REFUSAL_CODE;
				}
			}
			finally
			{
				// Only the request whose generation is still current lowers the indicator. A request
				// aged by a reset can finish after the one made for the same key right after it, and
				// would take down an indicator belonging to a request still in flight. The aged ones
				// are put out by whoever aged them.
				if (this.isContextCurrent(context) && this.foundItemValuesRequestGenerations[cacheKey] === generation)
				{
					this.foundItemValuesLoading[cacheKey] = false;
				}
			}
		},
		// The one way back to a list that was refused, and only by an action of the user: the early exit
		// of loadFoundItems() treats a refusal as an answer.
		retryFoundItems(templateId: number, expression: string): Promise<void>
		{
			this.foundItemsErrors[expression] = null;

			return this.loadFoundItems(templateId, expression);
		},
		// The one way back to an item whose values were refused, and only by an action of the user.
		retryFoundItemValues(
			templateId: number,
			expression: string,
			itemId: string,
			fields: Array<string>,
		): Promise<void>
		{
			this.foundItemValuesErrors[getFoundItemValuesCacheKey(expression, itemId)] = null;

			return this.loadFoundItemValues(templateId, expression, itemId, fields);
		},
		/**
		 * Ages the values requests in flight of one expression, or of all of them when it is null.
		 * The counters are never reset: only a number that keeps growing tells a late answer from
		 * the answer to a request made after the same key was invalidated. Ageing a request also
		 * puts out its indicator: the answer to it is not going to be written, so nothing else
		 * would ever lower it.
		 */
		invalidateFoundItemValues(expression: string | null): void
		{
			const prefix = expression === null ? null : getFoundItemValuesCacheKey(expression, '');

			Object.keys(this.foundItemValuesRequestGenerations).forEach((cacheKey) => {
				if (prefix === null || cacheKey.startsWith(prefix))
				{
					this.foundItemValuesRequestGenerations[cacheKey] += 1;
					this.foundItemValuesLoading[cacheKey] = false;
				}
			});
		},
		requestFoundItemsFocus(expression: string): void
		{
			lastFoundItemsFocusRequestId += 1;
			this.foundItemsFocusRequest = { expression, id: lastFoundItemsFocusRequestId };
		},
		completeFoundItemsFocus(id: number): void
		{
			if (this.foundItemsFocusRequest?.id === id)
			{
				this.foundItemsFocusRequest = null;
			}
		},
		dropFoundItemValues(expression: string): void
		{
			this.invalidateFoundItemValues(expression);
			const prefix = getFoundItemValuesCacheKey(expression, '');
			Object.keys(this.foundItemValuesCache).forEach((cacheKey) => {
				if (cacheKey.startsWith(prefix))
				{
					delete this.foundItemValuesCache[cacheKey];
				}
			});
			Object.keys(this.foundItemValuesErrors).forEach((cacheKey) => {
				if (cacheKey.startsWith(prefix))
				{
					delete this.foundItemValuesErrors[cacheKey];
				}
			});
		},
		resetFoundItems(): void
		{
			this.foundItemsGeneration += 1;
			this.invalidateFoundItemValues(null);
			this.foundItems = {};
			this.foundItemsLoading = {};
			this.foundItemsErrors = {};
			this.selectedFoundItemIds = {};
			this.foundItemsRequestGenerations = {};
			this.foundItemValuesCache = {};
			this.foundItemValuesLoading = {};
			this.foundItemValuesErrors = {};
			this.foundItemsFocusRequest = null;
			this.checkedFilters = {};
		},
		resetLastValues(): void
		{
			this.lastValuesGeneration += 1;
			pendingLastValues = null;
			// An open panel watches it: nothing else would ask for the snapshot that has just gone.
			this.lastValuesInvalidations += 1;
			this.lastValues = {};
			this.lastValuesKey = '';
			this.lastValuesLoading = false;
			// Found items belong to the snapshot they were read against.
			this.resetFoundItems();
		},
		resetDataInspector(): void
		{
			this.contextGeneration += 1;
			this.blockDefinitionId = undefined;
			this.block = null;
			this.activityData = null;
			this.resetGridView();
			// The snapshot stays: reopening the same node reuses it, see resetLastValues().
			this.resetFoundItems();
		},
	},
});
