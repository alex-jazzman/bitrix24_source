import { Type } from 'main.core';
import { MessageBoxButtons } from 'ui.dialogs.messagebox';

import { ChatConfirm } from './confirm';

export type ConfirmParams = {
	text: string,
	title?: string,
	firstButtonCaption?: string,
	secondButtonCaption?: string,
	testId?: string,
	// the DOM id of the popup: the messagebox renders no anchors of its own, and autotests reach
	// the confirmation and its buttons through the container
	popupId?: string,
};

/**
 * MessageBox builds the buttons itself, so its options carry no dataset for them -
 * but the instances are public and ui.buttons can be labelled after the fact.
 */
const applyButtonTestIds = (confirm: ChatConfirm, testId: string): void => {
	if (!Type.isStringFilled(testId))
	{
		return;
	}

	confirm.getYesButton().setDataSet({ testid: `${testId}-confirm-btn` });
	confirm.getCancelButton().setDataSet({ testid: `${testId}-cancel-btn` });
};

export const showTwoButtonConfirm = (params: ConfirmParams): Promise<boolean> => {
	const { text = '', firstButtonCaption = '', secondButtonCaption = '', title = '', testId = '', popupId = '' } = params;

	return new Promise((resolve) => {
		const options = {
			message: text,
			modal: true,
			buttons: MessageBoxButtons.YES_CANCEL,
			popupOptions:
			{
				closeByEsc: true,
				id: Type.isStringFilled(popupId) ? popupId : undefined,
			},
			onYes: (messageBox: ChatConfirm) => {
				resolve(true);
				messageBox.close();
			},
			onCancel: (messageBox: ChatConfirm) => {
				resolve(false);
				messageBox.close();
			},
		};

		if (Type.isStringFilled(title))
		{
			options.title = title;
		}

		if (Type.isStringFilled(firstButtonCaption))
		{
			options.yesCaption = firstButtonCaption;
		}

		if (Type.isStringFilled(secondButtonCaption))
		{
			options.cancelCaption = secondButtonCaption;
		}

		const confirm = ChatConfirm.create(options);
		applyButtonTestIds(confirm, testId);
		confirm.show();
	});
};

export const showSingleButtonConfirm = (params: ConfirmParams): Promise<boolean> => {
	const { text, firstButtonCaption = '', title = '' } = params;

	return new Promise((resolve) => {
		const options = {
			message: text,
			modal: true,
			buttons: MessageBoxButtons.OK,
			onOk: (messageBox: ChatConfirm) => {
				resolve(true);
				messageBox.close();
			},
		};

		if (Type.isStringFilled(title))
		{
			options.title = title;
		}

		if (Type.isStringFilled(firstButtonCaption))
		{
			options.okCaption = firstButtonCaption;
		}

		ChatConfirm.show(options);
	});
};
