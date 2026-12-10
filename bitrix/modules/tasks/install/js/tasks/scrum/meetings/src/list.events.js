import { Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';

import { CreatedEvent, CreatedEventType } from './created.event';
import { Culture } from './culture';

const LIST_TRANSITION_DURATION_MS = 200;

export class ListEvents extends EventEmitter
{
	constructor()
	{
		super();

		this.setEventNamespace('BX.Tasks.Scrum.ListEvents');

		this.listIsShown = false;

		this.todayEvent = null;

		this.node = null;
		this.listNode = null;
		this.buttonNode = null;
		this.listNodeId = `tasks-scrum-meetings-scheduled-${Text.getRandom()}`;

		this.transitionGeneration = 0;
		this.transitionTimer = null;
	}

	setTodayEvent(todayEvent: ?CreatedEventType)
	{
		this.todayEvent = todayEvent;
	}

	existsTodayEvent(): boolean
	{
		return this.todayEvent !== null;
	}

	render(listEvents: Array<CreatedEventType>): HTMLElement
	{
		this.cancelTransitionCompletion();
		this.listNode = null;
		this.buttonNode = null;

		const hasEvents = listEvents.length > 0;
		const visibility = hasEvents ? '--visible' : '';

		this.listIsShown = hasEvents && !this.existsTodayEvent();

		this.node = Tag.render`
			<div class="tasks-scrum__widget-meetings--plan-content  ${visibility}">
				${hasEvents ? this.renderList(listEvents) : ''}
				${hasEvents ? this.renderButton() : ''}
			</div>
		`;

		return this.node;
	}

	renderList(listEvents: Array<CreatedEventType>)
	{
		const list = new Map();
		const groupedList = new Map();
		const sort = new Map();

		listEvents.forEach((event: CreatedEventType) => {
			const key = this.getFormattedDate(event.from);
			const group = groupedList.has(key) ? groupedList.get(key) : new Set();
			group.add(event);
			sort.set(key, event.from);
			groupedList.set(key, group);
		});
		const sortedMap = new Map([...sort.entries()].sort((first, second) => first[1] - second[1]));
		[...sortedMap.keys()]
			.forEach((key: string) => {
				list.set(key, groupedList.get(key));
			})
		;

		this.listNode = Tag.render`
			<div class="tasks-scrum__widget-meetings--plan" id="${this.listNodeId}">
				${this.renderSeparator()}
				${this.renderEvents(list)}
			</div>
		`;

		this.applyListStateWithoutAnimation();

		return this.listNode;
	}

	renderSeparator(): ?HTMLElement
	{
		if (!this.existsTodayEvent())
		{
			return '';
		}

		return Tag.render`
			<div class="tasks-scrum__widget-meetings--header-separator">
				<span>${Loc.getMessage('TSM_PLANNING_EVENTS_TITLE')}</span>
			</div>
		`;
	}

	renderEvents(list: Map<string, Set<CreatedEventType>>): ?HTMLElement
	{
		if (list.size === 0)
		{
			return '';
		}

		return Tag.render`
			<ul class="tasks-scrum__widget-meetings--timetable-wrapper" role="list">
				${
					[...list.entries()].map(([date, group], index: number) => {
						const dateTitleId = `${this.listNodeId}-date-${index}`;

						return Tag.render`
							<li class="tasks-scrum__widget-meetings--timetable-day">
								<div class="tasks-scrum__widget-meetings--timetable-title" id="${dateTitleId}">
									${Text.encode(date)}
								</div>
								<ul
									class="tasks-scrum__widget-meetings--timetable-list"
									role="list"
									aria-labelledby="${dateTitleId}"
								>
									${
										[...group.values()]
											.map((event: CreatedEventType) => {
												const createdEvent = new CreatedEvent();
												createdEvent.subscribe('showView', (baseEvent: BaseEvent) => {
													this.emit('showView', baseEvent.getData());
												});

												return Tag.render`
													<li class="tasks-scrum__widget-meetings--timetable-item">
														${createdEvent.render(event)}
													</li>
												`;
											})
									}
								</ul>
							</li>
						`;
					})
				}
			</ul>
		`;
	}

	renderButton(): ?HTMLElement
	{
		const buttonBox = Tag.render`
			<div class="tasks-scrum__widget-meetings-btn-box-center ">
				<button
					type="button"
					class="tasks-scrum__widget-meetings--plan-btn ui-qr-popupcomponentmaker__btn --border --visible"
					data-role="toggle-list-events"
					data-testid="scrum-meetings-scheduled-toggle"
					aria-controls="${this.listNodeId}"
					aria-expanded="${this.listIsShown ? 'true' : 'false'}"
				>
					${this.getButtonText()}
				</button>
			</div>
		`;

		this.buttonNode = buttonBox.querySelector('button');
		Event.bind(this.buttonNode, 'click', this.toggleList.bind(this));

		return buttonBox;
	}

	toggleList()
	{
		this.listIsShown = !this.listIsShown;
		this.syncButtonState();
		this.cancelTransitionCompletion();

		if (this.listIsShown)
		{
			this.showList();
		}
		else
		{
			this.hideList();
		}
	}

	syncButtonState()
	{
		this.buttonNode.textContent = this.getButtonText();
		this.buttonNode.setAttribute('aria-expanded', this.listIsShown ? 'true' : 'false');
	}

	applyListStateWithoutAnimation()
	{
		if (this.listIsShown)
		{
			this.listNode.hidden = false;
			this.listNode.removeAttribute('inert');
			this.listNode.setAttribute('aria-hidden', 'false');
			Dom.style(this.listNode, 'height', 'auto');
			Dom.addClass(this.listNode, '--visible');

			return;
		}

		this.listNode.setAttribute('inert', '');
		this.listNode.setAttribute('aria-hidden', 'true');
		Dom.style(this.listNode, 'height', '0');
		Dom.removeClass(this.listNode, '--visible');
		this.listNode.hidden = true;
	}

	showList()
	{
		this.listNode.hidden = false;
		this.listNode.removeAttribute('inert');
		this.listNode.setAttribute('aria-hidden', 'false');

		if (this.prefersReducedMotion())
		{
			Dom.addClass(this.listNode, '--visible');
			Dom.style(this.listNode, 'height', 'auto');

			return;
		}

		const currentHeight = this.listNode.getBoundingClientRect().height;
		Dom.style(this.listNode, 'height', `${currentHeight}px`);
		this.listNode.getBoundingClientRect();

		Dom.addClass(this.listNode, '--visible');
		Dom.style(this.listNode, 'height', `${this.listNode.scrollHeight}px`);
		this.scheduleTransitionCompletion(() => {
			if (this.listIsShown)
			{
				Dom.style(this.listNode, 'height', 'auto');
			}
		});
	}

	hideList()
	{
		this.listNode.setAttribute('inert', '');
		this.listNode.setAttribute('aria-hidden', 'true');

		if (this.prefersReducedMotion())
		{
			Dom.removeClass(this.listNode, '--visible');
			Dom.style(this.listNode, 'height', '0');
			this.listNode.hidden = true;

			return;
		}

		const currentHeight = this.listNode.getBoundingClientRect().height;
		Dom.style(this.listNode, 'height', `${currentHeight}px`);
		this.listNode.getBoundingClientRect();

		Dom.removeClass(this.listNode, '--visible');
		Dom.style(this.listNode, 'height', '0');
		this.scheduleTransitionCompletion(() => {
			if (!this.listIsShown)
			{
				this.listNode.hidden = true;
			}
		});
	}

	prefersReducedMotion(): boolean
	{
		return Type.isFunction(window.matchMedia)
			&& window.matchMedia('(prefers-reduced-motion: reduce)').matches
		;
	}

	scheduleTransitionCompletion(completion: () => void)
	{
		const transitionGeneration = this.transitionGeneration;
		this.transitionTimer = window.setTimeout(
			() => this.completeTransition(transitionGeneration, completion),
			LIST_TRANSITION_DURATION_MS,
		);
	}

	completeTransition(transitionGeneration: number, completion: () => void)
	{
		if (transitionGeneration !== this.transitionGeneration)
		{
			return;
		}

		this.transitionGeneration++;
		this.clearTransitionTimer();
		completion();
	}

	cancelTransitionCompletion()
	{
		this.transitionGeneration++;
		this.clearTransitionTimer();
	}

	clearTransitionTimer()
	{
		if (this.transitionTimer !== null)
		{
			window.clearTimeout(this.transitionTimer);
			this.transitionTimer = null;
		}
	}

	getButtonText(): string
	{
		if (this.listIsShown)
		{
			return Loc.getMessage('TSM_MEETINGS_SCHEDULED_BUTTON_HIDE');
		}
		else
		{
			return Loc.getMessage('TSM_MEETINGS_SCHEDULED_BUTTON');
		}
	}

	getFormattedDate(ts: number): string
	{
		/* eslint-disable */
		return BX.date.format(Culture.getInstance().getDayMonthFormat(), ts, null, true);
		/* eslint-enable */
	}
}
