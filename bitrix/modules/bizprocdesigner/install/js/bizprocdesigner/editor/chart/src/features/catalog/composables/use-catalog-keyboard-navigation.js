import { Event } from 'main.core';
import { FocusKeys, FocusMonitor, FocusNavigator, FocusZone } from 'ui.a11y';
import { nextTick, onMounted, onUnmounted, toValue, watch } from 'ui.vue3';

import { useCatalogStore } from '../../../entities/catalog';
import { focusProgrammatically, resolveScrollBehavior, revealInScrollArea } from '../../../shared/utils';

/**
 * The three views of the panel. Only one of them is on screen at a time - an open group covers the
 * list of groups with an opaque panel of its own - so the roving focus is rebuilt for each, and the
 * markup of every view names itself by `data-catalog-level`.
 */
export const CATALOG_LEVEL = {
	GROUPS: 'groups',
	GROUP_ITEMS: 'group-items',
	SEARCH_RESULTS: 'search-results',
};

// Keys the collapsed panel unfolds by. Home and End are in: they are bound to the zone as well, and
// a press the panel answers with nothing would leave the person unable to reach it at all.
const NAVIGATION_KEYS = new Set(['ArrowUp', 'ArrowDown', 'Home', 'End']);

// A level drawn as an opaque panel over the one below it - the content of an open group. Its markup
// stands inside the row of that group, so the container of the level below holds it.
const LEVEL_OVERLAY_SELECTOR = '[data-catalog-level-overlay]';

/**
 * Whether the element belongs to the level the zone is built for, and not to a panel drawn over it.
 * An open group leaves by a transition of 0.3s and stands in the markup until it is over, while the
 * list of groups under it is the visible level again from the first frame - and a vnode Vue has
 * unmounted is patched no more, so the panel on its way out cannot be told to step aside. Without
 * this, an arrow pressed within those 0.3s would take the focus into the group just left and onto
 * `<body>` once it is removed. Only an overlay nested in the container is left out: the level of an
 * open group is an overlay itself.
 */
function isOfOwnLevel(container: HTMLElement, element: HTMLElement): boolean
{
	const overlay = element.closest(LEVEL_OVERLAY_SELECTOR);

	return overlay === null || overlay === container || !container.contains(overlay);
}

/**
 * Whether the element is one the roving focus stops on. A level is a container and never one of
 * its own elements: the list of an open group carries `tabindex="-1"` to stay out of the Tab order
 * (see `CatalogGroup`), and the walker of the zone built on the overlay around it would take it for
 * a focusable element between the back button and the first item.
 */
function isElementOfLevel(container: HTMLElement, element: HTMLElement): boolean
{
	return !element.hasAttribute('data-catalog-level') && isOfOwnLevel(container, element);
}

/**
 * The container of the level on screen. `GROUP_ITEMS` is the one level drawn in an overlay, and for
 * the 0.3s a group leaves by the panel holds two of them: a query over the panel would answer with
 * the container of the group just left whenever the newly open one stands below it in the list, and
 * the focus would go into a panel about to be removed. So that level is the overlay of the group
 * that is open now - `openGroupId`, the group `level` was computed from. The overlay as a whole and
 * not the list inside it: the back button above the list belongs to the level too, and an empty
 * group has nothing but that button.
 */
export function getCatalogLevelContainer(
	panel: ?HTMLElement,
	level: string,
	openGroupId: ?string = null,
): ?HTMLElement
{
	if (level !== CATALOG_LEVEL.GROUP_ITEMS)
	{
		return panel?.querySelector(`[data-catalog-level="${level}"]`) ?? null;
	}

	if (openGroupId === null)
	{
		return null;
	}

	return panel?.querySelector(`[data-catalog-level-overlay="${CSS.escape(openGroupId)}"]`) ?? null;
}

// `tabbableOnly: false`, as in the zone itself: every element of a level carries `tabindex="-1"`
// and the one tabindex the roving focus hands out is the zone's own, so a level whose zone is not
// built yet - the panel has just unfolded - would otherwise answer with nothing at all.
function getFirstOf(container: ?HTMLElement): ?HTMLElement
{
	if (container === null)
	{
		return null;
	}

	return FocusNavigator.getFirst(container, { tabbableOnly: false, preventScroll: true });
}

