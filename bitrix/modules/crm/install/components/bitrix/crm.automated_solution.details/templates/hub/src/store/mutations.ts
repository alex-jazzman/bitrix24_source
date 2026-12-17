/* eslint-disable no-param-reassign */
import { Runtime, Text, Type } from 'main.core';
import {
	type EditableField,
	type Error,
	type RecoveryState,
	type RecoveryStatus,
	type StateShape,
	type VerifiedState,
} from './index';
import {
	isValidError,
	normalizeDynamicTypesTitles,
	normalizeErrors,
	normalizeId,
	normalizeTitle,
	normalizeTypeId,
	normalizeTypesIds,
	toDescriptionValue,
} from './validation';
import { isAddressError } from '../lib/passport-address/passport-address';

export default {
	/**
	 * Sets new initial state for the store. Modification flag is reset
	 */
	setState: (state: StateShape, stateToSet: any): void => {
		state.automatedSolution.id = normalizeId(stateToSet.automatedSolution?.id);

		state.automatedSolution.title = normalizeTitle(stateToSet.automatedSolution?.title);

		state.automatedSolution.description = toDescriptionValue(stateToSet.automatedSolution?.description);

		const typeIds = normalizeTypesIds(stateToSet.automatedSolution?.typeIds);
		state.automatedSolution.typeIds = [...typeIds];
		state.automatedSolutionOrigTypeIds = [...typeIds];

		const additionalTypeIds = normalizeTypesIds(stateToSet.automatedSolution?.additionalTypeIds);
		state.automatedSolution.additionalTypeIds = [...additionalTypeIds];
		state.automatedSolutionOrigAdditionalTypeIds = [...additionalTypeIds];

		state.automatedSolution.isVibeEnabled = normalizeVibeEnabled(stateToSet.automatedSolution?.isVibeEnabled);
		state.automatedSolutionOrigIsVibeEnabled = state.automatedSolution.isVibeEnabled;
		state.automatedSolution.vibeId = normalizeVibeId(stateToSet.automatedSolution?.vibeId);

		state.automatedSolution.code = normalizeCode(stateToSet.automatedSolution?.code);
		state.automatedSolutionOrigCode = state.automatedSolution.code;

		// The page state carries the section address next to the solution, a save answer inside it; a state without
		// it (the delete answer) keeps the shown one.
		if (Object.hasOwn(stateToSet, 'intranetCustomSectionUrl'))
		{
			state.intranetCustomSectionUrl = normalizeUrl(stateToSet.intranetCustomSectionUrl);
		}
		else if (Object.hasOwn(stateToSet.automatedSolution ?? {}, 'url'))
		{
			state.intranetCustomSectionUrl = normalizeUrl(stateToSet.automatedSolution.url);
		}

		// A save answer carries the solution only: the section must not disappear until the page is reloaded.
		if (Object.hasOwn(stateToSet, 'isVibeFeatureEnabled'))
		{
			state.isVibeFeatureEnabled = Text.toBoolean(stateToSet.isVibeFeatureEnabled);
		}

		if (Object.hasOwn(stateToSet, 'isVibeAvailable'))
		{
			state.isVibeAvailable = Text.toBoolean(stateToSet.isVibeAvailable);
		}

		if (Object.hasOwn(stateToSet, 'isAddressEditingSupported'))
		{
			state.isAddressEditingSupported = Text.toBoolean(stateToSet.isAddressEditingSupported);
		}

		state.permissions.canMoveSmartProcessFromCrm = Text.toBoolean(
			stateToSet.permissions?.canMoveSmartProcessFromCrm ?? false,
		);
		state.permissions.canMoveSmartProcessFromAnotherAutomatedSolution = Text.toBoolean(
			stateToSet.permissions?.canMoveSmartProcessFromAnotherAutomatedSolution ?? false,
		);

		state.dynamicTypesTitles = normalizeDynamicTypesTitles(stateToSet.dynamicTypesTitles);

		state.errors = normalizeErrors(stateToSet.errors);

		state.isModified = false;
		state.isPermissionsLayoutV2Enabled = Text.toBoolean(
			stateToSet.isPermissionsLayoutV2Enabled ?? false,
		);
	},

	// Applies the checked server baseline and the draft in one commit; rights, type titles, flags, errors and
	// revisions are not part of it and stay as they are.
	applyVerifiedState: (state: StateShape, { baseline, draft, isModified }: VerifiedState): void => {
		const draftTypeIds = normalizeTypesIds(draft.typeIds);
		// A draft or a baseline without the additional types leaves the ones the form has.
		const draftAdditionalTypeIds = normalizeTypesIds(
			draft.additionalTypeIds ?? state.automatedSolution.additionalTypeIds,
		);
		const baselineAdditionalTypeIds = normalizeTypesIds(
			baseline.additionalTypeIds ?? state.automatedSolutionOrigAdditionalTypeIds,
		);
		// With no additional types on either side the solution keeps the shape it had before them.
		const hasAdditionalTypeIds = draftAdditionalTypeIds.length > 0 || baselineAdditionalTypeIds.length > 0;

		const code = Object.hasOwn(draft, 'code') ? draft.code : state.automatedSolution.code;
		state.automatedSolution = {
			id: normalizeId(baseline.id),
			title: normalizeTitle(draft.title),
			typeIds: [...draftTypeIds],
			...(hasAdditionalTypeIds ? { additionalTypeIds: [...draftAdditionalTypeIds] } : {}),
			intranetCustomSectionId: normalizeId(baseline.intranetCustomSectionId),
			description: toDescriptionValue(draft.description),
			isVibeEnabled: normalizeVibeEnabled(draft.isVibeEnabled),
			vibeId: normalizeVibeId(baseline.vibeId),
			...(Type.isNil(code) ? {} : { code }),
		};
		state.automatedSolutionOrigTypeIds = [...normalizeTypesIds(baseline.typeIds)];
		state.automatedSolutionOrigAdditionalTypeIds = [...baselineAdditionalTypeIds];
		state.automatedSolutionOrigIsVibeEnabled = normalizeVibeEnabled(baseline.isVibeEnabled);
		if (Object.hasOwn(baseline, 'code'))
		{
			state.automatedSolutionOrigCode = normalizeCode(baseline.code);
		}
		if (Object.hasOwn(baseline, 'url'))
		{
			state.intranetCustomSectionUrl = normalizeUrl(baseline.url);
		}
		state.isModified = Boolean(isModified);
	},

	// The id of a solution the server has already created is accepted at once, so the next save updates it.
	acceptIdentity: (state: StateShape, { id, vibeId }: { id: unknown, vibeId?: unknown }): void => {
		state.automatedSolution.id = normalizeId(id);
		state.automatedSolution.vibeId = normalizeVibeId(vibeId);
	},

	setRecovery: (state: StateShape, recovery: Partial<RecoveryState>): void => {
		if (Object.hasOwn(recovery, 'status') && !RECOVERY_STATUSES.has(recovery.status as RecoveryStatus))
		{
			return;
		}

		state.recovery = {
			...state.recovery,
			...Runtime.clone(recovery),
		};
	},

	setErrors: (state: StateShape, errors: Error[]): void => {
		state.errors = normalizeErrors(errors);
	},
	removeError: (state: StateShape, error: Error): void => {
		if (!isValidError(error))
		{
			return;
		}

		state.errors = state.errors.filter((x) => x !== error);
	},

	setTitle: (state: StateShape, title: string): void => {
		const newTitle = normalizeTitle(title);

		if (newTitle !== state.automatedSolution.title)
		{
			markEdited(state, 'title');
		}

		state.automatedSolution.title = newTitle;
	},

	setDescription: (state: StateShape, description: string): void => {
		const newDescription = toDescriptionValue(description);

		if (newDescription !== state.automatedSolution.description)
		{
			markEdited(state, 'description');
		}

		state.automatedSolution.description = newDescription;
	},

	// A type is primary or additional here, never both: adding it to one list takes it out of the other.
	addTypeId: (state: StateShape, typeId: number): void => {
		addToTypeList(state, 'typeIds', typeId);
	},

	removeTypeId: (state: StateShape, typeId: number): void => {
		removeFromTypeList(state, 'typeIds', typeId);
	},

	addAdditionalTypeId: (state: StateShape, typeId: number): void => {
		addToTypeList(state, 'additionalTypeIds', typeId);
	},

	removeAdditionalTypeId: (state: StateShape, typeId: number): void => {
		removeFromTypeList(state, 'additionalTypeIds', typeId);
	},

	// The typed code stays as it is, an empty one included: the form does not replace it. The save sends an emptied
	// saved code for the server to refuse and leaves out an empty one of a new solution, so the server generates it.
	setCode: (state: StateShape, code: string): void => {
		const newCode = String(code ?? '');

		if (newCode !== state.automatedSolution.code)
		{
			markEdited(state, 'code');
			// The inline error belongs to the value it was given for.
			state.errors = state.errors.filter((error) => !isAddressError(error));
		}

		state.automatedSolution.code = newCode;
	},

	setIsVibeEnabled: (state: StateShape, isVibeEnabled: boolean): void => {
		const newIsVibeEnabled = normalizeVibeEnabled(isVibeEnabled);

		if (newIsVibeEnabled !== state.automatedSolution.isVibeEnabled)
		{
			markEdited(state, 'isVibeEnabled');
		}

		state.automatedSolution.isVibeEnabled = newIsVibeEnabled;
	},
};

