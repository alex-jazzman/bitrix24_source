import {TileCollectionMixins} from "./tile-collection-mixins";
import { SberB2bPromoBanner } from './sber-b2b-promo';

const Installed = {
	props: {
		tiles: {
			type: Array,
			required: true
		}
	},
	mixins:[TileCollectionMixins],
	components: {
		'sber-b2b-promo-banner': SberB2bPromoBanner,
	},
	methods: {
		canShowSberB2bPromo(): boolean
		{
			return true;
		},
		onSberB2bPromoKeydown(event: KeyboardEvent): void
		{
			event.preventDefault();
			this.openSlider(this.getTileMoreFromCollection().index);
		},
	},

	template: `	
		<div class="salescenter-app-payment-by-sms-item-container-payment">
			<div class="salescenter-app-payment-by-sms-item-container-payment-inline">
				<tile-label-block class="salescenter-app-payment-by-sms-item-container-payment-item-text"
					v-for="(tile, index) in tiles"
					v-bind:key="index"
					v-if="isControlTile(tile) === false"
					:name="tile.name" 
					:connected="true"
					v-on:tile-label-on-click="openSlider(index)"
				/>
				<br>
				<tile-label-block class="salescenter-app-payment-by-sms-item-container-payment-item-text-add"
					v-if="hasTileOfferFromCollection() === true"
					:name="getTileOfferFromCollection().tile.name"
					v-on:tile-label-on-click="openSlider(getTileOfferFromCollection().index)"
				/>
				<div class="salescenter-app-sberb2b-promo"
					v-if="hasTileMoreFromCollection() === true && isSberB2bPromoVisible()"
					role="button"
					tabindex="0"
					data-testid="salescenter-app-sberb2b-promo-more"
					v-on:click="openSlider(getTileMoreFromCollection().index)"
					v-on:keydown.enter="onSberB2bPromoKeydown"
					v-on:keydown.space="onSberB2bPromoKeydown"
				>
					<tile-label-block class="salescenter-app-payment-by-sms-item-container-payment-item-text-add"
						:name="getTileMoreFromCollection().tile.name"
					/>
					<sber-b2b-promo-banner/>
				</div>
				<tile-label-block class="salescenter-app-payment-by-sms-item-container-payment-item-text-add"
					v-else-if="hasTileMoreFromCollection() === true"
					:name="getTileMoreFromCollection().tile.name"
					v-on:tile-label-on-click="openSlider(getTileMoreFromCollection().index)"
				/>
			</div>
		</div>
	`
};
export {
	Installed
}