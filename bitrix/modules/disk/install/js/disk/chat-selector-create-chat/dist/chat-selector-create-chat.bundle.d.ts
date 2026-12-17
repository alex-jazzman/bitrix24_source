/* eslint-disable */
declare global {
	namespace BX.Disk.ChatSelectorCreateChat {
		/**
		 * Options of {@link attachChatCreation}. `allowCreateChat` is the opt-in of the consumer: only `true` attaches.
		 * `createChat` is given to the compact dialog to create the chat instead of im.v2.Chat.add. `onCreatedChat` gets
		 * the created chat before it is selected, so that the handler of Item:onSelect knows it is already taken care of.
		 */
		type ChatSelectorCreateChatOptions = {
			allowCreateChat?: boolean;
			createChat?: BX.Disk.CompactChatCreation.CreateChatProvider;
			onCreatedChat?: (chat: BX.Disk.CompactChatCreation.CreatedChat) => void;
		};

		/**
		 * The attachment of the action to one Dialog. `dispose()` is idempotent: it closes an open compact dialog,
		 * removes the action and every subscription; the attachment is inert afterwards.
		 */
		type ChatSelectorCreateChatAttachment = {
			dispose(): void;
		};

		/**
		 * Adds the action "Create a new chat" to a ready ui.entity-selector Dialog with the entity im-recent-v2:
		 * `attachChatCreation(dialog, { allowCreateChat: true })`. On every showing it asks the compact chat creation of
		 * disk whether the person may create a group chat and puts the action into a free footer only when it is available.
		 * A created chat is selected as an ordinary Item: entityId `im-recent-v2`, entityType `im-chat`, id = dialogId,
		 * customData.id = chatId; its title and avatar are not loaded. `onCreatedChat` of the consumer is called with the
		 * chat right before that selection.
		 *
		 * Without the strict opt-in or for anything but a Dialog it returns null and changes nothing.
		 */
		function attachChatCreation(dialog: BX.UI.EntitySelector.Dialog, options?: ChatSelectorCreateChatOptions): ChatSelectorCreateChatAttachment | null;
	}
}

export {};
