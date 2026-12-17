import { Loc } from 'main.core';
import { Menu } from 'main.popup';
import { Center } from 'ui.notification';

import { ShareService } from '../infrastructure/service/share-service';
import { type ShareSnapshot } from '../model/share-snapshot';

export class ShareActions
{
	#service: ShareService;
	#menu: Menu | null = null;

	constructor(service = new ShareService())
	{
		this.#service = service;
	}

	async share(snapshot: ShareSnapshot, target: HTMLElement): Promise<void>
	{
		this.close();
		if (!this.#service.isShareApiAvailable())
		{
			await this.copy(snapshot);

			return;
		}
		this.#menu = new Menu({
			bindElement: target,
			autoHide: true,
			closeByEsc: true,
			items: [
				{
					text: Loc.getMessage('INTRANET_ANNUAL_SUMMARY_CARD_COPY_LINK') ?? '',
					onclick: () => {
						this.close();
						void this.copy(snapshot);
					},
				},
				{
					text: Loc.getMessage('INTRANET_ANNUAL_SUMMARY_CARD_SHARE_SCREENSHOT_TITLE') ?? '',
					onclick: () => {
						this.close();
						void this.#service.share(snapshot).catch(console.error);
					},
				},
			],
		});
		this.#menu.show();
	}

	async copy(snapshot: ShareSnapshot): Promise<void>
	{
		try
		{
			await this.#service.copy(snapshot);
			Center.notify({
				content: Loc.getMessage('INTRANET_ANNUAL_SUMMARY_CARD_NOTIFY_COPY') ?? '',
				autoHideDelay: 2500,
			});
		}
		catch (error)
		{
			console.error(error);
		}
	}

	download(snapshot: ShareSnapshot): void
	{
		void this.#service.download(snapshot).catch(console.error);
	}

	close(): void
	{
		this.#menu?.destroy();
		this.#menu = null;
	}
}