/**
 * Where the keyboard enters a level: its first element. An open group is entered on its first
 * item rather than on the back button that stands above the items - the button is a step back, not
 * where a person opening the group is heading - and on that button only when the group is empty.
 */
export function getCatalogLevelEntry(
	panel: ?HTMLElement,
	level: string,
	openGroupId: ?string = null,
): ?HTMLElement
{
	const container = getCatalogLevelContainer(panel, level, openGroupId);
	if (container === null)
	{
		return null;
	}

	const items = level === CATALOG_LEVEL.GROUP_ITEMS
		? container.querySelector(`[data-catalog-level="${level}"]`)
		: null
	;

	return getFirstOf(items) ?? getFirstOf(container);
}

// The group `level` is computed from: the level of its content is looked up in the overlay of that
// group alone, and the zone of the level is rebuilt when the group changes.
function openGroupIdOf(catalogStore: { currentGroup: ?{ id: string } }): ?string
{
	return catalogStore.currentGroup?.id ?? null;
}

// Whether the level of the search results has its container. A query that finds nothing draws a
// label in its place (`SearchResultsLayout`) while the level stays the same, and the container the
// next query brings back is a new element: the zone of the old one would be left on a detached node
// and the level with no Tab stop at all.
function hasSearchResultsContainer(level: string, catalogStore: { searchResultsCount: number }): boolean
{
	return level === CATALOG_LEVEL.SEARCH_RESULTS && catalogStore.searchResultsCount > 0;
}

// Whether the catalog has its groups. The panel is mounted before they are fetched, and the level
// built on the empty list finds no entry to hold a Tab stop on while collapsed: once the groups
// arrive, every header carries `tabindex="-1"` and nothing else would build the level again.
function hasCatalogGroups(catalogStore: { groups: Array<Object> }): boolean
{
	return catalogStore.groups.length > 0;
}

/**
 * A fresh zone defaults its "current" element to the first of the level, not to the real DOM focus
 * the level may already hold - so only answer during the zone's own `activate()` (`activating`);
 * a focus later walking in from outside is already handled correctly by the zone itself, and
 * answering there too would just make it re-focus an already-focused element.
 */
function resolveFocusInStrategy(
	container: HTMLElement,
	activating: { current: boolean },
): (previousFocusedElement: Element) => HTMLElement | null
{
	const accept = (element: HTMLElement): boolean => isElementOfLevel(container, element);

	return (): HTMLElement | null => {
		if (!activating.current)
		{
			return null;
		}

		const active = FocusNavigator.getActiveElement();

		if (active !== null && container.contains(active) && accept(active))
		{
			return active;
		}

		return FocusNavigator.getFirst(container, { tabbableOnly: false, preventScroll: true, accept });
	};
}

// The roving focus over one level. The zone takes as current the element of the level the focus
// already stands on, if any (see `resolveFocusInStrategy()`).
function activateLevelZone(container: HTMLElement): FocusZone
{
	const activating = { current: true };
	const zone = new FocusZone(container, {
		bindKeys: FocusKeys.ArrowVertical | FocusKeys.HomeAndEnd,
		focusOutBehavior: 'stop',
		preventScroll: true,
		focusableElementFilter: (element: HTMLElement): boolean => isElementOfLevel(container, element),
		focusInStrategy: resolveFocusInStrategy(container, activating),
	});
	zone.activate();
	activating.current = false;

	return zone;
}

// The element of a level that scrolls: the level itself, or the list of an open group inside its
// overlay - the back button above that list stays where it is.
function getLevelScroller(container: HTMLElement): ?HTMLElement
{
	return container.hasAttribute('data-catalog-level')
		? container
		: container.querySelector('[data-catalog-level]')
	;
}

/**
 * Keeps the element the zone has just focused in sight. The zone focuses with `preventScroll`, so a
 * move past the edge of the list scrolls neither the page under the panel nor the list itself, and
 * the list is scrolled here alone. Home and a move onto an element above the list - the back button
 * of an open group - bring the list back to its start: the first entries stand under the heading of
 * the list, and revealing the element alone would leave them hidden.
 */
