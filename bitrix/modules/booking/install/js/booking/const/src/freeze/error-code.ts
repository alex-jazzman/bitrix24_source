/**
 * Codes of `Bitrix\Booking\Internals\Exception\Exception`. The server owns every check behind
 * them, so the interface picks what to show by the code it gets back and by nothing else.
 */
export enum ErrorCode {
	ResourceTypeNotFound = 1013,
	ResourceTypeNameTaken = 1053,
	ResourceTypeNameEmpty = 1054,
	ResourceTypeNameTooLong = 1055,
	ResourceTypeHasResources = 1057,
	ResourceTypeTargetNotFound = 1058,
	ResourceCalendarAccessDenied = 1059,
}
