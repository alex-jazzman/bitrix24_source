export const RightsPopupMode = Object.freeze({
	Storage: 'storage',
	Object: 'object',
});

export type RightsPopupModeValue = (typeof RightsPopupMode)[keyof typeof RightsPopupMode];

export const TestId = Object.freeze({
	popup: 'disk-rights-popup',
	row: 'disk-rights-member-row',
	level: 'disk-rights-member-level',
	levelOption: 'disk-rights-level-option',
	remove: 'disk-rights-member-remove',
	add: 'disk-rights-recipient-add',
	showExtended: 'disk-rights-show-extended',
	systemFolders: 'disk-rights-system-folders',
});
