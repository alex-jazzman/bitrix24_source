import { Loc, Runtime } from 'main.core';
import { $getRoot, $getSelection, $isRangeSelection, type BaseSelection } from 'ui.lexical.core';
import { type Menu, type MenuItemOptions, type MenuOptions } from 'ui.system.menu';

import { isApplePlatform } from '../../helpers/platform-shortcut';
import { RememberedSelection } from '../../helpers/remembered-selection';
import { returnFocusToEditor } from '../../helpers/return-focus-to-editor';
import { type TextEditor } from '../../text-editor';
import { type Button } from '../../toolbar/button';

import { type HeadingLevel } from './heading-plugin';

export type HeadingMenuLevel = HeadingLevel | 'paragraph';

export type HeadingSelectionSummary = {
	/** the level every block of the selection shares, null for a mix or another kind of block */
	level: HeadingMenuLevel | null,
	/** whether the blocks of the selection may not change their type at all */
	disabled: boolean,
};

// the plugin hands its own logic in: importing it from here would make the two modules import each other
export type HeadingMenuOptions = {
	editor: TextEditor,
	button: Button,
	levels: HeadingLevel[],
	$describeSelection: (selection: BaseSelection | null) => HeadingSelectionSummary,
	getIcon: (level: HeadingMenuLevel) => string,
	format: (level: HeadingMenuLevel) => void,
};

type MenuClass = new (options: MenuOptions) => Menu;

// aria-keyshortcuts names keys by their KeyboardEvent.key values, not by the symbols of a caption
function getAriaKeyShortcuts(level: HeadingLevel): string
{
	const digit = level.slice(1);

	return isApplePlatform() ? `Control+Alt+${digit}` : `Alt+Shift+${digit}`;
}

/**
 * The menu of the heading toolbar button: plain text and the levels the editor may create.
 */
export class HeadingMenu
{
	#editor: TextEditor;
	#button: Button;
	#levels: HeadingLevel[];
	#describeSelection: HeadingMenuOptions['$describeSelection'];
	#getIcon: HeadingMenuOptions['getIcon'];
	#format: HeadingMenuOptions['format'];
	#menu: Menu | null = null;
	#selection: RememberedSelection = new RememberedSelection();
	// an open asked for while the extension of the menu is still loading
	#openPending: boolean = false;
	#destroyed: boolean = false;

	constructor(options: HeadingMenuOptions)
	{
		this.#editor = options.editor;
		this.#button = options.button;
		this.#levels = options.levels;
		this.#describeSelection = options.$describeSelection;
		this.#getIcon = options.getIcon;
		this.#format = options.format;
	}

	isShown(): boolean
	{
		return this.#menu?.getPopup()?.isShown() === true;
	}

	/**
	 * @param keepPending an open still waiting for the menu extension happens anyway: a resize of the
	 *   editor, for one, moves the button, but the menu opens where the button is by then
	 */
	close(keepPending: boolean = false): void
	{
		if (!keepPending)
		{
			this.#openPending = false;
		}

		this.#menu?.close();
	}

