import { Type } from 'main.core';
import { BuilderModel, type GetterTree, type ActionTree, type MutationTree } from 'ui.vue3.vuex';

import {
	ChatType,
	ParentChatScope,
	RecentType,
	type ChatTypeItem,
	type RecentTypeItem,
	type ParentChatIdType,
} from 'im.v2.const';
import { formatFieldsWithConfig } from 'im.v2.model';
import { MuteManager } from 'im.v2.lib.mute';
import { RecentManager } from 'im.v2.lib.recent';

import { type Chat as ImModelChat } from '../type/chat';
import { type CounterItem as ImModelCounter } from '../type/counter';
import { counterFieldsConfig } from './format/field-config';

type CountersState = { collection: CountersCollection };
type CountersCollection = { [chatId: string]: ImModelCounter };

type RecentTypeMatchParams = {
	collection: CountersCollection,
	counterItem: ImModelCounter,
	recentType: RecentTypeItem,
	parentChatId?: ParentChatIdType,
};

// A recent section constrained to a nesting frame: parentChatId 0 - root chats only, null or absent -
// every nesting level.
type FramedRecentSection = {
	recentSection: RecentTypeItem,
	parentChatId?: ParentChatIdType,
};

type RecentSectionsMatchParams = {
	collection: CountersCollection,
	counterItem: ImModelCounter,
	recentSections: FramedRecentSection[],
};

// noinspection UnnecessaryLocalVariableJS
export class CountersModel extends BuilderModel
{
	getName(): string
	{
		return 'counters';
	}

	getState(): CountersState
	{
		return {
			collection: {},
		};
	}

	getElementState(): ImModelCounter
	{
		return {
			chatId: 0,
			parentChatId: 0,
			counter: 0,
			isMarkedAsUnread: false,
			isMuted: false,
			isNonAnswered: false,
			recentSections: [],
			type: null,
		};
	}

