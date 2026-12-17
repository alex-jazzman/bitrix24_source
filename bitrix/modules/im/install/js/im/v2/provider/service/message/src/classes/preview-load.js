import { type Store } from 'ui.vue3.vuex';
import { Core } from 'im.v2.application.core';
import { MessageComponent, RestMethod, UserType } from 'im.v2.const';
import { prepareRecentGenerationState } from 'im.v2.lib.copilot-simple-status';

type PreviewMessage = {
	id: number,
	authorId?: number,
	author_id?: number,
	senderId?: number,
	files?: number[],
	params?: { FILE_ID?: number[] },
	block?: mixed,
	componentId?: string,
	componentParams?: {
		aiAssistantRecentState?: mixed,
		copilotProcess?: boolean,
		copilotStopped?: boolean,
	},
	copilotSimpleReasoningPlan?: mixed,
};
type Entity = { id: number };
type ContextResult = {
	messages: PreviewMessage[],
	users?: Entity[],
	usersShort?: Entity[],
	files?: Entity[],
};
type BatchResult = { error: () => mixed, data: () => ContextResult };
type BatchQuery = { [string]: [string, { id: number, range: number }] };

export class PreviewMessageLoader
{
	#store: Store;
	#references: Map<number, number> = new Map();
	#pending: Set<number> = new Set();
	#processing: Promise<void> | null = null;
	#disposed = false;

	constructor(store: Store)
	{
		this.#store = store;
	}

	retain(id: number): () => void
	{
		if (this.#disposed || !Number.isInteger(id) || id <= 0)
		{
			return () => {};
		}

		this.#references.set(id, (this.#references.get(id) ?? 0) + 1);
		void this.ensure([id]);
		let released = false;

		return () => {
			if (released)
			{
				return;
			}
			released = true;
			const count = this.#references.get(id) ?? 0;
			if (count <= 1)
			{
				this.#references.delete(id);
				this.#pending.delete(id);
			}
			else
			{
				this.#references.set(id, count - 1);
			}
		};
	}

	dispose(): void
	{
		this.#disposed = true;
		this.#references.clear();
		this.#pending.clear();
	}

	ensure(ids: number[]): Promise<void>
	{
		if (this.#disposed)
		{
			return Promise.resolve();
		}
		ids.forEach((id) => {
			if (this.#references.has(id))
			{
				this.#pending.add(id);
			}
		});
		if (!this.#processing)
		{
			this.#processing = Promise.resolve().then(() => this.#drain()).finally(() => {
				this.#processing = null;

				return this.#pending.size > 0 ? this.ensure([...this.#pending]) : undefined;
			});
		}

		return this.#processing;
	}

	async #drain(): Promise<void>
	{
		const sent: Set<number> = new Set();
		const probedAuthors: Set<number> = new Set();
		while (!this.#disposed && this.#pending.size > 0)
		{
			const batch: number[] = [];
			const batchAuthors: Set<number> = new Set();
			for (const id of this.#pending)
			{
				if (sent.has(id) || !this.#isCandidate(id))
				{
					this.#pending.delete(id);
					continue;
				}
				const authorId = this.#store.getters['messages/getById'](id).authorId;
				const classification = this.#classifyAuthor(authorId);
				if (classification === 'unknown' && batchAuthors.has(authorId))
				{
					continue;
				}

				if (classification === 'other' || (classification === 'unknown' && probedAuthors.has(authorId)))
				{
					this.#pending.delete(id);
					continue;
				}

				if (classification === 'unknown')
				{
					probedAuthors.add(authorId);
					batchAuthors.add(authorId);
				}
				batch.push(id);
				this.#pending.delete(id);
				sent.add(id);
				if (batch.length === 50)
				{
					break;
				}
			}

			if (batch.length > 0)
			{
				// Apply each package before rechecking retained demand and author classification.
				// eslint-disable-next-line no-await-in-loop
				await this.#request(batch);
			}
		}
	}

	#isCandidate(id: number): boolean
	{
		if (!Number.isInteger(id) || id <= 0 || !this.#references.has(id)
			|| !this.#store.getters['messages/getById'](id)
			|| this.#store.getters['messages/isRecentGenerationDeleted'](id))
		{
			return false;
		}
		const message = this.#store.getters['messages/getById'](id);
		const supportedComponent = message.componentId === MessageComponent.aiAssistantMessage
			|| message.componentId === MessageComponent.copilotMessage;
		const generationState = prepareRecentGenerationState(
			message.componentParams?.aiAssistantRecentState,
		);
		const phaseNeedsBlocks = generationState
			&& ['active', 'stopping', 'stopped'].includes(generationState.phase);
		const legacyNeedsBlocks = !generationState
			&& (message.componentParams?.copilotProcess === true
				|| message.componentParams?.copilotStopped === true
				|| Boolean(message.copilotSimpleReasoningPlan));
		if (!supportedComponent || (!phaseNeedsBlocks && !legacyNeedsBlocks))
		{
			return false;
		}

		const state = this.#store.getters['messages/getPreviewLoadState'](id);

		return state.blockPresence === 'present' && !state.blocksComplete;
	}

	#classifyAuthor(id: number): 'ai' | 'other' | 'unknown'
	{
		if (!this.#store.getters['users/hasLoadedType'](id))
		{
			return 'unknown';
		}

		if (this.#store.getters['users/get'](id)?.type !== UserType.bot)
		{
			return 'other';
		}

		if (!this.#store.getters['users/bots/hasLoadedCode'](id))
		{
			return 'unknown';
		}

		return this.#store.getters['users/bots/isCopilot'](id)
			|| this.#store.getters['users/bots/isAiAssistant'](id) ? 'ai' : 'other';
	}

	async #request(ids: number[]): Promise<void>
	{
		let token: Object | null = null;
		try
		{
			token = await this.#store.dispatch('messages/beginRecentGenerationLoad');
			const requestedIds = this.#disposed ? [] : ids.filter((id) => this.#isCandidate(id));
			if (requestedIds.length === 0)
			{
				return;
			}
			const query: BatchQuery = {};
			requestedIds.forEach((id) => {
				query[`preview_${id}`] = [RestMethod.imV2ChatMessageGetContext, { id, range: 0 }];
			});
			const results: { [string]: BatchResult } = await new Promise((resolve) => {
				Core.getRestClient().callBatch(query, resolve);
			});
			await Promise.allSettled(requestedIds.map(async (id) => {
				const result = results[`preview_${id}`];
				if (!result || result.error())
				{
					return;
				}
				await this.#apply(id, result.data(), token);
			}));
		}
		catch (error)
		{
			console.error('MessageService: preview request error', error);
		}
		finally
		{
			await this.#store.dispatch('messages/endRecentGenerationLoad', token);
		}
	}

	async #apply(id: number, data: ContextResult, token: Object | null): Promise<void>
	{
		const target = data.messages?.find((message) => message.id === id);
		if (!target)
		{
			return;
		}
		const authorId = target.authorId ?? target.author_id ?? target.senderId;
		const fileIds = target.files ?? target.params?.FILE_ID ?? [];
		await Promise.all([
			this.#store.dispatch('users/set', (data.users ?? []).filter((user) => user.id === authorId)),
			this.#store.dispatch('users/add', (data.usersShort ?? []).filter((user) => user.id === authorId)),
			this.#store.dispatch('files/set', (data.files ?? []).filter((file) => fileIds.includes(file.id))),
		]);
		await this.#store.dispatch('messages/applyRecentGenerationSnapshot', {
			message: target,
			block: target.block,
			source: 'rest',
			loadToken: token,
			addToChatCollection: false,
		});
	}
}
