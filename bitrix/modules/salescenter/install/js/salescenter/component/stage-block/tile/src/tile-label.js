import {Label} from "./label";
import { TileButtonMixin } from './tile-button-mixin';

const TileLabel = {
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

	methods:
	{
		onClick()
		{
			this.$emit('tile-label-on-click');
		},
	},
	template: `
		<div
			@click="onClick()"
			@keydown="onTileKeydown"
			v-bind="tileButtonAttributes"
			class="salescenter-a11y-focusable"
		>
			<tile-label-block :name="name"/>
		</div>
	`
};
export {
	TileLabel
}