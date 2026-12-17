import { ajax } from 'main.core';
import { type GroupName, type GroupsResult, type ListFilter, type ListParams } from '../../model/installed-groups';

export class InstalledGroupsService
{
	#getParams: () => ListParams;

	constructor(getParams: () => ListParams)
	{
		this.#getParams = getParams;
	}

	async load(filter: ListFilter, order: ListFilter, page: number, group?: GroupName): Promise<GroupsResult>
	{
		const params = this.#getParams();
		const response = await ajax.runComponentAction(params.COMPONENT_NAME, 'filterApps', {
			mode: 'class',
			signedParameters: [],
			data: { params, filter, order, page, ...(group ? { group } : {}) },
		});

		return response.data;
	}
}
