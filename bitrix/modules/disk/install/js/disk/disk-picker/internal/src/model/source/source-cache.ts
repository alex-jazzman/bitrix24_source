import { type SourceListGroup } from '../../infrastructure/service/file-picker/types';

// The overview of the sidebar only: a disk search is never cached.
export type SourceCacheSnapshot = {
	revision: string,
	groups: SourceListGroup[],
};

let snapshot: SourceCacheSnapshot | null = null;

function copy(sourceCache: SourceCacheSnapshot): SourceCacheSnapshot
{
	return {
		revision: sourceCache.revision,
		groups: sourceCache.groups.map((group) => ({
			group: group.group,
			sources: group.sources.map((source) => ({ ...source })),
			total: group.total,
			hasMore: group.hasMore,
		})),
	};
}

export function getSourceCache(): SourceCacheSnapshot | null
{
	return snapshot === null ? null : copy(snapshot);
}

export function setSourceCache(next: SourceCacheSnapshot): void
{
	snapshot = copy(next);
}

export function clearSourceCache(): void
{
	snapshot = null;
}
