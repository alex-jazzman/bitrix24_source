import {Dom, Event, Loc, Tag, Text} from 'main.core';
import {EventEmitter} from 'main.core.events';

import {Sprint} from '../sprint';
import {Culture} from '../../../utility/culture';

import {announceResult} from './announcer';

const START_LABEL_PHRASE = 'TASKS_SCRUM_SPRINT_HEADER_DATE_START_BUTTON';
const END_LABEL_PHRASE = 'TASKS_SCRUM_SPRINT_HEADER_DATE_END_BUTTON';
const START_CHANGED_PHRASE = 'TASKS_SCRUM_SPRINT_HEADER_DATE_START_CHANGED';
const END_CHANGED_PHRASE = 'TASKS_SCRUM_SPRINT_HEADER_DATE_END_CHANGED';
const START_TEST_ID = 'scrum-sprint-header-date-start';
const END_TEST_ID = 'scrum-sprint-header-date-end';

// The calendar is a page-wide singleton reusing a single popup, so the expanded anchor and the
// subscription to its closing are shared by every sprint header rendered on the screen.
let expandedAnchor: ?HTMLElement = null;
let isCalendarCloseBound: boolean = false;

function setAnchorExpanded(anchor: ?HTMLElement, isExpanded: boolean)
{
	if (anchor)
	{
		Dom.attr(anchor, 'aria-expanded', isExpanded ? 'true' : 'false');
	}
}

function collapseAnchor()
{
	setAnchorExpanded(expandedAnchor, false);

	expandedAnchor = null;
}

function expandAnchor(anchor: HTMLElement)
{
	collapseAnchor();

	expandedAnchor = anchor;

	setAnchorExpanded(anchor, true);
}

function bindCalendarClose(calendar)
{
	if (isCalendarCloseBound || !calendar || !calendar.popup)
	{
		return;
	}

	isCalendarCloseBound = true;

	calendar.popup.subscribe('onClose', collapseAnchor);
}

function getAnchorLabel(labelPhrase: string, formattedDate: string): string
{
	return Loc.getMessage(labelPhrase, {'#date#': formattedDate});
}

function renderAnchor(
	modifierClass: string,
	testId: string,
	labelPhrase: string,
	formattedDate: string,
	isEditable: boolean
): HTMLElement
{
	if (!isEditable)
	{
		return Tag.render`
			<span class="tasks-scrum__sprint--date-value ${modifierClass}" data-testid="${testId}">
				${Text.encode(formattedDate)}
			</span>
		`;
	}

	return Tag.render`
		<button
			type="button"
			class="tasks-scrum__sprint--date ${modifierClass}"
			aria-haspopup="dialog"
			aria-expanded="false"
			aria-label="${Text.encode(getAnchorLabel(labelPhrase, formattedDate))}"
			data-testid="${testId}"
		>${Text.encode(formattedDate)}</button>
	`;
}

export class Date extends EventEmitter
{
	constructor(sprint: Sprint)
	{
		super(sprint);

		this.setEventNamespace('BX.Tasks.Scrum.Sprint.Header.Date');

		this.sprint = sprint;

		this.node = null;
	}

	render(): ?HTMLElement
	{
		if (this.sprint.isActive() || this.sprint.isCompleted())
		{
			return '';
		}

		this.node = Tag.render`
			<div class="tasks-scrum__sprint--date-container" data-testid="scrum-sprint-header-date">
				${renderAnchor(
					'--start',
					START_TEST_ID,
					START_LABEL_PHRASE,
					Date.getFormattedDateStart(this.sprint),
					this.sprint.canManage()
				)}
				<div class="tasks-scrum__sprint--date-separator"> - </div>
				${renderAnchor(
					'--end',
					END_TEST_ID,
					END_LABEL_PHRASE,
					Date.getFormattedDateEnd(this.sprint),
					this.sprint.canManage()
				)}
				<input
					type="hidden"
					name="dateStart"
					value="${Text.encode(this.sprint.getDateStartFormatted())}"
					data-testid="${START_TEST_ID}-input"
				>
				<input
					type="hidden"
					name="dateEnd"
					value="${Text.encode(this.sprint.getDateEndFormatted())}"
					data-testid="${END_TEST_ID}-input"
				>
			</div>
		`;

		this.bindEvents();

		return this.node;
	}

