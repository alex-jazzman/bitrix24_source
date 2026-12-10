import { Loc } from 'main.core';
import { defineComponent } from 'ui.vue3';
import { TextSm } from 'ui.system.typography.vue';

import './quota-pagination.css';

// How many numbers stand on either side of the page open before the row gives way to a gap.
const NEIGHBOURS = 1;

// What a gap of pages is drawn as. It is left to the eye alone - there is nothing to press there.
const GAP_MARK = '\u2026';

const FIRST_PAGE = 1;

// A number of the row, or a gap where the numbers were left out.
type PageItem = {
	key: string,
	page: number | null,
};

/**
 * The numbers under the list: which page of what was found is open and how to get to another one.
 *
 * The pages are counted from the whole of what was found rather than from the rows at hand, so the
 * last page of a search is one press away from the first. What is pressed is passed up - the
 * section is what reads the list, and a page read here would be read a second time up there.
 *
 * Every number is a button and reachable by the keyboard; the page open is marked by `aria-current`
 * beside the fill, so the eye is not the only thing that tells where the administrator stands. The
 * numbers alone would be read out as bare digits, so each of them is named a page by its own label.
 */
export const QuotaPagination = defineComponent({
	name: 'DiskRestrictionsSettingsQuotaPagination',
	components: {
		TextSm,
	},
	props: {
		page: {
			type: Number,
			required: true,
		},
		pageCount: {
			type: Number,
			required: true,
		},
		// The list the numbers belong to names them; the list of limits is the one by default.
		label: {
			type: String,
			default: '',
		},
		testIdPrefix: {
			type: String,
			default: 'disk-restrictions-quota',
		},
	},
	emits: ['pageChange'],
	setup(): Object
	{
		return { gapMark: GAP_MARK };
	},
	computed: {
		/**
		 * The row as it is drawn: the first page, the last one, the open one with its neighbours,
		 * and a gap in place of what was left out. A gap standing for a single page shows that page
		 * instead - a gap is there to shorten the row, and hiding one number shortens nothing.
		 */
		items(): PageItem[]
		{
			const items: PageItem[] = [];
			let previous = 0;

			for (let page = FIRST_PAGE; page <= this.pageCount; page++)
			{
				if (!this.isShown(page))
				{
					continue;
				}

				if (page - previous === 2)
				{
					items.push(numberItem(page - 1));
				}
				else if (page - previous > 2)
				{
					items.push({ key: `gap-${page}`, page: null });
				}

				items.push(numberItem(page));
				previous = page;
			}

			return items;
		},
	},
	methods: {
		navigationLabel(): string
		{
			return this.label === '' ? (Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_PAGES_ARIA') ?? '') : this.label;
		},
		isShown(page: number): boolean
		{
			return page === FIRST_PAGE
				|| page === this.pageCount
				|| Math.abs(page - this.page) <= NEIGHBOURS;
		},
		pageName(page: number): string
		{
			return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_PAGE_ARIA', {
				'#PAGE#': String(page),
			}) ?? '';
		},
		// The page already open is the one on the screen: reading it anew would answer the same.
		handleSelect(page: number): void
		{
			if (page === this.page)
			{
				return;
			}

			this.$emit('pageChange', page);
		},
	},
	template: `
		<nav
			class="disk-restrictions-settings-quota-pagination"
			:aria-label="navigationLabel()"
			:data-testid="testIdPrefix + '-pagination-box'"
		>
			<template v-for="item in items" :key="item.key">
				<TextSm
					v-if="item.page === null"
					class="disk-restrictions-settings-quota-pagination__gap"
					aria-hidden="true"
				>
					{{ gapMark }}
				</TextSm>
				<TextSm
					v-else
					tag="button"
					type="button"
					class="disk-restrictions-settings-quota-pagination__item"
					:class="{ '--current': item.page === page }"
					:accent="item.page === page"
					:aria-label="pageName(item.page)"
					:aria-current="item.page === page ? 'page' : null"
					:data-testid="testIdPrefix + '-page-' + item.page"
					@click="handleSelect(item.page)"
				>
					{{ item.page }}
				</TextSm>
			</template>
		</nav>
	`,
});

function numberItem(page: number): PageItem
{
	return { key: `page-${page}`, page };
}
