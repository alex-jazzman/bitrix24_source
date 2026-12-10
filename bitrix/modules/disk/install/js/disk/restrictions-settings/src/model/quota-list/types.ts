// Where the size of a row stands: counted and current, waiting to be counted again, or being
// counted right now - the section shows the last known size and says which of the three it is.
export type UsageStatus = 'actual' | 'stale' | 'calculating';

/**
 * One employee of the list and the limit they were given.
 *
 * The sizes are bytes, as the server keeps them. How full the limit is, whether it was gone over
 * and whether the size is still being counted are decided by the server and read as they came:
 * counted here as well, the two answers would part one day.
 *
 * A position nobody filled in arrives as nothing at all - an empty one is the same absence and the
 * server has already made it one.
 */
export type QuotaRow = {
	userId: number,
	userName: string,
	userPosition: string | null,
	userAvatar: string | null,
	quotaSize: number,
	usedSize: number | null,
	usageStatus: UsageStatus,
	usagePercent: number | null,
	isOverLimit: boolean,
	departments: QuotaRowDepartment[],
	fillStatus: FillStatus,
};

// A department the employee belongs to, as the column of the list names it.
export type QuotaRowDepartment = {
	id: number,
	name: string,
};

/**
 * How full the limit is, as the server judged it. An unknown fill is no status at all: the size is
 * still being counted or was never counted, and the row says so instead.
 */
export type FillStatus = 'within' | 'reached' | 'exceeded' | 'unknown';

// What a chip of the recipient field stands for when it is resolved into employees.
export type RecipientEntity = {
	entityType: 'user' | 'department',
	entityId: number,
	includeNested: boolean,
};

/**
 * Employees each chip stood for at the moment it was resolved. A chip the portal could not resolve
 * - a department deleted meanwhile, an employee dismissed - is named among the unavailable by its
 * key and has no group.
 */
export type RecipientResolution = {
	groups: RecipientGroup[],
	unavailable: string[],
};

export type RecipientGroup = {
	key: string,
	userIds: number[],
};

/**
 * A department the selected employees take in whole - with its subdepartments where they take
 * those as well. The members are the ones selected, so a chip made of it stands for no one else.
 */
export type CoveredDepartment = {
	id: number,
	includeNested: boolean,
	name: string,
	userIds: number[],
};

/**
 * A chip of the recipient field. A snapshot department is a department drawn out of rows selected
 * in the list: it stands for those rows alone and is never resolved anew.
 */
export type RecipientChip = {
	key: string,
	kind: 'user' | 'department' | 'department-snapshot',
	title: string,
	includeNested: boolean,
};

// An employee the assignment leaves out - dismissed, deactivated, a service account.
export type ExcludedRecipient = {
	userId: number,
	name: string,
};

/**
 * What assigning one limit would do, written nowhere yet. The existing sizes are the distinct
 * limits already held, no more than two of them: one tells the limits are all the same.
 */
export type AssignmentPreview = {
	activeUserIds: number[],
	excluded: ExcludedRecipient[],
	existingCount: number,
	existingSizes: number[],
	belowUsageCount: number,
	unknownUsageCount: number,
};

export type AssignBatchRequest = {
	userIds: number[],
	quotaGb: number,
	confirmReplace: boolean,
	confirmBelowUsage: boolean,
};

// An employee the limit was not assigned to, named and explained by the server.
export type BatchFailure = {
	userId: number,
	name: string,
	code: string,
	message: string,
};

export type BatchOutcome = {
	assigned: number[],
	failed: BatchFailure[],
};
