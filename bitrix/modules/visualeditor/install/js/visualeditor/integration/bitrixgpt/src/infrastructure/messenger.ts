import { Reflection, Runtime, Type } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';

import { Core } from 'im.v2.application.core';
import { ChatType, EventType } from 'im.v2.const';
import { Messenger } from 'im.public';

type SendPayload = { dialogId?: string, text?: string };
type SendHandler = (payload: SendPayload) => Promise<string> | string;
type AiChatApplication = {
	bitrixVue?: unknown,
	changeDialog: (params: { chatId: number }) => Promise<boolean>,
};
type RightPanelAiChat = {
	preload: () => Promise<AiChatApplication>,
	expand: (params: { chatId: number }) => void,
};
type SiteTemplate = { getRightPanelAiChat: () => RightPanelAiChat };

export class MessengerAdapter
{
	async openCopilot(chatId: unknown): Promise<void>
	{
		if (!Type.isNumber(chatId) || !Number.isSafeInteger(chatId) || chatId <= 0)
		{
			throw new TypeError('Invalid BitrixGPT chat ID');
		}

		const dialogId = `chat${chatId}`;
		const { ChatService } = await Runtime.loadExtension('im.v2.provider.service.chat') as unknown as {
			ChatService: typeof import('im.v2.provider.service.chat').ChatService,
		};
		const loadedChat = await new ChatService().loadChat(dialogId);
		if (loadedChat?.chatId !== chatId || loadedChat?.dialogId !== dialogId)
		{
			throw new Error('BitrixGPT chat was not loaded');
		}

		const template = Reflection.getClass('BX.Intranet.Bitrix24.Template') as SiteTemplate | null;
		const panel = template?.getRightPanelAiChat?.();
		if (!panel)
		{
			throw new Error('BitrixGPT right panel is unavailable');
		}

		const application = await panel.preload();
		panel.expand({ chatId });
		await this.#waitFor(() => application.bitrixVue
			&& document.querySelector('#app__right-panel .right-panel-ai-chat__content'));
		if (!await application.changeDialog({ chatId }))
		{
			throw new Error('BitrixGPT chat did not open in the right panel');
		}

		await this.#waitFor(() => document.querySelector('#app__right-panel [data-testid="im-textarea-input"]'));
		await new Promise((resolve) => {
			requestAnimationFrame(resolve);
		});
	}

	#waitFor(condition: () => unknown): Promise<void>
	{
		return new Promise((resolve, reject) => {
			const deadline = Date.now() + 15000;
			const check = () => {
				if (condition())
				{
					resolve();
				}
				else if (Date.now() >= deadline)
				{
					reject(new Error('BitrixGPT right panel did not load'));
				}
				else
				{
					requestAnimationFrame(check);
				}
			};

			check();
		});
	}

	insertText(chatId: number, text: string): void
	{
		Messenger.textarea.insertText(chatId, text, { replace: false });
	}

	isCopilotChat(dialogId: unknown): boolean
	{
		if (!Type.isString(dialogId))
		{
			return false;
		}

		return Core.getStore().getters['chats/get'](dialogId)?.type === ChatType.copilot;
	}

	subscribeBeforeSend(handler: SendHandler): () => void
	{
		const listener = (event: BaseEvent): Promise<string> | string => handler(event.getData());
		EventEmitter.subscribe(EventType.textarea.onBeforeSendMessage, listener);

		return () => EventEmitter.unsubscribe(EventType.textarea.onBeforeSendMessage, listener);
	}

	async cancelKeepText(): Promise<string>
	{
		const { BeforeSendMessageAction } = await Runtime.loadExtension('im.v2.component.textarea') as unknown as {
			BeforeSendMessageAction: typeof import('im.v2.component.textarea').BeforeSendMessageAction,
		};

		return BeforeSendMessageAction.cancelKeepText;
	}

	async proceed(): Promise<string>
	{
		const { BeforeSendMessageAction } = await Runtime.loadExtension('im.v2.component.textarea') as unknown as {
			BeforeSendMessageAction: typeof import('im.v2.component.textarea').BeforeSendMessageAction,
		};

		return BeforeSendMessageAction.proceed;
	}

	subscribeChatActions(listener: (action: unknown) => void): () => void
	{
		return Core.getStore().subscribeAction(listener);
	}
}
