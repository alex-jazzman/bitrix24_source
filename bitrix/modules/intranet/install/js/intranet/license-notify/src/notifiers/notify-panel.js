import { Cache, Loc } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { BannerDispatcher } from 'ui.banner-dispatcher';
import { Icon, Main } from 'ui.icon-set.api.core';
import { NotificationPanel } from 'ui.notification-panel';
import 'ui.icon-set.main';

import { type LicenseNotifyPanelParams } from '../types/options';
import { LicenseNotifier } from './license-notifier';

export class NotifyPanel extends LicenseNotifier
{
	#cache = new Cache.MemoryCache();

	constructor(options: LicenseNotifyPanelParams)
	{
		super();
		this.setOptions(options);
	}

	setOptions(options: LicenseNotifyPanelParams): void
	{
		this.#cache.set('options', options);
	}

	getOptions(): ?LicenseNotifyPanelParams
	{
		return this.#cache.get('options', null);
	}

	#getPanel(onDone: Function): NotificationPanel
	{
		return this.#cache.remember('panel', () => {
			return new NotificationPanel({
				styleClass: 'ui-notification-panel-red intranet-license-notify-panel',
				content: `<span class="ui-notification-panel-text-padding">${this.#getMessage()}</span>`,
				leftIcon: new Icon({
					icon: Main.WARNING_ALARM,
					color: '#FFFFFF',
				}),
				events: {
					onHide: () => {
						onDone();
					},
				},
			});
		});
	}

	#getMessage(): string
	{
		return Loc.getMessage(
			'INTRANET_NOTIFY_PANEL_FOOTER_LICENSE_NOTIFICATION_TEXT',
			{
				'#BLOCK_DATE#': this.#getBlockDate(),
				'#LINK_BUY#': this.getOptions().urlBuy,
				'#ARTICLE_LINK#': this.getOptions().urlArticle,
			},
		);
	}

	#getBlockDate(): string
	{
		const format = DateTimeFormat.getFormat('DAY_MONTH_FORMAT');

		return DateTimeFormat.format(format, Number(this.getOptions().blockDate));
	}

	show(): void
	{
		BannerDispatcher.critical.toQueue((onDone) => {
			this.#getPanel(onDone).show();
		});
	}

	close(): void
	{
		this.#cache.get('panel', null)?.hide();
	}
}
