import { Type } from 'main.core';
import { type AiOptions, type EditorAi } from 'visualeditor.editor';

export type EditorPort = {
	ai: EditorAi,
	reload(): Promise<unknown>,
	reloadHistory(): Promise<void>,
	restart?(): void,
};

// The part of TurnController of landing.markup-editor.ai-turn the preview frame uses (contract C5).
// The controller lives in the root window, so the frame reaches it through the core of that window
// and does not load the extension of the turn itself.
export type TurnControllerLike = {
	getMountAiOptions(): AiOptions,
	attachEditor(port: EditorPort): () => void,
	markEditorAbandoned(): void,
	isTurnActive(): boolean,
	onPackageApplied(): Promise<void>,
	onGenerationError(): Promise<void>,
};

const CONTROLLER_METHODS = [
	'getMountAiOptions',
	'attachEditor',
	'markEditorAbandoned',
	'isTurnActive',
	'onPackageApplied',
	'onGenerationError',
];

const isControllerLike = (value: unknown): value is TurnControllerLike => {
	return Type.isObject(value) && CONTROLLER_METHODS.every((method) => {
		return Type.isFunction((value as Record<string, unknown>)[method]);
	});
};

export function findTurnController(landingId: number, rootWindow: Window | null): TurnControllerLike | null
{
	try
	{
		const turnClass: unknown = (rootWindow as { BX?: any } | null)?.BX?.Landing?.MarkupEditorAiTurn?.TurnController;
		const find: unknown = (turnClass as { find?: unknown } | undefined)?.find;
		if (!Type.isFunction(find))
		{
			return null;
		}

		// the registry of the turn belongs to the bundle of the root window
		const controller: unknown = Reflect.apply(find, turnClass, [landingId]);

		return isControllerLike(controller) ? controller : null;
	}
	catch
	{
		return null;
	}
}

export const hasEditorAi = (editor: unknown): editor is { ai: EditorAi } => {
	return Type.isObject(editor) && Type.isFunction((editor as { ai?: { prepare?: unknown } }).ai?.prepare);
};
