/**
 * @namespace {BX.UI}
 */
export default class SplitSubButtonType
{
	static MAIN = 'ui-btn-main' as const;
	static MENU = 'ui-btn-menu' as const;
	static SWITCHER = 'ui-btn-switcher' as const;
}

export type SplitSubButtonTypeValue = (
	(typeof SplitSubButtonType)[Exclude<keyof typeof SplitSubButtonType, 'prototype'>]
);
