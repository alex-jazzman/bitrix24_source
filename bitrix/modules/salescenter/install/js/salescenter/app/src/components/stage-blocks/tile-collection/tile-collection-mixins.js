import { Loc } 					from 'main.core';
import { MessageBox } 			from 'ui.dialogs.messagebox';

import
{
	AppSlider,
	EventTypes
} 								from 'salescenter.marketplace';
import
{
	Label,
	TileLabel,
	TileHintImg,
	TileLabelPlus,
	TileHintImgCaption,
	TileHintBackground,
	TileHintBackgroundCaption,
} 								from 'salescenter.component.stage-block.tile';
import * as Hint 				from 'salescenter.component.stage-block.hint';
import * as Tile 				from 'salescenter.tile';
import {
	getSberB2bPromo,
	isSberB2bConnectLink,
	type SberB2bPromo,
} 								from './sber-b2b-promo';


let TileCollectionMixins = {

	components:
		{
			'label-block'							:	Label,
			'tile-label-block'						:	TileLabel,
			'tile-hint-img-block'					:	TileHintImg,
			'tile-hint-plus-block'					:	TileLabelPlus,
			'tile-hint-img-caption-block'			:	TileHintImgCaption,
			'tile-hint-background-block'			:	TileHintBackground,
			'tile-hint-background-caption-block'	:	TileHintBackgroundCaption
		},
	methods:
		{
			getCollectionTile()
			{
				return this.tiles;
			},

			getCollectionTileByFilter(filter: Array)
			{
				let map = new Map();
				let collection = this.getCollectionTile();

				if(filter.hasOwnProperty('type') && filter.type.length > 0)
				{
					collection
						.forEach((item, index) => {

							if(filter.type === item.getType())
							{
								map.set(index, item);
							}
						});
				}
				else
				{
					collection
						.forEach((item, index) => map.set(index, item));
				}

				return map;
			},

			hasTileOfferFromCollection()
			{
				let map = this.getCollectionTileByFilter({
					type: Tile.Offer.type()
				});

				return map.size > 0;
			},

			hasTileMoreFromCollection()
			{
				let map = this.getCollectionTileByFilter({
					type: Tile.More.type()
				});

				return map.size > 0;
			},

			getTileOfferFromCollection()
			{
				let map = this.getCollectionTileByFilter({
					type: Tile.Offer.type()
				});

				let result = {};
				map.forEach((item, inx)=> { result = {index: inx, tile: item}; return false;});
				return result;
			},

			getTileMoreFromCollection()
			{
				let map = this.getCollectionTileByFilter({
					type: Tile.More.type()
				});

				let result = {};
				map.forEach((item, inx)=> { result = {index: inx, tile: item}; return false;});
				return result;
			},

			getTileByIndex(index)
			{
				let  tile = null;
				this.getCollectionTileByFilter({})
					.forEach((item, inx)=> {

						if(index === inx)
						{
							tile = item;
						}
					});
				return tile;
			},

			openSlider(inx)
			{
				let tile = this.getTileByIndex(inx);

				if (this.isSberB2bConnectTile(tile))
				{
					this.openSberB2bConnection(this.getSberB2bPromoData());

					return;
				}

				let slider = new AppSlider();
				slider.openAppLocal(tile, this.getOptionSlider);
				slider.subscribe(EventTypes.AppSliderSliderClose,
					(e) => this.$emit('on-tile-slider-close', {data: e.data})
				);
			},

			getSberB2bPromoData(): SberB2bPromo | null
			{
				return getSberB2bPromo(this.$root?.$app?.options);
			},

			// Overridden by collections that render the promo banner on the "more" tile.
			canShowSberB2bPromo(): boolean
			{
				return false;
			},

			hasPaySystemTiles(): boolean
			{
				return this.getCollectionTile().some((tile) => tile.getType() === Tile.PaySystem.type());
			},

			isSberB2bPromoVisible(): boolean
			{
				return this.canShowSberB2bPromo()
					&& this.hasPaySystemTiles()
					&& this.getSberB2bPromoData() !== null
				;
			},

			isSberB2bConnectTile(tile: ?Tile.Base): boolean
			{
				if (!tile)
				{
					return false;
				}

				const promo = this.getSberB2bPromoData();
				if (promo === null)
				{
					return false;
				}

				if (tile.getType() === Tile.More.type())
				{
					return this.isSberB2bPromoVisible();
				}

				return tile.getType() === Tile.PaySystem.type() && isSberB2bConnectLink(tile.link, promo);
			},

			openSberB2bConnection(promo: SberB2bPromo): void
			{
				if (!promo.canConnect)
				{
					MessageBox.alert(Loc.getMessage('SALESCENTER_APP_SBERB2B_NO_ACCESS'));

					return;
				}

				const slider = new AppSlider();
				slider.openAppLocalLink(promo.connectLink, this.getOptionSlider);
				slider.subscribe(
					EventTypes.AppSliderSliderClose,
					(e) => this.$emit('on-tile-slider-close', { data: e.data }),
				);
			},

			isControlTile(tile: Tile.Base)
			{
				return [Tile.More.type(), Tile.Offer.type()].includes(tile.getType());
			},

			showHint(inx, e)
			{
				let event = e.data.event;
				let tile = this.getTileByIndex(inx);

				this.popup = new Hint.Popup();
				this.popup.show(event.target, tile.info);
			},

			hideHint()
			{
				if(this.popup)
				{
					this.popup.hide();
				}
			}
		},
	computed:
		{
			getOptionSlider()
			{
				return {
					width: 1000
				}
			}
		},
};
export {
	TileCollectionMixins
}