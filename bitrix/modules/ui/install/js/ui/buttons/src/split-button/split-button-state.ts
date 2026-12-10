/**
 * @namespace {BX.UI}
 */
export default class SplitButtonState
{
	static HOVER = 'ui-btn-hover' as const;
	static MAIN_HOVER = 'ui-btn-main-hover' as const;
	static MENU_HOVER = 'ui-btn-menu-hover' as const;
	static ACTIVE = 'ui-btn-active' as const;
	static MAIN_ACTIVE = 'ui-btn-main-active' as const;
	static MENU_ACTIVE = 'ui-btn-menu-active' as const;
	static DISABLED = 'ui-btn-disabled' as const;
	static MAIN_DISABLED = 'ui-btn-main-disabled' as const;
	static MENU_DISABLED = 'ui-btn-menu-disabled' as const;
	static CLOCKING = 'ui-btn-clock' as const;
	static WAITING = 'ui-btn-wait' as const;
	static AI_WAITING = 'ui-btn-ai-waiting' as const;
}

export type SplitButtonStateValue = (typeof SplitButtonState)[Exclude<keyof typeof SplitButtonState, 'prototype'>];
