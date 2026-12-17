import { CrmEntity, Model } from 'booking.const';
import { bookingStore } from 'booking.lib.store';
import { crmClientService } from 'booking.infrastructure.service.crm-client';
import { type ClientModel } from 'booking.model.clients';

import { type EntityLookup } from '../types';

export async function getEntityById(params: EntityLookup): Promise<ClientModel | undefined>
{
	const { id, entityCode } = params;

	try
	{
		const [lookupError, entity] = entityCode === CrmEntity.Company
			? await crmClientService.getCompanyById(id)
			: await crmClientService.getContactById(id)
		;

		// Routed into the catch below, which is also the failure path of the store write.
		if (lookupError !== null)
		{
			throw lookupError;
		}

		if (entity === null)
		{
			return undefined;
		}

		await bookingStore.get().dispatch(`${Model.Clients}/upsert`, entity);

		return entity;
	}
	catch (error)
	{
		console.error(`ClientFeature: getEntityById error for ${entityCode}`, error);

		return undefined;
	}
}
