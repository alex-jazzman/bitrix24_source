import { Loc } from 'main.core';

import Button from '../button';
import ButtonColor from '../button-color';
import { type ButtonOptions } from '../button-options';

/**
 * @namespace {BX.UI}
 */
export default class ApplyButton extends Button
{
	getDefaultOptions(): ButtonOptions
	{
		return {
			text: Loc.getMessage('UI_BUTTONS_APPLY_BTN_TEXT'),
			color: ButtonColor.LIGHT_BORDER,
		};
	}
}
