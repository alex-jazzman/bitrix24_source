import { Core } from 'im.v2.application.core';
import { ActionByRole, AiAssistantSearchBlockName, ChatType, CopilotGenerationStatus, CopilotRole, MessageComponent, RestMethod, UserRole } from 'im.v2.const';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { InputAction, InputActionListener } from 'im.v2.lib.input-action';
import { Logger } from 'im.v2.lib.logger';
import { MessageManager } from 'im.v2.lib.message';
import { PermissionManager } from 'im.v2.lib.permission';
import { runAction } from 'im.v2.lib.rest';
import { Utils } from 'im.v2.lib.utils';

import { type JsonObject } from 'main.core';
import { computed } from 'ui.vue3';
import { type Store } from 'ui.vue3.vuex';
import {
	type ImModelChat,
	type ImModelCopilotRole,
	type ImModelInputActions,
	type ImModelMessage,
	type ImModelCopilotGenerationState,
} from 'im.v2.model';
import { CopilotChatService, McpSelection } from 'im.v2.provider.service.copilot';

export function isCopilotGenerationActive(message: ImModelMessage, store: Store): boolean
{
	if (message.componentParams?.copilotGenerationActive === true)
	{
		return true;
	}

	// transitional fallback: older pending messages come without the flag
	const blocks = store.getters['messages/builder/getBlocks'](message.id);

	return blocks.some((block: { type: string }) => block.type === AiAssistantSearchBlockName);
}

// The candidate answer is a property of the chat, not of a message, but the question is asked by
// the panel of every eligible answer. Computing it per chat turns those repeated walks over the
// whole loaded history into one, and leaves a single subscription to the message collection
// instead of one per panel. Only a one-to-one chat with the assistant ever gets here, so the map
// stays as small as the number of such chats the user opened.
const regenerateCandidates: Map<number, { value: number | string | null }> = new Map();

const getRegenerateCandidateId = (store: Store, chatId: number): number | string | null => {
	if (!regenerateCandidates.has(chatId))
	{
		regenerateCandidates.set(chatId, computed(() => findRegenerateCandidateId(store, chatId)));
	}

	return regenerateCandidates.get(chatId).value;
};

const findRegenerateCandidateId = (store: Store, chatId: number): number | string | null => {
	const messages: ImModelMessage[] = store.getters['messages/getByChatId'](chatId);

	for (let index = messages.length - 1; index >= 0; index--)
	{
		const current: ImModelMessage = messages[index];

		// service records are authored by "0" on the client; unsent ones are not a turn yet
		if (current.authorId === 0 || MessageManager.isTempMessage(current.id))
		{
			continue;
		}

		if (isHumanAuthor(store, current.authorId))
		{
			return null;
		}

		if (current.canRegenerate)
		{
			return current.id;
		}
	}

	return null;
};

// a fake author id (a message sent under a substituted name) is not an integer and never a boundary
const isHumanAuthor = (store: Store, authorId: number | string): boolean => {
	return Number.isInteger(authorId) && authorId > 0 && !store.getters['users/bots/isCopilot'](authorId);
};

// The lock must outlive any single CopilotManager: a new instance is created in every component,
// so the release machinery of a chat lives next to the class, not inside it.
const REGENERATE_LOCK_TIMEOUT = 30000;
const regenerateReleaseRegistry: Map<string, { timerId: number, unwatch: () => void }> = new Map();

// Attempts of one answer are told apart by this counter: after the upper bound frees the chat the
// user may press the same answer again, and the late response of the previous attempt matches the
// new lock by message id alone. The lock never leaves the tab, so a per-tab counter is unique.
let regenerateAttemptCounter = 0;

export class CopilotManager
{
	static #pendingStops: WeakMap<Store, Map<string, ImModelCopilotGenerationState>> = new WeakMap();
	store: Store;
	#draftChatId: ?string = null;
	#draftRealDialogId: ?string = null;
	#draftFetchPromise: ?Promise<?string> = null;

	constructor()
	{
		this.store = Core.getStore();
	}

