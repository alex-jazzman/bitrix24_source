import { computed, type ComputedRef, onBeforeUnmount, onMounted, type Ref, ref, watch } from 'ui.vue3';

import { createVirtualWindow } from './virtual-window';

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

// Keeps the window of the list on the scrolling area: the area is measured on its scroll, on a change
// of its size and after the rows change, and the window is counted off these measurements.
export function useVirtualWindow<Row>(area: Ref<HTMLElement | null>, source: () => Row[]): VirtualWindowBinding<Row>
{
	const scrollTop = ref(0);
	const viewportHeight = ref(0);

	const bounds = computed(() => createVirtualWindow(source().length, scrollTop.value, viewportHeight.value));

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

	// A list drawn anew may be shorter than the scroll it had, and the browser cuts the scroll short
	// without a word: no scroll event is promised for it.
	watch(source, measure, { flush: 'post' });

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
