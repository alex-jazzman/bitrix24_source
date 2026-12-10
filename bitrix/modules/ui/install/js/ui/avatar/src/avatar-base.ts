import { Dom, Event, Tag, Type } from 'main.core';
import { type AvatarEventHandler, type AvatarEvents, type AvatarOptions, type SvgAttributes } from './avatar-options';
import { createDefaultUserPic } from './default-user-pic';

export type AvatarNodes = {
	avatar: HTMLElement | null;
	initials: HTMLElement | null;
	svgUserPic: SVGElement | null;
	svgMask: SVGElement | null;
	svgDefaultUserPic: SVGElement | null;
};

export default class AvatarBase
{
	options: AvatarOptions;
	node: AvatarNodes;
	events: AvatarEvents;
	title: string | null;
	userName: string | null;
	initials: string | null;
	picPath: string | null;
	userpicPath: string | null;
	unicId: string | null;
	size: number | null;
	baseColor: string | null;
	borderColor: string | null;
	borderInnerColor: string | null;
	#eventHandlers: Map<string, AvatarEventHandler> | null = null;
	#isDefaultUserPicRemoved: boolean = false;

	constructor(options?: AvatarOptions)
	{
		this.options = { ...this.getDefaultOptions(), ...(Type.isPlainObject(options) ? options : {}) };

		this.node = {
			avatar: null,
			initials: null,
			svgUserPic: null,
			svgMask: null,
			svgDefaultUserPic: null,
		};

		this.title = null;
		this.userName = this.options.userName ?? null;

		this.initials = Type.isString(this.options.initials) ? this.options.initials : null;
		this.picPath = null;
		this.userpicPath = null;
		this.unicId = null;
		this.events = {};
		this.size = null;
		this.baseColor = null;
		this.borderColor = null;
		this.borderInnerColor = null;

		this.setMask();
		this.setBaseColor(this.options.baseColor);
		this.setBorderColor(this.options.borderColor);
		this.setBorderInnerColor(this.options.borderInnerColor);
		this.setTitle(Type.isStringFilled(this.options.title?.trim()) ? this.options.title : this.options.userName);
		this.setSize(this.options.size);
		this.setPic(this.options.picPath ?? this.options.userpicPath);
		this.setEvents(this.options.events);

		if (!this.title)
		{
			this.#renderInitials();
		}
	}

	setEvents(events?: AvatarEvents): this
	{
		if (Type.isObject(events))
		{
			this.#unbindEvents();
			this.#eventHandlers ??= new Map();

			this.events = events;
			const eventKeys = Object.keys(this.events);

			for (const event of eventKeys)
			{
				if (!Type.isFunction(this.events[event]))
				{
					continue;
				}

				const handler: AvatarEventHandler = (domEvent) => {
					this.events[event](domEvent);
				};

				Event.bind(this.getContainer(), event, handler);
				this.#eventHandlers.set(event, handler);

				Dom.addClass(this.getContainer(), '--cursor-pointer');
			}
		}

		return this;
	}

