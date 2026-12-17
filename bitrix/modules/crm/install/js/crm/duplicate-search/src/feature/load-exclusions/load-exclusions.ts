import { searchService } from '../../infrastructure/service/search/search';
import { SearchServiceError } from '../../infrastructure/service/search/mappers';
import { ExclusionList } from '../../model/exclusion-list/exclusion-list';
import { type ExclusionQuery } from '../../infrastructure/service/search/types';

export async function loadExclusions(
	model: ExclusionList,
	typeId: number,
	query: ExclusionQuery,
	canApply: () => boolean = () => true,
): Promise<boolean>
{
	const state = model;
	if (!Number.isInteger(typeId) || typeId <= 0 || ![20, 50, 100].includes(query.pageSize))
	{
		state.error = 'INVALID_ARGUMENT';

		return false;
	}

	const generation = state.readGeneration;
	state.loading = true;
	try
	{
		const page = await searchService.loadExclusions(typeId, query);

		return canApply() && state.applyPage(page, generation);
	}
	catch (error)
	{
		if (!state.isDisposed && generation === state.readGeneration && canApply())
		{
			state.loading = false;
			state.error = error instanceof SearchServiceError ? error.code : 'DUPLICATE_SEARCH_TRANSPORT_ERROR';
		}

		return false;
	}
}
