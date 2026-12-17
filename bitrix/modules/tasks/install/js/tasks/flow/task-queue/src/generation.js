import { type Popup } from 'main.popup';

export type TerminalReason = 'closed' | 'origin-destroyed' | 'transferred';

export type OpeningContext = {
	resolveReturnFocus?: () => HTMLElement | null,
	isOriginAlive?: () => boolean,
	onTerminal?: ({ reason: TerminalReason }) => void,
};

export type Layout = {
	container: HTMLElement,
	close: HTMLElement,
	heading: HTMLElement,
	counterBox: HTMLElement,
	counter: HTMLElement,
	counterText: HTMLElement,
	list: HTMLElement,
	status: HTMLElement,
	action: HTMLElement,
};

export type Handlers = {
	scroll: () => void,
	action: (event: MouseEvent) => void,
	close: () => void,
};

export const PAGE_SIZE = 10;

/**
 * State of one show() call: its popup, request cursor and the right to return focus.
 */
export class Generation
{
	key: string;
	bindElement: HTMLElement;
	context: OpeningContext;
	popup: ?Popup = null;
	layout: ?Layout = null;
	handlers: ?Handlers = null;
	page: number = 1;
	count: number = 0;
	pending: boolean = false;
	ended: boolean = false;
	failed: boolean = false;
	active: boolean = true;
	finished: boolean = false;
	focusInside: boolean = false;

	constructor(key: string, bindElement: HTMLElement, context: OpeningContext)
	{
		this.key = key;
		this.bindElement = bindElement;
		this.context = context;
	}

	attach(layout: Layout, handlers: Handlers): void
	{
		this.layout = layout;
		this.handlers = handlers;
	}

	setPopup(popup: Popup): void
	{
		this.popup = popup;
	}

	canLoad(): boolean
	{
		return this.active && !this.pending && !this.ended;
	}

	startRequest(): void
	{
		this.pending = true;
	}

	commitPage(size: number): void
	{
		this.pending = false;
		this.failed = false;
		this.count += size;
		this.ended = size < PAGE_SIZE;
		if (!this.ended)
		{
			this.page++;
		}
	}

	failRequest(): void
	{
		this.pending = false;
		this.failed = true;
	}

	rememberFocus(inside: boolean): void
	{
		this.focusInside = inside;
	}

	deactivate(): ?Handlers
	{
		if (!this.active)
		{
			return null;
		}

		const handlers = this.handlers;
		this.active = false;
		this.pending = false;
		this.handlers = null;

		return handlers;
	}

	markFinished(): boolean
	{
		if (this.finished)
		{
			return false;
		}

		this.finished = true;

		return true;
	}
}
