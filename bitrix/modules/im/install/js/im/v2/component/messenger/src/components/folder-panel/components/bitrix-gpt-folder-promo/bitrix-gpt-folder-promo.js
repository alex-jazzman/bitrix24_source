import { type JsonObject } from 'main.core';

import { BitrixGptAgentPromo } from 'im.v2.component.elements.bitrix-gpt-agent-promo';
import { PromoId, SystemFolderCode } from 'im.v2.const';
import { PromoManager } from 'im.v2.lib.promo';

import { QueuedLauncher } from '../../classes/queued-launcher';
import { isMessengerOnTop } from '../../functions/messenger-surface';

const QUEUE_ID = 'im-folder-panel-bitrix-gpt-agent-promo';

// @vue/component
export const BitrixGptFolderPromo = {
	name: 'BitrixGptFolderPromo',
	components: { BitrixGptAgentPromo },
	props: {
		getFolderElement: {
			type: Function,
			required: true,
		},
	},
	data(): JsonObject
	{
		return {
			bindElement: null,
		};
	},
	created()
	{
		this.launcher = new QueuedLauncher(QUEUE_ID);
	},
	mounted()
	{
		const promoManager = PromoManager.getInstance();
		// The folder tour goes first: the promo waits for the next page load.
		if (
			!promoManager.needToShow(PromoId.bitrixGptAgent)
			|| promoManager.needToShow(PromoId.folderAllOnboarding)
		)
		{
			return;
		}

		void this.launcher.request(() => this.show());
	},
	beforeUnmount()
	{
		this.launcher.cancel();
	},
	methods: {
		show(): void
		{
			const bindElement = this.getFolderElement(SystemFolderCode.copilot) ?? null;
			if (!bindElement || !isMessengerOnTop() || !PromoManager.getInstance().needToShow(PromoId.bitrixGptAgent))
			{
				this.launcher.finish();

				return;
			}

			this.bindElement = bindElement;
		},
		close(): void
		{
			this.bindElement = null;
			this.launcher.finish();
		},
	},
	template: `
		<BitrixGptAgentPromo v-if="bindElement" :bindElement="bindElement" @close="close" />
	`,
};
