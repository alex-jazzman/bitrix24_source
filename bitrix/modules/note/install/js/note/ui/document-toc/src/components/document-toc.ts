import { Loc } from 'main.core';
import {
	computed,
	defineComponent,
	nextTick,
	onBeforeUnmount,
	ref,
	watch,
	type ComputedRef,
	type PropType,
	type Ref,
} from 'ui.vue3';

import { cancelThumbPrefetch, prefetchThumbRatios } from '../behavior/thumb-ratio';
import { useTocCore } from '../behavior/use-document-toc';
import { useTocArrival } from '../behavior/use-toc-arrival';
import { useTocProbe, type TocProbe } from '../behavior/use-toc-probe';
import { useTocTickStates } from '../behavior/use-toc-tick-states';
import { useTocTouch, type TocTouch } from '../behavior/use-toc-touch';
import { type TocItem, type TocPreview, type TocViewport } from '../types';
import { DocumentTocPreview } from './document-toc-preview';

import '../styles/document-toc.css';

// Milliseconds of building previews at a time.
const THUMB_PREFETCH_SLICE = 4;

const MODIFIER_KEYS = new Set(['Alt', 'AltGraph', 'Control', 'Meta', 'Shift', 'OS', 'CapsLock', 'Fn']);

// A modifier alone or a shortcut, as a reader of the mouse presses to switch windows or take a screenshot: not a
// way through the ticks.
function isShortcut(event: KeyboardEvent): boolean
{
	return MODIFIER_KEYS.has(event.key) || event.ctrlKey || event.metaKey || event.altKey;
}

type TocLinks = {
	setFocused: (index: number) => void,
	focusLink: (index: number) => void,
	navigate: (index: number, keyboard: boolean) => void,
};

function linkIndex(target: EventTarget | null): number
{
	const tick = target instanceof Element ? target.closest('[data-toc-index]') : null;

	return tick instanceof HTMLElement ? Number(tick.dataset.tocIndex) : -1;
}

// From the keyboard the ticks are a list of links, one of them in the order of Tab; the ring shows where the keys are.
function createFocusHandlers(
	probe: TocProbe,
	touch: TocTouch,
	links: TocLinks,
	showRing: (on: boolean) => void,
	prefetchThumbs: () => void,
): Record<string, Function>
{
	return {
		handleTicksKeyDown: (event: KeyboardEvent): void => {
			if (!isShortcut(event))
			{
				showRing(true);
			}

			const target = probe.handleProbeKeyDown(event);
			if (target !== null)
			{
				links.focusLink(target);
			}
		},
		handleTicksFocusIn: (event: FocusEvent): void => {
			prefetchThumbs();
			const index = linkIndex(event.target);
			links.setFocused(index);
			// Tab brings the reader to the section being read: its card and its name come at once.
			if (index >= 0 && event.target instanceof Element && event.target.matches(':focus-visible'))
			{
				showRing(true);
				probe.handleProbeFocus(index);
			}
		},
		handleTicksFocusOut: (event: FocusEvent): void => {
			if (event.relatedTarget instanceof Node && event.currentTarget instanceof Node
				&& event.currentTarget.contains(event.relatedTarget))
			{
				return;
			}

			links.setFocused(-1);
			showRing(false);
			// The tap on the card moves the focus away from the ticks; the card goes on until the tap is done.
			if (!touch.touchHeld.value)
			{
				probe.handleProbeBlur();
			}
		},
	};
}

