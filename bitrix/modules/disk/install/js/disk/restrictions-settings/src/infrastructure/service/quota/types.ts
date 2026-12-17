/**
 * The shapes of the quota controller as they travel. They stop at the mapping of this service:
 * what the section holds is the model, so a field the server adds to an answer has to be taken
 * over here before it reaches anything else.
 */

/**
 * Employees a removal takes the limit away from, as the two actions ask for them.
 *
 * The batch asks for a list and asks for it even where one employee is meant: a scalar sent in its
 * place is refused by the binding of the engine before the action is entered, and that refusal
 * arrives as a 200 carrying the text of an exception rather than as the code the contract keeps for
 * a batch it can make nothing of. The single removal is the mirror of it - its parameter is typed,
 * so an employee named by anything but a number is lost the same way. Neither wrong value is meant
 * to be assembled in the first place, hence the two types.
 */
export type QuotaRemoveRequestDto = {
	userId: number,
};

export type QuotaRemoveBatchRequestDto = {
	userIds: number[],
};

// Whether there was a limit to take away. An employee who was given none is no failure of the call.
export type QuotaRemoveResponseDto = {
	removed: boolean,
};

// Why the limit of one employee did not come off, in words the server means for the administrator.
// The name is empty for an employee the portal does not have.
export type QuotaRemoveFailureDto = {
	userId: number,
	name: string,
	message: string,
};

/**
 * What the batch did, employee by employee. Both lists answer in the order the employees were asked
 * about, so the administrator reads them against the marks they made rather than looking the rows
 * up again.
 */
export type QuotaRemoveBatchResponseDto = {
	removed: number[],
	failed: QuotaRemoveFailureDto[],
};

export type RecipientEntityDto = {
	entityType: 'user' | 'department',
	entityId: number,
	includeNested: boolean,
};

export type QuotaResolveRecipientsRequestDto = {
	entities: RecipientEntityDto[],
};

export type QuotaResolveRecipientsResponseDto = {
	groups: { key: string, userIds: number[] }[],
	unavailable: string[],
};

export type QuotaDescribeSelectionRequestDto = {
	userIds: number[],
};

export type CoveredDepartmentDto = {
	id: number,
	includeNested: boolean,
	name: string,
	userIds: number[],
};

export type QuotaDescribeSelectionResponseDto = {
	departments: CoveredDepartmentDto[],
};

export type QuotaPreviewRequestDto = {
	userIds: number[],
	quotaGb: number,
};

export type QuotaPreviewResponseDto = {
	activeUserIds: number[],
	excluded: { userId: number, name: string }[],
	existingCount: number,
	existingSizes: number[],
	belowUsageCount: number,
	unknownUsageCount: number,
};

/**
 * The confirmations travel as booleans and nothing else: the server reads anything but a plain yes
 * as no confirmation, so a flag assembled from something else would quietly refuse the employees
 * it was meant to let through.
 */
export type QuotaAssignBatchRequestDto = {
	userIds: number[],
	quotaGb: number,
	confirmReplace: boolean,
	confirmBelowUsage: boolean,
};

export type QuotaAssignFailureDto = {
	userId: number,
	name: string,
	code: string,
	message: string,
};

export type QuotaAssignBatchResponseDto = {
	assigned: number[],
	failed: QuotaAssignFailureDto[],
	changedCount?: number,
};
