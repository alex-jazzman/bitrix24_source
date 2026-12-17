/* eslint-disable */
declare global {
	namespace BX.Disk.CompactChatCreation {
		/**
		 * The callbacks of one opening of the compact dialog; exactly one of them is called, once.
		 */
		type CompactChatCreationOptions = {
			/** The chat was created; the dialog is already closed and the chat is not opened. */
			onCreate: (chat: CreatedChat) => void;
			/** The dialog was closed without a chat: by the person or by `close()`. */
			onCancel: () => void;
			/**
			 * Creates the chat instead of im.v2.Chat.add: gets the trimmed title and the unique positive user ids once
			 * per «Создать». A rejection or a result other than `{ chatId, dialogId: 'chat<chatId>' }` of a positive
			 * integer is a failure shown in the dialog, without onCreate and without a retry.
			 */
			createChat?: CreateChatProvider;
		};

		/**
		 * Wire shapes of the messenger's public REST (`im.v2.Chat.add`, `im.v2.Application.config`) as far as
		 * the compact chat creation reads them.
		 */
		/**
		 * The group chat that was created: its messenger dialog id (`chat<chatId>`) and its chat id.
		 */
		type CreatedChat = {
			dialogId: string;
			chatId: number;
		};

		/**
		 * Creates the chat of the draft instead of im.v2.Chat.add. Resolves with the created chat only when it is created;
		 * rejects otherwise, whatever is known about the chat.
		 */
		type CreateChatProvider = (draft: ChatDraft) => Promise<CreatedChat>;

		type ChatDraft = {
			title: string;
			userIds: number[];
		};

		/**
		 * The open compact dialog.
		 */
		type CompactChatCreationDescriptor = {
			/**
			 * Closes the dialog. While a chat is being created, waits for the answer of the server and closes with
			 * `onCreate` on success, with `onCancel` otherwise. Resolves after the callback; once the dialog is closed,
			 * resolves without one. Every call returns the same Promise.
			 */
			close(): Promise<void>;
		};

		/**
		 * Opens the compact dialog of a new group chat: a title and members. Resolves once the dialog is shown.
		 *
		 * @throws CompactChatCreationError with `CompactChatCreationErrorCode.unavailable` when the public API or the form
		 *         elements of the messenger are not available, `CompactChatCreationErrorCode.busy` when another compact
		 *         dialog is open or being opened; then no dialog is shown and no callback is called
		 */
		function openCompactChatCreation(options: CompactChatCreationOptions): Promise<CompactChatCreationDescriptor>;

		/**
		 * Whether the current user may create a group chat, asked anew on every call: nothing is remembered
		 * between calls. A hint for the interface only - `im.v2.Chat.add` checks the right itself.
		 * Never rejects: whatever could not be confirmed is `unknown`.
		 */
		function checkCompactChatCreationAvailability(): Promise<CompactChatCreationAvailabilityValue>;

		/**
		 * What `checkCompactChatCreationAvailability` found out: `available` - the right to create a group chat is
		 * confirmed, `unavailable` - its absence is confirmed, `unknown` - it could not be checked.
		 */
		const CompactChatCreationAvailability: {
			readonly available: 'available';
			readonly unavailable: 'unavailable';
			readonly unknown: 'unknown';
		};

		/**
		 * The rejection of `openCompactChatCreation`; `code` is one of `CompactChatCreationErrorCode`.
		 */
		class CompactChatCreationError extends Error {
			readonly code: CompactChatCreationErrorCodeValue;
			constructor(code: CompactChatCreationErrorCodeValue);
		}

		/**
		 * Why the compact dialog was not opened: `unavailable` - the public API of the messenger is not available,
		 * `busy` - another compact dialog is open or being opened.
		 */
		const CompactChatCreationErrorCode: {
			readonly unavailable: 'unavailable';
			readonly busy: 'busy';
		};
	}
}

type CompactChatCreationAvailabilityValue = typeof BX.Disk.CompactChatCreation.CompactChatCreationAvailability[keyof typeof BX.Disk.CompactChatCreation.CompactChatCreationAvailability];

type CompactChatCreationErrorCodeValue = typeof BX.Disk.CompactChatCreation.CompactChatCreationErrorCode[keyof typeof BX.Disk.CompactChatCreation.CompactChatCreationErrorCode];

export {};
