import { BaseEvent, EventEmitter } from 'main.core.events';
import { NoteAnalytics } from 'note.analytics';
import { PermissionsKind, type PermissionsKindValue } from '../../const';
import { useNotePermissionsStore } from '../../model/permissions';
import { PermissionsService, type ServiceResult } from '../../infrastructure/service/permissions/permissions';

const EVENT_COLLECTION_RENAMED = 'Note:collectionRenamed';

function reportOutcome(kind: PermissionsKindValue, success: boolean): void
{
	if (kind === PermissionsKind.Document)
	{
		NoteAnalytics.documentAccessChanged(success);

		return;
	}

	NoteAnalytics.collectionAccessChanged(success);
}

/**
 * A batch is two hits and the rename is the second of them: the grants replace the set wholesale,
 * the rename touches a single field. Sent the other way round, a rename that went through and a
 * refusal after it left the server named anew while the window put the old name back — a divergence
 * nothing on the screen could show. Every hit that does go through is confirmed on the store as it
 * lands, so what a refusal puts back is what the server actually holds.
 */
export class SavePermissions
{
	static async execute(): Promise<ServiceResult<true>>
	{
		const store = useNotePermissionsStore();
		const targetId = Number(store.targetId);
		if (!targetId)
		{
			return [new Error('note.permissions: nothing to save without a target'), null];
		}

		const byLevel = store.byLevel;
		const [saveError] = await PermissionsService.save(store.kind, targetId, byLevel);
		if (saveError)
		{
			reportOutcome(store.kind, false);

			return [saveError, null];
		}

		store.confirmGrants(byLevel);

		const name = store.name.trim();
		// Only a knowledge base carries a name here, and only a changed one is worth a hit.
		const renamed = store.kind === PermissionsKind.Collection
			&& name !== ''
			&& name !== store.initialName.trim();

		if (renamed)
		{
			const [renameError] = await PermissionsService.update(targetId, name);
			if (renameError)
			{
				reportOutcome(store.kind, false);

				return [renameError, null];
			}

			store.confirmName(name);
			EventEmitter.emit(EVENT_COLLECTION_RENAMED, new BaseEvent({ data: { id: targetId, name } }));
		}

		reportOutcome(store.kind, true);

		return [null, true];
	}
}
