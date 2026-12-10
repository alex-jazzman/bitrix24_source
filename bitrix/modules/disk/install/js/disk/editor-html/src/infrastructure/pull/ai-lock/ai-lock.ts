import { Reflection, Type } from 'main.core';
import 'pull.client';

export type AiLockHint = {
	command: 'htmlAiLockSet' | 'htmlAiLockRemoved',
	operationId: string,
} | {
	command: 'copilotGenerationState',
	chatId: number,
	messageId: number | null,
} | {
	command: 'contentUpdated',
};

type PullClient = {
	extendWatch(tag: string, force: boolean): void,
	clearWatch(tag: string): void,
	subscribe(options: {
		type: string,
		moduleId: string,
		command: string,
		callback: (params: unknown) => void,
	}): () => void,
};

export class AiLockPull
{
	#fileId: number;
	#onHint: (hint: AiLockHint) => void;
	#pull: PullClient | null;
	#unsubscribers: Array<() => void> = [];
	#started = false;

	constructor(
		fileId: number,
		onHint: (hint: AiLockHint) => void,
		pull: PullClient | null = Reflection.getClass('BX.PULL') as PullClient | null,
	)
	{
		this.#fileId = fileId;
		this.#onHint = onHint;
		this.#pull = pull;
	}

	start(): void
	{
		if (this.#started || this.#pull === null)
		{
			return;
		}
		this.#started = true;
		this.#pull.extendWatch(this.#tag(), true);
		for (const command of ['htmlAiLockSet', 'htmlAiLockRemoved'] as const)
		{
			this.#unsubscribers.push(this.#pull.subscribe({
				type: 'server',
				moduleId: 'disk',
				command,
				callback: (params): void => {
					if (
						this.#started
						&& Type.isPlainObject(params)
						&& params.fileId === this.#fileId
						&& Type.isStringFilled(params.operationId)
					)
					{
						this.#onHint({ command, operationId: params.operationId });
					}
				},
			}));
		}

		this.#unsubscribers.push(this.#pull.subscribe({
			type: 'server',
			moduleId: 'disk',
			command: 'contentUpdated',
			callback: (params): void => {
				if (this.#started && Type.isPlainObject(params) && Type.isPlainObject(params.object)
					&& params.object.id === this.#fileId)
				{
					this.#onHint({ command: 'contentUpdated' });
				}
			},
		}), this.#pull.subscribe({
			type: 'server',
			moduleId: 'im',
			command: 'copilotGenerationState',
			callback: (params): void => {
				if (this.#started && Type.isPlainObject(params) && Type.isInteger(params.chatId) && params.chatId > 0
					&& ['completed', 'stopped', 'error'].includes(String(params.status)))
				{
					this.#onHint({
						command: 'copilotGenerationState',
						chatId: params.chatId,
						messageId: Type.isInteger(params.messageId) && params.messageId > 0 ? params.messageId : null,
					});
				}
			},
		}));
	}

	dispose(): void
	{
		if (!this.#started)
		{
			return;
		}
		this.#started = false;
		this.#unsubscribers.forEach((unsubscribe) => unsubscribe());
		this.#unsubscribers = [];
		this.#pull?.clearWatch(this.#tag());
	}

	#tag(): string
	{
		return `object_${this.#fileId}`;
	}
}
