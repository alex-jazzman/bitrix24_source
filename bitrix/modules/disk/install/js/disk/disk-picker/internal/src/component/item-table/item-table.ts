import { Loc } from 'main.core';
import { Outline } from 'ui.icon-set.api.vue';
import { TextMd, TextXs } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';

import { FIRST_CLICK_DIRECTION, OrderDirection, StageType } from '../../const/picker';
import { type SortableTableField } from '../../const/types';
import { confirmItem } from '../../feature/confirm-selection/confirm-selection';
import {
	beginClick,
	openPreviewFromButton,
	openPreviewFromDblclick,
} from '../../feature/row-activation/row-activation';
import { toggleFileSelection } from '../../feature/toggle-selection/toggle-selection';
import { type OrderInput } from '../../infrastructure/service/file-picker/types';
import { SORT_HEADER_PREFIX } from '../../lib/composite-navigation/composite-navigation';
import { formatTableDate } from '../../lib/format-date/format-date';
import { formatSize } from '../../lib/format-size/format-size';
import { useItemStore } from '../../model/item/item';
import { type PickerItem } from '../../model/item/types';
import { useSelectionStore } from '../../model/selection/selection';
import { useSessionStore } from '../../model/session/session';
import { DiskIconView } from '../disk-icon/disk-icon';
import { PreviewButton } from '../preview-button/preview-button';

import './item-table.css';

