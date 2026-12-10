import { Tag, Type, Dom, Event, Text } from 'main.core';
import { Loader } from 'main.loader';
import { Icon, Main } from 'ui.icon-set.api.core';
import 'ui.icon-set.main';

import LabelColor from './label-color';
import LabelSize from './label-size';

export type LabelIconHandlers = Record<string, (event: globalThis.Event) => void>;

export type LabelOptions = {
	text?: string | number | null;
	color?: string | null;
	size?: string | null;
	link?: string | null;
	fill?: boolean;
	customClass?: string | null;
	icon?: LabelIconHandlers | null;
	status?: string | null;
	loader?: Loader;
};

const SAFE_LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);

function isLinkAllowed(link: unknown): boolean
{
	if (!link)
	{
		return false;
	}

	try
	{
		return SAFE_LINK_PROTOCOLS.has(new URL(String(link), window.location.href).protocol);
	}
	catch
	{
		return false;
	}
}

function createContainer(link: unknown, className: string): HTMLElement
{
	return (
		isLinkAllowed(link)
			? Tag.render`<a href="${String(link)}" class="${className}"></a>`
			: Tag.render`<div class="${className}"></div>`
	) as HTMLElement;
}

type LabelNodes = {
	container: HTMLElement | null;
	status: HTMLElement | null;
};

export default class Label
{
	static Color = LabelColor;
	static Size = LabelSize;

	text: string | number | null | undefined;
	color: string | null | undefined;
	size: string | null | undefined;
	link: string | null | undefined;
	fill: boolean;
	customClass: string | null | undefined;
	icon: LabelIconHandlers | null | undefined;
	status: string | null | undefined;
	loader: Loader | null = null;
	classList: string;
	textContainer: HTMLElement | null = null;
	iconNode: HTMLElement | null = null;
	node: LabelNodes;

	constructor(options: LabelOptions)
	{
		this.text = options.text;
		this.color = options.color;
		this.size = options.size;
		this.link = options.link;
		this.icon = options.icon;
		this.fill = Boolean(options.fill);
		this.customClass = options.customClass;
		this.classList = 'ui-label';
		this.status = options.status;
		this.loader = options.loader ?? null;
		this.node = {
			container: null,
			status: null,
		};

		this.setText(this.text);
		this.setClassList();
	}

	// region COLOR
	setColor(color: string | null | undefined): void
	{
		this.color = color;
		this.setClassList();
	}

	getColor(): string | null | undefined
	{
		return this.color;
	}

	// endregion

	// region FILL
	setFill(fill: boolean | undefined): void
	{
		this.fill = Boolean(fill);
		this.setClassList();
	}

	getFill(): boolean
	{
		return this.fill;
	}

	// endregion

	// region SIZE
	setSize(size: string | null | undefined): void
	{
		this.size = size;
		this.setClassList();
	}

	getSize(): string | null | undefined
	{
		return this.size;
	}

	// endregion

	// region LINK
	/**
	 * Switching between a link and a div replaces the container of a mounted label:
	 * listeners bound to the old container are not moved.
	 * A rendered label outside the DOM keeps its tag, so the node returned by render() stays valid.
	 */
	setLink(link: string | null | undefined): void
	{
		this.link = link;

		const container = this.node.container;
		if (!container)
		{
			return;
		}

		const hasLink = isLinkAllowed(link);
		const isAnchor = container.tagName === 'A';
		if (hasLink && isAnchor)
		{
			// Tag.render decodes attribute values, so href matches the one of the initial render
			Dom.attr(container, 'href', Text.decode(String(link)));

			return;
		}

		if (hasLink === isAnchor)
		{
			return;
		}

		if (!container.parentNode)
		{
			if (isAnchor)
			{
				container.removeAttribute('href');
			}

			return;
		}

		const hasFocus = document.activeElement === container;
		const newContainer = createContainer(link, this.getClassList());
		[...container.attributes].forEach(({ name, value }) => {
			if (name !== 'href')
			{
				newContainer.setAttribute(name, value);
			}
		});
		[...container.childNodes].forEach((child) => {
			Dom.append(child as HTMLElement, newContainer);
		});
		Dom.replace(container, newContainer);
		this.node.container = newContainer;

		if (hasFocus)
		{
			newContainer.focus();
		}
	}

