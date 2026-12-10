import 'ui.design-tokens';

import { Dom, Loc, Tag, Type } from 'main.core';

import { AlertColor } from './alert-color';
import { AlertSize } from './alert-size';
import { AlertIcon } from './alert-icon';

export type AlertOptions = {
	text?: string | number | null;
	color?: string | null;
	size?: string | null;
	icon?: string | null;
	customClass?: string | null;
	closeBtn?: boolean;
	animated?: boolean;
	beforeMessageHtml?: HTMLElement | null;
	afterMessageHtml?: HTMLElement | null;
};

type StyleProps = Record<string, string | number | null>;

type AnimatedStyle = 'overflow' | 'height' | 'paddingTop' | 'paddingBottom' | 'marginBottom' | 'opacity';

type LastPlace = {
	parent: WeakRef<Element>;
	previous: WeakRef<Node> | null;
	next: WeakRef<Node> | null;
};

const ANIMATED_STYLES: AnimatedStyle[] = ['overflow', 'height', 'paddingTop', 'paddingBottom', 'marginBottom', 'opacity'];

export class Alert
{
	static Color = AlertColor;
	static Size = AlertSize;
	static Icon = AlertIcon;

	#text: string = '';
	#color: string | null | undefined;
	#size: string | null | undefined;
	#icon: string | null | undefined;
	#closeBtn: boolean;
	#animated: boolean;
	#customClass: string | null | undefined;
	#beforeMessageHtml: HTMLElement | null | undefined;
	#afterMessageHtml: HTMLElement | null | undefined;

	#container: HTMLElement | null = null;
	#textContainer: HTMLElement | null = null;
	#classList: string = '';

	#closeNode: HTMLElement | null = null;
	#isOpeningAnimated: boolean = false;
	#closingTimers: Array<ReturnType<typeof setTimeout>> = [];
	#openingTimers: Array<ReturnType<typeof setTimeout>> = [];
	#savedStyles: Partial<Record<AnimatedStyle, string>> | null = null;
	#lastPlace: LastPlace | null = null;

	constructor(options: AlertOptions = {})
	{
		this.#color = options.color;
		this.#size = options.size;
		this.#icon = options.icon;
		this.#closeBtn = options.closeBtn === true;
		this.#animated = options.animated === true;
		this.#customClass = options.customClass;
		this.#beforeMessageHtml = Type.isElementNode(options.beforeMessageHtml) ? options.beforeMessageHtml : undefined;
		this.#afterMessageHtml = Type.isElementNode(options.afterMessageHtml) ? options.afterMessageHtml : undefined;

		this.setText(options.text);
		this.#setClassList();
	}

	// region COLOR
	setColor(color: string | null | undefined): void
	{
		this.#color = color;
		this.#setClassList();
	}

	getColor(): string | null | undefined
	{
		return this.#color;
	}

	// endregion

	// region SIZE
	setSize(size: string | null | undefined): void
	{
		this.#size = size;
		this.#setClassList();
	}

	getSize(): string | null | undefined
	{
		return this.#size;
	}

	// endregion

	// region ICON
	setIcon(icon: string | null | undefined): void
	{
		this.#icon = icon;
		this.#setClassList();
	}

	getIcon(): string | null | undefined
	{
		return this.#icon;
	}

	// endregion

	// region TEXT
	setText(text: string | number | null | undefined): void
	{
		this.#text = Alert.#normalizeText(text);

		this.getTextContainer().innerHTML = this.#text;
		this.#syncContainer();
	}

	static #normalizeText(text: unknown): string
	{
		if (Type.isString(text))
		{
			return text;
		}

		return Type.isNumber(text) ? String(text) : '';
	}

	getText(): string
	{
		return this.#text;
	}

	getTextContainer(): HTMLElement
	{
		if (!this.#textContainer)
		{
			this.#textContainer = Dom.create('span', {
				props: {
					className: 'ui-alert-message',
				},
			});
		}

