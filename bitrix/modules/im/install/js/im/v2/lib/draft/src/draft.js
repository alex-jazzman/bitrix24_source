import { Type, type JsonObject } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';

import { Core } from 'im.v2.application.core';
import { ChatType, EventType, TextareaPanelType, type OnLayoutChangeEvent } from 'im.v2.const';
import { Logger } from 'im.v2.lib.logger';
import { type ImModelChat } from 'im.v2.model';
import { type PanelContext } from 'im.v2.provider.service.sending';

import { IndexedDbManager } from './indexed-db-manager';

type TextareaPanelTypeItem = $Values<typeof TextareaPanelType>;
type Draft = {
	text?: string,
	panelType?: TextareaPanelTypeItem,
	panelContext?: PanelContext,
	mentions?: JsonObject
};
type EditSession = {
	messageId: number,
	text: string,
	mentions: JsonObject,
};

const WRITE_TO_STORAGE_TIMEOUT = 1000;
const SHOW_DRAFT_IN_RECENT_TIMEOUT = 1500;

const STORAGE_KEY = 'recentDraft';

const NOT_AVAILABLE_CHAT_TYPES = new Set([ChatType.comment]);
const STANDALONE_SECTION_CHAT_TYPES = new Set([ChatType.taskComments, ChatType.lines]);

export class DraftManager
{
	static instance: DraftManager = null;

	inited: boolean = false;
	drafts: { [dialogId: string]: Draft } = {};
	#changedDialogIds: Set<string> = new Set();
	#changeVersions: Map<string, number> = new Map();
	#changeCounter: number = 0;
	#editSessions: Map<string, ?EditSession> = new Map();
	#isSubscribedToRecentItems: boolean = false;

	static getInstance(): DraftManager
	{
		if (!DraftManager.instance)
		{
			DraftManager.instance = new DraftManager();
		}

		return DraftManager.instance;
	}

