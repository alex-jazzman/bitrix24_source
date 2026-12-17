import { ajax, Type } from 'main.core';

import { MAX_QUOTA_GB, MIN_QUOTA_GB } from '../../../const/quota-limit';
import {
	type AssignBatchRequest,
	type AssignmentPreview,
	type CoveredDepartment,
	type RecipientEntity,
	type RecipientResolution,
} from '../../../model/quota-list/types';

import {
	mapBatchOutcomeToModel,
	type BatchAssignmentResult,
	mapCoverageToModel,
	mapPreviewToModel,
	mapRemovalToModel,
	mapResolutionToModel,
	type QuotaRemoval,
} from './mappers';
import {
	type QuotaAssignBatchRequestDto,
	type QuotaAssignBatchResponseDto,
	type QuotaDescribeSelectionRequestDto,
	type QuotaDescribeSelectionResponseDto,
	type QuotaPreviewRequestDto,
	type QuotaPreviewResponseDto,
	type QuotaRemoveBatchRequestDto,
	type QuotaRemoveBatchResponseDto,
	type QuotaRemoveRequestDto,
	type QuotaRemoveResponseDto,
	type QuotaResolveRecipientsRequestDto,
	type QuotaResolveRecipientsResponseDto,
} from './types';

const REMOVE_ACTION = 'disk.api.restrictions.quota.remove';
const REMOVE_BATCH_ACTION = 'disk.api.restrictions.quota.removeBatch';
const RESOLVE_RECIPIENTS_ACTION = 'disk.api.restrictions.quota.resolveRecipients';
const DESCRIBE_SELECTION_ACTION = 'disk.api.restrictions.quota.describeSelection';
const PREVIEW_ACTION = 'disk.api.restrictions.quota.preview';
const ASSIGN_BATCH_ACTION = 'disk.api.restrictions.quota.assignBatch';

const TRANSPORT_ERROR_CODE = 'transport';

// The code the contract answers a batch it can make nothing of with. A batch judged here is refused
// under the same name: where the refusal was made changes nothing about what it means.
const INVALID_BATCH_ERROR_CODE = 'INVALID_BATCH';

// The code the contract answers a limit outside its bounds with. A limit stopped here is answered
// by the same name, so the administrator is told one thing whichever side did the judging.
const INVALID_QUOTA_SIZE_ERROR_CODE = 'INVALID_QUOTA_SIZE';

/**
 * Employees one batch takes the limit away from at once, as the contract bounds it. A page of the
 * list is half of that, so a whole page marked in the head always comes off as one batch.
 */
export const MAX_BATCH_SIZE = 100;

// Employees one preview of an assignment is counted over at once, as the contract bounds it.
export const MAX_PREVIEW_BATCH_SIZE = 1000;

// The code the contract answers a list of recipients it can make nothing of with.
const INVALID_RECIPIENTS_ERROR_CODE = 'INVALID_RECIPIENTS';

// A refusal the controller named keeps its code and its own text; everything else arrives as a
// transport failure without a message the section could show.
export class QuotaRequestError extends Error
{
	constructor(readonly code: string, message: string = '')
	{
		super(message);
		this.name = 'QuotaRequestError';
	}
}

function toRequestError(failure: unknown): QuotaRequestError
{
	const errors = Type.isPlainObject(failure) ? (failure as { errors?: unknown }).errors : null;
	if (Type.isArray(errors) && errors.length > 0)
	{
		const error = errors[0] as { code?: unknown, message?: unknown };
		if (Type.isStringFilled(error.code))
		{
			return new QuotaRequestError(
				error.code,
				Type.isStringFilled(error.message) ? error.message : '',
			);
		}
	}

	return new QuotaRequestError(TRANSPORT_ERROR_CODE);
}

function assertSuccess<Data>(response: unknown): Data
{
	if (
		!Type.isPlainObject(response)
		|| (response as { status?: unknown }).status !== 'success'
		|| !Type.isPlainObject((response as { data?: unknown }).data)
	)
	{
		throw new QuotaRequestError(TRANSPORT_ERROR_CODE);
	}

	return (response as { data: Data }).data;
}

function isQuotaWithinTheContract(quotaGb: number): boolean
{
	return Type.isInteger(quotaGb) && quotaGb >= MIN_QUOTA_GB && quotaGb <= MAX_QUOTA_GB;
}

/**
 * Takes the personal limit away from one employee and answers whether there was one to take away.
 *
 * The employee travels as a number and as nothing else. The parameter of the action is typed, so a
 * value of another kind is refused by the binding of the engine before the action is entered at
 * all, and that refusal arrives as a 200 carrying the text of an exception rather than as a code
 * the section could read - a wrong value must not be assembled here in the first place, and one
 * that was is refused without a request.
 */
export async function removeQuota(userId: number): Promise<boolean>
{
	if (!Type.isInteger(userId))
	{
		throw new QuotaRequestError(TRANSPORT_ERROR_CODE);
	}

	const request: QuotaRemoveRequestDto = { userId };

	const response = await ajax
		.runAction(REMOVE_ACTION, { data: request })
		.catch((failure: unknown) => {
			throw toRequestError(failure);
		});

	return assertSuccess<QuotaRemoveResponseDto>(response).removed;
}

