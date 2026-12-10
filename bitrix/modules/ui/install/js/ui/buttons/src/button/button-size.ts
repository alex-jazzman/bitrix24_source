/**
 * @namespace {BX.UI}
 */
export default class ButtonSize
{
	static EXTRA_LARGE = 'ui-btn-xl' as const;
	static LARGE = 'ui-btn-lg' as const;
	static MEDIUM = 'ui-btn-md' as const;
	static SMALL = 'ui-btn-sm' as const;
	static EXTRA_SMALL = 'ui-btn-xs' as const;
	static EXTRA_EXTRA_SMALL = 'ui-btn-xss' as const;
}

export type ButtonSizeValue = (typeof ButtonSize)[Exclude<keyof typeof ButtonSize, 'prototype'>];
