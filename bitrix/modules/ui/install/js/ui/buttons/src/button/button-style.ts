/**
 * @namespace {BX.UI}
 */
export default class ButtonStyle
{
	static NO_CAPS = 'ui-btn-no-caps' as const;
	static ROUND = 'ui-btn-round' as const;
	static DROPDOWN = 'ui-btn-dropdown' as const;
	static COLLAPSED = 'ui-btn-collapsed' as const;
	static DEPEND_ON_THEME = 'ui-btn-themes' as const;
}

export type ButtonStyleValue = (typeof ButtonStyle)[Exclude<keyof typeof ButtonStyle, 'prototype'>];
