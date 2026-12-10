export const AlertDesign = Object.freeze({
	tinted: 'tinted',
	tintedSuccess: 'tinted-success',
	tintedWarning: 'tinted-warning',
	tintedAlert: 'tinted-alert',
} as const);

export type AlertDesign = typeof AlertDesign[keyof typeof AlertDesign];
