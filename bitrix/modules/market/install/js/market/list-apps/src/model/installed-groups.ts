export type GroupName = 'main' | 'immune';
export type AppCard = Record<string, unknown>;
export type GroupPage = {
	apps: AppCard[];
	pages: number;
	cur_page: number;
	apps_count: number;
};
export type GroupState = GroupPage & { loading: boolean; error: boolean };
export type GroupsState = {
	main: GroupState;
	immune: GroupState;
	generation: number;
	grouped: boolean;
};
export type GroupsResult = {
	groups?: Partial<Record<GroupName, GroupPage>>;
	apps?: AppCard[];
	apps_count?: number;
	cur_page?: number;
	pages?: number;
};
export type ListParams = { COMPONENT_NAME: string; [key: string]: unknown };
export type ListFilter = Record<string, unknown>;

export function createGroupState(): GroupState
{
	return { apps: [], pages: 0, cur_page: 1, apps_count: 0, loading: false, error: false };
}

export function createGroupsState(): GroupsState
{
	return { main: createGroupState(), immune: createGroupState(), generation: 0, grouped: false };
}

export function replaceGroup(state: GroupState, page: GroupPage): void
{
	Object.assign(state, page, { apps: [...page.apps], loading: false, error: false });
}
