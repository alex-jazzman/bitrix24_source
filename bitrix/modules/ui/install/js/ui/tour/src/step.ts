import { Dom, Event, Reflection, Type } from 'main.core';
import { type StepButton, type StepCondition, type StepOptions, type StepPosition, type StepTarget } from './types';

export class Step extends Event.EventEmitter
{
	declare target: StepTarget | null;
	declare id: string | null;
	declare text: string | undefined;
	declare areaPadding: number | undefined;
	declare link: string;
	declare linkTitle: string | null;
	declare rounded: boolean;
	declare title: string | null;
	declare iconSrc: string | null;
	declare article: string | number | null;
	declare articleAnchor: string | null;
	declare infoHelperCode: string | null;
	declare position: StepPosition | null;
	declare cursorMode: boolean;
	declare targetEvent: string | (() => void) | null;
	declare buttons: StepButton[];
	declare condition: StepCondition | null;

	constructor(options: StepOptions)
	{
		super(options);
		this.target = null;
		if (
			Type.isString(options.target) && options.target !== ''
			|| Type.isFunction(options.target)
			|| Type.isDomNode(options.target)
		)
		{
			this.target = options.target;
		}

		this.id = options.id || null;
		this.text = options.text;
		this.areaPadding = options.areaPadding;
		this.link = options.link || '';
		this.linkTitle = options.linkTitle || null;
		this.rounded = options.rounded || false;
		this.title = options.title || null;
		this.iconSrc = options.iconSrc || null;
		this.article = options.article || null;
		this.articleAnchor = options.articleAnchor || null;
		this.infoHelperCode = options.infoHelperCode || null;
		this.position = options.position || null;
		this.cursorMode = options.cursorMode || false;
		this.targetEvent = options.targetEvent || null;
		this.buttons = options.buttons || [];
		this.condition = options.condition || null;

		const events = Type.isPlainObject(options.events) ? options.events : {};

		for (const eventName in events)
		{
			const callback = Type.isFunction(events[eventName]) ? events[eventName] : Reflection.getClass(events[eventName]);
			if (callback)
			{
				this.subscribe((this.constructor as typeof Step).getFullEventName(eventName), (...args) => {
					callback(...args);
				});
			}
		}
	}

	getCondition(): StepCondition | null
	{
		return this.condition;
	}

	getTarget(): HTMLElement | null
	{
		if (Type.isString(this.target) && this.target !== '')
		{
			return document.querySelector(this.target);
		}

		if (Type.isFunction(this.target))
		{
			return this.target();
		}

		return this.target as HTMLElement | null;
	}

	getTargetPos(): DOMRect | undefined
	{
		const target = this.getTarget();
		if (Type.isDomNode(target))
		{
			return Dom.getPosition(target);
		}
	}

	isTargetVisible(): boolean
	{
		const target = this.getTarget();

		return Type.isDomNode(target)
			&& document.body.contains(target)
			&& Dom.isShownRecursive(target)
		;
	}

	getId(): string | null
	{
		return this.id;
	}

	getButtons(): StepButton[]
	{
		return this.buttons;
	}

	getAreaPadding(): number | undefined
	{
		return this.areaPadding;
	}

	getRounded(): boolean
	{
		return this.rounded;
	}

	getText(): string | undefined
	{
		return this.text;
	}

	getLink(): string
	{
		return this.link;
	}

	getLinkTitle(): string | null
	{
		return this.linkTitle;
	}

	getTitle(): string | null
	{
		return this.title;
	}

	getIconSrc(): string | null
	{
		return this.iconSrc;
	}

	getPosition(): StepPosition | null
	{
		return this.position;
	}

	getArticle(): string | number | null
	{
		return this.article;
	}

	getArticleAnchor(): string | null
	{
		return this.articleAnchor;
	}

	getInfoHelperCode(): string | null
	{
		return this.infoHelperCode;
	}

	getCursorMode(): boolean
	{
		return this.cursorMode;
	}

	getTargetEvent(): string | (() => void) | null
	{
		return this.targetEvent;
	}

	static getFullEventName(shortName: string): string
	{
		return `Step:${shortName}`;
	}

	setTarget(target: StepTarget | null): void
	{
		this.target = target;
	}

	initTargetEvent(): void
	{
		if (Type.isFunction(this.targetEvent))
		{
			this.targetEvent();

			return;
		}

		(this.getTarget() as HTMLElement).dispatchEvent(new MouseEvent(this.targetEvent as string));
	}
}
