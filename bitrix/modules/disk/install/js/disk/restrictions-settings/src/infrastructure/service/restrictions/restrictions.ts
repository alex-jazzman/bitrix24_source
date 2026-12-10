import { ajax, Type } from 'main.core';

import {
	type FormatPolicyDraft,
	type FormatPolicySnapshot,
	type FormatPreset,
} from '../../../model/format-policy/types';

import {
	mapDepartmentsAvailableToModel,
	mapDraftToDto,
	mapPresetMapToModel,
	mapRejectionToModel,
	mapRulesLimitToModel,
	mapSnapshotToModel,
	mapTeamsAvailableToModel,
	type RestrictionsRejection,
} from './mappers';
import {
	type FormatPolicyResponseDto,
	type FormatPolicySaveResponseDto,
	type RestrictionsErrorDto,
} from './types';

const GET_FORMAT_POLICY_ACTION = 'disk.api.restrictions.getFormatPolicy';
const SAVE_FORMAT_POLICY_ACTION = 'disk.api.restrictions.saveFormatPolicy';

const TRANSPORT_ERROR_CODE = 'transport';

// Availability is decided before the section is rendered, so the answer carries it and the read
// does not: what crosses is the saved policy, the reference book of the presets, whether
// departments and teams can be addressees of private rules and how many private rules the portal may have.
export type FormatPolicyLoad = {
	policy: FormatPolicySnapshot,
	presetMap: FormatPreset[],
	departmentsAvailable: boolean,
	teamsAvailable: boolean,
	rulesLimit: number,
};

// A refusal the controller named keeps its code, its own text and the items it named back;
// everything else arrives as a transport failure without a message the section could show.
export class RestrictionsRequestError extends Error
{
	constructor(
		readonly code: string,
		message: string = '',
		readonly rejection: RestrictionsRejection = { extensions: [], presets: [] },
	)
	{
		super(message);
		this.name = 'RestrictionsRequestError';
	}
}

function toRequestError(failure: unknown): RestrictionsRequestError
{
	const errors = Type.isPlainObject(failure) ? (failure as { errors?: unknown }).errors : null;
	if (Type.isArray(errors) && errors.length > 0)
	{
		const error = errors[0] as { code?: unknown, message?: unknown, customData?: unknown };
		if (Type.isStringFilled(error.code))
		{
			return new RestrictionsRequestError(
				error.code,
				Type.isStringFilled(error.message) ? error.message : '',
				mapRejectionToModel(
					Type.isPlainObject(error.customData) ? (error.customData as RestrictionsErrorDto) : {},
				),
			);
		}
	}

	return new RestrictionsRequestError(TRANSPORT_ERROR_CODE);
}

function assertSuccess<Data>(response: unknown): Data
{
	if (
		!Type.isPlainObject(response)
		|| (response as { status?: unknown }).status !== 'success'
		|| !Type.isPlainObject((response as { data?: unknown }).data)
	)
	{
		throw new RestrictionsRequestError(TRANSPORT_ERROR_CODE);
	}

	return (response as { data: Data }).data;
}

/**
 * The action is read-only and answers GET only, so the default POST of the transport
 * is overridden here rather than at every call site.
 */
export async function getFormatPolicy(): Promise<FormatPolicyLoad>
{
	const response = await ajax
		.runAction(GET_FORMAT_POLICY_ACTION, { method: 'GET' })
		.catch((failure: unknown) => {
			throw toRequestError(failure);
		});

	const answer = assertSuccess<FormatPolicyResponseDto>(response);

	return {
		policy: mapSnapshotToModel(answer.policy),
		presetMap: mapPresetMapToModel(answer.presetMap),
		departmentsAvailable: mapDepartmentsAvailableToModel(answer.departmentsAvailable),
		teamsAvailable: mapTeamsAvailableToModel(answer.teamsAvailable),
		rulesLimit: mapRulesLimitToModel(answer.rulesLimit),
	};
}

/**
 * Saves the policy and answers with the snapshot as it was stored: the server normalizes the
 * list, so what comes back is the ground the section stands on afterwards.
 */
export async function saveFormatPolicy(draft: FormatPolicyDraft): Promise<FormatPolicySnapshot>
{
	const response = await ajax
		.runAction(SAVE_FORMAT_POLICY_ACTION, { data: mapDraftToDto(draft) })
		.catch((failure: unknown) => {
			throw toRequestError(failure);
		});

	return mapSnapshotToModel(assertSuccess<FormatPolicySaveResponseDto>(response).policy);
}