// The table view is a second projection of the same feed: the same items in rows
// with Name/Size/Date columns, spanning the whole work area with no preview
// panel. Selection, navigation and the click protocol are not duplicated here -
// every row delegates to the same scenarios the list row does. The name cell holds a
// native button; Enter and Space are handled explicitly on keydown, same as ItemRow, so
// Enter can confirm the selection instead of only toggling it.
//
// In a folder the Name, Size and Added headers hold native buttons that sort the feed. They take
// part in the roving point of the files group (`sort:<field>` ids), and Enter/Space on them stop
// on the button so the press never reaches the confirmation of the window. Each holds a decorative
// chevron: the active column shows its direction, an inactive one shows the direction of its first
// click on hover only; the direction for a screen reader is aria-sort on the header cell.
//
// The preview column header is visually hidden text rather than aria-label: a header cell named
// only by aria-label reads as empty to an audit. On a picked row the eye takes the edge-dark
// token context, same as the list row.
export const ItemTable = defineComponent({
	name: 'DiskPickerItemTable',
	components: {
		BDiskIcon: DiskIconView,
		PreviewButton,
		TextMd,
		TextXs,
	},
	// `<visually-hidden>` is the custom element of ui.a11y (a dependency of the extension),
	// so it is an element to render and not a component to look up.
	compilerOptions: {
		isCustomElement: (tag: string): boolean => tag === 'visually-hidden',
	},
	props: {
		items: {
			type: Array,
			default: (): PickerItem[] => useItemStore().items,
		},
		topSpacerHeight: {
			type: Number,
			default: 0,
		},
		bottomSpacerHeight: {
			type: Number,
			default: 0,
		},
		focusObjectId: {
			type: Number,
			default: null,
		},
		label: {
			type: String,
			default: '',
		},
		multiselectable: {
			type: Boolean,
			default: false,
		},
		// Absolute index of the first rendered row in the whole feed, so the virtual window
		// keeps aria-rowindex absolute; -1 row count means the feed has more pages.
		rowOffset: {
			type: Number,
			default: 0,
		},
		rowCount: {
			type: Number,
			default: -1,
		},
		sortable: {
			type: Boolean,
			default: false,
		},
		order: {
			type: Object,
			default: null,
		},
		headerFocusId: {
			type: String,
			default: null,
		},
	},
	emits: ['sort'],
	methods: {
		loc(messageCode: string): string
		{
			return Loc.getMessage(messageCode) ?? '';
		},
		isSelected(item: PickerItem): boolean
		{
			return useSelectionStore().selectedIdSet.has(item.objectId);
		},
		isActive(item: PickerItem): boolean
		{
			return useSelectionStore().activeObjectId === item.objectId;
		},
		isDisabled(item: PickerItem): boolean
		{
			return !item.isFolder && !item.selectable;
		},
		// The selection state lives on the row of the grid, not on the button of its cell.
		ariaSelected(item: PickerItem): string | null
		{
			if (item.isFolder || !item.selectable)
			{
				return null;
			}

			return this.isSelected(item) ? 'true' : 'false';
		},
		rowClass(item: PickerItem): { [key: string]: boolean }
		{
			return {
				'--selected': this.isSelected(item),
				'--active': this.isActive(item),
			};
		},
		testId(item: PickerItem): string
		{
			return `universal-disk-picker-file-row-${item.objectId}`;
		},
		// Folder size stays empty, not a zero.
		sizeText(item: PickerItem): string
		{
			return item.isFolder ? '' : formatSize(item.size);
		},
		dateColumnLabel(): string
		{
			return this.loc(
				useSessionStore().stageType === StageType.Recent
					? 'DISK_PICKER_TABLE_CHANGED'
					: 'DISK_PICKER_TABLE_ADDED',
			);
		},
		columnLabel(field: SortableTableField): string
		{
			if (field === 'size')
			{
				return this.loc('DISK_PICKER_TABLE_SIZE');
			}

			return field === 'name' ? this.loc('DISK_PICKER_TABLE_NAME') : this.dateColumnLabel();
		},
		sortId(field: SortableTableField): string
		{
			return `${SORT_HEADER_PREFIX}${field}`;
		},
		ariaSort(field: SortableTableField): string | null
		{
			const order = this.order as OrderInput | null;
			if (!this.sortable || order === null || order.field !== field)
			{
				return null;
			}

			return order.direction === OrderDirection.Desc ? 'descending' : 'ascending';
		},
		// A plain span with the icon-set glyph classes rather than BIcon: BIcon renders a div that
		// is not allowed in a button and carries no aria-hidden.
		chevronClass(field: SortableTableField): string[]
		{
			const order = this.order as OrderInput | null;
			const isActive = order !== null && order.field === field;
			const direction = isActive ? order.direction : FIRST_CLICK_DIRECTION[field];
			const icon = direction === OrderDirection.Desc ? Outline.CHEVRON_DOWN_S : Outline.CHEVRON_TOP_S;
			const classes = ['ui-icon-set', `--${icon}`, 'disk-picker-item-table__sort-chevron'];
			if (isActive)
			{
				classes.push('--active');
			}

			return classes;
		},
		handleSortClick(field: SortableTableField): void
		{
			this.$emit('sort', field);
		},
		handleSortKeydown(field: SortableTableField, event: KeyboardEvent): void
		{
			if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar')
			{
				return;
			}

			event.preventDefault();
			event.stopPropagation();
			this.$emit('sort', field);
		},
		dateText(item: PickerItem): string
		{
			const timestamp = useSessionStore().stageType === StageType.Recent
				? item.updateTime
				: item.createTime;

			return formatTableDate(timestamp, this.loc('DISK_PICKER_TABLE_TODAY'));
		},
		handleClick(item: PickerItem, event: MouseEvent): void
		{
			beginClick(item, event);
		},
		// The preview starts from the name button of the row - the only focusable element a
		// row has - so closing the viewer brings the focus back onto the row.
		handleDblclick(item: PickerItem, event: MouseEvent): void
		{
			const row = event.currentTarget as HTMLElement;
			const initiator = row.querySelector<HTMLElement>('.disk-picker-item-table__action') ?? row;

			openPreviewFromDblclick(item, initiator, this.windowContainer());
		},
		handlePreviewOpen(item: PickerItem, initiator: HTMLElement | null): void
		{
			openPreviewFromButton(item, initiator, this.windowContainer());
		},
		// The window the viewer shows itself over is the picker popup around this table; a
		// table mounted on its own (a unit test) has none, and the scenario falls back to
		// the page.
		windowContainer(): HTMLElement | null
		{
			return (this.$el as HTMLElement).closest<HTMLElement>('.disk-picker');
		},
		// Same keyboard contract as the list row, see ItemRow.handleKeydown.
		handleKeydown(item: PickerItem, event: KeyboardEvent): void
		{
			if (event.key === ' ' || event.key === 'Spacebar')
			{
				event.preventDefault();
				toggleFileSelection(item, useSessionStore().callbacks);
			}
			else if (event.key === 'Enter')
			{
				event.preventDefault();
				void confirmItem(item, useSessionStore().callbacks);
			}
		},
	},
	template: `
		<table
			class="disk-picker-item-table"
			data-testid="universal-disk-picker-table"
			role="grid"
			:aria-label="label"
			:aria-multiselectable="multiselectable ? 'true' : null"
			:aria-rowcount="rowCount"
		>
			<colgroup>
				<col class="--name">
				<col class="--size">
				<col class="--added">
				<col class="--preview">
			</colgroup>
			<thead>
				<tr class="disk-picker-item-table__head" aria-rowindex="1">
					<th scope="col" class="disk-picker-item-table__cell --name" :aria-sort="ariaSort('name')">
						<button
							v-if="sortable"
							type="button"
							class="disk-picker-item-table__sort"
							:data-composite-id="sortId('name')"
							:tabindex="headerFocusId === sortId('name') ? 0 : -1"
							data-testid="universal-disk-picker-table-sort-name"
							@click="handleSortClick('name')"
							@keydown="handleSortKeydown('name', $event)"
						>
							<TextXs class="disk-picker-item-table__head-label">{{ columnLabel('name') }}</TextXs>
							<span
								aria-hidden="true"
								:class="chevronClass('name')"
								data-testid="universal-disk-picker-table-sort-chevron"
							></span>
						</button>
						<TextXs v-else class="disk-picker-item-table__head-label">{{ columnLabel('name') }}</TextXs>
					</th>
					<th scope="col" class="disk-picker-item-table__cell --size" :aria-sort="ariaSort('size')">
						<button
							v-if="sortable"
							type="button"
							class="disk-picker-item-table__sort"
							:data-composite-id="sortId('size')"
							:tabindex="headerFocusId === sortId('size') ? 0 : -1"
							data-testid="universal-disk-picker-table-sort-size"
							@click="handleSortClick('size')"
							@keydown="handleSortKeydown('size', $event)"
						>
							<TextXs class="disk-picker-item-table__head-label">{{ columnLabel('size') }}</TextXs>
							<span
								aria-hidden="true"
								:class="chevronClass('size')"
								data-testid="universal-disk-picker-table-sort-chevron"
							></span>
						</button>
						<TextXs v-else class="disk-picker-item-table__head-label">{{ columnLabel('size') }}</TextXs>
					</th>
					<th scope="col" class="disk-picker-item-table__cell --added" :aria-sort="ariaSort('createTime')">
						<button
							v-if="sortable"
							type="button"
							class="disk-picker-item-table__sort"
							:data-composite-id="sortId('createTime')"
							:tabindex="headerFocusId === sortId('createTime') ? 0 : -1"
							data-testid="universal-disk-picker-table-sort-createTime"
							@click="handleSortClick('createTime')"
							@keydown="handleSortKeydown('createTime', $event)"
						>
							<TextXs class="disk-picker-item-table__head-label">{{ columnLabel('createTime') }}</TextXs>
							<span
								aria-hidden="true"
								:class="chevronClass('createTime')"
								data-testid="universal-disk-picker-table-sort-chevron"
							></span>
						</button>
						<TextXs v-else class="disk-picker-item-table__head-label">
							{{ columnLabel('createTime') }}
						</TextXs>
					</th>
					<th scope="col" class="disk-picker-item-table__cell --preview">
						<visually-hidden>{{ loc('DISK_PICKER_PREVIEW_OPEN') }}</visually-hidden>
					</th>
				</tr>
			</thead>
			<tbody>
				<tr v-if="topSpacerHeight > 0" aria-hidden="true">
					<td :style="{ height: topSpacerHeight + 'px' }" colspan="4"></td>
				</tr>
				<tr
					v-for="(item, index) in items"
					:key="item.objectId"
					class="disk-picker-item-table__row"
					:class="rowClass(item)"
					:data-testid="testId(item)"
					:aria-rowindex="rowOffset + index + 2"
					:aria-selected="ariaSelected(item)"
					:aria-disabled="isDisabled(item) ? 'true' : null"
					@click="handleClick(item, $event)"
					@dblclick="handleDblclick(item, $event)"
				>
					<td class="disk-picker-item-table__cell --name">
						<button
							type="button"
							class="disk-picker-item-table__action"
							:tabindex="item.objectId === focusObjectId ? 0 : -1"
							:aria-disabled="isDisabled(item) ? 'true' : null"
							:data-composite-id="item.objectId"
							@keydown="handleKeydown(item, $event)"
						>
							<BDiskIcon :type="item.iconType" :size="24" :preview-url="item.previewUrl"/>
							<TextMd class="disk-picker-item-table__name">{{ item.name }}</TextMd>
						</button>
					</td>
					<td class="disk-picker-item-table__cell --size">
						<TextMd class="disk-picker-item-table__value">{{ sizeText(item) }}</TextMd>
					</td>
					<td class="disk-picker-item-table__cell --added">
						<TextMd class="disk-picker-item-table__value">{{ dateText(item) }}</TextMd>
					</td>
					<td class="disk-picker-item-table__cell --preview">
						<PreviewButton
							:item="item"
							:tab-index="item.objectId === focusObjectId ? 0 : -1"
							:class="{ '--ui-context-edge-dark': isSelected(item), '--air-context-blurred-bg': isSelected(item) }"
							:on-accent="isSelected(item)"
							@open="handlePreviewOpen(item, $event)"
						/>
					</td>
				</tr>
				<tr v-if="bottomSpacerHeight > 0" aria-hidden="true">
					<td :style="{ height: bottomSpacerHeight + 'px' }" colspan="4"></td>
				</tr>
			</tbody>
		</table>
	`,
});
