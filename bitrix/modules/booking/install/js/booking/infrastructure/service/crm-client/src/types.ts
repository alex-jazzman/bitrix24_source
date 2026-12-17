import {
	type BatchAnswer,
	type BatchMethod,
	type BatchMethods,
	type BatchResult,
} from 'booking.lib.api-client';

export type { BatchAnswer, BatchMethod, BatchMethods, BatchResult };

export type ClientDto = {
	id: number,
	type: {
		module: string,
		code: string,
	},
	data: {
		name: string,
		image: string,
		phones: string[],
		emails: string[],
		isHidden?: boolean,
	},
	isReturning: boolean,
};

export type CrmEntityDto = {
	ID?: string,
	TITLE?: string,
	FORMATTED_NAME?: string,
	LOGO?: { showUrl?: string },
	PHOTO?: { showUrl?: string },
	PHONE?: { VALUE: string }[],
	EMAIL?: { VALUE: string }[],
};

export type DealContactDto = {
	CONTACT_ID: number,
	IS_PRIMARY: string,
};

export type ClientToAdd = {
	name?: string,
	phones: string[],
	emails: string[],
};

export type ClientToUpdate = ClientToAdd & {
	id: number,
	hasStoredPhone: boolean,
	hasStoredEmail: boolean,
};

export type ClientCompanyRef = {
	id?: number,
};

export type ClientSaveRequest = {
	companies: ClientCompanyRef[],
	companiesToAdd: ClientToAdd[],
	companiesToUpdate: ClientToUpdate[],
	contactsToAdd: ClientToAdd[],
	contactsToUpdate: ClientToUpdate[],
};

export type ClientSaveResponse = {
	addedCompanyIds: number[],
	addedContactIds: number[],
};
