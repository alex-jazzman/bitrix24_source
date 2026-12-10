import { Loc, Type } from 'main.core';
import { defineComponent, type PropType } from 'ui.vue3';

import { getChipDesign } from '../../lib/chip-design/chip-design';
import { hint, type HintValue } from '../../lib/hint/hint';
import { vHint } from '../../lib/hint/v-hint';
import {
	type DistributionItem,
	type DistributionTotal,
	type GridColumn,
	type GroupTotal,
	type PeopleTotal,
	type UserValue,
} from '../../model/grid/types';
import { MAX_PHOTOS, PhotoStack } from '../cell/photo-stack/photo-stack';

import './group-summary.css';

/**
 * What a collapsed group has inside, under its columns in its header: the photos of its people, or a bar of its rows
 * by the values of a list, each share in the colour of the chip of its value. Expanded, the group shows its rows
 * themselves, and the summary fades away.
 */
export const GroupSummary = defineComponent({
	name: 'UiDataGridGroupSummary',
	directives: {
		hint: vHint,
	},
	components: {
		PhotoStack,
	},
	props: {
		column: {
			type: Object as PropType<GridColumn>,
			required: true,
		},
		value: {
			type: [String, Number, Boolean, Array, Object] as PropType<GroupTotal>,
			default: null,
		},
		collapsed: {
			type: Boolean,
			default: false,
		},
		groupKey: {
			type: String,
			default: '',
		},
	},
	setup()
	{
		return { getChipDesign };
	},
	computed: {
		users(): UserValue[]
		{
			const total = this.value as PeopleTotal | null;
			if (this.column.aggregate !== 'people' || !Type.isPlainObject(total) || !Type.isArray(total.users))
			{
				return [];
			}

			return total.users.slice(0, MAX_PHOTOS);
		},
		/** The people of the group beyond the photos, counted in «+N» beside them. */
		morePeople(): number
		{
			const total = this.value as PeopleTotal | null;
			if (this.users.length === 0 || !Type.isNumber(total?.count))
			{
				return 0;
			}

			return Math.max(0, total.count - this.users.length);
		},
		items(): DistributionItem[]
		{
			const total = this.value as DistributionTotal | null;
			if (this.column.aggregate !== 'distribution' || !Type.isPlainObject(total) || !Type.isArray(total.items))
			{
				return [];
			}

			return total.items.filter((item: DistributionItem): boolean => item.count > 0);
		},
		/** «Value: rows» for each share of the bar, its hint and its accessible name. */
		lines(): string[]
		{
			return this.items.map((item: DistributionItem): string => {
				return Loc.getMessage('UI_DATA_GRID_GROUP_DISTRIBUTION_ITEM', {
					'#VALUE#': item.text,
					'#COUNT#': String(item.count),
				}) ?? '';
			});
		},
		barHint(): HintValue
		{
			return hint(this.lines.join('\n'));
		},
	},
	template: `
		<div
			v-if="users.length > 0 || items.length > 0"
			class="ui-data-grid-cell ui-data-grid-group-summary"
			:class="{ '--shown': collapsed }"
			:data-testid="'ui-data-grid-group-summary-' + groupKey + '-' + column.id"
		>
			<span v-if="users.length > 0" class="ui-data-grid-group-summary__people">
				<PhotoStack :users="users"/>
				<span v-if="morePeople > 0" class="ui-text --2xs ui-data-grid-group-summary__more">+{{ morePeople }}</span>
			</span>
			<span
				v-else
				v-hint="barHint"
				class="ui-data-grid-group-summary__distribution"
				role="img"
				:aria-label="lines.join(', ')"
			>
				<span class="ui-data-grid-group-summary__bar">
					<span
						v-for="item in items"
						:key="item.id"
						class="ui-data-grid-group-summary__share"
						:class="'--' + getChipDesign(item.style)"
						:style="{ flexGrow: item.count }"
					/>
				</span>
			</span>
		</div>
	`,
});
