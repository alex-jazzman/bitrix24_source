import { Dom, Loc, Tag, Text } from 'main.core';

import './css/member.css';

export type MemberData = {
	id: number,
	name: string,
	avatar: string,
	pathToProfile: string,
};

export class Member
{
	#id: number;
	#name: string;
	#avatar: string;
	#pathToProfile: string;

	constructor(data: MemberData)
	{
		this.#id = parseInt(data.id, 10);
		this.#name = data.name;
		this.#avatar = data.avatar;
		this.#pathToProfile = data.pathToProfile;
	}

	render(roleMessageId: string = 'TASKS_FLOW_TASK_QUEUE_POPUP_ARIA_RESPONSIBLE'): HTMLElement
	{
		const label = Loc.getMessage(roleMessageId, { '#NAME#': this.#name ?? '' });

		return Tag.render`
			<div class="tasks-flow__task-queue-member" data-id="tasks-flow-task-queue-member-${this.getId()}">
				${this.#renderAvatar(label)}
			</div>
		`;
	}

	#renderAvatar(label: string): HTMLElement
	{
		const { root, photo } = Tag.render`
			<a
				href="${Text.encode(this.getPathToProfile())}"
				class="tasks-flow__task-queue-member_avatar ui-icon ui-icon-common-user"
				aria-label="${Text.encode(label)}"
			>
				<i ref="photo" aria-hidden="true"></i>
			</a>
		`;

		if (this.getAvatar())
		{
			Dom.style(photo, 'background-image', `url("${encodeURI(this.getAvatar())}")`);
		}

		return root;
	}

	getId(): number
	{
		return this.#id;
	}

	getName(): string
	{
		return this.#name;
	}

	getAvatar(): string
	{
		return this.#avatar;
	}

	getPathToProfile(): string
	{
		return this.#pathToProfile;
	}
}
