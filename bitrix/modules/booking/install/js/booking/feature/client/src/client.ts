import { CrmEntity, Model, Module, type ServiceResult } from 'booking.const';
import { bookingStore } from 'booking.lib.store';
import {
	crmClientService,
	type ClientCompanyRef,
	type ClientToAdd,
	type ClientToUpdate,
} from 'booking.infrastructure.service.crm-client';
import { type ClientData, type ClientModel } from 'booking.model.clients';

import { assignAddedIds } from './lib/assign-added-ids';
import { categorizeClients } from './lib/categorize-clients';
import { getEntityById } from './lib/get-entity-by-id';
import { toAdd, toUpdate } from './lib/save-payload';
import { storedClient } from './lib/stored-client';
import { type SaveManyResult } from './types';

// Every method that writes to the store keeps its try/catch: the catch is also the failure
// path of that write, so a failed request is routed into it.
export class ClientFeature
{
	async saveMany(clients: ClientModel[]): Promise<SaveManyResult>
	{
		try
		{
			const [error, data] = await this.#requestSaveMany(clients);

			if (error !== null)
			{
				throw error;
			}

			await bookingStore.get().dispatch(`${Model.Clients}/upsertMany`, data);

			return {
				clients: data.map(({ id, type }: ClientModel): ClientData => ({ id, type })),
			};
		}
		catch (error)
		{
			console.error('ClientFeature: saveMany error', error);

			return { error: error as Error };
		}
	}

	async getLinkedContactByCompany(companyData: ClientData): Promise<ClientModel | undefined>
	{
		const company = storedClient(companyData);

		company.contactId ??= await this.#requestLinkedContactId(companyData);

		await bookingStore.get().dispatch(`${Model.Clients}/update`, { id: company.id, client: company });

		return this.getContactById(company.contactId);
	}

	async getContactById(id: number): Promise<ClientModel | undefined>
	{
		const contact: ClientModel | undefined = bookingStore.get().getters[`${Model.Clients}/getByClientData`]({
			id,
			type: {
				module: Module.Crm,
				code: CrmEntity.Contact,
			},
		});

		return contact || getEntityById({ id, entityCode: CrmEntity.Contact });
	}

	async getCompanyById(id: number): Promise<ClientModel | undefined>
	{
		return getEntityById({ id, entityCode: CrmEntity.Company });
	}

	async getLinkedContactByDeal(id: number): Promise<ClientModel | undefined>
	{
		const [error, primaryContactId] = await crmClientService.getPrimaryContactIdByDeal(id);

		if (error !== null)
		{
			console.error('ClientFeature: getLinkedContactByDeal error', error);

			return undefined;
		}

		return primaryContactId ? this.getContactById(primaryContactId) : undefined;
	}

	async #requestSaveMany(clients: ClientModel[]): Promise<ServiceResult<ClientModel[]>>
	{
		const {
			companies,
			companiesToAdd,
			companiesToUpdate,
			contactsToAdd,
			contactsToUpdate,
		} = categorizeClients(clients);

		const [error, saved] = await crmClientService.saveMany({
			companies: companies.map(({ id }: ClientModel): ClientCompanyRef => ({ id })),
			companiesToAdd: companiesToAdd.map((client: ClientModel): ClientToAdd => toAdd(client)),
			companiesToUpdate: companiesToUpdate.map((client: ClientModel): ClientToUpdate => toUpdate(client)),
			contactsToAdd: contactsToAdd.map((client: ClientModel): ClientToAdd => toAdd(client)),
			contactsToUpdate: contactsToUpdate.map((client: ClientModel): ClientToUpdate => toUpdate(client)),
		});

		if (error !== null)
		{
			return [error, null];
		}

		assignAddedIds(companiesToAdd, saved.addedCompanyIds);
		assignAddedIds(contactsToAdd, saved.addedContactIds);

		return [null, clients];
	}

	async #requestLinkedContactId(company: ClientData): Promise<number>
	{
		try
		{
			const [error, client] = await crmClientService.getLinkedContactByCompany(company.id);

			if (error !== null)
			{
				throw error;
			}

			if (client === null)
			{
				return 0;
			}

			await bookingStore.get().dispatch(`${Model.Clients}/upsert`, client);

			return client.id;
		}
		catch (error)
		{
			console.error('ClientFeature: loadLinkedContactByCompany error', error);

			return 0;
		}
	}
}

export const clientFeature: ClientFeature = new ClientFeature();
