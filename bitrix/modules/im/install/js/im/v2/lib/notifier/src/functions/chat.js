import { Loc, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { LiveAnnouncer } from 'ui.a11y';

import { ChatType, ErrorCode, EventType, type ChatTypeItem } from 'im.v2.const';
import { type RunActionError } from 'im.v2.lib.rest';

import { extractRestErrorCode, type RestError } from '../utils/error';
import { showNotification, type NotificationAction } from '../utils/notification';

const CHAT_ACCESS_ERROR_NOTIFICATION_ID = 'im-chat-access-error';

// Refusals the general chat texts do not cover, told apart by the code the server sends (DTO-05).
// Five of them arrive on opening a thread: `im.v2.Chat.load` resolves the chat by the post and names
// the reason it could neither find one nor open a new one. The sixth, the refusal to write, is sent
// by the message and file methods.
const ThreadErrorPhraseCode = {
	[ErrorCode.message.accessDenied]: 'IM_NOTIFIER_MESSAGE_ACCESS_ERROR',
	[ErrorCode.thread.wrongParentChat]: 'IM_NOTIFIER_THREAD_UNAVAILABLE_ERROR',
	[ErrorCode.thread.notAvailable]: 'IM_NOTIFIER_THREADS_FEATURE_OFF_ERROR',
	[ErrorCode.thread.disabled]: 'IM_NOTIFIER_THREADS_DISABLED_ERROR',
	[ErrorCode.thread.createAccessDenied]: 'IM_NOTIFIER_THREAD_CREATE_ACCESS_ERROR',
	[ErrorCode.thread.postAccessDenied]: 'IM_NOTIFIER_THREAD_POST_ACCESS_ERROR',
};

// The first refusal of a discussion that has a text of its own; a response carries more than one
// error, and only the named reason is worth showing.
const showThreadRefusal = (errors: RunActionError[]): boolean => {
	for (const error of errors)
	{
		const threadPhraseCode = ThreadErrorPhraseCode[error?.code];
		if (threadPhraseCode)
		{
			showNotification(Loc.getMessage(threadPhraseCode));

			return true;
		}
	}

	return false;
};

const PinLimitErrorCode = Object.freeze({
	common: 'PIN_LIMIT_REACHED',
	personal: 'PERSONAL_PIN_LIMIT_REACHED',
});

// A balloon stands outside the tree of whoever asked for it, so a locator of its own is the only
// way a test reaches the notification.
const PinToastTestId = Object.freeze({
	pinned: 'im-notifier-pin-added',
	unpinned: 'im-notifier-pin-removed',
	pinError: 'im-notifier-pin-error',
	unpinError: 'im-notifier-unpin-error',
	limit: 'im-notifier-pin-limit',
});

// The action of a balloon is rendered by `ui.notification` after the call, so its locator is an
// option of the action and not markup of ours. Kept next to the phrase: one action, one name.
const PinAction = Object.freeze({
	openList: { phraseCode: 'IM_NOTIFIER_PINS_LIMIT_OPEN_LIST', testId: 'im-notifier-pin-open-list' },
	restore: { phraseCode: 'IM_NOTIFIER_PIN_RESTORE', testId: 'im-notifier-pin-restore' },
	retry: { phraseCode: 'IM_NOTIFIER_PIN_RETRY', testId: 'im-notifier-pin-retry' },
});

type PinActionItem = { phraseCode: string, testId: string };

// Pin services speak two transports: the shared pin goes through the rest client and gets
// `{ ex: { error } }`, the personal one goes through runAction and gets a list of errors with
// `customData`. Only the second one carries the reached ceiling.
export type PinError = RestError | RunActionError[];

export type PinErrorActions = {
	retry?: () => void,
};

const readPinError = (error: PinError): { code: string, limit: ?number } => {
	if (Type.isArray(error))
	{
		const [firstError] = error;

		return {
			code: firstError?.code ?? '',
			limit: firstError?.customData?.limit ?? null,
		};
	}

	return { code: extractRestErrorCode(error) ?? '', limit: null };
};

const getPinLimitText = (code: string, limit: ?number): string => {
	if (!Type.isNumber(limit))
	{
		return Loc.getMessage('IM_NOTIFIER_PINS_LIMIT_UNKNOWN_ERROR');
	}

	const phraseCode = code === PinLimitErrorCode.personal
		? 'IM_NOTIFIER_PERSONAL_PINS_LIMIT_ERROR'
		: 'IM_NOTIFIER_MESSAGES_PIN_LIMIT_ERROR'
	;

	return Loc.getMessage(phraseCode, { '#MAX_PINS#': limit });
};

const getActionParams = (action: PinActionItem, handler: ?() => void): { actions?: NotificationAction[] } => {
	if (!Type.isFunction(handler))
	{
		return {};
	}

	const title = Loc.getMessage(action.phraseCode);

	return { actions: [{ title, testId: action.testId, events: { click: handler } }] };
};

// The refusal by the ceiling offers the list, where something gets unpinned. The notification knows
// no chat, so it asks over the event bus and the chat the user is looking at answers.
const getOpenPinnedListParams = (): { actions?: NotificationAction[] } => getActionParams(
	PinAction.openList,
	() => EventEmitter.emit(EventType.dialog.openPinnedList),
);

export const ChatNotifier = {
	handleLoadError(error: RunActionError): void
	{
		if (showThreadRefusal([error]))
		{
			return;
		}

		// eslint-disable-next-line unicorn/prefer-switch
		if (error.code === ErrorCode.chat.notFound)
		{
			this.onNotFoundError();
		}
		else if (error.code === ErrorCode.chat.accessDenied)
		{
			this.onAccessDeniedError();
		}
		else if (error.code === ErrorCode.message.notFound)
		{
			this.onContextMessageNotFoundError();
		}
	},

	/**
	 * The same reasons come back from the write path of a discussion, where the message used to get the
	 * error flag for a retry and the reason itself never reached anybody. Only a named refusal of a
	 * discussion is shown: every other failure of a send keeps the silent retry it has always had, and
	 * the flag on the message is set by the caller either way.
	 */
	handleSendError(errors: RunActionError[]): void
	{
		showThreadRefusal(errors);
	},

	handleLeaveError(error: RestError): void
	{
		const errorCode = extractRestErrorCode(error);
		const NotificationTextByErrorCode = {
			[ErrorCode.user.invitedFromStructure]: Loc.getMessage('IM_NOTIFIER_LEAVE_CHAT_STRUCTURE_ERROR'),
			default: Loc.getMessage('IM_NOTIFIER_LEAVE_CHAT_ERROR'),
		};

		const notificationText = NotificationTextByErrorCode[errorCode] ?? NotificationTextByErrorCode.default;
		showNotification(notificationText);
	},

	handleJoinError(isChannel: boolean = false): void
	{
		const notificationText = isChannel
			? Loc.getMessage('IM_NOTIFIER_CHANNEL_SUBSCRIBE_ERROR')
			: Loc.getMessage('IM_NOTIFIER_CHAT_JOIN_ERROR')
		;
		showNotification(notificationText);
	},

	onChannelSubscribeComplete(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_CHANNEL_SUBSCRIBE_COMPLETE'));
	},

	onThreadSubscribeComplete(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_THREAD_SUBSCRIBE_COMPLETE'));
	},

	handleUserKickError(error: RestError): void
	{
		const errorCode = extractRestErrorCode(error);
		const NotificationTextByErrorCode = {
			[ErrorCode.user.invitedFromStructure]: Loc.getMessage('IM_NOTIFIER_KICK_CHAT_STRUCTURE_ERROR'),
			default: Loc.getMessage('IM_NOTIFIER_KICK_CHAT_ERROR'),
		};

		const notificationText = NotificationTextByErrorCode[errorCode] ?? NotificationTextByErrorCode.default;
		showNotification(notificationText);
	},

	onNotFoundError(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_CHAT_ACCESS_ERROR'));
	},

	onAccessDeniedError(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_CHAT_ACCESS_ERROR'), { id: CHAT_ACCESS_ERROR_NOTIFICATION_ID });
	},

	onContextMessageNotFoundError(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_CONTEXT_MESSAGE_NOT_FOUND_ERROR'));
	},

	handleCreateError(error: RestError): void
	{
		const errorCode = extractRestErrorCode(error);
		const NotificationTextByErrorCode = {
			CALL_MODULE_NOT_INSTALLED: Loc.getMessage('IM_NOTIFIER_CONFERENCE_MODULE_NOT_INSTALLED_ERROR'),
			default: Loc.getMessage('IM_NOTIFIER_CHAT_CREATE_ERROR'),
		};

		const notificationText = NotificationTextByErrorCode[errorCode] ?? NotificationTextByErrorCode.default;
		showNotification(notificationText);
	},

	onUpdateError(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_CHAT_UPDATE_ERROR'));
	},

	onDeleteError(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_CHAT_DELETE_ERROR'));
	},

	// The editor is already closed by the time the server answers, so the failure has to reach both
	// channels: the balloon and the screen reader, which the balloon never reaches - it is no live
	// region. Nothing here touches the focus: the user has moved on, and the announcement follows them.
	onRenameError(): void
	{
		const text = Loc.getMessage('IM_NOTIFIER_CHAT_RENAME_ERROR');

		showNotification(text);
		LiveAnnouncer.announce(text, 'assertive');
	},

	// The messenger is often opened as a slider over an unrelated page, so the recovery restores
	// the chat data instead of reloading the whole page under it. The notification hides by itself,
	// so onClose tells the caller that the offer is over and its button can no longer be pressed.
	onClearError(onRestore: () => void, onClose: () => void): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_CHAT_CLEAR_ERROR'), {
			actions: [{
				title: Loc.getMessage('IM_NOTIFIER_CHAT_CLEAR_ERROR_RELOAD'),
				events: {
					click: onRestore,
				},
			}],
			events: {
				onClose,
			},
		});
	},

	onMessagesPinLimitError(pinLimit: number): void
	{
		const text = getPinLimitText(PinLimitErrorCode.common, pinLimit);

		showNotification(text, { testId: PinToastTestId.limit, ...getOpenPinnedListParams() });
		LiveAnnouncer.announce(text, 'assertive');
	},

	onPersonalPinsLimitError(pinLimit: number): void
	{
		const text = getPinLimitText(PinLimitErrorCode.personal, pinLimit);

		showNotification(text, { testId: PinToastTestId.limit, ...getOpenPinnedListParams() });
		LiveAnnouncer.announce(text, 'assertive');
	},

	handleMessagePinError(error: PinError, actions: PinErrorActions = {}): void
	{
		const { code, limit } = readPinError(error);
		const isLimitReached = code === PinLimitErrorCode.common || code === PinLimitErrorCode.personal;
		if (isLimitReached)
		{
			const limitText = getPinLimitText(code, limit);

			showNotification(limitText, { testId: PinToastTestId.limit, ...getOpenPinnedListParams() });
			LiveAnnouncer.announce(limitText, 'assertive');

			return;
		}

		const text = Loc.getMessage('IM_NOTIFIER_MESSAGE_PIN_ERROR');

		showNotification(text, {
			testId: PinToastTestId.pinError,
			...getActionParams(PinAction.retry, actions.retry),
		});
		LiveAnnouncer.announce(text, 'assertive');
	},

	// The bar shows the message right away, so the notification only names which kind of mark it was.
	onMessagePinned(isPersonal: boolean): void
	{
		const phraseCode = isPersonal
			? 'IM_NOTIFIER_PERSONAL_PIN_ADDED'
			: 'IM_NOTIFIER_MESSAGE_PINNED'
		;

		const text = Loc.getMessage(phraseCode);

		showNotification(text, { testId: PinToastTestId.pinned });
		LiveAnnouncer.announce(text, 'polite');
	},

	/**
	 * The record is gone from the list and the bar at once, so the way back is offered here and
	 * nowhere else - for six seconds, as every notification that carries an action.
	 */
	onMessageUnpinned(isPersonal: boolean, onRestore: ?() => void): void
	{
		const phraseCode = isPersonal
			? 'IM_NOTIFIER_PERSONAL_PIN_REMOVED'
			: 'IM_NOTIFIER_MESSAGE_UNPINNED'
		;

		const restore = Type.isFunction(onRestore)
			// The way back is offered once: the notification leaves with the press.
			? (event: Event, balloon: { close: () => void }): void => {
				balloon?.close();
				onRestore();
			}
			: null
		;

		const text = Loc.getMessage(phraseCode);

		showNotification(text, {
			testId: PinToastTestId.unpinned,
			...getActionParams(PinAction.restore, restore),
		});
		LiveAnnouncer.announce(text, 'polite');
	},

	handleMessageUnpinError(actions: PinErrorActions = {}): void
	{
		const text = Loc.getMessage('IM_NOTIFIER_MESSAGE_UNPIN_ERROR');

		showNotification(text, {
			testId: PinToastTestId.unpinError,
			...getActionParams(PinAction.retry, actions.retry),
		});
		LiveAnnouncer.announce(text, 'assertive');
	},

	handleUserAddComplete(chatType: ChatTypeItem)
	{
		const NotificationTextByChatType = {
			[ChatType.taskComments]: Loc.getMessage('IM_NOTIFIER_TASK_COMMENTS_USER_ADD_COMPLETE'),
			default: Loc.getMessage('IM_NOTIFIER_CHAT_USER_ADD_COMPLETE'),
		};

		const notificationText = NotificationTextByChatType[chatType] ?? NotificationTextByChatType.default;
		showNotification(notificationText);
	},

	handleUserAddError(chatType: ChatTypeItem)
	{
		const NotificationTextByChatType = {
			[ChatType.taskComments]: Loc.getMessage('IM_NOTIFIER_TASK_COMMENTS_USER_ADD_ERROR'),
			default: Loc.getMessage('IM_NOTIFIER_CHAT_USER_ADD_ERROR'),
		};

		const notificationText = NotificationTextByChatType[chatType] ?? NotificationTextByChatType.default;
		showNotification(notificationText);
	},

	handleSelectionAddError(usersError: RunActionError | null, nodesError: RunActionError | null): void
	{
		if (usersError && nodesError)
		{
			showNotification(Loc.getMessage('IM_NOTIFIER_ADD_TO_CHAT_USERS_AND_NODES_ERROR'));

			return;
		}

		if (usersError)
		{
			showNotification(Loc.getMessage('IM_NOTIFIER_ADD_TO_CHAT_USERS_ERROR'));

			return;
		}

		const NotificationTextByErrorCode = {
			[ErrorCode.chat.accessDenied]: Loc.getMessage('IM_NOTIFIER_ADD_TO_CHAT_NODES_ACCESS_ERROR'),
			[ErrorCode.structureLink.chatTypeNotSupported]: Loc.getMessage('IM_NOTIFIER_ADD_TO_CHAT_NODES_CHAT_TYPE_ERROR'),
			[ErrorCode.structureLink.tooManyNodes]: Loc.getMessage('IM_NOTIFIER_ADD_TO_CHAT_NODES_LIMIT_ERROR'),
			[ErrorCode.structureLink.nodeNotAvailable]: Loc.getMessage('IM_NOTIFIER_ADD_TO_CHAT_NODES_UNAVAILABLE_ERROR'),
			[ErrorCode.structureLink.structureNotAvailable]: Loc.getMessage('IM_NOTIFIER_ADD_TO_CHAT_STRUCTURE_UNAVAILABLE_ERROR'),
			default: Loc.getMessage('IM_NOTIFIER_ADD_TO_CHAT_NODES_ERROR'),
		};

		const notificationText = NotificationTextByErrorCode[nodesError.code] ?? NotificationTextByErrorCode.default;
		showNotification(notificationText);
	},

	onCopyIdComplete()
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_CHAT_COPY_ID_COMPLETE'));
	},
};
