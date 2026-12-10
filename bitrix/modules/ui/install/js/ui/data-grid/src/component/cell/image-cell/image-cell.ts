import { Type } from 'main.core';
import { defineComponent } from 'ui.vue3';

import { type ImageValue } from '../../../model/grid/types';
import { cellProps } from '../cell-props';

import './image-cell.css';

const MAX_THUMBNAILS = 3;

/**
 * Pictures of an item as thumbnails: up to three and how many more there are. The design
 * system has no component for a content picture, so the thumbnail is an image of its own.
 */
export const ImageCell = defineComponent({
	name: 'UiDataGridImageCell',
	props: cellProps,
	computed: {
		images(): ImageValue[]
		{
			if (Type.isArray(this.value))
			{
				return this.value as ImageValue[];
			}

			return Type.isPlainObject(this.value) ? [this.value as ImageValue] : [];
		},
		thumbnails(): ImageValue[]
		{
			return this.images.slice(0, MAX_THUMBNAILS);
		},
	},
	template: `
		<div v-if="images.length > 0" class="ui-data-grid-image-cell" :data-testid="'ui-data-grid-image-' + rowId">
			<img
				v-for="(image, index) in thumbnails"
				:key="index"
				class="ui-data-grid-image-cell__thumb"
				:src="image.src"
				:alt="image.alt ?? ''"
				loading="lazy"
				decoding="async"
			/>
			<span v-if="images.length > thumbnails.length" class="ui-text --xs ui-data-grid-image-cell__more">
				+{{ images.length - thumbnails.length }}
			</span>
		</div>
	`,
});
