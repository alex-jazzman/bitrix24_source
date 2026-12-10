/**
 * @namespace BX.UI.Dialogs
 */
export default class MessageBoxButtons
{
	static NONE = 'none' as const;

	static OK = 'ok' as const;
	static CANCEL = 'cancel' as const;
	static YES = 'yes' as const;
	static NO = 'no' as const;

	static OK_CANCEL = 'ok_cancel' as const;
	static YES_NO = 'yes_no' as const;
	static YES_CANCEL = 'yes_cancel' as const;
	static YES_NO_CANCEL = 'yes_no_cancel' as const;
}

export type MessageBoxButtonsValue = (typeof MessageBoxButtons)[Exclude<keyof typeof MessageBoxButtons, 'prototype'>];
