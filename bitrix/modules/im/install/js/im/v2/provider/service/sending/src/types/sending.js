import { type JsonObject, type JsonValue } from 'main.core';

export type PanelContext = {
	messageId: number,
	[prop: string]: JsonValue,
}

export type PanelContextWithMultipleIds = PanelContext & {
	messagesIds: number[],
}

export type PlainMessageParams = BaseMessageParams & {
	replyId?: number,
	forwardIds?: number[],
};

export type CopilotModeParams = {
	reasoning?: string,
	research?: string,
	forceSearch?: string,
	agentMode?: string,
	mcpAuthIds?: number[],
	pageContext: { system: JsonObject, custom: JsonObject },
};

export type CopilotPromptParams = {
	promptCode: string,
};

export type CopilotPromptMessageParams = BaseMessageParams & { copilot: CopilotPromptParams };

// Пометка происхождения запроса: какая запись библиотеки сценариев его породила. Вид записи —
// строка стороны AI, ключ тоже строка: схема идентификаторов у каталога своя.
export type AiRequestTemplate = {
	id: string,
	type: string,
	version: number,
	// раздел библиотеки, из которого человек запустил сценарий; умолчания у него нет
	section?: string,
};

export type AiRequestTemplateMessageParams = BaseMessageParams & { template: AiRequestTemplate };

export type FileMessageParams = BaseMessageParams & {
	fileIds: string[],
	replyId?: number,
};

export type ForwardSource = {
	chatType: string,
	chatTitle: string | null,
	parentChatId: number,
	parentMessageId: number,
	parentChatType: string | null,
};

export type ForwardBlock = ForwardSource & {
	id: string,
	userId: number,
};

export type PreparedMessage = {
	temporaryId: string,
	chatId: number,
	dialogId: string,
	authorId: number,
	replyId: number,
	forward: ForwardBlock,
	forwardIds: {[string]: number},
	text: string,
	params: JsonObject,
	copilot?: CopilotModeParams & CopilotPromptParams,
	stickerParams: Sticker,
	aiAssistant?: {
		mcpAuthId: number
	},
	unread: boolean,
	sending: boolean,
	viewedByOthers: boolean,
};

type BaseMessageParams = {
	dialogId: string,
	text: string,
	tempMessageId?: string,
};

type Sticker = {
	id: string,
	packId: string,
	packType: string,
}

export type StickerMessageParams = {
	dialogId: string,
	stickerParams: Sticker,
	replyId?: number,
};
