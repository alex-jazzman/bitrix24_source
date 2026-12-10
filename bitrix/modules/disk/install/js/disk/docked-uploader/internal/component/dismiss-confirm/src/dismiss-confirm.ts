import { Dom, Loc, Tag } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';
import { Text as Typography } from 'ui.system.typography';

import { raiseAboveWidget } from 'disk.docked-uploader.internal.lib.z-index';

import './dismiss-confirm.css';

type ConfirmButtonOptions = { text: string; style: string; dataset: { testid: string }; onclick: () => void };

// ui.system.dialog reads `width` (it becomes the min and max width of the popup) but leaves
// it out of its exported options type - the same Flow-derived gap as in ui.buttons below.
type SizedDialogOptions = ConstructorParameters<typeof Dialog>[0] & { width: number };

// The 400 of the layout does not fit the row of actions at the insets ui.system.dialog gives its
// content; 440 is the width the layout gives the neighbouring confirmations of this widget.
const CARD_WIDTH = 440;
// The width handed to ui.system.dialog reaches the popup as a fixed min-width AND max-width,
// so on a narrow viewport the card alone scrolls the page (WCAG 1.4.10). Both bounds are
// rewritten as one responsive `min()`: the card keeps its layout width wherever it fits and
// shrinks to the viewport where it does not. Inline, because main.popup writes them inline.
const CARD_FIT_WIDTH = `min(${CARD_WIDTH}px, calc(100vw - var(--ui-space-inset-md, 16px) * 2))`;
// The body text of a standard dialog.
const DESCRIPTION_SIZE = 'sm';

// ui.buttons ButtonOptions is Flow-derived with many spuriously-required fields
// (collapsedIcon, ...); a plain text button needs none of them, so the shape is
// asserted past that over-strict type. Both actions are size L air buttons.
function makeButton(options: ConfirmButtonOptions): Button
{
	return new Button({
		...options,
		useAirDesign: true,
		size: ButtonSize.LARGE,
	} as unknown as ConstructorParameters<typeof Button>[0]);
}

/**
 * The body of the standard dialog: the number of uploads the close interrupts first, in the
 * accent weight - the figure the decision turns on (AC-080) - and the consequence of the close
 * in a line of text under it. The title and the cross are the dialog's own.
 */
function renderContent(pendingCount: number): HTMLElement
{
	const content: HTMLElement = Tag.render`
		<div class="disk-docked-uploader-dismiss-confirm" data-testid="disk-docked-uploader-dismiss-confirm"></div>
	`;

	const description = Typography.render(Loc.getMessage('DISK_DOCKED_UPLOADER_DISMISS_TEXT_ALL') ?? '', {
		tag: 'div',
		size: DESCRIPTION_SIZE,
		className: ['disk-docked-uploader-dismiss-confirm__text', '--secondary'],
	});
	Dom.attr(description, 'data-testid', 'disk-docked-uploader-dismiss-text');

	const pending: HTMLElement = Tag.render`<div class="disk-docked-uploader-dismiss-confirm__pending"></div>`;
	Dom.append(Typography.render(
		Loc.getMessage('DISK_DOCKED_UPLOADER_DISMISS_PENDING', { '#COUNT#': String(pendingCount) }) ?? '',
		{ tag: 'span', size: DESCRIPTION_SIZE, accent: true },
	), pending);

	Dom.attr(pending, 'data-testid', 'disk-docked-uploader-dismiss-pending');

	content.append(pending, description);

	return content;
}

/**
 * Names the dialog with its visible heading (WCAG 4.1.2) and holds the card inside a narrow
 * viewport (WCAG 1.4.10): ui.system.dialog gives the popup role="dialog" aria-modal="true"
 * without a name, and a screen reader announcing an unnamed modal says nothing about what it
 * asks. The name is the same string the dialog renders as its heading, so naming by a label
 * and naming by a reference to it are announced alike. The search starts from our own content
 * node: another dialog may be open at the same time.
 */
