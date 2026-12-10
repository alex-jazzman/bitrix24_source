import { Type, Runtime } from 'main.core';

import { Logger } from 'im.v2.lib.logger';
import { MarketManager } from 'im.v2.lib.market';
import { Spinner, SpinnerSize } from 'im.v2.component.elements.loader';
import { EventType, SidebarDetailBlock } from 'im.v2.const';

import { DetailHeader } from '../../elements/detail-header/detail-header';

import './detail.css';

import type { JsonObject } from 'main.core';
import type { EventEmitter } from 'main.core.events';
import type { ImModelMarketApplication } from 'im.v2.model';

// @vue/component
export const MarketPanel = {
	name: 'MarketPanel',
	components: { Spinner, DetailHeader },
	props: {
		dialogId: {
			type: String,
			required: true,
		},
		entityId: {
			type: String,
			required: true,
		},
		secondLevel: {
			type: Boolean,
			default: false,
		},
	},
	data(): JsonObject
	{
		return {
			isLoading: true,
			handleResult: true,
		};
	},
	computed:
	{
		SpinnerSize: () => SpinnerSize,
		SidebarDetailBlock: () => SidebarDetailBlock,
		placement(): ?ImModelMarketApplication
		{
			const placementId = Number.parseInt(this.entityId, 10);

			return this.$store.getters['market/getById'](placementId);
		},
		title(): string
		{
			if (this.placement && Type.isStringFilled(this.placement.title))
			{
				return this.placement.title;
			}

			return this.$Bitrix.Loc.getMessage('IM_SIDEBAR_MARKET_DETAIL_TITLE');
		},
	},
	watch:
	{
		// The panel is kept alive and one instance of it serves every application of the sidebar, so a
		// request for another one changes the entity alone and mounted() does not run again. The title
		// follows the entity by itself - the placement has to be loaded again from here to match it.
		entityId(newValue: string, oldValue: string)
		{
			this.unload(oldValue);
			this.isLoading = true;
			this.load(newValue);
		},
	},
	created()
	{
		this.marketManager = MarketManager.getInstance();
	},
	mounted()
	{
		this.load(this.entityId);
	},
	beforeUnmount()
	{
		this.handleResult = false;
		this.unload(this.entityId);
	},
	methods:
	{
		load(placementId: string)
		{
			// the application left behind goes away with the request, so a load that fails leaves the
			// panel empty instead of leaving it with a body of its own under the title of another one
			Runtime.html(this.$refs['im-messenger-sidebar-placement'], '');

			const context = { dialogId: this.dialogId };

			return this.marketManager.loadPlacement(placementId, context)
				.then((response) => {
					// the answer of an application left behind must not land in the panel of another one
					if (!this.handleResult || this.entityId !== placementId)
					{
						return;
					}

					Runtime.html(this.$refs['im-messenger-sidebar-placement'], response);
				})
				.catch((error) => {
					// a load that fails has nothing to draw, and without this the rejection of the
					// request would leave the panel through an unhandled one
					Logger.error('MarketPanel: placement load failed', placementId, error);
				})
				.finally(() => {
					if (this.entityId === placementId)
					{
						this.isLoading = false;
					}
				});
		},
		// the layout of an application stays registered in BX.rest with its message handlers until it is
		// destroyed, and one kept-alive panel serves every application of the sidebar - so the one left
		// behind is unloaded here instead of dying with the panel, as it did before
		unload(placementId: string)
		{
			this.marketManager.unloadPlacement(placementId, this.dialogId);
		},
		onBackClick()
		{
			this.getEmitter().emit(EventType.sidebar.close, { panel: SidebarDetailBlock.market });
		},
		getEmitter(): EventEmitter
		{
			return this.$Bitrix.eventEmitter;
		},
	},
	template: `
		<div class="bx-im-sidebar-favorite-detail__scope">
			<DetailHeader
				:dialogId="dialogId"
				:title="title"
				:secondLevel="secondLevel"
				@back="onBackClick"
			/>
			<div class="bx-im-sidebar-market-detail__container">
				<div v-if="isLoading" class="bx-im-sidebar-market-detail__loader-container">
					<Spinner :size="SpinnerSize.S" />
				</div>
				<div 
					class="bx-im-sidebar-market-detail__placement-container" 
					ref="im-messenger-sidebar-placement"
				></div>
			</div>
		</div>
	`,
};
