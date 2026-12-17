import { Type } from 'main.core';

import { EditorAdapter } from '../infrastructure/editor';
import { MessengerAdapter } from '../infrastructure/messenger';
import { SelectionPageContext } from '../infrastructure/page-context';
import { type BitrixGptIntegrationOptions, type ContextKey } from '../types';

export class BitrixGptIntegration
{
	#editor: EditorAdapter | null = null;
	#messenger = new MessengerAdapter();
	#context: SelectionPageContext;
	#contextKey: ContextKey | undefined;
	#getChatIdForOpen: BitrixGptIntegrationOptions['getChatIdForOpen'];
	#unsubscribeBeforeSend: (() => void) | null = null;
	#destroyed = false;

	constructor(options: BitrixGptIntegrationOptions = {})
	{
		this.#getChatIdForOpen = options.getChatIdForOpen;
		this.#contextKey = options.contextKey ? { ...options.contextKey } : undefined;
		this.#context = new SelectionPageContext(options.contextKey);
	}

	setEditor(editor: unknown): void
	{
		if (this.#destroyed || this.#editor !== null)
		{
			throw new Error('Integration cannot attach another editor');
		}

		this.#editor = new EditorAdapter(editor);
		this.#unsubscribeBeforeSend = this.#messenger.subscribeBeforeSend(this.#beforeSend);
	}

	onSelection = (_payload: unknown): void => {};

	onRequest = async (payload: unknown): Promise<void> => {
		if (this.#destroyed)
		{
			return;
		}

		if (!this.#editor)
		{
			throw new Error('Editor is not attached');
		}

		const prompt = Type.isObject(payload) ? (payload as Record<string, unknown>).prompt : null;
		const text = Type.isObject(prompt) ? (prompt as Record<string, unknown>).text : null;
		if (!Type.isString(text))
		{
			throw new TypeError('VisualEditor request text is unavailable');
		}

		const chatId = await this.openChat();
		if (chatId !== null && !this.#destroyed)
		{
			this.#messenger.insertText(chatId, text);
		}
	};

	async openChat(): Promise<number | null>
	{
		if (this.#destroyed)
		{
			return null;
		}

		if (!this.#editor)
		{
			throw new Error('Editor is not attached');
		}

		const getChatIdForOpen = this.#getChatIdForOpen;
		if (!Type.isFunction(getChatIdForOpen))
		{
			throw new TypeError('getChatIdForOpen is required');
		}
		const chatId = await getChatIdForOpen();
		if (this.#destroyed)
		{
			return null;
		}

		await this.#messenger.openCopilot(chatId);

		return chatId;
	}

	destroy = async (): Promise<void> => {
		if (this.#destroyed)
		{
			return;
		}

		this.#destroyed = true;
		this.#unsubscribeBeforeSend?.();
		this.#unsubscribeBeforeSend = null;
		this.#context.delete();
		this.#editor = null;
	};

	#beforeSend = async ({ dialogId }: { dialogId?: string }): Promise<string> => {
		if (!this.#messenger.isCopilotChat(dialogId))
		{
			return this.#messenger.proceed();
		}

		const editor = this.#editor;
		let context = this.#context;
		if (this.#destroyed || !editor)
		{
			context.delete();

			return this.#messenger.cancelKeepText();
		}

		try
		{
			const activeCycleId = editor.activeCycleId;
			const result = await editor.prepare();
			if (!result.ok || !Type.isStringFilled(result.cycleId)
				|| this.#destroyed || this.#editor !== editor || !editor.isActive(result.cycleId))
			{
				context.delete();
				if (!result.ok && activeCycleId === null && result.code !== 'cycle-active'
					&& Type.isStringFilled(result.cycleId) && editor.isActive(result.cycleId!))
				{
					void editor.cancel(result.cycleId!)?.catch(() => {});
				}

				return this.#messenger.cancelKeepText();
			}

			context.delete();
			context = new SelectionPageContext(this.#contextKey);
			context.set(result.context);
			this.#context = context;
			const decision = await this.#messenger.proceed();
			if (this.#destroyed || this.#editor !== editor || !editor.isActive(result.cycleId))
			{
				context.delete();

				return this.#messenger.cancelKeepText();
			}

			return decision;
		}
		catch
		{
			context.delete();

			return this.#messenger.cancelKeepText();
		}
	};
}
