import { type Store } from 'ui.vue3.vuex';

import { runAction, type RunActionError } from 'im.v2.lib.rest';
import { Core } from 'im.v2.application.core';
import { Logger } from 'im.v2.lib.logger';
import { Utils } from 'im.v2.lib.utils';
import { RestMethod, CopilotMcpSelectionStatus, CopilotMcpSelectionError } from 'im.v2.const';
import { type ImModelCopilotMcpAuth } from 'im.v2.model';

type SavedAuth = {
	id: number,
	name: string,
	icon?: ?string,
	available?: boolean,
};

type SaveResponse = {
	status: string,
	auths: SavedAuth[],
};

type AppliedSelection = {
	dialogId: string,
	mcpAuths: ImModelCopilotMcpAuth[],
	status: string,
	confirmed: boolean,
};

export type McpSelectionResult = {
	status: string,
	errorCode: ?string,
	failedAuthId: ?number,
};

// a save or a clear that started later supersedes the one still in flight; the counter is shared by
// all instances, because every caller works through its own McpSelection
const selectionGenerations: Map<string, number> = new Map();

export class McpSelection
{
	#store: Store;

	constructor()
	{
		this.#store = Core.getStore();
	}

	// saving is all or nothing: the server either confirms the whole set or refuses it, so a refusal
	// always rolls the chat back to the last confirmed set
	async save(
		{ dialogId, mcpAuths }: { dialogId: string, mcpAuths: ImModelCopilotMcpAuth[] },
	): Promise<McpSelectionResult>
	{
		const generation = this.#startGeneration(dialogId);

		if (Utils.dialog.isTempAiAssistantDialogId(dialogId))
		{
			// a draft chat lives on the client only: it is saved once transferred onto the created chat
			this.#applySelection({ dialogId, mcpAuths, status: CopilotMcpSelectionStatus.ready, confirmed: true });

			return this.#buildResult(CopilotMcpSelectionStatus.ready);
		}

		const chatId = this.#getChatId(dialogId);
		if (!chatId)
		{
			this.#applySelection({ dialogId, mcpAuths, status: CopilotMcpSelectionStatus.error, confirmed: false });

			return this.#buildResult(CopilotMcpSelectionStatus.error);
		}

		const previous = this.#getStoredSelection(dialogId);
		this.#applySelection({ dialogId, mcpAuths, status: CopilotMcpSelectionStatus.saving, confirmed: false });

		try
		{
			const response: SaveResponse = await runAction(RestMethod.imV2McpSelectionSave, {
				data: { chatId, authIds: mcpAuths.map((mcpAuth) => mcpAuth.id) },
			});

			if (this.#isSuperseded(dialogId, generation))
			{
				return this.#buildCurrentResult(dialogId);
			}

			const confirmedAuths = this.#extractConfirmedAuths(response);
			const status = this.#describeAvailability(confirmedAuths);
			this.#applySelection({ dialogId, mcpAuths: confirmedAuths, status, confirmed: true });

			return this.#buildResult(status);
		}
		catch (error)
		{
			Logger.warn('McpSelection: save failed', error);
			if (this.#isSuperseded(dialogId, generation))
			{
				return this.#buildCurrentResult(dialogId);
			}

			const result = this.#describeRefusal(error);
			this.#applySelection({
				dialogId,
				mcpAuths: previous.auths,
				status: result.status,
				confirmed: previous.confirmed,
			});

			return result;
		}
	}

	async clear(dialogId: string): Promise<McpSelectionResult>
	{
		const generation = this.#startGeneration(dialogId);

		if (Utils.dialog.isTempAiAssistantDialogId(dialogId))
		{
			this.#applySelection({
				dialogId,
				mcpAuths: [],
				status: CopilotMcpSelectionStatus.ready,
				confirmed: false,
			});

