/**
 * @namespace {BX.UI}
 */
export default class ButtonIconPosition
{
	static LEFT = 'left' as const;
	static RIGHT = 'right' as const;
}

export type ButtonIconPositionValue = (typeof ButtonIconPosition)[Exclude<keyof typeof ButtonIconPosition, 'prototype'>];
