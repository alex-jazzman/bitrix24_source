/**
 * @namespace {BX.UI}
 */
export default class ButtonState
{
	static HOVER = 'ui-btn-hover' as const;
	static ACTIVE = 'ui-btn-active' as const;
	static DISABLED = 'ui-btn-disabled' as const;
	static CLOCKING = 'ui-btn-clock' as const;
	static WAITING = 'ui-btn-wait' as const;
	static AI_WAITING = 'ui-btn-ai-waiting' as const;
}
export type ButtonStateValue = (typeof ButtonState)[Exclude<keyof typeof ButtonState, 'prototype'>];
