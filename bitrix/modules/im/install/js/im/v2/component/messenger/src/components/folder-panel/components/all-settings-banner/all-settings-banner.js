import { type JsonObject } from 'main.core';
import { EventEmitter } from 'main.core.events';

import { EventType, PromoId } from 'im.v2.const';
import { PromoManager } from 'im.v2.lib.promo';

import { QueuedLauncher } from '../../classes/queued-launcher';
import { restoreFocus } from '../../functions/focus';
import { isMessengerOnTop } from '../../functions/messenger-surface';
import { FolderAllSettingsBannerPopup } from './all-settings-banner-popup';

const QUEUE_ID = 'im-folder-all-settings-banner';

// @vue/component
export const FolderAllSettingsBanner = {
	name: 'FolderAllSettingsBanner',
	components: { FolderAllSettingsBannerPopup },
	props: {
		// the place the focus goes when the element focused before the banner is gone
		getFocusFallback: {
			type: Function,
			default: () => null,
		},
	},
	data(): JsonObject
	{
		return {
			isVisible: false,
		};
	},
	created()
	{
		this.launcher = new QueuedLauncher(QUEUE_ID);
		this.focusBeforeBanner = null;
	},
	async mounted()
	{
		EventEmitter.subscribe(EventType.messenger.onClose, this.onMessengerClose);
		// the hints of the rail queue up from its own mounted hook, which runs after this one
		await this.$nextTick();
		this.start();
	},
	beforeUnmount()
	{
		this.launcher.cancel();
		EventEmitter.unsubscribe(EventType.messenger.onClose, this.onMessengerClose);
	},
	methods: {
		start()
		{
			if (!PromoManager.getInstance().needToShow(PromoId.folderAllSettingsBanner))
			{
				return;
			}

			void this.launcher.request(() => {
				if (!PromoManager.getInstance().needToShow(PromoId.folderAllSettingsBanner) || !isMessengerOnTop())
				{
					this.launcher.finish();

					return;
				}

				this.focusBeforeBanner = document.activeElement;
				this.isVisible = true;
			});
		},
		onShown()
		{
			if (!PromoManager.getInstance().needToShow(PromoId.folderAllSettingsBanner))
			{
				this.close();

				return;
			}

			void PromoManager.getInstance().markAsWatched(PromoId.folderAllSettingsBanner);
		},
		async close()
		{
			this.isVisible = false;
			this.launcher.finish();

			await this.$nextTick();
			restoreFocus(this.focusBeforeBanner, this.getFocusFallback());
		},
		onMessengerClose()
		{
			this.isVisible = false;
			this.launcher.cancel();
		},
	},
	template: `
		<FolderAllSettingsBannerPopup
			v-if="isVisible"
			@shown="onShown"
			@close="close"
		/>
	`,
};
