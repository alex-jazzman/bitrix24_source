import { type ClientToAdd, type ClientToUpdate } from 'booking.infrastructure.service.crm-client';
import { type ClientModel } from 'booking.model.clients';

import { storedClient } from './stored-client';

export function toAdd(client: ClientModel): ClientToAdd
{
	return {
		name: client.name,
		phones: client.phones,
		emails: client.emails,
	};
}

export function toUpdate(client: ClientModel): ClientToUpdate
{
	const currentClient = storedClient(client);

	return {
		id: client.id,
		name: client.name,
		phones: client.phones,
		emails: client.emails,
		hasStoredPhone: Boolean(currentClient.phones[0]),
		hasStoredEmail: Boolean(currentClient.emails[0]),
	};
}
