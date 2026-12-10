import { Event, Loc } from 'main.core';
import { PopupManager } from 'main.popup';
import { SidePanel } from 'main.sidepanel';

export const SAVE_SHORTCUT_KEYS = 'Control+Enter';

export type SaveShortcutOptions = {
	getButton: () => HTMLButtonElement | null,
	isSaving: () => boolean,
	save: () => void,
};

function isSaveShortcut(event: KeyboardEvent): boolean
{
	return event.key === 'Enter'
		&& event.ctrlKey
		&& !event.metaKey
		&& !event.altKey
		&& !event.shiftKey
		&& !event.isComposing;
}

function isModalPopupShown(): boolean
{
	return PopupManager.getPopups().some((popup) => popup.isShown() && popup.hasOverlay());
}

function isUnderNestedSlider(): boolean
{
	const manager = (SidePanel as any)?.Instance;
	const ownSlider = manager?.getSliderByWindow?.(window) ?? null;

	return ownSlider !== null && ownSlider !== manager.getTopSlider();
}

/**
 * Ctrl+Enter in the document acts as a press of the save button with its checks: nothing while the button is
 * unavailable, the save waits, a modal window or a nested slider is open over the import.
 */
export function bindSaveShortcut(options: SaveShortcutOptions): () => void
{
	const onKeyDown = (event: KeyboardEvent): void => {
		if (event.defaultPrevented || !isSaveShortcut(event))
		{
			return;
		}

		const button = options.getButton();
		if (!button || button.disabled || options.isSaving() || isModalPopupShown() || isUnderNestedSlider())
		{
			return;
		}

		event.preventDefault();
		options.save();
	};
	Event.bind(document, 'keydown', onKeyDown);

	return (): void => {
		Event.unbind(document, 'keydown', onKeyDown);
	};
}

/**
 * Names the shortcut in the title; the accessible name stays the text of the button. The title is the description
 * a screen reader hears, so the shortcut is not declared by aria-keyshortcuts as well: it would be heard twice.
 */
export function declareSaveShortcut(button: HTMLButtonElement): () => void
{
	const previousTitle = button.getAttribute('title');
	const text = button.textContent?.trim() ?? '';
	button.setAttribute(
		'title',
		Loc.getMessage('DATASET_IMPORT_V2_SAVE_BUTTON_SHORTCUT_TITLE', { '#BUTTON_TEXT#': text }) ?? text,
	);

	return (): void => {
		if (previousTitle === null)
		{
			button.removeAttribute('title');
		}
		else
		{
			button.setAttribute('title', previousTitle);
		}
	};
}
