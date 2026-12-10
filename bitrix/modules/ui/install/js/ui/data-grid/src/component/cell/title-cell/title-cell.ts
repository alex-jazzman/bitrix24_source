import { Type } from 'main.core';
import 'ui.icon-set.outline';
import { Chip, ChipSize } from 'ui.system.chip.vue';
import { LabelSize } from 'ui.system.label';
import { Label } from 'ui.system.label.vue';
import { defineComponent } from 'ui.vue3';

import { GRID_CONTEXT_KEY } from '../../../const/const';
import { openCellLink } from '../../../feature/open-link/open-link';
import { isFullTextColumn, isTitleOfThreeLines } from '../../../lib/cell-type/cell-type';
import { getChipDesign } from '../../../lib/chip-design/chip-design';
import { hint } from '../../../lib/hint/hint';
import { vHint } from '../../../lib/hint/v-hint';
import { vOverflowHint } from '../../../lib/overflow-hint/overflow-hint';
import { type BadgeValue, type GridContext, type TitleNoteValue, type TitleValue } from '../../../model/grid/types';
import { cellProps } from '../cell-props';

import './title-cell.css';

/**
 * The name of an item: a link opening its card in the slider, its badges and what the row puts after
 * the text (the decor slot: the counter of the cell) in the same line. The line under the name is the
 * property of the item, such as the type of a deal, or else its description, such as that of a task,
 * each in a style of its own; with one line it goes into the hint of the name. The note, the value of a
 * field in a chip with the icon of the field, takes the last line when the column gives the cell one more: the
 * caption of the field goes into its hint and is read with the value. A name wrapping freely carries its badges
 * and the counter after its last word.
 */
export const TitleCell = defineComponent({
	name: 'UiDataGridTitleCell',
	components: {
		Chip,
		UiLabel: Label,
	},
	directives: {
		'overflow-hint': vOverflowHint,
		hint: vHint,
	},
	inject: {
		context: { from: GRID_CONTEXT_KEY },
	},
	props: cellProps,
	setup()
	{
		return {
			ChipSize,
			LabelSize,
			getChipDesign,
			hint,
		};
	},
	computed: {
		title(): TitleValue | null
		{
			if (Type.isPlainObject(this.value))
			{
				return this.value as TitleValue;
			}

			return Type.isStringFilled(this.value) ? { text: this.value as string } : null;
		},
		badges(): BadgeValue[]
		{
			return this.title?.badges ?? [];
		},
		hasProperty(): boolean
		{
			return Type.isStringFilled(this.title?.property);
		},
		secondLine(): string
		{
			return (this.hasProperty ? this.title?.property : this.title?.description) ?? '';
		},
		/** The lines the column came with: «Wrap text» does not take the property and the note away. */
		ownLines(): number
		{
			return this.column.defaultLines ?? this.lines;
		},
		hasSecondLine(): boolean
		{
			return this.ownLines > 1 && this.secondLine !== '';
		},
		note(): TitleNoteValue | null
		{
			return this.title?.note ?? null;
		},
		hasNoteLine(): boolean
		{
			return this.note !== null && this.ownLines > (this.hasSecondLine ? 2 : 1);
		},
		/**
		 * The title of the chip: the caption of the field it does not show with the value, whole however the chip
		 * cuts it, then the hint of the source on a line of its own. The hint of the source is not read in the chip,
		 * so a chip with one takes the focus for it.
		 */
		noteHint(): string
		{
			const value = [this.note?.caption ?? '', this.note?.text ?? ''].filter(Type.isStringFilled).join(': ');

			return [value, this.note?.hint ?? ''].filter(Type.isStringFilled).join('\n');
		},
		isOfThreeLines(): boolean
		{
			return isTitleOfThreeLines(this.column);
		},
		/**
		 * The lines of the name: all it takes when «Wrap text» is on, or else the lines of the cell left after
		 * the second line and the note. Null for no limit.
		 */
		titleLines(): number | null
		{
			if (isFullTextColumn(this.column))
			{
				return null;
			}

			return Math.max(1, this.lines - (this.hasSecondLine ? 1 : 0) - (this.hasNoteLine ? 1 : 0));
		},
		titleClass(): string
		{
			if (this.titleLines === null)
			{
				return '--break-words';
			}

			return this.titleLines > 1 ? '--break-words --clamp' : '--truncate';
		},
	},
	methods: {
		handleClick(event: MouseEvent): void
		{
			if (this.title?.url)
			{
				const link = { rowId: this.rowId, column: this.column, url: this.title.url };
				openCellLink(this.context as GridContext, event, link);
			}
		},
	},
	template: `
		<div
			v-if="title"
			class="ui-data-grid-title-cell"
			:class="{ '--two-lines': hasSecondLine, '--three-lines': isOfThreeLines, '--note': hasNoteLine }"
		>
			<div
				class="ui-data-grid-title-cell__main"
				:class="{ '--inline': titleLines === null }"
			>
				<span v-if="$slots.lead" class="ui-data-grid-title-cell__lead"><slot name="lead"/></span>
				<component
					:is="title.url ? 'a' : 'span'"
					v-overflow-hint="hasSecondLine ? '' : secondLine"
					class="ui-text --sm --accent ui-data-grid-title-cell__link"
					:class="titleClass"
					:href="title.url"
					:style="titleLines !== null && titleLines > 1 ? { '--ui-data-grid-lines': titleLines } : null"
					@click="handleClick"
				>{{ title.text }}</component>
				<template v-for="(badge, index) in badges" :key="index">
					<span
						v-if="badge.icon"
						v-hint="hint(badge.text)"
						class="ui-data-grid-title-cell__badge --icon"
						role="img"
						:aria-label="badge.text"
					>
						<span
							class="ui-data-grid-title-cell__icon ui-icon-set"
							:class="['--' + badge.icon, '--tone-' + (badge.tone ?? 'default')]"
						/>
					</span>
					<span v-else class="ui-data-grid-title-cell__badge">
						<UiLabel :value="badge.text" :style="badge.style" :size="LabelSize.XS"/>
					</span>
				</template>
				<span v-if="$slots.decor" class="ui-data-grid-title-cell__decor">
					<slot name="decor"/>
				</span>
			</div>
			<span
				v-if="hasSecondLine && hasProperty"
				v-overflow-hint
				class="ui-text --2xs --truncate ui-data-grid-title-cell__property"
			>{{ secondLine }}</span>
			<span
				v-else-if="hasSecondLine"
				v-overflow-hint
				class="ui-text --xs --truncate ui-data-grid-title-cell__description"
			>{{ secondLine }}</span>
			<div v-if="hasNoteLine" class="ui-data-grid-title-cell__note">
				<span
					class="ui-data-grid-title-cell__note-value"
					:title="noteHint || null"
					:tabindex="note.hint ? 0 : null"
				>
					<span v-if="note.caption" class="ui-data-grid-title-cell__note-caption">{{ note.caption }}: </span>
					<Chip
						:text="note.text"
						:design="getChipDesign(note.style)"
						:icon="note.icon ?? null"
						:size="ChipSize.Sm"
						:tabindex="null"
						rounded
						trimmable
					/>
				</span>
			</div>
		</div>
	`,
});
