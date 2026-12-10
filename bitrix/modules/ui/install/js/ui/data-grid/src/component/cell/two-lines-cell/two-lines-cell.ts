import { Type } from 'main.core';
import { defineComponent } from 'ui.vue3';

import { vOverflowHint } from '../../../lib/overflow-hint/overflow-hint';
import { type TwoLinesValue, type UserValue } from '../../../model/grid/types';
import { cellProps } from '../cell-props';
import { MAX_PHOTOS, PhotoStack } from '../photo-stack/photo-stack';

import './two-lines-cell.css';

/** What the cell shows: its lines, the photos it has room for and the people «+N» counts. */
export type TwoLinesLook = {
	text: string,
	caption: string,
	users: UserValue[],
	more: number,
};

/**
 * The look of a value: «+N» counts the people the source left out of the list and those beyond the
 * photos shown. A value with no line and nobody in it leaves the cell empty.
 */
export function getTwoLinesLook(value: TwoLinesValue | null): TwoLinesLook | null
{
	if (!Type.isPlainObject(value))
	{
		return null;
	}

	const people = Type.isArray(value.users) ? value.users : [];
	const counted = Type.isNumber(value.more) && value.more > 0 ? Math.floor(value.more) : 0;
	const look = {
		text: Type.isString(value.text) ? value.text : '',
		caption: Type.isString(value.caption) ? value.caption : '',
		users: people.slice(0, MAX_PHOTOS),
		more: counted + Math.max(0, people.length - MAX_PHOTOS),
	};

	const isEmpty = look.text === '' && look.caption === '' && look.users.length === 0 && look.more === 0;

	return isEmpty ? null : look;
}

/**
 * A line of text and a quieter one under it, the photos of the people before them: a date and its
 * author, or the queue of a flow and the time it takes. The lines come ready from the source.
 */
export const TwoLinesCell = defineComponent({
	name: 'UiDataGridTwoLinesCell',
	components: {
		PhotoStack,
	},
	directives: {
		'overflow-hint': vOverflowHint,
	},
	props: cellProps,
	computed: {
		look(): TwoLinesLook | null
		{
			return getTwoLinesLook(Type.isPlainObject(this.value) ? this.value as TwoLinesValue : null);
		},
	},
	template: `
		<div
			v-if="look"
			class="ui-data-grid-two-lines-cell"
			:data-testid="'ui-data-grid-twolines-' + rowId + '-' + column.id"
		>
			<span v-if="look.users.length > 0 || look.more > 0" class="ui-data-grid-two-lines-cell__people">
				<PhotoStack v-if="look.users.length > 0" :users="look.users"/>
				<span
					v-if="look.more > 0"
					class="ui-text --2xs ui-data-grid-two-lines-cell__more"
				>+{{ look.more }}</span>
			</span>
			<div v-if="look.text || look.caption" class="ui-data-grid-two-lines-cell__lines">
				<span
					v-if="look.text"
					v-overflow-hint
					class="ui-text --sm --truncate ui-data-grid-two-lines-cell__text"
				>{{ look.text }}</span>
				<span
					v-if="look.caption"
					v-overflow-hint
					class="ui-text --2xs --truncate ui-data-grid-two-lines-cell__caption"
				>{{ look.caption }}</span>
			</div>
		</div>
	`,
});
