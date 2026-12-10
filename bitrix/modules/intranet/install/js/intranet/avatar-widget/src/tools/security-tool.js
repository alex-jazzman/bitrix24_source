import { Dom } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { SidePanel } from 'main.sidepanel';
import { PULL } from 'pull.client';
import { Counter, CounterStyle } from 'ui.cnt';

import { Analytics } from '../analytics';
import { BaseMainTool } from './base-main-tool';

export class SecurityTool extends BaseMainTool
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

	getButton(): HTMLElement
	{
		const button = super.getButton();
		Dom.attr(button, 'aria-haspopup', 'dialog');

		return button;
	}

	getCounter(): ?Counter
	{
		return this.cache.remember('counter', () => {
			if (!this.options.hasCounter)
			{
				return null;
			}

			this.cache.remember('counterSubscription', () => {
				PULL.subscribe({
					moduleId: 'intranet',
					command: this.options.counterEventName,
					callback: () => {
						this.options.hasPhoneConfirmationCounter = false;
						this.options.hasCounter = this.options.hasPhoneConfirmationCounter || this.options.hasLostDevice;
						if (!this.options.hasCounter && this.cache.has('counter'))
						{
							this.getCounter()?.destroy();
							Dom.removeClass(this.getIconElement(), '--active');
							this.cache.delete('counter');
						}
					},
				});

				return true;
			});

			const counter = new Counter({
				color: Counter.Color.DANGER,
				size: Counter.Size.MEDIUM,
				value: 1,
				style: CounterStyle.FILLED_ALERT,
				useAirDesign: true,
			});
			Dom.attr(counter.render(), 'data-testid', 'avatar-widget-security-warning');

			return counter;
		});
	}

	getId(): string
	{
		return 'security';
	}
}
