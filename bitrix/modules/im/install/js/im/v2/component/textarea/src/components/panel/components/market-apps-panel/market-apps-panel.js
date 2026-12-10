import { RichLoc } from 'ui.vue3.components.rich-loc';

import { PlacementType } from 'im.v2.const';
import { MarketManager } from 'im.v2.lib.market';
import { type ImModelMarketApplication } from 'im.v2.model';

import { MarketAppItem } from './market-app-item';
import { MarketShowMorePopup } from './market-show-more-popup';

import '../../css/market-apps-panel/market-apps-panel.css';

const MAX_EXPANDED_ITEMS = 5;
const MAX_COLLAPSED_ITEMS = 15;

// the row is sized by its own css, and the fit is counted off the very same values
const RowSizeVariable = {
	item: '--im-market-apps-panel__width_item',
	shortItem: '--im-market-apps-panel__width_item-short',
	gap: '--im-market-apps-panel__gap_items',
	shortGap: '--im-market-apps-panel__gap_items-short',
};

// @vue/component
export const MarketAppsPanel = {
	name: 'MarketAppsPanel',
	components: { MarketAppItem, MarketShowMorePopup, RichLoc },
	props: {
		dialogId: {
			type: String,
			required: true,
		},
	},
	data(): { rowWidth: ?number }
	{
		return {
			// nothing is measured yet: until the row reports a width the panel shows what it always did
			rowWidth: null,
		};
	},
	computed:
	{
		marketMenuItems(): ImModelMarketApplication[]
		{
			return MarketManager.getInstance().getAvailablePlacementsByType(PlacementType.textarea, this.dialogId);
		},
		marketItemsToShow(): {displayedItems: ImModelMarketApplication[], hiddenItems: ImModelMarketApplication[]}
		{
			return {
				displayedItems: this.marketMenuItems.slice(0, this.maxItems),
				hiddenItems: this.marketMenuItems.slice(this.maxItems),
			};
		},
		// What is left over is not lost: it goes to the show more popup, and the room that button takes
		// is already out of the measured width of the row.
		maxItems(): number
		{
			const limit = this.hideTitle ? MAX_COLLAPSED_ITEMS : MAX_EXPANDED_ITEMS;
			const fittingItems = this.getFittingItems(this.hideTitle);

			return fittingItems === null ? limit : Math.min(limit, fittingItems);
		},
		hideTitle(): boolean
		{
			if (this.marketMenuItems.length > MAX_EXPANDED_ITEMS)
			{
				return true;
			}

			const fittingItems = this.getFittingItems(false);

			// a title is worth its room only while every application of the chat keeps one
			return fittingItems !== null && fittingItems < this.marketMenuItems.length;
		},
		needMoreButton(): boolean
		{
			return this.marketItemsToShow.hiddenItems.length > 0;
		},
		isEmptyState(): boolean
		{
			return this.marketItemsToShow.displayedItems.length === 0;
		},
		emptyStateText(): string
		{
			return this.loc('IM_TEXTAREA_MARKET_APPS_EMPTY_STATE_MSGVER_2');
		},
	},
	mounted()
	{
		this.resizeObserver = new ResizeObserver(([entry]) => {
			this.scheduleRowMeasure(entry.target, entry.contentRect.width);
		});
		this.observeRow();
	},
	updated()
	{
		// the row arrives with the first application of the chat and leaves with the last one
		this.observeRow();
	},
	beforeUnmount()
	{
		this.resizeObserver?.disconnect();
		cancelAnimationFrame(this.measureFrame);

		// the panel is closed or the chat is switched: the placement is only closed, its iframe
		// stays warm in the cache of the manager and opens instantly with its data on the next click
		MarketManager.getInstance().closeDialogPlacement(this.dialogId);
	},
	methods: {
		observeRow(): void
		{
			const row = this.$refs.items;
			if (!row || row === this.observedRow)
			{
				return;
			}

			this.resizeObserver.disconnect();
			this.resizeObserver.observe(row);
			this.observedRow = row;
		},
		// The answer to a measure changes the row it came from: the show more button appears in the
		// panel or leaves it. Given a frame of its own, that answer does not re-enter the observer.
		scheduleRowMeasure(row: HTMLElement, width: number): void
		{
			cancelAnimationFrame(this.measureFrame);
			this.measureFrame = requestAnimationFrame(() => {
				this.rowSizes = this.readRowSizes(row);
				this.rowWidth = width;
			});
		},
		readRowSizes(row: HTMLElement): {[key: string]: number}
		{
			const styles = getComputedStyle(row);
			const sizes = {};
			Object.entries(RowSizeVariable).forEach(([key, variable]) => {
				sizes[key] = Number.parseFloat(styles.getPropertyValue(variable));
			});

			return sizes;
		},
		// How many items of the asked kind the measured row holds, or null while it holds no measure.
		// A row measured at nothing left is still a measure: reading it as none would give the room
		// back to the items, and the panel would flap between the two answers forever.
		getFittingItems(short: boolean): ?number
		{
			if (this.rowWidth === null)
			{
				return null;
			}

			const itemWidth = short ? this.rowSizes.shortItem : this.rowSizes.item;
			const gap = short ? this.rowSizes.shortGap : this.rowSizes.gap;

			return Math.max(1, Math.floor((this.rowWidth + gap) / (itemWidth + gap)));
		},
		onEmptyStateLinkClick(): void
		{
			MarketManager.openChatMarket();
		},
		loc(phraseCode: string, replacements: {[p: string]: string} = {}): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
		},
	},
	template: `
		<div class="bx-im-market-apps-panel__scope">
			<div v-if="isEmptyState" class="bx-im-market-apps-panel__empty-state-container">
				<div class="bx-im-market-apps-panel__empty-state-icon"></div>
				<div class="bx-im-market-apps-panel__empty-state-text">
					<RichLoc :text="emptyStateText" placeholder="[url]">
						<template #url="{ text }">
							<span class="bx-im-market-apps-panel__empty-state-link" @click="onEmptyStateLinkClick">
								{{ text }}
							</span>
						</template>
					</RichLoc>
				</div>
				<div class="bx-im-market-apps-panel__empty-state-button"></div>
			</div>
			<div v-else class="bx-im-market-apps-panel__container">
				<div
					class="bx-im-market-apps-panel__items-container"
					:class="{'--short': hideTitle}"
					ref="items"
				>
					<MarketAppItem
						v-for="item in marketItemsToShow.displayedItems"
						:key="item.id"
						:item="item"
						:hideTitle="hideTitle"
						:dialogId="dialogId"
					/>
				</div>
				<MarketShowMorePopup
					v-if="needMoreButton"
					:marketApps="marketItemsToShow.hiddenItems"
					:dialogId="dialogId"
				/>
			</div>
		</div>
	`,
};
