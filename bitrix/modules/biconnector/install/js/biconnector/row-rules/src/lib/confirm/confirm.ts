import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';

import './confirm.css';

const CLASS_NAME = 'biconnector-row-rules-confirm';

export type ConfirmOptions = {
	title: string,
	// Plain text, or a node built by the caller with its text set through textContent.
	message: string | HTMLElement,
	okCaption: string,
	dataTestId?: string,
	// Takes the focus back after "Cancel" or Esc, once the box has given it back to where it was on opening.
	returnFocusTo?: () => HTMLElement | null,
};

/**
 * A modal question over ui.dialogs.messagebox: resolves with true on "OK", with false on "Cancel", Esc or the closer.
 * An object, so that tests can stub the question.
 */
export const confirmDialog = {
	ask(options: ConfirmOptions): Promise<boolean>
	{
		return new Promise((resolve) => {
			let isAnswered = false;
			let isConfirmed = false;
			const answer = (value: boolean): boolean => {
				if (!isAnswered)
				{
					isAnswered = true;
					isConfirmed = value;
					resolve(value);
				}

				// The box closes itself on true only.
				return true;
			};

			const box = MessageBox.create({
				title: options.title,
				message: options.message,
				okCaption: options.okCaption,
				buttons: MessageBoxButtons.OK_CANCEL,
				useAirDesign: true,
				onOk: () => answer(true),
				onCancel: () => answer(false),
				popupOptions: {
					closeByEsc: true,
					events: {
						onPopupClose: () => answer(false),
						onPopupAfterClose: () => {
							if (!isConfirmed)
							{
								options.returnFocusTo?.()?.focus();
							}
						},
					},
				},
			});
			// A class name in the popup options would replace the classes of the box: ours is added to its container.
			const container = box.getPopupWindow().getPopupContainer();
			container?.classList.add(CLASS_NAME);
			box.show();
			if (options.dataTestId)
			{
				container?.setAttribute('data-testid', options.dataTestId);
			}
		});
	},
};
