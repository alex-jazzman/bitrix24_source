import { Type } from 'main.core';
import { getNoteClient } from 'note.client';

const FILTER_KEYS = ['collectionId', 'titleOnly', 'createdBy', 'updatedBy', 'createdWithin', 'updatedWithin'];

function compactFilter(filter)
{
	const result = {};
	FILTER_KEYS.forEach((key) => {
		const value = filter[key];
		if (!Type.isNil(value) && value !== '' && value !== false && value !== 0)
		{
			result[key] = value;
		}
	});

	return result;
}

function normalizeCursor(cursor)
{
	if (Number.isInteger(cursor?.offset) && cursor.offset > 0)
	{
		// The order of the best matches fixed by the first page goes back as it came, so the pages keep to it.
		return Type.isStringFilled(cursor.order)
			? { offset: cursor.offset, order: cursor.order }
			: { offset: cursor.offset };
	}

	if (!Type.isStringFilled(cursor?.at) || !Type.isString(cursor?.title) || !Number.isInteger(cursor?.id))
	{
		return null;
	}

	return Type.isStringFilled(cursor.order)
		? { at: cursor.at, title: cursor.title, id: cursor.id, order: cursor.order }
		: { at: cursor.at, title: cursor.title, id: cursor.id };
}

export class SearchWindowService
{
	constructor(client = getNoteClient())
	{
		this.client = client;
	}

	async load({ query = '', cursor = null, filter = {}, sort = 'best', signal } = {})
	{
		try
		{
			if (signal?.aborted)
			{
				throw new DOMException('Request aborted', 'AbortError');
			}

			const data = await this.client.run(
				'note.infrastructure.SearchController.window',
				{
					query,
					cursor: normalizeCursor(cursor),
					filter: compactFilter(filter),
					...(sort === 'best' ? {} : { sort }),
				},
				{ signal },
			);
			if (signal?.aborted)
			{
				throw new DOMException('Request aborted', 'AbortError');
			}

			return {
				mode: data?.mode === 'search' || (data?.mode !== 'recent' && query.trim() !== '') ? 'search' : 'recent',
				items: Type.isArray(data?.items) ? data.items : [],
				collections: Type.isArray(data?.collections) ? data.collections : [],
				nextCursor: normalizeCursor(data?.nextCursor),
			};
		}
		catch (error)
		{
			if (signal?.aborted || error?.name === 'AbortError')
			{
				throw new DOMException('Request aborted', 'AbortError');
			}

			throw new Error(Type.isStringFilled(error?.message) ? error.message : 'Search request failed');
		}
	}
}
