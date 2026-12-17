import { Loc, Text, Type } from 'main.core';
import { LiveAnnouncer, type AriaLivePoliteness } from 'ui.a11y';

import { ErrorCode } from 'im.v2.const';
import { type CallBatchError, type RunActionError } from 'im.v2.lib.rest';

import { showNotification, type NotificationAction } from '../utils/notification';

const EDIT_ERROR_NOTIFICATION_ID = 'im-message-edit-error';
const AI_TASK_REFUSAL_NOTIFICATION_ID = 'im-message-ai-task-refusal';
const DATE_NAVIGATION_ERROR_NOTIFICATION_ID = 'im-date-navigation-error';
// Stable id: every row clicked past the limit updates the balloon on screen instead of adding one more.
const FORWARD_RECIPIENTS_LIMIT_NOTIFICATION_ID = 'im-forward-recipients-limit';

// a balloon stands outside the tree of whoever asked for it, so a test reaches it by this locator
const DATE_NAVIGATION_ERROR_TEST_ID = 'im-notifier-date-navigation-error';

type AiTaskRefusal = {
	code?: string | number,
	messageCount?: number,
};

type AiTaskRefusalPresentation = {
	single: string,
	multiple: string,
	politeness: AriaLivePoliteness,
};

/**
 * Refusals of the creation request that name a cause the user can do something about, and therefore
 * get a phrase of their own instead of the general failure. A busy slot is a state of the chat and
 * not a fault of the request, so it is announced politely; an unusable source is the answer to what
 * was asked for and keeps the assertive tone of a failure.
 */
const AI_TASK_REFUSALS: Map<string, AiTaskRefusalPresentation> = new Map([
	[ErrorCode.aiTask.creationInProgress, {
		single: 'IM_NOTIFIER_MESSAGE_AI_TASK_ALREADY_CREATING',
		multiple: 'IM_NOTIFIER_MESSAGE_AI_TASK_ALREADY_CREATING_MULTIPLE',
		politeness: 'polite',
	}],
	[ErrorCode.aiTask.sourceNotSupported, {
		single: 'IM_NOTIFIER_MESSAGE_AI_TASK_SOURCE_NOT_SUPPORTED',
		multiple: 'IM_NOTIFIER_MESSAGE_AI_TASK_SOURCE_NOT_SUPPORTED_MULTIPLE',
		politeness: 'assertive',
	}],
]);

// every failure of the jump takes the same place on screen, a later one replacing the previous
const showDateNavigationError = (text: string): void => {
	showNotification(text, {
		id: DATE_NAVIGATION_ERROR_NOTIFICATION_ID,
		testId: DATE_NAVIGATION_ERROR_TEST_ID,
		announce: false,
	});
	LiveAnnouncer.announce(text, 'assertive');
};

export const MessageNotifier = {
	onCopyComplete(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_MESSAGE_COPY_COMPLETE'));
	},

	onCopyLinkComplete(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_MESSAGE_LINK_COPY_COMPLETE'));
	},

	onAddToFavoriteComplete(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_MESSAGE_FAVORITE_ADD_COMPLETE'));
	},

	onForwardRecipientsLimit(limit: number): void
	{
		showNotification(
			Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_RECIPIENTS_LIMIT', { '#LIMIT#': limit }),
			{ id: FORWARD_RECIPIENTS_LIMIT_NOTIFICATION_ID },
		);
	},

	onForwardComplete(messagesIds: number[], openChat: () => void): void
	{
		const text = messagesIds.length > 1
			? Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_NOTES_SEVERAL_MESSAGES_COMPLETE')
			: Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_NOTES_COMPLETE');

		const openChatAction: NotificationAction = {
			title: Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_NOTES_OPEN_COMPLETE'),
			events: {
				click: openChat,
			},
		};

		showNotification(text, {
			actions: [openChatAction],
		});
	},

	onSelectMainReaction(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_MESSAGE_SELECT_MAIN_REACTION_COMPLETE'));
	},

	/**
	 * A jump that could not bring its message in leaves the user where they were, so the failure is said
	 * out loud: without it the bar of the loading blinks and nothing else happens. The refusal of the
	 * history window of the tariff never reaches here - it is answered with the upsell of that window.
	 */
	handleLoadContextError(error: CallBatchError): void
	{
		if (error.code === ErrorCode.message.notFound)
		{
			this.onNotFoundError();

			return;
		}

		showNotification(Loc.getMessage('IM_NOTIFIER_DEFAULT_ERROR'));
	},

	onNotFoundError(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_CONTEXT_MESSAGE_NOT_FOUND_ERROR'));
	},

	onSelectLimitError(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_MESSAGE_SELECT_LIMIT_ERROR'));
	},

	onAiTaskCreateError(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_MESSAGE_AI_TASK_CREATE_ERROR'));
	},

	/**
	 * The creation request itself was refused, so no indication was ever raised: this balloon is the
	 * whole outcome of the attempt, and the two refusals that name a cause say it instead of the
	 * general failure. A code this client does not know keeps that general failure untouched.
	 *
	 * The slot of a chat stays busy for hours, so the stable id replaces the balloon on a repeated
	 * attempt instead of stacking a copy of it.
	 */
	onAiTaskCreateRefusal(refusal: ?AiTaskRefusal): void
	{
		const presentation: ?AiTaskRefusalPresentation = AI_TASK_REFUSALS.get(refusal?.code);
		if (!presentation)
		{
			this.onAiTaskCreateError();

			return;
		}

		const text = Loc.getMessage(refusal.messageCount > 1 ? presentation.multiple : presentation.single);

		showNotification(text, { id: AI_TASK_REFUSAL_NOTIFICATION_ID, announce: false });
		LiveAnnouncer.announce(text, presentation.politeness);
	},

	onEditError(reason: ?RunActionError): void
	{
		const text = reason?.code === 'NETWORK_ERROR'
			? Loc.getMessage('IM_NOTIFIER_MESSAGE_EDIT_NETWORK_ERROR')
			: (Type.isStringFilled(reason?.message)
				? reason.message
				: Loc.getMessage('IM_NOTIFIER_DEFAULT_ERROR'))
		;

		// the reason comes from the response and reaches the balloon as raw html, so it is encoded;
		// the stable id keeps repeated failures from stacking up as identical notifications
		showNotification(Text.encode(text), { id: EDIT_ERROR_NOTIFICATION_ID, announce: false });
		LiveAnnouncer.announce(text, 'assertive');
	},

	// only the refusal the user can act on names its cause; anything else keeps the general failure
	onDateNavigationError(errorCode: ?(string | number)): void
	{
		const phraseCode = errorCode === ErrorCode.dateNavigation.messageNotFound
			? 'IM_NOTIFIER_DATE_NAVIGATION_EMPTY_ERROR'
			: 'IM_NOTIFIER_DATE_NAVIGATION_REQUEST_ERROR'
		;

		showDateNavigationError(Loc.getMessage(phraseCode));
	},
};
