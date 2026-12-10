/**
 * The question the window «Inputs and outputs of the block» asks before it leaves a draft with edits.
 * The window holds a long session over several ports, and Escape, the cross and «Cancel» would
 * otherwise take all of it away silently.
 *
 * Built like the question of the notes (`features/notes/lib/ask-to-discard-unsent-text.ts`): the press of
 * Escape that asks the question is told from its release. Only the button of discarding answers "yes":
 * Escape, the cross and the button of keeping leave the window and the draft where they are.
 *
 * The question keeps the focus inside itself and gives it back to the control that asked, whatever the
 * portal says about focus traps in dialogs: with the setting off a popup gets no trap of its own, the focus
 * would stay on the window under the question, and its buttons could not be reached by Tab.
 *
 * The types are written as JSDoc and not as annotations: the entry point of this extension is a `.js`
 * file, so the build runs in the JavaScript mode and hands a `.ts` source straight to the bundler.
 */

import { Dom, Event, Loc } from 'main.core';
import { InteractivityChecker } from 'ui.a11y';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';

const TITLE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_WINDOW_DISCARD_TITLE';
const TEXT_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_WINDOW_DISCARD_TEXT';
const CONFIRM_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_WINDOW_DISCARD_CONFIRM';
const CANCEL_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_WINDOW_DISCARD_CANCEL';

const ESCAPE_KEY = 'Escape';

// `testid` renders as data-testid; a camel-cased `testId` would render data-test-id.
const CONFIRM_TEST_ID = 'bizprocdesigner-template-block-contract-discard-confirm';
const CANCEL_TEST_ID = 'bizprocdesigner-template-block-contract-discard-cancel';

/**
 * The popup names the dialog by the text of its title only when no name is given, and a screen reader
 * meets the question by its title and its text.
 *
 * @param {Object} popup
 */
function nameQuestion(popup)
{
	const container = popup.getPopupContainer();
	const title = document.getElementById(`popup-window-titlebar-text-${popup.getId()}`);
	const text = document.getElementById(`popup-window-content-${popup.getId()}`);
	Dom.attr(container, {
		'aria-labelledby': title ? title.id : null,
		'aria-describedby': text ? text.id : null,
	});
}

/**
 * Whether the edits of the draft may be dropped along with the window.
 *
 * @returns {Promise<boolean>}
 */
export function askToDiscardContractDraft()
{
	const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body
		? document.activeElement
		: null;

	return new Promise((resolve) => {
		let isDiscarded = false;
		let isAnswered = false;
		// Escape over the window asks the question, so a press is still going on when it goes up, and
		// the release of that press says nothing about the answer.
		let hasOwnPress = false;

		/**
		 * The canvas hears its shortcuts on the window, and the window of the contract closes by Escape:
		 * neither of them may take the press meant for the question.
		 *
		 * @param {KeyboardEvent} event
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
		 * The popup closes on the keyup, so the release of the asking press would answer the question
		 * before it can be read. The popup binds its own listener on the document as well, and only an
		 * immediate stop reaches a listener standing beside this one.
		 *
		 * @param {KeyboardEvent} event
		 */
		const swallowEscapeRelease = (event) => {
			if (event.key === ESCAPE_KEY && !hasOwnPress)
			{
				event.stopImmediatePropagation();
			}
		};

		// A destroyed popup sends no `onPopupClose`, and a listener left on the document would swallow
		// Escape for the whole page: the question is left once and answered once, from either side.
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
			message: Loc.getMessage(TEXT_MESSAGE_ID),
			okCaption: Loc.getMessage(CONFIRM_MESSAGE_ID),
			cancelCaption: Loc.getMessage(CANCEL_MESSAGE_ID),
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
			popupOptions: {
				closeByEsc: true,
				focusTrap: {
					// The button of keeping first: Enter pressed by habit keeps the draft.
					initialFocus: () => messageBox.getCancelButton().getContainer(),
					restoreFocus: () => (opener !== null && InteractivityChecker.isFocusable(opener) ? opener : null),
					isolateOutside: true,
				},
				events: {
					onPopupClose: answer,
					onPopupDestroy: answer,
				},
			},
		});

		// Bound before the showing: the popup binds its closing by Escape inside `show()`, and of two
		// listeners of the same document the one bound first reads the key first.
		Event.bind(document, 'keydown', swallowEscape, true);
		Event.bind(document, 'keyup', swallowEscapeRelease, true);
		messageBox.show();
		nameQuestion(messageBox.getPopupWindow());

		// The buttons are built by `show()`: asking for one before would cache it with the default look.
		messageBox.getOkButton().setDataSet({ testid: CONFIRM_TEST_ID });
		messageBox.getCancelButton().setDataSet({ testid: CANCEL_TEST_ID });
	});
}
