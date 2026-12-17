import { CrmEntity } from 'booking.const';
import { type ClientModel } from 'booking.model.clients';

import { storedClient } from './stored-client';
import { type ClientCategories } from '../types';

function isClientToUpdate(client: ClientModel): boolean
{
	if (!client.id)
	{
		return false;
	}

	const currentClient = storedClient(client);

	return client.name !== currentClient.name
		|| client.phones[0] !== currentClient.phones[0]
		|| client.emails[0] !== currentClient.emails[0]
	;
}

export function categorizeClients(clients: ClientModel[]): ClientCategories
{
	const companies = clients.filter((client: ClientModel): boolean => client.type.code === CrmEntity.Company);
	const contacts = clients.filter((client: ClientModel): boolean => client.type.code === CrmEntity.Contact);

	return {
		companies,
		companiesToAdd: companies.filter((client: ClientModel): boolean => !client.id),
		companiesToUpdate: companies.filter((client: ClientModel): boolean => isClientToUpdate(client)),
		contactsToAdd: contacts.filter((client: ClientModel): boolean => !client.id),
		contactsToUpdate: contacts.filter((client: ClientModel): boolean => isClientToUpdate(client)),
	};
}
