import { Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';

import { Culture } from './culture';

export type CreatedEventType = {
	id: number,
	name: string,
	color: string,
	from: number,
	to: number,
	repeatable: boolean
}

export class CreatedEvent extends EventEmitter
{
	constructor()
	{
		super();

		this.setEventNamespace('BX.Tasks.Scrum.CreatedEvent');

		this.node = null;
	}

	render(event: ?CreatedEventType): ?HTMLElement
	{
		if (event === null)
		{
			return '';
		}

		event.color = (event.color === '' ? '#86b100' : event.color);

		const colorBorder = this.convertHexToRGBA(event.color, 0.5);
		const colorBackground = this.convertHexToRGBA(event.color, 0.15);
		const idPrefix = `tasks-scrum-meetings-event-${event.id}-${Text.getRandom()}`;
		const eventNameId = `${idPrefix}-name`;
		const eventTimeId = `${idPrefix}-time`;
		const eventRepetitionId = `${idPrefix}-repetition`;
		const formattedTime = this.getFormattedTime(event.from, event.to);

		this.node = Tag.render`
			<button
				type="button"
				class="tasks-scrum__widget-meetings--timetable-content"
				style="background: ${colorBackground}; --meetings-border-color: ${colorBorder};"
				data-testid="scrum-meetings-event-${event.id}"
			>
				<div class="tasks-scrum__widget-meetings--timetable-navigation">
					<div class="tasks-scrum__widget-meetings--timetable-time" id="${eventTimeId}">
						${formattedTime}
					</div>
					${this.renderVideoCallButton()}
				</div>
				<div class="tasks-scrum__widget-meetings--timetable-name" id="${eventNameId}">
					${Text.encode(event.name)}
				</div>
				${event.repeatable ? this.renderRepetition(eventRepetitionId) : ''}
			</button>
		`;
		Dom.attr(this.node, 'aria-label', Loc.getMessage('TSM_MEETINGS_EVENT_ACCESSIBLE_NAME', {
			'#EVENT_DATE#': BX.date.format(Culture.getInstance().getLongDateFormat(), event.from, null, true),
			'#EVENT_TIME#': formattedTime,
			'#EVENT_NAME#': event.name,
		}));
		if (event.repeatable)
		{
			Dom.attr(this.node, 'aria-describedby', eventRepetitionId);
		}

		Event.bind(this.node, 'click', this.requestCalendarEventOpen.bind(this, event));

		return this.node;
	}

	requestCalendarEventOpen(event: CreatedEventType, clickEvent: MouseEvent)
	{
		const actionNode = clickEvent.currentTarget;
		if (!Type.isElementNode(actionNode) || !actionNode.isConnected)
		{
			return;
		}

		this.emit('showView', {
			event,
			actionNode,
		});
	}

	renderVideoCallButton(): ?HTMLElement
	{
		return '';

		const videoCallUiClasses = 'ui-btn-split ui-btn-light-border ui-btn-xs ui-btn-light ui-btn-no-caps';

		return Tag.render`
			<div class="tasks-scrum__widget-meetings--timetable-video-call ${videoCallUiClasses}">
				<button class="ui-btn-main">
					${Loc.getMessage('TSM_VIDEO_CALL_BUTTON')}
				</button>
				<div class="ui-btn-menu"></div>
			</div>
		`;
	}

	renderRepetition(repetitionId: string): ?HTMLElement
	{
		return Tag.render`
			<div class="tasks-scrum__widget-meetings--timetable-repetition" id="${repetitionId}">
				<i
					class="tasks-scrum__widget-meetings--timetable-repetition-icon"
					aria-hidden="true"
				></i>
				<span>${Loc.getMessage('TSM_REPETITION_TITLE')}</span>
			</div>
		`;
	}

	convertHexToRGBA(hexCode, opacity)
	{
		let hex = hexCode.replace('#', '');

		if (hex.length === 3)
		{
			hex = `${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}`;
		}

		const r = parseInt(hex.substring(0, 2), 16);
		const g = parseInt(hex.substring(2, 4), 16);
		const b = parseInt(hex.substring(4, 6), 16);

		return `rgba(${r},${g},${b},${opacity})`;
	}

	getFormattedTime(from: number, to: number): string
	{
		/* eslint-disable */
		return `${BX.date.format(Culture.getInstance().getShortTimeFormat(), from, null, true)
			} - ${BX.date.format(Culture.getInstance().getShortTimeFormat(), to, null, true)}`
		;
		/* eslint-enable */
	}
}
