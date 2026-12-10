import { Loc } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';

import { getEditHistory } from '../../services/edit-history';
import { COLOR_ROWS, chooseVariant, type GroupVariant } from './group-variants';
import './color-sheet.css';

// The height of a keyboard of a phone, for a panel opened before any keyboard was seen.
const DEFAULT_HEIGHT = 300;

const SECTION_LABELS = Object.freeze({
	color: 'NOTE_EDITOR_TOOLBAR_TEXT_COLOR',
	highlight: 'NOTE_EDITOR_MOBILE_COLOR_HIGHLIGHT',
});

type ColorItem = {
	variant: GroupVariant,
	label: string,
	active: boolean,
};

/**
 * The colors of the text and of its background in the place of the keyboard: two columns of rows of 48, a sample
 * "А" and a name in each, a check at the current one. A choice changes the text at once and leaves the panel and
 * its scroll where they are, so that colors can be tried one after another.
 */
export const ColorSheet = {
	name: 'NoteMobileColorSheet',
	components: { BIcon },
	props: {
		editor: {
			type: Object,
			default: null,
		},
		editorTick: {
			type: Number,
			default: 0,
		},
		// The height of the keyboard it stands in for; 0 when the keyboard has not been seen.
		height: {
			type: Number,
			default: 0,
		},
	},
	computed: {
		sections(): Array<{ id: string, label: string, items: Array<ColorItem> }>
		{
			const editorTick = this.editorTick;
			void editorTick;

			return COLOR_ROWS.map((row) => ({
				id: row.id,
				label: Loc.getMessage(SECTION_LABELS[row.id]) ?? '',
				items: row.variants.map((variant) => ({
					variant,
					label: Loc.getMessage(variant.nameKey) ?? '',
					active: this.editor ? variant.isActive(this.editor) === true : false,
				})),
			}));
		},
		sheetStyle(): Object
		{
			return { height: `${this.height > 0 ? this.height : DEFAULT_HEIGHT}px` };
		},
		checkIcon(): string
		{
			return Outline.CHECK_M;
		},
		sample(): string
		{
			return Loc.getMessage('NOTE_EDITOR_MOBILE_COLOR_SAMPLE') ?? '';
		},
	},
	methods: {
		choose(item: ColorItem): void
		{
			if (this.editor?.isEditable)
			{
				chooseVariant(item.variant, this.editor, getEditHistory(this.editor));
			}
		},
		sampleStyle(sectionId: string, item: ColorItem): ?Object
		{
			const color = item.variant.color;
			if (!color)
			{
				return null;
			}

			return sectionId === 'color' ? { color } : { backgroundColor: color };
		},
	},
	// language=Vue
	template: `
		<div
			class="note-mobile-color-sheet"
			data-testid="note-mobile-color-sheet"
			:style="sheetStyle"
			@pointerdown.prevent
		>
			<div
				v-for="section in sections"
				:key="section.id"
				class="note-mobile-color-sheet__section"
				role="group"
				:aria-labelledby="'note-mobile-color-sheet-' + section.id"
			>
				<div :id="'note-mobile-color-sheet-' + section.id" class="note-mobile-color-sheet__caption">
					{{ section.label }}
				</div>
				<div class="note-mobile-color-sheet__items">
					<button
						v-for="item in section.items"
						:key="item.variant.id"
						type="button"
						class="note-mobile-color-sheet__item"
						:class="{ '--active': item.active }"
						:data-testid="'note-mobile-color-sheet-' + item.variant.id"
						:aria-pressed="String(item.active)"
						@click="choose(item)"
					>
						<span
							class="note-mobile-color-sheet__sample"
							:class="'--' + section.id"
							:style="sampleStyle(section.id, item)"
							aria-hidden="true"
						>{{ sample }}</span>
						<span class="note-mobile-color-sheet__label">{{ item.label }}</span>
						<BIcon v-if="item.active" class="note-mobile-color-sheet__check" :name="checkIcon" :size="20" />
					</button>
				</div>
			</div>
		</div>
	`,
};