/**
 * Takes the personal limits away from several employees at once and answers for each of them.
 *
 * The batch is no transaction and only a request no batch can be made of is refused as a whole: an
 * employee the portal does not have and an employee who was given no limit are named in the answer
 * instead of failing the call. What the employees are judged by here is what the contract bounds
 * the batch by - a selection of nobody, one of more than the ceiling, an employee named by anything
 * but a whole number. The judging is repeated on this side because a request the server would
 * refuse costs the administrator the wait for the refusal, and because the employees must travel as
 * a list: a lone number sent in its place is lost to the binding of the engine before the action is
 * entered, and comes back as a 200 carrying the text of an exception.
 */
export async function removeQuotaBatch(userIds: number[]): Promise<QuotaRemoval>
{
	if (!isBatchWithinTheContract(userIds))
	{
		throw new QuotaRequestError(INVALID_BATCH_ERROR_CODE);
	}

	const request: QuotaRemoveBatchRequestDto = { userIds: [...userIds] };

	const response = await ajax
		.runAction(REMOVE_BATCH_ACTION, { data: request })
		.catch((failure: unknown) => {
			throw toRequestError(failure);
		});

	return mapRemovalToModel(assertSuccess<QuotaRemoveBatchResponseDto>(response));
}

function isBatchWithinTheContract(userIds: number[], maxBatchSize: number = MAX_BATCH_SIZE): boolean
{
	return Type.isArrayFilled(userIds)
		&& userIds.length <= maxBatchSize
		&& userIds.every((userId: number): boolean => Type.isInteger(userId));
}

/**
 * Resolves the chips of the recipient field into the employees each of them stands for right now.
 * A chip the portal cannot resolve is named among the unavailable instead of failing the call.
 */
export async function resolveRecipients(entities: RecipientEntity[]): Promise<RecipientResolution>
{
	if (
		!Type.isArrayFilled(entities)
		|| !entities.every((entity: RecipientEntity): boolean => isKnownEntity(entity))
	)
	{
		throw new QuotaRequestError(INVALID_RECIPIENTS_ERROR_CODE);
	}

	const request: QuotaResolveRecipientsRequestDto = {
		entities: entities.map((entity: RecipientEntity): RecipientEntity => ({
			entityType: entity.entityType,
			entityId: entity.entityId,
			includeNested: entity.includeNested,
		})),
	};

	const response = await ajax
		.runAction(RESOLVE_RECIPIENTS_ACTION, { data: request })
		.catch((failure: unknown) => {
			throw toRequestError(failure);
		});

	return mapResolutionToModel(assertSuccess<QuotaResolveRecipientsResponseDto>(response));
}

function isKnownEntity(entity: RecipientEntity): boolean
{
	return (entity.entityType === 'user' || entity.entityType === 'department')
		&& Type.isInteger(entity.entityId)
		&& Type.isBoolean(entity.includeNested);
}

/**
 * Names the departments the selected rows take in whole, so that editing them shows departments
 * rather than a hundred people. No more rows are asked about than one page can mark.
 */
export async function describeSelection(userIds: number[]): Promise<{ departments: CoveredDepartment[] }>
{
	if (!isBatchWithinTheContract(userIds))
	{
		throw new QuotaRequestError(INVALID_BATCH_ERROR_CODE);
	}

	const request: QuotaDescribeSelectionRequestDto = { userIds: [...userIds] };

	const response = await ajax
		.runAction(DESCRIBE_SELECTION_ACTION, { data: request })
		.catch((failure: unknown) => {
			throw toRequestError(failure);
		});

	return { departments: mapCoverageToModel(assertSuccess<QuotaDescribeSelectionResponseDto>(response)) };
}

/**
 * Tells what assigning the limit to one batch of employees would do, writing nothing. A larger
 * selection is split into batches by the scenario, not here.
 */
export async function previewAssignment(userIds: number[], quotaGb: number): Promise<AssignmentPreview>
{
	if (!isQuotaWithinTheContract(quotaGb))
	{
		throw new QuotaRequestError(INVALID_QUOTA_SIZE_ERROR_CODE);
	}

	if (!isBatchWithinTheContract(userIds, MAX_PREVIEW_BATCH_SIZE))
	{
		throw new QuotaRequestError(INVALID_BATCH_ERROR_CODE);
	}

	const request: QuotaPreviewRequestDto = { userIds: [...userIds], quotaGb };

	const response = await ajax
		.runAction(PREVIEW_ACTION, { data: request })
		.catch((failure: unknown) => {
			throw toRequestError(failure);
		});

	return mapPreviewToModel(assertSuccess<QuotaPreviewResponseDto>(response));
}

/**
 * Assigns one limit to one batch of employees and answers for each of them. The batch is no
 * transaction: an employee the limit did not reach is named with a reason, and only they are worth
 * sending again.
 */
export async function assignBatch(request: AssignBatchRequest): Promise<BatchAssignmentResult>
{
	if (!isQuotaWithinTheContract(request.quotaGb))
	{
		throw new QuotaRequestError(INVALID_QUOTA_SIZE_ERROR_CODE);
	}

	if (!isBatchWithinTheContract(request.userIds))
	{
		throw new QuotaRequestError(INVALID_BATCH_ERROR_CODE);
	}

	const data: QuotaAssignBatchRequestDto = {
		userIds: [...request.userIds],
		quotaGb: request.quotaGb,
		confirmReplace: request.confirmReplace === true,
		confirmBelowUsage: request.confirmBelowUsage === true,
	};

	const response = await ajax
		.runAction(ASSIGN_BATCH_ACTION, { data })
		.catch((failure: unknown) => {
			throw toRequestError(failure);
		});

	return mapBatchOutcomeToModel(assertSuccess<QuotaAssignBatchResponseDto>(response));
}