	getLink(): string | null | undefined
	{
		return this.link;
	}

	// endregion

	// region TEXT
	setText(text: string | number | null | undefined): this
	{
		this.text = text;

		const textContainer = this.getTextContainer();
		if (Type.isDomNode(text))
		{
			// Legacy: the Flow version inserted a DOM node passed as text
			Dom.clean(textContainer);
			Dom.append(text as unknown as HTMLElement, textContainer);
		}
		else
		{
			textContainer.textContent = Type.isString(text) || Type.isNumber(text) ? String(text) : '';
		}

		return this;
	}

	getText(): string | number | null | undefined
	{
		return this.text;
	}

	getTextContainer(): HTMLElement
	{
		if (!this.textContainer)
		{
			this.textContainer = Tag.render`<span class="ui-label-inner"></span>` as HTMLElement;
		}

		return this.textContainer;
	}

	// endregion

	// region CUSTOM CLASS
	setCustomClass(customClass: string | null | undefined): void
	{
		this.customClass = customClass;
		this.setClassList();
	}

	getCustomClass(): string | null | undefined
	{
		return this.customClass;
	}

	// endregion

	// region CLASS LIST
	setClassList(): void
	{
		this.classList = 'ui-label';

		if (Type.isStringFilled(this.getColor()))
		{
			this.classList = `${this.classList} ${this.color}`;
		}

		if (Type.isStringFilled(this.getSize()))
		{
			this.classList = `${this.classList} ${this.size}`;
		}

		if (Type.isStringFilled(this.getCustomClass()))
		{
			this.classList = `${this.classList} ${this.customClass}`;
		}

		if (this.fill)
		{
			this.classList = `${this.classList} ui-label-fill`;
		}

		this.updateClassList();
	}

	getClassList(): string
	{
		return this.classList;
	}

	updateClassList(): void
	{
		this.node.container?.setAttribute('class', this.classList);
	}

	getIconAction(): HTMLElement
	{
		const iconNode = Tag.render`<div class="ui-label-icon"></div>` as HTMLElement;
		this.iconNode = iconNode;

		Object.entries(this.icon ?? {}).forEach(([eventName, handler]) => {
			Event.bind(iconNode, eventName, handler);
		});

		return iconNode;
	}

	getLoader(): Loader
	{
		if (!this.loader)
		{
			this.loader = new Loader({
				size: 12,
				target: this.getContainerStatus(),
			});
		}

		return this.loader;
	}

	setStatus(status?: string | null): void
	{
		if (status === '' || status === null)
		{
			this.status = null;
		}
		else if (!Type.isUndefined(status))
		{
			this.status = status;
		}

		Dom.clean(this.getContainerStatus());
		Dom.removeClass(this.getContainerStatus(), '--icon');

		if (!Type.isStringFilled(this.status))
		{
			return;
		}

		const normalizedStatus = this.status.toUpperCase();

		if (normalizedStatus === 'LOADING')
		{
			const loader = this.getLoader();
			// Loader.show() is typed without a target, so a loader set from outside is attached here
			Dom.append(loader.layout, this.getContainerStatus());
			void loader.show();
		}

		if (normalizedStatus === 'CHECK')
		{
			const icon = new Icon({
				icon: Main.CHECK,
				size: 10,
			});

			Dom.addClass(this.getContainerStatus(), '--icon');
			Dom.append(icon.render(), this.getContainerStatus());
		}
	}

	getContainerStatus(): HTMLElement
	{
		if (!this.node.status)
		{
			this.node.status = Tag.render`
				<div class="ui-label-status"></div>
			` as HTMLElement;
		}

		return this.node.status;
	}

	// endregion

	getContainer(): HTMLElement
	{
		if (!this.node.container)
		{
			this.node.container = createContainer(this.getLink(), this.getClassList());
			Dom.append(this.getContainerStatus(), this.node.container);
			Dom.append(this.getTextContainer(), this.node.container);

			if (Type.isPlainObject(this.icon))
			{
				Dom.append(this.getIconAction(), this.node.container);
			}
		}

		return this.node.container;
	}

	render(): HTMLElement
	{
		if (this.status)
		{
			this.setStatus(this.status);
		}

		return this.getContainer();
	}
}