function decorateDialog(content: HTMLElement, title: string): void
{
	const popup = content.closest<HTMLElement>('.popup-window');
	if (popup === null)
	{
		return;
	}

	Dom.style(popup, 'minWidth', CARD_FIT_WIDTH);
	Dom.style(popup, 'maxWidth', CARD_FIT_WIDTH);
	if (title !== '')
	{
		Dom.attr(popup, 'aria-label', title);
	}

	// The cross of the dialog header is the third way out of the confirmation. The dialog
	// gives it no name and no hook of its own, so both are put on it here: the name for a
	// screen reader (WCAG 4.1.2), the mark the acceptance checks reach it by.
	const cross = popup.querySelector<HTMLElement>('.ui-system-dialog__header-close-btn');
	if (cross !== null)
	{
		Dom.attr(cross, 'data-testid', 'disk-docked-uploader-dismiss-close-btn');
		const label = Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_DIALOG_CLOSE') ?? '';
		if (label !== '')
		{
			Dom.attr(cross, 'aria-label', label);
		}
	}
}

/**
 * Confirmation of the WIDGET close (SC-015, AC-080). Shown before a dismiss that would
 * interrupt unfinished uploads - `pendingCount` is their total across every queue, not
 * of one of them; resolves true when the user confirms the close and false on cancel /
 * cross / overlay / Esc. Vanilla ui.system.dialog (JS API), not a Vue view - it is the
 * confirm the widget injects into QueueActions.dismiss.
 *
 * A standard dialog of the design system: its own title and header cross, the text under
 * them, the actions at the left. Closing is the destructive branch, so it is drawn the way a
 * deletion is; the dialog puts the focus on no button, so a stray Enter closes nothing.
 */
export function showDismissConfirm(pendingCount: number): Promise<boolean>
{
	return new Promise((resolve) => {
		let settled = false;
		let dialog: Dialog | null = null;
		const settle = (value: boolean): void => {
			if (!settled)
			{
				settled = true;
				resolve(value);
			}
		};

		// Every way out that goes through a control of the dialog: answer first, then close.
		const dismiss = (value: boolean): void => {
			settle(value);
			dialog?.hide();
		};

		const title = Loc.getMessage('DISK_DOCKED_UPLOADER_DISMISS_TITLE') ?? '';
		const content = renderContent(pendingCount);

		dialog = new Dialog({
			title,
			content,
			hasOverlay: true,
			width: CARD_WIDTH,
			// The action first and the way back beside it (the canon of a dialog): closing in the
			// alert fill, staying as a plain button.
			leftButtons: [
				makeButton({
					text: Loc.getMessage('DISK_DOCKED_UPLOADER_DISMISS_CONFIRM') ?? '',
					style: AirButtonStyle.FILLED_ALERT,
					dataset: { testid: 'disk-docked-uploader-dismiss-confirm-btn' },
					onclick: () => dismiss(true),
				}),
				makeButton({
					text: Loc.getMessage('DISK_DOCKED_UPLOADER_DISMISS_CANCEL') ?? '',
					style: AirButtonStyle.PLAIN,
					dataset: { testid: 'disk-docked-uploader-dismiss-cancel-btn' },
					onclick: () => dismiss(false),
				}),
			],
			// Overlay / Esc close without a button press keeps the queue (false). The
			// unused handlers are no-ops: the popup rejects a non-function listener.
			events: {
				// AC-069: onShow, not onAfterShow - the dialog must never be painted
				// under the widget, and onAfterShow only comes after the animation.
				// The decoration rides the same event: the popup is in the DOM by then,
				// and a dialog spoken as unnamed even for the length of the animation is
				// exactly what the naming is there to prevent.
				onShow: () => {
					raiseAboveWidget(content);
					decorateDialog(content, title);
				},
				onAfterShow: () => {},
				onHide: () => settle(false),
				onAfterHide: () => {},
			},
		} as SizedDialogOptions);

		dialog.show();
	});
}
