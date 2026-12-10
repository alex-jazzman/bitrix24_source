import { Loc, Type } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { Checkbox, CheckboxSize } from 'ui.system.checkbox.vue';
import { ChipDesign, ChipSize, Chip } from 'ui.system.chip.vue';
import { type Component, type Directive } from 'ui.vue3';

import { CellType } from '../../const/const';
import { getFilterItem, isFilterItemActive, toggleFilterItem } from '../../feature/filter-by-value/filter-by-value';
import { openCellLink } from '../../feature/open-link/open-link';
import { saveCell } from '../../feature/update-cell/update-cell';
import { getColumnLines, getColumnMeta, getViewKey, isFullTextColumn } from '../../lib/cell-type/cell-type';
import { getChipDesign } from '../../lib/chip-design/chip-design';
import { formatDate } from '../../lib/date-format/date-format';
import { vFitItems, type FitItemsValue } from '../../lib/fit-items/fit-items';
import { hint, type HintValue } from '../../lib/hint/hint';
import { vHint } from '../../lib/hint/v-hint';
import { vOverflowHint } from '../../lib/overflow-hint/overflow-hint';
import { type GridStore } from '../../model/grid/grid';
import {
	type CellValue,
	type ColumnFilter,
	type EnumValue,
	type FilterItem,
	type GridColumn,
	type GridContext,
	type ImageValue,
	type LinkValue,
	type MoneyPart,
	type MoneyValue,
	type PercentValue,
	type RowId,
} from '../../model/grid/types';

import { CELL_RENDERERS, CUSTOM_CELL_RENDERERS } from './renderers';

/** The filter by an item of a list or by a tag, as the item offers it. */
export type ItemFilter = {
	item: FilterItem,
	active: boolean,
	/** Names the filter for the screen reader. */
	label: string,
	hint: HintValue,
};

export type EnumItem = { value: EnumValue, filter: ItemFilter | null };
export type TagItem = { text: string, filter: ItemFilter | null };

export type CellView = {
	type: string,
	renderer: Component | null,
	alignClass: string,
	isMultiple: boolean,
	lines: number,
	/** The text of a cell is the markup of a text of ui.system.typography rather than its component. */
	textClass: string,
	/** The labels of a list; a list of several values filters by the label clicked. */
	enumItems: EnumItem[],
	/** The tags, each filtering by itself. */
	tagItems: TagItem[],
	links: LinkValue[],
	/** Several links take a line each when the cell has lines, the rest counted on the last one. */
	shownLinks: LinkValue[],
	hiddenLinkCount: number,
	/** The texts of the labels of a list or of the tags. */
	itemTexts: string[],
	link: LinkValue | null,
	/** The picture before the text of a link, as large and round as the photo of a person. */
	linkImage: ImageValue | null,
	href: string | null,
	text: string,
	moneyParts: MoneyPart[],
};

/** A value as a cell draws it: what it is given and what it works out of that once. */
export type CellContent = {
	column: GridColumn,
	value: CellValue,
	rowId: RowId,
	editable: boolean,
	view: CellView,
	/** The fit of a list or of tags to the lines of the cell (vFitItems), null for the rest. */
	fitItems: FitItemsValue,
};

/** What the filter by value is about: the id of the filter of the grid and the values it holds. */
export type CellFilter = {
	filterId: string | null,
	filterValues: { [field: string]: unknown },
};

function getRenderer(column: GridColumn, type: string, isMultiple: boolean): Component | null
{
	if (type === CellType.Custom)
	{
		return CUSTOM_CELL_RENDERERS.get(column.renderer ?? '') ?? null;
	}

	if (column.view && CELL_RENDERERS[getViewKey(type, column.view)])
	{
		return CELL_RENDERERS[getViewKey(type, column.view)];
	}

	// A user column with several values is drawn as a list of users.
	return CELL_RENDERERS[type === CellType.User && isMultiple ? CellType.Users : type] ?? null;
}

function getEnumValues(value: CellValue, type: string, isMultiple: boolean): EnumValue[]
{
	if (type !== CellType.Enum)
	{
		return [];
	}

	if (isMultiple)
	{
		return value as EnumValue[];
	}

	return Type.isPlainObject(value) ? [value as EnumValue] : [];
}

function getLink(value: CellValue, type: string): LinkValue | null
{
	if (type !== CellType.Link)
	{
		return null;
	}

	if (Type.isPlainObject(value))
	{
		return value as LinkValue;
	}

	return Type.isStringFilled(value) ? { text: value as string } : null;
}

