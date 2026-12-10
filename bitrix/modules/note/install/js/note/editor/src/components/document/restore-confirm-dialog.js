import { Event, Tag } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';

const DIALOG_WIDTH = 400;

let dialogCounter = 0;

// ui.system.dialog draws its window with role="dialog" but gives it no name, and its close button
// is an icon with no name either. The dialog keeps both nodes private, so they are found from the
// content node it was given, once the window is in the DOM.
export function nameDialog(content: HTMLElement, closeLabel: string): void
{
	const frame = content.closest('[role="dialog"]');
	if (!frame)
	{
		return;
	}

	const title = frame.querySelector('.ui-system-dialog__header-left > :first-child');
	if (title)
	{
		title.id = `${content.id}-title`;
		frame.setAttribute('aria-labelledby', title.id);
	}

	frame.setAttribute('aria-describedby', content.id);

	const close = frame.querySelector('.ui-system-dialog__header-close-btn');
	if (close && closeLabel !== '')
	{
		close.setAttribute('type', 'button');
		close.setAttribute('aria-label', closeLabel);
		close.setAttribute('title', closeLabel);
	}
}

/**
 * Asks before rolling the document back. Restoring rewrites what everyone sees, so it is not
 * something to do by a stray click, and the question names the version so the reader confirms the
 * one they actually meant.
 *
 * Resolves true only when the restore was confirmed. Every way out of the dialog - cancel, the
 * close button, Escape, a click past it - is the same answer, and none of them touches the preview
 * the reader came from. Aborting `signal` closes the dialog with the same answer: the question
 * belongs to the page that asked it, and a confirmation given after the page is gone would restore
 * a version nobody is looking at.
 *
 * @param {{title: string, text: string, cancel: string, confirm: string, close: string}} labels
 * @param {?AbortSignal} signal
 * @return {Promise<boolean>}
 */
export function askToRestoreVersion(labels: Object, signal: ?AbortSignal = null): Promise<boolean>
{
	return new Promise((resolve) => {
		if (signal?.aborted === true)
		{
			resolve(false);

			return;
		}

		let confirmed = false;
		let dismiss = null;

		// Built as a node with its text set rather than interpolated into markup: the phrase is the
		// only thing that goes in, and it goes in as text.
		const content = Tag.render`<div data-testid="kb-change-history-web-restore-dialog-text"></div>`;
		content.textContent = String(labels?.text || '');
		dialogCounter += 1;
		content.id = `note-restore-dialog-text-${dialogCounter}`;

		const dialog = new Dialog({
			title: String(labels?.title || ''),
			content,
			width: DIALOG_WIDTH,
			hasOverlay: true,
			rightButtons: [
				new Button({
					text: String(labels?.cancel || ''),
					useAirDesign: true,
					style: AirButtonStyle.PLAIN,
					size: ButtonSize.MEDIUM,
					dataset: { testid: 'kb-change-history-web-restore-dialog-cancel-btn' },
					onclick: () => dialog.hide(),
				}),
				new Button({
					text: String(labels?.confirm || ''),
					useAirDesign: true,
					style: AirButtonStyle.FILLED,
					size: ButtonSize.MEDIUM,
					dataset: { testid: 'kb-change-history-web-restore-dialog-confirm-btn' },
					onclick: () => {
						confirmed = true;
						dialog.hide();
					},
				}),
			],
			events: {
				// Before the focus goes into the window: a screen reader names the window it enters.
				onShow: () => nameDialog(content, String(labels?.close || '')),
				// One exit for every way of closing: whatever hid the dialog, the answer is whatever
				// the buttons managed to set before it did.
				onAfterHide: () => {
					if (signal)
					{
						Event.unbind(signal, 'abort', dismiss);
					}

					resolve(confirmed);
				},
			},
		});

		dismiss = () => {
			confirmed = false;
			dialog.hide();
		};

		if (signal)
		{
			Event.bind(signal, 'abort', dismiss, { once: true });
		}

		dialog.show();
	});
}
