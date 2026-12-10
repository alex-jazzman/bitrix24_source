import { Dom } from 'main.core';
import { AirButtonStyle, Button, ButtonIcon, type AirButtonStyleValue, type ButtonIconValue } from 'ui.buttons';
import { Dialog, type DialogOptions } from 'ui.system.dialog';
import { Text } from 'ui.system.typography';

const CONFIRM_DIALOG_WIDTH = 420;

type CompactDialogOptions = DialogOptions & {
	width: number,
};

// One of the two answers, as the button offering it. The mark is the caller's: the buttons of the
// layout carry none of their own, and a question is pressed by one.
export type ConfirmAction = {
	text: string,
	testId: string,
};

// What is being asked. The dialog writes nothing of its own - every word of it is the caller's,
// and so are the marks, down to the one on the box the words stand in.
export type ConfirmQuestion = {
	title: string,
	message: string,
	box: string,
	confirm: ConfirmAction,
	cancel: ConfirmAction,
	/**
	 * Where the keyboard goes once the question is answered, when the place it stood on is not a
	 * place any more. A question is asked from things that do not outlive it: an item taken down
	 * with its menu, a bar taken down with the last mark, a row about to lose the limit the yes
	 * takes off it. Only the caller knows which of those the answer leaves standing, so the answer
	 * is what it is asked with; saying nothing leaves the keyboard where it was taken from.
	 */
	focusBack?: (isConfirmed: boolean) => HTMLElement | null,
};

/**
 * Asks before something that cannot be taken back, and answers with what was said. The yes of it is
 * painted as the loss it is; leaving the question by the cross or by Esc is the same as saying no.
 *
 * The dialog of the layout has no Vue form and is built by hand, the way the guard of the unsaved
 * edits builds its own. Whoever holds this one keeps it out of their reactive state - a proxy over
 * it would break the private fields it reads through.
 *
 * A question is a window of its own and outlives the markup it was asked from, so the asker is let
 * go together with that markup: destroy() takes down a question still standing, and the one waiting
 * on it is told no.
 */
export class ConfirmDialog
{
	#dialog: Dialog | null = null;

	ask(question: ConfirmQuestion): Promise<boolean>
	{
		/**
		 * One question at a time. A second one standing over the first would take the field both of
		 * them are closed by, and the buttons of the first would take down the second: whoever
		 * waited on the first would wait for ever. Refused here, a press that landed twice asks the
		 * same thing once, and destroy() always has the one question there is to take down.
		 *
		 * A question that was never asked is a question nobody said yes to.
		 */
		if (this.#dialog !== null)
		{
			return Promise.resolve(false);
		}

		return new Promise((resolve: (isConfirmed: boolean) => void): void => {
			let isConfirmed = false;
			// Where the keyboard stood when the question was asked, to be given it back afterwards.
			const opener = document.activeElement;

			const confirm = this.#button(question.confirm, AirButtonStyle.FILLED_ALERT, ButtonIcon.CHECK, () => {
				isConfirmed = true;
				this.#dialog?.hide();
			});
			const cancel = this.#button(question.cancel, AirButtonStyle.OUTLINE, ButtonIcon.CANCEL, () => {
				this.#dialog?.hide();
			});

			const dialogOptions: CompactDialogOptions = {
				title: question.title,
				width: CONFIRM_DIALOG_WIDTH,
				// The words stand in a box of the caller's own: the frame around them belongs to
				// the design system, and reading the question through it reads the buttons too.
				content: Dom.create('div', {
					attrs: { 'data-testid': question.box },
					children: [Text.render(question.message, { size: 'md' })],
				}),
				hasOverlay: true,
				closeByClickOutside: false,
				centerButtons: [confirm, cancel],
			};

			const dialog = new Dialog(dialogOptions);

			dialog.subscribe('onHide', (): void => {
				this.#dialog = null;
				returnFocus(question.focusBack?.(isConfirmed) ?? opener);
				resolve(isConfirmed);
			});

			this.#dialog = dialog;
			dialog.show();

			/**
			 * The focus is taken into the question by hand: the window of the layout holds it inside
			 * only where the portal has that turned on, and a question opened with the focus left
			 * behind the overlay is a question the keyboard never reaches.
			 *
			 * It is the no that gets it. What is asked about here cannot be taken back, so a press
			 * that lands before the question was read should leave everything where it is.
			 */
			cancel.getContainer().focus();
		});
	}

	destroy(): void
	{
		this.#dialog?.hide();
		this.#dialog = null;
	}

	#button(action: ConfirmAction, style: AirButtonStyleValue, icon: ButtonIconValue, onPress: () => void): Button
	{
		const button = new Button({
			text: action.text,
			useAirDesign: true,
			style,
			collapsedIcon: icon,
			onclick: (): {} => {
				onPress();

				return {};
			},
		});

		Dom.attr(button.getContainer(), 'data-testid', action.testId);

		return button;
	}
}

// The keyboard is given the place meant for it, unless that place is off the screen by now.
function returnFocus(target: Element | null): void
{
	if (target instanceof HTMLElement && document.contains(target))
	{
		target.focus();
	}
}
