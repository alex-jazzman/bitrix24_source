import { Dom, Event, Loc, Tag, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Loader } from 'main.loader';
import { Popup, PopupManager } from 'main.popup';
import { SidePanel, type Slider } from 'main.sidepanel';
import { FocusNavigator, InteractivityChecker } from 'ui.a11y';
import { Button } from 'ui.buttons';

import { SidePanelIntegration } from 'tasks.side-panel-integration';

import { TeamAjax } from './team-ajax';
import { TeamMember, type MemberData } from './team-member';

import './style.css';

type OpeningContext = {
	resolveReturnFocus?: () => HTMLElement | null,
	isOriginAlive?: () => boolean,
	onTerminal?: ({ reason: string }) => void,
};

type Params = {
	flowId: number,
	bindElement?: HTMLElement,
	excludeMembers?: ?number[],
	openingContext?: OpeningContext,
};

type ShowContext = {
	generation: number,
	bindElement: HTMLElement,
	openingContext: OpeningContext,
	excluded: Set<string>,
	popup: Popup,
	members: Map<string, MemberData>,
	page: number,
	hasMore: boolean,
	pending: boolean,
	error: boolean,
	terminal: boolean,
	closing: boolean,
	userIntent: boolean,
	zIndex: number,
	parentSlider: Slider | null,
	focusHandler: (event: FocusEvent) => void,
	pointerHandler: (event: PointerEvent) => void,
	loader: Loader | null,
	layout: {
		wrap: HTMLElement,
		heading: HTMLElement,
		scroller: HTMLElement,
		members: HTMLElement,
		status: HTMLElement,
		retry: HTMLElement,
	},
};

const LOADER_SIZE = 40;

const toFlowId = (value): number => {
	const flowId = Number(value);

	return Number.isSafeInteger(flowId) && flowId > 0 ? flowId : 0;
};

export class TeamPopup
{
	static instances = {};

	#flowId: number;
	#teamAjax: TeamAjax;
	#nextExcluded: number[] = [];
	#current: ShowContext = null;
	#popup: Popup = null;
	#generation: number = 0;
	#disposed: boolean = false;
	#afterSaveHandler;

