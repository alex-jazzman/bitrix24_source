import { type Store } from 'ui.vue3.vuex';

import { OpenLinesManager } from 'imopenlines.v2.lib.openlines';

import { Core } from 'im.v2.application.core';
import { MessageComponent } from 'im.v2.const';
import { SmileManager } from 'im.v2.lib.smile-manager';
import { Utils } from 'im.v2.lib.utils';
import { type ImModelMessage } from 'im.v2.model';

import { serverComponentList, demoComponentList, localComponentList } from './const/message-components-lists';

export class MessageComponentManager
{
	#message: ImModelMessage;
	#store: Store;

	constructor(message: ImModelMessage)
	{
		this.#message = message;
		this.#store = Core.getStore();
	}

	getName(): $Values<typeof MessageComponent>
	{
		if (this.#isOpenLinesComponent())
		{
			return this.#getOpenLinesComponent();
		}

		if (this.#isDeletedMessage())
		{
			return MessageComponent.deleted;
		}

		if (this.#isServerComponent() || this.#isDemoComponent() || this.#isLocalComponent())
		{
			return this.#message.componentId;
		}

		if (this.#hasFiles())
		{
			return MessageComponent.file;
		}

		if (this.#isEmojiOnly() || this.#hasSmilesOnly())
		{
			return MessageComponent.smile;
		}

		if (this.#hasSticker())
		{
			return MessageComponent.sticker;
		}

		return MessageComponent.default;
	}

	#isOpenLinesComponent(): boolean
	{
		return Boolean(OpenLinesManager?.getMessageName(this.#message));
	}

	#getOpenLinesComponent(): string
	{
		return OpenLinesManager.getMessageName(this.#message);
	}

	#isServerComponent(): boolean
	{
		return serverComponentList.has(this.#message.componentId);
	}

	#isDemoComponent(): boolean
	{
		return demoComponentList.has(this.#message.componentId);
	}

	#isLocalComponent(): boolean
	{
		return localComponentList.has(this.#message.componentId);
	}

	#hasFiles(): boolean
	{
		return this.#message.files.length > 0;
	}

	#hasText(): boolean
	{
		return this.#message.text.length > 0;
	}

	#hasAttach(): boolean
	{
		return this.#message.attach.length > 0;
	}

	#hasBuilderBlocks(): boolean
	{
		return this.#store.getters['messages/builder/hasBlocks'](this.#message.id);
	}

	#hasSticker(): boolean
	{
		return this.#store.getters['stickers/messages/isSticker'](this.#message.id);
	}

	#isEmptyMessage(): boolean
	{
		return !this.#hasText()
			&& !this.#hasFiles()
			&& !this.#hasAttach()
			&& !this.#hasSticker()
			&& !this.#hasBuilderBlocks();
	}

	#isDeletedMessage(): boolean
	{
		return this.#message.isDeleted || this.#isEmptyMessage();
	}

	#isEmojiOnly(): boolean
	{
		if (this.#isForward())
		{
			return false;
		}

		if (!this.#hasOnlyText())
		{
			return false;
		}

		return Utils.text.isEmojiOnly(this.#message.text);
	}

	#hasSmilesOnly(): boolean
	{
		if (this.#isForward())
		{
			return false;
		}

		if (!this.#hasOnlyText())
		{
			return false;
		}

		// todo: need to sync with getSmileRatio in lib/parser/src/functions/smile.js
		const smileManager = SmileManager.getInstance();
		const smiles = smileManager.smileList?.smiles ?? [];
		const sortedSmiles = [...smiles].sort((a, b) => {
			return b.typing.localeCompare(a.typing);
		});
		const pattern = sortedSmiles.map((smile) => {
			return Utils.text.escapeRegex(smile.typing);
		}).join('|');

		const replacedText = this.#message.text.replaceAll(new RegExp(pattern, 'g'), '');
		const hasOnlySmiles = replacedText.trim().length === 0;

		const matchOnlySmiles = new RegExp(`(?:(?:${pattern})\\s*){4,}`);

		return hasOnlySmiles && !matchOnlySmiles.test(this.#message.text);
	}

	#hasOnlyText(): boolean
	{
		if (!this.#hasText())
		{
			return false;
		}

		return !this.#hasFiles() && !this.#hasAttach();
	}

	#isForward(): boolean
	{
		return this.#store.getters['messages/isForward'](this.#message.id);
	}
}

// AC-001, the core of the entry into a thread: the message itself must be able to hold a discussion.
// Every surface asks this - the menu that offers the thread, the plate under the message, the silent
// entry in the time row and the compact plate of a video note - and every fact below is read where
// the model keeps it, not guessed from the component the feed draws:
//   - a system message has no author (`prepareAuthorId()` zeroes it for `system: 'Y'`), and the
//     component cannot tell it apart: `DefaultMessage` draws it like any other text;
//   - a deleted message carries `isDeleted`;
//   - a message on its way to the server carries `sending` or `error` (the sending and the uploading
//     services set both), and until the server answers its id is a temporary one;
//   - an unsupported message is a component and nothing else: `prepareComponentId()` writes the
//     value for a component name the client does not know;
//   - a message of a bot reporting an error is a component as well, and a fact of its own - neither
//     the one above nor a message on its way to the server. The server names it
//     (`COMPONENT_ID => 'ErrorMessage'`), and it has reached the chat like any other message.
// The list of components that carry the entry is NOT here: it belongs to the menu alone - see
// `isThreadEntryComponent()`.
const NO_THREAD_ENTRY_COMPONENTS = new Set([MessageComponent.unsupported, MessageComponent.error]);

export const canHaveThreadEntry = (message: ImModelMessage): boolean => {
	const isSystemMessage = message.authorId === 0;
	if (isSystemMessage || message.isDeleted)
	{
		return false;
	}

	const isRealMessage = Core.getStore().getters['messages/isRealMessage'](message.id);
	if (message.sending || message.error || !isRealMessage)
	{
		return false;
	}

	return !NO_THREAD_ENTRY_COMPONENTS.has(message.componentId);
};

// The addition of the menu to the core, and of the menu alone: the item is offered only where a
// thread, once created, can be reopened - and that is the plate under the message, which lives in
// `DefaultMessage` and in the family of `FileMessage`. The question goes to the component the feed
// actually draws the message with (the same resolver of `message-list.js`) and not to `componentId`
// of the model: the server writes that field for special types alone, so an emoji-only message, a
// message of smiles and a sticker keep the default value and pass a check made on the raw field.
// The silent entry deliberately asks no such thing: a check-in, a poll and a document to sign get it
// in the time row (the decision of 2026-09-15), and the way back into their thread is the list of
// threads of the sidebar. A bubbleless type - an emoji, a sticker, a video note - carries the
// compact pill beside its content instead, and that pill counts the replies and stays.
const THREAD_ENTRY_COMPONENTS = new Set([
	MessageComponent.default,
	MessageComponent.file,
	MessageComponent.smile,
	MessageComponent.sticker,
]);

export const isThreadEntryComponent = (message: ImModelMessage): boolean => {
	return THREAD_ENTRY_COMPONENTS.has(new MessageComponentManager(message).getName());
};
