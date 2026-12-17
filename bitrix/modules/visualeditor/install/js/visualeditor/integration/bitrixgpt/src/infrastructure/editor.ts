import { Type } from 'main.core';

type PreparationResult = {
	ok: boolean,
	cycleId?: string,
	code?: string,
	context?: unknown,
};
type AiEditor = {
	ai?: {
		prepare: () => Promise<PreparationResult>,
		cancel?: (cycleId: string) => Promise<unknown>,
		activeCycleId: string | null,
	},
};

export class EditorAdapter
{
	#editor: AiEditor;

	constructor(editor: unknown)
	{
		if (!Type.isObject(editor))
		{
			throw new TypeError('Editor must be an object');
		}

		this.#editor = editor as AiEditor;
	}

	get activeCycleId(): string | null
	{
		return this.#editor.ai?.activeCycleId ?? null;
	}

	prepare(): Promise<PreparationResult>
	{
		if (!Type.isFunction(this.#editor.ai?.prepare))
		{
			throw new TypeError('Editor does not expose AI preparation');
		}

		return this.#editor.ai.prepare();
	}

	cancel(cycleId: string): Promise<unknown> | undefined
	{
		return this.#editor.ai?.cancel?.(cycleId);
	}

	isActive(cycleId: string): boolean
	{
		return this.activeCycleId === cycleId;
	}
}