function getHref(value: CellValue, type: string, link: LinkValue | null): string | null
{
	if (link?.url)
	{
		return link.url;
	}

	if (!Type.isStringFilled(value))
	{
		return null;
	}

	if (type === CellType.Phone)
	{
		return `tel:${(value as string).replaceAll(/[^\d+]/g, '')}`;
	}

	return type === CellType.Email ? `mailto:${value as string}` : null;
}

function formatValue(value: unknown, type: string): string
{
	switch (type)
	{
		case CellType.Money:
			return (value as MoneyValue).text;
		case CellType.Percent:
			return `${Type.isPlainObject(value) ? (value as PercentValue).value : value as number}%`;
		case CellType.Date:
			return formatDate(value as number, false);
		case CellType.DateTime:
			return formatDate(value as number, true);
		default:
			return Type.isPlainObject(value) ? String((value as LinkValue).text ?? '') : String(value);
	}
}

function getText(value: CellValue, type: string, isMultiple: boolean): string
{
	if (Type.isNil(value) || value === '')
	{
		return '';
	}

	if (isMultiple)
	{
		return (value as unknown[]).map((item: unknown): string => formatValue(item, type)).join(', ');
	}

	return formatValue(value, type);
}

/** A single sum given in pieces: its amount and the sign of its currency. */
function getMoneyParts(value: CellValue, type: string, isMultiple: boolean): MoneyPart[]
{
	if (type !== CellType.Money || isMultiple || !Type.isPlainObject(value))
	{
		return [];
	}

	const parts = (value as MoneyValue).parts;

	return Type.isArrayFilled(parts) ? parts as MoneyPart[] : [];
}

function getItemFilter(column: GridColumn, value: unknown, filter: CellFilter): ItemFilter | null
{
	if (!filter.filterId || !column.filter)
	{
		return null;
	}

	const item = getFilterItem(column, value as CellValue);
	if (!item)
	{
		return null;
	}

	const active = isFilterItemActive(filter.filterValues, column.filter, item);

	return {
		item,
		active,
		label: Loc.getMessage(active ? 'UI_DATA_GRID_FILTER_REMOVE' : 'UI_DATA_GRID_FILTER_ONLY', { '#VALUE#': item.label }) ?? '',
		hint: hint(Loc.getMessage(active ? 'UI_DATA_GRID_HINT_FILTER_REMOVE' : 'UI_DATA_GRID_HINT_FILTER') ?? ''),
	};
}

/** A text keeps to the lines of its cell, or shows whole in a column the user wrapped. */
function getTextClass(lines: number, isFullText: boolean): string
{
	if (isFullText)
	{
		return '--break-words';
	}

	return lines > 1 ? '--break-words --clamp' : '--truncate';
}

/**
 * Everything a cell takes from its column and its value, worked out at once: a row renders tens of
 * cells, and a computed of its own for each of these would cost a cell more than it computes.
 */
export function getCellView(column: GridColumn, value: CellValue, filter: CellFilter): CellView
{
	const type = column.type;
	const isMultiple = Boolean(column.multiple) && Type.isArray(value);
	const lines = getColumnLines(column);
	const links = isMultiple && type === CellType.Link ? value as LinkValue[] : [];
	const tags = type === CellType.Tags && Type.isArray(value) ? value as string[] : [];
	const enumValues = getEnumValues(value, type, isMultiple);
	const link = getLink(value, type);
	const isFullText = isFullTextColumn(column);
	const shownLinks = lines > 1 && !isFullText ? links.slice(0, lines) : links;

	return {
		type,
		renderer: getRenderer(column, type, isMultiple),
		alignClass: `--${getColumnMeta(column).align}`,
		isMultiple,
		lines,
		textClass: getTextClass(lines, isFullText),
		// A single value has the filter tool of its cell instead.
		enumItems: enumValues.map((item: EnumValue): EnumItem => ({
			value: item,
			filter: isMultiple ? getItemFilter(column, item, filter) : null,
		})),
		tagItems: tags.map((tag: string): TagItem => ({ text: tag, filter: getItemFilter(column, tag, filter) })),
		links,
		shownLinks,
		hiddenLinkCount: links.length - shownLinks.length,
		itemTexts: tags.length > 0 ? tags : enumValues.map((item: EnumValue): string => item.text),
		link,
		linkImage: link?.image && Type.isStringFilled(link.image.src) ? link.image : null,
		href: getHref(value, type, link),
		text: getText(value, type, isMultiple),
		moneyParts: getMoneyParts(value, type, isMultiple),
	};
}

