import { NoteAnalytics } from 'note.analytics';
import { GrantLevel, PermissionsKind, type GrantLevelValue } from '../../const';
import { useNotePermissionsStore, type GrantsByLevel } from '../../model/permissions';
import { PermissionsService, type ServiceResult } from '../../infrastructure/service/permissions/permissions';
import { type CollectionModel } from '../../infrastructure/service/permissions/types';

export type CreateCollectionOptions = {
	onCreated?: (collection: CollectionModel) => void,
};

// The rollback of a half-created knowledge base failed too: the window says so on top of the
// refusal, because a nameless empty base is now in the sidebar and only a person can clear it.
export type RollbackAwareError = Error & { noteRollbackFailed?: boolean };

export type CreateCollectionStats = {
	admin: number,
	reductorsCount: number,
	viewersCount: number,
	customCount: number,
};

/**
 * Counts include the "all employees" policy subject as-is. A collection window never shows EDIT
 * (backend collection levels are none/view/manage/moderate), so that level is folded into the
 * editors count as a no-loss safeguard. A web-created base is never an import, hence no import
 * counters.
 */
function buildCreateStats(byLevel: GrantsByLevel): CreateCollectionStats
{
	const countAt = (level: GrantLevelValue): number => Object.keys(byLevel?.[level] ?? {}).length;

	return {
		admin: countAt(GrantLevel.Moderate),
		reductorsCount: countAt(GrantLevel.Manage) + countAt(GrantLevel.Edit),
		viewersCount: countAt(GrantLevel.View),
		customCount: 0,
	};
}

export class CreateCollection
{
	static async execute(options: CreateCollectionOptions = {}): Promise<ServiceResult<CollectionModel>>
	{
		const store = useNotePermissionsStore();
		// A single create_collection event by the outcome of both hits (create + save perms).
		// Backend does not emit create_collection for web, so there is no double count.
		const stats = buildCreateStats(store.byLevel);

		const [createError, collection] = await PermissionsService.create(store.name.trim());
		if (createError)
		{
			NoteAnalytics.collectionCreated(stats, false);

			return [createError, null];
		}

		const [saveError] = await PermissionsService.save(
			PermissionsKind.Collection,
			collection.id,
			store.byLevel,
		);
		if (saveError)
		{
			const [rollbackError] = await PermissionsService.delete(collection.id);
			NoteAnalytics.collectionCreated(stats, false);
			if (rollbackError)
			{
				(rollbackError as RollbackAwareError).noteRollbackFailed = true;

				return [rollbackError, null];
			}

			return [saveError, null];
		}

		NoteAnalytics.collectionCreated(stats, true);
		// This is how the sidebar puts the new base in without a reload.
		options.onCreated?.(collection);

		return [null, collection];
	}
}
