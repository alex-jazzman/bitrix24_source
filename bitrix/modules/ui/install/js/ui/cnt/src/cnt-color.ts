/**
 * @namespace {BX.UI}
 */
export default class CounterColor
{
	static readonly DANGER = 'ui-counter-danger';
	static readonly WARNING = 'ui-counter-warning';
	static readonly SUCCESS = 'ui-counter-success';
	static readonly PRIMARY = 'ui-counter-primary';
	static readonly GRAY = 'ui-counter-gray';
	static readonly LIGHT = 'ui-counter-light';
	static readonly WHITE = 'ui-counter-white';
	static readonly DARK = 'ui-counter-dark';
	static readonly THEME = 'ui-counter-theme';
}

export type CounterColorValue = typeof CounterColor[Exclude<keyof typeof CounterColor, 'prototype'>];