	#unbindEvents(): void
	{
		this.#eventHandlers?.forEach((handler, event) => {
			Event.unbind(this.getContainer(), event, handler);
		});
		this.#eventHandlers?.clear();

		Dom.removeClass(this.getContainer(), '--cursor-pointer');
	}

	hexToRgb(hex: string): string
	{
		if (!/^#([\dA-Fa-f]{3}){1,2}$/.test(hex))
		{
			return hex;
		}

		const color = hex.length === 4
			? [hex[1], hex[1], hex[2], hex[2], hex[3], hex[3]]
			// eslint-disable-next-line unicorn/no-useless-spread
			: [...hex.slice(1)];
		const rgb = parseInt(color.join(''), 16);

		return `${(rgb >> 16) & 255}, ${(rgb >> 8) & 255}, ${rgb & 255}`;
	}

	setBorderColor(colorCode?: string): this
	{
		if (Type.isString(colorCode))
		{
			this.borderColor = colorCode;
			Dom.style(this.getContainer(), '--ui-avatar-border-color', this.borderColor);
		}

		return this;
	}

	setBorderInnerColor(colorCode?: string): this
	{
		if (Type.isString(colorCode))
		{
			this.borderInnerColor = colorCode;
			Dom.style(this.getContainer(), '--ui-avatar-border-inner-color', this.borderInnerColor);
		}

		return this;
	}

	setBaseColor(colorCode?: string): this
	{
		if (Type.isString(colorCode))
		{
			this.baseColor = this.hexToRgb(colorCode);
			Dom.style(this.getContainer(), '--ui-avatar-base-color-rgb', this.baseColor);
		}

		return this;
	}

	getUnicId(): string
	{
		if (!this.unicId)
		{
			this.unicId = `ui-avatar-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
		}

		return this.unicId;
	}

	getDefaultOptions(): AvatarOptions
	{
		return {};
	}

	setTitle(text?: string): this
	{
		if (Type.isString(text) && text.trim().length > 0)
		{
			this.title = text;

			if (this.title.length > 0)
			{
				this.getContainer().setAttribute('title', this.title);
				this.#renderInitials();
			}
		}

		return this;
	}

	/**
	 * Two kinds of "no initials", and setInitials() treats them differently:
	 * `null` leaves the text node alone, `''` creates it empty.
	 */
	#getInitialsFromTitle(): string | null
	{
		if (!Type.isStringFilled(this.title) || this.title.trim().length === 0)
		{
			return null;
		}

		const validSymbolsPattern = /[\p{L}\p{N} ]/u;
		const words = this.title.split(/[\s,]/).filter((word) => {
			const firstLetter = word.charAt(0);

			return validSymbolsPattern.test(firstLetter);
		});

		if (words.length === 0)
		{
			return '';
		}

		const initials = words.length > 1
			? words[0].charAt(0) + words[1].charAt(0)
			: words[0].charAt(0);

		return initials.toUpperCase();
	}

	getInitialsNode(): HTMLElement
	{
		if (!this.node.initials)
		{
			this.node.initials = Tag.render<HTMLElement>`
				<div class="ui-avatar__text" style="font-size: calc(var(--ui-avatar-size) / 2.6)"></div>
			`;
		}

		return this.node.initials;
	}

	/**
	 * Explicit initials win over the ones derived from the title; an empty string drops them,
	 * so the avatar falls back to the title or, without one, to the default picture.
	 */
	setInitials(text?: string | null): this
	{
		if (Type.isString(text))
		{
			this.initials = text;
		}

		this.#renderInitials();

		return this;
	}

	/**
	 * Shows the initials text; `null` removes the text node. A subclass without text overrides it.
	 */
	renderInitialsText(text: string | null): void
	{
		if (text === null)
		{
			Dom.remove(this.node.initials);
			this.node.initials = null;

			return;
		}

		const initialsNode = this.getInitialsNode();
		initialsNode.textContent = text;

		if (!initialsNode.parentNode)
		{
			Dom.append(initialsNode, this.getContainer());
		}
	}

	#renderInitials(): void
	{
		if (this.picPath)
		{
			return;
		}

		const text = Type.isStringFilled(this.initials) ? this.initials : this.#getInitialsFromTitle();
		this.renderInitialsText(text);

		if (Type.isStringFilled(text))
		{
			this.#hideDefaultUserPic();
		}
		else
		{
			this.#showDefaultUserPic();
		}
	}

	getSvgElement(tag: string, attr?: SvgAttributes): SVGElement;
	getSvgElement(tag: unknown, attr: SvgAttributes = {}): SVGElement | null
	{
		if (Type.isString(tag))
		{
			const svg = document.createElementNS('http://www.w3.org/2000/svg', tag);

			if (Type.isObject(attr))
			{
				Object.entries(attr).forEach(([name, value]) => {
					svg.setAttributeNS(null, name, String(value));
				});
			}

			return svg;
		}

		return null;
	}

	getMaskNode(): SVGElement
	{
		if (!this.node.svgMask)
		{
			this.node.svgMask = this.getSvgElement('circle', { cx: 51, cy: 51, r: 51, fill: 'white' });
		}

		return this.node.svgMask;
	}

	setMask(): void
	{
		const mask = this.getSvgElement('mask', { id: `${this.getUnicId()}-${this.constructor.name}` });
		const maskNode = this.getMaskNode();
		if (Type.isDomNode(maskNode))
		{
			mask.append(maskNode);
		}

		this.getContainer().querySelector('svg')?.prepend(mask);
	}

	getDefaultUserPic(): SVGElement
	{
		this.node.svgDefaultUserPic ??= createDefaultUserPic(this, { fill: '#fff' });

		return this.node.svgDefaultUserPic;
	}

	getUserPicNode(): SVGElement
	{
		if (!this.node.svgUserPic)
		{
			this.node.svgUserPic = this.getSvgElement('image', {
				height: 102,
				width: 102,
				mask: `url(#${this.getUnicId()}-${this.constructor.name})`,
				preserveAspectRatio: 'xMidYMid slice',
			});
		}

		return this.node.svgUserPic;
	}

	setDefaultUserPic(): this
	{
		this.#isDefaultUserPicRemoved = false;

		if (!this.getDefaultUserPic().parentNode)
		{
			this.getContainer().querySelector('svg')?.append(this.getDefaultUserPic());
		}

		Dom.addClass(this.getContainer(), '--default-user-pic');
		Dom.remove(this.node.initials);
		this.node.initials = null;

		return this;
	}

	removeDefaultUserPic(): this
	{
		this.node.svgDefaultUserPic?.remove();
		Dom.removeClass(this.getContainer(), '--default-user-pic');
		this.node.svgDefaultUserPic = null;
		this.#isDefaultUserPicRemoved = true;

		return this;
	}

	/**
	 * A subclass whose default picture is a brand mark (drawn in the container template) keeps it
	 * with any data: initials and pictures only take away the pale "no data" look.
	 */
	hasBrandDefaultUserPic(): boolean
	{
		return false;
	}

	#hideDefaultUserPic(): void
	{
		Dom.removeClass(this.getContainer(), '--default-user-pic');

		if (!this.hasBrandDefaultUserPic())
		{
			this.node.svgDefaultUserPic?.remove();
		}
	}

	/**
	 * Brings back the "no data" look unless a consumer removed the default picture on purpose.
	 */
	#showDefaultUserPic(): void
	{
		if (this.#isDefaultUserPicRemoved)
		{
			return;
		}

		const defaultUserPic = this.getDefaultUserPic();
		if (Type.isDomNode(defaultUserPic) && !defaultUserPic.parentNode)
		{
			this.getContainer().querySelector('svg')?.append(defaultUserPic);
		}

		Dom.addClass(this.getContainer(), '--default-user-pic');
	}

	setPic(url?: string): this
	{
		this.setUserPic(url);

		return this;
	}

	removePic(): this
	{
		this.removeUserPic();

		return this;
	}

	setUserPic(url?: string): this
	{
		if (Type.isString(url) && url !== '')
		{
			this.picPath = url;
			this.userpicPath = url;

			if (!this.getUserPicNode().parentNode)
			{
				this.getContainer().querySelector('svg')?.append(this.getUserPicNode());
			}

			this.getUserPicNode().setAttributeNS('http://www.w3.org/1999/xlink', 'href', url);

			this.#hideDefaultUserPic();
			Dom.remove(this.node.initials);
			this.node.initials = null;
		}

		return this;
	}

	removeUserPic(): this
	{
		this.node.svgUserPic?.remove();
		this.picPath = null;
		this.userpicPath = null;
		this.#renderInitials();

		Dom.style(this.getContainer(), '--ui-avatar-base-color-rgb', this.baseColor);

		return this;
	}

	setSize(size?: number): this
	{
		if (Type.isNumber(size) && size > 0)
		{
			this.size = size;
			Dom.style(this.getContainer(), '--ui-avatar-size', `${this.size}px`);
		}

		return this;
	}

	getContainer(): HTMLElement
	{
		if (!this.node.avatar)
		{
			this.node.avatar = Tag.render<HTMLElement>`
				<div class="ui-avatar --base">
					<svg viewBox="0 0 102 102">
						<circle class="ui-avatar-base" cx="51" cy="51" r="51" />
					</svg>
				</div>
			`;
		}

		return this.node.avatar;
	}

	renderTo(node: Element | null | undefined): HTMLElement | null
	{
		if (Type.isDomNode(node))
		{
			node.append(this.getContainer());

			return this.getContainer();
		}

		return null;
	}
}
