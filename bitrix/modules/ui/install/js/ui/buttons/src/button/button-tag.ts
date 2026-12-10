/**
 * @namespace {BX.UI}
 */
export default class ButtonTag
{
	static BUTTON = 0 as const;
	static LINK = 1 as const;
	static SUBMIT = 2 as const;
	static INPUT = 3 as const;
	static DIV = 4 as const;
	/** Renders a <button> element. */
	static SPAN = 5 as const;
}
export type ButtonTagValue = (typeof ButtonTag)[Exclude<keyof typeof ButtonTag, 'prototype'>];
