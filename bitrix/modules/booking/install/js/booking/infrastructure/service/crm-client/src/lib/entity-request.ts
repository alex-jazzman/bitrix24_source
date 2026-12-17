import { CrmEntity } from 'booking.const';
import { restClient } from 'booking.lib.api-client';
import { type ClientModel } from 'booking.model.clients';

import { readFormattedName } from './batch-result';
import { getRequestKey, MethodName, RequestKey } from '../const';
import { mapCrmEntityToModel } from '../mappers';

export async function requestEntityById(id: number, entityCode: CrmEntity): Promise<ClientModel | null>
{
	const isCompany = entityCode === CrmEntity.Company;
	const requestKey = getRequestKey(isCompany ? RequestKey.CompanyGet : RequestKey.ContactGet, id);

	const result = await restClient.callBatch({
		[requestKey]: {
			method: isCompany ? MethodName.CompanyGet : MethodName.ContactGet,
			params: { id },
		},
		[getRequestKey(RequestKey.AddFormattedName)]: {
			method: MethodName.AddFormattedName,
			params: { fields: `$result[${requestKey}]` },
		},
	});

	return mapCrmEntityToModel(readFormattedName(result), entityCode);
}
