import { Model } from 'booking.const';
import { bookingStore } from 'booking.lib.store';
import { type ClientData, type ClientModel } from 'booking.model.clients';

export function storedClient(clientData: ClientData): ClientModel
{
	return bookingStore.get().getters[`${Model.Clients}/getByClientData`](clientData);
}
