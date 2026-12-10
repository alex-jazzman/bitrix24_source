import { Type } from 'main.core';

export type DocumentPreparation = {
	excludedUserIds?: Array<number>,
	matchedUserIds?: Array<number>,
	canManageExclusions?: boolean,
	filledLegalDataUserIds?: Array<number> | null,
	documentUid?: string,
	removeFromSigningLabel?: string,
};

export type UserRowState = {
	excluded: boolean,
	legalDataMissing: boolean,
	canExclude: boolean,
	canRemoveFromSigning: boolean,
};

const MODE_DIRECT = 'direct';

const idleState: UserRowState = Object.freeze({
	excluded: false,
	legalDataMissing: false,
	canExclude: false,
	canRemoveFromSigning: false,
});

/**
 * What a row of the document preparation window shows beside the participant. Everything here comes
 * from the server answer and from the parameters the window was opened with: the window neither
 * guesses the state of the exclusion list nor reads the profile of the participant.
 */
export function resolveUserRowState(
	userId: number,
	mode: string,
	preparation: DocumentPreparation,
): UserRowState
{
	// The mode "from 1C" addresses persons instead of users and stays as it was.
	if (mode !== MODE_DIRECT)
	{
		return idleState;
	}

	const excluded = includesId(preparation.excludedUserIds, userId);

	return {
		excluded,
		// A window opened without the set knows nothing about legal data and says nothing about it.
		legalDataMissing: excluded
			&& Array.isArray(preparation.filledLegalDataUserIds)
			&& !includesId(preparation.filledLegalDataUserIds, userId),
		// Matching is never lost from this window: a matched participant gets no action at all.
		canExclude: preparation.canManageExclusions === true
			&& !excluded
			&& !includesId(preparation.matchedUserIds, userId),
		// Removal belongs to a document, so a window opened outside of one cannot offer it.
		canRemoveFromSigning: isFilledString(preparation.documentUid)
			&& isFilledString(preparation.removeFromSigningLabel),
	};
}

function includesId(ids: Array<number> | null, userId: number): boolean
{
	return Array.isArray(ids) && ids.some((id) => Number(id) === Number(userId));
}

function isFilledString(value: string | null): boolean
{
	return Type.isStringFilled(value);
}