/** The fit of the labels of a list or of the tags to the lines of a wrapped cell, which tells their count. */
export function getFitItems(view: CellView, onFit: (count: number | null) => void): FitItemsValue
{
	const { itemTexts, lines } = view;
	if (lines < 2 || itemTexts.length < 2)
	{
		return null;
	}

	return { key: `${lines}:${itemTexts.join('\n')}`, onFit };
}

/** The items the lines of a wrapped cell hold, of all of them when they are not counted. */
export function getShownItems<T>(items: T[], fitCount: number | null): T[]
{
	return fitCount === null ? items : items.slice(0, fitCount);
}

/** The texts of the items left out of the lines, counted after the rest. */
export function getHiddenItems(view: CellView, fitCount: number | null): string[]
{
	return fitCount === null ? [] : view.itemTexts.slice(fitCount);
}

export function runItemFilter(context: GridContext, column: GridColumn, filter: ItemFilter | null): void
{
	if (filter && context.filterId)
	{
		toggleFilterItem(context.filterId, column.filter as ColumnFilter, filter.item).catch(() => {});
	}
}

export function openValueLink(context: GridContext, event: MouseEvent, cell: CellContent, url: string | undefined): void
{
	if (url)
	{
		openCellLink(context, event, { rowId: cell.rowId, column: cell.column, url });
	}
}

export function saveToggle(grid: GridStore, context: GridContext, cell: CellContent, checked: boolean): void
{
	void saveCell(grid, context.dataSource, {
		rowId: cell.rowId,
		columnId: cell.column.id,
		value: checked,
		optimistic: checked,
	});
}

/** What the template of a cell refers to, for the component that renders it. */
export const CELL_COMPONENTS: { [name: string]: Component } = {
	BIcon,
	Checkbox,
	Chip,
};

export const CELL_DIRECTIVES: { [name: string]: Directive } = {
	'overflow-hint': vOverflowHint,
	hint: vHint,
	'fit-items': vFitItems,
};

/**
 * What the hint of an item of a list or a tag says besides its whole text, shown when the item is cut: what a
 * click on an item that filters does.
 */
function getFilterHintText(filter: ItemFilter | null): string
{
	return filter && filter.hint ? filter.hint.content : '';
}

export const CELL_CONSTANTS = {
	CellType,
	CheckboxSize,
	ChipDesign,
	ChipSize,
	Outline,
	getChipDesign,
	filterHintText: getFilterHintText,
	hint,
};

/** The branches of the cell template for the values of several items: chips of a list, tags, links. */
const CELL_ITEMS = `
	<div
		v-else-if="cell.view.enumItems.length > 0"
		v-fit-items="cell.fitItems"
		class="ui-data-grid-cell__items --chips"
		:class="{ '--wrap': cell.view.lines > 1 }"
	>
		<span
			v-for="item in shownItems(cell, cell.view.enumItems)"
			:key="item.value.id"
			v-overflow-hint="filterHintText(item.filter)"
			:aria-label="item.filter ? item.filter.label : null"
			class="ui-data-grid-cell__enum"
			:class="{ '--filter': item.filter !== null }"
			:role="item.filter ? 'button' : null"
			:tabindex="item.filter ? 0 : null"
			@click="handleItemFilter(cell, item.filter)"
		>
			<Chip
				:text="item.value.text"
				:design="getChipDesign(item.value.style)"
				:size="ChipSize.Sm"
				:tabindex="null"
				rounded
				trimmable
			/>
		</span>
		<span
			v-if="hiddenItems(cell).length > 0"
			v-hint="hint(hiddenItems(cell).join(', '))"
			class="ui-data-grid-cell__more"
			data-ui-tooltip=""
		><span class="ui-text --xs">+{{ hiddenItems(cell).length }}</span></span>
	</div>
	<div
		v-else-if="cell.view.tagItems.length > 0"
		v-fit-items="cell.fitItems"
		class="ui-data-grid-cell__items --tags"
		:class="{ '--wrap': cell.view.lines > 1 }"
	>
		<Chip
			v-for="tag in shownItems(cell, cell.view.tagItems)"
			:key="tag.text"
			v-overflow-hint="filterHintText(tag.filter)"
			:aria-label="tag.filter ? tag.filter.label : null"
			:text="tag.text"
			:size="ChipSize.Sm"
			:design="tag.filter && tag.filter.active ? ChipDesign.Tinted : ChipDesign.Outline"
			:withClear="Boolean(tag.filter && tag.filter.active)"
			rounded
			trimmable
			:class="{ '--filter': tag.filter !== null }"
			:data-testid="tag.filter ? 'ui-data-grid-tag-' + cell.rowId + '-' + cell.column.id + '-' + tag.text : null"
			@click="handleItemFilter(cell, tag.filter)"
			@clear="handleItemFilter(cell, tag.filter)"
		/>
		<span
			v-if="hiddenItems(cell).length > 0"
			v-hint="hint(hiddenItems(cell).join(', '))"
			class="ui-data-grid-cell__more"
			data-ui-tooltip=""
		><span class="ui-text --xs">+{{ hiddenItems(cell).length }}</span></span>
	</div>
	<div
		v-else-if="cell.view.links.length > 0"
		class="ui-data-grid-cell__items"
		:class="{ '--stacked': cell.view.lines > 1 }"
	>
		<span v-for="(item, index) in cell.view.shownLinks" :key="index" class="ui-data-grid-cell__item">
			<a
				v-overflow-hint
				:href="item.url"
				class="ui-text --truncate ui-data-grid-cell__text ui-data-grid-cell__link"
				:class="item.secondary ? '--xs --secondary' : '--sm'"
				@click="openLink($event, cell, item.url)"
			>{{ item.text }}</a>
			<span
				v-if="index === cell.view.shownLinks.length - 1 && cell.view.hiddenLinkCount > 0"
				class="ui-text --xs ui-data-grid-cell__more"
			>+{{ cell.view.hiddenLinkCount }}</span>
		</span>
	</div>
`;

