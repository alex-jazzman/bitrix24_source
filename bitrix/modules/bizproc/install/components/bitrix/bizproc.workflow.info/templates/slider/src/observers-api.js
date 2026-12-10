import { ajax, Type } from 'main.core';

export type ObserverItem = {
	id: number,
	name: string,
	avatar: ?string,
	profileUrl: string,
};

export type ObserversPayload = {
	items: Array<ObserverItem>,
	canEdit: boolean,
};

/** A refusal of the point: the codes of the errors of the answer, none for a failure of the network. */
export class ObserversFailure extends Error
{
	codes: Array<string>;

	constructor(codes: Array<string>)
	{
		super(codes.length > 0 ? codes.join(', ') : 'Observers request failed');
		this.name = 'ObserversFailure';
		this.codes = codes;
	}
}

export type ObserversApi = {
	add(workflowId: string, userIds: Array<number>): Promise<ObserversPayload>,
	remove(workflowId: string, observerId: number): Promise<ObserversPayload>,
	list(workflowId: string, viewedUserId: number): Promise<ObserversPayload>,
};

const ACTIONS = Object.freeze({
	add: 'bizproc.Workflow.Observer.add',
	delete: 'bizproc.Workflow.Observer.delete',
	list: 'bizproc.Workflow.Observer.list',
});

function getCodes(response: any): Array<string>
{
	if (!Type.isArray(response?.errors))
	{
		return [];
	}

	return response.errors
		.filter((error) => !Type.isNil(error?.code))
		.map((error) => String(error.code))
	;
}

export function createObserversApi(
	runAction: (action: string, config: Object) => Promise = (action, config) => ajax.runAction(action, config),
): ObserversApi
{
	const request = (action: string, data: Object): Promise<ObserversPayload> => {
		return new Promise((resolve) => {
			resolve(runAction(action, { method: 'POST', data }));
		})
			.then(
				(response) => {
					const payload = response?.data;
					if (!Type.isArray(payload?.items))
					{
						throw new ObserversFailure([]);
					}

					return payload;
				},
				(response) => {
					throw new ObserversFailure(getCodes(response));
				},
			)
		;
	};

	return {
		add: (workflowId: string, userIds: Array<number>) => request(ACTIONS.add, { workflowId, userIds }),
		remove: (workflowId: string, observerId: number) => request(ACTIONS.delete, { workflowId, observerId }),
		list: (workflowId: string, viewedUserId: number) => request(ACTIONS.list, { workflowId, viewedUserId }),
	};
}