// The ticks are the way through the document: under the mouse or a hovering pen by hover and a press, under
// a finger or a pen by a drag along them, from the keyboard as a list of links to the sections, one of them in the
// order of Tab. The focus ring is the keyboard's: the mouse puts it away, a key that moves through the ticks brings
// it back. The reader coming to the ticks is the time to load the pictures of their cards.
function createTicksHandlers(
	probe: TocProbe,
	touch: TocTouch,
	links: TocLinks,
	prefetchThumbs: () => void,
): Record<string, Function | Ref<boolean>>
{
	const keyboardRing = ref(false);
	// The mouse over the rail takes the ring of keyboard focus away, as a press on it does.
	const pointed = (event: PointerEvent): void => {
		if (event.pointerType === 'mouse')
		{
			keyboardRing.value = false;
		}
	};
	// A finger is followed by the touch from its press to its release; hover belongs to the mouse and a pen.
	const hovers = (event: PointerEvent): boolean => event.pointerType !== 'touch' && !touch.touchActive();

	return {
		keyboardRing,
		handleTicksPointerDown: (event: PointerEvent): void => {
			keyboardRing.value = false;
			touch.handleTouchPointerDown(event);
		},
		handleTicksPointerEnter: (event: PointerEvent): void => {
			prefetchThumbs();
			if (hovers(event))
			{
				touch.release();
				pointed(event);
				probe.handleProbePointerEnter(event);
			}
		},
		handleTicksPointerMove: (event: PointerEvent): void => {
			if (!touch.handleTouchPointerMove(event) && hovers(event))
			{
				touch.release();
				pointed(event);
				probe.handleProbePointerMove(event);
			}
		},
		handleTicksPointerLeave: (event: PointerEvent): void => {
			if (hovers(event) && !touch.touchHeld.value)
			{
				probe.handleProbePointerLeave();
			}
		},
		handleTicksPointerUp: touch.handleTouchPointerUp,
		handleTicksPointerCancel: touch.handleTouchPointerCancel,
		handleTicksClick: (event: MouseEvent): void => {
			// With a modifier the link opens where the reader asked for it.
			if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
			{
				return;
			}

			event.preventDefault();
			// A link clicked without the pointer: Enter, or a screen reader following it.
			if (event.detail === 0)
			{
				const index = linkIndex(event.target);
				if (index >= 0)
				{
					links.navigate(index, true);
				}

				return;
			}

			if (!touch.handleTouchClick(event))
			{
				probe.handleProbeClick();
			}
		},
		...createFocusHandlers(probe, touch, links, (on: boolean): void => {
			keyboardRing.value = on;
		}, prefetchThumbs),
	};
}

type TocPreviewCard = {
	previewCard: Ref<{ $el: HTMLElement } | null>,
	previewIndex: Ref<number>,
	previewShown: ComputedRef<boolean>,
	previewMoving: Ref<boolean>,
	previewStyle: ComputedRef<Record<string, string>>,
	placePreview: () => void,
};

// The preview stays with the last hot tick while it fades out. Its title line stands on the tick, so the name does
// not move whatever the card holds; the rail still bounds the card.
function usePreviewCard(probe: TocProbe): TocPreviewCard
{
	const previewCard: Ref<{ $el: HTMLElement } | null> = ref(null);
	const previewIndex = ref(-1);
	const previewTop = ref(0);

	const placePreview = (): void => {
		const card = previewCard.value?.$el;
		const middle = probe.tickMiddle(previewIndex.value);
		if (!(card instanceof HTMLElement) || middle === null)
		{
			return;
		}

		const title = card.querySelector('.note-document-toc-preview__title');
		const anchor = title instanceof HTMLElement ? title.offsetTop + title.offsetHeight / 2 : card.offsetHeight / 2;
		const height = card.offsetHeight;
		previewTop.value = Math.max(0, Math.min(middle - anchor, probe.railHeight() - height));
	};

	watch(probe.hot, (hot: number) => {
		if (hot >= 0)
		{
			previewIndex.value = hot;
			void nextTick(placePreview);
		}
	});

	const previewShown = computed((): boolean => probe.hot.value >= 0);

	return {
		previewCard,
		previewIndex,
		previewShown,
		previewMoving: useTocArrival(previewShown),
		previewStyle: computed((): Record<string, string> => ({ '--note-toc-preview-top': `${previewTop.value}px` })),
		placePreview,
	};
}

type PreviewOf = (slug: string) => TocPreview | null;

// The pictures of the cards whose proportions are not known yet: of all the sections the first time, of the
// sections added since, by the reader or a collaborator, the next times. The previews are built a slice at a time,
// so a long document does not hold up the card under the pointer.
function useThumbPrefetch(items: () => TocItem[], previewOf: () => PreviewOf | null): () => void
{
	const visited: Set<string> = new Set();
	let visitedItems: TocItem[] | null = null;
	let timer: number | null = null;
	onBeforeUnmount(() => {
		if (timer !== null)
		{
			window.clearTimeout(timer);
		}

		cancelThumbPrefetch();
	});

	return (): void => {
		const preview = previewOf();
		const list = items();
		if (timer !== null || list === visitedItems || !preview)
		{
			return;
		}

		visitedItems = list;
		const slugs = list.map((item: TocItem) => item.slug).filter((slug: string) => !visited.has(slug));
		const visit = (from: number): void => {
			const until = performance.now() + THUMB_PREFETCH_SLICE;
			let index = from;
			const thumbs: Array<TocPreview['thumb']> = [];
			while (index < slugs.length && performance.now() < until)
			{
				visited.add(slugs[index]);
				thumbs.push(preview(slugs[index])?.thumb ?? null);
				index++;
			}

			prefetchThumbRatios(thumbs);
			timer = index < slugs.length ? window.setTimeout(() => visit(index), 0) : null;
		};
		timer = window.setTimeout(() => visit(0), 0);
	};
}