	constructor()
	{
		EventEmitter.subscribe(EventType.layout.onLayoutChange, this.#onLayoutChange.bind(this));
	}

	async initDraftHistory()
	{
		let draftHistory = null;
		try
		{
			draftHistory = await IndexedDbManager.getInstance().get(STORAGE_KEY, {});
		}
		catch (error)
		{
			// eslint-disable-next-line no-console
			console.error('DraftManager: error initing draft history', error);

			return;
		}
		this.#fillDraftsFromStorage(draftHistory);
		this.#subscribeRecentItems();

		Logger.warn('DraftManager: initDrafts:', this.drafts);
		this.#setRecentListDraftText();
		this.inited = true;
	}

	setDraftText(dialogId: string, text: string): void
	{
		if (!this.#canWriteDraft(dialogId))
		{
			return;
		}

		if (!this.drafts[dialogId])
		{
			this.drafts[dialogId] = {};
		}
		this.drafts[dialogId].text = text;

		this.#markChanged(dialogId);
		this.#refreshSaveTimeout();
	}

	setDraftPanel(dialogId: string, panelType: TextareaPanelTypeItem, panelContext: PanelContext): void
	{
		if (!this.#canWriteDraft(dialogId) || panelType === TextareaPanelType.edit)
		{
			return;
		}

		const hasNothingToRemember = !this.drafts[dialogId] && panelType === TextareaPanelType.none;
		if (hasNothingToRemember)
		{
			return;
		}

		if (!this.drafts[dialogId])
		{
			this.drafts[dialogId] = {};
		}
		this.drafts[dialogId].panelType = panelType;
		this.drafts[dialogId].panelContext = this.#copyPanelContext(panelContext);

		this.#markChanged(dialogId);
		this.#refreshSaveTimeout();
	}

	setDraftMentions(dialogId: string, mentions: JsonObject): void
	{
		if (!this.#canWriteDraft(dialogId))
		{
			return;
		}

		if (!this.drafts[dialogId])
		{
			this.drafts[dialogId] = {};
		}
		this.drafts[dialogId].mentions = mentions;

		this.#markChanged(dialogId);
		this.#refreshSaveTimeout();
	}

	startEditSession(dialogId: string): void
	{
		if (!this.#isValidDialogId(dialogId))
		{
			return;
		}

		if (!this.#editSessions.has(dialogId))
		{
			this.#editSessions.set(dialogId, null);
		}
	}

	setEditSession(dialogId: string, session: EditSession): void
	{
		if (!this.isInEditSession(dialogId))
		{
			return;
		}

		this.#editSessions.set(dialogId, {
			...session,
			mentions: { ...session.mentions },
		});
	}

	getEditSession(dialogId: string): ?EditSession
	{
		const session = this.#editSessions.get(dialogId);
		if (!session)
		{
			return undefined;
		}

		return {
			...session,
			mentions: { ...session.mentions },
		};
	}

	finishEditSession(dialogId: string): Draft
	{
		this.#editSessions.delete(dialogId);

		return this.peekDraft(dialogId);
	}

	isInEditSession(dialogId: string): boolean
	{
		return this.#editSessions.has(dialogId);
	}

	peekDraft(dialogId: string): Draft
	{
		const draft = this.drafts[dialogId];
		if (!draft)
		{
			return {};
		}

		const copy = { ...draft };
		if (Type.isPlainObject(draft.mentions))
		{
			copy.mentions = { ...draft.mentions };
		}

		if (draft.panelContext)
		{
			copy.panelContext = this.#copyPanelContext(draft.panelContext);
		}

		return copy;
	}

	getReplyMessageId(dialogId: string): ?number
	{
		if (this.isInEditSession(dialogId))
		{
			return undefined;
		}

		const draft = this.drafts[dialogId];
		if (draft?.panelType !== TextareaPanelType.reply)
		{
			return undefined;
		}

		return draft.panelContext?.messageId;
	}

	async getDraft(dialogId: string): Promise<Draft>
	{
		if (!this.#isValidDialogId(dialogId))
		{
			return {};
		}

		if (!this.inited)
		{
			await this.initDraftHistory();
		}

		return this.drafts[dialogId] ?? {};
	}

	async reloadDraftFromStorage(dialogId: string): Promise<void>
	{
		if (!this.#isValidDialogId(dialogId))
		{
			return;
		}

		this.#forceSavePendingChanges();

		if (!this.inited)
		{
			await this.initDraftHistory();

			return;
		}

		let draftHistory = null;
		try
		{
			draftHistory = await IndexedDbManager.getInstance().get(STORAGE_KEY, {});
		}
		catch (error)
		{
			// eslint-disable-next-line no-console
			console.error('DraftManager: error reloading draft from storage', error);

			return;
		}

		if (!Type.isPlainObject(draftHistory))
		{
			return;
		}

		if (this.#hasUnsavedChanges(dialogId))
		{
			return;
		}

		const storedDraft = draftHistory[dialogId];
		if (Type.isPlainObject(storedDraft))
		{
			this.drafts[dialogId] = storedDraft;
		}
		else
		{
			delete this.drafts[dialogId];
		}
	}

	clearDraft(dialogId: string)
	{
		if (!this.#isValidDialogId(dialogId))
		{
			return;
		}

		delete this.drafts[dialogId];
		this.#markChanged(dialogId);
		this.#saveImmediately();
		this.#setRecentItemDraftText(dialogId, '');
	}

	async setRecentDraftText(dialogId: string): Promise<void>
	{
		if (!this.#isValidDialogId(dialogId))
		{
			return;
		}

		const { text = '' } = await this.getDraft(dialogId);
		this.#setRecentItemDraftText(dialogId, text.trim());
	}

	#fillDraftsFromStorage(draftHistory: { [dialogId: string]: Draft }): void
	{
		if (!Type.isPlainObject(draftHistory))
		{
			return;
		}

		Object.entries(draftHistory).forEach(([dialogId, draft]) => {
			if (!Type.isPlainObject(draft) || !this.#isValidDialogId(dialogId) || this.#hasUnsavedChanges(dialogId))
			{
				return;
			}

			this.drafts[dialogId] = draft;
		});
	}

	#setRecentListDraftText()
	{
		Object.entries(this.drafts).forEach(([dialogId, draft]) => {
			this.#setRecentItemDraftText(dialogId, (draft.text ?? '').trim());
		});
	}

	#subscribeRecentItems(): void
	{
		if (this.#isSubscribedToRecentItems)
		{
			return;
		}
		this.#isSubscribedToRecentItems = true;

		// DraftManager is a page singleton with no teardown point, so the subscription is never disposed.
		Core.getStore().subscribeAction({
			after: (action: { type: string, payload: Object | Object[] }) => {
				if (action.type !== 'recent/set')
				{
					return;
				}

				const items = Type.isArray(action.payload) ? action.payload : [action.payload];
				items.forEach((item) => {
					const dialogId = String(item?.dialogId ?? item?.id ?? '');
					const text = (this.drafts[dialogId]?.text ?? '').trim();
					if (!text)
					{
						return;
					}

					this.#setRecentItemDraftText(dialogId, text, { addFakeItems: false });
				});
			},
		});
	}

	#setRecentItemDraftText(dialogId: string, text: string, { addFakeItems }: { addFakeItems?: boolean } = {})
	{
		if (!this.#canSetRecentItemDraftText(dialogId))
		{
			return;
		}

		void Core.getStore().dispatch('recent/setDraft', {
			dialogId,
			text,
			addFakeItems: addFakeItems ?? this.#canUseFakeItems(dialogId),
		});
	}

	#onLayoutChange(event: BaseEvent<OnLayoutChangeEvent>)
	{
		const { from } = event.getData();
		const dialogId = from.entityId;
		if (!this.#isValidDialogId(dialogId))
		{
			return;
		}

		setTimeout(async () => {
			const { text = '' } = await this.getDraft(dialogId);
			this.#setRecentItemDraftText(dialogId, text.trim());
		}, SHOW_DRAFT_IN_RECENT_TIMEOUT);
	}

	#refreshSaveTimeout()
	{
		clearTimeout(this.writeToStorageTimeout);
		this.writeToStorageTimeout = setTimeout(() => {
			this.writeToStorageTimeout = null;
			void this.#saveToIndexedDb();
		}, WRITE_TO_STORAGE_TIMEOUT);
	}

	#forceSavePendingChanges()
	{
		if (!this.writeToStorageTimeout)
		{
			return;
		}

		this.#saveImmediately();
	}

	#saveImmediately()
	{
		clearTimeout(this.writeToStorageTimeout);
		this.writeToStorageTimeout = null;
		void this.#saveToIndexedDb();
	}

	async #saveToIndexedDb(): Promise<void>
	{
		if (this.#changedDialogIds.size === 0)
		{
			return;
		}

		const writtenVersions = new Map(
			[...this.#changedDialogIds].map((dialogId) => [dialogId, this.#changeVersions.get(dialogId)]),
		);

		try
		{
			await IndexedDbManager.getInstance().update(STORAGE_KEY, (storedDrafts) => {
				const result = { ...storedDrafts };
				writtenVersions.forEach((_, dialogId) => {
					const draft = this.#prepareDraft(dialogId);
					if (draft)
					{
						result[dialogId] = draft;
					}
					else
					{
						delete result[dialogId];
					}
				});

				return result;
			});
		}
		catch (error)
		{
			console.error('DraftManager: error saving drafts', error);

			return;
		}

		writtenVersions.forEach((version, dialogId) => {
			if (this.#changeVersions.get(dialogId) !== version)
			{
				return;
			}

			this.#changedDialogIds.delete(dialogId);
			this.#changeVersions.delete(dialogId);
		});
	}

	#prepareDraft(dialogId: string): ?Draft
	{
		const draft = this.drafts[dialogId];
		const text = (draft?.text ?? '').trim();
		if (!text)
		{
			return null;
		}

		return {
			text,
			mentions: draft.mentions,
		};
	}

	#markChanged(dialogId: string): void
	{
		this.#changeCounter++;
		this.#changedDialogIds.add(dialogId);
		this.#changeVersions.set(dialogId, this.#changeCounter);
	}

	#hasUnsavedChanges(dialogId: string): boolean
	{
		return this.#changedDialogIds.has(dialogId);
	}

	#canWriteDraft(dialogId: string): boolean
	{
		return this.#isValidDialogId(dialogId) && !this.isInEditSession(dialogId);
	}

	#copyPanelContext(panelContext: PanelContext): PanelContext
	{
		if (!Type.isPlainObject(panelContext))
		{
			return panelContext;
		}

		const copy = { ...panelContext };
		if (Type.isArray(panelContext.messagesIds))
		{
			copy.messagesIds = [...panelContext.messagesIds];
		}

		return copy;
	}

	#canSetRecentItemDraftText(dialogId: string): boolean
	{
		const chat = this.#getChat(dialogId);
		if (!chat)
		{
			return false;
		}

		return !NOT_AVAILABLE_CHAT_TYPES.has(chat.type);
	}

	#getChat(dialogId: string): ?ImModelChat
	{
		return Core.getStore().getters['chats/get'](dialogId);
	}

	#isValidDialogId(dialogId: string): boolean
	{
		return Type.isStringFilled(dialogId) && dialogId !== '0';
	}

	#canUseFakeItems(dialogId: string): boolean
	{
		const { type: chatType, parentChatId }: ImModelChat = this.#getChat(dialogId);

		const isStandaloneSection = STANDALONE_SECTION_CHAT_TYPES.has(chatType);
		const isNestedChat = parentChatId > 0;

		return !isStandaloneSection && !isNestedChat;
	}
}