	toggle(): void
	{
		if (this.isShown() || this.#openPending)
		{
			this.close();
		}
		else
		{
			this.show();
		}
	}

	/**
	 * The menu extension is loaded on the first open rather than with the editor: HeadingPlugin is
	 * optional, and ui.system.menu with its dependencies would otherwise come with every page that
	 * holds an editor. A loaded extension resolves at once, a failed load is tried again next time.
	 */
	show(): void
	{
		if (this.#menu !== null)
		{
			this.#open(this.#menu);

			return;
		}

		if (this.#openPending)
		{
			return;
		}

		this.#openPending = true;
		(Runtime.loadExtension('ui.system.menu') as unknown as Promise<{ Menu: MenuClass }>)
			.then(({ Menu: LoadedMenu }): void => {
				if (!this.#openPending || this.#destroyed)
				{
					return;
				}

				this.#openPending = false;
				this.#menu = this.#createMenu(LoadedMenu);
				this.#open(this.#menu);
			})
			.catch((error: Error): void => {
				this.#openPending = false;
				console.error('TextEditor: HeadingMenu: ui.system.menu failed to load', error);
			})
		;
	}

	destroy(): void
	{
		this.#destroyed = true;
		this.#openPending = false;
		this.#menu?.destroy();
		this.#menu = null;
		this.#selection.forget();
	}

	#open(menu: Menu): void
	{
		menu.updateItems(this.#createItems(this.#readSelection()));
		menu.show(this.#button.getContainer());
	}

	#readSelection(): HeadingSelectionSummary
	{
		return this.#editor.getEditorState().read((): HeadingSelectionSummary => {
			const selection = $getSelection();
			if ($isRangeSelection(selection))
			{
				this.#selection.remember(selection);
			}
			else
			{
				this.#selection.forget();
			}

			return this.#describeSelection(selection);
		});
	}

	#createMenu(LoadedMenu: MenuClass): Menu
	{
		const button = this.#button.getContainer();

		return new LoadedMenu({
			ariaLabel: Loc.getMessage('TEXT_EDITOR_HEADING_MENU_ARIA') ?? '',
			items: [],
			autoHideHandler: (event: MouseEvent): boolean => {
				// a click on the button toggles the menu itself and must not reopen it right after the autohide
				const target = event.target as Node;

				return !button.contains(target) && !this.#menu?.getPopupContainer().contains(target);
			},
			events: {
				// stamped before the menu takes the focus, so the item is announced with its shortcut
				onBeforeShow: (): void => {
					this.#stampKeyShortcuts();
				},
			},
		} as unknown as MenuOptions);
	}

	#createItems(summary: HeadingSelectionSummary): MenuItemOptions[]
	{
		const levels: HeadingMenuLevel[] = ['paragraph', ...this.#levels];

		return levels.map((level: HeadingMenuLevel): MenuItemOptions => {
			const title = level === 'paragraph'
				? Loc.getMessage('TEXT_EDITOR_HEADING_PARAGRAPH')
				: Loc.getMessage('TEXT_EDITOR_HEADING_LEVEL', { '#level#': level.slice(1) });

			return {
				id: level,
				dataset: { testid: `ui-text-editor-heading-menu-${level}`, headingLevel: level },
				title: title ?? '',
				icon: this.#getIcon(level),
				isSelected: summary.level === level,
				disabled: summary.disabled,
				onClick: (): void => {
					this.#choose(level, summary.disabled);
				},
			} as unknown as MenuItemOptions;
		});
	}

	#stampKeyShortcuts(): void
	{
		const items = this.#menu?.getPopupContainer().querySelectorAll<HTMLElement>('[data-heading-level]') ?? [];
		items.forEach((item: HTMLElement): void => {
			const level = item.dataset.headingLevel as HeadingMenuLevel;
			if (level !== 'paragraph')
			{
				item.setAttribute('aria-keyshortcuts', getAriaKeyShortcuts(level));
			}
		});
	}

	#choose(level: HeadingMenuLevel, disabled: boolean): void
	{
		// an unavailable item stays operable for the menu, but changes nothing in the document;
		// the editor may also have turned read-only since the items were built
		if (disabled || !this.#editor.isEditable())
		{
			return;
		}

		// focused before the menu closes, so the menu leaves the focus in the text instead of on the button
		returnFocusToEditor(this.#editor);
		let focusAfterwards = false;
		this.#editor.update(
			(): void => {
				this.#selection.restore();
				// an editor that has not been focused yet: the caret goes to the start, as a format button puts it
				if ($getSelection() === null)
				{
					$getRoot().selectStart();
					focusAfterwards = true;
				}

				this.#format(level);
			},
			{
				onUpdate: (): void => {
					if (focusAfterwards)
					{
						this.#editor.focus();
					}
				},
			},
		);
	}
}