			return this.#buildResult(CopilotMcpSelectionStatus.ready);
		}

		const chatId = this.#getChatId(dialogId);
		if (!chatId)
		{
			this.#applySelection({
				dialogId,
				mcpAuths: [],
				status: CopilotMcpSelectionStatus.error,
				confirmed: false,
			});

			return this.#buildResult(CopilotMcpSelectionStatus.error);
		}

		const previous = this.#getStoredSelection(dialogId);
		this.#applySelection({
			dialogId,
			mcpAuths: [],
			status: CopilotMcpSelectionStatus.saving,
			confirmed: false,
		});

		try
		{
			await runAction(RestMethod.imV2McpSelectionClear, { data: { chatId } });
			if (this.#isSuperseded(dialogId, generation))
			{
				return this.#buildCurrentResult(dialogId);
			}

			this.#applySelection({
				dialogId,
				mcpAuths: [],
				status: CopilotMcpSelectionStatus.ready,
				confirmed: false,
			});

			return this.#buildResult(CopilotMcpSelectionStatus.ready);
		}
		catch (error)
		{
			Logger.warn('McpSelection: clear failed', error);
			if (this.#isSuperseded(dialogId, generation))
			{
				return this.#buildCurrentResult(dialogId);
			}

			this.#applySelection({
				dialogId,
				mcpAuths: previous.auths,
				status: CopilotMcpSelectionStatus.error,
				confirmed: previous.confirmed,
			});

			return this.#buildResult(CopilotMcpSelectionStatus.error, this.#extractErrorCode(error));
		}
	}

	#startGeneration(dialogId: string): number
	{
		const generation = (selectionGenerations.get(dialogId) ?? 0) + 1;
		selectionGenerations.set(dialogId, generation);

		return generation;
	}

	#isSuperseded(dialogId: string, generation: number): boolean
	{
		return selectionGenerations.get(dialogId) !== generation;
	}

	#applySelection({ dialogId, mcpAuths, status, confirmed }: AppliedSelection): void
	{
		if (mcpAuths.length > 0)
		{
			void this.#store.dispatch('copilot/chats/setMcpAuths', { dialogId, mcpAuths, confirmed });
		}
		else
		{
			void this.#store.dispatch('copilot/chats/clearMcpAuths', dialogId);
		}

		void this.#store.dispatch('copilot/chats/setMcpSelectionStatus', { dialogId, status });
	}

	// an empty set carries no confirmation, so the pair stays consistent for a rollback
	#getStoredSelection(dialogId: string): { auths: ImModelCopilotMcpAuth[], confirmed: boolean }
	{
		const auths = this.#store.getters['copilot/chats/getMcpAuths'](dialogId);

		return {
			auths,
			confirmed: auths.length > 0 && this.#store.getters['copilot/chats/areMcpAuthsConfirmed'](dialogId),
		};
	}

	#extractConfirmedAuths(response: ?SaveResponse): ImModelCopilotMcpAuth[]
	{
		const auths = response?.auths ?? [];

		return auths.filter((auth) => Boolean(auth?.id)).map((auth) => {
			return {
				id: auth.id,
				name: auth.name,
				icon: auth.icon ?? null,
				available: auth.available !== false,
			};
		});
	}

	// the same rule the chat payload is read by: the set is ready while every connection in it is
	// available, partial while only some are, and unavailable once none are
	#describeAvailability(mcpAuths: ImModelCopilotMcpAuth[]): string
	{
		const availableCount = mcpAuths.filter((mcpAuth) => mcpAuth.available !== false).length;
		if (availableCount === mcpAuths.length)
		{
			return CopilotMcpSelectionStatus.ready;
		}

		return availableCount > 0
			? CopilotMcpSelectionStatus.partial
			: CopilotMcpSelectionStatus.unavailable;
	}

	// a refusal never gives the partial status: the server either confirms the whole set or takes
	// none of it, so the partial status can only come from the availability of a confirmed set
	#describeRefusal(error: mixed): McpSelectionResult
	{
		const refusal = this.#extractError(error);

		// the only refusal that names a single connection: the server stops on the first unavailable
		// one, and every other code — the limit, a missing feature, an unknown one — is a plain error
		if (refusal?.code !== CopilotMcpSelectionError.authNotAvailable)
		{
			return this.#buildResult(CopilotMcpSelectionStatus.error, refusal?.code ?? null);
		}

		return {
			status: CopilotMcpSelectionStatus.unavailable,
			errorCode: CopilotMcpSelectionError.authNotAvailable,
			failedAuthId: refusal.customData?.mcpAuthId ?? null,
		};
	}

	#extractErrorCode(error: mixed): ?string
	{
		return this.#extractError(error)?.code ?? null;
	}

	#extractError(error: mixed): ?RunActionError
	{
		return Array.isArray(error) ? error[0] : null;
	}

	#buildResult(status: string, errorCode: ?string = null): McpSelectionResult
	{
		return { status, errorCode, failedAuthId: null };
	}

	// a superseded request must not change anything, so it only reports what is shown now
	#buildCurrentResult(dialogId: string): McpSelectionResult
	{
		return this.#buildResult(this.#store.getters['copilot/chats/getMcpSelectionStatus'](dialogId));
	}

	#getChatId(dialogId: string): ?number
	{
		return this.#store.getters['chats/get'](dialogId)?.chatId ?? null;
	}
}
