import { CrmEntity, type ServiceResult } from 'booking.const';
import { restClient } from 'booking.lib.api-client';
import { type ClientModel } from 'booking.model.clients';

import { readFormattedName, throwFirstError } from './lib/batch-result';
import { getRequestKey, MethodName, RequestKey } from './const';
import { requestEntityById } from './lib/entity-request';
import { mapCrmEntityToModel, mapDtoToModel } from './mappers';
import { buildSaveMethods, readAddedIds } from './lib/save-batch';
import {
	type ClientDto,
	type ClientSaveRequest,
	type ClientSaveResponse,
	type DealContactDto,
} from './types';

export class CrmClientService
{
	fromDto(clientDto: ClientDto): ClientModel | null
	{
		return mapDtoToModel(clientDto);
	}

	async saveMany(request: ClientSaveRequest): Promise<ServiceResult<ClientSaveResponse>>
	{
		try
		{
			const result = await restClient.callBatch(buildSaveMethods(request));
			throwFirstError(result);

			return [null, readAddedIds(request, result)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async getContactById(id: number): Promise<ServiceResult<ClientModel | null>>
	{
		try
		{
			return [null, await requestEntityById(id, CrmEntity.Contact)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async getCompanyById(id: number): Promise<ServiceResult<ClientModel | null>>
	{
		try
		{
			return [null, await requestEntityById(id, CrmEntity.Company)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async getLinkedContactByCompany(companyId: number): Promise<ServiceResult<ClientModel | null>>
	{
		try
		{
			const contactsKey = getRequestKey(RequestKey.GetCompanyContacts);
			const contactKey = getRequestKey(RequestKey.ContactGet);

			const result = await restClient.callBatch({
				[contactsKey]: [MethodName.GetCompanyContacts, { id: companyId }],
				[contactKey]: {
					method: MethodName.ContactGet,
					params: { id: `$result[${contactsKey}][0][CONTACT_ID]` },
				},
				[getRequestKey(RequestKey.AddFormattedName)]: {
					method: MethodName.AddFormattedName,
					params: { fields: `$result[${contactKey}]` },
				},
			});

			return [null, mapCrmEntityToModel(readFormattedName(result), CrmEntity.Contact)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async getPrimaryContactIdByDeal(dealId: number): Promise<ServiceResult<number | null>>
	{
		try
		{
			const requestKey = getRequestKey(RequestKey.DealContactGet, dealId);
			const result = await restClient.callBatch({
				[requestKey]: {
					method: MethodName.DealContactGet,
					params: { id: dealId },
				},
			});

			const contacts = result[requestKey].data() as DealContactDto[] | null;
			const primaryContact = contacts?.find((item: DealContactDto): boolean => item.IS_PRIMARY === 'Y');

			return [null, primaryContact ? primaryContact.CONTACT_ID : null];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}
}

export const crmClientService: CrmClientService = new CrmClientService();
