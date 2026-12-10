export const InputSize = Object.freeze({
	Lg: 'l',
	Md: 'm',
	Sm: 's',
});

export type InputSize = typeof InputSize[keyof typeof InputSize];

export const InputDesign = Object.freeze({
	Primary: 'primary',
	Grey: 'grey',
	LightGrey: 'light-grey',
	Disabled: 'disabled',
	Naked: 'naked',
});

export type InputDesign = typeof InputDesign[keyof typeof InputDesign];

export type InputResize = 'none' | 'both' | 'horizontal' | 'vertical';

// Keys that open the choice of a clickable field, as a click does.
export const CLICKABLE_KEYS = new Set(['Enter', ' ', 'ArrowDown']);
