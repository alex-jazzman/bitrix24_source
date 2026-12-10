import { Dom, Tag, Text, Type } from 'main.core';
import { MenuManager } from 'main.popup';
import { NoteThemeContext } from 'note.ui.theme-context';

const POPUP_CLASS = 'note-action-menu';
const COMPACT_MODIFIER = '--compact';

export class ActionMenuService
{
	#menu: Object | null = null;
	#openKey: string = '';
	#onClose: Function | null = null;
	#bindElement: HTMLElement | null = null;
	#popupClass: string;
	#additionalClassName: string;
	#compact: boolean;

	constructor(options: Object = {})
	{
		this.#popupClass = Type.isStringFilled(options?.popupClass) ? options.popupClass : POPUP_CLASS;
		this.#additionalClassName = Type.isStringFilled(options?.additionalClassName)
			? options.additionalClassName
			: ''
		;
		// A denser look for menus opened from small controls: smaller type, tighter rows and icons.
		this.#compact = options?.compact === true;
	}

	destroy(): void
	{
		this.#openKey = '';
		this.#releaseBindElement();

		if (this.#menu)
		{
			this.#menu.destroy();
			this.#menu = null;
		}

		this.#notifyClose();
	}

	isOpen(): boolean
	{
		return this.#menu !== null;
	}

	close(): void
	{
		this.#menu?.close();
	}

	open(items: Array<Object>, bindElement: HTMLElement, options: Object = {}): void
	{
		if (!Array.isArray(items) || items.length === 0 || !bindElement)
		{
			return;
		}

		const key = Type.isStringFilled(options?.key) ? String(options.key) : '';

		if (key !== '' && this.#openKey === key)
		{
			this.destroy();

			return;
		}

		this.destroy();
		this.#openKey = key;
		this.#onClose = Type.isFunction(options?.onClose) ? options.onClose : null;

		// The element the menu hangs on is a menu button: it says so, and it says whether the menu is
		// open right now.
		this.#bindElement = bindElement;
		Dom.attr(bindElement, { 'aria-haspopup': 'menu', 'aria-expanded': 'true' });

		const popupClass = Type.isStringFilled(options?.popupClass) ? options.popupClass : this.#popupClass;
		const additionalClassName = Type.isStringFilled(options?.additionalClassName)
			? options.additionalClassName
			: this.#additionalClassName
		;
		const menuId = `${popupClass}-${Text.getRandom()}`;
		const menuItems = items.map((item, index) => (
			this.#isSeparator(item)
				? this.#prepareSeparator(item)
				: this.#prepareItem(item, popupClass, `${menuId}-${index}`)
		));
		const targetContainer = options?.targetContainer ?? document.body;
		const className = [popupClass, additionalClassName, this.#compact ? COMPACT_MODIFIER : '']
			.filter((name) => name !== '')
			.join(' ')
		;
		const menuOptions = {
			// Outside the compatible mode the popup hears a click in the capture phase, so a click on a control
			// that stops its propagation (a chevron of a row) closes the menu too.
			compatibleMode: false,
			autoHide: true,
			closeByEsc: true,
			cacheable: false,
			offsetTop: Type.isNumber(options?.offsetTop) ? options.offsetTop : 9,
			className,
			targetContainer,
			designSystemContext: NoteThemeContext.getDesignSystemContext(),
			events: {
				onPopupClose: () => {
					this.#openKey = '';
					this.#menu = null;
					this.#releaseBindElement();
					this.#notifyClose();
				},
			},
		};

		// Only when asked for: without the option main.popup decides on the trap by the portal setting.
		if (Type.isBoolean(options?.focusTrap) || Type.isPlainObject(options?.focusTrap))
		{
			menuOptions.focusTrap = options.focusTrap;
		}

		if (Type.isStringFilled(options?.ariaLabel))
		{
			menuOptions.ariaLabel = options.ariaLabel;
		}

		this.#menu = MenuManager.create(menuId, bindElement, menuItems, menuOptions);

		this.#menu?.show();
		this.#applyToggleAttributes(items, menuId);
		this.#applyCurrentAttributes(items, menuId);
		this.#mountCustomItems(items, menuId);
	}

	// A custom item (`element`) brings its own content - a row of buttons - and, through `onMount`, takes the row
	// of the menu it stands in once it exists: to say its role and to pass the focus on to its own controls.
	#mountCustomItems(items: Array<Object>, menuId: string): void
	{
		items.forEach((item, index) => {
			if (!(item?.element instanceof HTMLElement) || !Type.isFunction(item?.onMount))
			{
				return;
			}

			const container = this.#menu?.getMenuItem(`${menuId}-${index}`)?.getLayout()?.item;
			if (container)
			{
				item.onMount(container);
			}
		});
	}

	#releaseBindElement(): void
	{
		if (this.#bindElement)
		{
			Dom.attr(this.#bindElement, 'aria-expanded', 'false');
			this.#bindElement = null;
		}
	}

	// Every way out of the menu reports once: `onPopupClose` covers Esc and a click outside, while
	// `destroy()` covers an item taken and the opener pressed again - popup destruction is silent.
	#notifyClose(): void
	{
		const onClose = this.#onClose;
		this.#onClose = null;
		onClose?.();
	}

	// A section break, not an item: main.popup renders it as an aria-hidden, non-focusable
	// <span class="popup-window-delimiter"> and skips every item attribute for it.
	#isSeparator(item: Object): boolean
	{
		return item?.separator === true;
	}

	// A break with a text is the caption of the section that follows: main.popup draws it as a
	// non-focusable, aria-hidden line of text.
	#prepareSeparator(item: Object): Object
	{
		if (!Type.isStringFilled(item?.text))
		{
			return { delimiter: true };
		}

		return {
			delimiter: true,
			text: String(item.text),
			className: Type.isStringFilled(item?.className) ? String(item.className) : '',
		};
	}

	// main.popup stamps role="menuitem" on every item after our own attrs are applied, so a
	// toggle item gets its checkbox semantics here, once the layout exists.
	// Separators keep their slot in the index so the ids stay aligned with the source list.
	#applyToggleAttributes(items: Array<Object>, menuId: string): void
	{
		items.forEach((item, index) => {
			if (!Type.isBoolean(item?.isSelected))
			{
				return;
			}

			const container = this.#menu?.getMenuItem(`${menuId}-${index}`)?.getLayout()?.item;
			if (!container)
			{
				return;
			}

			container.setAttribute('role', 'menuitemcheckbox');
			container.setAttribute('aria-checked', item.isSelected ? 'true' : 'false');
		});
	}

	#applyCurrentAttributes(items: Array<Object>, menuId: string): void
	{
		items.forEach((item, index) => {
			if (item?.current !== true)
			{
				return;
			}

			this.#menu?.getMenuItem(`${menuId}-${index}`)?.getLayout()?.item?.setAttribute('aria-current', 'location');
		});
	}

	#prepareItem(item: Object, popupClass: string, id: string): Object
	{
		const text = String(item?.text ?? '');
		const iconModifier = String(item?.iconModifier ?? '');
		const iconColor = Type.isStringFilled(item?.iconColor) ? String(item.iconColor) : '';
		const iconElement = item?.iconElement instanceof HTMLElement ? item.iconElement : null;
		const danger = Boolean(item?.danger);
		const onClick = Type.isFunction(item?.onClick) ? item.onClick : () => {};
		const testId = Type.isStringFilled(item?.testId) ? String(item.testId) : '';
		const title = Type.isStringFilled(item?.title) ? String(item.title) : '';
		// The very presence of the flag turns the item into a toggle; its value is the state.
		const isSelected = Type.isBoolean(item?.isSelected) ? item.isSelected : null;

		const baseClass = `${popupClass}-item`;
		const row = item?.element instanceof HTMLElement
			? item.element
			: this.#renderItem(text, iconModifier, iconColor, iconElement, popupClass, testId, isSelected)
		;
		const className = [
			baseClass,
			danger ? `${baseClass}--danger` : '',
			...this.#applyLevel(item, row, popupClass),
		].filter((name) => name !== '').join(' ');

		return {
			id,
			title,
			html: row,
			className,
			onclick: () => {
				this.destroy();
				onClick();
			},
		};
	}

	// A section of a list: the row is shifted by its depth, and the current one carries its label on the right.
	// Returns the modifiers of the item.
	#applyLevel(item: Object, row: HTMLElement, popupClass: string): Array<string>
	{
		const modifiers = [];
		const baseClass = `${popupClass}-item`;

		if (Type.isNumber(item?.depth) && item.depth >= 0)
		{
			Dom.style(row, '--note-action-menu-depth', String(Math.floor(item.depth)));
			modifiers.push(`${baseClass}--level`);
		}

		if (item?.current === true)
		{
			// The state is said by aria-current, the label repeats it for the eye only.
			Dom.append(Dom.create('span', {
				props: { className: `${popupClass}-current` },
				attrs: { 'aria-hidden': 'true' },
				text: String(item?.currentLabel ?? ''),
			}), row);
			modifiers.push(`${baseClass}--current`);
		}

		return modifiers;
	}

	#renderItem(
		text: string,
		iconModifier: string,
		iconColor: string,
		iconElement: HTMLElement | null,
		popupClass: string,
		testId: string,
		isSelected: boolean | null,
	): HTMLElement
	{
		// The label is a name the user typed as often as a phrase: it goes in as text, never as markup.
		const textNode = Dom.create('span', {
			props: { className: `${popupClass}-text` },
			text: String(text || ''),
		});
		const iconNode = isSelected === null
			? (iconElement ?? this.#renderIconSetIcon(iconModifier, iconColor, popupClass))
			: this.#renderCheck(isSelected, popupClass)
		;
		// Identity for tests: an item is otherwise reachable only by its icon modifier
		// or its localised label, both of which drift.
		const row = Tag.render`
			<span class="${popupClass}-row">
				${textNode}
				${iconNode}
			</span>
		`;

		if (testId !== '')
		{
			row.dataset.testid = testId;
		}

		return row;
	}

	// An unchecked toggle keeps the slot: the label must not shift when the state flips.
	#renderCheck(isSelected: boolean, popupClass: string): HTMLElement
	{
		const checkClass = `${popupClass}-check`;

		if (!isSelected)
		{
			return Tag.render`<span class="${checkClass}" aria-hidden="true"></span>`;
		}

		return Tag.render`
			<span class="${checkClass}" aria-hidden="true">
				<span class="ui-icon-set --check-l"></span>
			</span>
		`;
	}

	#renderIconSetIcon(iconModifier: string, iconColor: string, popupClass: string): HTMLElement
	{
		const iconClass = iconModifier ? `ui-icon-set --${iconModifier} ${popupClass}-icon` : '';
		const iconStyle = iconColor ? `--ui-icon-set__icon-color: ${iconColor};` : '';

		return Tag.render`<span class="${iconClass}" style="${iconStyle}" aria-hidden="true"></span>`;
	}
}