const RECOVERY_STATUSES: Set<RecoveryStatus> = new Set(['idle', 'loading', 'failed', 'ready']);

function markEdited(state: StateShape, field: EditableField): void
{
	state.isModified = true;
	state.revisions[field] += 1;
}

type TypeListField = 'typeIds' | 'additionalTypeIds';

function addToTypeList(state: StateShape, field: TypeListField, typeId: number): void
{
	const normalizedTypeId = normalizeTypeId(typeId);
	if (normalizedTypeId <= 0)
	{
		return;
	}

	if (readTypeList(state, field).includes(normalizedTypeId))
	{
		return;
	}

	removeFromTypeList(state, field === 'typeIds' ? 'additionalTypeIds' : 'typeIds', normalizedTypeId);

	state.automatedSolution[field] = [...readTypeList(state, field), normalizedTypeId];
	markEdited(state, field);
}

function removeFromTypeList(state: StateShape, field: TypeListField, typeId: number): void
{
	const normalizedTypeId = normalizeTypeId(typeId);
	if (normalizedTypeId <= 0)
	{
		return;
	}

	const typeIds = readTypeList(state, field);
	const newTypeIds = typeIds.filter((id) => id !== normalizedTypeId);
	if (newTypeIds.length === typeIds.length)
	{
		return;
	}

	state.automatedSolution[field] = newTypeIds;
	markEdited(state, field);
}

// A solution verified without additional types does not carry the list at all.
function readTypeList(state: StateShape, field: TypeListField): number[]
{
	return state.automatedSolution[field] ?? [];
}

function normalizeVibeEnabled(isVibeEnabled: unknown): boolean
{
	return Text.toBoolean(isVibeEnabled ?? false);
}

function normalizeVibeId(vibeId: unknown): number
{
	return Math.max(Text.toInteger(vibeId ?? 0), 0);
}

function normalizeCode(code: unknown): string | null
{
	return Type.isStringFilled(code) ? code : null;
}

function normalizeUrl(url: unknown): string | null
{
	return Type.isStringFilled(url) ? url : null;
}
