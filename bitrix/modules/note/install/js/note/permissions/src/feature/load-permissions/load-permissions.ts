import { Loc } from 'main.core';
import { GrantLevel, PermissionsKind, POLICY_LEVEL_NONE, type PermissionsKindValue } from '../../const';
import { useNotePermissionsStore, type PermissionsModel } from '../../model/permissions';
import { mapDtoToModel } from '../../infrastructure/service/permissions/mappers';
import { PermissionsService, type ServiceResult } from '../../infrastructure/service/permissions/permissions';

// A knowledge base that does not exist yet has nothing to load: the window opens with its author
// already moderating it, which is also what keeps the Save button reachable.
function buildNewCollectionModel(): PermissionsModel
{
	const userId = Number(Loc.getMessage('USER_ID'));
	const permissions = Number.isInteger(userId) && userId > 0
		? [{ subjectCode: `U${userId}`, level: GrantLevel.Moderate, name: '' }]
		: [];

	return mapDtoToModel({ permissions, policyLevel: POLICY_LEVEL_NONE });
}

function getLoadErrorMessage(kind: PermissionsKindValue): string
{
	const code = kind === PermissionsKind.Document
		? 'NOTE_PERMISSIONS_POPUP_LOAD_ERROR_DOCUMENT'
		: 'NOTE_PERMISSIONS_POPUP_LOAD_ERROR';

	return Loc.getMessage(code) || '';
}

/** Tells that the window which asked for the rights is gone; its store must be left alone. */
export type AbortCheck = () => boolean;

export class LoadPermissions
{
	static async execute(
		kind: PermissionsKindValue,
		targetId: number | null,
		isAborted: AbortCheck = () => false,
	): Promise<ServiceResult<PermissionsModel>>
	{
		const store = useNotePermissionsStore();
		store.kind = kind;
		store.targetId = targetId;
		store.error = null;

		if (targetId === null)
		{
			const model = buildNewCollectionModel();
			store.hydrate(model);

			return [null, model];
		}

		store.isLoading = true;
		const [error, model] = await PermissionsService.load(kind, targetId);
		// The window that asked may be gone by now: its store is disposed of, and what lands here
		// after that is nobody's answer any more.
		if (isAborted())
		{
			return error ? [error, null] : [null, model];
		}

		store.isLoading = false;

		if (error)
		{
			store.error = getLoadErrorMessage(kind);

			return [error, null];
		}

		store.hydrate(model);

		return [null, model];
	}
}
