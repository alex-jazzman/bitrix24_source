import { searchService } from '../../infrastructure/service/search/search';
import { SearchServiceError } from '../../infrastructure/service/search/mappers';
import { ExclusionList } from '../../model/exclusion-list/exclusion-list';

export type RestoreExclusionOutcome = { type: 'success' } | { type: 'error', code: string };

export async function restoreExclusion(
	model: ExclusionList,
	typeId: number,
	entityId: number,
): Promise<RestoreExclusionOutcome>
{
	const state = model;
	if (!Number.isInteger(typeId) || typeId <= 0 || !Number.isInteger(entityId) || entityId <= 0)
	{
		return { type: 'error', code: 'INVALID_ARGUMENT' };
	}

	if (!state.beginSingle(entityId))
	{
		return { type: 'error', code: 'PENDING' };
	}

	try
	{
		await searchService.restoreExclusion(typeId, entityId);
		state.removeItem(entityId);
		if (state.count !== null)
		{
			state.count = Math.max(0, state.count - 1);
		}

		return { type: 'success' };
	}
	catch (error)
	{
		return { type: 'error', code: error instanceof SearchServiceError ? error.code : 'DUPLICATE_SEARCH_TRANSPORT_ERROR' };
	}
	finally
	{
		state.endSingle(entityId);
	}
}
