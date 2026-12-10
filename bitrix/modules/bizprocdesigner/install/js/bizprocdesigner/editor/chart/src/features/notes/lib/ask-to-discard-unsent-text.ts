/**
 * The question a window of a note asks before it leaves with a message nobody has sent. A click on a
 * free place of the schema closes the window it lands beside, and a message written but not sent is
 * the one thing such a closing cannot take away without asking.
 *
 * The message box of the old design draws it, and not the dialog the other questions of the notes are
 * asked with (`confirm.js`): that dialog leaves its `role="dialog"` without an accessible name, so a
 * screen reader meets a window called nothing, while this box is announced by its title and keeps the
 * focus inside itself. The press of Escape that asks the question is told from its release right
 * below as well, which no option of that dialog does on its own.
 *
 * Only the button of the discarding answers "yes": Escape, the cross and a click outside say nothing
 * about giving the text up and leave the window and the text where they are.
 *
 * The types are written as JSDoc and not as annotations: the entry point of this extension is a `.js`
 * file, so the build runs in the JavaScript mode and hands a `.ts` source straight to the bundler,
 * with no transform of its own - the same way every other `.ts` file of this extension is written.
 */

import { Event, Loc } from 'main.core';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';

const TITLE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_DISCARD_TITLE';
const MESSAGE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_DISCARD_SUBTITLE';
const DISCARD_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_DISCARD_CONFIRM';
const KEEP_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_DISCARD_CANCEL';

const ESCAPE_KEY = 'Escape';

// The dataset key is lower-case on purpose: `testid` renders as data-testid, the attribute
// page.getByTestId() looks for, while a camel-cased `testId` would render data-test-id.
const DISCARD_TEST_ID = 'bizprocdesigner-note-discard-confirm';
const KEEP_TEST_ID = 'bizprocdesigner-note-discard-cancel';

/**
 * Whether the text written into the window may be dropped along with it.
 *
 * @returns {Promise<boolean>}
 */
export function askToDiscardUnsentText()
{
	return new Promise((resolve) => {
		let isDiscarded = false;
		let isAnswered = false;
		/**
		 * Whether a press of Escape has begun since the question went up. The question is asked by a
		 * press that is still going on - Escape over the window is what asks it - and the release of
		 * that very press says nothing about the answer.
		 */
		let hasOwnPress = false;

		/**
		 * The canvas hears its shortcuts on the window, and Escape there leaves the mode of the notes
		 * and drops the draft along with it - the very loss this question exists to prevent.
		 *
		 * @param {KeyboardEvent} event
		 * @returns {void}
		 */
		const swallowEscape = (event) => {
			if (event.key !== ESCAPE_KEY)
			{
				return;
			}

			// A key held down repeats its keydown, and the repeats belong to the press already going on.
			if (event.repeat !== true)
			{
				hasOwnPress = true;
			}

			event.stopPropagation();
		};

		/**
		 * The popup closes on the keyup, so the release of the press that asked the question would
		 * answer it before it can be read (WCAG 3.3.4). That one release is taken away from every
		 * listener of the document: the popup binds its own there as well, and only an immediate stop
		 * reaches a listener standing beside this one.
		 *
		 * @param {KeyboardEvent} event
		 * @returns {void}
		 */
		const swallowEscapeRelease = (event) => {
			if (event.key === ESCAPE_KEY && !hasOwnPress)
			{
				event.stopImmediatePropagation();
			}
		};

		/**
		 * The question is left once and answered once, from whichever side the closing comes: a
		 * destroyed popup sends no `onPopupClose` at all, and an interceptor left on the document
		 * would swallow Escape for the whole page instead of for the question alone.
		 *
		 * @returns {void}
		 */
		const answer = () => {
			if (isAnswered)
			{
				return;
			}

			isAnswered = true;
			Event.unbind(document, 'keydown', swallowEscape, true);
			Event.unbind(document, 'keyup', swallowEscapeRelease, true);
			resolve(isDiscarded);
		};

		const messageBox = MessageBox.create({
			title: Loc.getMessage(TITLE_MESSAGE_ID),
			message: Loc.getMessage(MESSAGE_MESSAGE_ID),
			okCaption: Loc.getMessage(DISCARD_MESSAGE_ID),
			cancelCaption: Loc.getMessage(KEEP_MESSAGE_ID),
			buttons: MessageBoxButtons.OK_CANCEL,
			/** @param {MessageBox} box */
			onOk: (box) => {
				isDiscarded = true;
				box.close();
			},
			/** @param {MessageBox} box */
			onCancel: (box) => {
				box.close();
			},
			// The answer is given by the closing and not by a button: whichever way the question is
			// left - a button, the cross, Escape - it is left once and answered once. Escape closes it
			// like the cross does, which `MessageBox.confirm` leaves off by default.
			popupOptions: {
				closeByEsc: true,
				events: {
					onPopupClose: answer,
					onPopupDestroy: answer,
				},
			},
		});

		// Bound before the showing on purpose: the popup binds its own closing by Escape inside
		// `show()`, and of two listeners of the same document the one bound first reads the key first.
		Event.bind(document, 'keydown', swallowEscape, true);
		Event.bind(document, 'keyup', swallowEscapeRelease, true);
		messageBox.show();

		// Named after the showing: the buttons are built by `show()`, and asking for one before that
		// would cache it with the look of the default instead of the one the box asks for.
		messageBox.getOkButton().setDataSet({ testid: DISCARD_TEST_ID });
		messageBox.getCancelButton().setDataSet({ testid: KEEP_TEST_ID });
	});
}
