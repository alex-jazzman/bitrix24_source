/**
 * @namespace {BX.UI}
 */
export class CounterStyle
{
	static readonly FILLED_EXTRA = '--style-filled-extra';
	static readonly FILLED = '--style-filled';
	static readonly FILLED_INVERTED = '--style-filled-inverted';
	static readonly FILLED_ALERT = '--style-filled-alert';
	static readonly FILLED_ALERT_INVERTED = '--style-filled-alert-inverted';
	static readonly FILLED_WARNING = '--style-filled-warning';
	static readonly FILLED_SUCCESS = '--style-filled-success';
	static readonly FILLED_SUCCESS_INVERTED = '--style-filled-success-inverted';
	static readonly FILLED_NO_ACCENT = '--style-filled-no-accent';
	static readonly FILLED_NO_ACCENT_INVERTED = '--style-filled-no-accent-inverted';
	static readonly TINTED_NO_ACCENT = '--style-tinted-no-accent';
	static readonly OUTLINE_NO_ACCENT = '--style-outline-no-accent';
}

export type CounterStyleValue = typeof CounterStyle[Exclude<keyof typeof CounterStyle, 'prototype'>];
