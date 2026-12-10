import { Core } from 'im.v2.application.core';
import { runAction } from 'im.v2.lib.rest';
import { Logger } from 'im.v2.lib.logger';

import { RestMethod } from 'imopenlines.v2.const';

import { type RawDepartment } from '../types/rest';

let loadPromise: Promise<RawDepartment[]> | null = null;

export class DepartmentService
{
	loadList(): Promise<RawDepartment[]>
	{
		const store = Core.getStore();
		const departmentList = store.getters['openLines/department/getList']();
		if (departmentList.length > 0)
		{
			return Promise.resolve(departmentList);
		}

		if (loadPromise)
		{
			return loadPromise;
		}

		loadPromise = runAction(RestMethod.linesV2DepartmentList, { data: {} })
			.then((result) => {
				const departments = result.departments ?? [];
				void store.dispatch('openLines/department/set', departments);

				return departments;
			})
			.catch((error) => {
				Logger.error('Imol.Department.loadList: request error', error);

				return [];
			})
			.finally(() => {
				loadPromise = null;
			});

		return loadPromise;
	}
}
