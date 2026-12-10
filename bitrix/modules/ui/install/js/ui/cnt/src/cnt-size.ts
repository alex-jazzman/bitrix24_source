/**
 * @namespace {BX.UI}
 */
export default class CounterSize
{
	static readonly SMALL = 'ui-counter-sm';
	static readonly LARGE = 'ui-counter-lg';
	static readonly MEDIUM = 'ui-counter-md';
}

export type CounterSizeValue = typeof CounterSize[Exclude<keyof typeof CounterSize, 'prototype'>];
