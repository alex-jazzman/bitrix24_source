import { Loc } from 'main.core';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';

export type LeaveChoice = 'stay' | 'discard';

/**
 * Asked when "View" cannot write the changes first (AC-041): staying is the safe answer, so the focus
 * starts on it and every way of closing the dialog other than the explicit refusal means staying.
 */
export function askLeaveWithUnsaved(): Promise<LeaveChoice>
{
	return new Promise((resolve) => {
		let isSettled = false;
		const settle = (choice: LeaveChoice): void => {
			if (!isSettled)
			{
				isSettled = true;
				resolve(choice);
			}
		};

		const box = MessageBox.create({
			title: getMessage('DISK_MARKDOWN_PAGE_LEAVE_TITLE'),
			message: getMessage('DISK_MARKDOWN_PAGE_LEAVE_TEXT'),
			modal: true,
			useAirDesign: true,
			buttons: MessageBoxButtons.OK_CANCEL,
			okCaption: getMessage('DISK_MARKDOWN_PAGE_LEAVE_STAY'),
			cancelCaption: getMessage('DISK_MARKDOWN_PAGE_LEAVE_DISCARD'),
			onOk: (): boolean => {
				settle('stay');

				return true;
			},
			onCancel: (): boolean => {
				settle('discard');

				return true;
			},
			popupOptions: {
				closeByEsc: true,
				autoHide: false,
				cacheable: false,
			},
		});

		// Esc and the cross close the dialog without an answer: the changes stay
		box.getPopupWindow().subscribe('onClose', () => {
			settle('stay');
		});
		box.show();
		box.getOkButton().getContainer()?.focus();
	});
}

function getMessage(code: string): string
{
	return Loc.getMessage(code) ?? '';
}
