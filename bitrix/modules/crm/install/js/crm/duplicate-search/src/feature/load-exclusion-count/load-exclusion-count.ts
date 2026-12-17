import { searchService } from '../../infrastructure/service/search/search';
import { SearchServiceError } from '../../infrastructure/service/search/mappers';
import { ErrorBranch, resolveErrorView } from '../../lib/error-view/error-view';

export type ExclusionCountOutcome = { type: 'success', count: number } | { type: 'restricted' } | { type: 'error' } | { type: 'stale' };

const generations = new Map<number, number>();

export async function loadExclusionCount(typeId: number): Promise<ExclusionCountOutcome>
{
	if (!Number.isInteger(typeId) || typeId <= 0)
	{
		return { type: 'error' };
	}

	const generation = (generations.get(typeId) ?? 0) + 1;
	generations.set(typeId, generation);
	try
	{
		const result = await searchService.getExclusionCount(typeId);
		if (generations.get(typeId) !== generation)
		{
			return { type: 'stale' };
		}

		return { type: 'success', count: result.count };
	}
	catch (error)
	{
		if (generations.get(typeId) !== generation)
		{
			return { type: 'stale' };
		}

		if (error instanceof SearchServiceError && resolveErrorView(error).branch === ErrorBranch.Restricted)
		{
			return { type: 'restricted' };
		}

		return { type: 'error' };
	}
}
