import { Dom, Loc, Tag, Text } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';
import { Text as Typography } from 'ui.system.typography';

import { raiseAboveWidget } from 'disk.docked-uploader.internal.lib.z-index';
import { splitFileName } from 'disk.air-message-box';

import './replace-confirm.css';

type ConfirmButtonOptions = { text: string; style: string; dataset: { testid: string }; onclick: () => void };

// ui.system.dialog reads `width` (it becomes the min and max width of the popup) but leaves
// it out of its exported options type - the same Flow-derived gap as in ui.buttons below.
type SizedDialogOptions = ConstructorParameters<typeof Dialog>[0] & { width: number };

const CARD_WIDTH = 440;
// The width handed to ui.system.dialog reaches the popup as a fixed min-width AND max-width,
// so on a narrow viewport the card alone scrolls the page (WCAG 1.4.10). Both bounds are
// rewritten as one responsive `min()`: the card keeps its layout width wherever it fits and
// shrinks to the viewport where it does not. Inline, because main.popup writes them inline.
const CARD_FIT_WIDTH = `min(${CARD_WIDTH}px, calc(100vw - var(--ui-space-inset-md, 16px) * 2))`;
// body-7 of the layout - the size the rows of the widget render their own body-7 at.
const DESCRIPTION_SIZE = 'sm';
const FILE_PLACEHOLDER = '#FILE#';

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
 * The quoted name, cut in the middle when it does not fit the card (QA 257447): the head gives
 * way with an ellipsis, the tail - the end of the name with its extension - stays on screen.
 * The split is the one of the Disk delete confirmation; the whole name stays in the text of
 * the node and in its title.
 */
function renderName(name: string): HTMLElement
{
	const { head, tail } = splitFileName(name);

	return Tag.render`<span class="disk-docked-uploader-replace-confirm__name" title="${Text.encode(name)}">«<span class="disk-docked-uploader-replace-confirm__name-head">${Text.encode(head)}</span><span class="disk-docked-uploader-replace-confirm__name-tail">${Text.encode(tail)}</span>»</span>`;
}

/**
 * One typographic run of body-7 with the file name picked out in the accent color. The
 * guillemets are quoted here and not in the phrase, so the accent covers them as well;
 * what ends up on screen is the phrase itself, character for character.
 */
function renderDescription(fileName: string): HTMLElement
{
	const description = Typography.render('', {
		tag: 'div',
		size: DESCRIPTION_SIZE,
		className: ['disk-docked-uploader-replace-confirm', '--secondary'],
	});
	Dom.attr(description, 'data-testid', 'disk-docked-uploader-replace-confirm-desc');

	const [lead, tail = ''] = (Loc.getMessage('DISK_DOCKED_UPLOADER_REPLACE_CONFIRM_TEXT') ?? '')
		.split(FILE_PLACEHOLDER);
	const name = renderName(fileName);

	description.append(lead, name, tail);

	return description;
}

/**
 * Names the dialog and the cross of its header (WCAG 4.1.2), marks that cross for e2e and
 * holds the card inside a narrow viewport (WCAG 1.4.10) - ui.system.dialog gives the popup
 * role="dialog" aria-modal="true" without a name, takes no dataset for the cross and turns
 * the card width into a fixed bound, so all three are written on the rendered nodes here.
 * The search starts from our own content node: another dialog may be open at the same time.
 */
function decorateDialog(content: HTMLElement, title: string): void
{
	const popup = content.closest<HTMLElement>('.popup-window');
	if (popup !== null)
	{
		Dom.style(popup, 'minWidth', CARD_FIT_WIDTH);
		Dom.style(popup, 'maxWidth', CARD_FIT_WIDTH);
		if (title !== '')
		{
			Dom.attr(popup, 'aria-label', title);
		}
	}

	const closeLabel = Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_DIALOG_CLOSE') ?? '';
	const closeButton = content
		.closest('.ui-system-dialog__content-wrapper')
		?.querySelector<HTMLElement>('.ui-system-dialog__header-close-btn');
	if (closeButton)
	{
		Dom.attr(closeButton, 'data-testid', 'disk-docked-uploader-replace-confirm-close-btn');
		if (closeLabel !== '')
		{
			Dom.attr(closeButton, 'aria-label', closeLabel);
		}
	}
}

/**
 * Confirmation of a duplicate-name replace (SC-011, AC-046). Replacing writes a new version
 * of a file that is already on the Disk, so the layout puts it behind a question instead of
 * the one click the row used to be.
 *
 * Resolves true only on `Replace`; the cancel button, the cross, Esc and the overlay all
 * resolve false and mean nothing more than "not now" - the element keeps waiting in
 * duplicate_conflict with both of its actions, and the queue is not touched. Declining here
 * therefore differs from the row's own cancel, which resolves the conflict by keeping the
 * file that is already there.
 *
 * Vanilla ui.system.dialog injected by the widget, like the dismiss confirmation: the
 * use-case behind the answer (queue-actions) stays free of the component layer.
 */
export function showReplaceConfirm(fileName: string): Promise<boolean>
{
	return new Promise((resolve) => {
		let settled = false;
		const settle = (value: boolean): void => {
			if (!settled)
			{
				settled = true;
				resolve(value);
			}
		};

		const content = renderDescription(fileName);
		const title = Loc.getMessage('DISK_DOCKED_UPLOADER_REPLACE_CONFIRM_TITLE') ?? '';
		const dialog = new Dialog({
			title,
			content,
			hasOverlay: true,
			width: CARD_WIDTH,
			// The layout puts the actions at the left edge of the card, accent first.
			leftButtons: [
				makeButton({
					text: Loc.getMessage('DISK_DOCKED_UPLOADER_REPLACE_CONFIRM_REPLACE') ?? '',
					style: AirButtonStyle.FILLED,
					dataset: { testid: 'disk-docked-uploader-replace-confirm-replace-btn' },
					onclick: () => {
						settle(true);
						dialog.hide();
					},
				}),
				makeButton({
					text: Loc.getMessage('DISK_DOCKED_UPLOADER_REPLACE_CONFIRM_CANCEL') ?? '',
					style: AirButtonStyle.OUTLINE,
					dataset: { testid: 'disk-docked-uploader-replace-confirm-cancel-btn' },
					onclick: () => {
						settle(false);
						dialog.hide();
					},
				}),
			],
			// Closing without a choice (cross / Esc / overlay) declines the replace. The
			// unused handlers are no-ops: the popup rejects a non-function listener.
			events: {
				// AC-069: onShow, not onAfterShow - the dialog must never be painted under
				// the widget, and onAfterShow only comes after the animation.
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
