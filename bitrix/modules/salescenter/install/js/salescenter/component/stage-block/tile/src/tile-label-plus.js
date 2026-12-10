import {Label} from "./label";
import { TileButtonMixin } from './tile-button-mixin';

const TileLabelPlus = {
	mixins: [TileButtonMixin],
	props: {
		name: {
			type: String,
			required: true
		}
	},
	components:
		{
			'tile-label-block'	:	Label
		},
	computed:
		{
			// a control tile, not a service: named by its caption only
			tileAccessibleName()
			{
				return this.name;
			},
			classConteiner()
			{
				return {
					'salescenter-app-payment-by-sms-item-container-payment-item-added': true,
					'salescenter-app-payment-by-sms-item-container-payment-item': true
				}
			},
			classContent()
			{
				return {
					'salescenter-app-payment-by-sms-item-container-payment-item-contet':true
				}
			},
			classLabel()
			{
				return {
					'salescenter-app-payment-by-sms-item-container-payment-item-added-text':true
				}
			}
		},
	methods:
		{
			onClick()
			{
				this.$emit('tile-label-plus-on-click');
			},
		},
	template: `
		<div
			@click="onClick()"
			@keydown="onTileKeydown"
			v-bind="tileButtonAttributes"
			:class="classConteiner"
			class="salescenter-a11y-focusable"
		>
			<div :class="classContent"> 
				<tile-label-block 
					:class="classLabel" 
					:name="name"
				/>
			</div>
		</div>
	`
};
export {
	TileLabelPlus
}