function followZoneFocus(container: HTMLElement): () => void
{
	function onKeyDown(event: KeyboardEvent): void
	{
		if (!event.defaultPrevented || !NAVIGATION_KEYS.has(event.key))
		{
			return;
		}

		const scroller = getLevelScroller(container);
		const active = FocusNavigator.getActiveElement();
		if (scroller === null || active === null || !container.contains(active))
		{
			return;
		}

		if (event.key === 'Home' || !scroller.contains(active))
		{
			scroller.scrollTo({ top: 0, behavior: resolveScrollBehavior() });

			return;
		}

		revealInScrollArea(active, scroller);
	}

	// Bound after the zone: its handler moves the focus first, on the same element.
	Event.bind(container, 'keydown', onKeyDown);

	return (): void => Event.unbind(container, 'keydown', onKeyDown);
}

export function focusFirstOfCatalogLevel(
	panel: ?HTMLElement,
	level: string,
	openGroupId: ?string = null,
): boolean
{
	return focusProgrammatically(getCatalogLevelEntry(panel, level, openGroupId));
}

// The container of a level carries `tabindex="-1"` only to stay out of the Tab order, and that
// makes it the target of a click on the empty space of the level: the focus would stand on the
// scroller, and the next key press would light the browser ring around the whole list. Such a
// click leaves the focus on the page, as a click on any area with nothing to focus does.
function isPointerFocusOnLevelContainer(event: FocusEvent): boolean
{
	return event.target instanceof HTMLElement
		&& event.target.hasAttribute('data-catalog-level')
		&& FocusMonitor.Instance.getLastInputModality() === 'pointer'
	;
}

/**
 * The one Tab stop of a collapsed level. The `tabindex="0"` of a level is the zone's own, and
 * there is no zone while the panel is collapsed: every element of the level is left with
 * `tabindex="-1"`, and the keyboard would pass the catalog by. The entry of the level takes the
 * stop, and the focus arriving there unfolds the panel (see `useKeyboardUnfolding()`). A level with
 * a stop of its own is left as it is: the back button of an open group is a native button.
 */
function useFoldedEntry(): { hold: (container: HTMLElement, getEntry: () => ?HTMLElement) => void, release: () => void }
{
	// The element a collapsed level keeps its Tab stop on, and the tabindex it had before.
	let foldedEntry: ?{ element: HTMLElement, tabIndex: ?string } = null;

	function hold(container: HTMLElement, getEntry: () => ?HTMLElement): void
	{
		const hasTabStop = FocusNavigator.getFirst(container, {
			tabbableOnly: true,
			accept: (element: HTMLElement): boolean => isElementOfLevel(container, element),
		}) !== null;

		const entry = hasTabStop ? null : getEntry();
		if (entry === null)
		{
			return;
		}

		foldedEntry = { element: entry, tabIndex: entry.getAttribute('tabindex') };
		entry.setAttribute('tabindex', '0');
	}

	// Given back before a zone is built on the level: the zone saves the tabindex it finds and puts
	// it back once it goes, and a saved "0" would outlive the collapse as a second stop.
	function release(): void
	{
		if (foldedEntry === null)
		{
			return;
		}

		const { element, tabIndex } = foldedEntry;
		if (tabIndex === null)
		{
			element.removeAttribute('tabindex');
		}
		else
		{
			element.setAttribute('tabindex', tabIndex);
		}

		foldedEntry = null;
	}

	return { hold, release };
}

/**
 * Unfolds the collapsed panel for the keyboard: the focus arriving into it or an arrow, Home or End
 * pressed there expands the panel and puts the focus on the entry of the visible level.
 */
