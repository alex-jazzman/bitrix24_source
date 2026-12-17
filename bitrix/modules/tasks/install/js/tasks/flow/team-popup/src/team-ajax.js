import { ajax, Type } from 'main.core';
import { type MemberData } from './team-member';

export type TeamNavigation = {
	page: number,
	pageSize: number,
	hasMore: boolean,
	nextPage: number | null,
};

type TeamPage = {
	page: MemberData[],
	members: MemberData[],
	navigation: TeamNavigation,
};

export class TeamAjax
{
	#flowId: number;
	#pageSize: number = 10;
	#pages: Map<number, TeamPage> = new Map();
	#pending: Map<number, Promise<TeamPage>> = new Map();

	constructor(flowId: number)
	{
		this.#flowId = flowId;
	}

	async get(page: number = 1): Promise<TeamPage>
	{
		if (this.#pages.has(page))
		{
			return this.#pages.get(page);
		}

		if (!this.#pending.has(page))
		{
			const request = this.#request(page).finally(() => this.#pending.delete(page));
			this.#pending.set(page, request);
		}

		return this.#pending.get(page);
	}

	async #request(page: number): Promise<TeamPage>
	{
		const { data } = await ajax.runAction('tasks.flow.Team.list', {
			data: { flowData: { id: this.#flowId }, withNavigation: true },
			navigation: { page, size: this.#pageSize },
		});

		if (!this.#isValidPage(data, page))
		{
			throw new Error('TeamPopup: invalid team page response');
		}

		const members = data.members.map((member) => this.#normalizeMember(member));
		const result = {
			page: members,
			members,
			navigation: data.navigation,
		};
		this.#pages.set(page, result);

		return result;
	}

	#isValidPage(data, page: number): boolean
	{
		if (!Type.isPlainObject(data) || !Type.isArray(data.members) || !Type.isPlainObject(data.navigation))
		{
			return false;
		}

		const { navigation } = data;
		const validNavigation = navigation.page === page
			&& navigation.pageSize === this.#pageSize
			&& Type.isBoolean(navigation.hasMore)
			&& (navigation.hasMore ? navigation.nextPage === page + 1 : Type.isNull(navigation.nextPage))
		;

		return validNavigation && data.members.every((member) => this.#isValidMember(member));
	}

	#isValidMember(member): boolean
	{
		return Type.isPlainObject(member)
			&& (Type.isStringFilled(member.id) || (Type.isInteger(member.id) && member.id > 0))
			&& Type.isString(member.name)
			&& (Type.isNull(member.workPosition) || Type.isString(member.workPosition))
		;
	}

	#normalizeMember(member): MemberData
	{
		return {
			id: member.id,
			name: member.name,
			avatar: Type.isStringFilled(member.avatar) ? member.avatar : null,
			workPosition: member.workPosition,
			pathToProfile: Type.isString(member.pathToProfile) ? member.pathToProfile : '',
		};
	}
}
