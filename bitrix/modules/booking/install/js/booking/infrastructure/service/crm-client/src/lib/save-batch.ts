import { getRequestKey, MethodName, RequestKey, SONET_PARAMS, VALUE_TYPE } from '../const';
import {
	type BatchMethods,
	type BatchResult,
	type ClientCompanyRef,
	type ClientSaveRequest,
	type ClientSaveResponse,
	type ClientToAdd,
	type ClientToUpdate,
	type BatchMethod,
} from '../types';

type Numbered<T> = { client: T, index: number };

type Communication = { ID?: string, VALUE: string, VALUE_TYPE: string };

type CommunicationsToUpdate = Record<string, Communication[] | undefined>;

type MethodEntry = [string, BatchMethod];

function numbered<T>(clients: T[], offset: number): Numbered<T>[]
{
	return clients.map((client: T, position: number): Numbered<T> => ({ client, index: offset + position }));
}

function communications(values: string[]): Communication[]
{
	return values.map((VALUE: string): Communication => ({ VALUE, VALUE_TYPE }));
}

function nameFields(index: number): Record<string, string>
{
	const requestKey = getRequestKey(RequestKey.ParseName, index);

	return {
		NAME: `$result[${requestKey}][NAME]`,
		SECOND_NAME: `$result[${requestKey}][SECOND_NAME]`,
		LAST_NAME: `$result[${requestKey}][LAST_NAME]`,
	};
}

function communicationsToUpdate(client: ClientToUpdate, getKeyTemplate: string): CommunicationsToUpdate
{
	const requestKey = getRequestKey(getKeyTemplate, client.id);

	const PHONE: Communication[] = [{
		ID: client.hasStoredPhone ? `$result[${requestKey}][PHONE][0][ID]` : undefined,
		VALUE: client.phones[0],
		VALUE_TYPE,
	}];

	const EMAIL: Communication[] = [{
		ID: client.hasStoredEmail ? `$result[${requestKey}][EMAIL][0][ID]` : undefined,
		VALUE: client.emails[0],
		VALUE_TYPE,
	}];

	return {
		PHONE: client.phones.length > 0 ? PHONE : undefined,
		EMAIL: client.emails.length > 0 ? EMAIL : undefined,
	};
}

function parseNameMethods(contacts: Numbered<ClientToAdd>[]): BatchMethods
{
	return Object.fromEntries(contacts.map(({ client, index }: Numbered<ClientToAdd>): MethodEntry => [
		getRequestKey(RequestKey.ParseName, index),
		{
			method: MethodName.ParseFormattedName,
			params: { fields: { FORMATTED_NAME: client.name } },
		},
	]));
}

function companyAddMethods(companies: ClientToAdd[]): BatchMethods
{
	return Object.fromEntries(companies.map((client: ClientToAdd, index: number): MethodEntry => [
		getRequestKey(RequestKey.CompanyAdd, index),
		{
			method: MethodName.CompanyAdd,
			params: {
				fields: {
					TITLE: client.name,
					PHONE: communications(client.phones),
					EMAIL: communications(client.emails),
				},
				params: SONET_PARAMS,
			},
		},
	]));
}

function contactAddMethods(contacts: Numbered<ClientToAdd>[], companies: ClientCompanyRef[]): BatchMethods
{
	const COMPANY_ID = companies[0]?.id ?? `$result[${getRequestKey(RequestKey.CompanyAdd)}]`;

	return Object.fromEntries(contacts.map(({ client, index }: Numbered<ClientToAdd>): MethodEntry => [
		getRequestKey(RequestKey.ContactAdd, index),
		{
			method: MethodName.ContactAdd,
			params: {
				fields: {
					COMPANY_ID: companies.length > 0 ? COMPANY_ID : undefined,
					...nameFields(index),
					PHONE: communications(client.phones),
					EMAIL: communications(client.emails),
				},
				params: SONET_PARAMS,
			},
		},
	]));
}

function entityGetMethods(clients: ClientToUpdate[], methodName: string, keyTemplate: string): BatchMethods
{
	return Object.fromEntries(clients.map(({ id }: ClientToUpdate): MethodEntry => [
		getRequestKey(keyTemplate, id),
		[methodName, { id }],
	]));
}

function companyUpdateMethods(companies: ClientToUpdate[]): BatchMethods
{
	return Object.fromEntries(companies.map((client: ClientToUpdate): MethodEntry => [
		getRequestKey(RequestKey.CompanyUpdate, client.id),
		{
			method: MethodName.CompanyUpdate,
			params: {
				id: client.id,
				fields: {
					TITLE: client.name,
					...communicationsToUpdate(client, RequestKey.CompanyGet),
				},
				params: SONET_PARAMS,
			},
		},
	]));
}

function contactUpdateMethods(contacts: Numbered<ClientToUpdate>[]): BatchMethods
{
	return Object.fromEntries(contacts.map(({ client, index }: Numbered<ClientToUpdate>): MethodEntry => [
		getRequestKey(RequestKey.ContactUpdate, client.id),
		{
			method: MethodName.ContactUpdate,
			params: {
				id: client.id,
				fields: {
					...nameFields(index),
					...communicationsToUpdate(client, RequestKey.ContactGet),
				},
				params: SONET_PARAMS,
			},
		},
	]));
}

function contactsToAddOffset(request: ClientSaveRequest): number
{
	return request.companiesToAdd.length + request.companiesToUpdate.length;
}

export function buildSaveMethods(request: ClientSaveRequest): BatchMethods
{
	const { companies, companiesToAdd, companiesToUpdate, contactsToAdd, contactsToUpdate } = request;

	const addedContacts = numbered(contactsToAdd, contactsToAddOffset(request));
	const updatedContacts = numbered(contactsToUpdate, contactsToAddOffset(request) + contactsToAdd.length);

	return {
		...parseNameMethods([...addedContacts, ...updatedContacts]),
		...companyAddMethods(companiesToAdd),
		...contactAddMethods(addedContacts, companies),
		...entityGetMethods(companiesToUpdate, MethodName.CompanyGet, RequestKey.CompanyGet),
		...companyUpdateMethods(companiesToUpdate),
		...entityGetMethods(contactsToUpdate, MethodName.ContactGet, RequestKey.ContactGet),
		...contactUpdateMethods(updatedContacts),
	};
}

export function readAddedIds(request: ClientSaveRequest, result: BatchResult): ClientSaveResponse
{
	const offset = contactsToAddOffset(request);

	return {
		addedCompanyIds: request.companiesToAdd.map(
			(client: ClientToAdd, index: number): number => (
				result[getRequestKey(RequestKey.CompanyAdd, index)].data() as number
			),
		),
		addedContactIds: request.contactsToAdd.map(
			(client: ClientToAdd, position: number): number => (
				result[getRequestKey(RequestKey.ContactAdd, offset + position)].data() as number
			),
		),
	};
}
