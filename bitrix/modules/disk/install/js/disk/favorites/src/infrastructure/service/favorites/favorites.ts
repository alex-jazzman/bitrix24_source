import { ajax, Type } from 'main.core';

const ADD_ACTION = 'disk.api.favorite.add';
const REMOVE_ACTION = 'disk.api.favorite.remove';
const COMPLETE_ONBOARDING_ACTION = 'disk.api.favorite.completeOnboarding';

const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
const DENIED_STATUS = 'denied';

// Refusals a repeat of the same request cannot turn into success.
const FINAL_ERROR_CODES: ReadonlySet<string> = new Set([
	'FAVORITES_DISABLED',
	'TOO_MANY_OBJECTS',
	'INVALID_OBJECT_IDS',
	'invalid_authentication',
	'invalid_csrf',
]);

export type FavoriteItemStatus = 'changed' | 'unchanged' | 'accessDenied' | 'notFound' | 'failed';

export type FavoriteItemResult = {
	objectId: number,
	status: FavoriteItemStatus,
	isFavorite: boolean | null,
};

const ITEM_STATUSES: ReadonlySet<string> = new Set(['changed', 'unchanged', 'accessDenied', 'notFound', 'failed']);

type FavoriteItemDto = {
	objectId?: unknown,
	status?: unknown,
	isFavorite?: unknown,
};

type FavoriteChangeResponseDto = {
	items?: unknown,
};

type ErrorDto = {
	code?: unknown,
};

/**
 * The whole request was refused: the network, the feature flag, the validation or the session.
 * The code is empty when the server named none (a failed CSRF check or a guest is answered so).
 */
export class FavoritesRequestError extends Error
{
	readonly code: string;
	readonly retryable: boolean;

	constructor(code: string, retryable: boolean)
	{
		super(code);
		this.name = 'FavoritesRequestError';
		this.code = code;
		this.retryable = retryable;
	}
}

function toRequestError(failure: unknown): FavoritesRequestError
{
	if (failure instanceof FavoritesRequestError)
	{
		return failure;
	}

	if (!Type.isPlainObject(failure))
	{
		return new FavoritesRequestError('', true);
	}

	const { status, errors } = failure as { status?: unknown, errors?: unknown };
	const firstError = Type.isArrayFilled(errors) ? errors[0] as ErrorDto : null;
	const code = Type.isPlainObject(firstError) && Type.isStringFilled(firstError.code) ? firstError.code : '';

	if (code === NETWORK_ERROR_CODE)
	{
		return new FavoritesRequestError(code, true);
	}

	const isFinal = status === DENIED_STATUS || FINAL_ERROR_CODES.has(code);

	return new FavoritesRequestError(code, !isFinal);
}

function mapItemDto(dto: FavoriteItemDto): FavoriteItemResult | null
{
	const objectId = Number(dto.objectId);
	if (!Number.isInteger(objectId) || objectId <= 0)
	{
		return null;
	}

	const status = ITEM_STATUSES.has(dto.status as string) ? dto.status as FavoriteItemStatus : 'failed';
	const isFavorite = Type.isBoolean(dto.isFavorite) && status !== 'failed' ? dto.isFavorite : null;

	return { objectId, status, isFavorite };
}

function failedItem(objectId: number): FavoriteItemResult
{
	return { objectId, status: 'failed', isFavorite: null };
}

/**
 * Answers in the order of the asked ids; an id the server said nothing of is a failed row with an unknown state.
 */
function mapItemsInInputOrder(objectIds: number[], response: unknown): FavoriteItemResult[]
{
	const data = Type.isPlainObject(response) ? (response as { data?: unknown }).data : null;
	const items = Type.isPlainObject(data) ? (data as FavoriteChangeResponseDto).items : null;
	if (!Type.isArray(items))
	{
		throw new FavoritesRequestError('', true);
	}

	const byId: Map<number, FavoriteItemResult> = new Map();
	items.forEach((dto: unknown) => {
		const item = Type.isPlainObject(dto) ? mapItemDto(dto as FavoriteItemDto) : null;
		if (item)
		{
			byId.set(item.objectId, item);
		}
	});

	return objectIds.map((objectId: number) => {
		const item = byId.get(objectId);

		return item ? { ...item } : failedItem(objectId);
	});
}

async function changeFavorites(action: string, objectIds: number[]): Promise<FavoriteItemResult[]>
{
	const ids = [...objectIds];
	const response = await ajax
		.runAction(action, { data: { objectIds: ids } })
		.catch((failure: unknown) => {
			throw toRequestError(failure);
		});

	return mapItemsInInputOrder(ids, response);
}

export function addFavorites(objectIds: number[]): Promise<FavoriteItemResult[]>
{
	return changeFavorites(ADD_ACTION, objectIds);
}

export function removeFavorites(objectIds: number[]): Promise<FavoriteItemResult[]>
{
	return changeFavorites(REMOVE_ACTION, objectIds);
}

export async function completeOnboarding(): Promise<void>
{
	await ajax
		.runAction(COMPLETE_ONBOARDING_ACTION)
		.catch((failure: unknown) => {
			throw toRequestError(failure);
		});
}
