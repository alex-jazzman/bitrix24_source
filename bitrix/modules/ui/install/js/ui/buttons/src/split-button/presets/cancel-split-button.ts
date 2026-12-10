import { Loc } from 'main.core';

import ButtonColor from '../../button/button-color';
import SplitButton from '../split-button';
import { type SplitButtonOptions } from '../split-button-options';

/**
 * @namespace {BX.UI}
 */
export default class CancelSplitButton extends SplitButton
{
	getDefaultOptions(): SplitButtonOptions
	{
		return {
			text: Loc.getMessage('UI_BUTTONS_CANCEL_BTN_TEXT'),
			color: ButtonColor.LINK,
		};
	}
}
