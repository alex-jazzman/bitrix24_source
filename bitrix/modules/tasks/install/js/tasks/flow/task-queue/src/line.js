import { Tag, Text } from 'main.core';
import { Member, type MemberData } from './member';

import './css/line.css';

export type LineData = {
	serial: number,
	title: string,
	url: string,
	createdBy: number,
	creator: MemberData,
	responsibleId: number,
	responsible: MemberData,
	timeInStatus: {
		formatted: string,
	},
	canRead: boolean,
};

export class Line
{
	#serial: number;
	#title: string;
	#url: string;
	#creator: Member;
	#responsible: Member;
	#timeInStatus: string;
	#canRead: boolean;

	constructor(lineData: LineData)
	{
		this.#serial = parseInt(lineData.serial, 10);
		this.#creator = new Member(lineData.creator);
		this.#responsible = new Member(lineData.responsible);
		this.#timeInStatus = lineData.timeInStatus.formatted;
		this.#title = lineData.title;
		this.#url = lineData.url;
		this.#canRead = Boolean(lineData.canRead);
	}

	render(): HTMLElement
	{
		const timeInStatus = Text.encode(this.#timeInStatus);

		return Tag.render`
			<div class="tasks-flow__task-queue-line-container" role="listitem">
				<div class="tasks-flow__task-queue-line">
					<span class="tasks-flow__task-queue-line_number">${this.#getSerial()}</span>
					${this.#getTitleElement()}
					<span class="tasks-flow__task-queue-line_time" title="${timeInStatus}">${timeInStatus}</span>
				</div>
				<div class="tasks-flow__task-queue-line-avatars">
					<div class="tasks-flow__task-queue-line_avatar">${this.#creator.render('TASKS_FLOW_TASK_QUEUE_POPUP_ARIA_CREATOR')}</div>
					<span class="ui-icon-set --chevron-right tasks-flow__task-queue-line_arrow" aria-hidden="true"></span>
					<div class="tasks-flow__task-queue-line_avatar">${this.#responsible.render('TASKS_FLOW_TASK_QUEUE_POPUP_ARIA_RESPONSIBLE')}</div>
				</div>
			</div>
		`;
	}

	#getTitleElement(): HTMLElement
	{
		const title = Text.encode(this.#title);

		if (this.#canRead)
		{
			return Tag.render`<a class="tasks-flow__task-queue-line_title-access" href="${Text.encode(this.#url)}">${title}</a>`;
		}

		return Tag.render`<span class="tasks-flow__task-queue-line_title">${title}</span>`;
	}

	#getSerial(): string
	{
		if (this.#serial < 10)
		{
			return `0${this.#serial}`;
		}

		return String(this.#serial);
	}
}
