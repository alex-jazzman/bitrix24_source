import { Dom, Loc, Tag } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';

import { Core } from 'im.v2.application.core';
// The dialog renders into the body, outside the messenger container, and every `--im-*` token the
// avatars rely on is declared on `.bx-im-messenger__scope`.
import 'im.v2.css.tokens';

import { FailedRecipientsList, type FailedRecipient } from './failed-recipients-list';

import './failed-recipients-popup.css';

const POPUP_WIDTH = 480;
// The alert look of the dialog: the design system dialog has no such background yet, so it is drawn by
// this class on the dialog root.
const ALERT_DIALOG_CLASS = 'bx-im-forward-failed-recipients-dialog';

type ForwardMessageResult = {
	state: string,
	retryable: boolean,
};

type ForwardOperationResult = {
	hasRetryableDeliveries: boolean,
	recipients: Array<{ dialogId: string, displayReason: ?string, state: string, messages: ForwardMessageResult[] }>,
};

type PopupParams = {
	result: ForwardOperationResult,
	retry?: (dialogIds?: string[]) => Promise<ForwardOperationResult>,
	onResult: (result: ForwardOperationResult) => void,
	onReady?: (updateResult: (result: ForwardOperationResult) => void) => void,
	onClose?: () => void,
};

const getFailedRecipients = (result: ForwardOperationResult, sendingDialogIds: Set<string>): FailedRecipient[] => {
	return result.recipients
		.filter(({ state }) => state !== 'success')
		.map(({ dialogId, displayReason, messages }) => ({
			dialogId,
			displayReason,
			// The same rule the operation retries by: an unknown outcome or a failure worth another attempt.
			retryable: messages.some(({ state, retryable }) => state === 'unknown' || retryable),
			sending: sendingDialogIds.has(dialogId),
		}))
	;
};

const createCloseButton = (onClick: () => void): Button => {
	return new Button({
		text: Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_FAILED_CLOSE'),
		size: ButtonSize.LARGE,
		useAirDesign: true,
		style: AirButtonStyle.PLAIN,
		onclick: onClick,
	});
};

export const showFailedRecipientsPopup = async (params: PopupParams): Promise<void> => {
	const { result, retry, onResult, onReady, onClose } = params;

	const content = Tag.render`<div class="bx-im-messenger__scope bx-im-forward-failed-recipients"></div>`;
	const sendingDialogIds: Set<string> = new Set();
	let lastResult = result;
	// Core.createVue takes data, not methods, so the row handler travels with the state.
	const state = { recipients: getFailedRecipients(lastResult, sendingDialogIds), onRetryOne: null };
	let dialog: ?Dialog = null;
	let retryAllButton: ?Button = null;
	let listInstance = null;

	const hasRetryable = (): boolean => {
		return listInstance.recipients.some((recipient: FailedRecipient) => recipient.retryable && !recipient.sending);
	};

	const updateRetryAllButton = (): void => {
		if (!retryAllButton || retryAllButton.isWaiting())
		{
			return;
		}

		retryAllButton.setDisabled(!retry || !hasRetryable());
	};

	const renderRecipients = (nextResult: ForwardOperationResult = lastResult): void => {
		lastResult = nextResult;
		listInstance.recipients = getFailedRecipients(lastResult, sendingDialogIds);
		updateRetryAllButton();
		if (listInstance.recipients.length === 0)
		{
			dialog?.hide();
		}
	};

	const retryRecipients = async (dialogIds: string[]): Promise<void> => {
		dialogIds.forEach((dialogId) => sendingDialogIds.add(dialogId));
		renderRecipients();

		const nextResult = await retry(dialogIds);
		dialogIds.forEach((dialogId) => sendingDialogIds.delete(dialogId));
		onResult(nextResult);
		renderRecipients(nextResult);
	};

	const onRetryOne = (dialogId: string): void => {
		if (!retry || sendingDialogIds.has(dialogId))
		{
			return;
		}

		void retryRecipients([dialogId]);
	};

	state.onRetryOne = onRetryOne;

	const listApplication = { bitrixVue: null };
	listInstance = await Core.createVue(listApplication, {
		name: 'ForwardFailedRecipients',
		el: content,
		components: { FailedRecipientsList },
		data: () => state,
		template: '<FailedRecipientsList :recipients="recipients" @retry="onRetryOne" />',
	});

	retryAllButton = new Button({
		text: Loc.getMessage('IM_NOTIFIER_MESSAGE_FORWARD_RETRY_ALL'),
		size: ButtonSize.LARGE,
		useAirDesign: true,
		style: AirButtonStyle.FILLED,
		dataset: { testid: 'im-forward-failed-recipients-retry' },
		onclick: async (button: Button) => {
			if (!retry || button.isWaiting() || !hasRetryable())
			{
				return;
			}

			const dialogIds = listInstance.recipients
				.filter((recipient: FailedRecipient) => recipient.retryable && !recipient.sending)
				.map(({ dialogId }) => dialogId)
			;
			button.setWaiting(true);
			await retryRecipients(dialogIds);
			button.setWaiting(false);
			updateRetryAllButton();
		},
	});

	// Nothing to retry (no rights, chat unavailable) - the button stays in place disabled, so the dialog
	// keeps its primary action.
	updateRetryAllButton();

	const closeButton = createCloseButton(() => dialog?.hide());

	dialog = new Dialog({
		content,
		hasCloseButton: false,
		hasVerticalPadding: false,
		hasOverlay: true,
		// The toast that opened the dialog may already be gone, so a stray click on the overlay must not
		// throw the only copy of the list away.
		closeByClickOutside: false,
		closeByEsc: true,
		width: POPUP_WIDTH,
		rightButtons: [closeButton, retryAllButton],
		events: {
			onAfterHide: () => {
				listApplication.bitrixVue?.unmount();
				onClose?.();
			},
		},
	});

	dialog.show();
	onReady?.(renderRecipients);

	const dialogRoot = content.closest('.ui-system-dialog');
	if (dialogRoot)
	{
		Dom.addClass(dialogRoot, ALERT_DIALOG_CLASS);
	}
};