	// eslint-disable-next-line max-lines-per-function
	getGetters(): GetterTree
	{
		return {
			/** @function counters/getTotalChatCounter */
			getTotalChatCounter: (state: CountersState, getters: GetterTree): number => {
				return getters.getCounterByRecentType(RecentType.default);
			},
			/** @function counters/getTotalCopilotCounter */
			getTotalCopilotCounter: (state: CountersState, getters: GetterTree): number => {
				return getters.getCounterByRecentType(RecentType.copilot);
			},
			/** @function counters/getTotalCollabCounter */
			getTotalCollabCounter: (state: CountersState, getters: GetterTree): number => {
				return getters.getCounterByRecentType(RecentType.collab);
			},
			/** @function counters/getTotalTaskCounter */
			getTotalTaskCounter: (state: CountersState, getters: GetterTree): number => {
				return getters.getCounterByRecentType(RecentType.taskComments);
			},
			/** @function counters/getTotalLinesCounter */
			getTotalLinesCounter: (state: CountersState, getters: GetterTree): number => {
				return getters.getCounterByRecentType(RecentType.openlines);
			},
			/** @function counters/getRecentSectionsByChatId */
			getRecentSectionsByChatId: (state: CountersState) => (chatId: number): RecentTypeItem[] => {
				const counterItem = state.collection[chatId];

				if (!counterItem)
				{
					return [];
				}

				return counterItem.recentSections;
			},
			/** @function counters/getCounterByRecentType */
			getCounterByRecentType: (state: CountersState) => (recentType: RecentTypeItem): number => {
				let totalCount = 0;
				const collection = state.collection;

				const shouldCheckParentMute = !RecentManager.isTypeWithNestedChats(recentType);
				for (const counterItem of Object.values(collection))
				{
					if (!this.#shouldCountByRecentType({ collection, counterItem, recentType }))
					{
						continue;
					}

					if (this.#isMuted(counterItem))
					{
						continue;
					}

					if (shouldCheckParentMute && this.#isParentMuted(state.collection, counterItem))
					{
						continue;
					}

					totalCount += this.#resolveCounter(counterItem);
				}

				return totalCount;
			},
			/** @function counters/getCounterByRecentSections */
			getCounterByRecentSections: (state: CountersState) => (
				recentSections: FramedRecentSection[],
			): number => {
				let totalCount = 0;
				const collection = state.collection;

				for (const counterItem of Object.values(collection))
				{
					if (this.#isMuted(counterItem))
					{
						continue;
					}

					if (!this.#isCountedBySections({ collection, counterItem, recentSections }))
					{
						continue;
					}

					totalCount += this.#resolveCounter(counterItem);
				}

				return totalCount;
			},
			/** @function counters/getTotalCounterByIds */
			getTotalCounterByIds: (state: CountersState) => (chatIds: number[]): number => {
				let totalCount = 0;
				const collection = state.collection;

				for (const chatId of chatIds)
				{
					const counterItem = collection[chatId];
					if (!counterItem)
					{
						continue;
					}

					if (this.#isMuted(counterItem) || this.#isParentMuted(collection, counterItem))
					{
						continue;
					}

					totalCount += this.#resolveCounter(counterItem);
				}

				return totalCount;
			},
			/** @function counters/getTotalCounterByIdsWithChildren */
			getTotalCounterByIdsWithChildren: (state: CountersState) => (chatIds: number[]): number => {
				let totalCount = 0;
				const collection = state.collection;

				for (const chatId of chatIds)
				{
					const counterItem = collection[chatId];
					if (!counterItem)
					{
						continue;
					}

					if (this.#isMuted(counterItem) || this.#isParentMuted(collection, counterItem))
					{
						continue;
					}

					totalCount += this.#resolveCounter(counterItem)
						+ this.#sumChildrenCounter(collection, chatId);
				}

				return totalCount;
			},
			/** @function counters/getChildrenTotalCounter */
			getChildrenTotalCounter: (state: CountersState) => (
				parentChatId: number,
				recentType?: RecentTypeItem,
			): number => {
				return this.#sumChildrenCounter(state.collection, parentChatId, recentType);
			},
			/** @function counters/getThreadChildrenIds */
			getThreadChildrenIds: (
				state: CountersState,
				getters: GetterTree,
				rootState,
				rootGetters: GetterTree,
			) => (parentChatId: number): number[] => {
				if (parentChatId === 0)
				{
					return [];
				}

				const threadChatIds = [];
				const parentChatIds = this.#collectParentChatIds(state.collection);
				for (const counterItem of Object.values(state.collection))
				{
					if (counterItem.parentChatId !== parentChatId)
					{
						continue;
					}

					if (this.#isThreadCounter(counterItem, rootGetters, parentChatIds))
					{
						threadChatIds.push(counterItem.chatId);
					}
				}

				return threadChatIds;
			},
			/** @function counters/getThreadChildrenTotalCounter */
			getThreadChildrenTotalCounter: (state: CountersState, getters: GetterTree) => (
				parentChatId: number,
			): number => {
				return getters.getTotalCounterByIds(getters.getThreadChildrenIds(parentChatId));
			},
			/** @function counters/getParentsWithUnreadChildren */
			getParentsWithUnreadChildren: (state: CountersState): Set<number> => {
				const parentChatIds = new Set();
				for (const counterItem of Object.values(state.collection))
				{
					if (this.#isCountedForParent(counterItem))
					{
						parentChatIds.add(counterItem.parentChatId);
					}
				}

				return parentChatIds;
			},
			/** @function counters/getChildrenIdsWithCounter */
			getChildrenIdsWithCounter: (state: CountersState) => (parentChatId: number): number[] => {
				if (parentChatId === 0)
				{
					return [];
				}

				const childrenIdsWithCounter = [];
				for (const counterItem of Object.values(state.collection))
				{
					const hasRequiredParent = counterItem.parentChatId === parentChatId;
					if (!hasRequiredParent || counterItem.counter === 0)
					{
						continue;
					}

					childrenIdsWithCounter.push(counterItem.chatId);
				}

				return childrenIdsWithCounter;
			},
			/** @function counters/getTreeChatIdsWithUnread */
			getTreeChatIdsWithUnread: (state: CountersState) => (parentChatId: number): number[] => {
				if (parentChatId === 0)
				{
					return [];
				}

				const chatIds = [];
				for (const counterItem of Object.values(state.collection))
				{
					const isInTree = counterItem.chatId === parentChatId || counterItem.parentChatId === parentChatId;
					if (!isInTree || this.#isMuted(counterItem) || this.#resolveCounter(counterItem) === 0)
					{
						continue;
					}

					chatIds.push(counterItem.chatId);
				}

				return chatIds;
			},
			/** @function counters/getCounterByChatId */
			getCounterByChatId: (state: CountersState) => (chatId: number): number => {
				const counterItem = state.collection[chatId];

				if (!counterItem)
				{
					return 0;
				}

				return counterItem.counter;
			},
			/**
			 * The number the recent row shows: the real unread count, or the bare indicator of a line
			 * whose session is not answered yet. Arithmetic of reading takes getCounterByChatId instead.
			 * @function counters/getDisplayCounterByChatId
			 */
			getDisplayCounterByChatId: (state: CountersState) => (chatId: number): number => {
				const counterItem = state.collection[chatId];

				if (!counterItem)
				{
					return 0;
				}

				if (counterItem.counter > 0)
				{
					return counterItem.counter;
				}

				return counterItem.isNonAnswered ? 1 : 0;
			},
			/** @function counters/getUnreadStatus */
			getUnreadStatus: (state: CountersState) => (chatId: number): boolean => {
				const counterItem = state.collection[chatId];

				if (!counterItem)
				{
					return false;
				}

				return counterItem.isMarkedAsUnread;
			},
		};
	}

	/* eslint-disable no-param-reassign */
	getActions(): ActionTree
	{
		return {
			/** @function counters/setCounters */
			setCounters: (store, payload: ImModelCounter[]) => {
				if (!Type.isArray(payload))
				{
					return;
				}

				const preparedItems = payload.map((counterItem) => {
					const preparedItem = this.#formatFields(counterItem);
					const existingItem = store.state.collection[counterItem.chatId];

					if (existingItem)
					{
						return { ...existingItem, ...preparedItem };
					}

					return { ...this.getElementState(), ...preparedItem };
				});

				store.commit('setCounters', preparedItems);
			},
			/** @function counters/setCounter */
			setCounter: (store, payload: { chatId: number, counter: number }) => {
				const { chatId } = payload;

				const existingItem = store.state.collection[chatId];
				if (!existingItem)
				{
					return;
				}

				store.commit('setCounter', payload);
			},
			/** @function counters/setUnreadStatus */
			setUnreadStatus: (store, payload: { chatId: number, status: boolean }) => {
				const { chatId } = payload;

				const existingItem = store.state.collection[chatId];
				if (!existingItem)
				{
					return;
				}

				store.commit('setUnreadStatus', payload);
			},
			/** @function counters/setMuteStatus */
			setMuteStatus: (store, payload: { chatId: number, status: boolean }) => {
				const { chatId } = payload;

				const existingItem = store.state.collection[chatId];
				if (!existingItem)
				{
					return;
				}

				store.commit('setMuteStatus', payload);
			},
			/** @function counters/clearByRecentType */
			clearByRecentType: (store, payload: { recentType: RecentTypeItem, parentChatId: number }) => {
				const { recentType, parentChatId } = payload;
				const collection = store.state.collection;

				const idsToClear = [];
				for (const counterItem of Object.values(collection))
				{
					if (!this.#shouldClearByRecentType({ collection, counterItem, recentType, parentChatId }))
					{
						continue;
					}

					idsToClear.push(counterItem.chatId);
				}

				for (const chatId of idsToClear)
				{
					this.#clearItem(store, chatId, true);
				}
			},
			// Reading a dialog keeps the non-answered indicator, deleting the chat itself takes it away.
			/** @function counters/clearById */
			clearById: (store, payload: { chatId: number, keepNonAnswered?: boolean }) => {
				const { chatId, keepNonAnswered = false } = payload;
				const collection = store.state.collection;

				this.#clearItem(store, chatId, keepNonAnswered);

				for (const counterItem of Object.values(collection))
				{
					const hasRequiredParent = counterItem.parentChatId === chatId;
					if (!hasRequiredParent)
					{
						continue;
					}

					this.#clearItem(store, counterItem.chatId, keepNonAnswered);
				}
			},
			/**
			 * `chatTypes` is the set the server limited its own clearing to. Without it every child is
			 * cleared, as before: an event that names no set did not narrow anything. Only direct
			 * children are walked here, the same single level the comment scope of the server covers.
			 * @function counters/clearByParentId
			 */
			clearByParentId: (store, payload: { parentChatId: number, chatTypes?: ?ChatTypeItem[] }) => {
				const { parentChatId, chatTypes = null } = payload;
				const collection = store.state.collection;
				const parentChatIds: Set<number> = chatTypes ? this.#collectParentChatIds(collection) : new Set();

				for (const counterItem of Object.values(collection))
				{
					const hasRequiredParent = counterItem.parentChatId === parentChatId;
					if (!hasRequiredParent)
					{
						continue;
					}

					if (chatTypes && !this.#hasChatType(counterItem, chatTypes, store.rootGetters, parentChatIds))
					{
						continue;
					}

					store.commit('delete', counterItem.chatId);
				}
			},
			/** @function counters/clear */
			clear: (store) => {
				store.commit('clearCollection');
			},
		};
	}

	getMutations(): MutationTree
	{
		return {
			setCounters: (state: CountersState, payload: ImModelCounter[]) => {
				payload.forEach((counterItem) => {
					state.collection[counterItem.chatId] = counterItem;
				});
			},
			setCounter: (state: CountersState, payload: { chatId: number, counter: number }) => {
				const { chatId, counter } = payload;

				const existingItem = state.collection[chatId];
				existingItem.counter = counter;
			},
			setUnreadStatus: (state: CountersState, payload: { chatId: number, status: boolean }) => {
				const { chatId, status } = payload;

				const existingItem = state.collection[chatId];
				existingItem.isMarkedAsUnread = status;
			},
			setMuteStatus: (state: CountersState, payload: { chatId: number, status: boolean }) => {
				const { chatId, status } = payload;

				const existingItem = state.collection[chatId];
				existingItem.isMuted = status;
			},
			delete: (state: CountersState, chatId: number) => {
				delete state.collection[chatId];
			},
			resetToIndicator: (state: CountersState, chatId: number) => {
				const existingItem = state.collection[chatId];

				existingItem.counter = 0;
				existingItem.isMarkedAsUnread = false;
			},
			clearCollection: (state: CountersState) => {
				const keptItems = {};
				for (const counterItem of Object.values(state.collection))
				{
					if (!counterItem.isNonAnswered)
					{
						continue;
					}

					keptItems[counterItem.chatId] = { ...counterItem, counter: 0, isMarkedAsUnread: false };
				}

				state.collection = keptItems;
			},
		};
	}

	#shouldCountByRecentType(params: RecentTypeMatchParams): boolean
	{
		const { collection, counterItem, recentType } = params;

		// chat's parent has section
		if (this.#hasParentRecentType({ collection, counterItem, recentType }))
		{
			return true;
		}

		const isNestedChat = counterItem.parentChatId > 0;
		if (isNestedChat)
		{
			const shouldUseChildrenCounter = RecentManager.isTypeWithNestedChats(recentType);

			// nested chat has its own section - only for specific recent types
			return shouldUseChildrenCounter && this.#hasRecentType(counterItem, recentType);
		}

		return this.#hasRecentType(counterItem, recentType);
	}

	// A chat is counted when at least one of the sections counts it: either through the section of its
	// direct parent, or through its own section inside the nesting frame of that section.
	// The frame is what makes the mute of a parent stick, so there is no bypass of the parent-mute check here.
	#isCountedBySections(params: RecentSectionsMatchParams): boolean
	{
		const { collection, counterItem, recentSections } = params;

		for (const { recentSection: recentType, parentChatId } of recentSections)
		{
			// the direct parent's section: the frame does not apply, the parent mute does
			if (this.#hasParentRecentType({ collection, counterItem, recentType }))
			{
				if (!this.#isParentMuted(collection, counterItem))
				{
					return true;
				}

				continue;
			}

			// the chat's own section, but only inside the frame of that section
			if (!this.#hasRecentType(counterItem, recentType))
			{
				continue;
			}

			// a section without a frame of its own takes every nesting level
			const hasFrame = Type.isNumber(parentChatId);
			if (!hasFrame || counterItem.parentChatId === parentChatId)
			{
				return true;
			}
		}

		return false;
	}

	#shouldClearByRecentType(params: RecentTypeMatchParams): boolean
	{
		const { collection, counterItem, recentType, parentChatId } = params;

		// chat's parent has section
		if (this.#hasParentRecentType({ collection, counterItem, recentType }))
		{
			return true;
		}

		const isAllScope = parentChatId === ParentChatScope.all;
		const matchesParentScope = isAllScope || parentChatId === counterItem.parentChatId;
		if (!matchesParentScope)
		{
			return false;
		}

		return this.#hasRecentType(counterItem, recentType);
	}

	// Only a channel has no children but its comments; a project chat keeps nested task chats and
	// channels there too, so every question about a child's kind goes through this one resolution. The
	// type the server put on the counter answers it wherever it arrived, and the two steps below cover
	// the items it did not reach.
	#resolveChildChatType(
		counterItem: ImModelCounter,
		rootGetters: GetterTree,
		parentChatIds: Set<number>,
	): ?ChatTypeItem
	{
		if (counterItem.type)
		{
			return counterItem.type;
		}

		const childChat: ?ImModelChat = rootGetters['chats/getByChatId'](counterItem.chatId);
		if (childChat)
		{
			return childChat.type;
		}

		// Reached by a counter of a portal that does not send the type yet and by an item a pull handler
		// built without it. The chat of a thread reaches the collection only once it is opened, while its
		// counter comes with the application config, so an unknown child is told by the tree instead. Two
		// things are true of a discussion and of nothing else here: it holds no place of its own in the
		// recent list, unlike every nested chat of a project, and it carries no chats - the relation
		// registry of the server declares the comment type childless. The second half is not spare: an
		// ancestor the user keeps out of their recent list reaches the counter registry with its sections
		// emptied on purpose (UserCountersCollector), and only its own children tell it from a thread.
		const isKnownParent = parentChatIds.has(counterItem.chatId);

		return counterItem.recentSections.length === 0 && !isKnownParent ? ChatType.comment : null;
	}

	#isThreadCounter(counterItem: ImModelCounter, rootGetters: GetterTree, parentChatIds: Set<number>): boolean
	{
		return this.#resolveChildChatType(counterItem, rootGetters, parentChatIds) === ChatType.comment;
	}

	// Every counter of a nested chat keeps its parent in the collection - a chain broken at any step is
	// dropped by the server (UserCounters::removeOrphaned), so the parents of the tree are exactly the
	// ids named by somebody.
	#collectParentChatIds(collection: CountersCollection): Set<number>
	{
		const parentChatIds: Set<number> = new Set();
		for (const counterItem of Object.values(collection))
		{
			if (counterItem.parentChatId > 0)
			{
				parentChatIds.add(counterItem.parentChatId);
			}
		}

		return parentChatIds;
	}

	// The types named by the server are compared to the type of a chat as it is: both sides are the
	// same value of `Chat::getType()`, so there is nothing to translate between them.
	#hasChatType(
		counterItem: ImModelCounter,
		chatTypes: ChatTypeItem[],
		rootGetters: GetterTree,
		parentChatIds: Set<number>,
	): boolean
	{
		const childChatType = this.#resolveChildChatType(counterItem, rootGetters, parentChatIds);

		return childChatType !== null && chatTypes.includes(childChatType);
	}

	#hasRecentType(counterItem: ImModelCounter, recentType: RecentTypeItem): boolean
	{
		return counterItem.recentSections.includes(recentType);
	}

	#hasParentRecentType(params: RecentTypeMatchParams): boolean
	{
		const { counterItem, collection, recentType } = params;

		const parentChatId = counterItem.parentChatId;
		const parentChat = collection[parentChatId];
		if (parentChatId === 0 || !parentChat)
		{
			return false;
		}

		return parentChat.recentSections.includes(recentType);
	}

	// The rules of mute of the person, taken once per call of a getter and passed down from there: a pass
	// The row carries every field the answer needs, and the collection here is fuller than the model of
	// chats - a counter arrives for a chat no page has loaded yet - so nothing is looked up per row.
	// The indicator of a non-answered line outlives the mute of its chat.
	#isMuted(counterItem: ImModelCounter): boolean
	{
		return MuteManager.isMutedByChatFields(counterItem) && !counterItem.isNonAnswered;
	}

	#isParentMuted(collection: CountersCollection, counterItem: ImModelCounter): boolean
	{
		const parent = collection[counterItem.parentChatId];
		if (!parent)
		{
			return false;
		}

		return this.#isMuted(parent);
	}

	#sumChildrenCounter(
		collection: CountersCollection,
		parentChatId: number,
		recentType?: RecentTypeItem,
	): number
	{
		if (parentChatId === 0)
		{
			return 0;
		}

		let totalCount = 0;
		for (const counterItem of Object.values(collection))
		{
			if (
				counterItem.parentChatId !== parentChatId
				|| !this.#isCountedForParent(counterItem, recentType)
			)
			{
				continue;
			}

			totalCount += this.#resolveCounter(counterItem);
		}

		return totalCount;
	}

	#isCountedForParent(
		counterItem: ImModelCounter,
		recentType?: RecentTypeItem,
	): boolean
	{
		if (counterItem.parentChatId === 0 || this.#isMuted(counterItem))
		{
			return false;
		}

		if (recentType && !this.#hasRecentType(counterItem, recentType))
		{
			return false;
		}

		return this.#resolveCounter(counterItem) > 0;
	}

	// The weight of a chat in an aggregate, kept equal to LegacyCountersAdapter: a muted chat weighs
	// nothing, except a non-answered line - its indicator weighs exactly one, its unread count stays hidden.
	#resolveCounter(counterItem: ImModelCounter): number
	{
		if (MuteManager.isMutedByChatFields(counterItem))
		{
			return counterItem.isNonAnswered ? 1 : 0;
		}

		if (counterItem.counter > 0)
		{
			return counterItem.counter;
		}

		if (counterItem.isMarkedAsUnread || counterItem.isNonAnswered)
		{
			return 1;
		}

		return 0;
	}

	#clearItem(store, chatId: number, keepNonAnswered: boolean): void
	{
		const counterItem = store.state.collection[chatId];
		if (keepNonAnswered && counterItem?.isNonAnswered)
		{
			store.commit('resetToIndicator', chatId);

			return;
		}

		store.commit('delete', chatId);
	}

	#formatFields(counterItem: Partial<ImModelCounter>): ImModelCounter
	{
		return formatFieldsWithConfig(counterItem, counterFieldsConfig);
	}
}
