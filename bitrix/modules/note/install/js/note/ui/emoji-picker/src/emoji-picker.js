import { Dom, Loc, Tag, Type } from 'main.core';
import { Popup } from 'main.popup';
import { BitrixVue } from 'ui.vue3';
import { NoteThemeContext } from 'note.ui.theme-context';

import { EmojiPickerPanel } from './components/emoji-picker-panel';
import { EmojiSearchAdapter } from './search/emoji-search-adapter';

import './style.css';

export type EmojiPickerOptions = {
	bindElement: HTMLElement,
	current: ?string,
	onSelect: (emoji: string) => void,
	onRemove: () => void,
	onClose?: () => void,
	ariaLabel?: string,
};

const POPUP_CLASS = 'note-emoji-picker-popup';

// The application root sets note-mobile from the server flag or the window width (note-app.js).
function isMobileLayout(): boolean
{
	return Dom.hasClass(document.documentElement, 'note-mobile');
}

// One window per page: opening it for another opener closes the previous one.
export class EmojiPicker
{
	static #openSequence: number = 0;
	static #options: ?EmojiPickerOptions = null;
	static #popup: ?Popup = null;
	static #app: ?Object = null;
	static #panel: ?Object = null;
	static #pendingElement: ?HTMLElement = null;
	static #scrollFrame: number = 0;
	static #listeners: Set<Function> = new Set();

	/**
	 * Shows the window only after the attempt to load the search extension has finished, so it never
	 * changes its layout once on screen.
	 */
	static async open(options: EmojiPickerOptions): Promise<void>
	{
		if (!(options?.bindElement instanceof HTMLElement))
		{
			return;
		}

		EmojiPicker.close();
		EmojiPicker.#openSequence++;
		const sequence = EmojiPicker.#openSequence;
		EmojiPicker.#pendingElement = options.bindElement;

		await EmojiSearchAdapter.preload();
		if (sequence !== EmojiPicker.#openSequence)
		{
			return;
		}

		EmojiPicker.#pendingElement = null;
		EmojiPicker.#show(options, EmojiSearchAdapter.start());
	}

	static close(): void
	{
		EmojiPicker.#openSequence++;
		EmojiPicker.#pendingElement = null;
		EmojiPicker.#popup?.close();
		EmojiPicker.#destroy();
	}

	// Whichever opener showed the window, a page can take it as a layer of its own (the back press).
	static subscribe(listener: (open: boolean) => void): () => void
	{
		EmojiPicker.#listeners.add(listener);

		return () => {
			EmojiPicker.#listeners.delete(listener);
		};
	}

	// True while the window is shown for the element or still waits for the extension to load.
	static isOpenFor(element: HTMLElement): boolean
	{
		if (!(element instanceof HTMLElement))
		{
			return false;
		}

		return EmojiPicker.#pendingElement === element
			|| (EmojiPicker.#popup !== null && EmojiPicker.#options?.bindElement === element)
		;
	}

	static #show(options: EmojiPickerOptions, searchAvailable: boolean): void
	{
		const { bindElement, current, ariaLabel, onSelect, onRemove } = options;
		const mount = Tag.render`<div class="note-emoji-picker-popup__mount"></div>`;
		EmojiPicker.#options = options;

		// Mounted before the popup is shown, so the window appears already complete.
		EmojiPicker.#app = BitrixVue.createApp(EmojiPickerPanel, {
			searchAvailable,
			current: Type.isStringFilled(current) ? current : null,
			mobile: isMobileLayout(),
			onSelect: (emoji: string) => {
				EmojiPicker.close();
				onSelect?.(emoji);
			},
			onRemove: () => {
				EmojiPicker.close();
				onRemove?.();
			},
		});
		EmojiPicker.#panel = EmojiPicker.#app.mount(mount);

		const popup = new Popup({
			bindElement,
			content: mount,
			className: POPUP_CLASS,
			designSystemContext: NoteThemeContext.getDesignSystemContext(),
			ariaLabel: Type.isStringFilled(ariaLabel) ? ariaLabel : (Loc.getMessage('NOTE_EMOJI_PICKER_LIST_ARIA') ?? ''),
			padding: 0,
			contentPadding: 0,
			borderRadius: '18px',
			contentBorderRadius: '18px',
			background: 'var(--ui-color-bg-content-primary)',
			contentBackground: 'transparent',
			offsetTop: 4,
			angle: false,
			autoHide: true,
			// A click on the opener toggles the window itself; letting autoHide close it first would reopen it.
			autoHideHandler: (event: MouseEvent): boolean => {
				const target = event.target;

				return !bindElement.contains(target) && !popup.getPopupContainer().contains(target);
			},
			closeByEsc: true,
			cacheable: false,
			// Initial focus is placed by the panel: the search field, or the grid on a phone.
			focusTrap: Popup.shouldUseFocusTrapByDefault() ? { initialFocus: false } : undefined,
			events: {
				onPopupClose: () => EmojiPicker.#destroy(),
			},
		});
		EmojiPicker.#popup = popup;

		Dom.attr(bindElement, 'aria-expanded', 'true');
		popup.show();
		EmojiPicker.#notify(true);
		EmojiPicker.#panel.revealCurrent();
		EmojiPicker.#panel.focusInitial();
		// A frame later, so the scroll the opening itself may cause does not close the window.
		EmojiPicker.#scrollFrame = requestAnimationFrame(() => {
			EmojiPicker.#scrollFrame = 0;
			document.addEventListener('scroll', EmojiPicker.#onPageScroll, { capture: true, passive: true });
		});
	}

	// The window stays where it was opened, so a scroll of the page around it closes it;
	// the scroll of its own grid does not.
	static #onPageScroll(event: Event): void
	{
		const popup = EmojiPicker.#popup;
		if (popup && !popup.getPopupContainer().contains(event.target))
		{
			EmojiPicker.close();
		}
	}

	static #destroy(): void
	{
		const options = EmojiPicker.#options;
		const popup = EmojiPicker.#popup;
		if (!options || !popup)
		{
			return;
		}

		EmojiPicker.#options = null;
		EmojiPicker.#popup = null;
		cancelAnimationFrame(EmojiPicker.#scrollFrame);
		EmojiPicker.#scrollFrame = 0;
		document.removeEventListener('scroll', EmojiPicker.#onPageScroll, { capture: true });
		const focusWasInside = popup.getPopupContainer().contains(document.activeElement);

		EmojiPicker.#app?.unmount();
		EmojiPicker.#app = null;
		EmojiPicker.#panel = null;
		popup.destroy();

		const { bindElement, onClose } = options;
		Dom.attr(bindElement, 'aria-expanded', 'false');
		if (focusWasInside && document.contains(bindElement))
		{
			bindElement.focus({ preventScroll: true });
		}

		onClose?.();
		EmojiPicker.#notify(false);
	}

	static #notify(open: boolean): void
	{
		EmojiPicker.#listeners.forEach((listener: Function) => listener(open));
	}
}
