import { Type } from 'main.core';
import
{
	validateSnapshot,
}
	from '../../model/navigation-snapshot';
import
{
	type BootstrapResponse,
	type CatalogResponse,
	type HistoryItemResponse,
	type HistoryResponse,
}
	from './types';

function object(value: unknown, name: string): any
{
	if (!Type.isPlainObject(value))
	{
		throw new TypeError(`Malformed timeline navigation ${name}`);
	}

	return value;
}

function currentTypeRows(value: unknown): boolean
{
	return Array.isArray(value) && value.every((row) => (
		Type.isPlainObject(row)
		&& Type.isStringFilled(row.key)
		&& Type.isStringFilled(row.title)
		&& (row.icon === null || Type.isString(row.icon))
		&& Number.isInteger(row.order)
		&& Type.isStringFilled(row.identity)
		&& row.removeOnly === undefined
	));
}

function selectedTypeRows(value: unknown): boolean
{
	return Array.isArray(value) && value.every((row) => (
		Type.isPlainObject(row)
		&& Type.isStringFilled(row.key)
		&& Type.isStringFilled(row.title)
		&& (row.icon === null || Type.isString(row.icon))
		&& Number.isInteger(row.order)
		&& (
			(Type.isStringFilled(row.identity) && row.removeOnly === undefined)
			|| (row.identity === undefined && row.removeOnly === true)
		)
	));
}

export function mapHistoryResponse(value: unknown): HistoryResponse
{
	const data = object(value, 'history response');
	if (data.available === false)
	{
		return {
			available: false,
		};
	}

	if (
		data.available !== true || !validateSnapshot(data.normalizedSnapshot)
		|| !Type.isString(data.snapshotFingerprint) || !Array.isArray(data.items)
		|| !(data.fixedItems === null || Array.isArray(data.fixedItems))
		|| !(data.cursor === null || Type.isString(data.cursor)) || !Type.isBoolean(data.hasMore)
	)
	{
		throw new TypeError('Malformed timeline navigation history response');
	}

	return data;
}

export function mapCatalogResponse(value: unknown): CatalogResponse
{
	const data = object(value, 'catalog response');
	if (data.available === false)
	{
		return {
			available: false,
		};
	}

	if (
		data.available !== true || !Type.isBoolean(data.done)
		|| !(data.cursor === null || Type.isString(data.cursor))
		|| !currentTypeRows(data.types) || !selectedTypeRows(data.selectedTypes)
		|| !Type.isBoolean(data.technicalPresent)
	)
	{
		throw new TypeError('Malformed timeline navigation catalog response');
	}

	return data;
}

export function mapHistoryItemResponse(value: unknown): HistoryItemResponse
{
	const data = object(value, 'history item response');
	if (data.available === false)
	{
		return {
			available: false,
		};
	}

	if (
		data.available !== true
		|| !(data.item === null || Type.isPlainObject(data.item))
		|| !(data.fixedItem === null || Type.isPlainObject(data.fixedItem))
		|| !Type.isBoolean(data.insertHistoryItem)
	)
	{
		throw new TypeError('Malformed timeline navigation history item response');
	}

	return data;
}

export function mapBootstrapResponse(value: unknown): BootstrapResponse
{
	const data = object(value, 'bootstrap response');
	if (
		!Type.isBoolean(data.available) || data.mode !== 'native' || !Type.isString(data.scopeId)
		|| !data.native || !Array.isArray(data.items) || !Array.isArray(data.fixedItems)
		|| !Type.isPlainObject(data.navigation)
	)
	{
		throw new TypeError('Malformed timeline navigation bootstrap response');
	}

	return data;
}