/**
 * The table of contents of a document: a rail of ticks at the edge of the scroll area, one per section, the ticks
 * themselves the way through, with the preview of the section under the pointer.
 * Fills the band its parent gives it; the chosen section goes out as `navigate`.
 */
export const DocumentToc = defineComponent({
	name: 'NoteDocumentToc',
	components: {
		DocumentTocPreview,
	},
	props: {
		items: {
			type: Array as PropType<TocItem[]>,
			required: true,
		},
		currentIndex: {
			type: Number,
			default: -1,
		},
		viewport: {
			type: Object as PropType<TocViewport | null>,
			default: null,
		},
		// The beginning of a section for the preview, by its slug.
		previewOf: {
			type: Function,
			default: null,
		},
	},
	emits: ['navigate'],
	setup(props, { emit })
	{
		const core = useTocCore(props);
		const boxes = {
			rail: ref(null),
			ticks: ref(null),
		};
		const navigate = (index: number, keyboard: boolean = false): void => {
			const item = props.items[index];
			if (item)
			{
				emit('navigate', item.slug, { focus: keyboard });
			}
		};
		const focusedIndex = ref(-1);
		const focusLink = (index: number): void => {
			const ticks = boxes.ticks.value as HTMLElement | null;
			const link = ticks ? ticks.querySelectorAll('.note-document-toc__link')[index] : null;
			if (link instanceof HTMLElement)
			{
				link.focus({ preventScroll: true });
			}
		};
		const probe = useTocProbe(boxes, {
			count: computed((): number => props.items.length),
			currentIndex: core.currentIndex,
			focusedIndex,
			navigate,
		});
		const previewCard = usePreviewCard(probe);
		const touch = useTocTouch(probe, {
			ticks: boxes.ticks,
			card: (): HTMLElement | null => previewCard.previewCard.value?.$el ?? null,
		}, navigate);
		useTocTickStates({
			ticks: boxes.ticks,
			entries: core.entries,
			probe,
			currentIndex: core.currentIndex,
			// The one link in the order of Tab: the focused one, else the section being read.
			tabStop: computed((): number => {
				if (focusedIndex.value >= 0)
				{
					return focusedIndex.value;
				}

				return Math.max(core.currentIndex.value, 0);
			}),
		});

		return {
			...core,
			...createTicksHandlers(
				probe,
				touch,
				{
					setFocused: (index: number): void => {
						focusedIndex.value = index;
					},
					focusLink,
					navigate,
				},
				useThumbPrefetch(() => props.items, () => props.previewOf as PreviewOf | null),
			),
			...boxes,
			...previewCard,
			touchHeld: touch.touchHeld,
			handleCardClick: (): void => touch.handleCardClick(previewCard.previewIndex.value),
			railLabel: Loc.getMessage('NOTE_UI_DOCUMENT_TOC_RAIL_ARIA') ?? '',
		};
	},
	// language=Vue
	template: `
		<div class="note-document-toc" :style="layoutStyle">
			<nav v-if="items.length > 0 && viewport" ref="rail" class="note-document-toc__rail" :aria-label="railLabel">
				<div class="note-document-toc__column">
					<ul
						ref="ticks"
						v-memo="[entries, keyboardRing]"
						class="note-document-toc__ticks"
						:class="{ '--keyboard': keyboardRing }"
						role="list"
						@pointerdown="handleTicksPointerDown"
						@pointerenter="handleTicksPointerEnter"
						@pointermove="handleTicksPointerMove"
						@pointerleave="handleTicksPointerLeave"
						@pointerup="handleTicksPointerUp"
						@pointercancel="handleTicksPointerCancel"
						@click="handleTicksClick"
						@keydown="handleTicksKeyDown"
						@focusin="handleTicksFocusIn"
						@focusout="handleTicksFocusOut"
					>
						<li
							v-for="(entry, index) in entries"
							:key="entry.slug"
							v-memo="[entry.slug, entry.text, index]"
							class="note-document-toc__tick"
							:data-toc-index="index"
						>
							<a
								class="note-document-toc__link"
								:href="'#' + entry.slug"
								:aria-label="entry.text"
								tabindex="-1"
								draggable="false"
							></a>
						</li>
					</ul>
				</div>
				<DocumentTocPreview
					ref="previewCard"
					:entries="entries"
					:index="previewIndex"
					:shown="previewShown"
					:class="{ '--moving': previewMoving, '--touch': touchHeld }"
					:preview-of="previewOf"
					:style="previewStyle"
					@rendered="placePreview"
					@click="handleCardClick"
				/>
			</nav>
		</div>
	`,
});
