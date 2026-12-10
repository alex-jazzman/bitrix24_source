import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';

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
			box.show();
			if (options.dataTestId)
			{
				box.getPopupWindow().getPopupContainer()?.setAttribute('data-testid', options.dataTestId);
			}
		});
	},
};
