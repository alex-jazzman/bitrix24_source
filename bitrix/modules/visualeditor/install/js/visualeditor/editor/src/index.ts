import { Dom, Type } from 'main.core';

import { EditorAdapter, type SdkFailure } from './editor-adapter';
import { sdkMount } from './sdk';
import { AiCycle, validateAiOptions } from './feature/ai-cycle';
import { type AiOptions, type MountedEditor, type SdkEditor } from './ai-types';

export type {
	AiCompleted, AiDocument, AiFailure, AiHistoryStep, AiOptions, AiPrepared, AiResumed, EditorAi,
} from './ai-types';
export type { MountedEditor } from './ai-types';

export type MountFeatures = {
	uploadMode?: 'inline' | 'file',
};

export type MountOptions = {
	adapterId: string,
	context: Record<string, unknown>,
	editorOptions?: Record<string, unknown>,
	features?: MountFeatures,
	ai?: AiOptions,
};

async function reopenInitialPage(editor: SdkEditor, entry: unknown, shouldReopen: () => boolean): Promise<void>
{
	await editor.ready;
	if (shouldReopen())
	{
		await editor.open?.(Type.isString(entry) && entry !== '' ? entry : 'index.html');
	}
}

export function mount(container: HTMLElement, options: MountOptions): unknown
{
	validateAiOptions(options.ai);
	Dom.remove(container.querySelector<HTMLElement>('[data-visualeditor-error]'));
	let errorMessage: HTMLElement | null = null;
	let observer: MutationObserver | null = null;
	let failedAction: string | null = null;
	let initialReadBlocked = false;
	let frame: HTMLIFrameElement | null = null;
	const onLoadResult = (error: SdkFailure | null, action: string): void => {
		if (action === 'read')
		{
			initialReadBlocked = error?.code === 'initial-admission-failed';
		}

		if (Type.isNull(frame) || !container.contains(frame))
		{
			return;
		}

		if (Type.isNull(error))
		{
			if (action !== failedAction)
			{
				return;
			}

			Dom.remove(errorMessage);
			errorMessage = null;
			observer?.disconnect();
			failedAction = null;

			return;
		}

		if (Type.isNull(errorMessage))
		{
			errorMessage = container.ownerDocument.createElement('div');
			Dom.attr(errorMessage, { role: 'alert', 'data-visualeditor-error': '' });
			Dom.prepend(errorMessage, container);
			if (frame)
			{
				observer = new MutationObserver(() => {
					if (!container.contains(frame) || !container.contains(errorMessage))
					{
						Dom.remove(errorMessage);
						observer?.disconnect();
						errorMessage = null;
						observer = null;
						failedAction = null;
					}
				});
				observer.observe(container, { childList: true });
			}
		}
		failedAction = action;
		errorMessage.textContent = error.message;
	};

	const adapter = new EditorAdapter(
		options.adapterId,
		options.context,
		undefined,
		onLoadResult,
		options.features?.uploadMode,
		options.ai?.initialAdmission,
	);
	const entry = options.editorOptions?.entry;
	const editor = sdkMount(container, {
		...options.editorOptions,
		adapter,
	});
	frame = container.querySelector<HTMLIFrameElement>('iframe.ve-shell');
	if (Type.isObjectLike(editor) && Object.isExtensible(editor))
	{
		const instance = editor as MountedEditor;
		const openAdmission = (): void => {
			const wasPending = adapter.admissionPending;
			adapter.releaseAdmission();
			if (wasPending)
			{
				void reopenInitialPage(instance, entry, () => initialReadBlocked && frame !== null
					&& container.contains(frame)).catch(() => {});
			}
		};
		const ai = new AiCycle(
			instance,
			options.ai,
			() => adapter.admissionPending,
			openAdmission,
			adapter,
		);
		instance.ai = ai;
		const destroy = (editor as SdkEditor).destroy;
		instance.destroy = (...args: unknown[]): unknown => {
			ai.destroy();
			adapter.destroy();
			observer?.disconnect();
			Dom.remove(errorMessage);
			errorMessage = null;

			return destroy?.apply(editor, args);
		};
	}

	return editor;
}
