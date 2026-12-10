export const EventList = Object.freeze({
	HR_DATA_MAPPER_FOOTER_DISPLAY: 'hr-data-mapper-footer-display',
	HR_DATA_MAPPER_FORCE_SYNC: 'hr-data-mapper-force-sync',
	HR_DATA_MAPPER_DATA_WAS_SAVED: 'hr-data-mapper-data-was-saved',
	HR_DATA_MAPPER_CLEAR_SEARCH_INPUT: 'hr-data-mapper-clear-search-input',
	HR_DATA_MAPPER_DONE: 'hr-data-mapper-done',
});

export const Status = Object.freeze({
	done: 'done',
	pending: 'pending',
	loading: 'loading',
	salaryDone: 'salaryDone',
	searchNotFound: 'searchNotFound',
});

// EVENT-01: the only way the document preparation window asks to remove a participant from the
// document. The window publishes it, the banner of sign that opened the window handles it.
export const MEMBER_REMOVE_REQUESTED_EVENT = 'BX.Humanresources.HcmLink.DataMapper:onMemberRemoveRequested';
