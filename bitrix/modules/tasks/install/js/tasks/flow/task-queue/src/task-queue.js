import { ajax, Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { Popup } from 'main.popup';
import { FocusNavigator, InteractivityChecker } from 'ui.a11y';

import { Generation, PAGE_SIZE, type OpeningContext, type TerminalReason } from './generation';
import { Line, type LineData } from './line';
import { QueueSidePanelIntegration } from './queue-side-panel-integration';

import './css/base.css';

type Params = {
	flowId: number,
	type: string,
	bindElement: HTMLElement,
	openingContext?: OpeningContext,
};

type State = 'loading' | 'ready' | 'empty' | 'end' | 'error';

const ENDPOINTS = {
	PENDING: 'Pending',
	AT_WORK: 'Progress',
	COMPLETED: 'Completed',
};
const MESSAGE_PREFIX = 'TASKS_FLOW_TASK_QUEUE_POPUP_';

let headingSerial = 0;

export class TaskQueue
{
	static TYPES = {
		PENDING: 'PENDING',
		AT_WORK: 'AT_WORK',
		COMPLETED: 'COMPLETED',
	};

	static #owners: Map<string, TaskQueue> = new Map();

	#flowId: number;
	#type: string;
	#bindElement: HTMLElement;
	#openingContext: ?OpeningContext;
	#shown: boolean = false;
	#generation: ?Generation = null;

	constructor(params: Params)
	{
		if (!Object.prototype.hasOwnProperty.call(TaskQueue.TYPES, params.type))
		{
			throw new Error('The specified queue type is incorrect');
		}

		this.#flowId = parseInt(params.flowId, 10);
		this.#type = params.type;
		this.#bindElement = params.bindElement;
		this.#openingContext = params.openingContext;
	}

	static showInstance(params: Params): void
	{
		(new this(params)).show(params.bindElement, params.openingContext);
	}

	show(bindElement: HTMLElement = this.#bindElement, openingContext?: OpeningContext): void
	{
		let context = null;
		if (arguments.length > 1)
		{
			context = openingContext;
		}
		else if (!this.#shown)
		{
			context = this.#openingContext;
		}
		this.#shown = true;

		const key = `${this.#flowId}${this.#type}`;
		this.#finish(this.#generation, 'transferred');
		const owner = TaskQueue.#owners.get(key);
		if (owner && owner !== this)
		{
			owner.close('transferred');
		}

		const generation = new Generation(key, bindElement, this.#normalizeContext(context));
		this.#generation = generation;
		TaskQueue.#owners.set(key, this);

		try
		{
			this.#render(generation);
			const popup = this.#createPopup(generation);
			generation.setPopup(popup);
			popup.setContent(generation.layout.container);
			popup.setBindElement(bindElement);
			popup.show();
		}
		catch (error)
		{
			this.#finish(generation, 'origin-destroyed', false);

			throw error;
		}

		void this.#load(generation);
	}

	getPopup(): ?Popup
	{
		return this.#generation?.popup ?? null;
	}

	close(reason: TerminalReason = 'closed'): void
	{
		this.#finish(this.#generation, reason);
	}

	destroy(reason: TerminalReason = 'origin-destroyed'): void
	{
		this.#finish(this.#generation, reason);
	}

	#normalizeContext(context: ?OpeningContext): OpeningContext
	{
		if (!Type.isObject(context))
		{
			return {};
		}

		return {
			resolveReturnFocus: Type.isFunction(context.resolveReturnFocus) ? context.resolveReturnFocus : null,
			isOriginAlive: Type.isFunction(context.isOriginAlive) ? context.isOriginAlive : null,
			onTerminal: Type.isFunction(context.onTerminal) ? context.onTerminal : null,
		};
	}

	#createPopup(generation: Generation): Popup
	{
		const popup = new Popup({
			id: `tasks-flow-task-queue-popup-${generation.key}`,
			className: 'tasks-flow__task-queue-popup',
			padding: 2,
			autoHide: true,
			closeByEsc: true,
			ariaLabelledBy: generation.layout.heading.id,
			focusTrap: {
				looped: true,
				isolateOutside: false,
				restoreFocus: false,
				initialFocus: () => generation.layout?.heading ?? null,
			},
			events: {
				onClose: () => {
					this.#finish(generation, 'closed');
				},
				onDestroy: () => {
					if (generation.finished)
					{
						return;
					}

					generation.rememberFocus(this.#hasFocusWithin(popup));
					this.#cleanup(generation);
					queueMicrotask(() => {
						this.#finish(generation, 'closed');
					});
				},
			},
		});

		new QueueSidePanelIntegration(popup);

		return popup;
	}

	#finish(generation: ?Generation, requestedReason: TerminalReason, allowReturn: boolean = true): void
	{
		if (!generation?.markFinished())
		{
			return;
		}

		const popup = generation.popup;
		const container = popup?.getPopupContainer() ?? null;
		const focusInside = generation.focusInside || this.#hasFocusWithin(popup);

		this.#cleanup(generation);
		if (popup && !popup.isDestroyed())
		{
			popup.destroy();
		}

		if (this.#generation === generation)
		{
			this.#generation = null;
			if (TaskQueue.#owners.get(generation.key) === this)
			{
				TaskQueue.#owners.delete(generation.key);
			}
		}

		const reason = this.#resolveReason(generation, requestedReason);
		if (reason === 'closed' && allowReturn && focusInside && this.#isFocusFree(container))
		{
			this.#returnFocus(generation);
		}

		try
		{
			generation.context.onTerminal?.({ reason });
		}
		catch (error)
		{
			this.#consoleError('onTerminal', error);
		}
	}

	#resolveReason(generation: Generation, requestedReason: TerminalReason): TerminalReason
	{
		if (requestedReason !== 'closed' || !generation.context.isOriginAlive)
		{
			return requestedReason;
		}

		try
		{
			return generation.context.isOriginAlive() === false ? 'origin-destroyed' : 'closed';
		}
		catch
		{
			return 'origin-destroyed';
		}
	}

	#cleanup(generation: Generation): void
	{
		const handlers = generation.deactivate();
		if (handlers && generation.layout)
		{
			const { list, action, close } = generation.layout;
			Event.unbind(list, 'scroll', handlers.scroll);
			Event.unbind(action, 'click', handlers.action);
			Event.unbind(close, 'click', handlers.close);
		}
	}

	#returnFocus(generation: Generation): void
	{
		let target = null;
		try
		{
			target = generation.context.resolveReturnFocus
				? generation.context.resolveReturnFocus()
				: generation.bindElement
			;
		}
		catch
		{
			return;
		}

		if (
			Type.isElementNode(target)
			&& InteractivityChecker.isFocusable(target)
			&& !InteractivityChecker.isDisabled(target)
		)
		{
			FocusNavigator.restoreFocus(target, { preventScroll: true });
		}
	}

	#hasFocusWithin(popup: ?Popup): boolean
	{
		// main.popup marks itself destroyed before onDestroy, but keeps its container until the handlers return.
		const container = popup?.getPopupContainer() ?? null;
		const activeElement = document.activeElement;

		return Boolean(container && activeElement && container.contains(activeElement));
	}

	#isFocusFree(container: ?HTMLElement): boolean
	{
		const activeElement = document.activeElement;

		return (
			!activeElement
			|| activeElement === document.body
			|| activeElement === document.documentElement
			|| !activeElement.isConnected
			|| Boolean(container?.contains(activeElement))
		);
	}

	#render(generation: Generation): void
	{
		headingSerial++;
		const headingId = `tasks-flow-task-queue-heading-${headingSerial}`;
		const label = Text.encode(Loc.getMessage(`${MESSAGE_PREFIX}LABEL_${this.#type}`));
		const status = Text.encode(Loc.getMessage(`${MESSAGE_PREFIX}STATUS_${this.#type}`));
		const closeLabel = Text.encode(Loc.getMessage(`${MESSAGE_PREFIX}ARIA_CLOSE`));

		const layout = Tag.render`
			<div ref="container" class="tasks-flow__task-queue-popup_container" data-testid="flow-task-queue">
				<button
					ref="close"
					type="button"
					class="popup-window-close-icon tasks-flow__task-queue-popup_close"
					aria-label="${closeLabel}"
					data-testid="flow-task-queue-close"
				>
					<span class="ui-icon-set --cross-l --hoverable-default" style="--ui-icon-set__icon-size: 24px;" aria-hidden="true"></span>
				</button>
				<h2 ref="heading" id="${headingId}" class="tasks-flow__task-queue-popup_label" tabindex="-1" data-testid="flow-task-queue-heading">${label}</h2>
				<div class="tasks-flow__task-queue-popup_status-counter-box">
					<span class="tasks-flow__task-queue-popup_status">${status}</span>
					<span ref="counterBox" class="tasks-flow__total-task-counter-container ui-counter" hidden>
						<span ref="counter" class="tasks-flow__total-task-counter ui-counter-inner" aria-hidden="true"></span>
					</span>
					<span ref="counterText" class="tasks-flow__task-queue-popup_hidden-text" data-testid="flow-task-queue-total"></span>
				</div>
				<div class="tasks-flow__task-queue-popup_delimiter"></div>
				<div ref="list" class="tasks-flow__task-queue-popup_inner" role="list" aria-busy="false" hidden data-testid="flow-task-queue-list"></div>
				<div ref="status" class="tasks-flow__task-queue-popup_message" role="status" tabindex="-1" data-testid="flow-task-queue-status"></div>
				<button ref="action" type="button" class="popup-window-button popup-window-button-link tasks-flow__task-queue-popup_action" hidden data-testid="flow-task-queue-action"></button>
			</div>
		`;

		const handlers = {
			scroll: () => {
				const { list } = layout;
				const nearEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 1;
				if (nearEnd && !generation.failed)
				{
					void this.#load(generation);
				}
			},
			action: (event: MouseEvent) => {
				event.preventDefault();
				void this.#load(generation);
			},
			close: () => {
				this.#finish(generation, 'closed');
			},
		};

		Event.bind(layout.list, 'scroll', handlers.scroll);
		Event.bind(layout.action, 'click', handlers.action);
		Event.bind(layout.close, 'click', handlers.close);

		generation.attach(layout, handlers);
	}

	async #load(generation: Generation): Promise<void>
	{
		if (!generation.canLoad())
		{
			return;
		}

		generation.startRequest();
		this.#setState(generation, 'loading');

		try
		{
			const response = await ajax.runAction(`tasks.flow.Task.${ENDPOINTS[this.#type]}.list`, {
				data: {
					flowData: { id: this.#flowId },
					ago: { days: 30 },
				},
				navigation: {
					page: generation.page,
					size: PAGE_SIZE,
				},
			});

			if (generation.active)
			{
				this.#commit(generation, response);
			}
		}
		catch (error)
		{
			if (generation.active)
			{
				generation.failRequest();
				this.#setState(generation, 'error');
				this.#consoleError('getList', error);
			}
		}
	}

	#commit(generation: Generation, response: Object): void
	{
		const { tasks, totalCount } = this.#parseResponse(response);
		const lines = tasks.map((task: LineData) => new Line(task).render());

		generation.commitPage(lines.length);
		Dom.append(this.#createFragment(lines), generation.layout.list);
		this.#setTotalCount(generation, totalCount);

		let state = 'ready';
		if (generation.count === 0)
		{
			state = 'empty';
		}
		else if (generation.ended)
		{
			state = 'end';
		}
		this.#setState(generation, state);
	}

	#parseResponse(response: Object): { tasks: LineData[], totalCount: number }
	{
		const tasks = response?.data?.tasks;
		const totalCount = response?.data?.totalCount;

		if (
			response?.status !== 'success'
			|| !Type.isArray(tasks)
			|| !Type.isNumber(totalCount)
			|| !Number.isFinite(totalCount)
			|| totalCount < 0
		)
		{
			throw new Error('TaskQueue: invalid response');
		}

		return { tasks, totalCount };
	}

	#createFragment(elements: HTMLElement[]): DocumentFragment
	{
		const fragment = document.createDocumentFragment();
		elements.forEach((element: HTMLElement) => fragment.append(element));

		return fragment;
	}

	#setTotalCount(generation: Generation, totalCount: number): void
	{
		const { counterBox, counter, counterText } = generation.layout;

		counter.textContent = totalCount > 99 ? '99+' : String(totalCount);
		counterText.textContent = Loc.getMessage(`${MESSAGE_PREFIX}ARIA_TOTAL_COUNT`, {
			'#COUNT#': totalCount,
		});
		counterBox.hidden = false;
	}

	#setState(generation: Generation, state: State): void
	{
		const { list, status, action } = generation.layout;
		const statusMessages = {
			loading: 'LOADING',
			empty: 'EMPTY',
			end: 'END',
			error: 'ERROR',
		};
		const actionMessages = {
			ready: 'LOAD_MORE',
			error: 'RETRY',
		};

		list.hidden = generation.count === 0;
		Dom.attr(list, 'aria-busy', state === 'loading' ? 'true' : 'false');
		status.textContent = statusMessages[state] ? Loc.getMessage(`${MESSAGE_PREFIX}${statusMessages[state]}`) : '';

		if (state === 'loading')
		{
			Dom.attr(action, 'aria-disabled', 'true');

			return;
		}

		Dom.attr(action, 'aria-disabled', null);

		const actionMessage = actionMessages[state];
		if (actionMessage)
		{
			action.textContent = Loc.getMessage(`${MESSAGE_PREFIX}${actionMessage}`);
			action.hidden = false;

			return;
		}

		if (document.activeElement === action)
		{
			status.focus({ preventScroll: true });
		}
		action.hidden = true;
	}

	#consoleError(action: string, error: any): void
	{
		console.error(`TaskQueue: ${action} error`, error);
	}
}
