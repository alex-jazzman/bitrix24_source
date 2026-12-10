import { Loc, Type } from 'main.core';
import { BIcon } from 'ui.icon-set.api.vue';

import { INSERT_ITEMS, type InsertSection } from './insert-items';
import './insert-grid.css';

// The height of a keyboard of a phone, for a panel opened before any keyboard was seen.
const DEFAULT_HEIGHT = 300;

const SECTIONS: $ReadOnlyArray<{ id: InsertSection, labelKey: string }> = Object.freeze([
	{ id: 'insert', labelKey: 'NOTE_EDITOR_MOBILE_GRID_INSERT' },
	{ id: 'blocks', labelKey: 'NOTE_EDITOR_MOBILE_GRID_BLOCKS' },
]);

/**
 * The panel of the "+" of the phone: it takes the place of the keyboard, at its height, under the pill. Two
 * columns of rows of 48, an icon and a label in each; what goes into the text is seen at once with the caption of
 * the blocks under it, the blocks scroll.
 */
export const InsertGrid = {
	name: 'NoteMobileInsertGrid',
	components: { BIcon },
	props: {
		// The height of the keyboard it stands in for; 0 when the keyboard has not been seen.
		height: {
			type: Number,
			default: 0,
		},
		// The items the web does not offer here either.
		hidden: {
			type: Array,
			default: () => [],
		},
	},
	emits: ['choose'],
	computed: {
		sections(): Array<Object>
		{
			return SECTIONS.map(({ id, labelKey }) => ({
				id,
				label: Loc.getMessage(labelKey) ?? '',
				items: INSERT_ITEMS
					.filter((item) => item.section === id && !this.hidden.includes(item.id))
					.map((item) => ({ item, label: Loc.getMessage(item.labelKey) ?? '' })),
			}));
		},
		gridStyle(): Object
		{
			return { height: `${this.height > 0 ? this.height : DEFAULT_HEIGHT}px` };
		},
	},
	methods: {
		isIconName(icon: Object | string): boolean
		{
			return Type.isString(icon);
		},
	},
	// language=Vue
	template: `
		<div
			class="note-mobile-insert-grid"
			data-testid="note-mobile-insert-grid"
			:style="gridStyle"
			@pointerdown.prevent
		>
			<div
				v-for="section in sections"
				:key="section.id"
				class="note-mobile-insert-grid__section"
				role="group"
				:aria-labelledby="'note-mobile-insert-grid-' + section.id"
			>
				<div :id="'note-mobile-insert-grid-' + section.id" class="note-mobile-insert-grid__caption">
					{{ section.label }}
				</div>
				<div class="note-mobile-insert-grid__items">
					<button
						v-for="{ item, label } in section.items"
						:key="item.id"
						type="button"
						class="note-mobile-insert-grid__item"
						:data-testid="'note-mobile-insert-grid-' + item.id"
						:data-insert-item="item.id"
						@click="$emit('choose', item)"
					>
						<span class="note-mobile-insert-grid__icon">
							<BIcon v-if="isIconName(item.icon)" :name="item.icon" :size="24" />
							<component v-else :is="item.icon" />
						</span>
						<span class="note-mobile-insert-grid__label">{{ label }}</span>
					</button>
				</div>
			</div>
		</div>
	`,
};