		return this.#textContainer;
	}

	// endregion

	// region CLOSE BTN
	setCloseBtn(closeBtn: boolean): void
	{
		this.#closeBtn = closeBtn === true;

		if (this.#closeBtn)
		{
			this.#syncContainer();
		}
		else
		{
			Dom.remove(this.#closeNode);
		}
	}

	getCloseBtn(): HTMLElement | null
	{
		if (!this.#closeBtn)
		{
			return null;
		}

		if (!this.#closeNode)
		{
			this.#closeNode = Dom.create('span', {
				props: { className: 'ui-alert-close-btn' },
				attrs: {
					role: 'button',
					tabindex: '0',
					'aria-label': Loc.getMessage('JS_CORE_WINDOW_CLOSE') ?? '',
				},
				events: {
					click: this.#handleCloseBtnClick.bind(this),
					keydown: this.#handleCloseBtnKeyDown.bind(this),
				},
			});
		}

		return this.#closeNode;
	}

	#handleCloseBtnClick(): void
	{
		if (this.#animated === true)
		{
			this.animateClosing();

			return;
		}

		if (this.#isClosing())
		{
			this.#cancelClosing();
			this.#restoreStyles();
		}

		this.#removeContainer();
	}

	#handleCloseBtnKeyDown(event: Event): void
	{
		const { key } = event as KeyboardEvent;
		if (key === 'Enter' || key === ' ')
		{
			event.preventDefault();
			this.#handleCloseBtnClick();
		}
	}

	// endregion

	// region Custom HTML
	setBeforeMessageHtml(element: HTMLElement): void
	{
		if (!Type.isElementNode(element))
		{
			return;
		}

		this.#replaceMessageNode(this.#beforeMessageHtml, element);
		this.#beforeMessageHtml = element;
		this.#syncContainer();
	}

	getBeforeMessageHtml(): HTMLElement | null | undefined
	{
		return this.#beforeMessageHtml;
	}

	setAfterMessageHtml(element: HTMLElement): void
	{
		if (!Type.isElementNode(element))
		{
			return;
		}

		this.#replaceMessageNode(this.#afterMessageHtml, element);
		this.#afterMessageHtml = element;
		this.#syncContainer();
	}

	#replaceMessageNode(previous: HTMLElement | null | undefined, next: HTMLElement): void
	{
		if (previous && previous !== next && previous.parentNode === this.#textContainer)
		{
			Dom.remove(previous);
		}
	}

	#syncContainer(): void
	{
		if (this.#container)
		{
			this.#getOrCreateContainer();
		}
	}

	getAfterMessageHtml(): HTMLElement | null | undefined
	{
		return this.#afterMessageHtml;
	}

	// endregion

	// region CUSTOM CLASS
	setCustomClass(customClass: string | null | undefined): void
	{
		this.#customClass = customClass;
		this.#setClassList();
	}

	getCustomClass(): string | null | undefined
	{
		return this.#customClass;
	}

	// endregion

	// region CLASS LIST
	#setClassList(): void
	{
		this.#classList = ['ui-alert', this.#color, this.#size, this.#icon, this.#customClass]
			.filter(Boolean)
			.join(' ');

		this.updateClassList();
	}

	updateClassList(): void
	{
		this.#container?.setAttribute('class', this.#classList);
	}

	// endregion

	// region ANIMATION
	#style(props: StyleProps): void
	{
		// Dom.style accepts null values in the object form, its typing does not
		Dom.style(this.#container, props as Record<string, string | number>);
	}

	animateOpening(): void
	{
		this.#cancelClosing();
		this.#saveStyles();
		this.#style({
			overflow: 'hidden',
			height: 0,
			paddingTop: 0,
			paddingBottom: 0,
			marginBottom: 0,
			opacity: 0,
		});

		this.#cancelOpening();
		this.#openingTimers = [
			setTimeout(() => {
				this.#restoreStyles(ANIMATED_STYLES.filter((name) => name !== 'overflow'));
			}, 10),
			// overflow stays hidden until the CSS transition (180ms) ends
			setTimeout(() => {
				this.#openingTimers = [];
				this.#restoreStyles();
			}, 200),
		];
	}

	animateClosing(): void
	{
		this.#cancelOpening();
		this.#cancelClosing();

		if (!this.#container)
		{
			return;
		}

		this.#saveStyles();
		this.#style({
			overflow: 'hidden',
		});

		const alertWrapPos = Dom.getPosition(this.#container);
		this.#style({
			height: `${alertWrapPos.height}px`,
		});

		this.#closingTimers = [
			setTimeout(() => {
				this.#style({
					height: 0,
					paddingTop: 0,
					paddingBottom: 0,
					marginBottom: 0,
					opacity: 0,
				});
			}, 10),
			setTimeout(() => {
				this.#closingTimers = [];
				this.#restoreStyles();
				this.#removeContainer();
			}, 260),
		];
	}

	#cancelOpening(): void
	{
		this.#openingTimers.forEach((timer) => clearTimeout(timer));
		this.#openingTimers = [];
	}

	#isClosing(): boolean
	{
		return this.#closingTimers.length > 0;
	}

	#cancelClosing(): void
	{
		this.#closingTimers.forEach((timer) => clearTimeout(timer));
		this.#closingTimers = [];
	}

	#resumeCancelledClosing(): void
	{
		if (!this.#isClosing())
		{
			return;
		}

		this.#cancelClosing();

		if (this.#animated)
		{
			this.animateOpening();
		}
		else
		{
			this.#restoreStyles();
		}
	}

	// Remembers consumer inline styles once per animation run, so they survive collapsing
	#saveStyles(): void
	{
		const container = this.#container;
		if (!container || this.#savedStyles)
		{
			return;
		}

		// Dom.style reads computed values, only the inline ones have to be restored
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-style
		const inlineStyle = container.style;
		this.#savedStyles = Object.fromEntries(ANIMATED_STYLES.map((name) => [name, inlineStyle[name]]));
	}

	#restoreStyles(names: AnimatedStyle[] = ANIMATED_STYLES): void
	{
		const saved = this.#savedStyles ?? {};
		this.#style(Object.fromEntries(names.map((name) => [name, saved[name] || null])));

		if (names.length === ANIMATED_STYLES.length)
		{
			this.#savedStyles = null;
		}
	}

	// endregion

	show(): void
	{
		const container = this.#container;
		if (container?.isConnected && !this.#isClosing())
		{
			return;
		}

		if (this.#restoreToLastPlace())
		{
			this.#isOpeningAnimated = true;
		}

		this.animateOpening();
	}

	#restoreToLastPlace(): boolean
	{
		const container = this.#container;
		const place = this.#lastPlace;
		const parent = place?.parent.deref();
		if (!container || container.isConnected || !place || !parent?.isConnected)
		{
			return false;
		}

		// Siblings may be text or comment nodes, Dom helpers accept them although typed as HTMLElement
		const next = place.next?.deref() as HTMLElement | undefined;
		const previous = place.previous?.deref() as HTMLElement | undefined;
		if (next?.parentNode === parent)
		{
			Dom.insertBefore(container, next);
		}
		else if (previous?.parentNode === parent)
		{
			Dom.insertAfter(container, previous);
		}
		else if (place.previous === null)
		{
			Dom.prepend(container, parent as HTMLElement);
		}
		else
		{
			Dom.append(container, parent as HTMLElement);
		}

		return true;
	}

	hide(): void
	{
		this.animateClosing();
	}

	getContainer(): HTMLElement
	{
		const container = this.#getOrCreateContainer();

		if (this.#animated === true && !this.#isOpeningAnimated)
		{
			this.#isOpeningAnimated = true;
			this.animateOpening();
		}

		return container;
	}

	#getOrCreateContainer(): HTMLElement
	{
		if (!this.#container)
		{
			this.#container = Tag.render`<div class="${this.#classList}">${this.getTextContainer()}</div>`;
		}

		const container = this.#container as HTMLElement;
		const textContainer = this.getTextContainer();
		const closeNode = this.getCloseBtn();
		const before = this.#beforeMessageHtml;
		const after = this.#afterMessageHtml;

		if (closeNode && closeNode.parentNode !== container)
		{
			Dom.append(closeNode, container);
		}

		if (Type.isElementNode(before) && textContainer.firstChild !== before)
		{
			Dom.prepend(before, textContainer);
		}

		if (Type.isElementNode(after) && textContainer.lastChild !== after)
		{
			Dom.append(after, textContainer);
		}

		return container;
	}

	#removeContainer(): void
	{
		const container = this.#container;
		const parent = container?.parentElement;
		if (container && parent)
		{
			const { previousSibling, nextSibling } = container;
			this.#lastPlace = {
				parent: new WeakRef(parent),
				previous: previousSibling ? new WeakRef(previousSibling) : null,
				next: nextSibling ? new WeakRef(nextSibling) : null,
			};
		}

		Dom.remove(container);
		this.#isOpeningAnimated = false;
	}

	render(): HTMLElement
	{
		return this.getContainer();
	}

	renderTo(node: HTMLElement): HTMLElement | null
	{
		if (!Type.isDomNode(node))
		{
			return null;
		}

		this.#resumeCancelledClosing();
		this.#lastPlace = null;
		if (this.#container && !this.#container.isConnected)
		{
			// The container may have been detached by the consumer, so the next insertion animates again
			this.#isOpeningAnimated = false;
		}

		const container = this.getContainer();
		Dom.append(container, node);

		return container;
	}

	destroy(): void
	{
		this.#cancelOpening();
		this.#cancelClosing();
		this.#removeContainer();
		this.#lastPlace = null;
		this.#savedStyles = null;
		this.#container = null;
		this.#textContainer = null;
		this.#closeNode = null;
		this.#beforeMessageHtml = null;
		this.#afterMessageHtml = null;
		this.#text = '';
	}
}
