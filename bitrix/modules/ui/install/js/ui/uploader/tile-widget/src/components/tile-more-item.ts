import { Loc } from 'main.core';
import { BIcon } from 'ui.icon-set.api.vue';
import { Actions } from 'ui.icon-set.api.core';
import 'ui.icon-set.actions';
import { type BitrixVueComponentProps } from 'ui.vue3';

// @vue/component
export const TileMoreItem: BitrixVueComponentProps = {
	components: {
		BIcon,
	},
	props: {
		hiddenFilesCount: {
			type: Number,
			default: 0,
		},
	},
	emits: ['onClick'],
	setup(): Object
	{
		return {
			Actions,
		};
	},
	computed: {
		moreButtonCaption(): string | null | undefined
		{
			return Loc.getMessage('TILE_UPLOADER_MORE_BUTTON_CAPTION', {
				'#COUNT#': `<span class="ui-tile-uploader-item-more-count">${this.hiddenFilesCount}</span>`,
			});
		},
	},
	template: `
		<div class="ui-tile-uploader-item">
			<button
				type="button"
				class="ui-tile-uploader-item-more"
				data-testid="ui-tile-uploader-more-btn"
				aria-expanded="false"
				@click="$emit('onClick')"
			>
				<BIcon class="ui-tile-uploader-item-more-icon" :name="Actions.MORE" aria-hidden="true"/>
				<span class="ui-tile-uploader-item-more-label" v-html="moreButtonCaption"></span>
			</button>
		</div>
	`,
};
