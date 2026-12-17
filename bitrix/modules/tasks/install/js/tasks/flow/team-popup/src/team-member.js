import { Dom, Tag, Text, Type } from 'main.core';

export type MemberData = {
	id: string | number,
	name: string,
	avatar: string | null,
	workPosition: string | null,
	pathToProfile: string,
};

export class TeamMember
{
	#data: MemberData;

	constructor(data: MemberData)
	{
		this.#data = data;
	}

	render(): HTMLElement
	{
		return Tag.render`
			<li class="tasks-flow__team-popup_member"
				data-id="tasks-flow-team-popup-member-${Text.encode(String(this.#data.id))}">
				<a class="tasks-flow__team-popup_member-link" href="${Text.encode(this.#data.pathToProfile)}">
					${this.#renderIcon()}
					<span class="tasks-flow__team-popup_member-name-content">
						<span class="tasks-flow__team-popup_member-name">${Text.encode(this.#data.name)}</span>
						${this.#renderWorkPosition()}
					</span>
				</a>
			</li>
		`;
	}

	#renderIcon(): HTMLElement
	{
		const icon = Tag.render`
			<span class="tasks-flow__team-popup_member-avatar ui-icon ui-icon-common-user" aria-hidden="true">
				<i></i>
			</span>
		`;
		if (Type.isStringFilled(this.#data.avatar))
		{
			Dom.style(icon.firstElementChild, 'background-image', `url("${encodeURI(this.#data.avatar)}")`);
		}

		return icon;
	}

	#renderWorkPosition(): HTMLElement | string
	{
		if (!Type.isStringFilled(this.#data.workPosition))
		{
			return '';
		}

		return Tag.render`
			<span class="tasks-flow__team-popup_member-position">${Text.encode(this.#data.workPosition)}</span>
		`;
	}
}
