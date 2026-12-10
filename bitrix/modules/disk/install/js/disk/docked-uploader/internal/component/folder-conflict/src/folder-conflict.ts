import { Dom, Loc, Tag, Text } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';
import { Text as Typography } from 'ui.system.typography';

import { ConflictPolicy, type ConflictPolicyValue } from 'disk.docked-uploader.internal.const.conflict-policy';
import { raiseAboveWidget } from 'disk.docked-uploader.internal.lib.z-index';
import { splitFileName } from 'disk.air-message-box';

import './folder-conflict.css';

type PolicyButtonOptions = { text: string; style: string; dataset: { testid: string }; onclick: () => void };

// ui.system.dialog reads `width` (it becomes the min and max width of the popup) but leaves
// it out of its exported options type - the same Flow-derived gap as in ui.buttons below.
type SizedDialogOptions = ConstructorParameters<typeof Dialog>[0] & { width: number };

const CARD_WIDTH = 460;
// The width handed to ui.system.dialog reaches the popup as a fixed min-width AND max-width,
// so on a narrow viewport the card alone scrolls the page (WCAG 1.4.10). Both bounds are
// rewritten as one responsive `min()`: the card keeps its layout width wherever it fits and
// shrinks to the viewport where it does not. Inline, because main.popup writes them inline.
const CARD_FIT_WIDTH = `min(${CARD_WIDTH}px, calc(100vw - var(--ui-space-inset-md, 16px) * 2))`;
// body-7 of the layout - the size the rows of the widget already render their own body-7 at.
const DESCRIPTION_SIZE = 'sm';
const FOLDER_PLACEHOLDER = '#FOLDER#';

/**
 * Handle of an open dialog: `choice` resolves the chosen policy or null when the user
 * declines, `close` calls the dialog off from the outside (the widget is being closed)
 * and declines through that very same promise.
 */
export type FolderConflictRequest = {
	choice: Promise<ConflictPolicyValue | null>;
	close: () => void;
};

// ui.buttons ButtonOptions is Flow-derived with many spuriously-required fields
// (collapsedIcon, ...); a plain text button needs none of them, so the shape is
// asserted past that over-strict type. Both policies are size L air buttons.
function makeButton(options: PolicyButtonOptions): Button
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

	return Tag.render`<span class="disk-docked-uploader-folder-conflict__name" title="${Text.encode(name)}">«<span class="disk-docked-uploader-folder-conflict__name-head">${Text.encode(head)}</span><span class="disk-docked-uploader-folder-conflict__name-tail">${Text.encode(tail)}</span>»</span>`;
}

/**
 * One typographic run of body-7 with the folder name picked out in the accent color. The
 * guillemets are quoted here and not in the phrase, so the accent covers them as well;
 * what ends up on screen is the phrase itself, character for character.
 */
function renderDescription(folderNames: string[]): HTMLElement
{
	const description = Typography.render('', {
		tag: 'div',
		size: DESCRIPTION_SIZE,
		className: ['disk-docked-uploader-folder-conflict', '--secondary'],
	});
	Dom.attr(description, 'data-testid', 'disk-docked-uploader-folder-conflict-desc');

	if (folderNames.length !== 1)
	{
		description.append(Loc.getMessage('DISK_DOCKED_UPLOADER_FOLDER_CONFLICT_TEXT_MANY') ?? '');

		return description;
	}

	const [lead, tail = ''] = (Loc.getMessage('DISK_DOCKED_UPLOADER_FOLDER_CONFLICT_TEXT') ?? '')
		.split(FOLDER_PLACEHOLDER);
	const name = renderName(folderNames[0]);

	description.append(lead, name, tail);

	return description;
}

/**
 * Names the dialog and the cross of its header (WCAG 4.1.2), marks that cross for e2e and
 * holds the card inside a narrow viewport (WCAG 1.4.10) - ui.system.dialog gives the popup
 * role="dialog" aria-modal="true" without a name, renders the cross itself and takes no
 * dataset for it, and turns the card width into a fixed bound. The same decoration the
 * neighbouring confirmations of this widget do. The search starts from our own content node:
 * another dialog may be open at the same time.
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
		Dom.attr(closeButton, 'data-testid', 'disk-docked-uploader-folder-conflict-close-btn');
		if (closeLabel !== '')
		{
			Dom.attr(closeButton, 'aria-label', closeLabel);
		}
	}
}

/**
 * Folder name-conflict policy choice (AC-071), asked once per enqueue that carries at
 * least one folder and BEFORE the queue is created - the matches themselves are only
 * found at commit time (AC-072), so the wording states the rule instead of a count.
 * Resolves the chosen policy, or null when the dialog is closed without a choice (cross /
 * Esc / overlay, or the widget being closed), which means "do not enqueue". Vanilla
 * ui.system.dialog injected as a callback, like the dismiss confirmation.
 */
export function showFolderConflictDialog(folderNames: string[]): FolderConflictRequest
{
	let close = (): void => {};
	const choice = new Promise<ConflictPolicyValue | null>((resolve) => {
		let settled = false;
		let dialog: Dialog | null = null;
		const settle = (value: ConflictPolicyValue | null): void => {
			if (!settled)
			{
				settled = true;
				resolve(value);
			}
		};

		const choose = (policy: ConflictPolicyValue): void => {
			settle(policy);
			dialog?.hide();
		};

		const replaceButton = makeButton({
			text: Loc.getMessage('DISK_DOCKED_UPLOADER_FOLDER_CONFLICT_REPLACE') ?? '',
			style: AirButtonStyle.FILLED,
			dataset: { testid: 'disk-docked-uploader-folder-conflict-replace-btn' },
			onclick: () => choose(ConflictPolicy.ReplaceAll),
		});
		const skipButton = makeButton({
			text: Loc.getMessage('DISK_DOCKED_UPLOADER_FOLDER_CONFLICT_SKIP') ?? '',
			style: AirButtonStyle.OUTLINE,
			dataset: { testid: 'disk-docked-uploader-folder-conflict-skip-btn' },
			onclick: () => choose(ConflictPolicy.Skip),
		});

		const content = renderDescription(folderNames);
		const title = Loc.getMessage('DISK_DOCKED_UPLOADER_FOLDER_CONFLICT_TITLE') ?? '';

		dialog = new Dialog({
			title,
			content,
			hasOverlay: true,
			width: CARD_WIDTH,
			// The layout puts the actions at the left edge of the card, accent first.
			leftButtons: [replaceButton, skipButton],
			// Closing without a choice (cross / Esc / overlay) declines the enqueue. The
			// unused handlers are no-ops: the popup rejects a non-function listener.
			events: {
				// AC-069: onShow, not onAfterShow - the dialog must never be painted
				// under the widget, and onAfterShow only comes after the animation.
				// The decoration rides the same event: the popup is in the DOM by then, and a
				// dialog spoken as unnamed even for the length of the animation is exactly what
				// the naming is there to prevent.
				onShow: () => {
					raiseAboveWidget(content);
					decorateDialog(content, title);
				},
				onAfterShow: () => {
					// Initial focus goes to the default policy (AC-071), so Enter right after
					// the dialog opens can never replace files; the visual accent stays on
					// "replace all".
					skipButton.getContainer().focus();
				},
				onHide: () => settle(null),
				onAfterHide: () => {},
			},
		} as SizedDialogOptions);

		close = (): void => dialog?.hide();
		dialog.show();
	});

	return { choice, close };
}
