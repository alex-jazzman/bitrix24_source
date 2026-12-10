import { Type, Tag, Dom, Event } from 'main.core';
import { Icon, Outline } from 'ui.icon-set.api.core';

import { ChipDesign, ChipSize, IMAGE_STACK_LIMIT } from './const';
import { type ChipImage } from './types';

import './chip.css';

export type ChipClickHandler = (event: MouseEvent | KeyboardEvent) => void;
export type ChipClearHandler = (event: MouseEvent) => void;

export type ChipOptions = {
	size?: string;
	design?: string;
	icon?: string;
	iconColor?: string;
	iconBackground?: string;
	image?: ChipImage;
	images?: ChipImage[];
	text?: string | number | null;
	rounded?: boolean;
	collapsed?: boolean;
	withClear?: boolean;
	dropdown?: boolean;
	dropdownActive?: boolean;
	lock?: boolean;
	compact?: boolean;
	trimmable?: boolean;
	onClick?: ChipClickHandler | null;
	onClear?: ChipClearHandler | null;
};

export class Chip
{
	static #instances: WeakMap<HTMLElement, Chip> = new WeakMap();

	#size: string;
	#design: string;
	#icon: string | null = null;
	#iconColor: string | null = null;
	#iconBackground: string | null = null;
	#image: ChipImage | null = null;
	#images: ChipImage[] = [];
	#text: string;
	#rounded: boolean;
	#collapsed: boolean;
	#withClear: boolean;
	#dropdown: boolean;
	#dropdownActive: boolean;
	#lock: boolean;
	#compact: boolean;
	#trimmable: boolean;
	#onClick: ChipClickHandler | null = null;
	#onClear: ChipClearHandler | null = null;

	#wrapper: HTMLElement | null = null;
	#iconElement: HTMLElement | null = null;
	#dropdownIconElement: HTMLElement | null = null;
	#iconInstance: Icon | null = null;

	constructor(options: ChipOptions = {})
	{
		this.#size = options.size ?? ChipSize.Lg;
		this.#design = options.design ?? ChipDesign.Outline;
		this.#icon = options.icon ?? null;
		this.#iconColor = options.iconColor ?? null;
		this.#iconBackground = options.iconBackground ?? null;
		this.#image = options.image ?? null;
		this.#images = options.images ?? [];
		this.#text = Chip.#normalizeText(options.text);
		this.#rounded = options.rounded === true;
		this.#collapsed = options.collapsed === true;
		this.#withClear = options.withClear === true;
		this.#dropdown = options.dropdown === true;
		this.#dropdownActive = options.dropdownActive === true;
		this.#lock = options.lock === true;
		this.#compact = options.compact ?? true;
		this.#trimmable = options.trimmable === true;
		this.#onClick = options.onClick ?? null;
		this.#onClear = options.onClear ?? null;
	}

	static #normalizeText(text: string | number | null | undefined): string
	{
		return Type.isNil(text) ? '' : String(text);
	}