	constructor(params: Params)
	{
		this.#flowId = toFlowId(params.flowId);
		this.#nextExcluded = params.excludeMembers ?? [];
		this.#teamAjax = new TeamAjax(this.#flowId);
		this.#afterSaveHandler = (event) => {
			if (Number(event.getData()?.id) === Number(this.#flowId))
			{
				TeamPopup.removeInstance(this.#flowId);
			}
		};
		EventEmitter.subscribe('BX.Tasks.Flow.EditForm:afterSave', this.#afterSaveHandler);
	}

	static showInstance(params: Params): void
	{
		this.getInstance(params).show(params.bindElement, params.openingContext);
	}

	static getInstance(params: Params): this
	{
		const flowId = toFlowId(params.flowId);
		this.instances[flowId] ??= new this(params);
		const instance = this.instances[flowId];
		instance.#nextExcluded = params.excludeMembers ?? [];

		return instance;
	}

	static removeInstance(flowId: number): void
	{
		const key = toFlowId(flowId);
		const instance = this.instances[key];
		if (!instance)
		{
			return;
		}

		delete this.instances[key];
		instance.#disposed = true;
		EventEmitter.unsubscribe('BX.Tasks.Flow.EditForm:afterSave', instance.#afterSaveHandler);
		instance.#nextExcluded = [];
		instance.#teamAjax = new TeamAjax(instance.#flowId);
		instance.#popup?.destroy();
	}

	show(bindElement: HTMLElement, openingContext?: OpeningContext): void
	{
		if (this.#disposed)
		{
			TeamPopup.getInstance({ flowId: this.#flowId }).show(bindElement, openingContext);

			return;
		}

		const excluded = this.#nextExcluded;
		this.#nextExcluded = [];
		const previous = this.#current;
		if (previous && !previous.terminal)
		{
			this.#beginClose(previous);
			previous.popup.destroy();
			this.#finish(previous, 'transferred');
		}
		else
		{
			this.#popup?.destroy();
		}

		const context: ShowContext = {
			generation: ++this.#generation,
			bindElement,
			openingContext: openingContext ?? {},
			excluded: new Set(excluded.map(String)),
			members: new Map(),
			page: 1,
			hasMore: true,
			pending: false,
			error: false,
			terminal: false,
			closing: false,
			userIntent: false,
			parentSlider: SidePanel.Instance.getTopSlider(),
			loader: null,
			layout: {},
		};
		this.#current = context;
		context.popup = this.#createPopup(context);
		this.#popup = context.popup;
		context.popup.setContent(this.#render(context));
		context.popup.setBindElement(bindElement);
		context.popup.show();
		context.zIndex = context.popup.getZindex();
		this.#watchIntent(context);
		void this.#load(context);
	}

	getPopup(): Popup
	{
		if (!this.#popup || this.#popup.isDestroyed())
		{
			this.#popup = this.#createPopup(null);
		}

		return this.#popup;
	}

	#createPopup(context: ShowContext | null): Popup
	{
		const popup = new Popup({
			id: `tasks-flow-team-popup-${this.#flowId}`,
			className: 'tasks-flow__team-popup',
			width: 280,
			padding: 2,
			autoHide: true,
			closeByEsc: true,
			ariaLabelledBy: `tasks-flow-team-title-${this.#flowId}`,
			focusTrap: {
				looped: true,
				// The trap moves the focus round the list itself: the member it lands on is scrolled into the list.
				preventScroll: false,
				isolateOutside: false,
				restoreFocus: false,
				initialFocus: '[data-team-heading]',
			},
			events: context ? {
				onBeforeAdjustPosition: (event) => {
					const height = context.popup.getPopupContainer().offsetHeight;
					const minTop = window.scrollY + 12;
					const maxTop = window.scrollY + window.innerHeight - height - 12;
					Object.assign(event, { top: Math.max(minTop, Math.min(event.top, maxTop)) });
				},
				onClose: () => this.#beginClose(context),
				onAfterClose: () => this.#finish(context),
				onDestroy: () => {
					this.#beginClose(context);
					queueMicrotask(() => this.#finish(context));
				},
			} : {},
		});
		new SidePanelIntegration(popup);

		return popup;
	}

	#isCurrent(context: ShowContext): boolean
	{
		return this.#current === context && !context.closing && !context.terminal && !this.#disposed;
	}

	#beginClose(context: ShowContext): void
	{
		context.popup.getFocusTrap()?.setRestoreFocus(false);
		context.closing = true;
		this.#destroyLoader(context);
		Event.unbind(document, 'focusin', context.focusHandler);
		Event.unbind(document, 'pointerdown', context.pointerHandler);
	}

	#finish(context: ShowContext, forcedReason?: string): void
	{
		if (context.terminal)
		{
			return;
		}

		context.terminal = true;
		const originAlive = context.openingContext.isOriginAlive?.() !== false;
		const reason = forcedReason ?? (originAlive ? 'closed' : 'origin-destroyed');
		if (reason === 'closed' && this.#current === context && !context.userIntent && !this.#hasUpperSurface(context))
		{
			const target = Type.isFunction(context.openingContext.resolveReturnFocus)
				? context.openingContext.resolveReturnFocus()
				: context.bindElement
			;
			if (InteractivityChecker.isFocusable(target) && !InteractivityChecker.isDisabled(target))
			{
				FocusNavigator.restoreFocus(target);
			}
		}

		context.openingContext.onTerminal?.({ reason });
	}

	#hasUpperSurface(context: ShowContext): boolean
	{
		const slider = SidePanel.Instance.getTopSlider();

		return (slider && slider !== context.parentSlider && slider.isOpen())
			|| PopupManager.getPopups().some((popup) => popup !== context.popup
				&& popup.isShown() && popup.getZindex() > context.zIndex)
		;
	}

	#watchIntent(context: ShowContext): void
	{
		const track = (event) => {
			const target = event.target;
			if (!this.#isCurrent(context) || target === document.body)
			{
				return;
			}

			if (context.popup.getPopupContainer().contains(target))
			{
				context.userIntent = false;
			}
			else if (!this.#hasUpperSurface(context))
			{
				context.userIntent = true;
			}
		};
		context.focusHandler = track;
		context.pointerHandler = track;
		Event.bind(document, 'focusin', context.focusHandler);
		Event.bind(document, 'pointerdown', context.pointerHandler);
	}

	async #load(context: ShowContext): Promise<void>
	{
		if (!this.#isCurrent(context) || context.pending || !context.hasMore)
		{
			return;
		}

		context.pending = true;
		this.#updateState(context, 'LOADING');
		let hasAdded = false;
		try
		{
			const { page, navigation } = await this.#teamAjax.get(context.page);
			if (!this.#isCurrent(context))
			{
				return;
			}

			let firstAdded = null;
			page.forEach((member) => {
				const id = String(member.id);
				if (!context.excluded.has(id) && !context.members.has(id))
				{
					context.members.set(id, member);
					const node = new TeamMember(member).render();
					Dom.append(node, context.layout.members);
					firstAdded ??= node.querySelector('a');
				}
			});
			context.hasMore = navigation.hasMore;
			context.page = navigation.nextPage;
			context.error = false;
			hasAdded = Boolean(firstAdded);
			this.#updateState(context, this.#getLoadedState(context, hasAdded), firstAdded);
		}
		catch
		{
			if (this.#isCurrent(context))
			{
				context.error = true;
				this.#updateState(context, 'ERROR');
			}
		}
		finally
		{
			context.pending = false;
			if (this.#isCurrent(context))
			{
				Dom.attr(context.layout.members, 'aria-busy', 'false');
				Dom.attr(context.layout.retry, 'aria-disabled', null);
				// A page that adds nobody gives no new end to scroll or tab to, and a list that does not scroll gives
				// no scroll at all: in either case the next page is requested at once.
				if (!hasAdded || !this.#canScroll(context))
				{
					queueMicrotask(() => this.#loadNext(context));
				}
			}
		}
	}

	#loadNext(context: ShowContext): void
	{
		if (!context.error)
		{
			void this.#load(context);
		}
	}

	#canScroll(context: ShowContext): boolean
	{
		const { scroller } = context.layout;

		return scroller.scrollHeight - scroller.clientHeight >= 1;
	}

	#getLoadedState(context: ShowContext, hasAdded: boolean): string
	{
		if (context.hasMore)
		{
			return hasAdded ? 'LOADED' : 'INTERMEDIATE_EMPTY';
		}

		return context.members.size === 0 ? 'EMPTY' : 'END';
	}

	#updateState(context: ShowContext, state: string, firstAdded: HTMLElement | null = null): void
	{
		const { layout } = context;
		const active = FocusNavigator.getActiveElement();
		const wasRetryFocused = active === layout.retry;
		layout.status.textContent = Loc.getMessage(`TASKS_FLOW_TEAM_POPUP_${state}`);
		Dom.attr(layout.members, 'aria-busy', state === 'LOADING' ? 'true' : 'false');
		Dom.toggleClass(layout.status, '--visible', context.error);
		Dom.attr(layout.retry, 'hidden', context.error ? null : true);
		Dom.attr(layout.retry, 'aria-disabled', context.pending ? 'true' : null);
		if (state === 'LOADING')
		{
			this.#showLoader(context);
		}
		else
		{
			this.#destroyLoader(context);
		}
		context.popup.adjustPosition({ forceBindPosition: true });
		if (wasRetryFocused && layout.retry.hidden && !context.userIntent && !this.#hasUpperSurface(context))
		{
			FocusNavigator.focusTarget(firstAdded ?? layout.members.querySelector('li:last-child a') ?? layout.heading);
		}
	}

	#showLoader(context: ShowContext): void
	{
		if (context.loader)
		{
			return;
		}

		context.loader = new Loader({
			target: context.layout.scroller,
			size: LOADER_SIZE,
			mode: 'inline',
			offset: {
				left: `${(context.layout.scroller.offsetWidth / 2) - (LOADER_SIZE / 2)}px`,
			},
		});
		void context.loader.show();
	}

	#destroyLoader(context: ShowContext): void
	{
		context.loader?.destroy();
		context.loader = null;
	}

	#render(context: ShowContext): HTMLElement
	{
		context.layout.heading = Tag.render`
			<h2 class="tasks-flow__team-popup_label" id="tasks-flow-team-title-${this.#flowId}"
				data-team-heading tabindex="-1">
				<span class="tasks-flow__team-popup_label-text">${Loc.getMessage('TASKS_FLOW_TEAM_POPUP_LABEL')}</span>
			</h2>
		`;
		context.layout.members = Tag.render`<ul class="tasks-flow__team-popup_list"></ul>`;
		context.layout.scroller = Tag.render`<div class="tasks-flow__team-popup_members">${context.layout.members}</div>`;
		context.layout.status = Tag.render`
			<div class="tasks-flow__team-popup_status" role="status"
				aria-live="polite" aria-atomic="true"></div>
		`;
		context.layout.retry = this.#renderRetry(context);
		context.layout.retry.hidden = true;
		context.layout.wrap = Tag.render`
			<div class="tasks-flow__team-popup_container">
				<div class="tasks-flow__team-popup_content">
					<div class="tasks-flow__team-popup_content-box">
						${context.layout.heading}
						${context.layout.scroller}
						<div class="tasks-flow__team-popup_error">${context.layout.status}${context.layout.retry}</div>
					</div>
				</div>
			</div>
		`;
		Event.bind(context.layout.scroller, 'scroll', () => {
			const { scroller } = context.layout;
			if (Math.abs(scroller.scrollTop - (scroller.scrollHeight - scroller.offsetHeight)) < 1)
			{
				this.#loadNext(context);
			}
		});
		// Keyboard users reach the end of the list by Tab, which does not always scroll it to the very bottom.
		Event.bind(context.layout.members, 'focusin', (event) => {
			if (event.target.closest('li') === context.layout.members.lastElementChild)
			{
				this.#loadNext(context);
			}
		});

		return context.layout.wrap;
	}

	#renderRetry(context: ShowContext): HTMLElement
	{
		return new Button({
			text: Loc.getMessage('TASKS_FLOW_TEAM_POPUP_RETRY'),
			color: Button.Color.LINK,
			size: Button.Size.EXTRA_SMALL,
			noCaps: true,
			className: 'tasks-flow__team-popup_retry',
			onclick: () => {
				void this.#load(context);
			},
		}).render();
	}
}
