import { Type } from 'main.core';

type PreparationResult = {
	ok: boolean,
	cycleId?: string,
	context?: unknown,
};
type AiEditor = {
	ai?: {
		prepare: () => Promise<PreparationResult>,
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

	prepare(): Promise<PreparationResult>
	{
		if (!Type.isFunction(this.#editor.ai?.prepare))
		{
			throw new TypeError('Editor does not expose AI preparation');
		}

		return this.#editor.ai.prepare();
	}

	isActive(cycleId: string): boolean
	{
		return this.#editor.ai?.activeCycleId === cycleId;
	}
}
