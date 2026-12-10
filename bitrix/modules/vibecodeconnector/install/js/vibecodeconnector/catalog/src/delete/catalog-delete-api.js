import { ajax, Type } from 'main.core';

export type CatalogDeleteGroup =
	| 'complete'
	| 'partial'
	| 'already_deleted'
	| 'access_denied'
	| 'temporary'
	| 'unknown'
	| 'failed';

export type CatalogDeleteOutcome = {
	result: CatalogDeleteGroup,
	cardRemoved: boolean,
	keysRevoked: boolean | null,
	reloadList: boolean,
};

const DELETE_ACTION = 'vibecodeconnector.Catalog.deleteApplication';

const KNOWN_GROUPS: Set<CatalogDeleteGroup> = new Set([
	'complete',
	'partial',
	'already_deleted',
	'access_denied',
	'temporary',
	'unknown',
	'failed',
]);

const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
const ACCESS_DENIED_CODE = 'ACCESS_DENIED';

export function keptCard(result: CatalogDeleteGroup, reloadList: boolean = false): CatalogDeleteOutcome
{
	return { result, cardRemoved: false, keysRevoked: null, reloadList };
}

function fromSuccess(response: mixed): CatalogDeleteOutcome
{
	const data = Type.isPlainObject(response) ? response.data : null;
	const isParsed = Type.isPlainObject(data)
		&& KNOWN_GROUPS.has(data.result)
		&& Type.isBoolean(data.cardRemoved);

	if (!isParsed)
	{
		return keptCard('unknown');
	}

	return {
		result: data.result,
		cardRemoved: data.cardRemoved,
		keysRevoked: Type.isBoolean(data.keysRevoked) ? data.keysRevoked : null,
		reloadList: false,
	};
}

function errorCodes(rejection: mixed): Array<string>
{
	if (!Type.isPlainObject(rejection) || !Type.isArray(rejection.errors))
	{
		return [];
	}

	return rejection.errors
		.map((error) => (Type.isPlainObject(error) ? error.code : null))
		.filter((code) => Type.isStringFilled(code));
}

function fromRejection(rejection: mixed): CatalogDeleteOutcome
{
	const codes = errorCodes(rejection);

	if (codes.length === 0 || codes.includes(NETWORK_ERROR_CODE))
	{
		return keptCard('unknown');
	}

	if (codes.includes(ACCESS_DENIED_CODE))
	{
		return keptCard('access_denied');
	}

	return keptCard('failed', true);
}

export async function deleteCatalogApplication(catalogItemId: number): Promise<CatalogDeleteOutcome>
{
	try
	{
		const response = await ajax.runAction(DELETE_ACTION, { data: { catalogItemId } });

		return fromSuccess(response);
	}
	catch (rejection)
	{
		return fromRejection(rejection);
	}
}
