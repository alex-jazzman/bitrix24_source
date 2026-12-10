import { Type } from 'main.core';
import { defineComponent } from 'ui.vue3';

import { vHint } from '../../../lib/hint/v-hint';
import { type EnumOption, type StageValue } from '../../../model/grid/types';
import { hint } from '../../../lib/hint/hint';
import { cellProps } from '../cell-props';
import { vOverflowHint } from '../../../lib/overflow-hint/overflow-hint';

import './stage-cell.css';

type StageSegment = {
	key: string,
	title: string,
	isFilled: boolean,
};

const isFinal = (option: EnumOption): boolean => option.semantics === 'success' || option.semantics === 'failure';

/**
 * The stage of an item as a pipeline: a bar of the working stages and one final segment
 * over the name of the current stage. The bar fills up to the current stage in its
 * colour, as the stage flow of an item card does, and a closed item fills it whole.
 */
export const StageCell = defineComponent({
	name: 'UiDataGridStageCell',
	directives: {
		'overflow-hint': vOverflowHint,
		hint: vHint,
	},
	props: cellProps,
	setup()
	{
		return {
			hint,
		};
	},
	computed: {
		options(): EnumOption[]
		{
			return this.column.options ?? [];
		},
		current(): EnumOption | null
		{
			const id = Type.isPlainObject(this.value) ? (this.value as StageValue).id : null;

			return this.options.find((option: EnumOption): boolean => option.id === id) ?? null;
		},
		/** The stage colour set up by the module wins over the colour of the outcome. */
		colorStyle(): { [property: string]: string } | null
		{
			const color = this.current?.color;

			return color && /^#[\da-f]{6}$/i.test(color) ? { '--ui-data-grid-stage-color': color } : null;
		},
		outcome(): string
		{
			return this.current && isFinal(this.current) ? String(this.current.semantics) : 'process';
		},
		segments(): StageSegment[]
		{
			const working = this.options.filter((option: EnumOption): boolean => !isFinal(option));
			const currentIndex = working.findIndex((option: EnumOption): boolean => option.id === this.current?.id);
			const isClosed = this.outcome !== 'process';
			const finals = this.options.filter((option: EnumOption): boolean => isFinal(option));

			return [
				...working.map((option: EnumOption, index: number): StageSegment => ({
					key: option.id,
					title: option.text,
					isFilled: isClosed || index <= currentIndex,
				})),
				{
					key: 'final',
					title: isClosed
						? String(this.current?.text)
						: finals.map((option: EnumOption): string => option.text).join(' / '),
					isFilled: isClosed,
				},
			];
		},
	},
	template: `
		<div
			v-if="current"
			class="ui-data-grid-stage-cell"
			:class="'--' + outcome"
			:style="colorStyle"
			:data-testid="'ui-data-grid-stage-' + rowId"
		>
			<div class="ui-data-grid-stage-cell__bar">
				<span
					v-for="segment in segments"
					:key="segment.key"
					v-hint="hint(segment.title)"
					class="ui-data-grid-stage-cell__segment"
					:class="{ '--filled': segment.isFilled }"
				/>
			</div>
			<span v-overflow-hint class="ui-text --xs --truncate ui-data-grid-stage-cell__title">{{ current.text }}</span>
		</div>
	`,
});
