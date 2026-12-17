import { Loc, Type } from 'main.core';

import {
	documentHeaderService,
	type HeaderServiceError,
	type HeaderServiceResult,
	type RenameDto,
	RenameRefusal,
	type RenameResult,
	toEditableName,
	toStoredName,
} from 'disk.document-header';

import { useCompositionStore } from '../../model/composition/composition';

/** The code the controller answers with when the module refuses to store the name. */
const InvalidNameErrorCode = 'INVALID_NAME';

type RenameRequest = (name: string) => Promise<HeaderServiceResult<RenameDto>>;

/**
 * Renaming of the opened object: the new name is shown at once and rolled back if the server refuses
 * it. The refusal is handed over to the caller with its reason - the header never swallows it.
 *
 * An opening with a session of a document stores the name by the session, so the editor learns
 * about it; an opening without one - a page of a markdown file - renames the object by its unified
 * link, the way the Disk does, with the whole name.
 *
 * @param newName the name without the extension: the extension is appended by the server
 */
export async function renameObject(
	documentSessionHash: string | undefined,
	newName: string,
): Promise<RenameResult>
{
	const store = useCompositionStore();
	const extension = store.composition?.object.extension ?? '';
	const request = chooseRequest(documentSessionHash, store.composition?.object.uniqueCode ?? null, extension);
	// neither a session nor an object to store the name by: the name is not touched
	if (request === null)
	{
		return { success: false, refusal: RenameRefusal.Refused, message: '' };
	}

	const previousName = store.composition?.object.name ?? '';
	const name = newName.trim();

	if (!Type.isStringFilled(name))
	{
		return {
			success: false,
			refusal: RenameRefusal.InvalidName,
			message: Loc.getMessage('DISK_DOCUMENT_HEADER_RENAME_EMPTY_NAME_ERROR') ?? '',
		};
	}

	// the entered value and the stored one are compared as the person sees them - without the extension
	if (name === toEditableName(previousName, extension))
	{
		return { success: true, name: previousName, editorSynchronized: true };
	}

	store.setObjectName(toStoredName(name, extension));

	const result = await request(name);
	if (!result.success)
	{
		store.setObjectName(previousName);

		return refuse(result.error);
	}

	// the server uniquifies a name which is taken, so the stored one is not always the entered one
	store.setObjectName(result.data.name);

	return {
		success: true,
		name: result.data.name,
		// a name stored without the editor knowing about it is still a stored name, not a failure
		editorSynchronized: result.data.editorSynchronized,
	};
}

function chooseRequest(
	documentSessionHash: string | undefined,
	uniqueCode: string | null,
	extension: string,
): RenameRequest | null
{
	if (Type.isStringFilled(documentSessionHash))
	{
		return (name: string) => documentHeaderService.rename(documentSessionHash, name);
	}

	if (Type.isStringFilled(uniqueCode))
	{
		return (name: string) => documentHeaderService.renameByUnifiedLink(uniqueCode, toStoredName(name, extension));
	}

	return null;
}

function refuse(error: HeaderServiceError): RenameResult
{
	return {
		success: false,
		refusal: error.code === InvalidNameErrorCode ? RenameRefusal.InvalidName : RenameRefusal.Refused,
		message: Type.isStringFilled(error.message)
			? error.message
			: Loc.getMessage('DISK_DOCUMENT_HEADER_RENAME_ERROR') ?? '',
	};
}
