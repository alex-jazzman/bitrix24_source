import { Outline } from 'ui.icon-set.api.core';

import { TextFormatPlugin, type TextFormatConfig } from '../text-format-plugin';

export class InlineCodePlugin extends TextFormatPlugin
{
	static getFormatConfig(): TextFormatConfig
	{
		return {
			name: 'InlineCode',
			format: 'code',
			// `code` is the code block item, so the inline code button goes by a name of its own
			toolbarItem: 'inline-code',
			icon: Outline.DEVELOPER_RESOURCES,
			tooltipMessage: 'TEXT_EDITOR_BTN_INLINE_CODE',
			importTags: ['icode'],
			exportTag: 'icode',
			// no shortcut and no keystroke: the format is reached through the toolbar button alone
		};
	}
}