function useKeyboardUnfolding({ getPanel, isExpanded, level, catalogStore }): void
{
	// The same unconditional unfolding Ctrl/Cmd+B does: a catalog that refused to open for the
	// keyboard would be unreachable by it altogether.
	function expandForKeyboard(): boolean
	{
		if (toValue(isExpanded))
		{
			return false;
		}

		// The zone of the unfolded level is built by the watch on `isExpanded`, whose post flush runs
		// before this tick.
		catalogStore.setExpandedCatalog(true);
		void nextTick(() => {
			focusFirstOfCatalogLevel(getPanel(), toValue(level), openGroupIdOf(catalogStore));
		});

		return true;
	}

	// The burger button is the collapsed panel's own affordance and works without expanding it: a
	// focus landing there is not a keyboard reaching for content it cannot see, whether a person
	// tabbed to it or the collapse itself just put the focus there (`followCatalogWithFocus()`) -
	// expanding on this landing would undo the very collapse that caused it.
	function onPanelFocusIn(event: FocusEvent): void
	{
		if (event.target instanceof HTMLElement && event.target.closest('.editor-chart-burger-btn') !== null)
		{
			return;
		}

		if (isPointerFocusOnLevelContainer(event))
		{
			event.target.blur();

			return;
		}

		expandForKeyboard();
	}

	function onPanelKeyDown(event: KeyboardEvent): void
	{
		if (!NAVIGATION_KEYS.has(event.key))
		{
			return;
		}

		if (expandForKeyboard())
		{
			event.preventDefault();
		}
	}

	onMounted(() => {
		const panel = getPanel();
		if (panel === null)
		{
			return;
		}

		Event.bind(panel, 'focusin', onPanelFocusIn);
		Event.bind(panel, 'keydown', onPanelKeyDown);
	});

	onUnmounted(() => {
		const panel = getPanel();
		if (panel === null)
		{
			return;
		}

		Event.unbind(panel, 'focusin', onPanelFocusIn);
		Event.unbind(panel, 'keydown', onPanelKeyDown);
	});
}

/**
 * Roving focus over the visible level of the catalog (WAI-ARIA composite). The zone owns the
 * vertical arrows, Home and End - it keeps the `tabindex` of the level itself, remembers where the
 * focus stood and calls `preventDefault()`, so the page under the panel does not scroll. Entering a
 * group and leaving it are not focus moves but a redraw of the panel, so those keys stay with the
 * widget.
 */
export function useCatalogKeyboardNavigation(options): void
{
	const { panelRef, isExpanded, level } = options;
	const catalogStore = useCatalogStore();
	const foldedEntry = useFoldedEntry();

	let zone = null;
	let stopFollowingFocus = null;

	function getPanel(): ?HTMLElement
	{
		return toValue(panelRef)?.$el ?? null;
	}

	function destroyZone(): void
	{
		stopFollowingFocus?.();
		stopFollowingFocus = null;
		zone?.deactivate();
		zone = null;
	}

	// A collapsed panel shows icons without their captions, so it gets no zone: the first press
	// unfolds it instead of moving a focus nobody can read.
	function rebuildZone(): void
	{
		destroyZone();
		foldedEntry.release();

		const container = getCatalogLevelContainer(getPanel(), toValue(level), openGroupIdOf(catalogStore));
		if (container === null)
		{
			return;
		}

		if (!toValue(isExpanded))
		{
			foldedEntry.hold(
				container,
				() => getCatalogLevelEntry(getPanel(), toValue(level), openGroupIdOf(catalogStore)),
			);

			return;
		}

		zone = activateLevelZone(container);
		stopFollowingFocus = followZoneFocus(container);
	}

	useKeyboardUnfolding({ getPanel, isExpanded, level, catalogStore });

	// The zone counts the elements of the level by the DOM, and the level changes by a redraw: the
	// open group and the list it covers both stand in the markup for a frame of the transition. The
	// open group is watched along with the level, since a zone bound to the container of another
	// group is as stale as one bound to a level that is gone. The zone is rebuilt right after the
	// redraw, before the widget moves the focus into the new level on the next tick: a zone built
	// after that would hand its tabindex to the first element of the level - the back button of an
	// open group - while the focus stands on the first item, and the next arrow would start from the
	// button. The search results are watched for their container: it comes and goes within the level.
	// The groups are watched for their arrival: the panel is drawn before they are fetched.
	// A change of the results inside the container is the zone's own business: it follows the DOM of
	// its container, and a collapsed panel, which has no zone, takes no query either.
	watch(
		[
			() => toValue(level),
			() => toValue(isExpanded),
			() => openGroupIdOf(catalogStore),
			() => hasSearchResultsContainer(toValue(level), catalogStore),
			() => hasCatalogGroups(catalogStore),
		],
		rebuildZone,
		{ flush: 'post' },
	);

	onMounted(() => {
		void nextTick(rebuildZone);
	});

	onUnmounted(() => {
		destroyZone();
		foldedEntry.release();
	});
}