	static getByNode(node: HTMLElement): Chip | null
	{
		if (!Type.isDomNode(node))
		{
			return null;
		}

		const chipNode = node.closest<HTMLElement>('.ui-chip');

		return chipNode ? (Chip.#instances.get(chipNode) ?? null) : null;
	}

	render(): HTMLElement
	{
		if (this.#wrapper)
		{
			return this.#wrapper;
		}

		const wrapper: HTMLElement = Tag.render`
			<div class="ui-chip ${this.#getModifierClasses()}">
				${this.#renderIcon()}
				${this.#renderText()}
				${this.#renderDropdownIcon()}
				${this.#renderClearIcon()}
				${this.#renderLock()}
			</div>
		`;
		this.#wrapper = wrapper;

		Dom.attr(wrapper, 'tabindex', '0');

		Chip.#instances.set(wrapper, this);

		this.#bindEvents();

		return wrapper;
	}

	#getModifierClasses(): string
	{
		const classes = [`--${this.#design}`, `--${this.#size}`];

		if (this.#rounded)
		{
			classes.push('--rounded');
		}

		if (this.#collapsed)
		{
			classes.push('--collapsed');
		}

		if (this.#compact)
		{
			classes.push('--compact');
		}

		if (this.#trimmable)
		{
			classes.push('--trimmable');
		}

		if (this.#withClear || this.#dropdown)
		{
			classes.push('--with-right-icon');
		}

		if (this.#text.length === 0)
		{
			classes.push('--no-text');
		}

		return classes.join(' ');
	}

	#renderIcon(): HTMLElement | null
	{
		if (this.#images.length > 0)
		{
			const stack: HTMLElement = Tag.render`<div class="ui-chip-icon-stack"></div>`;

			this.#images.slice(0, IMAGE_STACK_LIMIT).forEach((image: ChipImage) => {
				Dom.append(this.#renderImage(image), stack);
			});
			this.#iconElement = stack;

			return stack;
		}

		if (this.#image)
		{
			const imageElement = this.#renderImage(this.#image);
			this.#iconElement = imageElement;

			return imageElement;
		}

		if (this.#icon)
		{
			const iconElement: HTMLElement = Tag.render`<div class="ui-chip-icon"></div>`;
			this.#iconElement = iconElement;

			if (this.#iconBackground)
			{
				Dom.addClass(iconElement, '--with-background');
				Dom.style(iconElement, '--icon-background', this.#iconBackground);
			}

			const iconInstance = new Icon({
				icon: this.#icon,
				color: this.#iconColor || undefined,
			});
			this.#iconInstance = iconInstance;

			iconInstance.renderTo(iconElement);

			return iconElement;
		}

		return null;
	}

	#renderImage(image: ChipImage): HTMLElement
	{
		return Tag.render`
			<img class="ui-chip-icon --image" src="${image.src}" alt="${image.alt || ''}">
		`;
	}

	#renderText(): HTMLElement
	{
		const textElement: HTMLElement = Tag.render`<div class="ui-chip-text"></div>`;
		textElement.textContent = this.#text;

		return textElement;
	}

	#renderDropdownIcon(): HTMLElement | null
	{
		if (this.#dropdown)
		{
			const element: HTMLElement = Tag.render`<div class="ui-chip-right-icon ui-chip-dropdown-icon"></div>`;
			this.#dropdownIconElement = element;

			const instance = new Icon({
				icon: Outline.CHEVRON_DOWN_M,
			});

			instance.renderTo(element);

			this.#updateDropdownStyle();

			return element;
		}

		return null;
	}

	#renderClearIcon(): HTMLElement | null
	{
		if (this.#withClear)
		{
			const element: HTMLElement = Tag.render`<div class="ui-chip-right-icon ui-chip-clear-icon"></div>`;

			const instance = new Icon({
				icon: Outline.CROSS_M,
			});

			instance.renderTo(element);

			return element;
		}

		return null;
	}

	#renderLock(): HTMLElement | null
	{
		if (this.#lock)
		{
			const element: HTMLElement = Tag.render`<div class="ui-chip-lock"></div>`;

			const instance = new Icon({
				icon: Outline.LOCK_M,
			});

			instance.renderTo(element);

			return element;
		}

		return null;
	}

	#bindEvents(): void
	{
		if (this.#wrapper)
		{
			Event.bind(this.#wrapper, 'click', this.#handleClick.bind(this));
			Event.bind(this.#wrapper, 'keydown', this.#handleKeydown.bind(this));

			this.#bindClearEvent();
		}
	}

	#bindClearEvent(): void
	{
		if (this.#withClear && this.#wrapper)
		{
			const clearIcon = this.#wrapper.querySelector<HTMLElement>('.ui-chip-clear-icon');
			if (clearIcon)
			{
				Event.bind(clearIcon, 'click', this.#handleClear.bind(this));
			}
		}
	}

	#unbindClearEvent(): void
	{
		if (this.#wrapper)
		{
			const clearIcon = this.#wrapper.querySelector<HTMLElement>('.ui-chip-clear-icon');
			if (clearIcon)
			{
				Event.unbindAll(clearIcon);
			}
		}
	}

	#handleClick(event: MouseEvent): void
	{
		if (Type.isFunction(this.#onClick))
		{
			this.#onClick(event);
		}
	}

	#handleKeydown(event: KeyboardEvent): void
	{
		if (event.key === 'Enter' && !(event.ctrlKey || event.metaKey) && Type.isFunction(this.#onClick))
		{
			this.#onClick(event);
		}
	}

	#handleClear(event: MouseEvent): void
	{
		event.stopPropagation();

		if (Type.isFunction(this.#onClear))
		{
			this.#onClear(event);
		}
	}

	#updateClasses(): void
	{
		if (!this.#wrapper)
		{
			return;
		}

		this.#wrapper.className = `ui-chip ${this.#getModifierClasses()}`;
	}

	getWrapper(): HTMLElement | null
	{
		return this.#wrapper;
	}

	setSize(size: string): void
	{
		this.#size = size;
		this.#updateClasses();
	}

	getSize(): string
	{
		return this.#size;
	}

	setDesign(design: string): void
	{
		this.#design = design;
		this.#updateClasses();
	}

	getDesign(): string
	{
		return this.#design;
	}

	setIcon(icon: string | null): void
	{
		this.#icon = icon;
		this.#updateIcon();
	}

	getIcon(): string | null
	{
		return this.#icon;
	}

	setIconColor(color: string | null): void
	{
		this.#iconColor = color;
		if (this.#iconInstance)
		{
			this.#iconInstance.setColor(color ?? '');
		}
	}

	getIconColor(): string | null
	{
		return this.#iconColor;
	}

	setIconBackground(background: string | null): void
	{
		this.#iconBackground = background;
		this.#updateIcon();
	}

	getIconBackground(): string | null
	{
		return this.#iconBackground;
	}

	setImage(image: ChipImage | null): void
	{
		this.#image = image;
		this.#updateIcon();
	}

	getImage(): ChipImage | null
	{
		return this.#image;
	}

	setImages(images: ChipImage[]): void
	{
		this.#images = images ?? [];
		this.#updateIcon();
	}

	getImages(): ChipImage[]
	{
		return this.#images;
	}

	setText(text: string | number | null | undefined): void
	{
		this.#text = Chip.#normalizeText(text);

		if (this.#wrapper)
		{
			const textElement = this.#wrapper.querySelector<HTMLElement>('.ui-chip-text');
			if (textElement)
			{
				textElement.textContent = this.#text;
			}

			this.#updateClasses();
		}
	}

	getText(): string
	{
		return this.#text;
	}

	setRounded(rounded: boolean): void
	{
		this.#rounded = rounded === true;
		this.#updateClasses();
	}

	isRounded(): boolean
	{
		return this.#rounded;
	}

	setCollapsed(collapsed: boolean): void
	{
		this.#collapsed = collapsed === true;
		this.#updateClasses();
	}

	isCollapsed(): boolean
	{
		return this.#collapsed;
	}

	setWithClear(withClear: boolean): void
	{
		this.#withClear = withClear === true;
		this.#updateClearIcon();
		this.#updateClasses();
	}

	isWithClear(): boolean
	{
		return this.#withClear;
	}

	setDropdown(dropdown: boolean): void
	{
		this.#dropdown = dropdown === true;
		this.#updateDropdownIcon();
		this.#updateClasses();
	}

	isDropdown(): boolean
	{
		return this.#dropdown;
	}

	setDropdownActive(active: boolean): void
	{
		this.#dropdownActive = active === true;
		this.#updateDropdownStyle();
	}

	isDropdownActive(): boolean
	{
		return this.#dropdownActive;
	}

	setLock(lock: boolean): void
	{
		this.#lock = lock === true;
		this.#updateLock();
		this.#updateClasses();
	}

	isLock(): boolean
	{
		return this.#lock;
	}

	setCompact(compact: boolean = true): void
	{
		this.#compact = compact;
		this.#updateClasses();
	}

	isCompact(): boolean
	{
		return this.#compact;
	}

	setTrimmable(trimmable: boolean): void
	{
		this.#trimmable = trimmable === true;
		this.#updateClasses();
	}

	isTrimmable(): boolean
	{
		return this.#trimmable;
	}

	setOnClick(callback: ChipClickHandler | null): void
	{
		this.#onClick = callback;
	}

	setOnClear(callback: ChipClearHandler | null): void
	{
		this.#onClear = callback;
	}

	#updateIcon(): void
	{
		if (!this.#wrapper)
		{
			return;
		}

		if (this.#iconElement)
		{
			Dom.remove(this.#iconElement);
		}

		this.#iconInstance = null;
		this.#iconElement = null;

		const newIcon = this.#renderIcon();
		if (newIcon)
		{
			const textElement = this.#wrapper.querySelector<HTMLElement>('.ui-chip-text');
			if (textElement)
			{
				Dom.insertBefore(newIcon, textElement);
			}
			else
			{
				this.#wrapper.prepend(newIcon);
			}
		}

		this.#updateClasses();
	}

	#updateDropdownIcon(): void
	{
		if (!this.#wrapper)
		{
			return;
		}

		const oldDropdownIcon = this.#wrapper.querySelector<HTMLElement>('.ui-chip-dropdown-icon');
		if (oldDropdownIcon)
		{
			Dom.remove(oldDropdownIcon);
		}

		this.#dropdownIconElement = null;

		const newDropdownIcon = this.#renderDropdownIcon();
		if (newDropdownIcon)
		{
			// Вставляем перед clear иконкой, если она есть, или перед замком
			const clearIcon = this.#wrapper.querySelector<HTMLElement>('.ui-chip-clear-icon');
			const lockElement = this.#wrapper.querySelector<HTMLElement>('.ui-chip-lock');

			if (clearIcon)
			{
				Dom.insertBefore(newDropdownIcon, clearIcon);
			}
			else if (lockElement)
			{
				Dom.insertBefore(newDropdownIcon, lockElement);
			}
			else
			{
				this.#wrapper.append(newDropdownIcon);
			}
		}
	}

	#updateClearIcon(): void
	{
		if (!this.#wrapper)
		{
			return;
		}

		const oldClearIcon = this.#wrapper.querySelector<HTMLElement>('.ui-chip-clear-icon');
		if (oldClearIcon)
		{
			this.#unbindClearEvent();
			Dom.remove(oldClearIcon);
		}

		const newClearIcon = this.#renderClearIcon();
		if (newClearIcon)
		{
			const lockElement = this.#wrapper.querySelector<HTMLElement>('.ui-chip-lock');
			if (lockElement)
			{
				Dom.insertBefore(newClearIcon, lockElement);
			}
			else
			{
				this.#wrapper.append(newClearIcon);
			}

			this.#bindClearEvent();
		}
	}

	#updateLock(): void
	{
		if (!this.#wrapper)
		{
			return;
		}

		const oldLock = this.#wrapper.querySelector<HTMLElement>('.ui-chip-lock');
		if (oldLock)
		{
			Dom.remove(oldLock);
		}

		const newLock = this.#renderLock();
		if (newLock)
		{
			this.#wrapper.append(newLock);
		}
	}

	#updateDropdownStyle(): void
	{
		if (this.#dropdownIconElement && this.#dropdownActive)
		{
			Dom.style(this.#dropdownIconElement, 'transform', 'rotate(180deg)');
		}
		else if (this.#dropdownIconElement)
		{
			Dom.style(this.#dropdownIconElement, 'transform', '');
		}
	}

	destroy(): void
	{
		if (this.#wrapper)
		{
			Chip.#instances.delete(this.#wrapper);

			Event.unbindAll(this.#wrapper);

			if (this.#withClear)
			{
				const clearIcon = this.#wrapper.querySelector<HTMLElement>('.ui-chip-clear-icon');
				if (clearIcon)
				{
					Event.unbindAll(clearIcon);
				}
			}

			Dom.remove(this.#wrapper);
		}

		this.#iconInstance = null;
		this.#wrapper = null;
		this.#iconElement = null;
		this.#dropdownIconElement = null;
	}
}