/** The branches of the cell template for a single value. */
const CELL_VALUES = `
	<template v-else-if="cell.view.type === CellType.Boolean">
		<Checkbox
			v-if="cell.editable"
			:modelValue="cell.value === true"
			:size="CheckboxSize.Md"
			:aria-label="cell.column.title"
			@update:modelValue="handleToggle(cell, $event)"
		/>
		<BIcon v-else-if="cell.value === true" :name="Outline.CHECK_M" :size="20" color="var(--ui-color-base-2)"/>
	</template>
	<template v-else-if="cell.view.link">
		<img
			v-if="cell.view.linkImage"
			class="ui-data-grid-cell__image"
			:src="cell.view.linkImage.src"
			alt=""
			aria-hidden="true"
		>
		<a
			v-overflow-hint
			:href="cell.view.link.url"
			class="ui-text --sm ui-data-grid-cell__text ui-data-grid-cell__link"
			:class="cell.view.textClass"
			@click="openLink($event, cell, cell.view.link.url)"
		>{{ cell.view.link.text }}</a>
	</template>
	<a
		v-else-if="cell.view.href"
		v-overflow-hint
		:href="cell.view.href"
		class="ui-text --sm ui-data-grid-cell__text ui-data-grid-cell__link"
		:class="cell.view.textClass"
	>{{ cell.view.text }}</a>
	<span
		v-else-if="cell.view.moneyParts.length > 0"
		v-overflow-hint
		class="ui-text --sm --truncate ui-data-grid-cell__text"
	><span
		v-for="(part, index) in cell.view.moneyParts"
		:key="index"
		:class="{ 'ui-data-grid-cell__currency': part.currency }"
	>{{ part.text }}</span></span>
	<span
		v-else
		v-overflow-hint
		class="ui-text --sm ui-data-grid-cell__text"
		:class="cell.view.textClass"
	>{{ cell.view.text }}</span>
`;

/**
 * The markup of a value in a cell, for the component that renders it: GridCell, or the row itself, which
 * renders its cells without a component for each of them. The template refers to `cell` (CellContent) and to
 * the methods of the component: isCellSaving(cell), isCellFading(cell), shownItems(cell, items),
 * hiddenItems(cell), handleItemFilter(cell, filter), openLink(event, cell, url) and handleToggle(cell, checked).
 * `decor` is the content of the slot of a renderer for what the value draws in its first line; `rootClass`
 * a class of the value given by the component.
 */
export function getCellTemplate({ decor = '', rootClass = '' }: { decor?: string, rootClass?: string } = {}): string
{
	return `
		<div
			class="ui-data-grid-cell${rootClass ? ` ${rootClass}` : ''}"
			:class="[cell.view.alignClass, {
				'--link': cell.view.type === CellType.Link,
				'--with-image': cell.view.linkImage !== null,
				'--saving': isCellSaving(cell),
				'--fading': isCellFading(cell),
			}]"
			data-autofit
		>
			<component
				v-if="cell.view.renderer"
				:is="cell.view.renderer"
				:column="cell.column"
				:value="cell.value"
				:rowId="cell.rowId"
				:editable="cell.editable"
				:lines="cell.view.lines"
			>${decor}</component>
			${CELL_ITEMS}
			${CELL_VALUES}
		</div>
	`;
}
