import { type ClientModel } from 'booking.model.clients';

export function assignAddedIds(clients: ClientModel[], addedIds: number[]): void
{
	for (const [index, client] of clients.entries())
	{
		client.id = addedIds[index];
	}
}