	getNode(): ?HTMLElement
	{
		return this.node;
	}

	bindEvents()
	{
		if (!this.sprint.canManage() || this.sprint.isActive() || this.sprint.isCompleted())
		{
			return;
		}

		const parentPopup = this.node.closest('.popup-window');

		const customBlur = () => {
			BX.calendar.get().popup.close();
		};

		const showCalendar = (node, field) => {
			expandAnchor(node);

			// The calendar blurs its anchor synchronously, so the focus is taken back right after.
			const wasAnchorFocused = (document.activeElement === node);

			/* eslint-disable */
			const calendar = BX.calendar({
				node: node,
				field: field,
				bTime: false,
				bHideTime: false
			});
			/* eslint-enable */

			if (wasAnchorFocused)
			{
				node.focus();
			}

			bindCalendarClose(calendar);

			if (parentPopup)
			{
				Event.bindOnce(parentPopup, 'click', customBlur);
			}
		};

		const updateDateNode = (node, labelPhrase, value) => {
			/* eslint-disable */
			const formattedDate = BX.date.format(
				Culture.getInstance().getDayMonthFormat(),
				Math.floor(BX.parseDate(value).getTime() / 1000)
			);
			/* eslint-enable */

			node.textContent = formattedDate;

			Dom.attr(node, 'aria-label', getAnchorLabel(labelPhrase, formattedDate));
		};
		const sendRequest = (data) => {
			this.emit('changeSprintDeadline', data);
		};

		const dateStartNode = this.node.querySelector('.--start');
		const dateEndNode = this.node.querySelector('.--end');
		const dateStartInput = this.node.querySelector('input[name="dateStart"]');
		const dateEndInput = this.node.querySelector('input[name="dateEnd"]');

		Event.bind(this.node, 'click', (event) => {
			const target = event.target;
			if (target.classList.contains('--start'))
			{
				showCalendar(target, dateStartInput);
			}
			else if (target.classList.contains('--end'))
			{
				showCalendar(target, dateEndInput);
			}
			event.stopPropagation();
		});
		Event.bind(dateStartInput, 'change', (event) => {
			const value = event.target.value;
			updateDateNode(dateStartNode, START_LABEL_PHRASE, value);
			sendRequest({
				sprintId: this.sprint.getId(),
				dateStart: Math.floor(BX.parseDate(value).getTime() / 1000)
			});
			announceResult(START_CHANGED_PHRASE, true);
			if (parentPopup)
			{
				Event.unbind(parentPopup, 'click', customBlur);
			}
		});
		Event.bind(dateEndInput, 'change', (event) => {
			const value = event.target.value;
			updateDateNode(dateEndNode, END_LABEL_PHRASE, value);
			sendRequest({
				sprintId: this.sprint.getId(),
				dateEnd: Math.floor(BX.parseDate(value).getTime() / 1000)
			});
			announceResult(END_CHANGED_PHRASE, true);
			if (parentPopup)
			{
				Event.unbind(parentPopup, 'click', customBlur);
			}
		});
	}

	getWeeks()
	{
		const weekCount = (parseInt(this.sprint.getDefaultSprintDuration(), 10) / 604800);

		if (weekCount > 5)
		{
			return weekCount + ' ' + Loc.getMessage('TASKS_SCRUM_DATE_WEEK_NAME_3');
		}
		else if (weekCount === 1)
		{
			return weekCount + ' ' + Loc.getMessage('TASKS_SCRUM_DATE_WEEK_NAME_1');
		}
		else
		{
			return weekCount + ' ' + Loc.getMessage('TASKS_SCRUM_DATE_WEEK_NAME_2');
		}
	}

	static getFormattedDateStart(sprint: Sprint): string
	{
		/* eslint-disable */
		return BX.date.format(Culture.getInstance().getDayMonthFormat(), sprint.getDateStart(), null, true);
		/* eslint-enable */
	}

	static getFormattedTitleDatePeriod(sprint: Sprint): string
	{
		return Date.getFormattedDateStart(sprint) + ' - ' + Date.getFormattedDateEnd(sprint);
	}

	static getFormattedDateEnd(sprint: Sprint): string
	{
		/* eslint-disable */
		return BX.date.format(Culture.getInstance().getDayMonthFormat(), sprint.getDateEnd(), null, true);
		/* eslint-enable */
	}
}
