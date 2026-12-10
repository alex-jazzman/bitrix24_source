import { Loc } from 'main.core';

import ButtonColor from '../../button/button-color';
import SplitButton from '../split-button';
import { type SplitButtonOptions } from '../split-button-options';

/**
 * @namespace {BX.UI}
 */
export default class AddSplitButton extends SplitButton
{
	getDefaultOptions(): SplitButtonOptions
	{
		return {
			text: Loc.getMessage('UI_BUTTONS_ADD_BTN_TEXT'),
			color: ButtonColor.SUCCESS,
		};
	}
}
