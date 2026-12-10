import { Dom } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { SidePanel } from 'main.sidepanel';

import { Analytics } from '../analytics';
import { BaseSecondaryTool } from './base-secondary-tool';

export class SecuritySecondaryTool extends BaseSecondaryTool
{
	getIconClass(): string
	{
		return '--o-shield-checked';
	}

	onClick(event: MouseEvent): void
	{
		const focusTarget = event.currentTarget;

		Analytics.send(Analytics.EVENT_CLICK_2FA_SETUP);
		EventEmitter.emit('BX.Intranet.AvatarWidget.Popup:hideForSlider');

		const isOpened = SidePanel.Instance.open(this.options.url, {
			width: 1100,
			title: this.getTitle(),
			focusTrap: { restoreFocus: () => focusTarget },
		});
		const slider = SidePanel.Instance.getTopSlider();

		if (!isOpened || !slider)
		{
			EventEmitter.emit('BX.Intranet.AvatarWidget.Popup:restoreAfterSlider', { focusTarget });

			return;
		}

		EventEmitter.subscribeOnce(slider, 'SidePanel.Slider:onBeforeCloseComplete', () => {
			EventEmitter.emit('BX.Intranet.AvatarWidget.Popup:restoreAfterSlider', { focusTarget });
		});
	}

	getLayout(): HTMLElement
	{
		const button = super.getLayout();
		Dom.attr(button, 'aria-haspopup', 'dialog');

		return button;
	}

	getId(): string
	{
		return 'security';
	}
}
