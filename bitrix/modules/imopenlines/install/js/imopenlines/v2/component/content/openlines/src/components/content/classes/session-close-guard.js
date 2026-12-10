import { Loc } from 'main.core';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';

import { Core } from 'im.v2.application.core';

import { resolveLineId } from 'imopenlines.v2.lib.utils';
import { SessionFinishService } from 'imopenlines.v2.provider.service';

import './session-close-guard.css';

type ConfirmPhrases = {
	textCode: string,
};

// both confirmations answer with the same word, exactly as the legacy chat did
const CONFIRM_OK_CODE = 'IMOL_CONTENT_CLOSE_CONFIRM_OK';

const ConfirmType = {
	finish: {
		textCode: 'IMOL_CONTENT_CLOSE_CONFIRM_FINISH_TEXT',
	},
	spam: {
		textCode: 'IMOL_CONTENT_CLOSE_CONFIRM_SPAM_TEXT',
	},
};

/**
 * The single place that decides whether a closing action needs the operator to confirm it.
 * Asking happens before the finish service is called: the service optimistically drops
 * the dialog from the local state and from the recent list.
 *
 * Resolves to `true` when the action has been performed and to `false` when the operator
 * cancelled it. A transport error is rethrown, so showing it stays with the caller.
 */
export class SessionCloseGuard
{
	#finishService: SessionFinishService = new SessionFinishService();

	finishChat(dialogId: string, initiator: ?HTMLElement = null): Promise<boolean>
	{
		return this.#run(dialogId, ConfirmType.finish, () => this.#finishService.finishChat(dialogId), initiator);
	}

	markSpamChat(dialogId: string, initiator: ?HTMLElement = null): Promise<boolean>
	{
		return this.#run(dialogId, ConfirmType.spam, () => this.#finishService.markSpamChat(dialogId), initiator);
	}

	async #run(
		dialogId: string,
		type: ConfirmPhrases,
		closeChat: () => Promise,
		initiator: ?HTMLElement,
	): Promise<boolean>
	{
		if (this.#needsCloseConfirm(dialogId))
		{
			const isConfirmed = await this.#ask(type, initiator);
			if (!isConfirmed)
			{
				return false;
			}
		}

		await closeChat();

		return true;
	}

	#needsCloseConfirm(dialogId: string): boolean
	{
		const lineId = resolveLineId(dialogId);

		return Core.getStore().getters['openLines/lineSettings/needsCloseConfirm'](lineId);
	}

	#ask(type: ConfirmPhrases, initiator: ?HTMLElement): Promise<boolean>
	{
		const question = Loc.getMessage(type.textCode);

		return new Promise((resolve) => {
			let isConfirmed = false;

			const confirmBox = MessageBox.create({
				message: question,
				modal: true,
				buttons: MessageBoxButtons.OK_CANCEL,
				okCaption: Loc.getMessage(CONFIRM_OK_CODE),
				popupOptions: {
					className: 'ui-message-box bx-imol-close-confirm-popup',
					// the confirmation has no visible title, so the question itself names the dialog
					ariaLabel: question,
					closeByEsc: true,
					// an initiator that does not survive until the popup opens (a menu item) has to be
					// named explicitly, otherwise there is nothing to return the focus to
					focusTrap: initiator ? { restoreFocus: initiator } : true,
					// every way out of the popup goes through onClose, so the answer resolves exactly once
					events: {
						onClose: () => resolve(isConfirmed),
					},
				},
				onOk: (messageBox) => {
					isConfirmed = true;
					messageBox.close();
				},
				onCancel: (messageBox) => {
					messageBox.close();
				},
			});

			// create() instead of the static show(): the buttons are only reachable through the instance,
			// and they have to be named before the popup renders them
			confirmBox.getOkButton().setDataSet({ testid: 'openlines-close-confirm-popup-ok-btn' });
			confirmBox.getCancelButton().setDataSet({ testid: 'openlines-close-confirm-popup-cancel-btn' });

			confirmBox.show();
		});
	}
}
