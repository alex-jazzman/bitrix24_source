import { type CrmEntity } from 'booking.const';
import { type ClientData, type ClientModel } from 'booking.model.clients';

export type SaveManyResult = {
	clients?: ClientData[],
	error?: Error,
};

export type ClientCategories = {
	companies: ClientModel[],
	companiesToAdd: ClientModel[],
	companiesToUpdate: ClientModel[],
	contactsToAdd: ClientModel[],
	contactsToUpdate: ClientModel[],
};

export type EntityLookup = {
	id: number,
	entityCode: CrmEntity,
};
