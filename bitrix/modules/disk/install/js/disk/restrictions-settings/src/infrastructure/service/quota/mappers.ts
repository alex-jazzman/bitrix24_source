import {
	type AssignmentPreview,
	type BatchFailure,
	type BatchOutcome,
	type CoveredDepartment,
	type ExcludedRecipient,
	type RecipientGroup,
	type RecipientResolution,
} from '../../../model/quota-list/types';

import {
	type CoveredDepartmentDto,
	type QuotaAssignBatchResponseDto,
	type QuotaAssignFailureDto,
	type QuotaDescribeSelectionResponseDto,
	type QuotaPreviewResponseDto,
	type QuotaRemoveBatchResponseDto,
	type QuotaRemoveFailureDto,
	type QuotaResolveRecipientsResponseDto,
} from './types';

/**
 * What a removal did, employee by employee.
 *
 * The batch is no transaction: what came off stays off, and an employee it did not work for is
 * named with a reason instead of undoing the removals that did work. The reason comes from the
 * server and is carried over as it was said - the section knows the employee had no limit, or that
 * the removal broke, only from these words.
 */
export type QuotaRemoval = {
	removed: number[],
	failed: QuotaRemovalReason[],
};

export type QuotaRemovalReason = {
	userId: number,
	name: string,
	message: string,
};

/**
 * The lists are built anew and not passed on: what the section reads afterwards is its own, and
 * an array shared with the answer of the transport would be edited from two sides. The order the
 * server answered in is kept - it is the order the employees were asked about, and the
 * administrator reads the failures against their own marks.
 */
export function mapRemovalToModel(dto: QuotaRemoveBatchResponseDto): QuotaRemoval
{
	return {
		removed: [...dto.removed],
		failed: dto.failed.map((failure: QuotaRemoveFailureDto): QuotaRemovalReason => ({
			userId: failure.userId,
			name: failure.name ?? '',
			message: failure.message,
		})),
	};
}

/**
 * Employees every chip stood for when it was resolved. Each group keeps its own list: a chip holds
 * the members it was resolved with and is never widened by a later reading of its department.
 */
export function mapResolutionToModel(dto: QuotaResolveRecipientsResponseDto): RecipientResolution
{
	return {
		groups: dto.groups.map((group: RecipientGroup): RecipientGroup => ({
			key: group.key,
			userIds: [...group.userIds],
		})),
		unavailable: [...dto.unavailable],
	};
}

export function mapCoverageToModel(dto: QuotaDescribeSelectionResponseDto): CoveredDepartment[]
{
	return dto.departments.map((department: CoveredDepartmentDto): CoveredDepartment => ({
		id: department.id,
		includeNested: department.includeNested,
		name: department.name,
		userIds: [...department.userIds],
	}));
}

export function mapPreviewToModel(dto: QuotaPreviewResponseDto): AssignmentPreview
{
	return {
		activeUserIds: [...dto.activeUserIds],
		excluded: dto.excluded.map((excluded: ExcludedRecipient): ExcludedRecipient => ({
			userId: excluded.userId,
			name: excluded.name,
		})),
		existingCount: dto.existingCount,
		existingSizes: [...dto.existingSizes],
		belowUsageCount: dto.belowUsageCount,
		unknownUsageCount: dto.unknownUsageCount,
	};
}

export type BatchAssignmentResult = BatchOutcome & { changedCount: number };

export function mapBatchOutcomeToModel(dto: QuotaAssignBatchResponseDto): BatchAssignmentResult
{
	return {
		assigned: [...dto.assigned],
		changedCount: dto.changedCount ?? 0,
		failed: dto.failed.map((failure: QuotaAssignFailureDto): BatchFailure => ({
			userId: failure.userId,
			name: failure.name,
			code: failure.code,
			message: failure.message,
		})),
	};
}
