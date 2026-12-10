import { Type } from 'main.core';
import { AirButtonStyle } from 'ui.buttons';
import { Outline } from 'ui.icon-set.api.core';

import { UserStatus } from './user-status';

export type AirTaskButtonAppearance = {
	style: string,
	icon: ?string,
};

export type AirStyledTaskButton = {
	STYLE?: ?string,
	TARGET_USER_STATUS?: number,
	default?: boolean,
};

// every palette of TASK_BUTTON_STYLES and the Air style that replaces it
const AIR_STYLE_BY_PALETTE: Map<string, string> = new Map([
	['ui-btn-primary', AirButtonStyle.FILLED],
	['ui-btn-primary-dark', AirButtonStyle.FILLED],
	['ui-btn-success', AirButtonStyle.FILLED_SUCCESS],
	['ui-btn-success-light', AirButtonStyle.FILLED_SUCCESS],
	['ui-btn-danger', AirButtonStyle.FILLED_ALERT],
	['ui-btn-danger-dark', AirButtonStyle.FILLED_ALERT],
	['ui-btn-danger-light', AirButtonStyle.TINTED_ALERT],
	['ui-btn-secondary', AirButtonStyle.TINTED],
	['ui-btn-light', AirButtonStyle.OUTLINE_NO_ACCENT],
	['ui-btn-light-border', AirButtonStyle.OUTLINE],
	['ui-btn-link', AirButtonStyle.PLAIN_ACCENT],
]);

export const DELEGATE_AIR_STYLE: string = AirButtonStyle.PLAIN;

export function taskButtonAirAppearance(button: AirStyledTaskButton): AirTaskButtonAppearance
{
	if (button.default === true)
	{
		return { style: AirButtonStyle.OUTLINE_ACCENT_2, icon: null };
	}

	const paletteStyle = Type.isStringFilled(button.STYLE) ? AIR_STYLE_BY_PALETTE.get(button.STYLE) : null;
	if (paletteStyle)
	{
		return { style: paletteStyle, icon: null };
	}

	const targetStatus = new UserStatus(button.TARGET_USER_STATUS);
	if (targetStatus.isNo() || targetStatus.isCancel())
	{
		return { style: AirButtonStyle.OUTLINE, icon: Outline.CROSS_M };
	}

	return { style: AirButtonStyle.FILLED, icon: Outline.CHECK_M };
}
