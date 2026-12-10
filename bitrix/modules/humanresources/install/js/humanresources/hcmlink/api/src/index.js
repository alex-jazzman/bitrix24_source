import { UI } from 'ui.notification';
import { ajax, Text } from 'main.core';

type ApiOptions = {
	endpoint: string;
	token: string;
};

type LoadMapperConfig = {
	items: $ReadOnlyArray<{
		id: number,
		name: string,
		avatarLink: string,
		position: string,
		suggestId: number | null
	}>,
	isHideInfoAlert: boolean,
	countUnmappedPersons: number,
	countMappedPersons: number,
	mappedUserIds: Array,
};

type ExclusionsRequest = {
	companyId: number,
	userIds: Array<number>,
};

// mappedUserIds is answered only for the set of users the request carries: it exists for the
// confirmation of excluding someone already matched with 1C.
type LoadExclusions = {
	excludedUserIds: Array<number>,
	mappedUserIds: Array<number>,
	canManage: boolean,
};

type ApiFailure = {
	code?: string,
	errors?: Array<{ code: string, message: string }>,
};

export type {
	ApiOptions,
	ApiFailure,
};

// The transport speaks two dialects of failure: a rejected request carries the server response,
// a failed one is thrown from here with the code of the first error on it.
export function getErrorCode(reason: ApiFailure | null): string | null
{
	return reason?.errors?.[0]?.code ?? reason?.code ?? null;
}

export class Api
{
	// eslint-disable-next-line no-unused-private-class-members
	#options: ApiOptions | null;

	constructor(options: ApiOptions | null = null)
	{
		this.#options = options;
	}

	saveMapping(data)
	{
		return this.#post('humanresources.HcmLink.Mapper.save', data, true);
	}

	loadMapperConfig(data): Promise<LoadMapperConfig>
	{
		return this.#post('humanresources.HcmLink.Mapper.load', data, true);
	}

	getJobStatus(data): Promise<{status?: string, jobId?: number, finishedAt: string}>
	{
		return this.#post('humanresources.HcmLink.Mapper.getJobStatus', data, true);
	}

	loadCompanyConfig(data)
	{
		return this.#post('humanresources.HcmLink.Company.Config.load', data, true);
	}

	closeInfoAlert()
	{
		return this.#post('humanresources.HcmLink.Mapper.closeInfoAlert');
	}

	removeLinkMapped(data)
	{
		return this.#post('humanresources.HcmLink.Mapper.delete', data, true);
	}

	createUpdateEmployeeListJob(data)
	{
		return this.#post('humanresources.HcmLink.Mapper.start', data, true);
	}

	getLastJob(data): Promise<{status?: string, jobId?: number, finishedAt: string}>
	{
		return this.#post('humanresources.HcmLink.Mapper.getLastJob', data, true);
	}

	cancelJob(data): Promise<void>
	{
		return this.#post('humanresources.HcmLink.Mapper.cancelJob', data, true);
	}

	createCompleteMappingEmployeeListJob(data)
	{
		return this.#post('humanresources.HcmLink.Mapper.end', data, true);
	}

	// The built-in notification is suppressed: the caller shows one phrase of its own instead of the
	// server message, and tells the two failures of the contract apart by the code on the error.
	disconnectCompany(data: { companyId: number }): Promise<null>
	{
		return this.#post('humanresources.HcmLink.Company.disconnect', data, false);
	}

	// Both steps of adding an exclusion answer into one notification of the caller, which carries a
	// retry: the built-in toast has no room for it.
	loadExclusions(data: { companyId: number, userIds?: Array<number> }): Promise<LoadExclusions>
	{
		return this.#post('humanresources.HcmLink.Exclusion.list', data, false);
	}

	// The grid answers a failure with a notification of its own and keeps the built-in one quiet; the
	// window of document preparation has no such notification and asks for the standard toast instead.
	addExclusions(
		data: ExclusionsRequest,
		displayErrors: boolean = false,
	): Promise<{ addedCount: number, excludedUserIds: Array<number> }>
	{
		return this.#post('humanresources.HcmLink.Exclusion.add', data, displayErrors);
	}

	removeExclusions(data: ExclusionsRequest): Promise<{ deletedCount: number }>
	{
		return this.#post('humanresources.HcmLink.Exclusion.delete', data, true);
	}

	#get(endpoint: string, displayErrors: boolean = true): Promise
	{
		return this.#request('GET', endpoint, null, displayErrors);
	}

	#post(endpoint: string, data: Object = null, displayErrors: boolean = true): Promise
	{
		return this.#request('POST', endpoint, data, displayErrors);
	}

	async #request(method: string, endpoint: string, data: Object = {}, displayError: boolean = true): Promise
	{
		const config = { method };
		if (method === 'POST')
		{
			Object.assign(config, { data }, {
				preparePost: false,
				headers: [{
					name: 'Content-Type',
					value: 'application/json',
				}],
			});
		}

		try
		{
			const response = await ajax.runAction(endpoint, config);
			if (response.errors?.length > 0)
			{
				const [error] = response.errors;
				const failure = new Error(error.message);
				failure.code = error.code;

				throw failure;
			}

			return response.data;
		}
		catch (ex)
		{
			if (displayError)
			{
				const { message = `Error in ${endpoint}`, errors = [] } = ex;
				const content = errors[0]?.message ?? message;
				UI.Notification.Center.notify({
					content: Text.encode(content),
					autoHideDelay: 4000,
				});
			}

			throw ex;
		}
	}
}