	draftChatCreate(): string
	{
		if (!FeatureManager.isFeatureAvailable(Feature.isCopilotDraftChatAvailable))
		{
			return '';
		}

		if (this.#draftChatId)
		{
			return this.#draftChatId;
		}

		const draftChatId = Utils.dialog.buildTempAiAssistantDialogId();
		this.#draftChatId = draftChatId;

		void this.store.dispatch('chats/add', {
			dialogId: draftChatId,
			type: ChatType.copilot,
			role: UserRole.member,
			isTextareaEnabled: true,
		});

		void this.store.dispatch('copilot/chats/set', {
			dialogId: draftChatId,
			role: CopilotRole.universalCode,
			aiModel: 'none',
			reasoningEnabled: false,
			researchEnabled: false,
			forceSearchEnabled: false,
			agentModeEnabled: false,
			mcpAuths: [],
		});

		this.#draftFetchPromise = this.#fetchDraftInBackground();

		return draftChatId;
	}

	draftChatGetRealPromise(): ?Promise<?string>
	{
		return this.#draftFetchPromise;
	}

	draftChatRetryGetReal(): ?Promise<?string>
	{
		if (!this.#draftChatId)
		{
			return null;
		}

		this.#draftFetchPromise = this.#fetchDraftInBackground();

		return this.#draftFetchPromise;
	}

	getEmptyStateDraftKey(): string
	{
		return `bgpt-empty-state-${Core.getSiteId()}-${Core.getUserId()}`;
	}

	draftChatDispose(): void
	{
		if (!this.#draftChatId)
		{
			return;
		}

		const draftChatId = this.#draftChatId;
		this.#draftChatId = null;
		this.#draftRealDialogId = null;
		this.#draftFetchPromise = null;

		void this.store.dispatch('copilot/chats/delete', draftChatId);
		void this.store.dispatch('chats/delete', { dialogId: draftChatId });
	}

	async #fetchDraftInBackground(): Promise<?string>
	{
		const draftDialogId = this.#draftChatId;
		try
		{
			// Response goes through the shared LoadService pipeline (chats, messages, copilot/*, etc.)
			// and marks the chat as inited, so ChatOpener skips the redundant Chat.load on setLayout.
			const result = await new CopilotChatService().fetchDraftChat();
			const realDialogId = result?.dialogId ?? null;
			if (realDialogId)
			{
				this.#draftRealDialogId = realDialogId;
				// not awaited: the real dialog id must not wait for the save round-trip
				void this.#transferDraftMcpSelection(draftDialogId, realDialogId);
			}

			return realDialogId;
		}
		catch
		{
			return null;
		}
	}

	// nobody awaits the carry-over, so an unexpected failure of it must not leave the method as a
	// rejection: it would land as an unhandled one on whatever runs at that moment
	async #transferDraftMcpSelection(fromDialogId: ?string, toDialogId: string): Promise<void>
	{
		try
		{
			await this.#carryDraftMcpSelectionOver(fromDialogId, toDialogId);
		}
		catch (error)
		{
			Logger.warn('CopilotManager: draft mcp selection transfer failed', error);
		}
	}

	async #carryDraftMcpSelectionOver(fromDialogId: ?string, toDialogId: string): Promise<void>
	{
		if (!FeatureManager.isFeatureAvailable(Feature.isAiAssistantMcpSelectionRestoreAvailable) || !fromDialogId)
		{
			return;
		}

		const mcpAuths = this.store.getters['copilot/chats/getMcpAuths'](fromDialogId);
		await this.store.dispatch('copilot/chats/migrate', { fromDialogId, toDialogId });
		if (mcpAuths.length === 0)
		{
			return;
		}

		// saving a chat missing from the store would fail and drop the confirmation just migrated
		if (!this.store.getters['chats/get'](toDialogId)?.chatId)
		{
			Logger.warn('CopilotManager: created chat is not in the store, mcp selection is kept locally');

			return;
		}

		// the set is saved as a whole: if one connection went away the server refuses all of it and
		// the service rolls the chat back and leaves the refusal status on it
		await new McpSelection().save({ dialogId: toDialogId, mcpAuths });
	}

	async handleRecentListResponse(copilotData: JsonObject): Promise
	{
		if (!copilotData)
		{
			return Promise.resolve();
		}

		const { roles, chats, messages } = copilotData;
		if (!roles)
		{
			return Promise.resolve();
		}

		return Promise.all([
			this.store.dispatch('copilot/chats/set', chats),
			this.store.dispatch('copilot/roles/add', roles),
			this.store.dispatch('copilot/messages/add', messages),
		]);
	}

	async handleChatLoadResponse(copilotData: JsonObject): Promise
	{
		if (!copilotData)
		{
			return Promise.resolve();
		}

		const { aiProvider, chats, roles, messages } = copilotData;
		if (!roles)
		{
			// the chat payload carries the saved mcp selection, so chats are stored even without roles
			return this.store.dispatch('copilot/chats/set', chats);
		}

		return Promise.all([
			this.store.dispatch('copilot/setProvider', aiProvider),
			this.store.dispatch('copilot/roles/add', roles),
			this.store.dispatch('copilot/chats/set', chats),
			this.store.dispatch('copilot/messages/add', messages),
			this.store.dispatch('copilot/votes/add', this.#extractVotesFromMessages(messages)),
		]);
	}

	async handleRoleUpdate(copilotData: JsonObject): Promise
	{
		const { chats, roles } = copilotData;
		if (!roles)
		{
			return Promise.resolve();
		}

		return Promise.all([
			this.store.dispatch('copilot/roles/add', roles),
			this.store.dispatch('copilot/chats/set', chats),
		]);
	}

	async handleMessageAdd(copilotData): Promise
	{
		const { chats, roles, messages } = copilotData;
		if (!roles)
		{
			return Promise.resolve();
		}

		return Promise.all([
			this.store.dispatch('copilot/roles/add', roles),
			this.store.dispatch('copilot/chats/set', chats),
			this.store.dispatch('copilot/messages/add', messages),
			this.store.dispatch('copilot/votes/add', this.#extractVotesFromMessages(messages)),
		]);
	}

	#extractVotesFromMessages(messages: ?Array<JsonObject>): Array<{ messageId: number, value: 'like' | 'dislike' }>
	{
		if (!Array.isArray(messages))
		{
			return [];
		}

		const votes = [];
		for (const message of messages)
		{
			const vote = message?.vote;
			let value = null;
			if (vote?.like === true)
			{
				value = 'like';
			}
			else if (vote?.dislike === true)
			{
				value = 'dislike';
			}

			if (value === null)
			{
				continue;
			}

			votes.push({ messageId: message.id, value });
		}

		return votes;
	}

	getRoleAvatarUrl(payload: { avatarDialogId: string, contextDialogId: string }): string
	{
		const { avatarDialogId, contextDialogId } = payload;
		if (!this.isCopilotChatOrBot(avatarDialogId))
		{
			return '';
		}

		return this.store.getters['copilot/chats/getRoleAvatar'](contextDialogId);
	}

	getDefaultAvatarUrl(): string
	{
		return this.store.getters['copilot/roles/getDefaultAvatar']();
	}

	isCopilotBot(userId: string | number): boolean
	{
		return this.store.getters['users/bots/isCopilot'](userId);
	}

	isCopilotChat(dialogId: string): boolean
	{
		return this.store.getters['chats/get'](dialogId)?.type === ChatType.copilot;
	}

	isCopilotChatOrBot(dialogId: string): boolean
	{
		return this.isCopilotChat(dialogId) || this.isCopilotBot(dialogId);
	}

	isGroupCopilotChat(dialogId: string): boolean
	{
		const { userCounter }: ImModelChat = this.store.getters['chats/get'](dialogId);

		return this.isCopilotChat(dialogId) && userCounter > 2;
	}

	isCopilotUniversalRole(dialogId: string): boolean
	{
		const role: ?ImModelCopilotRole = this.store.getters['copilot/chats/getRole'](dialogId);

		return role?.code === CopilotRole.universalCode;
	}

	isMentionByClickAvailable(dialogId: string, authorId: string | number): boolean
	{
		if (!this.isCopilotBot(authorId))
		{
			return false;
		}

		const dialog: ImModelChat = this.store.getters['chats/get'](dialogId, true);

		const allowedChatTypes = [ChatType.chat, ChatType.open, ChatType.collab];
		if (!allowedChatTypes.includes(dialog.type))
		{
			return false;
		}

		if (!FeatureManager.isFeatureAvailable(Feature.isCopilotMentionAvailable))
		{
			return false;
		}

		if (!dialog.isTextareaEnabled)
		{
			return false;
		}

		// in bulk actions mode the panel of the mode replaces the textarea, so the insert event
		// has no consumer: a clickable name would answer the click with nothing
		if (this.store.getters['messages/select/isBulkActionsModeActive'](dialogId))
		{
			return false;
		}

		return PermissionManager.getInstance().canPerformActionByRole(ActionByRole.send, dialogId);
	}

	isStopGenerationAvailable(dialogId: string): boolean
	{
		if (!FeatureManager.isFeatureAvailable(Feature.isBitrixGptStopGenerationAvailable))
		{
			return false;
		}

		if (!this.isCopilotChat(dialogId) || this.isGroupCopilotChat(dialogId))
		{
			return false;
		}

		const generationState = this.store.getters['copilot/chats/getGenerationState'](dialogId);

		return generationState?.status === CopilotGenerationStatus.generating;
	}

	async stopGeneration(dialogId: string): Promise<void>
	{
		const generationState = this.store.getters['copilot/chats/getGenerationState'](dialogId);
		if (generationState?.status !== CopilotGenerationStatus.generating)
		{
			return;
		}

		if (!CopilotManager.#pendingStops.has(this.store))
		{
			CopilotManager.#pendingStops.set(this.store, new Map());
		}
		const pendingStops = CopilotManager.#pendingStops.get(this.store);
		const pendingState = pendingStops.get(dialogId);
		if (pendingState && (pendingState === generationState
			|| (generationState.messageId && pendingState.messageId === generationState.messageId)))
		{
			return;
		}
		pendingStops.set(dialogId, generationState);

		try
		{
			const data = { dialogId };
			if (generationState.messageId)
			{
				data.messageId = generationState.messageId;
			}

			// HTTP acknowledges the request; PULL and chat-load carry the generation state.
			await runAction(RestMethod.imV2CopilotGenerationStop, { data });
		}
		catch (error)
		{
			Logger.error('CopilotManager: stopGeneration failed', error);
		}
		finally
		{
			if (pendingStops.get(dialogId) === generationState)
			{
				pendingStops.delete(dialogId);
			}
		}
	}

	stopCopilotTyping(dialogId: string, expectedInputActions: ?ImModelInputActions = null): void
	{
		const inputActions = this.store.getters['chats/inputActions/getByDialogId'](dialogId);
		if (!inputActions)
		{
			return;
		}

		inputActions.forEach((inputAction) => {
			if (expectedInputActions !== null && !expectedInputActions.includes(inputAction))
			{
				return;
			}

			const { type, userId } = inputAction;
			if (type !== InputAction.writing || !this.isCopilotBot(userId))
			{
				return;
			}

			InputActionListener.getInstance().stopAction({ dialogId, userId });
		});
	}

	isCopilotMessage(messageId: number): boolean
	{
		const message: ImModelMessage = this.store.getters['messages/getById'](messageId);
		if (!message)
		{
			return false;
		}

		if (this.isCopilotBot(message.authorId))
		{
			return true;
		}

		return message.componentId === MessageComponent.copilotCreation;
	}

	isProcessingMessage(messageId: number): boolean
	{
		const message = this.store.getters['messages/getById'](messageId);

		return message?.componentParams?.copilotProcess === true;
	}

	isErrorMessage(messageId: number): boolean
	{
		const message: ?ImModelMessage = this.store.getters['messages/getById'](messageId);

		return message?.componentParams?.copilotError === true;
	}

	isMessageFooterAvailable(messageId: number): boolean
	{
		const message: ?ImModelMessage = this.store.getters['messages/getById'](messageId);

		return message?.componentParams?.copilotStopped !== true
			&& !this.isProcessingMessage(messageId)
			&& !this.isErrorMessage(messageId);
	}

	/**
	 * The button belongs to the answer the server would actually repeat: the newest bot answer
	 * the server marked as eligible, with the conversation boundary at the newest human message.
	 * No domain check happens here - authorship and the server flag are the only inputs.
	 */
	isRegenerateAvailable(message: ImModelMessage, dialogId: string): boolean
	{
		if (!FeatureManager.isFeatureAvailable(Feature.isAiAssistantRegenerateAvailable))
		{
			return false;
		}

		// the server repeats answers only in a one-to-one chat with the assistant
		if (!this.isCopilotChat(dialogId) || this.isGroupCopilotChat(dialogId))
		{
			return false;
		}

		// checked before the transitional branch on purpose: a button offered while the chat is
		// generating promises an action that will not happen, in any state of the contract
		if (this.#isGenerationRunning(dialogId))
		{
			return false;
		}

		// transitional state: aiassistant does not mark its answers yet, so the flag alone decides
		if (!FeatureManager.isFeatureAvailable(Feature.isAiAssistantRegenerateSignalsReady))
		{
			return true;
		}

		const chat: ImModelChat = this.store.getters['chats/get'](dialogId);

		// a window from the middle of the history has no tail to aggregate over
		if (chat.hasNextPage)
		{
			return false;
		}

		// the walk below can only return an answer carrying the flag, so an answer without it is
		// answered without sorting the whole chat once per rendered message
		if (!message.canRegenerate)
		{
			return false;
		}

		return getRegenerateCandidateId(this.store, message.chatId || chat.chatId) === message.id;
	}

	isRegenerateLocked(dialogId: string): boolean
	{
		return this.store.getters['copilot/chats/getRegenerateLock'](dialogId) !== null;
	}

	// The lock is chat-level, but its anchor tells which answer shows the waiting state.
	isRegenerateWaitingFor(message: ImModelMessage, dialogId: string): boolean
	{
		return this.store.getters['copilot/chats/getRegenerateLock'](dialogId)?.messageId === message.id;
	}

	// Returns the attempt id: every release path takes it back and gives up when the chat is
	// already locked by a later attempt.
	lockRegenerate(dialogId: string, messageId: number | string): string
	{
		regenerateAttemptCounter++;
		const attemptId = `${regenerateAttemptCounter}`;

		void this.store.dispatch('copilot/chats/setRegenerateLock', { dialogId, messageId, attemptId });

		this.#disposeRegenerateRelease(dialogId);
		regenerateReleaseRegistry.set(dialogId, {
			// the answer may never arrive and the chat record is never deleted, so the timer is
			// the only guarantee against a lock that stays forever
			timerId: setTimeout(() => this.releaseRegenerateAttempt(dialogId, attemptId), REGENERATE_LOCK_TIMEOUT),
			// there is no "a message arrived in the chat" event in the messenger, so the start of
			// the generation is observed through the store
			unwatch: this.store.watch(
				() => this.#isGenerationRunning(dialogId),
				(started: boolean) => {
					if (started)
					{
						this.releaseRegenerateAttempt(dialogId, attemptId);
					}
				},
				// a generation that starts and ends within one flush would otherwise be missed
				{ flush: 'sync' },
			),
		});

		return attemptId;
	}

	// A late answer must not release a lock taken by a later attempt: the call wrapper retries on
	// its own, and the upper bound may have freed the chat for a second attempt on the same answer
	// while the first response was still on its way.
	releaseRegenerateAttempt(dialogId: string, attemptId: string): void
	{
		const lock: ?{ attemptId: string } = this.store.getters['copilot/chats/getRegenerateLock'](dialogId);
		if (lock?.attemptId !== attemptId)
		{
			return;
		}

		this.unlockRegenerate(dialogId);
	}

	// After an accepted attempt only the start of the generation releases the lock. store.watch
	// reports changes only, so a generation that is already visible would never reach the callback
	// and the wait would run to the upper bound for nothing.
	holdRegenerateUntilGeneration(dialogId: string, attemptId: string): void
	{
		if (this.#isGenerationRunning(dialogId))
		{
			this.releaseRegenerateAttempt(dialogId, attemptId);
		}
	}

	unlockRegenerate(dialogId: string): void
	{
		this.#disposeRegenerateRelease(dialogId);
		void this.store.dispatch('copilot/chats/clearRegenerateLock', dialogId);
	}

	#disposeRegenerateRelease(dialogId: string): void
	{
		const release = regenerateReleaseRegistry.get(dialogId);
		if (!release)
		{
			return;
		}

		clearTimeout(release.timerId);
		release.unwatch();
		regenerateReleaseRegistry.delete(dialogId);
	}

	// Two sources are needed because the chat generation state is published by the server only with
	// the stop-generation flag on and only in a one-to-one chat; with that flag off the placeholder
	// of the live session is the only evidence that a generation is running.
	#isGenerationRunning(dialogId: string): boolean
	{
		const generationState = this.store.getters['copilot/chats/getGenerationState'](dialogId);
		if (generationState?.status === CopilotGenerationStatus.generating)
		{
			return true;
		}

		// the watcher outlives the chat: it may be deleted by pull while the lock is held
		const chat: ?ImModelChat = this.store.getters['chats/get'](dialogId);

		return chat ? this.isProcessingMessage(chat.lastMessageId) : false;
	}

	getMessageRoleAvatar(messageId: number): ?string
	{
		return this.store.getters['copilot/messages/getRole'](messageId)?.avatar?.medium;
	}

	getNameWithRole(messageId: string | number): string
	{
		const copilotName = this.getName();
		const {
			default: isDefaultRole,
			name: roleName,
		}: ImModelCopilotRole = this.store.getters['copilot/messages/getRole'](messageId);

		if (isDefaultRole)
		{
			return copilotName;
		}

		return `${copilotName} (${roleName})`;
	}

	getName(): string
	{
		return this.store.getters['copilot/getName'];
	}

	getAIModelName(dialogId: string): string
	{
		const currentAIModel = Core.getStore().getters['copilot/chats/getAIModel'](dialogId);

		return currentAIModel.name;
	}
}
