import { Loc, Tag, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';

import { Analytics } from '../analytics';
import { BaseSecondaryTool } from './base-secondary-tool';

export class CoworkTool extends BaseSecondaryTool
{
	getTitle()
	{
		return Loc.getMessage('INTRANET_AVATAR_WIDGET_COWORK_QUICK_LOGIN', {
			'#TITLE#': this.options.title,
		});
	}

	static isAvailable(options)
	{
		if (!Type.isPlainObject(options))
		{
			return false;
		}

		const cowork = options;
		const fields = [cowork.title, cowork.loginUrl, cowork.downloadUrl];
		if (!fields.every((value) => Type.isStringFilled(value)))
		{
			return false;
		}

		try
		{
			return [cowork.loginUrl, cowork.downloadUrl].every((url) => {
				return ['http:', 'https:'].includes(new URL(url, location.origin).protocol);
			});
		}
		catch
		{
			return false;
		}
	}

	getIconElement()
	{
		return Tag.render`<span class="intranet-avatar-widget-cowork-tool__icon" aria-hidden="true"></span>`;
	}

	onClick(event)
	{
		Analytics.send(Analytics.EVENT_CLICK_OPEN_COWORK);
		EventEmitter.emit('BX.Intranet.AvatarWidget.Cowork:open', {
			focusTarget: event.currentTarget,
			options: this.options,
		});
	}

	getId()
	{
		return 'cowork';
	}
}
