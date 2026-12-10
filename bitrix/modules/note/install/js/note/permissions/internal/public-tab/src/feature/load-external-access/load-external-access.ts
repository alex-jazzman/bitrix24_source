import { Loc } from 'main.core';
import { NoteRequestError } from 'note.client';

import { ExternalAccessErrorCode } from '../../const';
import {
	ExternalAccessService,
	type ServiceResult,
} from '../../infrastructure/service/external-access/external-access';
import { useNoteExternalAccessStore, type ExternalAccessState } from '../../model/external-access';

function getMessage(code: string): string
{
	return Loc.getMessage(code) || '';
}

function getLoadErrorMessage(error: Error): string
{
	const codes: string[] = error instanceof NoteRequestError ? error.codes : [];

	return codes.includes(ExternalAccessErrorCode.Forbidden)
		? getMessage('NOTE_SHARE_POPUP_ERROR_FORBIDDEN')
		: getMessage('NOTE_SHARE_POPUP_ERROR_GENERAL');
}

export class LoadExternalAccess
{
	static async execute(collectionId: number): Promise<ServiceResult<ExternalAccessState>>
	{
		const store = useNoteExternalAccessStore();
		store.collectionId = collectionId;
		store.loadError = null;

		store.isLoading = true;
		const [error, state] = await ExternalAccessService.get(collectionId);
		store.isLoading = false;

		if (error)
		{
			store.loadError = getLoadErrorMessage(error);

			return [error, null];
		}

		store.confirm(state);

		return [null, state];
	}
}
