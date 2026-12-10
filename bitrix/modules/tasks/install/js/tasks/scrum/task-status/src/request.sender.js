import {Loc, Type, ajax} from 'main.core';

type ErrorResponse = {
	data: string,
	errors: Array,
	status: string
}

type NormalizedError = {
	message: string,
	title: string
}

export class RequestSender
{
	sendRequest(controller: string, action: string, data = {}): Promise
	{
		return new Promise((resolve, reject) => {
			ajax.runAction(
				'bitrix:tasks.scrum.' + controller + '.' + action,
				{
					data: data
				}
			).then(resolve, reject);
		});
	}

	needUpdateTask(data): Promise
	{
		return this.sendRequest('task', 'needUpdateTaskStatus', data);
	}

	getTasks(data): Promise
	{
		return this.sendRequest('task', 'getTasks', data);
	}

	completeTask(data): Promise
	{
		return this.sendRequest('task', 'completeTask', data);
	}

	renewTask(data): Promise
	{
		return this.sendRequest('task', 'renewTask', data);
	}

	proceedParentTask(data): Promise
	{
		return this.sendRequest('task', 'proceedParentTask', data);
	}

	isParentScrumTask(data): Promise
	{
		return this.sendRequest('task', 'isParentScrumTask', data);
	}

	getData(data): Promise
	{
		return this.sendRequest('task', 'getData', data);
	}

	normalizeError(response: ErrorResponse, alertTitle?: string): ?NormalizedError
	{
		if (Type.isUndefined(response.errors))
		{
			console.error(response);

			return null;
		}

		const firstError = response.errors[0];
		if (!firstError)
		{
			return null;
		}

		const errorCode = (firstError.code ? firstError.code : '');

		return {
			message: firstError.message + ' ' + errorCode,
			title: (alertTitle ? alertTitle : Loc.getMessage('TST_ERROR_POPUP_TITLE')),
		};
	}
}
