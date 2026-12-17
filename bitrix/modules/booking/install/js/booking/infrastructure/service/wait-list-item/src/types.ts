import { type ClientDto } from 'booking.infrastructure.service.crm-client';
import { type DealDataDto } from 'booking.infrastructure.service.booking';
import { type ClientModel } from 'booking.model.clients';
import { type WaitListItemModel } from 'booking.model.wait-list';

export type WaitListItemClientRefDto = {
	id: number,
	type: {
		module: string,
		code: string,
	},
};

export type WaitListItemDto = {
	id: number,
	createdBy: number,
	createdAt: number,
	updatedAt: number,
	clients: ClientDto[],
	note: string | null,
	externalData: DealDataDto[],
};

export type WaitListItemPayloadDto = Omit<WaitListItemDto, 'clients'> & {
	clients: WaitListItemClientRefDto[],
};

export type WaitListItemData = {
	waitListItem: WaitListItemModel,
	clients: (ClientModel | null)[],
};
