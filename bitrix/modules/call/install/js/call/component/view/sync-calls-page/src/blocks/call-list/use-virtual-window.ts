import { computed, type ComputedRef, onBeforeUnmount, onMounted, type Ref, ref, watch } from 'ui.vue3';

import { createRowOffsets, createVirtualWindow, type RowOffsets } from './virtual-window';

export type VirtualWindowRows<Row> = {
	rows: Row[];
	// position of the first of the rows in the whole list, counted from zero
	start: number;
	offsetTop: number;
	offsetBottom: number;
};

export type VirtualWindowBinding<Row> = {
	virtualWindow: ComputedRef<VirtualWindowRows<Row>>;
	// the scroll handler of the area calls it: the view layer binds no events of the document by hand
	measureWindow: () => void;
};

// The row at the top of a scrolled area, its place in the rows and how much of it is scrolled out of sight.
type TopRow = {
	id: number;
	index: number;
	scrolledPast: number;
};

// The row the scroll is put back onto: its place in the new rows and how much of it stays out of sight.
type RowAnchor = {
	index: number;
	scrolledPast: number;
};

// The row at the top is found again by its id. Gone, it gives its place to the first row below it that stayed,
// shown from its top: one batch may take the rows above it away as well, and the rows between would be skipped.
function anchorOf<Row extends { id: number }>(rows: Row[], previousRows: Row[], topRow: TopRow): RowAnchor | null
{
	const indexById = new Map(rows.map((row: Row, index: number): [number, number] => [row.id, index]));

	for (let previousIndex = topRow.index; previousIndex < previousRows.length; previousIndex++)
	{
		const index = indexById.get(previousRows[previousIndex].id);

		if (index !== undefined)
		{
			return { index, scrolledPast: previousIndex === topRow.index ? topRow.scrolledPast : 0 };
		}
	}

	return null;
}

// Keeps the window of the list on the scrolling area: the area is measured on its scroll, on a change
// of its size and after the rows change, and the window is counted off these measurements. The height of
// a row is told by the caller, in the numbers the row is drawn with.
export function useVirtualWindow<Row extends { id: number }>(
	area: Ref<HTMLElement | null>,
	source: () => Row[],
	heightOf: (row: Row) => number,
): VirtualWindowBinding<Row>
{
	const scrollTop = ref(0);
	const viewportHeight = ref(0);
	let anchoredScrollTop: number | null = null;

	// Summed up when the rows change and not on a scroll.
	const offsets = computed((): RowOffsets => createRowOffsets(source().map((row: Row): number => heightOf(row))));
	const bounds = computed(() => createVirtualWindow(offsets.value, scrollTop.value, viewportHeight.value));

	// The bounds are read off one number at a time: a number that stays the same wakes nothing up, so a
	// scroll within a row draws nothing anew.
	const start = computed((): number => bounds.value.start);
	const end = computed((): number => bounds.value.end);
	const offsetTop = computed((): number => bounds.value.offsetTop);
	const offsetBottom = computed((): number => bounds.value.offsetBottom);

	function measure(): void
	{
		const node = area.value;

		if (node === null)
		{
			return;
		}

		scrollTop.value = node.scrollTop;
		viewportHeight.value = node.clientHeight;
	}

	const resizeObserver = new ResizeObserver((): void => {
		measure();
	});

	onMounted((): void => {
		measure();

		if (area.value !== null)
		{
			resizeObserver.observe(area.value);
		}
	});

	onBeforeUnmount((): void => {
		resizeObserver.disconnect();
	});

	function topRowOf(rows: Row[], scrolled: number): TopRow | null
	{
		let top = 0;

		for (const [index, row] of rows.entries())
		{
			const bottom = top + heightOf(row);

			if (bottom > scrolled)
			{
				return { id: row.id, index, scrolledPast: scrolled - top };
			}

			top = bottom;
		}

		return null;
	}

	// The area keeps no scroll anchoring of the browser (overflow-anchor: none), so a row coming or going
	// above the visible part would shift the rows under the pointer and the focus. The row at the top is
	// found again by its id, and the window is counted off the scroll that puts it back before it is drawn.
	// An area at its top is left there: a new row shows up in sight.
	function anchorRowAtTop(rows: Row[], previousRows: Row[]): void
	{
		const node = area.value;

		if (node === null || node.scrollTop <= 0)
		{
			return;
		}

		const topRow = topRowOf(previousRows, node.scrollTop);

		if (topRow === null)
		{
			return;
		}

		const anchor = anchorOf(rows, previousRows, topRow);

		if (anchor === null)
		{
			return;
		}

		anchoredScrollTop = offsets.value[anchor.index] + anchor.scrolledPast;
		scrollTop.value = anchoredScrollTop;
	}

	// Written only when the row moved: an appended page leaves the scroll of the reader untouched.
	function restoreAnchoredScroll(): void
	{
		const node = area.value;

		if (node !== null && anchoredScrollTop !== null && node.scrollTop !== anchoredScrollTop)
		{
			node.scrollTop = anchoredScrollTop;
		}

		anchoredScrollTop = null;
	}

	watch(source, anchorRowAtTop, { flush: 'pre' });

	// A list drawn anew may be shorter than the scroll it had, and the browser cuts the scroll short
	// without a word: no scroll event is promised for it.
	watch(source, (): void => {
		restoreAnchoredScroll();
		measure();
	}, { flush: 'post' });

	return {
		virtualWindow: computed((): VirtualWindowRows<Row> => ({
			rows: source().slice(start.value, end.value),
			start: start.value,
			offsetTop: offsetTop.value,
			offsetBottom: offsetBottom.value,
		})),
		measureWindow: measure,
	};
}
