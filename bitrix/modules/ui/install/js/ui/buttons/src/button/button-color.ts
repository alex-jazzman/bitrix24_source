/**
 * @namespace {BX.UI}
 */
export default class ButtonColor
{
	static DANGER = 'ui-btn-danger' as const;
	static DANGER_DARK = 'ui-btn-danger-dark' as const;
	static DANGER_LIGHT = 'ui-btn-danger-light' as const;
	static SUCCESS = 'ui-btn-success' as const;
	static SUCCESS_DARK = 'ui-btn-success-dark' as const;
	static SUCCESS_LIGHT = 'ui-btn-success-light' as const;
	static PRIMARY_DARK = 'ui-btn-primary-dark' as const;
	static PRIMARY = 'ui-btn-primary' as const;
	static SECONDARY = 'ui-btn-secondary' as const;
	static SECONDARY_LIGHT = 'ui-btn-secondary-light' as const;
	static WARNING_LIGHT = 'ui-btn-warning-light' as const;
	static LINK = 'ui-btn-link' as const;
	static LIGHT = 'ui-btn-light' as const;
	static LIGHT_BORDER = 'ui-btn-light-border' as const;
	static AI = 'ui-btn-color-ai' as const;
	static BASE_LIGHT = 'ui-btn-base-light' as const;
	static COLLAB = 'ui-btn-collab' as const;
	static PRIMARY_BORDER = 'ui-btn-primary-border' as const;
	static CURTAIN_PRIMARY = 'ui-btn-primary-curtain' as const;
	static CURTAIN_WARNING = 'ui-btn-primary-warning' as const;
}

export type ButtonColorValue = (typeof ButtonColor)[Exclude<keyof typeof ButtonColor, 'prototype'>];
