declare type OpenDiscussChatParams = {
	reportId: number,
};

declare type OpenMonthPickerParams = {
	timestamp?: number,
	onPicked?: (monthStart: number) => void,
};

declare type OpenReportParams = {
	reportId: number,
	// A hint the server checks against the stored row; it restores the owner itself when none is named.
	userId?: number,
	// The address the report was addressed by, opened as a portal page when the card cannot be shown.
	url?: string,
};

declare type OpenUserSelectorParams = {
	selectedUserIds?: number[],
	parentWidget?: object,
};
