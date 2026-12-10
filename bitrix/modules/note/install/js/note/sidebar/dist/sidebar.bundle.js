/* eslint-disable */
this.BX = this.BX || {};
this.BX.Note = this.BX.Note || {};
(function (exports, main_core, main_date, ui_vue3, ui_iconSet_api_vue, ui_iconSet_outline, ui_iconSet_solid, ui_a11y, note_analytics, note_ui_actionMenu, note_ui_loader, ui_system_tooltip, note_ui_mobileBridge, main_sidepanel, note_permissions, note_ui_notify, ui_notification, ui_vue3_components_button, ui_cnt, note_ui_themeContext, note_ui_documentHistory, main_core_events, note_client, note_core, note_ui_collectionPicker, pull_client, ui_buttons, ui_dialogs_messagebox, ui_system_dialog, ui_system_checkbox) {
	'use strict';

	// The step of a level is the token --ui-space-inline-xs (8px), the step of the chevrons in tree-node.js.
	// It is kept here and not imported: tree-node.js imports this loader.
	const INDENT_STEP$1 = 8;
	const SidebarLoader = {
		name: 'SidebarLoader',
		components: {
			Loader: note_ui_loader.Loader
		},
		props: {
			level: {
				type: Number,
				default: 0
			},
			// A loader standing among the items of a tree is an item of it, at the level of the rows it waits for.
			treeLevel: {
				type: Number,
				default: null
			}
		},
		computed: {
			indentStyle() {
				const normalized = Number.isFinite(Number(this.level)) ? Math.max(Number(this.level), 0) : 0;
				const padding = 16 + normalized * INDENT_STEP$1;
				return {
					paddingLeft: `${padding}px`
				};
			},
			treeItemAttrs() {
				if (!Number.isFinite(this.treeLevel)) {
					return {};
				}
				return {
					role: 'treeitem',
					'aria-level': this.treeLevel
				};
			}
		},
		template: `
		<div class="sidebar-loader" :style="indentStyle" v-bind="treeItemAttrs">
			<Loader />
		</div>
	`
	};

	const TRAVEL_MS = 120;
	// How long the rows are given to appear in their new places before the travel is called off.
	const TRAVEL_FRAMES = 6;

	// The panel is marked while a section's share is moving, and the stylesheet transitions the share only
	// while it is. A drop is a share change with no transition of its own - the branch it left and the branch
	// it joined are not the same height - so the window is opened by hand around it. Same name the section
	// transition uses (ExpandTransition), one panel to a page.
	// Transformed rows extend the scrollable overflow, so the scrollbar is hidden while they move.
	const TRAVELING_CLASS = 'is-row-traveling';
	const PANEL_ANIMATING_CLASS$1 = 'is-section-animating';
	const BRANCH_ANIMATING_CLASS = 'is-expand-animating';
	const MOTION_MS = 320;
	let motionTimer = 0;

	/**
	 * Whether the page asked for less motion. Then every transition of the panel is given its end state and
	 * none of the time in between - the same styles, the same clean-up, no travel.
	 */
	function prefersReducedMotion() {
		return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	}
	function markSectionMotion(root, ms = MOTION_MS) {
		if (!(root instanceof HTMLElement)) {
			return;
		}
		const panel = root.classList.contains('sidebar-sections') ? root : root.querySelector('.sidebar-sections');
		if (!(panel instanceof HTMLElement)) {
			return;
		}
		panel.classList.add(PANEL_ANIMATING_CLASS$1);
		// In force before the share it is to carry changes, or the change lands in one step.
		void panel.offsetHeight;
		clearTimeout(motionTimer);
		motionTimer = setTimeout(() => {
			motionTimer = 0;
			// A section of the panel may still be opening on its own account, and that motion owns the mark.
			if (!panel.querySelector(`.${BRANCH_ANIMATING_CLASS}`)) {
				panel.classList.remove(PANEL_ANIMATING_CLASS$1);
			}
		}, ms);
	}

	// What a drop moves is never one row. The dragged row is destroyed with the branch it left and created
	// inside the branch it joined - the move transition of a group only reaches rows that stayed in it, so
	// that row jumped from one place to the other - and every row below the place it vacated moves up by a
	// row, which no transition covers either: the gap simply closed in a single frame.
	//
	// So the list is measured before the move and its rows are sent from where they were afterwards: the
	// dragged row travels to its new level while the rows around it close the gap, all over the same 120ms.
	//
	// Held apart from the drag service on purpose: what it needs is where the rows are on screen, which is
	// known here and nowhere in the store.
	function captureRowTravel(docId) {
		if (typeof document === 'undefined') {
			return null;
		}
		const id = Number(docId);
		if (!Number.isFinite(id) || id <= 0) {
			return null;
		}

		// By id, not by the drag-source mark: releasing the pointer ends the drag, and the mark is gone from
		// the row before the move it started is through.
		const source = document.querySelector(`.sidebar .tree-row[data-doc-id="${id}"]`);
		if (!(source instanceof HTMLElement)) {
			return null;
		}
		const area = source.closest('.tree-scroll');
		const before = captureRows(area);
		return {
			play() {
				// After the render, still inside the frame that carries it: the store is patched by the time
				// this is called, the DOM is not, and the render is queued as a microtask ahead of this one.
				// A frame later would be a frame the rows spend at their new places before the travel starts,
				// which reads as a flicker. If the render has not landed after all, the retries below wait for
				// it frame by frame.
				void Promise.resolve().then(() => {
					playTravel(area, id, before, TRAVEL_FRAMES);
				});
			}
		};
	}

	// The same from the other end: a row created has nowhere on screen to come from, but every row under the
	// place it takes has a row of height to give up, and that was a step of exactly one row in a single frame.
	// The rows below travel down and the new one is faded in over the same 120ms.
	function captureRowArrival(parentId) {
		if (typeof document === 'undefined') {
			return null;
		}
		const parent = Number(parentId);
		const area = Number.isFinite(parent) && parent > 0 ? document.querySelector(`.sidebar .tree-row[data-doc-id="${parent}"]`)?.closest('.tree-scroll') : document.querySelector('.sidebar .tree-scroll--collections');
		if (!(area instanceof HTMLElement)) {
			return null;
		}
		const before = captureRows(area);
		return {
			play() {
				void Promise.resolve().then(() => {
					playTravel(area, null, before, TRAVEL_FRAMES);
				});
			}
		};
	}

	// Every row the drop moves, and not only the documents: a list holds the rows of its knowledge bases too,
	// and those stand below the documents of the base above them. Left out of the measurement they were left
	// out of the travel as well - the documents glided to their new places while every base under them stepped
	// a row in a single frame.
	const TRAVELLING_ROWS = '.tree-row[data-doc-id], .collection-row[data-collection-id]';

	// Identity across the two kinds, so a document and a knowledge base of the same number are not one row.
	function rowKey$1(row) {
		return row.dataset.docId ? `док:${row.dataset.docId}` : `база:${row.dataset.collectionId}`;
	}
	function captureRows(area) {
		const scope = area instanceof HTMLElement ? area : document;
		const before = new Map();
		for (const row of scope.querySelectorAll(TRAVELLING_ROWS)) {
			if (!(row instanceof HTMLElement) || before.has(rowKey$1(row))) {
				continue;
			}
			const rect = row.getBoundingClientRect();
			before.set(rowKey$1(row), {
				top: rect.top,
				left: rect.left,
				indent: indentOf(row)
			});
		}
		return before;
	}

	// The level a row is drawn at, in pixels. It is a spacer standing at the head of the row and not padding
	// on the row itself (see .tree-row__indent), so a row that only changed level has exactly the same box as
	// before and the travel below would find nothing to carry.
	function indentOf(row) {
		const spacer = row.querySelector('.tree-row__indent');
		return spacer instanceof HTMLElement ? spacer.getBoundingClientRect().width : null;
	}
	function playTravel(area, id, before, framesLeft) {
		// Nothing is sent anywhere when less motion is asked for: the rows are simply where the store put
		// them, which is where this would have carried them anyway. Left before anything is touched, so
		// there is no inline style and no hidden row to hand back.
		if (prefersReducedMotion()) {
			return;
		}
		const scope = area instanceof HTMLElement && area.isConnected ? area : document;
		// A row that was dragged: its old place is the one the travel starts from. Nothing dragged (a row
		// created) leaves this empty, and then the only motion is the rows around it making room.
		const from = id === null ? null : before.get(`док:${id}`);
		if (id !== null && !from) {
			return;
		}

		// Both places at once, for a frame or two: the row is in the branch it joined from the moment the
		// store is patched, and it leaves the one it came from when that branch is reloaded.
		const copies = [];
		for (const row of from === null ? [] : scope.querySelectorAll(`.tree-row[data-doc-id="${id}"]`)) {
			if (!(row instanceof HTMLElement)) {
				continue;
			}
			const rect = row.getBoundingClientRect();
			copies.push({
				row,
				indent: indentOf(row),
				distance: Math.abs(from.left - rect.left) + Math.abs(from.top - rect.top)
			});
		}

		// The level tells them apart before distance does. A row that changed level is drawn at its new indent
		// in the branch it joined, while the copy left behind is still drawn by the branch it came from, at the
		// indent it had - and distance would have picked the wrong one of the two: a row dropped one level down
		// right where it already stood does not move at all, while the copy behind it is pushed a row down by
		// the arrival and so looks like the one that travelled.
		const levelled = copies.filter(copy => typeof copy.indent === 'number' && typeof from?.indent === 'number' && Math.abs(copy.indent - from.indent) >= 1);
		let target = null;
		let travelled = 0;
		let stale = null;
		if (levelled.length === 1) {
			target = levelled[0].row;
			travelled = Math.max(levelled[0].distance, Math.abs(levelled[0].indent - from.indent));
			stale = copies.find(copy => copy.row !== target)?.row ?? null;
		} else {
			// Same level on both sides, so the one that travelled is the one that is NOT where the drag started.
			let staleDistance = Number.POSITIVE_INFINITY;
			for (const copy of copies) {
				if (copy.distance > travelled) {
					target = copy.row;
					travelled = copy.distance;
				}
				if (copy.distance < staleDistance) {
					stale = copy.row;
					staleDistance = copy.distance;
				}
			}
		}

		// A row dropped into a branch that is closed is not on screen at all afterwards, and there is nothing
		// to send anywhere - but the rows below the place it left still have a row of height to climb, and
		// that is the motion this is here for.
		if (travelled < 1) {
			target = null;
			stale = null;
		}

		// The copy left behind goes out of the flow before anything is measured: it holds a row of height the
		// list is about to lose, so measured against it every row below stands a row lower than where it ends
		// up. The travel would start off by the height of a row in the wrong direction and correct itself the
		// moment the copy went away - which is the jump this is here to remove.
		const staleHost = stale !== null && stale !== target ? stale.closest('li') ?? stale : null;
		if (staleHost instanceof HTMLElement) {
			staleHost.style.display = 'none';
		}
		const limit = scope === document ? window.innerHeight : scope.clientHeight;
		const moved = [];
		const arrived = [];
		const levelChanged = [];
		// Every row is measured before any of them is sent back: a style written between two reads made each
		// read lay the whole tree out again, once per row of a branch that changed its level.
		const sent = [];
		for (const row of scope.querySelectorAll(TRAVELLING_ROWS)) {
			if (!(row instanceof HTMLElement)) {
				continue;
			}
			const previous = row === target ? from : before.get(rowKey$1(row));
			if (!previous) {
				// A row that was not on screen a moment ago and has nowhere to travel from. One of them is the
				// row just created, and it is faded in while the rows around it make room; a whole branch that
				// opened at the same time is its own transition's business, so only single arrivals are faded.
				arrived.push(row);
				continue;
			}

			// A row that stayed inside its branch may already be travelling: its group measures the move and
			// plays it back on the row's list item. Sending it a second time would double the distance.
			const host = row.closest('li') ?? row;
			if (getComputedStyle(host).transform !== 'none') {
				continue;
			}

			// The level, before the box: a row can change one without the other. Dropped under the row above it,
			// a row keeps its place to the pixel and the whole of the change is 20px of indent - so with nothing
			// else moving on screen, this is the only thing there is to see. Sent from the indent it had, it
			// slides under its new parent over the same time a row takes to travel.
			const spacer = row.querySelector('.tree-row__indent');
			const indent = spacer instanceof HTMLElement ? spacer.getBoundingClientRect().width : null;
			const isLevelChanged = spacer instanceof HTMLElement && typeof indent === 'number' && typeof previous.indent === 'number' && Math.abs(previous.indent - indent) >= 1;
			const rect = row.getBoundingClientRect();
			const dx = previous.left - rect.left;
			const dy = previous.top - rect.top;
			const isStill = Math.abs(dx) < 1 && Math.abs(dy) < 1;
			// Where a row came from off screen - a branch that had to be scrolled to, a section of its own -
			// there is no travel to show, only a row flying in from beyond the edge.
			const isOffScreen = Math.abs(dx) > limit || Math.abs(dy) > limit;
			sent.push({
				row,
				level: isLevelChanged ? {
					spacer,
					from: previous.indent,
					to: indent
				} : null,
				offset: isStill || isOffScreen ? null : {
					dx,
					dy
				}
			});
		}
		for (const {
			row,
			level,
			offset
		} of sent) {
			if (level !== null) {
				level.spacer.style.transition = 'none';
				level.spacer.style.width = `${level.from}px`;
				levelChanged.push({
					spacer: level.spacer,
					to: level.to
				});
			}
			if (offset !== null) {
				row.style.transition = 'none';
				row.style.transform = `translate(${offset.dx}px, ${offset.dy}px)`;
				moved.push(row);
			}
		}

		// A level changed with no row moving anywhere is motion too, and the only motion this drop has.
		if (moved.length === 0 && levelChanged.length === 0) {
			if (staleHost instanceof HTMLElement) {
				staleHost.style.display = '';
			}

			// Nothing has moved yet - the render is still to come. Given up on after a few frames: a drop that
			// changes nothing (the row put back where it was) has nothing to animate either.
			if (framesLeft > 0) {
				requestAnimationFrame(() => {
					playTravel(area, id, before, framesLeft - 1);
				});
			}
			return;
		}

		// A single row appearing among rows that are making room for it: it has no place to come from, so it
		// is faded in over the length of their travel. More than one at a time is a branch that opened, and
		// that is animated as a branch, not row by row.
		const faded = arrived.length === 1 ? arrived : [];
		for (const row of faded) {
			row.style.transition = 'none';
			row.style.opacity = '0';
		}
		if (scope instanceof HTMLElement) {
			scope.classList.add(TRAVELING_CLASS);
		}

		// One reflow for the whole list, so every row starts from where it was with no transition in force.
		void scope.offsetHeight;
		for (const row of moved) {
			row.style.transition = `transform ${TRAVEL_MS}ms ease-out`;
			row.style.transform = 'translate(0, 0)';
		}
		for (const row of faded) {
			row.style.transition = `opacity ${TRAVEL_MS}ms ease-out`;
			row.style.opacity = '1';
		}
		for (const {
			spacer,
			to
		} of levelChanged) {
			spacer.style.transition = `width ${TRAVEL_MS}ms ease-out`;
			spacer.style.width = `${to}px`;
		}

		// Whatever is moving carries the clean-up. A drop that only changed a level has no row travelling to
		// wait for, and then the indent that is sliding is what tells the motion is over.
		const anchor = target instanceof HTMLElement && moved.includes(target) ? target : moved[0] ?? levelChanged[0].spacer;
		const anchorProperty = moved.length > 0 ? 'transform' : 'width';
		let timer = 0;
		const finish = () => {
			clearTimeout(timer);
			anchor.removeEventListener('transitionend', onEnd);
			for (const row of moved) {
				row.style.transition = '';
				row.style.transform = '';
			}
			for (const row of faded) {
				row.style.transition = '';
				row.style.opacity = '';
			}
			for (const {
				spacer
			} of levelChanged) {
				spacer.style.transition = '';
				spacer.style.width = '';
			}
			if (scope instanceof HTMLElement) {
				scope.classList.remove(TRAVELING_CLASS);
			}

			// Handed back to whoever owns it: by now the branch it was in has been reloaded without it, and
			// if it is still there it is a row that belongs in the list.
			if (staleHost instanceof HTMLElement) {
				staleHost.style.display = '';
			}
		};
		const onEnd = event => {
			if (event.target === anchor && event.propertyName === anchorProperty) {
				finish();
			}
		};
		anchor.addEventListener('transitionend', onEnd);
		// Rows that never get their transition - a tab in the background, a row re-rendered mid-flight -
		// would keep an inline transform for good.
		timer = setTimeout(finish, TRAVEL_MS + 80);
	}

	// Height + fade expand/collapse transition for a single v-if child.
	//
	// Behavior:
	//   - Normal mount: animates 0 -> the height the open element actually renders at, fading in.
	//   - Normal unmount: animates that rendered height -> 0, fading out.
	//   - `loading=true` at mount: skips the entrance and waits for `loading` to
	//     flip to false, then animates the captured loader height → real content
	//     height (no opacity fade — the loader was already fully visible).
	//   - Empty content (measures 0 high) at mount or leave: no animation.
	//
	// Rendered height, never scrollHeight: every section this wraps scrolls inside itself and is capped
	// (max-height, flex-shrink), so scrollHeight is the height of the CONTENT and can be several times the
	// height on screen. Animating to it overshoots the visible box - the growth ends in a snap and the
	// collapse spends most of its duration above the fold, which reads as lag rather than as motion.

	const DURATION_MS = 275;
	const EASING = 'cubic-bezier(0.4, 0, 0.2, 1)';

	// Safety net in case `transitionend` is swallowed (display:none, detached
	// element mid-flight, browser quirks). Slightly longer than DURATION_MS.
	const FALLBACK_MS = DURATION_MS + 100;

	// Length of every motion below, and zero where less motion was asked for: the end state is the same one,
	// reached at once. The waits are short-circuited along with it - a zero-length transition fires no
	// `transitionend`, and nothing may be left holding an inline style.
	function durationMs() {
		return prefersReducedMotion() ? 0 : DURATION_MS;
	}

	// Marks a box whose height is animating; the share pass keeps such a section at its pre-motion share.
	const ANIMATING_CLASS = 'is-expand-animating';

	// Marks the box on its way out for the sidebar's share pass: what a section on its way out occupies is
	// the height it is at, not the rows it still holds. Counted by its rows, it kept a full share of the
	// panel for the whole animation and gave it up in one step at the end - the sections staying behind grew
	// into the freed room abruptly instead of following it down.
	const LEAVING_ATTRIBUTE = 'expandLeaving';

	// Cropping the box to the height being animated, without turning it into a scroll container. That
	// distinction is the whole point: `overflow: hidden` makes one, and a sticky element then holds to the
	// edge of THAT box instead of the list's visible edge - so the controls of a row wider than the panel
	// spent the animation off screen and snapped into place the moment the style was cleared. `clip` crops
	// the same way and creates no scrollport. Only the height moves here, so the horizontal axis is left
	// alone - which `clip` allows and `hidden` does not (it would force the other axis to scroll).
	function clipToBox(el) {
		el.style.overflowX = 'visible';
		el.style.overflowY = 'clip';
	}
	function releaseBox(el) {
		el.style.overflowX = '';
		el.style.overflowY = '';
	}

	// A section or a branch fades under a veil of the panel's background, never by an opacity of its own. iOS
	// Safari draws the content of a box that forms a stacking context of its own a fraction of a pixel off from
	// where it draws it in the flow of the panel, and an opacity below 1 makes one: whatever was faded by its own
	// opacity stood a pixel or two aside for the whole motion, stepping into place as an opening ended and out of
	// it as a closing began. The veil is an empty box laid over the rows: it fades, the rows never do, and the box
	// it lies in must not be made a stacking context either - see .is-expand-veiled.
	const VEIL_CLASS = 'is-expand-veiled';
	const VEIL_PROPERTY = '--note-expand-veil';
	const VEIL_DURATION_PROPERTY = '--note-expand-veil-duration';
	function veil(el, opacity) {
		el.classList.add(VEIL_CLASS);
		el.style.setProperty(VEIL_DURATION_PROPERTY, `${durationMs()}ms`);
		el.style.setProperty(VEIL_PROPERTY, opacity);
	}
	function releaseVeil(el) {
		el.classList.remove(VEIL_CLASS);
		el.style.removeProperty(VEIL_DURATION_PROPERTY);
		el.style.removeProperty(VEIL_PROPERTY);
	}

	// A section of the panel, as opposed to a branch inside one of its lists. Both are opened by this
	// transition and the difference decides when the panel's shares may be recounted: a section changes
	// them by appearing, a branch only by the content it adds to the section it lives in.
	function isSection(el) {
		return el instanceof HTMLElement && el.classList.contains('collection-list');
	}

	// Same on the panel holding the sections, for the length of any section's motion: that is when the shares
	// of the sections standing still glide to the ones the motion ends at, and outside it a share applies at
	// once. Carried by a class rather than by `:has()` on the panel - the baseline this module builds against
	// is older than that selector.
	const PANEL_ANIMATING_CLASS = 'is-section-animating';

	// Remembered while the section is in the panel: a section closing is out of the DOM by the time the
	// transition is done with it, and the panel it hung under is no longer reachable from it.
	const panels = new WeakMap();
	function markPanel(el, animating) {
		const panel = el.closest?.('.sidebar-sections') ?? panels.get(el);
		if (!(panel instanceof HTMLElement)) {
			return;
		}
		if (animating) {
			panels.set(el, panel);
			panel.classList.add(PANEL_ANIMATING_CLASS);
		} else if (!panel.querySelector(`.${ANIMATING_CLASS}`)) {
			panel.classList.remove(PANEL_ANIMATING_CLASS);
		}
	}

	// The property the sidebar's measure pass publishes a section's share of the panel in. It is also how a
	// section is moved: the pass writes the shares of every section at once - the one opening, the one closing,
	// the ones standing still - and one transition of the same length carries all of them there. Kept as two
	// motions, a height animated here and the shares transitioned by the stylesheet, they could not be held in
	// step: they were started by different events, and on the frames in between their sum was not the height of
	// the panel, which is a scrollbar appearing and going away again.
	const SHARE_PROPERTY = '--note-section-floor';
	const pending = new WeakMap();
	function cancelPending(el) {
		const state = pending.get(el);
		if (!state) {
			return;
		}
		el.removeEventListener('transitionend', state.onEnd);
		clearTimeout(state.timer);
		pending.delete(el);
	}
	function clearInlineStyles(el) {
		el.classList.remove(ANIMATING_CLASS);
		markPanel(el, false);
		delete el.dataset[LEAVING_ATTRIBUTE];
		el.style.transition = '';
		el.style.height = '';
		el.style.minHeight = '';
		el.style.flexShrink = '';
		releaseBox(el);
		releaseVeil(el);
	}

	// The height the element would settle at if it were simply open: respects the max-height cap and the
	// min-height floors the short-panel rules apply, so it is the end of the motion the user sees.
	function measureOpenHeight(el) {
		const previous = {
			transition: el.style.transition,
			height: el.style.height,
			minHeight: el.style.minHeight,
			overflowX: el.style.overflowX,
			overflowY: el.style.overflowY
		};
		el.style.transition = 'none';
		el.style.minHeight = '';
		el.style.height = 'auto';
		clipToBox(el);
		const height = el.offsetHeight;
		el.style.transition = previous.transition;
		el.style.height = previous.height;
		el.style.minHeight = previous.minHeight;
		el.style.overflowX = previous.overflowX;
		el.style.overflowY = previous.overflowY;
		return height;
	}

	// Waits out the motion the published share started. Same safety net as the height animation below: a
	// `transitionend` can be swallowed, and a section left half-open would never be unmounted.
	function awaitShare(el, done) {
		// The share is already published and the box already at it: there is nothing left to wait for.
		if (prefersReducedMotion()) {
			done();
			return;
		}
		const finish = () => {
			cancelPending(el);
			done();
		};
		const onEnd = event => {
			if (event.target === el && event.propertyName === 'height') {
				finish();
			}
		};
		el.addEventListener('transitionend', onEnd);
		const timer = setTimeout(finish, FALLBACK_MS);
		pending.set(el, {
			onEnd,
			timer
		});
	}
	function animateHeight(el, {
		from,
		to,
		fade,
		done
	}) {
		cancelPending(el);
		el.classList.add(ANIMATING_CLASS);
		markPanel(el, true);
		if (from === to || prefersReducedMotion()) {
			done();
			return;
		}
		const opening = to > from;
		clipToBox(el);
		el.style.transition = '';
		// The floors of the short-panel rules would clamp the small end of the motion and turn the first
		// (or last) frames into a jump; they belong to the settled layout, not to the animation.
		el.style.minHeight = '0px';
		// With the floor gone the flex layout was free to shrink the box below the height being animated -
		// and it did, sharing the shortfall with the section next to it, so the motion ended a long way short
		// of where it belonged and the floor coming back at the end covered the rest in one step. For the
		// length of the motion the height on this box is the height it gets; the sections around it give way,
		// which is what they do when it is open anyway.
		el.style.flexShrink = '0';
		el.style.height = `${from}px`;
		if (fade) {
			veil(el, opening ? '1' : '0');
		}

		// Commit the starting frame before applying target values.
		void el.offsetHeight;
		el.style.transition = `height ${durationMs()}ms ${EASING}`;
		el.style.height = `${to}px`;
		if (fade) {
			el.style.setProperty(VEIL_PROPERTY, opening ? '0' : '1');
		}
		const finish = () => {
			cancelPending(el);
			done();
		};
		const onEnd = event => {
			if (event.target === el && event.propertyName === 'height') {
				finish();
			}
		};
		el.addEventListener('transitionend', onEnd);
		const timer = setTimeout(finish, FALLBACK_MS);
		pending.set(el, {
			onEnd,
			timer
		});
	}
	const ExpandTransition = {
		name: 'ExpandTransition',
		props: {
			loading: {
				type: Boolean,
				default: false
			}
		},
		inject: {
			// The share of the panel this section settles at. Published by the sidebar's measure pass, which
			// this asks to run before every measurement: the share depends on which sections are open, and
			// this transition is what opens and closes them.
			noteRefreshSectionFloors: {
				default: null
			},
			// Whether the panel of sections is being drawn anew (the collapsed rail giving way to it). Then a
			// section is not opening - it was left open - and there is nothing here to animate.
			noteSectionsAppearing: {
				default: null
			},
			// Whether a batch of branches is being laid in. A branch of it is simply there: no motion, no
			// measurement, and the panel is measured once for the whole batch by whoever laid it in.
			noteMotionSuspended: {
				default: null
			}
		},
		data() {
			// Plain non-reactive container — we need identity stability for the
			// DOM ref and the in-flight flag, not change tracking.
			return {
				refs: ui_vue3.markRaw({
					el: null,
					transitioning: false
				})
			};
		},
		methods: {
			onBeforeEnter(el) {
				this.refs.el = el;
				this.refs.transitioning = true;
				if (this.loading || this.appearsWithPanel() || this.appearsWithBatch()) {
					return;
				}
				if (isSection(el)) {
					el.classList.add(ANIMATING_CLASS);
					el.style.transition = `height ${durationMs()}ms ${EASING}`;
					el.style.setProperty(SHARE_PROPERTY, '0px');
					veil(el, '1');
					return;
				}
				clipToBox(el);
				el.style.height = '0px';
				veil(el, '1');
			},
			// A section drawn together with the panel around it: it was open before the panel was collapsed and
			// it is open now, so nothing here is a change of state. Answered for sections only - a branch
			// inside a list is opened by a press and that press is answered wherever the panel came from.
			appearsWithPanel() {
				return isSection(this.refs.el) && this.noteSectionsAppearing?.() === true;
			},
			appearsWithBatch() {
				return !isSection(this.refs.el) && this.noteMotionSuspended?.() === true;
			},
			onEnter(el, done) {
				// No mark on the panel and no inline styles left behind: the section is simply there, at the
				// share the panel's own pass gives it in this same tick.
				if (this.appearsWithPanel() || this.appearsWithBatch()) {
					done();
					return;
				}
				if (this.loading) {
					// The loader is not animated - the motion worth showing here is the one the rows make when they
					// replace it - but it stands at its own height from the frame it appears, and the list under it
					// stepped that height in one frame. Marked after `done()`, because the after-enter hook runs
					// inside it and hands the panel's mark straight back; and marked before the share is published,
					// so the section carries everything below it there instead of dropping it.
					done();
					markSectionMotion(document.querySelector('.sidebar'));
					this.noteRefreshSectionFloors?.();
					return;
				}
				if (isSection(el)) {
					// Marked here and not a hook earlier: before-enter runs while the element is still out of the
					// document, where the panel it belongs to cannot be reached - and without the mark the sections
					// standing still took the room this one is about to fill in one step instead of giving way.
					markPanel(el, true);
					// The zero frame has to be on the books before the share replaces it, or there is nothing
					// for the transition to start from and the section is simply there.
					void el.offsetHeight;
					this.noteRefreshSectionFloors?.();
					el.style.setProperty(VEIL_PROPERTY, '0');
					awaitShare(el, done);
					return;
				}
				// A branch opens inside a list, and what it adds the list has to make room for - as the branch
				// takes it, not once it is done. So the pass is told the growth in advance and the section is set
				// off towards the height it ends at over the same time, by the same easing, as the branch itself.
				const target = measureOpenHeight(el);
				const section = el.closest('.collection-list');
				markPanel(el, true);
				// The frame the section starts from has to be on the books with the transition already in force,
				// or the share published next lands in one step: a style change and the rule that would carry it
				// arriving together leave nothing to transition from.
				void section?.offsetHeight;
				this.noteRefreshSectionFloors?.({
					section,
					growth: target
				});
				animateHeight(el, {
					from: 0,
					to: target,
					fade: true,
					done
				});
			},
			onAfterEnter(el) {
				clearInlineStyles(el);
				this.refs.transitioning = false;
				if (this.appearsWithBatch()) {
					return;
				}
				// Now that the element stands at its settled height: a branch that opened inside a list added
				// to what the list holds, and the shares of the panel are counted from exactly that.
				this.noteRefreshSectionFloors?.();
			},
			onEnterCancelled(el) {
				cancelPending(el);
				clearInlineStyles(el);
				this.refs.el = null;
				this.refs.transitioning = false;
			},
			onBeforeLeave() {
				this.refs.transitioning = true;
			},
			onLeave(el, done) {
				el.dataset[LEAVING_ATTRIBUTE] = '1';
				if (isSection(el)) {
					markPanel(el, true);
					el.classList.add(ANIMATING_CLASS);
					el.style.transition = `height ${durationMs()}ms ${EASING}`;
					veil(el, '0');
					// Its own height, from the share it still holds, is the frame the motion starts at; the pass
					// then hands its room to the sections staying behind, which set off at the same moment.
					void el.offsetHeight;
					this.noteRefreshSectionFloors?.();
					el.style.setProperty(SHARE_PROPERTY, '0px');
					el.style.setProperty(VEIL_PROPERTY, '1');
					awaitShare(el, done);
					return;
				}
				const from = el.offsetHeight;
				const section = el.closest('.collection-list');
				markPanel(el, true);
				void section?.offsetHeight;
				this.noteRefreshSectionFloors?.({
					section,
					growth: -from
				});
				animateHeight(el, {
					from,
					to: 0,
					fade: true,
					done
				});
			},
			onAfterLeave(el) {
				clearInlineStyles(el);
				this.refs.el = null;
				this.refs.transitioning = false;
				this.noteRefreshSectionFloors?.();
			},
			onLeaveCancelled(el) {
				cancelPending(el);
				clearInlineStyles(el);
				this.refs.transitioning = false;
			}
		},
		watch: {
			loading(next, prev) {
				// Only react to true → false while the element is mounted and idle.
				if (!prev || next || this.refs.transitioning) {
					return;
				}
				const el = this.refs.el;
				if (!el || !el.isConnected) {
					return;
				}
				const start = el.offsetHeight;
				// Lock the current height so Vue's content swap doesn't flash.
				el.classList.add(ANIMATING_CLASS);
				clipToBox(el);
				el.style.height = `${start}px`;
				this.$nextTick(() => {
					if (!el.isConnected) {
						clearInlineStyles(el);
						return;
					}
					markPanel(el, true);
					if (isSection(el)) {
						// The loader gave way to the rows, and what the section holds is what its share is counted
						// from - so the share is the whole of the motion here too. The locked height is committed
						// with the transition already in force and then released: from that frame on the section is
						// back to being sized by its share, and the transition carries it there.
						el.style.transition = `height ${durationMs()}ms ${EASING}`;
						void el.offsetHeight;
						this.noteRefreshSectionFloors?.();
						el.style.height = '';
						awaitShare(el, () => {
							clearInlineStyles(el);
							this.noteRefreshSectionFloors?.();
						});
						return;
					}
					const target = measureOpenHeight(el);
					const section = el.closest('.collection-list');
					void section?.offsetHeight;
					this.noteRefreshSectionFloors?.({
						section,
						growth: target - start
					});
					animateHeight(el, {
						from: start,
						to: target,
						fade: false,
						done: () => {
							clearInlineStyles(el);
							this.noteRefreshSectionFloors?.();
						}
					});
				});
			}
		},
		template: `
		<Transition
			:css="false"
			@before-enter="onBeforeEnter"
			@enter="onEnter"
			@after-enter="onAfterEnter"
			@enter-cancelled="onEnterCancelled"
			@before-leave="onBeforeLeave"
			@leave="onLeave"
			@after-leave="onAfterLeave"
			@leave-cancelled="onLeaveCancelled"
		>
			<slot />
		</Transition>
	`
	};

	// A row moved from the keyboard is rebuilt where it landed - and not once: the request, the local
	// patch and the reload of the two branches each throw the element away and draw it anew. Every time
	// the focus falls to the body, and the focus monitor of the platform puts it back where it was
	// before the move, which is not where the row is now. So the row is taken back for as long as it is
	// still being rebuilt, and the first thing the reader does themselves ends that.
	const HOLD_MS = 2500;
	function restoreRowFocus(selector) {
		holdFocus(() => document.querySelector(selector));
	}

	// What a row of the panel is drawn as, and the control of it the focus lands on: a row of a tree, a row
	// of the favorites block, the row of a knowledge base.
	const ROW_ITEM = 'li, .favorite-item, .collection-item';
	const ROW_FOCUS = [':scope > .tree-row .tree-title-link', ':scope > .favorite-row .favorite-row__title', ':scope > .collection-row .collection-title-link'].join(', ');

	// A row its transition group takes out of the list stays in the page until the leave is over: a couple of
	// frames for a row of the tree, the fade of a row of the favorites block. It is no place for the focus.
	const LEAVING = '[class*="-leave-active"]';
	function isLeaving(element) {
		return element.closest(LEAVING) !== null;
	}

	// The row of the control is out of its list: taken out of the page, or on its way out.
	function isRowGone(element) {
		return !(element instanceof HTMLElement) || !element.isConnected || isLeaving(element);
	}
	function isFocusLost() {
		const active = document.activeElement;
		return !active || active === document.body || !active.isConnected || isLeaving(active);
	}
	function isOnScreen(element) {
		return element instanceof HTMLElement && element.isConnected && !isLeaving(element) && element.getClientRects().length > 0;
	}
	function focusTargetOf(holder) {
		return holder?.querySelector(ROW_FOCUS) ?? null;
	}
	function siblingTarget(item, step) {
		for (let sibling = item[step]; sibling; sibling = sibling[step]) {
			const target = sibling.matches(ROW_ITEM) ? focusTargetOf(sibling) : null;
			if (target) {
				return target;
			}
		}
		return null;
	}

	// The row the item is nested in, or the knowledge base it lies at the root of.
	function parentHolder(item) {
		for (let holder = item.parentElement; holder && holder !== document.body; holder = holder.parentElement) {
			if (focusTargetOf(holder)) {
				return holder;
			}
		}
		return null;
	}
	function parentTarget(item) {
		return focusTargetOf(parentHolder(item));
	}

	// The header of the section the row stands in: the last one before it on the page.
	function sectionTarget(item) {
		const panel = item.closest('[data-testid="note-sidebar-root"]') ?? document;
		const headers = [...panel.querySelectorAll('.sidebar-section-header')].filter(header => {
			return Boolean(header.compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING);
		});
		const header = headers[headers.length - 1] ?? null;
		return header?.matches('button') ? header : header?.querySelector('button') ?? null;
	}

	// What tells a row from the other rows of its list: the article of a row of a tree (the selector finds the
	// line of the row), the object of a row of the favorites block (the row itself).
	function rowKeyOf(item) {
		const docId = item.querySelector(':scope > .tree-row[data-doc-id]')?.dataset.docId ?? '';
		if (docId !== '') {
			return `.tree-row[data-doc-id="${CSS.escape(docId)}"]`;
		}
		const favoriteKey = item.matches('.favorite-item') ? item.dataset.favoriteKey ?? '' : '';
		return favoriteKey === '' ? null : `.favorite-item[data-favorite-key="${CSS.escape(favoriteKey)}"]`;
	}

	// A row of a list, looked for by its key at the time of the focus in what holds the list: a branch read
	// anew (an article taken away without its nested ones) draws all of its rows anew.
	function foundAgain(target) {
		const item = target.closest(ROW_ITEM);
		const key = item ? rowKeyOf(item) : null;
		if (key === null) {
			return target;
		}
		const scope = parentHolder(item) ?? item.closest('[data-testid="note-sidebar-root"]') ?? document.body;
		return () => {
			return [...scope.querySelectorAll(key)].map(one => focusTargetOf(one.closest(ROW_ITEM))).find(one => isOnScreen(one)) ?? null;
		};
	}

	// Where the focus may go: a selector, an element, or the way to find a row drawn anew.

	/**
	 * Where the focus goes when the row of `trigger` leaves the screen, in order: the next row of its list,
	 * the previous one, the row it is nested in, the header of its section. Taken while the row is still
	 * there, the rows found again by their keys when the focus is put; branches that are closed are not
	 * opened for it.
	 */
	function rowFallbacks(trigger) {
		const item = trigger instanceof HTMLElement ? trigger.closest(ROW_ITEM) : null;
		if (!item) {
			return [];
		}
		return [siblingTarget(item, 'nextElementSibling'), siblingTarget(item, 'previousElementSibling'), parentTarget(item), sectionTarget(item)].filter((target, index, all) => target !== null && all.indexOf(target) === index).map(target => foundAgain(target));
	}
	function elementsOf(candidate) {
		if (main_core.Type.isString(candidate)) {
			return [...document.querySelectorAll(candidate)];
		}
		return [main_core.Type.isFunction(candidate) ? candidate() : candidate];
	}
	function firstOnScreen(candidates) {
		for (const candidate of candidates) {
			const element = elementsOf(candidate).find(one => isOnScreen(one));
			if (element) {
				return element;
			}
		}
		return null;
	}

	/**
	 * Puts the lost focus on the first of the candidates that is on screen - a selector, an element or a row to
	 * be found again - and keeps it there while the rows are rebuilt; a candidate that leaves meanwhile hands
	 * it on to the next one.
	 * A focus the reader has put somewhere is left alone, unless `force`: the focus was taken from the reader
	 * and put back by someone else (the focus trap of a window, the focus monitor of the platform).
	 */
	function focusFirstOnScreen(candidates, {
		force = false
	} = {}) {
		if (!force && !isFocusLost() || firstOnScreen(candidates) === null) {
			return false;
		}
		holdFocus(() => firstOnScreen(candidates));
		return true;
	}

	// What the reader moves the focus with: a focus moved in the same task is theirs.
	const READER_INPUT = ['keydown', 'pointerdown', 'mousedown'];

	/**
	 * Follows the focus while the row waits for its answer. A row taken out of the page before the answer
	 * drops the focus, and the focus monitor of the platform puts it back by its history (where the portal
	 * turns that on) - a place the reader did not choose, and one the focus is to be taken from.
	 */
	function watchFocusMoves() {
		let isReaderTask = false;
		let lastMove = null;
		const onInput = () => {
			if (!isReaderTask) {
				isReaderTask = true;
				setTimeout(() => {
					isReaderTask = false;
				});
			}
		};
		const onFocusIn = event => {
			lastMove = {
				target: event.target,
				byReader: isReaderTask
			};
		};
		READER_INPUT.forEach(type => main_core.Event.bind(document, type, onInput, true));
		main_core.Event.bind(document, 'focusin', onFocusIn, true);
		return {
			isPutByReader: () => lastMove === null || lastMove.byReader || document.activeElement !== lastMove.target,
			stop: () => {
				READER_INPUT.forEach(type => main_core.Event.unbind(document, type, onInput, true));
				main_core.Event.unbind(document, 'focusin', onFocusIn, true);
			}
		};
	}
	function holdFocus(find) {
		const deadline = performance.now() + HOLD_MS;
		let stopped = false;
		const stop = () => {
			stopped = true;
			main_core.Event.unbind(document, 'keydown', stop, true);
			main_core.Event.unbind(document, 'pointerdown', stop, true);
		};
		main_core.Event.bind(document, 'keydown', stop, true);
		main_core.Event.bind(document, 'pointerdown', stop, true);
		const seek = () => {
			if (stopped) {
				return;
			}
			const link = find();
			if (link && document.activeElement !== link) {
				link.focus();
			}
			if (performance.now() >= deadline) {
				stop();
				return;
			}
			requestAnimationFrame(seek);
		};
		seek();
	}

	function rowResultPhrase(code, title) {
		return String(main_core.Loc.getMessage(code, {
			'#TITLE#': String(title ?? '')
		}) || '');
	}

	// The name of the "..." of a row: what it acts on is in it, so a list of the buttons alone tells them apart.
	function rowMenuLabel(entityType, title) {
		const isCollection = entityType === 'collection';
		const name = String(title ?? '').trim();
		if (name === '') {
			return main_core.Loc.getMessage(isCollection ? 'NOTE_SIDEBAR_COLLECTION_ROW_MENU_ARIA' : 'NOTE_SIDEBAR_DOCUMENT_ROW_MENU_ARIA') ?? '';
		}
		return rowResultPhrase(isCollection ? 'NOTE_SIDEBAR_COLLECTION_ROW_MENU_TITLE_ARIA' : 'NOTE_SIDEBAR_DOCUMENT_ROW_MENU_TITLE_ARIA', name);
	}
	/**
	 * A switch taken from the menu of a row (favorite, notifications). The row may leave its list - at once
	 * or with the answer - and the focus goes from it to the row next to it; what the server confirmed is told.
	 */
	async function settleRowSwitch(press, rowSwitch) {
		const {
			opener,
			title,
			wasOn,
			onCode,
			offCode,
			isDone,
			announce = true
		} = rowSwitch;
		const candidates = [opener, ...rowFallbacks(opener)];
		const answer = Promise.resolve(press());
		await ui_vue3.nextTick();
		focusFirstOnScreen(candidates);
		const result = await answer;
		await ui_vue3.nextTick();
		focusFirstOnScreen(candidates);
		if (announce && isDone(result)) {
			ui_a11y.LiveAnnouncer.announce(rowResultPhrase(wasOn ? offCode : onCode, title), 'polite');
		}
	}

	const SHOW_DELAY = 500;

	// A phone takes a tap for hover, and a screen without hover has nothing to rest the pointer on.
	function isTouchLayout$1() {
		return main_core.Dom.hasClass(document.documentElement, 'note-mobile') || window.matchMedia('(hover: none)').matches;
	}

	// The tooltip of a whole row of the panel: to the right of it, so it covers no rows next to this one, and no
	// wider than the area of the tree. Null where there is no hover to raise it.
	function attachShareTooltip(row, text) {
		if (isTouchLayout$1()) {
			return null;
		}
		const area = row.closest('.tree-scroll');
		const maxWidth = area instanceof HTMLElement && area.clientWidth > 0 ? area.clientWidth : undefined;
		return new ui_system_tooltip.Tooltip({
			target: row,
			content: text,
			showDelay: SHOW_DELAY,
			position: ui_system_tooltip.TooltipPosition.Right,
			maxWidth
		});
	}

	// A finger held still on a row opens its menu. Only touch and pen count: a mouse has the right button and the
	// "..." for that. The press is over once the finger travels, lifts, or the page scrolls under it; once it has
	// fired, the click the release brings is not a tap on the row, nor a tap outside the menu it opened: it is
	// stopped at the window, before the menu sees it.

	function isTouchLike(event) {
		return event.pointerType === 'touch' || event.pointerType === 'pen';
	}

	// The click the release of a fired press brings: stopped at the window once, forgotten at the next touch.
	function createReleaseGuard() {
		let pending = false;
		let stopWatching = null;
		function forget() {
			pending = false;
			stopWatching?.();
			stopWatching = null;
		}
		function consume() {
			const wasPending = pending;
			forget();
			return wasPending;
		}
		function watch(element) {
			forget();
			pending = true;
			const onClick = event => {
				if (pending && element.contains(event.target)) {
					event.preventDefault();
					event.stopPropagation();
				}
				forget();
			};
			// A new touch means the click of the release never came (Android sends none after a long press).
			const onPointerDown = () => forget();
			main_core.Event.bind(window, 'click', onClick, true);
			main_core.Event.bind(window, 'pointerdown', onPointerDown, true);
			stopWatching = () => {
				main_core.Event.unbind(window, 'click', onClick, true);
				main_core.Event.unbind(window, 'pointerdown', onPointerDown, true);
			};
		}
		return {
			watch,
			forget,
			consume
		};
	}
	function createLongPress({
		delay = 500,
		tolerance = 10,
		onPress
	}) {
		const release = createReleaseGuard();
		function bind(element) {
			let timer = null;
			let pointerId = null;
			let startX = 0;
			let startY = 0;
			let lastTouchLike = false;
			const cancel = () => {
				if (timer !== null) {
					clearTimeout(timer);
					timer = null;
				}
				pointerId = null;
				main_core.Event.unbind(window, 'scroll', cancel, true);
			};
			const onPointerDown = event => {
				cancel();
				release.forget();
				lastTouchLike = isTouchLike(event);
				if (!lastTouchLike || !event.isPrimary) {
					return;
				}
				pointerId = event.pointerId;
				startX = event.clientX;
				startY = event.clientY;
				main_core.Event.bind(window, 'scroll', cancel, true);
				// The press may click something of the row itself (the "..."): that click is not the release.
				timer = setTimeout(() => {
					cancel();
					onPress(element);
					release.watch(element);
				}, delay);
			};
			const onPointerMove = event => {
				if (timer === null || event.pointerId !== pointerId) {
					return;
				}
				if (Math.hypot(event.clientX - startX, event.clientY - startY) > tolerance) {
					cancel();
				}
			};
			const onPointerEnd = event => {
				if (event.pointerId === pointerId) {
					cancel();
				}
			};
			const onContextMenu = event => {
				if (lastTouchLike) {
					event.preventDefault();
				}
			};
			main_core.Event.bind(element, 'pointerdown', onPointerDown);
			main_core.Event.bind(element, 'pointermove', onPointerMove);
			main_core.Event.bind(element, 'pointerup', onPointerEnd);
			main_core.Event.bind(element, 'pointercancel', onPointerEnd);
			main_core.Event.bind(element, 'contextmenu', onContextMenu);
			return () => {
				cancel();
				release.forget();
				main_core.Event.unbind(element, 'pointerdown', onPointerDown);
				main_core.Event.unbind(element, 'pointermove', onPointerMove);
				main_core.Event.unbind(element, 'pointerup', onPointerEnd);
				main_core.Event.unbind(element, 'pointercancel', onPointerEnd);
				main_core.Event.unbind(element, 'contextmenu', onContextMenu);
			};
		}
		return {
			bind,
			consumeClick: () => release.consume()
		};
	}

	// The native sheet of the application answers on the press of its item, while it is still on screen and holds
	// the input of the system. A field focused then gets no on-screen keyboard: Android asks for the keyboard once,
	// on the focus, and drops the request of a view that is not the one in focus. So after a sheet the field is
	// focused once the page has the focus back, or once the sheet is surely gone when the page never lost it.
	const SHEET_HIDE_MS = 400;
	const PAGE_FOCUS_WAIT_MS = 3000;
	function focusAndSelect(input) {
		if (!(input instanceof HTMLInputElement) || !input.isConnected || document.activeElement === input) {
			return;
		}
		input.focus();
		input.select();
	}

	/**
	 * Focuses the field of the name and selects its text.
	 *
	 * @param getInput the field as it stands at the moment of the focus: none, and nothing is focused.
	 * @param afterSheet whether the field was asked for from a native sheet.
	 * @returns what stops the waiting, for a field closed before it was focused.
	 */
	function focusRenameField(getInput, {
		afterSheet = false
	} = {}, {
		hasPageFocus = () => document.hasFocus(),
		target = window
	} = {}) {
		if (!afterSheet) {
			focusAndSelect(getInput());
			return () => {};
		}
		let hideTimer = 0;
		let waitTimer = 0;
		// A field focused by a finger before the wait is over is not focused once more: after the "Done" of the
		// keyboard the late focus would bring the keyboard back.
		const field = getInput();
		const stop = () => {
			clearTimeout(hideTimer);
			clearTimeout(waitTimer);
			target.removeEventListener('focus', onPageFocus);
			field?.removeEventListener('focus', stop);
		};
		const focus = () => {
			stop();
			focusAndSelect(getInput());
		};
		const onPageFocus = () => focus();
		target.addEventListener('focus', onPageFocus);
		field?.addEventListener('focus', stop);
		hideTimer = setTimeout(() => {
			if (hasPageFocus()) {
				focus();
			}
		}, SHEET_HIDE_MS);
		waitTimer = setTimeout(focus, PAGE_FOCUS_WAIT_MS);
		return stop;
	}

	/**
	 * The Enter that applies the name. The Enter that picks a word of an input method is not one.
	 */
	function isApplyingEnter(event) {
		return event?.key === 'Enter' && event.isComposing !== true && event.keyCode !== 229;
	}

	const KeyboardMove = Object.freeze({
		UP: 'up',
		DOWN: 'down',
		IN: 'in',
		OUT: 'out'
	});

	// The branch of the favorites block a nested row moves in (see DocumentDndService); none for the tree.

	function toNullableInt$1(value) {
		const parsed = Number(value);
		return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
	}

	// The second way to move a row. The first one is the mouse, and until now it was the only one: a row
	// says it is draggable, and a hand that never holds a mouse is left with a tree it cannot rearrange.
	// Targets here are built from where the row stands among its neighbours, and the move itself goes
	// through the same service the drag ends in - same checks, same request, same repair of the state.
	class KeyboardMoveService {
		#store;
		#documentDndService;
		#collectionDndService;
		constructor({
			store,
			documentDndService,
			collectionDndService
		}) {
			this.#store = store;
			this.#documentDndService = documentDndService;
			this.#collectionDndService = collectionDndService;
		}
		async moveDocument(row, direction, boundary = null) {
			// The row that presses the key was drawn before the previous move, so where it stands now is
			// asked of the store and not of the press.
			const doc = this.#store.queries.findLoadedDocument(Number(row.collectionId), Number(row.id)) ?? row;
			if (boundary && Number(doc.collectionId) !== Number(boundary.collectionId)) {
				return null;
			}
			const plan = this.#planDocumentMove(doc, direction, boundary);
			if (plan === null) {
				return null;
			}

			// A row that lands in a collapsed branch would vanish from under the focus that moved it, so the
			// branch is opened first - and opening it is also what loads the children the move is measured
			// against.
			await this.#expandBeforeMove(plan.expand ?? null, boundary);
			const target = boundary ? {
				...plan.target,
				scope: boundary.scope
			} : plan.target;
			const moved = await this.#documentDndService.moveDocument(doc, target);
			if (!moved) {
				return null;
			}
			return {
				direction,
				title: String(doc.title ?? ''),
				targetTitle: plan.targetTitle
			};
		}

		// A knowledge base stands among its neighbours and nowhere else, so only up and down are its
		// directions - the same pair the block of favourites has.
		async moveCollection(rows, row, direction) {
			const index = rows.findIndex(item => Number(item.id) === Number(row.id));
			if (index < 0) {
				return null;
			}
			const neighbour = direction === KeyboardMove.UP ? rows[index - 1] : rows[index + 1];
			if (!neighbour) {
				return null;
			}
			const moved = await this.#collectionDndService.moveCollection(Number(row.id), Number(neighbour.id), direction === KeyboardMove.UP ? 'before' : 'after');
			if (!moved) {
				return null;
			}
			return {
				direction,
				title: String(row.name ?? row.title ?? ''),
				targetTitle: null
			};
		}
		async moveFavorite(rows, row, direction) {
			const index = rows.findIndex(item => Number(item.id) === Number(row.id));
			if (index < 0) {
				return null;
			}
			const neighbour = direction === KeyboardMove.UP ? rows[index - 1] : rows[index + 1];
			if (!neighbour) {
				return null;
			}
			const moved = await this.#store.actions.moveFavoriteRow(Number(row.id), Number(neighbour.id), direction === KeyboardMove.UP ? 'before' : 'after');

			// Nothing is announced for a move the server refused: the row is already back where it stood,
			// and a screen reader hearing "moved" would be the only one told otherwise.
			if (!moved) {
				return null;
			}
			return {
				direction,
				title: String(row.title ?? ''),
				targetTitle: null
			};
		}

		// Inside a branch of the favorites block the row is opened in the scope of its top-level row - the
		// action leaves an open row open - and the tree keeps its own expansion of the same article.
		async #expandBeforeMove(row, boundary) {
			if (row === null) {
				return;
			}
			if (boundary) {
				await this.#store.actions.expandFavoriteNested({
					entityType: 'document',
					entityId: Number(row.id),
					collectionId: Number(row.collectionId),
					expandVia: 'tree',
					scope: boundary.scope
				});
				return;
			}
			if (!this.#store.state.expandedDocs[Number(row.id)]) {
				await this.#store.actions.toggleDocExpanded(row);
			}
		}
		#planDocumentMove(doc, direction, boundary) {
			const collectionId = Number(doc.collectionId);
			const parentId = toNullableInt$1(doc.parentId);
			if (direction === KeyboardMove.OUT) {
				// The first level of the branch is its edge: out of it is the top-level row, not the branch.
				if (boundary && parentId === toNullableInt$1(boundary.parentId)) {
					return null;
				}
				return this.#planMoveOut(collectionId, parentId);
			}
			const siblings = this.#store.queries.getChildren(collectionId, parentId) ?? [];
			const index = siblings.findIndex(row => Number(row.id) === Number(doc.id));
			if (index < 0) {
				return null;
			}
			if (direction === KeyboardMove.DOWN) {
				return this.#planAmongSiblings(collectionId, parentId, siblings[index + 1] ?? null, 'after');
			}
			const previous = siblings[index - 1] ?? null;
			if (direction === KeyboardMove.UP) {
				return this.#planAmongSiblings(collectionId, parentId, previous, 'before');
			}
			return direction === KeyboardMove.IN ? this.#planMoveIn(collectionId, previous) : null;
		}
		#planAmongSiblings(collectionId, parentId, neighbour, placement) {
			if (neighbour === null) {
				return null;
			}
			return {
				target: {
					collectionId,
					parentId,
					targetId: Number(neighbour.id),
					placement
				},
				targetTitle: null
			};
		}
		#planMoveIn(collectionId, previous) {
			if (previous === null) {
				return null;
			}
			return {
				target: {
					collectionId,
					parentId: Number(previous.id),
					targetId: Number(previous.id),
					placement: 'inside'
				},
				targetTitle: String(previous.title ?? ''),
				expand: previous
			};
		}

		// Out of the parent means after it, among what the parent itself stands in.
		#planMoveOut(collectionId, parentId) {
			if (parentId === null) {
				return null;
			}
			const parent = this.#store.queries.findLoadedDocument(collectionId, parentId);
			return {
				target: {
					collectionId,
					parentId: parent ? toNullableInt$1(parent.parentId) : null,
					targetId: parentId,
					placement: 'after'
				},
				targetTitle: String(parent?.title ?? '')
			};
		}
	}

	const PAGE_SIZE$1 = 50;

	// The two modes of the favorites section (STATE-01). Each one draws a list of its own.
	const FAVORITES_MODE_FAVORITES = 'favorites';
	const FAVORITES_MODE_NOTIFICATIONS = 'notifications';

	// Delay of a re-read a push asks for while its section is on screen: 1-3 s, so the clients that got
	// the same push do not all read in the same instant. See createRefreshCoordinator.
	const REFRESH_DELAY_MIN_MS = 1000;
	const REFRESH_DELAY_JITTER_MS = 2000;

	const MANAGED_CONTEXTS = new Set(['tree', 'favorites']);
	const DANGER_ENTRIES = new Set(['delete']);
	// Move, archive and delete as in the "More" menu of the editor.
	const ENTRY_ICONS = Object.freeze({
		createChild: 'plus-l',
		createDocument: 'plus-l',
		rename: 'edit-l',
		move: 'o-move-to',
		archive: 'o-box-with-lid',
		delete: 'o-trashcan'
	});

	/**
	 * Manage items of a row the server would accept. An unknown right or state counts as a refusal:
	 * the item is left out instead of ending in an error. Delete stays for an archived article - the
	 * server removes it, as the "More" menu of the editor does.
	 */
	function resolveRowRights(options = {}) {
		const canManage = MANAGED_CONTEXTS.has(options?.context) && options?.canEditCollection === true && options?.rightsPending !== true;
		const isLive = canManage && options?.isArchived === false && options?.collectionArchived === false;
		return {
			canMove: isLive,
			canArchive: isLive,
			canDelete: canManage
		};
	}

	/**
	 * Whether a nested row of a favorites branch moves within that branch: in the favorites list, in a branch of
	 * the tree of a live base and a live root article, for a document of the base of the branch, with the right
	 * of the tree or the one the top-level row carries (unless it is being read again). The server checks again.
	 */
	function canMoveFavoriteNested(options) {
		const row = options?.row;
		if (options?.mode !== FAVORITES_MODE_FAVORITES || row?.expandVia !== 'tree' || row.collectionArchived === true || row.isArchived === true) {
			return false;
		}
		const branchCollectionId = Number(row.entityType === 'collection' ? row.entityId : row.collectionId);
		if (Number(options?.doc?.collectionId) !== branchCollectionId) {
			return false;
		}
		return options?.hasTreeRight === true || row.canEditCollection === true && row.rightsPending !== true;
	}

	/**
	 * Manage items of the row of a knowledge base, the same in the tree and in the favorites block: the
	 * right of the base page (MODERATE, `canManagePermissions`). An archived base can only be deleted.
	 */
	function resolveCollectionRowRights(options = {}) {
		const canManage = options?.canManagePermissions === true && options?.rightsPending !== true;
		return {
			canMove: false,
			canArchive: canManage && options?.isArchived === false,
			canDelete: canManage
		};
	}

	/**
	 * Entries of the row menu, grouped: favorite, rename, notify, move | archive, delete. Empty groups drop out
	 * along with their separator; a knowledge base has no notify and no move. The mobile layout puts
	 * "create nested" of an article, or "create article" of a base, first, in a group of its own: the "+"
	 * of the web row is not drawn there.
	 */
	function buildDocumentRowMenu(options) {
		const isDocument = options?.entityType === 'document';
		const create = [];
		if (isDocument && options?.canCreateChild === true) {
			create.push({
				id: 'createChild'
			});
		} else if (!isDocument && options?.canCreateDocument === true) {
			create.push({
				id: 'createDocument'
			});
		}
		const rights = options?.rights ?? {};
		const state = [{
			id: 'favorite',
			active: options?.isFavorite === true
		}];
		if (isDocument && options?.canRename === true) {
			state.push({
				id: 'rename'
			});
		}
		if (isDocument && options?.hasNotifySurface === true) {
			state.push({
				id: 'notify',
				active: options?.isNotified === true && options?.isMuted !== true
			});
		}
		if (isDocument && rights.canMove === true) {
			state.push({
				id: 'move'
			});
		}
		const manage = [];
		if (rights.canArchive === true) {
			manage.push({
				id: 'archive'
			});
		}
		if (rights.canDelete === true) {
			manage.push({
				id: 'delete'
			});
		}
		return [create, state, manage].filter(group => group.length > 0).flatMap((group, index) => index === 0 ? group : [{
			separator: true
		}, ...group]);
	}

	/**
	 * Items for ActionMenuService. An entry without a handler stays in the menu but does nothing.
	 */
	function toActionMenuItems(entries, handlers, messages) {
		return entries.map(entry => {
			if (entry.separator === true) {
				return {
					separator: true
				};
			}
			const handler = handlers?.[entry.id];
			return {
				text: rowMenuEntryLabel(entry, messages),
				iconModifier: iconOf$1(entry),
				testId: `note-row-menu-${entry.id}`,
				danger: DANGER_ENTRIES.has(entry.id),
				onClick: () => {
					if (main_core.Type.isFunction(handler)) {
						handler();
					}
				}
			};
		});
	}

	/**
	 * Labels of the row menu from the sidebar phrases. The favorite and notify entries say what the
	 * press does, in the words of the star and the bell they replace.
	 */
	function buildRowMenuMessages() {
		const msg = code => main_core.Loc.getMessage(code) ?? '';
		return {
			favoriteOn: msg('NOTE_SIDEBAR_FAVORITE_ON'),
			favoriteOff: msg('NOTE_SIDEBAR_ROW_MENU_FAVORITE_OFF'),
			rename: msg('NOTE_SIDEBAR_ROW_MENU_RENAME'),
			notifyOn: msg('NOTE_SIDEBAR_NOTIFY_ON'),
			notifyOff: msg('NOTE_SIDEBAR_NOTIFY_OFF'),
			move: msg('NOTE_SIDEBAR_ROW_MENU_MOVE'),
			archive: msg('NOTE_SIDEBAR_ROW_MENU_ARCHIVE'),
			delete: msg('NOTE_SIDEBAR_ROW_MENU_DELETE')
		};
	}

	// The favorite and notify entries show what the press does, as their labels say.
	function iconOf$1(entry) {
		switch (entry.id) {
			case 'favorite':
				return entry.active ? 'o-non-favorite' : 'o-favorite';
			case 'notify':
				return entry.active ? 'o-notification-off' : 'o-notification';
			default:
				return ENTRY_ICONS[entry.id] ?? '';
		}
	}
	function rowMenuEntryLabel(entry, messages) {
		switch (entry.id) {
			case 'createChild':
				return messages?.createChild || (main_core.Loc.getMessage('NOTE_SIDEBAR_CREATE_CHILD_DOCUMENT') ?? '');
			case 'createDocument':
				return messages?.createDocument || (main_core.Loc.getMessage('NOTE_SIDEBAR_CREATE_DOCUMENT') ?? '');
			case 'favorite':
				return entry.active ? messages?.favoriteOff : messages?.favoriteOn;
			case 'notify':
				return entry.active ? messages?.notifyOff : messages?.notifyOn;
			default:
				return messages?.[entry.id] ?? '';
		}
	}

	const DESTRUCTIVE_ENTRIES = new Set(['delete']);
	const SHEET_ICONS = Object.freeze({
		createChild: 'create-nested',
		createDocument: 'create',
		rename: 'rename',
		move: 'move',
		archive: 'archive',
		delete: 'delete'
	});
	/**
	 * The native sheet of a row: each group between separators is a section, in the order of the web menu.
	 * The title stands after the emoji of the row, or after the icon of a document or of a base when it has none,
	 * as in the row itself. The facade of the sheets assigns the sheet id.
	 */
	function toRowSheetSpec(entries, options) {
		const groups = [[]];
		(entries ?? []).forEach(entry => {
			if (entry.separator === true) {
				groups.push([]);
				return;
			}
			groups.at(-1).push(entry);
		});
		const sections = groups.filter(group => group.length > 0).map((group, index) => ({
			id: `g${index + 1}`,
			items: group.map(entry => toSheetItem(entry, options?.messages))
		}));
		return {
			kind: 'menu',
			title: String(options?.title ?? ''),
			titleGlyph: titleGlyphOf(options),
			sections
		};
	}
	function titleGlyphOf(options) {
		const emoji = String(options?.emoji ?? '').trim();
		if (emoji !== '') {
			return {
				emoji
			};
		}
		return {
			icon: options?.collection === true ? 'collection' : 'document'
		};
	}
	function toSheetItem(entry, messages) {
		const icon = iconOf(entry);
		const item = {
			id: entry.id,
			title: rowMenuEntryLabel(entry, messages),
			destructive: DESTRUCTIVE_ENTRIES.has(entry.id)
		};
		if (note_ui_mobileBridge.NOTE_ICON_NAMES.includes(icon)) {
			item.icon = icon;
		}
		return item;
	}

	// The favorite and track items show what the press does, as their labels say.
	function iconOf(entry) {
		switch (entry.id) {
			case 'favorite':
				return entry.active ? 'favorite-off' : 'favorite';
			case 'notify':
				return entry.active ? 'track-off' : 'track';
			default:
				return SHEET_ICONS[entry.id] ?? '';
		}
	}

	// The move the mouse does by dragging. Ctrl+Shift is what is left free here: plain arrows scroll the
	// panel, and Alt+Left is the browser going back.
	const MOVE_BY_KEY$1 = Object.freeze({
		ArrowUp: KeyboardMove.UP,
		ArrowDown: KeyboardMove.DOWN,
		ArrowRight: KeyboardMove.IN,
		ArrowLeft: KeyboardMove.OUT
	});
	const MOVE_SHORTCUTS$1 = 'Control+Shift+ArrowUp Control+Shift+ArrowDown Control+Shift+ArrowRight Control+Shift+ArrowLeft';

	// Geometry of a level. The chevron of a row at the top of a section, a knowledge base row included, stands
	// right after the 12px pill holder; the chevron of every next level stands one step right of its parent's.
	const INDENT_BASE = 12;
	// The step is the token --ui-space-inline-xs (8px). It is counted here and not in the stylesheet: the row
	// writes --indent for itself, and drop-motion.js reads the width `.tree-row__indent` takes from it.
	const INDENT_STEP = 8;
	const MOBILE_INDENT_STEP = 12;
	// Distance from the end of the indent spacer to the chevron glyph, and the gap the spacer itself gives back:
	// `.tree-row__indent` is the indent less one gap (--ui-space-inline-2xs), and the chevron follows it across
	// another gap of the row's own. `.tree-disclosure` pulls its tap target back with negative margins, so the
	// glyph sits where its 16px footprint is and not where the button's own box starts.
	const GLYPH_LEAD = 6;
	const ROW_GAP = 4;

	// Contexts a row offers the "..." menu in; any other context draws the row without it.
	const ROW_MENU_CONTEXTS = new Set(['tree', 'favorites']);

	// The tree of the window that moves an article: a row is a place to pick there and nothing else.
	const MOVE_TARGET_CONTEXT = 'move-target';

	// What a row knows of its own state where nobody provides it: a branch of the tree belongs to a live
	// knowledge base and its rights are read already.
	function defaultRowStates() {
		return {
			collectionArchived: false,
			rightsPending: false
		};
	}

	// When an article was shared, told from now: "2 hours ago", "yesterday", "3 days ago".
	const SHARED_WHEN_FORMAT = Object.freeze([['s60', 'sago'], ['i60', 'iago'], ['H24', 'Hago'], ['yesterday', 'yesterday'], ['d31', 'dago'], ['m12>1', 'mago'], ['m12>0', 'dago'], ['', 'Yago']]);

	// A clock of the reader behind the one of the server would tell a share from the future.
	function sharedWhen(sharedAt) {
		return main_date.DateTimeFormat.format(SHARED_WHEN_FORMAT, Math.min(sharedAt, Math.floor(Date.now() / 1000)));
	}

	// One article may be drawn in several sections at once, so the id that names its row is per instance.
	let nameIdSequence$1 = 0;
	function nextNameId$1() {
		nameIdSequence$1 += 1;
		return `note-sidebar-name-${nameIdSequence$1}`;
	}

	// The step of a level in the layout the sidebar is drawn in; provided by the sidebar root as `noteIndentStep`.
	// The tree screen of the phone steps 12px a level: the columns of its rows are laid out in sidebar.css.
	function indentStepFor(isMobile) {
		return isMobile ? MOBILE_INDENT_STEP : INDENT_STEP;
	}

	// Depth is counted from the collection row, which is level zero. A level-zero row draws no spacer and keeps
	// its indent; a nested one is indented so that its glyph lands at its column.
	function indentFor(level, step = INDENT_STEP) {
		if (level <= 0) {
			return INDENT_BASE;
		}
		const pullBack = step === INDENT_STEP ? GLYPH_LEAD - ROW_GAP : 0;
		return INDENT_BASE + level * step - pullBack;
	}

	// No mouse to hover with: a phone or a tablet.
	function isTouchScreen() {
		return window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches !== true;
	}

	// A switch of the menu becomes the last action once its answer says it went through.
	async function recordSwitch(press, recorder, isDone, enabled) {
		let answer = null;
		try {
			answer = await press;
		} finally {
			if (isDone(answer)) {
				recorder?.commit({
					enabled
				});
			} else {
				recorder?.discard();
			}
		}
		return answer;
	}
	const TreeNode = {
		name: 'TreeNode',
		components: {
			ActionMenuButton: note_ui_actionMenu.ActionMenuButton,
			BIcon: ui_iconSet_api_vue.BIcon,
			SidebarLoader,
			ExpandTransition
		},
		// <visually-hidden> comes from ui.a11y as a custom element, so it is not looked up among components.
		compilerOptions: {
			isCustomElement: tag => tag === 'visually-hidden'
		},
		props: {
			doc: {
				type: Object,
				required: true
			},
			level: {
				type: Number,
				default: 1
			},
			// The room of the rows a windowed list skips right above this one.
			gapBefore: {
				type: Number,
				default: 0
			},
			// Registers that room with the window of the list, so scrolling into it draws the rows it stands for.
			gapRef: {
				type: Function,
				default: null
			},
			selectedDocId: {
				type: Number,
				default: null
			},
			expandedDocs: {
				type: Object,
				required: true
			},
			getChildren: {
				type: Function,
				required: true
			},
			isLoadingChildren: {
				type: Function,
				required: true
			},
			hasNextChildren: {
				type: Function,
				required: true
			},
			canEditDocument: {
				type: Function,
				required: true
			},
			canManageDocument: {
				type: Function,
				required: true
			},
			// The star of the row: state and toggle both belong to the store, the row only asks.
			isDocumentFavorite: {
				type: Function,
				required: true
			},
			toggleDocumentFavorite: {
				type: Function,
				required: true
			},
			// The bell of a row drawn inside the favorites block: its coverage state and
			// the one gesture it offers. Absent in the tree - the tree draws no bells at all.
			notifyStateOf: {
				type: Function,
				default: null
			},
			toggleNotify: {
				type: Function,
				default: null
			},
			// The failure of the branch THIS row opened, asked for in the block's own space. Absent
			// in the tree: there a branch that fails to arrive is reported by the section, not by the row.
			branchErrorOf: {
				type: Function,
				default: null
			},
			messages: {
				type: Object,
				required: true
			},
			docDragItem: {
				type: Object,
				default: null
			},
			docDropTarget: {
				type: Object,
				default: null
			},
			fileDropTarget: {
				type: Object,
				default: null
			},
			renamingDocId: {
				type: Number,
				default: null
			},
			// Which tree this node belongs to. Only the load-more sentinel reads it: the sidebar
			// scroll handler routes a sentinel to the matching branch loader (collection vs shared).
			treeNamespace: {
				type: String,
				default: 'collection'
			},
			// [P2] Where the row is drawn: the tree ('tree') or a branch of the favorites block
			// ('favorites'). In the block the row keeps its title and its star, loses the gestures that do not
			// act there - dragging rows and creating a child - and gains the bell. Everything else lays out
			// identically in both: one row component for both contexts, never a copy.
			rowContext: {
				type: String,
				default: 'tree'
			},
			// A branch of the favorites block that lets its rows be moved within it: the right to move a row, and
			// the scope of the branch a drag of its rows is bounded by. Absent - rows of the block are not dragged.
			canMoveDocument: {
				type: Function,
				default: null
			},
			dragScope: {
				type: String,
				default: null
			},
			// [move-target] A place the article cannot be moved to: the article itself and what is nested in it.
			isTargetDisabled: {
				type: Function,
				default: null
			},
			// [move-target] The id of what describes the item: the place the article stands in now.
			targetDescriptionOf: {
				type: Function,
				default: null
			},
			// [move-target] The one item of the tree the Tab key lands on.
			focusedDocId: {
				type: Number,
				default: null
			}
		},
		inject: {
			noteScheduleTreeMetrics: {
				default: null
			},
			// Whether the panel is drawn in the mobile layout; the desktop one where nobody provides it.
			noteIsMobileLayout: {
				default: null
			},
			// Hidden in the public circuit. The star of a row is the same personal list as the favorites block,
			// and a visitor has no account to hold one. The permissions dictionary says nothing about it: the
			// "create child" button next to it is shut by the dictionary, the star stays on screen.
			isPublicMode: {
				default: false
			},
			// The base of the addresses of the circuit the shell runs in; the combat one by
			// default, so nothing changes where no base is provided.
			noteRouterBase: {
				default: '/note/'
			},
			// Which branches stand as stubs while out of sight; absent with the feature off.
			noteBranchWindow: {
				default: null
			},
			noteMotionHeld: {
				default: null
			},
			// The "..." menu of the row in place of the star and the bell: `isEnabled()`, the menu service
			// the sidebar shares between its rows and the handlers of the manage items. Absent or switched
			// off - the row of master.
			noteRowMenu: {
				default: null
			},
			// State of the row the rights of its menu depend on (a branch of a favorites row inherits the
			// archived base and the pending rights of that row).
			noteRowStates: {
				default: () => defaultRowStates
			},
			// Place of the row among the lists of the sidebar, for the key of its menu: one document drawn in
			// two places keeps two menus. The namespace of the tree where nobody provides it.
			noteRowMenuScope: {
				default: null
			},
			// Opening the title field by a double click or the menu, and saving it; absent with the feature off.
			noteRename: {
				default: null
			},
			// The step of a level of the indent.
			noteIndentStep: {
				default: null
			},
			// The tree screen of the phone: no "+" and no star in the row.
			noteIsMobile: {
				default: null
			},
			// The mobile layout of the "...": `isMobile()`, the native sheet `port`, the record of `lastAction`
			// for "Undo". Absent - the row of the web.
			noteRowSheet: {
				default: null
			}
		},
		data() {
			return {
				renameCancelled: false,
				childGapRefs: ui_vue3.markRaw(new Map()),
				renameSaving: false,
				renameReturnFocus: false,
				renameAfterSheet: false,
				// The copy of a cut title was up when the rename began: the field takes its place at the left edge.
				isRenameLifted: false,
				isRowMenuOpen: false,
				nameId: nextNameId$1()
			};
		},
		created() {
			this.shareTooltip = null;
		},
		// Whether a row's title has scrolled out of sight is marked by a measure pass in the sidebar root.
		// Only the row itself knows when it appeared or when its title changed.
		mounted() {
			this.noteScheduleTreeMetrics?.();
			this.syncShareTooltip();
			this.syncLongPress();
		},
		beforeUnmount() {
			this.dropShareTooltip();
			this.unbindLongPress?.();
			this.unbindLongPress = null;
			this.stopRenameFocus?.();
		},
		updated() {
			this.noteScheduleTreeMetrics?.();
		},
		emits: ['toggle', 'open', 'prefetch-children', 'load-more', 'start-drag', 'branch-drag-enter', 'branch-drag-over', 'branch-drop', 'end-drag', 'create-child', 'rename-doc', 'delete-doc', 'confirm-rename-doc', 'cancel-rename-doc', 'file-drag-over', 'file-drop', 'retry-branch', 'move-by-keyboard', 'select'],
		computed: {
			Outline: () => ui_iconSet_api_vue.Outline,
			Solid: () => ui_iconSet_api_vue.Solid,
			isExpanded() {
				return Boolean(this.expandedDocs[this.doc.id]);
			},
			children() {
				return this.getChildren(this.doc.collectionId, this.doc.id);
			},
			dropClass() {
				const target = this.docDropTarget;
				if (!target || Number(target.targetId) !== Number(this.doc.id)) {
					return this.isFileDropTarget ? 'is-drop-inside' : '';
				}
				if (target.placement === 'before') {
					return 'is-drop-before';
				}
				if (target.placement === 'after') {
					if (this.isExpanded && this.children.length > 0) {
						return '';
					}
					return 'is-drop-after';
				}
				if (target.placement === 'inside') {
					return 'is-drop-inside';
				}
				return '';
			},
			isFileDropTarget() {
				return Boolean(this.fileDropTarget) && Number(this.fileDropTarget.parentId) === Number(this.doc.id);
			},
			isDropAfterExpanded() {
				const target = this.docDropTarget;
				if (!target || Number(target.targetId) !== Number(this.doc.id)) {
					return false;
				}
				return target.placement === 'after' && this.isExpanded && this.children.length > 0;
			},
			isDragSource() {
				return Boolean(this.docDragItem && Number(this.docDragItem.id) === Number(this.doc.id));
			},
			canExpand() {
				if (this.isDisabledTarget) {
					return false;
				}
				return Boolean(this.doc.hasChildren || this.children.length > 0 || this.isExpanded);
			},
			isFavoritesContext() {
				return this.rowContext === 'favorites';
			},
			isMoveTarget() {
				return this.rowContext === MOVE_TARGET_CONTEXT;
			},
			isDisabledTarget() {
				return this.isMoveTarget && this.isTargetDisabled?.(this.doc) === true;
			},
			isSelected() {
				return this.selectedDocId === Number(this.doc.id);
			},
			// Only a top-level row of "Shared with me" knows whether the reader has opened it: nested rows of the
			// section and rows of every other section carry no such flag.
			isUnreadRow() {
				return this.treeNamespace === 'shared' && this.normalizedLevel === 0 && this.doc.isUnread === true;
			},
			// Who shared a new article and when, for the tooltip of its row; nothing without both facts.
			shareHintText() {
				const sharedBy = String(this.doc.sharedBy ?? '').trim();
				const sharedAt = this.doc.sharedAt;
				if (!this.isUnreadRow || sharedBy === '' || !Number.isFinite(sharedAt)) {
					return null;
				}
				const values = {
					'#WHO#': sharedBy,
					'#WHEN#': sharedWhen(sharedAt)
				};

				// A function and not a string stands in for each code: a name is put as it is, `$&` and the like
				// in it are not read as patterns of the replacement.
				return String(this.messages.rowSharedHint ?? '').replaceAll(/#WHO#|#WHEN#/g, code => values[code]);
			},
			// The name of a new row is one phrase with the title in it: languages differ in where the word goes.
			newRowLabel() {
				const phrase = String(this.messages.rowNewLabel ?? '');
				if (!this.isUnreadRow || phrase === '') {
					return null;
				}
				return phrase.replaceAll('#TITLE#', () => String(this.doc.title ?? ''));
			},
			shareHintId() {
				return `${this.nameId}-shared`;
			},
			// The window that moves an article draws its rows as they always were.
			emoji() {
				if (this.isMoveTarget) {
					return null;
				}
				return main_core.Type.isStringFilled(this.doc.emoji) ? this.doc.emoji : null;
			},
			isMobileLayout() {
				return !this.isMoveTarget && this.noteIsMobileLayout?.() === true;
			},
			// Desktop: the emoji stands over the column of the chevron instead of taking a column of its own.
			hasEmojiInDisclosure() {
				return this.emoji !== null && !this.isFlushRow && !this.isMobileLayout;
			},
			// Mobile: no hover to trade the chevron for, so the emoji of a nested row takes a column of its own.
			hasEmojiColumn() {
				return this.isMobileLayout && !this.isFlushRow && this.emoji !== null;
			},
			// A parent shows its emoji at rest and the chevron under the pointer or the keyboard.
			hasEmojiSwap() {
				return this.hasEmojiInDisclosure && this.canExpand;
			},
			// The row of the window is an item of a tree of its own (`role="tree"` is the window's): its level
			// is told one step below the row of the root of the base the window draws above level 1.
			treeItemAttrs() {
				if (!this.isMoveTarget) {
					return {
						role: 'none'
					};
				}
				return {
					class: 'is-move-target',
					role: 'treeitem',
					'aria-label': String(this.doc.title ?? ''),
					'aria-level': this.normalizedLevel + 1,
					'aria-selected': String(this.isSelected),
					'aria-expanded': this.canExpand ? String(this.isExpanded) : null,
					'aria-disabled': this.isDisabledTarget ? 'true' : null,
					'aria-describedby': this.targetDescriptionOf?.(this.doc) ?? null,
					tabindex: this.focusedDocId === Number(this.doc.id) ? 0 : -1
				};
			},
			// In the sections of the panel the item is the row itself: its buttons have to stay inside the item,
			// and the focus stays on the title link the item is named by.
			rowTreeAttrs() {
				if (this.isMoveTarget) {
					return {};
				}
				return {
					role: 'treeitem',
					'aria-level': this.normalizedLevel + 1,
					'aria-expanded': this.canExpand ? String(this.isExpanded) : null,
					'aria-selected': String(this.isSelected),
					'aria-labelledby': this.nameId
				};
			},
			// The level the children of this row are told at; the window tells its loader nothing.
			childTreeLevel() {
				return this.isMoveTarget ? null : this.normalizedLevel + 2;
			},
			// The failure of a branch of the panel carries its retry, so it is an item of the branch itself.
			branchErrorAttrs() {
				if (this.isMoveTarget) {
					return {
						role: 'none'
					};
				}
				return {
					role: 'treeitem',
					'aria-level': this.childTreeLevel
				};
			},
			showFavoriteToggle() {
				return !this.isPublicMode && !this.hasRowMenu && !this.isMobileRow;
			},
			isMobileRow() {
				return this.noteIsMobile?.() === true;
			},
			// The one right behind the "+" of the web, its handler and the item of the mobile menu.
			canCreateChild() {
				return this.canManageCurrentDocument && !this.isFavoritesContext;
			},
			// The "..." of the mobile layout: a sheet of the application, or the web menu with "create nested".
			hasRowSheet() {
				return this.hasRowMenu && !this.isMoveTarget && this.noteRowSheet?.isMobile?.() === true;
			},
			hasLongPress() {
				return this.hasRowSheet && !this.isRenaming;
			},
			// A long press of a finger on a draggable row starts a drag on the phone instead of the menu.
			isRowDraggable() {
				return this.canDragCurrentDocument && !(this.hasLongPress && isTouchScreen());
			},
			hasRowMenu() {
				return !this.isPublicMode && ROW_MENU_CONTEXTS.has(this.rowContext) && this.noteRowMenu?.isEnabled?.() === true;
			},
			// Rights of the items follow the place of the row: a branch reached through a personal grant
			// manages nothing, whatever list it is drawn in.
			rowMenuContext() {
				if (this.treeNamespace === 'shared') {
					return 'shared';
				}
				return this.isFavoritesContext ? 'favorites' : 'tree';
			},
			rowMenuKey() {
				const scope = main_core.Type.isFunction(this.noteRowMenuScope) ? this.noteRowMenuScope() : this.noteRowMenuScope;
				return `${scope || this.treeNamespace}:document:${Number(this.doc.id)}`;
			},
			rowMenuLabel() {
				return rowMenuLabel('document', this.doc.title);
			},
			// The branch of a row is a drop target of the tree. In the block it takes only a drag of its own
			// scope - the block hands the drag item to that scope alone - and lets every other drag (top-level
			// rows, files) on up to the sidebar underneath.
			branchDragHandlers() {
				if (this.isMoveTarget || this.isFavoritesContext && !main_core.Type.isFunction(this.canMoveDocument)) {
					return {};
				}
				if (this.isFavoritesContext) {
					const ownDragOnly = handler => event => {
						if (!this.docDragItem) {
							return;
						}
						event.stopPropagation();
						handler(event);
					};
					return {
						dragenter: ownDragOnly(this.onChildrenDragEnter),
						dragover: ownDragOnly(this.onChildrenDragOver),
						drop: ownDragOnly(this.onChildrenDrop)
					};
				}
				return {
					dragenter: this.onChildrenDragEnter,
					dragover: event => {
						event.stopPropagation();
						this.onChildrenDragOver(event);
					},
					drop: event => {
						event.stopPropagation();
						this.onChildrenDrop(event);
					}
				};
			},
			canDragCurrentDocument() {
				if (this.isFavoritesContext) {
					return this.canMoveDocument?.(this.doc) === true && !this.isRenaming;
				}
				return this.canManageCurrentDocument && !this.isRenaming && !this.isMoveTarget;
			},
			// Told on the row itself: a shortcut nobody announces is a shortcut nobody has.
			moveShortcuts() {
				return this.canDragCurrentDocument ? MOVE_SHORTCUTS$1 : null;
			},
			canEditCurrentDocument() {
				return Boolean(this.canEditDocument(this.doc));
			},
			canManageCurrentDocument() {
				return Boolean(this.canManageDocument(this.doc));
			},
			normalizedLevel() {
				const level = Number.isFinite(Number(this.level)) ? Number(this.level) : 1;
				return Math.max(level, 0);
			},
			// A level-zero row (e.g. a document shared on its own) aligns with knowledge-base rows:
			// no indent spacer and its own glyph.
			isFlushRow() {
				return this.normalizedLevel === 0;
			},
			indentStep() {
				const step = Number(this.noteIndentStep?.());
				return Number.isFinite(step) && step > 0 ? step : INDENT_STEP;
			},
			rowStyle() {
				const indent = indentFor(this.normalizedLevel, this.indentStep);
				return {
					'--indent': `${indent}px`,
					// How far the copy of a cut title stands to the left of the row: it is drawn as a row of the
					// first level.
					'--peek-shift': `${indent - indentFor(1, this.indentStep)}px`
				};
			},
			loaderLevel() {
				return this.isMoveTarget ? this.normalizedLevel + 1 : this.level + 1;
			},
			isFavorite() {
				return this.isDocumentFavorite(this.doc) === true;
			},
			// Only sections that track notifications provide notifyStateOf.
			notifyState() {
				if (typeof this.notifyStateOf !== 'function') {
					return null;
				}
				return this.notifyStateOf(this.doc);
			},
			isNotified() {
				return this.notifyState?.notified === true;
			},
			// A mute is a negative override of coverage from above: once that coverage is gone (the
			// subscription on the knowledge base switched off, the subtree one lifted) the row it left behind
			// suppresses nothing. Drawing a bell for it would keep a control on a document that notifications
			// no longer reach.
			isMuteInEffect() {
				return this.notifyState?.muted === true && this.notifyState?.inherited === true;
			},
			// A bell appears wherever the block hands the row a subscription state - that is, wherever a
			// subscription surface exists at all (the block asks that question once, in nestedNotifyState).
			// Being in the favorites list is deliberately not a condition of it: since the split an article
			// is followed on its own, so a branch row outside the list has to offer the same press. A row with
			// the "..." menu offers it there instead.
			hasNotifyBell() {
				return this.notifyState !== null && !this.hasRowMenu;
			},
			notifyIcon() {
				if (this.isMuteInEffect) {
					return ui_iconSet_api_vue.Outline.NOTIFICATION_OFF;
				}
				return this.isNotified ? ui_iconSet_api_vue.Solid.NOTIFICATION : ui_iconSet_api_vue.Outline.NOTIFICATION;
			},
			notifyLabel() {
				return this.isNotified ? this.messages.notifyOff : this.messages.notifyOn;
			},
			// Named and stateful like the chevron of a row of the favorites block, out of the same pair of
			// phrases: holding nothing but an icon, the button had no accessible name at all.
			disclosureLabel() {
				return this.isExpanded ? this.messages.favoriteCollapse : this.messages.favoriteExpand;
			},
			favoriteLabel() {
				return this.isFavorite ? this.messages.favoriteOff : this.messages.favoriteOn;
			},
			branchError() {
				if (!this.isFavoritesContext && !this.isMoveTarget || typeof this.branchErrorOf !== 'function') {
					return null;
				}
				return this.branchErrorOf(this.doc);
			},
			// Level of the children of this row - the notice stands with them, not with the row above.
			branchErrorStyle() {
				return {
					paddingLeft: `${16 + (this.normalizedLevel + 1) * this.indentStep}px`
				};
			},
			isRenaming() {
				if (this.noteRename) {
					return this.noteRename.rowKey() === this.rowMenuKey;
				}
				return this.renamingDocId === Number(this.doc.id);
			},
			canRenameRow() {
				return this.noteRename !== null && !this.isPublicMode && !this.isMoveTarget && this.canEditCurrentDocument;
			},
			// The favorites block is short and is not windowed.
			branchWindow() {
				return this.isFavoritesContext ? null : this.noteBranchWindow;
			},
			isBranchStubbed() {
				return this.branchWindow?.isStubbed(this.treeNamespace, Number(this.doc.collectionId), Number(this.doc.id)) === true;
			},
			branchStubStyle() {
				const height = this.branchWindow.stubHeight(this.treeNamespace, Number(this.doc.collectionId), Number(this.doc.id));
				return {
					height: `${height}px`
				};
			},
			itemStyle() {
				const style = this.isDropAfterExpanded ? {
					...this.rowStyle
				} : null;
				return style;
			},
			branchRows() {
				if (!this.branchWindow) {
					return {
						rows: this.children,
						head: 0,
						tail: 0,
						gaps: {}
					};
				}
				const collectionId = Number(this.doc.collectionId);
				return this.branchWindow.rowsOf(this.treeNamespace, collectionId, Number(this.doc.id), this.children);
			},
			docHref() {
				const id = Number(this.doc?.id);
				return Number.isFinite(id) && id > 0 ? `${this.noteRouterBase}document/${id}/` : '';
			}
		},
		watch: {
			shareHintText() {
				this.syncShareTooltip();
			},
			hasLongPress() {
				this.syncLongPress();
			},
			isRenaming(value) {
				this.renameCancelled = false;
				this.stopRenameFocus?.();
				this.stopRenameFocus = null;
				if (!value && this.renameReturnFocus) {
					this.renameReturnFocus = false;
					this.$nextTick(() => this.$refs.titleLink?.focus());
				}
				// Read before the render takes the copy away.
				this.isRenameLifted = value && this.isTitleCopyUp();
				if (value) {
					const afterSheet = this.renameAfterSheet;
					this.$nextTick(() => {
						this.stopRenameFocus = focusRenameField(() => this.$refs.renameInput, {
							afterSheet
						});
					});
				}
				this.renameAfterSheet = false;
			}
		},
		methods: {
			// The tooltip goes with the dot: it is laid over the row while the row is new and has both facts.
			syncShareTooltip() {
				this.dropShareTooltip();
				const text = this.shareHintText;
				if (text !== null && this.$refs.row) {
					this.shareTooltip = attachShareTooltip(this.$refs.row, text);
				}
			},
			// The tooltip hangs on the row, while the keyboard focus stands on its title: the row itself never takes it.
			onTitleFocus(event) {
				if (event.target?.matches?.(':focus-visible')) {
					this.shareTooltip?.show();
				}
			},
			onTitleBlur() {
				this.shareTooltip?.hide();
			},
			dropShareTooltip() {
				this.shareTooltip?.destroy();
				this.shareTooltip = null;
			},
			getDocumentTitle(doc) {
				const title = String(doc?.title ?? '').trim();
				return title === '' ? null : title;
			},
			onToggle(event) {
				event.stopPropagation();
				this.$emit('toggle', this.doc, {
					deep: event.shiftKey === true
				});
			},
			// Selects only; expanding the branch is left to the chevron so the tree does not move under the pointer.
			onOpen() {
				note_analytics.NoteAnalytics.documentViewed('side_menu');
				this.$emit('open', this.doc);
			},
			isTitleCopyUp() {
				const copy = this.$refs.row?.querySelector('.tree-row__peek-rest');
				return copy instanceof HTMLElement && getComputedStyle(copy).visibility === 'visible';
			},
			startRename() {
				if (this.canRenameRow) {
					this.noteRename.start(this.doc, this.rowMenuKey);
				}
			},
			// Only under a mouse: on a touch screen the second tap would open the field instead of the document.
			canRenameByDoubleClick() {
				return this.canRenameRow && window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches === true;
			},
			onTitleMouseDown(event) {
				if (event.detail > 1 && this.canRenameByDoubleClick()) {
					event.preventDefault();
				}
			},
			onTitleDoubleClick(event) {
				if (this.canRenameByDoubleClick()) {
					event.preventDefault();
					this.startRename();
				}
			},
			onTitleClick(event) {
				if (this.isRenaming) {
					return;
				}
				// Let the browser handle modifier keys, middle/right click natively
				if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
					return;
				}
				event.preventDefault();
				this.onOpen();
			},
			onPrefetchChildren() {
				if (this.isMoveTarget) {
					return;
				}
				this.$emit('prefetch-children', this.doc);
			},
			// In the window the whole row is the place: pressing it chooses it, and opens nothing.
			onTargetClick() {
				if (!this.isMoveTarget || this.isDisabledTarget) {
					return;
				}
				this.$emit('select', this.doc);
			},
			onCreateChild(event) {
				if (!this.canCreateChild) {
					return;
				}
				event.stopPropagation();
				this.$emit('create-child', this.doc);
			},
			onToggleFavorite(event) {
				event.stopPropagation();
				this.toggleFavoriteOfRow();
			},
			toggleFavoriteOfRow() {
				return this.toggleDocumentFavorite(this.doc, this.favoriteHint());
			},
			// The namespace of the row goes with it: the block reads the branch of a starred document
			// through the tree the row was starred in (expandVia in DTO-01).
			favoriteHint() {
				return {
					expandVia: this.treeNamespace === 'shared' ? 'accessibleTree' : 'tree'
				};
			},
			// Composed at the press, from the rights and the state the row has right now.
			getRowMenuEntries() {
				const states = this.noteRowStates?.(this.doc) ?? {};
				const rights = resolveRowRights({
					context: this.rowMenuContext,
					canEditCollection: this.canManageCurrentDocument,
					isArchived: false,
					collectionArchived: states.collectionArchived === true,
					rightsPending: states.rightsPending === true
				});
				const entries = buildDocumentRowMenu({
					entityType: 'document',
					rights,
					isFavorite: this.isFavorite,
					canRename: this.canRenameRow,
					// The bell's own surface: a row of the block with a subscription state to show.
					hasNotifySurface: this.notifyState !== null,
					isNotified: this.isNotified,
					isMuted: this.isMuteInEffect,
					canCreateChild: this.hasRowSheet && this.canCreateChild
				});
				return {
					entries,
					rights
				};
			},
			// `fromNativeSheet`: the sheet of the application, which takes the focus of the web view along with it.
			getRowMenuHandlers(rights, {
				fromNativeSheet = false
			} = {}) {
				const handlers = this.noteRowMenu?.handlers ?? {};
				// The right the menu was built on goes with the document: the actions do not ask for it again.
				const rowDocument = () => ({
					...this.doc,
					canEditCollection: rights.canDelete
				});
				const options = type => ({
					opener: this.$refs.rowMenu?.$el ?? null,
					recorder: this.beginRecord(type)
				});
				return {
					createChild: () => this.$emit('create-child', this.doc, {
						fromNativeSheet
					}),
					favorite: () => this.switchFavoriteFromMenu(),
					rename: () => this.startRename(),
					notify: () => this.switchNotifyFromMenu(),
					move: () => handlers.openMove?.(rowDocument(), options('move')),
					archive: () => handlers.archive?.(rowDocument(), options('archive')),
					delete: () => handlers.remove?.(rowDocument(), options('delete'))
				};
			},
			getRowMenuItems() {
				const {
					entries,
					rights
				} = this.getRowMenuEntries();
				return toActionMenuItems(entries, this.getRowMenuHandlers(rights), buildRowMenuMessages());
			},
			// The record of an action for "Undo" - in the mobile layout only.
			beginRecord(type) {
				if (!this.hasRowSheet) {
					return null;
				}
				return this.noteRowSheet.lastAction?.begin?.(type, this.doc) ?? null;
			},
			// The "..." and the long press of the mobile layout. Outside the application the long press presses
			// the "..." and the web menu opens; a closed sheet runs nothing.
			async openRowSheet() {
				const port = this.noteRowSheet?.port;
				if (port?.isNative?.() !== true) {
					this.$refs.rowMenu?.$el?.click();
					return;
				}
				const {
					entries,
					rights
				} = this.getRowMenuEntries();
				const handlers = this.getRowMenuHandlers(rights, {
					fromNativeSheet: true
				});
				const choice = await port.open(toRowSheetSpec(entries, {
					title: String(this.doc.title ?? ''),
					emoji: this.emoji,
					messages: buildRowMenuMessages()
				}));
				const handler = choice ? handlers[choice.itemId] : null;
				if (main_core.Type.isFunction(handler)) {
					this.renameAfterSheet = choice.itemId === 'rename';
					handler();
				}
			},
			// In the application the "..." opens the native sheet in place of its web menu.
			onRowActionsClickCapture(event) {
				const trigger = this.$refs.rowMenu?.$el;
				if (!this.hasRowSheet || this.noteRowSheet.port?.isNative?.() !== true || !(trigger instanceof HTMLElement) || !trigger.contains(event.target)) {
					return;
				}
				event.preventDefault();
				event.stopPropagation();
				void this.openRowSheet();
			},
			syncLongPress() {
				const row = this.$refs.row;
				if (this.hasLongPress && !this.unbindLongPress && row instanceof HTMLElement) {
					this.unbindLongPress = createLongPress({
						onPress: () => this.openRowSheet()
					}).bind(row);
				} else if (!this.hasLongPress && this.unbindLongPress) {
					this.unbindLongPress();
					this.unbindLongPress = null;
				}
			},
			switchFavoriteFromMenu() {
				const wasOn = this.isFavorite;
				const isDone = isFavorite => main_core.Type.isBoolean(isFavorite) && isFavorite !== wasOn;
				const recorder = this.beginRecord('favorite');
				const {
					doc,
					toggleDocumentFavorite
				} = this;
				const hint = this.favoriteHint();
				recorder?.capture({
					revert: async () => {
						const isFavorite = await toggleDocumentFavorite(doc, hint);
						return main_core.Type.isBoolean(isFavorite) && isFavorite === wasOn;
					}
				});
				return settleRowSwitch(() => recordSwitch(this.toggleFavoriteOfRow(), recorder, isDone, !wasOn), {
					opener: this.$refs.rowMenu?.$el ?? null,
					title: this.doc.title,
					wasOn,
					onCode: 'NOTE_SIDEBAR_FAVORITE_ADDED_ARIA',
					offCode: 'NOTE_SIDEBAR_FAVORITE_REMOVED_ARIA',
					isDone,
					// A recorded switch is told by its toast.
					announce: recorder === null
				});
			},
			switchNotifyFromMenu() {
				const wasOn = this.isNotified && !this.isMuteInEffect;
				const isDone = written => written === true;
				const recorder = this.beginRecord('notify');
				const {
					doc,
					toggleNotify
				} = this;
				recorder?.capture({
					revert: async () => (await toggleNotify?.(doc)) === true
				});
				return settleRowSwitch(() => recordSwitch(this.toggleNotify?.(this.doc), recorder, isDone, !wasOn), {
					opener: this.$refs.rowMenu?.$el ?? null,
					title: this.doc.title,
					wasOn,
					onCode: 'NOTE_SIDEBAR_NOTIFY_ON_DONE_ARIA',
					offCode: 'NOTE_SIDEBAR_NOTIFY_OFF_DONE_ARIA',
					isDone,
					announce: recorder === null
				});
			},
			onRowMenuOpen() {
				// The press that opened the menu of another row may as well have closed this one.
				this.isRowMenuOpen = this.$refs.rowMenu?.expanded === true;
			},
			onRowMenuClose() {
				this.isRowMenuOpen = false;
			},
			onToggleNotify(event) {
				event.stopPropagation();
				if (typeof this.toggleNotify === 'function') {
					this.toggleNotify(this.doc);
				}
			},
			onDragStart(event) {
				if (!this.canDragCurrentDocument) {
					event.preventDefault();
					return;
				}
				this.$emit('start-drag', {
					doc: this.doc,
					nativeEvent: event
				});
			},
			onMoveKeyDown(event) {
				if (!this.canDragCurrentDocument || !event.ctrlKey || !event.shiftKey || event.altKey || event.metaKey) {
					return;
				}
				const direction = MOVE_BY_KEY$1[event.key] ?? null;
				if (direction === null) {
					return;
				}
				event.preventDefault();

				// A held key would queue a move per repeat, and the row would keep travelling long after
				// the hand let go.
				if (event.repeat) {
					return;
				}
				this.$emit('move-by-keyboard', {
					doc: this.doc,
					direction
				});
			},
			onDragEnd() {
				this.$emit('end-drag');
			},
			onFileDragOver(event) {
				// A dropped file becomes a document inside the row it landed on - a tree gesture, and the
				// block is not the tree.
				if (this.isFavoritesContext || this.isMoveTarget || !event.dataTransfer?.types?.includes('Files')) {
					return;
				}
				event.preventDefault();
				this.$emit('file-drag-over', {
					doc: this.doc,
					nativeEvent: event
				});
			},
			onFileDrop(event) {
				if (this.isFavoritesContext || this.isMoveTarget || !event.dataTransfer?.types?.includes('Files')) {
					return;
				}
				event.preventDefault();
				event.stopPropagation();
				this.$emit('file-drop', {
					doc: this.doc,
					nativeEvent: event
				});
			},
			onChildrenDragEnter(event) {
				this.$emit('branch-drag-enter', this.branchDragPayload(event));
			},
			onChildrenDragOver(event) {
				this.$emit('branch-drag-over', this.branchDragPayload(event));
			},
			onChildrenDrop(event) {
				this.$emit('branch-drop', this.branchDragPayload(event));
			},
			branchDragPayload(event) {
				return {
					branchElement: event.currentTarget,
					collectionId: this.doc.collectionId,
					parentId: this.doc.id,
					nativeEvent: event,
					scope: this.dragScope
				};
			},
			// A method, not an inline function: an inline ref is a new function on every render, and Vue calls the
			// old one with null each time.
			registerBranch(element) {
				this.branchWindow?.register(this.treeNamespace, Number(this.doc.collectionId), Number(this.doc.id), element instanceof HTMLElement ? element : null);
			},
			isMotionHeld() {
				return this.noteMotionHeld?.() === true;
			},
			registerHeadSpacer(element) {
				this.registerSpacer('head', element);
			},
			registerTailSpacer(element) {
				this.registerSpacer('tail', element);
			},
			childGapRef(child) {
				const id = Number(child.id);
				if (!this.childGapRefs.has(id)) {
					this.childGapRefs.set(id, element => this.registerSpacer(`gap:${id}`, element));
				}
				return this.childGapRefs.get(id);
			},
			registerSpacer(edge, element) {
				this.branchWindow?.registerSpacer(this.treeNamespace, Number(this.doc.collectionId), Number(this.doc.id), edge, element instanceof HTMLElement ? element : null);
			},
			// The field takes the title once, as it opens: a bound value is written again on every render of the
			// row, and a title that arrives while typing ("Undo" of the previous rename) would wipe what is typed.
			onRenameInputMounted(vnode) {
				const input = vnode.el;
				input.value = String(this.doc.title ?? '');
			},
			onRenameKeyEnter(event) {
				if (!isApplyingEnter(event)) {
					return;
				}

				// The submit of the form would apply the name a second time.
				event.preventDefault();
				this.applyRename();
			},
			// "Done" of the on-screen keyboard: some keyboards send no Enter the field could hear, the form hears it.
			onRenameSubmit() {
				this.applyRename();
			},
			applyRename() {
				// A finger needs no focus back on the row: on a phone it would only draw the ring of the focus.
				this.renameReturnFocus = !this.isMobileLayout;
				this.$refs.renameInput?.blur();
			},
			onRenameKeyEscape(event) {
				// The mobile panel closes on an Escape nobody answered, and this one is answered here.
				event?.preventDefault();
				this.renameCancelled = true;
				this.renameReturnFocus = true;
				this.$refs.renameInput?.blur();
			},
			// Nothing unchanged goes to the server, and a failed save leaves the field open as typed.
			async saveRename(input) {
				if (this.renameSaving || !this.isRenaming) {
					return;
				}
				const value = input.value.trim();
				if (this.renameCancelled || value === '' || value === String(this.doc.title ?? '')) {
					this.noteRename.cancel();
					return;
				}
				this.renameSaving = true;
				const saved = await this.noteRename.save(this.doc, value).finally(() => {
					this.renameSaving = false;
				});
				if (!saved && this.isRenaming) {
					this.renameReturnFocus = false;
					this.$refs.renameInput?.focus();
				}
			},
			async onRenameBlur(event) {
				if (this.noteRename) {
					await this.saveRename(event.target);
					return;
				}
				if (this.renameCancelled) {
					this.$emit('cancel-rename-doc');
					return;
				}
				const value = event.target.value.trim();
				if (!value) {
					this.$emit('cancel-rename-doc');
					return;
				}
				this.$emit('confirm-rename-doc', {
					doc: this.doc,
					title: value
				});
			}
		},
		template: `
		<li
			:class="{ 'is-drop-after': isDropAfterExpanded }"
			:style="itemStyle"
			v-bind="treeItemAttrs"
		>
			<div
				v-if="gapBefore > 0"
				:ref="gapRef ?? undefined"
				class="tree-branch__stub"
				:style="{ height: gapBefore + 'px' }"
				aria-hidden="true"
			></div>
			<div
				ref="row"
				class="tree-row"
				data-tree-row
				:data-doc-id="doc.id"
				:class="[
					{ 'is-active': isSelected },
					dropClass,
					{ 'is-drag-source': isDragSource },
					{ 'has-actions': canManageCurrentDocument && !isRenaming && !isMoveTarget },
					{ 'is-row-menu-open': isRowMenuOpen },
					{ 'is-move-target': isMoveTarget },
					{ 'is-target-disabled': isDisabledTarget },
					{ 'is-flush': isFlushRow },
					{ 'is-renaming': isRenaming },
					{ 'is-rename-lifted': isRenaming && isRenameLifted },
					{ 'has-emoji-swap': hasEmojiSwap }
					]"
				:style="rowStyle"
				:data-unread="isUnreadRow ? 'true' : null"
				v-bind="rowTreeAttrs"
				:draggable="isRowDraggable"
				@mouseenter="onPrefetchChildren"
				@dragstart="onDragStart"
				@dragend="onDragEnd"
				@dragover="onFileDragOver($event)"
				@drop="onFileDrop($event)"
				@click="onTargetClick"
			>
				<span class="tree-row__pill" aria-hidden="true"><span class="tree-row__pill-fill"></span></span>
				<!-- A flat row stands at the left edge already: a copy would only cover its icon, so its title ends in
						 an ellipsis before the controls, as the title of any row does. -->
				<span v-if="!isMoveTarget && !isRenaming && !isFlushRow" class="tree-row__peek" aria-hidden="true">
					<span class="tree-row__peek-inner">
						<span
							class="tree-row__peek-rest"
							@click="onTitleClick"
							@mousedown="onTitleMouseDown"
							@dblclick="onTitleDoubleClick"
						>
							<button
								v-if="canExpand"
								type="button"
								class="tree-row__peek-chevron"
								:class="{ 'is-expanded': isExpanded }"
								tabindex="-1"
								@click="onToggle"
								@dblclick.stop
							>
								<BIcon name="chevron-right-l" :size="16" />
							</button>
							<span
								v-if="emoji !== null && !isFlushRow"
								class="tree-row__emoji"
								:class="{ 'tree-row__emoji--peek-overlay': hasEmojiSwap }"
							>{{ emoji }}</span>
							<!-- A link as the title it covers: a modified or middle click and the menu of a link reach it. -->
							<a
								class="tree-row__peek-title"
								:href="docHref"
								tabindex="-1"
								draggable="false"
							>{{ doc.title }}</a>
						</span>
					</span>
				</span>
				<span
					class="tree-item tree-button"
					:title="isRenaming || shareHintText !== null ? null : getDocumentTitle(doc)"
				>
					<span v-if="!isFlushRow" class="tree-row__indent" aria-hidden="true"></span>
					<button v-if="canExpand" type="button" class="tree-disclosure"
							:class="{ 'is-expanded': isExpanded }"
							:aria-label="isMoveTarget ? null : disclosureLabel"
							:aria-expanded="isMoveTarget ? null : isExpanded.toString()"
							:tabindex="isMoveTarget ? -1 : null"
							:aria-hidden="isMoveTarget ? 'true' : null"
							:data-tree-toggle="isMoveTarget ? null : ''"
							data-testid="note-sidebar-doc-disclosure"
							@click="onToggle">
						<BIcon name="chevron-right-l" :size="16" color="var(--ui-color-base-1)" />
					</button>
					<span v-else class="tree-disclosure-spacer"></span>
					<span
						v-if="hasEmojiInDisclosure"
						class="tree-row__emoji tree-row__emoji--overlay"
						aria-hidden="true"
					>{{ emoji }}</span>
					<span
						v-else-if="hasEmojiColumn"
						class="tree-row__emoji"
						aria-hidden="true"
					>{{ emoji }}</span>
					<template v-if="isFlushRow">
						<span
							v-if="emoji !== null"
							class="tree-row__icon tree-row__icon--emoji"
							aria-hidden="true"
						>{{ emoji }}</span>
						<BIcon v-else class="tree-row__icon" :name="Outline.FILE" :size="18" />
					</template>
					<form v-if="isRenaming" class="tree-title-form" @submit.prevent="onRenameSubmit">
						<input
							:id="nameId"
							class="tree-title-input"
							type="text"
							enterkeyhint="done"
							autocomplete="off"
							@vue:mounted="onRenameInputMounted"
							:maxlength="noteRename ? 255 : null"
							@keydown.enter="onRenameKeyEnter($event)"
							@keydown.escape="onRenameKeyEscape($event)"
							:aria-label="noteRename ? noteRename.label : null"
							@blur="onRenameBlur($event)"
							@click.stop
							ref="renameInput"
						/>
					</form>
					<span v-else-if="isMoveTarget" class="tree-title">{{ doc.title }}</span>
					<span v-else class="row-title">
						<a
							ref="titleLink"
							:id="nameId"
							class="tree-title tree-title-link"
							data-kb-name
							data-tree-focus
							:href="docHref"
							:aria-keyshortcuts="moveShortcuts"
							:aria-label="newRowLabel"
							:aria-describedby="shareHintText === null ? null : shareHintId"
							draggable="false"
							@click="onTitleClick"
							@mousedown="onTitleMouseDown"
							@dblclick="onTitleDoubleClick"
							@keydown="onMoveKeyDown"
							@focus="onTitleFocus"
							@blur="onTitleBlur"
						>{{ doc.title }}</a>
						<visually-hidden v-if="shareHintText !== null" :id="shareHintId">{{ shareHintText }}</visually-hidden>
						<span v-if="isUnreadRow" class="tree-row__new-dot" aria-hidden="true"></span>
						<span class="row-title__clip" aria-hidden="true"></span>
						<span class="row-title__cover" aria-hidden="true"></span>
					</span>
				</span>
				<span v-if="!isRenaming && !isMoveTarget" class="tree-actions-anchor">
					<span class="tree-actions" @click.capture="onRowActionsClickCapture">
						<!-- The bell of a row of the block: filled where notifications arrive,
								 struck through where they are muted. A row with neither draws nothing and holds
								 no room - exactly like the "create child" button of the tree, so a row of the
								 block lays out identically to the same row in the tree. -->
						<button
							v-if="hasNotifyBell"
							type="button"
							class="row-action-btn row-action-btn--notify"
							:class="{ 'is-on': isNotified, 'is-muted': isMuteInEffect }"
							:title="notifyLabel"
							:aria-label="messages.notifyState"
							:aria-pressed="isNotified.toString()"
							@click="onToggleNotify($event)"
						>
							<BIcon :name="notifyIcon" :size="16" />
						</button>
						<button
							v-if="canCreateChild && !isMobileRow"
							class="row-action-btn row-action-btn--create"
							type="button"
							:title="messages.createChildDocument"
							:aria-label="messages.createChildDocument"
							data-testid="note-sidebar-doc-create-child"
							@click="onCreateChild"
						>
							<BIcon name="plus-l" :size="20" />
						</button>
						<button
							v-if="showFavoriteToggle"
							class="row-action-btn row-action-btn--favorite"
							:class="{ 'is-on': isFavorite }"
							type="button"
							:title="favoriteLabel"
							:aria-label="messages.favoriteState"
							:aria-pressed="isFavorite.toString()"
							data-testid="note-sidebar-doc-favorite"
							@click="onToggleFavorite($event)"
						>
							<BIcon :name="isFavorite ? Solid.FAVORITE : Outline.FAVORITE" :size="16" />
						</button>
						<ActionMenuButton
							v-if="hasRowMenu"
							ref="rowMenu"
							class="row-action-btn row-action-btn--menu"
							:get-items="getRowMenuItems"
							:menu-key="rowMenuKey"
							:service="noteRowMenu.service"
							:aria-label="rowMenuLabel"
							:size="20"
							test-id="note-sidebar-row-menu"
							@open="onRowMenuOpen"
							@close="onRowMenuClose"
						/>
					</span>
				</span>
			</div>
			<ExpandTransition :loading="isLoadingChildren(doc.collectionId, doc.id)">
			<ul
				v-if="isExpanded"
				:ref="registerBranch"
				class="tree-branch tree-children"
				role="group"
				v-on="branchDragHandlers"
			>
				<li v-if="isBranchStubbed" class="tree-branch__stub" :style="branchStubStyle" aria-hidden="true"></li>
				<template v-else>
				<!-- Move-only group: a row dragged to another place travels there instead of jumping (the
						 same 120ms the favorites block uses). No enter or leave here - appearing and
						 disappearing branches are already animated by ExpandTransition around this list. -->
				<li
					v-if="branchRows.head > 0"
					:ref="registerHeadSpacer"
					class="tree-branch__stub"
					:style="{ height: branchRows.head + 'px' }"
					aria-hidden="true"
				></li>
				<TransitionGroup name="sidebar-row" :css="!isMotionHeld()">
				<tree-node
					v-for="child in branchRows.rows"
					:key="child.id"
					:doc="child"
					:gap-before="branchRows.gaps[child.id] ?? 0"
					:gap-ref="childGapRef(child)"
					:level="level + 1"
					:selected-doc-id="selectedDocId"
					:expanded-docs="expandedDocs"
					:get-children="getChildren"
					:is-loading-children="isLoadingChildren"
					:has-next-children="hasNextChildren"
					:can-edit-document="canEditDocument"
					:can-manage-document="canManageDocument"
					:is-document-favorite="isDocumentFavorite"
					:toggle-document-favorite="toggleDocumentFavorite"
					:notify-state-of="notifyStateOf"
					:toggle-notify="toggleNotify"
					:branch-error-of="branchErrorOf"
					:messages="messages"
					:doc-drag-item="docDragItem"
					:doc-drop-target="docDropTarget"
					:file-drop-target="fileDropTarget"
					:renaming-doc-id="renamingDocId"
					:tree-namespace="treeNamespace"
					:row-context="rowContext"
					:can-move-document="canMoveDocument"
					:drag-scope="dragScope"
					:is-target-disabled="isTargetDisabled"
					:target-description-of="targetDescriptionOf"
					:focused-doc-id="focusedDocId"
					@toggle="(doc, options) => $emit('toggle', doc, options)"
					@open="$emit('open', $event)"
					@prefetch-children="$emit('prefetch-children', $event)"
					@load-more="$emit('load-more', $event)"
					@start-drag="$emit('start-drag', $event)"
					@branch-drag-enter="$emit('branch-drag-enter', $event)"
					@branch-drag-over="$emit('branch-drag-over', $event)"
					@branch-drop="$emit('branch-drop', $event)"
					@end-drag="$emit('end-drag')"
					@create-child="(doc, options) => $emit('create-child', doc, options)"
					@rename-doc="$emit('rename-doc', $event)"
					@delete-doc="$emit('delete-doc', $event)"
					@confirm-rename-doc="$emit('confirm-rename-doc', $event)"
					@cancel-rename-doc="$emit('cancel-rename-doc')"
					@file-drag-over="$emit('file-drag-over', $event)"
					@file-drop="$emit('file-drop', $event)"
					@retry-branch="$emit('retry-branch', $event)"
					@move-by-keyboard="$emit('move-by-keyboard', $event)"
					@select="$emit('select', $event)"
				/>
				</TransitionGroup>
				<li
					v-if="branchRows.tail > 0"
					:ref="registerTailSpacer"
					class="tree-branch__stub"
					:style="{ height: branchRows.tail + 'px' }"
					aria-hidden="true"
				></li>
				<li v-if="isLoadingChildren(doc.collectionId, doc.id)" class="sidebar-muted" role="none">
					<SidebarLoader :level="loaderLevel" :tree-level="childTreeLevel" />
				</li>
				<!-- The failure of a nested branch stays in the row that opened it, with the same
						 second attempt a top-level row of the block offers. -->
				<li
					v-if="branchError !== null"
					class="sidebar-muted sidebar-muted--flow favorites-empty"
					:style="branchErrorStyle"
					v-bind="branchErrorAttrs"
				>
					{{ branchError }}
					<button type="button" class="favorites-retry" @click="$emit('retry-branch', doc)">
						{{ messages.favoritesRetry }}
					</button>
				</li>
				<li
					v-if="hasNextChildren(doc.collectionId, doc.id)"
					class="doc-load-more-sentinel js-doc-load-more-sentinel"
					:data-collection-id="doc.collectionId"
					:data-parent-id="doc.id"
					:data-tree-namespace="treeNamespace"
					role="none"
					aria-hidden="true"
				/>
				</template>
			</ul>
			</ExpandTransition>
		</li>
	`
	};

	// The "..." of the row of a knowledge base: one menu for the row in the tree and the row in the favorites
	// block. The star of the row is its first item, archive and delete follow for a moderator of the base.
	// On the phone the row of the tree has no "+": "create article" comes first in its menu instead.
	// In the application on the phone the same items open in the native sheet.
	const CollectionRowMenu = {
		name: 'CollectionRowMenu',
		components: {
			ActionMenuButton: note_ui_actionMenu.ActionMenuButton
		},
		inject: {
			noteRowMenu: {
				default: null
			},
			noteRowSheet: {
				default: null
			}
		},
		props: {
			// The base as the row knows it: id, title and the right of the base page, with its state.
			collection: {
				type: Object,
				required: true
			},
			isFavorite: {
				type: Boolean,
				default: false
			},
			// Answers whether the base is in the favorites now, as the store does.
			toggleFavorite: {
				type: Function,
				required: true
			},
			// Creates an article at the root of the base; none - no such item.
			createDocument: {
				type: Function,
				default: null
			},
			menuKey: {
				type: String,
				required: true
			}
		},
		emits: ['open', 'close'],
		computed: {
			label() {
				return rowMenuLabel('collection', this.collection.title);
			},
			hasNativeSheet() {
				return this.noteRowSheet?.isMobile?.() === true && this.noteRowSheet.port?.isNative?.() === true;
			}
		},
		methods: {
			opener() {
				return this.$refs.button?.$el ?? null;
			},
			getMenu() {
				const rights = resolveCollectionRowRights({
					canManagePermissions: this.collection.canManagePermissions,
					isArchived: this.collection.isArchived,
					rightsPending: this.collection.rightsPending
				});
				const entries = buildDocumentRowMenu({
					entityType: 'collection',
					rights,
					isFavorite: this.isFavorite,
					canCreateDocument: main_core.Type.isFunction(this.createDocument)
				});
				const handlers = this.noteRowMenu?.handlers ?? {};
				// The right the menu was built on goes with the base: the actions do not ask for it again.
				const target = () => ({
					id: Number(this.collection.id),
					name: String(this.collection.title ?? ''),
					canManagePermissions: rights.canDelete
				});
				const opener = () => ({
					opener: this.opener()
				});
				return {
					entries,
					handlers: {
						createDocument: () => this.createDocument?.(),
						favorite: () => this.switchFavorite(),
						archive: () => handlers.archiveCollection?.(target(), opener()),
						delete: () => handlers.removeCollection?.(target(), opener())
					}
				};
			},
			// Composed at the press, from the right and the state the row has right now.
			getItems() {
				const {
					entries,
					handlers
				} = this.getMenu();
				return toActionMenuItems(entries, handlers, buildRowMenuMessages());
			},
			// The press reaches the button first in the capture phase: the web menu stays shut.
			onClickCapture(event) {
				if (!this.hasNativeSheet) {
					return;
				}
				event.preventDefault();
				event.stopImmediatePropagation();
				void this.openSheet();
			},
			async openSheet() {
				const {
					entries,
					handlers
				} = this.getMenu();
				const choice = await this.noteRowSheet.port.open(toRowSheetSpec(entries, {
					title: String(this.collection.title ?? ''),
					emoji: this.collection.emoji,
					collection: true,
					messages: buildRowMenuMessages()
				}));
				const handler = choice ? handlers[choice.itemId] : null;
				if (main_core.Type.isFunction(handler)) {
					handler();
				}
			},
			switchFavorite() {
				const wasOn = this.isFavorite;
				return settleRowSwitch(() => this.toggleFavorite(), {
					opener: this.opener(),
					title: this.collection.title,
					wasOn,
					onCode: 'NOTE_SIDEBAR_FAVORITE_ADDED_ARIA',
					offCode: 'NOTE_SIDEBAR_FAVORITE_REMOVED_ARIA',
					isDone: isFavorite => main_core.Type.isBoolean(isFavorite) && isFavorite !== wasOn
				});
			},
			onOpen() {
				// The press that opened the menu of another row may as well have closed this one.
				this.$emit(this.$refs.button?.expanded === true ? 'open' : 'close');
			}
		},
		template: `
		<ActionMenuButton
			ref="button"
			:get-items="getItems"
			:menu-key="menuKey"
			:service="noteRowMenu?.service"
			:aria-label="label"
			:size="20"
			test-id="note-sidebar-row-menu"
			@click.capture="onClickCapture"
			@open="onOpen"
			@close="$emit('close')"
		/>
	`
	};

	// Shared by the search row and the collapsed rail: both need the same rights branching -
	// two rights open a menu, a single right runs its action straight away. In the application the menu is
	// the web one too: the form it opens takes the keyboard only while the last touch was on the page.
	const SidebarCreateButton = {
		name: 'SidebarCreateButton',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			state: {
				type: Object,
				required: true
			},
			actions: {
				type: Object,
				required: true
			},
			// `row` - square air button in the search row; `rail` - 44px icon button of the rail.
			variant: {
				type: String,
				default: 'row'
			}
		},
		data() {
			return {
				actionMenuService: ui_vue3.markRaw(new note_ui_actionMenu.ActionMenuService({
					popupClass: 'note-action-menu'
				}))
			};
		},
		computed: {
			canCreateCollection() {
				return Boolean(this.state?.permissions?.canEditCollections);
			},
			canCreateDocument() {
				return Boolean(this.state?.permissions?.hasManageableCollection);
			},
			isVisible() {
				return this.canCreateCollection || this.canCreateDocument;
			},
			label() {
				if (this.canCreateCollection && this.canCreateDocument) {
					return main_core.Loc.getMessage('NOTE_SIDEBAR_CREATE_MENU') || '';
				}
				if (this.canCreateDocument) {
					return main_core.Loc.getMessage('NOTE_SIDEBAR_CREATE_DOCUMENT_MENU') || '';
				}
				return main_core.Loc.getMessage('NOTE_SIDEBAR_CREATE_COLLECTION_MENU') || '';
			},
			buttonClass() {
				return this.variant === 'rail' ? 'sidebar-rail__btn' : 'sidebar-search-row__create ui-btn --air --with-icon ui-btn-md --style-plain-accent ui-btn-collapsed';
			},
			iconSize() {
				return this.variant === 'rail' ? 22 : 20;
			}
		},
		beforeUnmount() {
			if (this.actionMenuService) {
				this.actionMenuService.destroy();
			}
		},
		methods: {
			onClick(event) {
				if (this.canCreateCollection && this.canCreateDocument) {
					this.openCreateMenu(event.currentTarget);
					return;
				}
				if (this.canCreateDocument) {
					void this.actions?.createDocumentFromSidebar?.();
					return;
				}
				if (this.canCreateCollection) {
					void this.actions?.createCollection?.();
				}
			},
			createMenuItems() {
				const collectionIcon = main_core.Tag.render`
				<span class="note-action-menu-icon sidebar-search-row__menu-icon-collection note-collection-glyph"></span>
			`;
				return [{
					text: main_core.Loc.getMessage('NOTE_SIDEBAR_CREATE_DOCUMENT_MENU') || '',
					iconModifier: 'o-document-sign',
					testId: 'note-create-menu-document',
					onClick: () => {
						void this.actions?.createDocumentFromSidebar?.();
					}
				}, {
					text: main_core.Loc.getMessage('NOTE_SIDEBAR_CREATE_COLLECTION_MENU') || '',
					iconElement: collectionIcon,
					testId: 'note-create-menu-collection',
					onClick: () => {
						void this.actions?.createCollection?.();
					}
				}];
			},
			openCreateMenu(bindElement) {
				this.actionMenuService.open(this.createMenuItems(), bindElement, {
					key: 'sidebar-create-button'
				});
			}
		},
		template: `
		<button
			v-if="isVisible"
			type="button"
			:class="buttonClass"
			:title="label"
			:aria-label="label"
			data-testid="note-sidebar-create"
			@click="onClick($event)"
		>
			<BIcon name="plus-l" :size="iconSize" />
		</button>
	`
	};

	const SidebarSearchRow = {
		name: 'SidebarSearchRow',
		components: {
			SidebarCreateButton,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			state: {
				type: Object,
				required: true
			},
			actions: {
				type: Object,
				required: true
			}
		},
		emits: ['open-search'],
		inject: {
			isPublicMode: {
				default: false
			}
		},
		methods: {
			focusInput() {
				this.$refs.searchButton?.focus();
			}
		},
		computed: {
			showSearchInput() {
				return !this.isPublicMode;
			},
			searchText() {
				return main_core.Loc.getMessage('NOTE_SIDEBAR_SEARCH_PLACEHOLDER') || '';
			},
			showCreateButton() {
				return Boolean(this.state?.permissions?.canEditCollections || this.state?.permissions?.hasManageableCollection);
			}
		},
		template: `
		<div
			v-if="showSearchInput || showCreateButton"
			class="sidebar-search-row"
			:class="{ 'sidebar-search-row--no-create': !showCreateButton }"
		>
			<button
				v-if="showSearchInput"
				ref="searchButton"
				type="button"
				class="note-sidebar-search note-sidebar-search-row note-sidebar-search-row--button"
				:aria-haspopup="state.isMobile ? null : 'dialog'"
				@click="$emit('open-search')"
			>
				<span class="note-sidebar-search-bg" aria-hidden="true"></span>
				<span class="note-sidebar-search-border" aria-hidden="true"></span>
				<BIcon name="o-search" :size="18" class="note-sidebar-search-icon" aria-hidden="true" />
				<span class="note-sidebar-search-input note-sidebar-search-input--placeholder">{{ searchText }}</span>
			</button>
			<SidebarCreateButton :state="state" :actions="actions" variant="row" />
		</div>
	`
	};

	// Collapsed state is a 66px rail of top-level entries instead of an empty strip. Every entry
	// but the desktop search expands the panel; sections that own a global expansion action are opened along the way,
	// the archive and the recycle bin navigate as usual.
	const SidebarRail = {
		name: 'SidebarRail',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			SidebarCreateButton
		},
		props: {
			state: {
				type: Object,
				required: true
			},
			actions: {
				type: Object,
				required: true
			},
			messages: {
				type: Object,
				required: true
			}
		},
		emits: ['expand', 'open-search'],
		// The rail is the expanded panel with the labels taken off, so it is composed from the same
		// circuit flag: what a visitor of a public link does not have there, he gets no entry to here.
		inject: {
			isPublicMode: {
				default: false
			}
		},
		computed: {
			// Mirrors SidebarRoot.personalSectionsVisible and the gate of its pinned rows.
			personalSectionsVisible() {
				return !this.isPublicMode;
			},
			// Mirrors SidebarRoot.sharedSectionVisible: no section, no entry for it.
			showShared() {
				return this.personalSectionsVisible && this.state?.sharedTreeEnabled === true;
			},
			// The same two gates SidebarSearchRow applies to the row this group stands for.
			showSearch() {
				return !this.isPublicMode;
			},
			showCreateButton() {
				if (this.isPublicMode) {
					return false;
				}
				return Boolean(this.state?.permissions?.canEditCollections || this.state?.permissions?.hasManageableCollection);
			},
			showTopGroup() {
				return this.showSearch || this.showCreateButton;
			}
		},
		methods: {
			expand() {
				this.$emit('expand');
			},
			onSearch() {
				// The search window opens over the page: the collapsed panel stays as it is.
				if (!this.state?.isMobile) {
					this.$emit('open-search');
					return;
				}
				this.$emit('expand', {
					focusSearch: true
				});
			},
			onFavorites() {
				this.expand();
				if (!this.state.favorites.sectionExpanded) {
					this.actions.setFavoritesSectionExpanded(true);
				}
			},
			onShared() {
				this.expand();
				if (!this.state.sharedSectionExpanded) {
					void this.actions.toggleSharedSection();
				}
			},
			onCollections() {
				this.expand();
				if (!this.state.collectionsSectionExpanded) {
					this.actions.toggleCollectionsSection();
				}
			},
			onArchive() {
				this.actions.navigateToArchive();
			},
			onRecycleBin() {
				this.actions.navigateToRecycleBin();
			}
		},
		template: `
		<div class="sidebar-rail">
			<template v-if="showTopGroup">
				<div class="sidebar-rail__group">
					<button
						v-if="showSearch"
						type="button"
						class="sidebar-rail__btn"
						:title="messages.search"
						:aria-label="messages.search"
						:aria-haspopup="state.isMobile ? null : 'dialog'"
						@click="onSearch"
					>
						<BIcon name="o-search" :size="22" />
					</button>
					<SidebarCreateButton :state="state" :actions="actions" variant="rail" />
				</div>
				<div class="sidebar-rail__divider" aria-hidden="true"></div>
			</template>
			<div class="sidebar-rail__group sidebar-rail__group--sections">
				<!-- Shown even with no favorites, like the sections they open; hidden in public mode. -->
				<template v-if="personalSectionsVisible">
					<button
						type="button"
						class="sidebar-rail__btn"
						:title="messages.favorites"
						:aria-label="messages.favorites"
						@click="onFavorites"
					>
						<BIcon name="o-favorite" :size="22" />
					</button>
					<div class="sidebar-rail__divider" aria-hidden="true"></div>
					<template v-if="showShared">
						<button
							type="button"
							class="sidebar-rail__btn"
							:title="messages.sharedWithMe"
							:aria-label="messages.sharedWithMe"
							@click="onShared"
						>
							<BIcon name="o-forward" :size="22" />
						</button>
						<div class="sidebar-rail__divider" aria-hidden="true"></div>
					</template>
				</template>
				<button
					type="button"
					class="sidebar-rail__btn"
					:title="messages.collections"
					:aria-label="messages.collections"
					@click="onCollections"
				>
					<span class="sidebar-rail__glyph-collection note-collection-glyph" aria-hidden="true"></span>
				</button>
			</div>
			<!-- The archive stands with the recycle bin at the foot of the rail, the pair the expanded
				 panel keeps right above its footer. -->
			<div v-if="personalSectionsVisible" class="sidebar-rail__pinned">
				<button
					type="button"
					class="sidebar-rail__btn"
					:class="{ 'is-active': state.selectedArchiveView }"
					:title="messages.archive"
					:aria-label="messages.archive"
					data-testid="note-sidebar-rail-archive"
					@click="onArchive"
				>
					<BIcon name="o-box-with-lid" :size="22" />
				</button>
				<button
					type="button"
					class="sidebar-rail__btn"
					:class="{ 'is-active': state.selectedRecycleBinView }"
					:title="messages.recycleBin"
					:aria-label="messages.recycleBin"
					data-testid="note-sidebar-rail-recyclebin"
					@click="onRecycleBin"
				>
					<BIcon name="o-trashcan" :size="22" />
				</button>
			</div>
		</div>
	`
	};

	// The import dialog is only ever reached through the footer button, so its bundle is fetched on
	// demand instead of riding along with every note page. The promise lives in module scope on
	// purpose: in component `data` Vue would wrap it in a reactive proxy.
	let dialogPromise = null;
	function ensureImportDialog() {
		if (dialogPromise === null) {
			// Drop a failed promise instead of caching it: a transient load failure must not
			// disable import for the rest of the session.
			dialogPromise = main_core.Runtime.loadExtension('note.import').then(exports => {
				const dialogClass = exports?.ImportDialog;
				if (!main_core.Type.isFunction(dialogClass)) {
					throw new TypeError('note.import extension API is not available');
				}
				return dialogClass;
			}).catch(error => {
				dialogPromise = null;
				throw error;
			});
		}
		return dialogPromise;
	}

	const SidebarFooter = {
		name: 'SidebarFooter',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			state: {
				type: Object,
				required: true
			},
			actions: {
				type: Object,
				required: true
			},
			themeActions: {
				type: Object,
				default: null
			}
		},
		emits: ['toggle-collapsed'],
		data() {
			return {
				// Fetching the extension takes a moment during which the button looks unanswered, and a
				// second click there would stack a second dialog with a polling loop of its own.
				importOpening: false,
				// The bridge is announced after the first frame, so the switch is hidden by the
				// subscription below rather than by the value read at the start.
				insideMobileShell: note_ui_mobileBridge.NoteMobileBridgeContext.get()
			};
		},
		created() {
			this.unsubscribeBridge = note_ui_mobileBridge.NoteMobileBridgeContext.subscribe(event => {
				this.insideMobileShell = event?.data?.declared === true;
			});
		},
		beforeUnmount() {
			this.unsubscribeBridge?.();
			this.unsubscribeBridge = null;
		},
		computed: {
			canEditGlobalPermissions() {
				return Boolean(this.state?.permissions?.canEditGlobalPermissions);
			},
			isMobile() {
				return Boolean(this.state?.isMobile);
			},
			canImport() {
				return Boolean(this.state?.permissions?.canImport);
			},
			importDialogOptions() {
				const permissions = this.state?.permissions;
				return {
					outlineImportEnabled: Boolean(permissions?.canImportOutline),
					wikiImportEnabled: Boolean(permissions?.canImportWiki),
					landingImportEnabled: Boolean(permissions?.canImportLanding),
					migrator: {
						canOffer: Boolean(permissions?.canOfferMigrator),
						canInstall: Boolean(permissions?.canInstallMarketApps),
						url: main_core.Type.isString(permissions?.migratorUrl) ? permissions.migratorUrl : ''
					}
				};
			},
			// An unfinished Outline run keeps the entry even while Outline is hidden: the wizard is where
			// its progress and result are shown.
			showImportEntry() {
				if (!this.canImport || this.isMobile) {
					return false;
				}
				const options = this.importDialogOptions;
				return options.outlineImportEnabled || options.wikiImportEnabled || options.landingImportEnabled || Boolean(this.state?.permissions?.hasUnfinishedOutlineImport) || options.migrator.canOffer;
			},
			isCollapsed() {
				return Boolean(this.state?.sidebarCollapsed);
			},
			importLabel() {
				return main_core.Loc.getMessage('NOTE_SIDEBAR_IMPORT_COLLECTION_MENU') || '';
			},
			permissionsLabel() {
				return main_core.Loc.getMessage('NOTE_SIDEBAR_OPEN_PERMISSIONS') || '';
			},
			toggleLabel() {
				return main_core.Loc.getMessage(this.isCollapsed ? 'NOTE_SIDEBAR_TOGGLE_EXPAND' : 'NOTE_SIDEBAR_TOGGLE_COLLAPSE') || '';
			},
			toggleIconName() {
				return this.isCollapsed ? 'chevron-right-l' : 'chevron-left-l';
			},
			hasThemeToggle() {
				// Inside the shell of the app the theme belongs to the app: a switch of ours there would
				// argue with it and write down a preference the reader never asked to change.
				if (this.insideMobileShell) {
					return false;
				}
				return main_core.Type.isPlainObject(this.themeActions) && main_core.Type.isFunction(this.themeActions.toggle);
			},
			isDarkTheme() {
				return this.themeActions?.state?.theme === 'dark';
			},
			themeIconName() {
				return this.isDarkTheme ? 'o-sun' : 'o-moon';
			},
			// The tree screen keeps only the theme switch here, and inside the app not even that: an empty
			// footer would still draw its strip and its border.
			hasButtons() {
				if (!this.isMobile) {
					return true;
				}
				return this.hasThemeToggle;
			},
			themeLabel() {
				return main_core.Loc.getMessage(this.isDarkTheme ? 'NOTE_SIDEBAR_THEME_TO_LIGHT' : 'NOTE_SIDEBAR_THEME_TO_DARK') || '';
			}
		},
		methods: {
			async openImportDialog() {
				if (this.importOpening) {
					return;
				}
				this.importOpening = true;
				try {
					const ImportDialog = await ensureImportDialog();
					const dialog = new ImportDialog({
						...this.importDialogOptions,
						onComplete: async collectionId => {
							if (main_core.Type.isFunction(this.actions?.refreshCollections)) {
								await this.actions.refreshCollections();
							}
							if (collectionId && main_core.Type.isFunction(this.actions?.navigateToWorkspace)) {
								this.actions.navigateToWorkspace(collectionId);
							}
						}
					});
					dialog.show();
				} catch (error) {
					this.notifyImportFailure();
					console.error('note.sidebar: failed to open import dialog', error);
				} finally {
					this.importOpening = false;
				}
			},
			notifyImportFailure() {
				const content = main_core.Loc.getMessage('NOTE_SIDEBAR_IMPORT_OPEN_FAILED') || '';
				if (!content) {
					return;
				}
				note_ui_notify.notifyError({
					content,
					position: 'top-right'
				});
			},
			onToggleCollapsed() {
				this.$emit('toggle-collapsed');
			},
			onToggleTheme() {
				if (this.hasThemeToggle) {
					this.themeActions.toggle();
				}
			},
			async onOpenPermissions() {
				try {
					if (main_core.Type.isFunction(note_permissions.App?.openGlobalSettings)) {
						note_permissions.App.openGlobalSettings();
						return;
					}
				} catch (error) {
					console.error('note.sidebar: failed to open permissions', error);
				}
				const sidePanel = main_sidepanel.SidePanel?.Instance || null;
				if (sidePanel && main_core.Type.isFunction(sidePanel.open)) {
					sidePanel.open('/note/settings/permissions/', {
						cacheable: false
					});
				}
			}
		},
		template: `
		<footer v-if="hasButtons" class="sidebar-footer" :class="{ 'is-collapsed': isCollapsed }">
			<button
				v-if="canEditGlobalPermissions && !isMobile"
				type="button"
				class="sidebar-footer__btn"
				:title="permissionsLabel"
				:aria-label="permissionsLabel"
				data-testid="note-sidebar-permissions"
				@click="onOpenPermissions"
			>
				<BIcon class="sidebar-footer__icon" name="o-settings" :size="24" />
			</button>
			<button
				v-if="showImportEntry"
				type="button"
				class="sidebar-footer__btn"
				:title="importLabel"
				:aria-label="importLabel"
				data-testid="note-sidebar-import"
				@click="openImportDialog"
			>
				<BIcon class="sidebar-footer__icon" name="o-download" :size="24" />
			</button>
			<button
				v-if="hasThemeToggle"
				type="button"
				class="sidebar-footer__btn sidebar-footer__btn--theme"
				:title="themeLabel"
				:aria-label="themeLabel"
				:aria-pressed="isDarkTheme.toString()"
				data-testid="note-sidebar-theme"
				@click="onToggleTheme"
			>
				<BIcon class="sidebar-footer__icon" :name="themeIconName" :size="24" />
			</button>
			<button
				v-if="!isMobile"
				type="button"
				class="sidebar-footer__btn sidebar-footer__btn--toggle"
				:title="toggleLabel"
				:aria-label="toggleLabel"
				:aria-pressed="isCollapsed.toString()"
				data-testid="note-sidebar-collapse"
				@click="onToggleCollapsed"
			>
				<BIcon class="sidebar-footer__icon" :name="toggleIconName" :size="24" />
			</button>
		</footer>
	`
	};

	function normalizeParentId(parentId) {
		if (parentId === null || parentId === undefined || parentId === '') {
			return null;
		}
		const normalized = Number(parentId);
		return Number.isFinite(normalized) ? normalized : null;
	}
	function keyOf$2(collectionId, parentId = null) {
		const normalizedCollectionId = Number(collectionId);
		const normalizedParentId = normalizeParentId(parentId);
		return `${normalizedCollectionId}:${normalizedParentId === null ? 'root' : normalizedParentId}`;
	}

	// Accessible-tree ("Shared with me") branch namespace. The `shared:` prefix keeps these keys from
	// ever colliding with the regular collection branches living in the parallel docsByParent store.
	function sharedKey(collectionId, parentId = null) {
		const normalizedCollectionId = Number(collectionId);
		const normalizedParentId = normalizeParentId(parentId);
		return `shared:${normalizedCollectionId}:${normalizedParentId === null ? 'root' : normalizedParentId}`;
	}

	// Inverse of sharedKey: a stored branch key back into the coordinates its readers speak. Kept next
	// to the builder so the two cannot drift apart. Returns null for anything not of this namespace.
	function parseSharedKey(key) {
		const match = /^shared:(\d+):(root|\d+)$/.exec(String(key));
		if (match === null) {
			return null;
		}
		return {
			collectionId: Number(match[1]),
			parentId: match[2] === 'root' ? null : Number(match[2])
		};
	}

	// Favorites block key. The block holds rows of two kinds whose ids come from different tables, so
	// the type is part of the key. One definition for the index and the pending toggles - they must never
	// disagree on the shape of a key.
	function favoriteKey(entityType, entityId) {
		return `${entityType}:${Number(entityId)}`;
	}

	// [P2] Expansion inside the block is a property of a PLACE, not of an object: the same document can
	// be a row of the block and, at the same time, hang inside the branch of an ancestor that is also in
	// the list. Keyed by the object alone, opening it in one of those places opened it in the other -
	// branches came apart somewhere else on the screen while the user was working inside one subtree.
	// `scope` is the key of the top-level row the place belongs to; a top-level row itself has none.
	function favoriteExpandKey(entityType, entityId, scope = '') {
		const key = favoriteKey(entityType, entityId);
		return scope === '' ? key : `${scope}/${key}`;
	}

	// What a reader hears after moving an article from the keyboard: the move itself, or the edge where there is
	// nowhere further to go. One wording for a row of the tree and a nested row of the favorites block.
	function documentMoveAnnouncement(result, doc, messages) {
		if (result === null) {
			return messages.keyboardMoveEdge;
		}
		const phrase = {
			up: messages.keyboardMovedUp,
			down: messages.keyboardMovedDown,
			in: messages.keyboardMovedIn,
			out: messages.keyboardMovedOut
		}[result.direction] ?? '';
		return String(phrase).replace('#TITLE#', String(doc.title ?? '')).replace('#TARGET#', String(result.targetTitle ?? ''));
	}

	// Two presses of the move shortcut within a third of a second used to give one move and two words
	// about it: the second press was planned against the tree the first one had not changed yet, both
	// asked for the same place, and the reader heard a move that never happened. So the moves go one
	// after another - the next one starts on the tree the previous one left behind.
	let chain = Promise.resolve();
	function queueMove(task) {
		const done = chain.then(task, task);
		chain = done.catch(() => {});
		return done;
	}

	// The order of the block is the reader's own, and until now it could only be changed by dragging.
	const MOVE_BY_KEY = Object.freeze({
		ArrowUp: KeyboardMove.UP,
		ArrowDown: KeyboardMove.DOWN
	});
	const MOVE_SHORTCUTS = 'Control+Shift+ArrowUp Control+Shift+ArrowDown';

	// What a branch row with no record of its own reads as - see nestedNotifyState.
	// A row of the block has no id of its own that is unique on the page: the same article may stand twice.
	let nameIdSequence = 0;
	function nextNameId() {
		nameIdSequence += 1;
		return `note-sidebar-favorite-name-${nameIdSequence}`;
	}
	const NESTED_NOTIFY_EMPTY = Object.freeze({
		subscribed: false,
		mode: null,
		muted: false,
		inherited: false
	});

	// One row of the favorites block. The row carries no URL - the address is built here,
	// exactly as it is for every other tree row. A row with nested documents opens into its branch: the
	// branch is read from the namespace the server named in expandVia, and drawn by the tree's own row
	// component so nested rows behave like tree rows, stars included.
	const FavoriteRow = {
		name: 'FavoriteRow',
		components: {
			ActionMenuButton: note_ui_actionMenu.ActionMenuButton,
			BIcon: ui_iconSet_api_vue.BIcon,
			CollectionRowMenu,
			ExpandTransition,
			SidebarLoader,
			SubscriptionBellView: note_ui_documentHistory.SubscriptionBellView,
			TreeNode
		},
		props: {
			item: {
				type: Object,
				required: true
			},
			state: {
				type: Object,
				required: true
			},
			actions: {
				type: Object,
				required: true
			},
			messages: {
				type: Object,
				required: true
			},
			isActive: {
				type: Boolean,
				default: false
			},
			// Design-system context for the teleported depth popover - see FavoritesSection.
			popoverClass: {
				type: String,
				default: ''
			},
			// The star of a nested row: one implementation, handed down from the sidebar root the same way
			// the tree hands it to TreeNode.
			isDocumentFavorite: {
				type: Function,
				required: true
			},
			toggleDocumentFavorite: {
				type: Function,
				required: true
			}
		},
		inject: {
			noteScheduleTreeMetrics: {
				default: null
			},
			// The base of the addresses of the circuit the shell runs in; the combat one by
			// default, so nothing changes where no base is provided.
			noteRouterBase: {
				default: '/note/'
			},
			// The "..." menu in place of the star and the bell - see TreeNode.
			noteRowMenu: {
				default: null
			},
			noteIndentStep: {
				default: null
			},
			noteRename: {
				default: null
			},
			noteIsMobile: {
				default: null
			},
			// The sheet of the row in the mobile layout - see TreeNode.
			noteRowSheet: {
				default: null
			}
		},
		// The rows of the branch read the state of this row for their menus, and key them by its place.
		provide() {
			return {
				noteRowStates: () => ({
					collectionArchived: this.item?.collectionArchived === true,
					rightsPending: this.item?.rightsPending === true
				}),
				noteRowMenuScope: () => this.rowMenuScope
			};
		},
		data() {
			return {
				isRowMenuOpen: false,
				nameId: nextNameId(),
				renameCancelled: false,
				renameSaving: false,
				renameReturnFocus: false,
				renameAfterSheet: false
			};
		},
		// The same pair of hooks a tree row keeps, and for the same reason: the title is capped against the
		// visible right edge by a measure pass in the sidebar root, and only the row knows when it appeared
		// or when its controls changed width. Rows of the block change without the root re-rendering - a
		// page loaded, the mode switched - and an uncapped title runs on under the star.
		mounted() {
			this.noteScheduleTreeMetrics?.();
			this.syncLongPress();
		},
		beforeUnmount() {
			this.unbindLongPress?.();
			this.unbindLongPress = null;
			this.stopRenameFocus?.();
		},
		updated() {
			this.noteScheduleTreeMetrics?.();
		},
		emits: ['open'],
		computed: {
			Outline: () => ui_iconSet_api_vue.Outline,
			Solid: () => ui_iconSet_api_vue.Solid,
			isCollection() {
				return this.item.entityType === 'collection';
			},
			// Without an emoji a base keeps its book and an article its file.
			rowEmoji() {
				return main_core.Type.isStringFilled(this.item.emoji) ? this.item.emoji : null;
			},
			// Which of the two lists this row stands in (STATE-01). The rows are the same component in both,
			// and what the mode changes is what the row may be DONE to: the notifications list carries no
			// membership of the favorites and no order of its own.
			isNotificationsMode() {
				return this.state.favorites.mode === FAVORITES_MODE_NOTIFICATIONS;
			},
			href() {
				const id = Number(this.item?.entityId);
				if (!Number.isFinite(id) || id <= 0) {
					return '';
				}
				return this.isCollection ? `${this.noteRouterBase}workspace/${id}/` : `${this.noteRouterBase}document/${id}/`;
			},
			// Scope the row's subscription is written in: the map of shipped modes is read per scope, and
			// a knowledge base and a document are two different scopes of it.
			notifyScope() {
				return this.isCollection ? note_ui_documentHistory.SUBSCRIPTION_SCOPE_COLLECTION : note_ui_documentHistory.SUBSCRIPTION_SCOPE_DOCUMENT;
			},
			// MODES-01 / Q-1: a direct row in a shipped mode, and only that. A row of a mode outside the
			// shipping delivers nothing, so reading it as on would promise notifications that never arrive -
			// it reads as off instead, and one press rewrites it into the shipped mode (set() upserts).
			// Derived from the row's own fields rather than taken from the DTO's `notified`, which the
			// server now answers by this very rule: a page cached before the rule changed still draws right.
			isNotified() {
				return this.item?.notify?.subscribed === true && note_ui_documentHistory.isShippedSubscriptionMode(this.notifyScope, this.item?.notify?.mode);
			},
			notifyLabel() {
				if (this.isMuted) {
					return this.messages.notifyOn;
				}
				return this.isNotified ? this.messages.notifyOff : this.messages.notifyOn;
			},
			// Coverage from above is a state of the row only while `muted` is shipped: the inherited and muted
			// layouts of the control exist to suppress that coverage, and coverage nothing can suppress has
			// nothing to offer. Read from the map, like the gate of the nested rows and the one of the bell of
			// the activity line, so returning `muted` to the shipping brings the state back by itself - same
			// rule and same terms as SubscriptionBellComponent.isCovered.
			isCovered() {
				return this.item?.notify?.inherited === true && note_ui_documentHistory.isShippedSubscriptionMode(this.notifyScope, note_ui_documentHistory.SUBSCRIPTION_MODE_MUTED);
			},
			// Only while there is coverage to suppress: the negative row survives the covering subscription
			// being switched off, and on its own it mutes nothing (same rule in SubscriptionBellView), so a
			// mute outside the shipping reads as plain "off" instead of drawing a third state `aria-pressed`
			// has no way to tell apart.
			isMuted() {
				return this.item?.notify?.muted === true && this.isCovered;
			},
			notifyIcon() {
				if (this.isMuted) {
					return ui_iconSet_api_vue.Outline.NOTIFICATION_OFF;
				}
				return this.isNotified ? ui_iconSet_api_vue.Solid.NOTIFICATION : ui_iconSet_api_vue.Outline.NOTIFICATION;
			},
			// The star of the row. A row of the favorites list is in it by construction; a row of the
			// notifications list may or may not be, and the answer is the index every list and the tree
			// share (fed from `isFavorite` of DTO-01, so a page nobody loaded cannot make it read false).
			isFavoriteRow() {
				return !this.isNotificationsMode || this.state.favorites.isFavorite(this.item.entityType, Number(this.item.entityId));
			},
			// Bootstrap flag off the sidebar root state - with the notifications option off the block has
			// no bells at all, neither on its rows nor inside their branches.
			notificationsEnabled() {
				return this.state.notificationsEnabled === true;
			},
			// MODES-01: a bell is offered only where the shipping has a mode to write and the option
			// leaves the feature on. An article is followed with `self`, so its row carries one; a
			// knowledge base is subscribed with `all` alone and `all` is not shipped, so its row carries
			// no bell whatever the option says. Read from the policy, so widening the shipping brings the
			// bell back without touching this component.
			hasNotifyBell() {
				return note_ui_documentHistory.hasSubscriptionSurface(this.notifyScope, this.notificationsEnabled);
			},
			// A row with nested documents has a depth to choose, so its bell opens the popover of
			// the editor. Everything else - a document with nothing under it, a knowledge base - is one press.
			// A depth is a `subtree` row, and while that mode is not shipped there is nothing to choose: the
			// row takes the plain toggle form the block already has.
			hasNotifyDepth() {
				return !this.isCollection && this.item?.hasChildren === true && note_ui_documentHistory.isShippedSubscriptionMode(note_ui_documentHistory.SUBSCRIPTION_SCOPE_DOCUMENT, note_ui_documentHistory.SUBSCRIPTION_MODE_SUBTREE);
			},
			// The state surface the control draws from. The control is presentational and normalizes nothing
			// itself, so both of its hosts owe it the same shape, already brought to the shipped modes: this
			// is SubscriptionBellComponent.bellState written over the DTO of the row instead of over the
			// component's own fields. Handing the raw `notify` over instead would let a row of an unshipped
			// mode light the bell up here while the activity line reads the very same row as off.
			bellState() {
				const notify = this.item?.notify ?? null;
				const inherited = notify?.inherited === true;
				return {
					mode: this.isNotified ? String(notify?.mode || '') : null,
					subscribed: this.isNotified,
					muted: this.isMuted,
					inherited: this.isCovered,
					inheritedSource: inherited ? String(notify?.inheritedSource || '') : null,
					inheritedTitle: inherited ? String(notify?.inheritedTitle || '') : ''
				};
			},
			isNotifySaving() {
				return this.state.favorites.isNotifyPending(this.item.entityType, Number(this.item.entityId));
			},
			// hasChildren is the whole answer about the chevron of a document; a branch already read
			// keeps it after the last child left, so the row can still be closed. A knowledge base carries its
			// chevron whether it holds anything or not - the row it has in the knowledge-bases block does, and
			// one base is not to be drawn two ways in one panel.
			canExpand() {
				return this.isCollection || this.item?.hasChildren === true || this.children.length > 0;
			},
			// A row of the block is the first level of the favorites tree, named by its title link.
			rowTreeAttrs() {
				return {
					role: 'treeitem',
					'aria-level': 1,
					'aria-expanded': this.canExpand ? String(this.isExpanded) : null,
					'aria-selected': String(this.isActive),
					'aria-labelledby': this.nameId
				};
			},
			isExpanded() {
				return this.state.favorites.isExpanded(this.item.entityType, Number(this.item.entityId));
			},
			expandLabel() {
				return this.isExpanded ? this.messages.favoriteCollapse : this.messages.favoriteExpand;
			},
			// [P2] Scope of every expansion inside this row's branch. A document starred twice - as a row of
			// its own and as a descendant of another row - must open in one place without opening in the
			// other, and the scope is what tells the two places apart (see favoriteExpandKey).
			rowScope() {
				return favoriteKey(this.item.entityType, Number(this.item.entityId));
			},
			// Expansion of the documents inside THIS branch, in the shape TreeNode reads it.
			branchExpandedDocs() {
				return this.state.favorites.expandedDocsByRow[this.rowScope] ?? {};
			},
			// expandVia: a document seen only through a personal grant lives in the accessible-tree
			// namespace, and the regular branch action would turn its owner down.
			isSharedBranch() {
				return !this.isCollection && this.item?.expandVia === 'accessibleTree';
			},
			// A knowledge base opens its root branch, a document its own.
			branchCollectionId() {
				return Number(this.isCollection ? this.item.entityId : this.item.collectionId);
			},
			branchParentId() {
				return this.isCollection ? null : Number(this.item.entityId);
			},
			children() {
				return this.getBranchChildren(this.branchCollectionId, this.branchParentId);
			},
			// A nested row is moved within this branch alone.
			dragBoundary() {
				return {
					scope: this.rowScope,
					collectionId: this.branchCollectionId,
					parentId: this.branchParentId
				};
			},
			// The drag and its target reach the branch only while the drag is of this branch: the same article may
			// stand in another branch of the block and in the tree, and only the place it was picked up in shows it.
			branchDocDragItem() {
				const item = this.state.docDragItem;
				return item?.boundary?.scope === this.rowScope ? item : null;
			},
			branchDocDropTarget() {
				const target = this.state.docDropTarget;
				return target?.scope === this.rowScope ? target : null;
			},
			isBranchLoading() {
				return this.isBranchChildrenLoading(this.branchCollectionId, this.branchParentId);
			},
			hasNextBranchPage() {
				return this.hasNextBranchChildren(this.branchCollectionId, this.branchParentId);
			},
			// The top-level row of the block owns no scope: its place IS the scope of everything below it.
			branchError() {
				return this.state.favorites.branchError(this.item.entityType, Number(this.item.entityId));
			},
			// The notice stands at the level of the branch rows, as the failure of a branch in the tree does.
			branchErrorStyle() {
				const step = Number(this.noteIndentStep?.());
				return {
					paddingLeft: `${16 + (Number.isFinite(step) && step > 0 ? step : indentStepFor(false))}px`
				};
			},
			// Routes the load-more sentinel of the branch to the loader of the matching namespace.
			treeNamespace() {
				return this.isSharedBranch ? 'shared' : 'collection';
			},
			sentinelParentId() {
				return this.branchParentId === null ? 'root' : String(this.branchParentId);
			},
			// Order is a property of the favorites list alone: the subscriptions list keeps none, so there is
			// nothing for its rows to be reordered against.
			canDrag() {
				// A row the server has not named yet has no id to reorder by: the order is written in row ids.
				return !this.isNotificationsMode && this.item?.isProvisional !== true;
			},
			moveShortcuts() {
				return this.canDrag ? MOVE_SHORTCUTS : null;
			},
			isDragSource() {
				const dragItem = this.state.favorites.dragItem;
				return Boolean(dragItem) && Number(dragItem.id) === Number(this.item.id);
			},
			isDropTarget() {
				const target = this.state.favorites.dropTarget;
				return Boolean(target) && Number(target.id) === Number(this.item.id);
			},
			dropClass() {
				if (!this.isDropTarget) {
					return '';
				}
				if (this.state.favorites.dropTarget.placement === 'before') {
					return 'is-drop-before';
				}

				// An open branch stands between this row and the next one: the line goes under the branch,
				// drawn on the wrapper, or it would promise a gap where there is none.
				return this.isExpanded ? '' : 'is-drop-after';
			},
			isDropAfterExpanded() {
				return this.isDropTarget && this.state.favorites.dropTarget.placement === 'after' && this.isExpanded;
			},
			canEditNestedDocument() {
				return this.isSharedBranch ? this.actions.canEditSharedDocument : this.actions.canEditDocument;
			},
			// The right a branch row has of its own, else the one of this row: a branch of a base outside the
			// loaded pages of the tree knows its right only from here. Lent within the same live base of an
			// own branch, and not while the right is being read again.
			canManageNestedDocument() {
				const ownRight = this.isSharedBranch ? this.actions.canManageSharedDocument : this.actions.canManageDocument;
				if (!this.hasRowMenu || this.isSharedBranch) {
					return ownRight;
				}
				return doc => Boolean(ownRight(doc)) || Number(doc?.collectionId) === this.branchCollectionId && this.item?.canEditCollection === true && this.item?.collectionArchived !== true && this.item?.rightsPending !== true;
			},
			hasRowMenu() {
				return this.noteRowMenu?.isEnabled?.() === true;
			},
			// The row of an article in the mobile layout; the row of a base keeps its own menu.
			hasRowSheet() {
				return this.hasRowMenu && !this.isCollection && this.noteRowSheet?.isMobile?.() === true;
			},
			hasLongPress() {
				return this.hasRowSheet && !this.isRenaming;
			},
			// A long press of a finger on a draggable row starts a drag on the phone instead of the menu.
			isRowDraggable() {
				return this.canDrag && !this.isRenaming && !(this.hasLongPress && isTouchScreen());
			},
			isMobileRow() {
				return this.noteIsMobile?.() === true;
			},
			// The place of the row: the same object stands in both lists, and each keeps a menu of its own.
			rowMenuScope() {
				const list = this.isNotificationsMode ? FAVORITES_MODE_NOTIFICATIONS : FAVORITES_MODE_FAVORITES;
				return `${list}:${this.rowScope}`;
			},
			rowMenuLabel() {
				return rowMenuLabel('document', this.item.title);
			},
			// The base of the row as its menu reads it: the same menu the row of the base has in the tree.
			// The same item as in the tree, for the same right: the base is edited and lives.
			rowCollection() {
				return {
					id: Number(this.item.entityId),
					title: this.item.title,
					emoji: this.rowEmoji,
					canManagePermissions: this.item.canManagePermissions,
					isArchived: this.item.collectionArchived,
					rightsPending: this.item.rightsPending
				};
			},
			rowRenameKey() {
				return `${this.rowMenuScope}:favorite:${Number(this.item.id)}`;
			},
			isRenaming() {
				return this.noteRename !== null && this.noteRename.rowKey() === this.rowRenameKey;
			},
			canRenameRow() {
				return this.noteRename !== null && !this.isCollection && this.item.canEdit === true && this.item.isArchived !== true && this.item.rightsPending !== true;
			}
		},
		watch: {
			hasLongPress() {
				this.syncLongPress();
			},
			// See TreeNode.
			isRenaming(value) {
				this.renameCancelled = false;
				this.stopRenameFocus?.();
				this.stopRenameFocus = null;
				if (!value && this.renameReturnFocus) {
					this.renameReturnFocus = false;
					this.$nextTick(() => this.$refs.titleLink?.focus());
				}
				if (value) {
					const afterSheet = this.renameAfterSheet;
					this.$nextTick(() => {
						this.stopRenameFocus = focusRenameField(() => this.$refs.renameInput, {
							afterSheet
						});
					});
				}
				this.renameAfterSheet = false;
			}
		},
		methods: {
			// See TreeNode.
			onRenameInputMounted(vnode) {
				const input = vnode.el;
				input.value = String(this.item.title ?? '');
			},
			startRename() {
				if (this.canRenameRow) {
					this.noteRename.start(this.toRowDocument(), this.rowRenameKey);
				}
			},
			canRenameByDoubleClick() {
				return this.canRenameRow && window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches === true;
			},
			onTitleMouseDown(event) {
				if (event.detail > 1 && this.canRenameByDoubleClick()) {
					event.preventDefault();
				}
			},
			onTitleDoubleClick(event) {
				if (this.canRenameByDoubleClick()) {
					event.preventDefault();
					this.startRename();
				}
			},
			// See TreeNode.
			onRenameKeyEnter(event) {
				if (!isApplyingEnter(event)) {
					return;
				}
				event.preventDefault();
				this.applyRename();
			},
			applyRename() {
				// A finger needs no focus back on the row: on a phone it would only draw the ring of the focus.
				this.renameReturnFocus = !this.isMobileRow;
				this.$refs.renameInput?.blur();
			},
			onRenameKeyEscape(event) {
				event.preventDefault();
				this.renameCancelled = true;
				this.renameReturnFocus = true;
				this.$refs.renameInput?.blur();
			},
			// Nothing unchanged goes to the server, and a failed save leaves the field open as typed.
			async onRenameBlur(event) {
				if (this.renameSaving || !this.isRenaming) {
					return;
				}
				const value = event.target.value.trim();
				if (this.renameCancelled || value === '' || value === String(this.item.title ?? '')) {
					this.noteRename.cancel();
					return;
				}
				this.renameSaving = true;
				const saved = await this.noteRename.save(this.toRowDocument(), value).finally(() => {
					this.renameSaving = false;
				});
				if (!saved && this.isRenaming) {
					this.renameReturnFocus = false;
					this.$refs.renameInput?.focus();
				}
			},
			// One read path per namespace, shared by the row and by every level under it.
			getBranchChildren(collectionId, parentId) {
				return this.isSharedBranch ? this.state.getSharedChildren(collectionId, parentId) : this.state.getChildren(collectionId, parentId);
			},
			isBranchChildrenLoading(collectionId, parentId) {
				return this.isSharedBranch ? this.state.isSharedChildrenLoading(collectionId, parentId) : this.state.isLoadingChildren(collectionId, parentId);
			},
			hasNextBranchChildren(collectionId, parentId) {
				return this.isSharedBranch ? this.state.hasNextSharedChildren(collectionId, parentId) : this.state.hasNextChildren(collectionId, parentId);
			},
			async onMoveKeyDown(event) {
				if (!this.canDrag || !event.ctrlKey || !event.shiftKey || event.altKey || event.metaKey) {
					return;
				}
				const direction = MOVE_BY_KEY[event.key] ?? null;
				if (direction === null) {
					return;
				}
				event.preventDefault();

				// A held key would queue a move per repeat, and the row would keep travelling long after
				// the hand let go.
				if (event.repeat) {
					return;
				}
				await queueMove(async () => {
					const result = await this.actions.moveFavoriteByKeyboard(this.state.favorites.items, this.item, direction);
					await this.$nextTick();
					this.restoreMovedRowFocus();
					ui_a11y.LiveAnnouncer.announce(this.moveAnnouncement(result), 'assertive');
				});
			},
			moveAnnouncement(result) {
				if (result === null) {
					return this.messages.keyboardMoveEdge;
				}
				const phrase = result.direction === KeyboardMove.UP ? this.messages.keyboardFavoriteMovedUp : this.messages.keyboardFavoriteMovedDown;
				return String(phrase).replace('#TITLE#', String(this.item.title ?? ''));
			},
			restoreMovedRowFocus() {
				restoreRowFocus(`[data-favorite-row-id="${Number(this.item.id)}"] .favorite-row__title`);
			},
			onOpen(event) {
				// Modifier keys, middle and right click stay native - same rule as tree rows.
				if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
					return;
				}
				event.preventDefault();
				this.$emit('open', this.item);
			},
			onDragStart(event) {
				if (!this.canDrag) {
					event.preventDefault();
					return;
				}
				this.actions.startFavoriteDrag(this.item, event);
			},
			onToggleFavorite() {
				const {
					target,
					hint
				} = this.favoriteRequest();
				return this.actions.toggleFavorite(target, hint);
			},
			favoriteRequest() {
				return {
					target: {
						entityType: this.item.entityType,
						entityId: Number(this.item.entityId)
					},
					// What the row already knows about the article, so the favorites list draws it at once
					// instead of after a read - the same hint a tree row hands over, and the row of either
					// list carries every field of it (DTO-01).
					hint: {
						title: String(this.item.title ?? ''),
						emoji: this.item.emoji ?? null,
						collectionId: Number(this.item.collectionId),
						parentId: this.item.parentId ?? null,
						hasChildren: this.item.hasChildren === true,
						expandVia: this.item.expandVia
					}
				};
			},
			notifyTarget() {
				return {
					entityType: this.item.entityType,
					entityId: Number(this.item.entityId)
				};
			},
			onToggleNotify() {
				return this.actions.toggleFavoriteNotify(this.notifyTarget());
			},
			// The document the actions and the move window take: the row is a record of the list, the article
			// is its entity, and the right of the row goes with it.
			toRowDocument() {
				return {
					id: Number(this.item.entityId),
					collectionId: Number(this.item.collectionId),
					parentId: this.item.parentId ?? null,
					title: String(this.item.title ?? ''),
					hasChildren: this.item.hasChildren === true,
					canEditCollection: this.item.canEditCollection === true,
					canEdit: this.item.canEdit === true
				};
			},
			// Composed at the press, from the rights and the state the row has right now. The block has no "+",
			// so its sheet has no "create nested" either.
			getRowMenuEntries() {
				const rights = resolveRowRights({
					context: 'favorites',
					canEditCollection: this.item.canEditCollection,
					isArchived: this.item.isArchived,
					collectionArchived: this.item.collectionArchived,
					rightsPending: this.item.rightsPending
				});
				return buildDocumentRowMenu({
					entityType: this.item.entityType,
					rights,
					isFavorite: this.isFavoriteRow,
					canRename: this.canRenameRow,
					hasNotifySurface: this.hasNotifyBell,
					isNotified: this.isNotified,
					isMuted: this.isMuted
				});
			},
			getRowMenuHandlers() {
				const handlers = this.noteRowMenu?.handlers ?? {};
				const options = type => ({
					opener: this.$refs.rowMenu?.$el ?? null,
					recorder: this.beginRecord(type)
				});
				return {
					favorite: () => this.switchFavoriteFromMenu(),
					rename: () => this.startRename(),
					notify: () => this.switchNotifyFromMenu(),
					move: () => handlers.openMove?.(this.toRowDocument(), options('move')),
					archive: () => handlers.archive?.(this.toRowDocument(), options('archive')),
					delete: () => handlers.remove?.(this.toRowDocument(), options('delete'))
				};
			},
			getRowMenuItems() {
				return toActionMenuItems(this.getRowMenuEntries(), this.getRowMenuHandlers(), buildRowMenuMessages());
			},
			// The record of an action for "Undo" - in the mobile layout only.
			beginRecord(type) {
				if (!this.hasRowSheet) {
					return null;
				}
				return this.noteRowSheet.lastAction?.begin?.(type, this.toRowDocument()) ?? null;
			},
			// The "..." and the long press of the mobile layout - see TreeNode.
			async openRowSheet() {
				const port = this.noteRowSheet?.port;
				if (port?.isNative?.() !== true) {
					this.$refs.rowMenu?.$el?.click();
					return;
				}
				const handlers = this.getRowMenuHandlers();
				const choice = await port.open(toRowSheetSpec(this.getRowMenuEntries(), {
					title: String(this.item.title ?? ''),
					emoji: this.rowEmoji,
					collection: this.isCollection,
					messages: buildRowMenuMessages()
				}));
				const handler = choice ? handlers[choice.itemId] : null;
				if (main_core.Type.isFunction(handler)) {
					this.renameAfterSheet = choice.itemId === 'rename';
					handler();
				}
			},
			// In the application the "..." opens the native sheet in place of its web menu.
			onRowActionsClickCapture(event) {
				const trigger = this.$refs.rowMenu?.$el;
				if (!this.hasRowSheet || this.noteRowSheet.port?.isNative?.() !== true || !(trigger instanceof HTMLElement) || !trigger.contains(event.target)) {
					return;
				}
				event.preventDefault();
				event.stopPropagation();
				void this.openRowSheet();
			},
			syncLongPress() {
				const row = this.$refs.row;
				if (this.hasLongPress && !this.unbindLongPress && row instanceof HTMLElement) {
					this.unbindLongPress = createLongPress({
						onPress: () => this.openRowSheet()
					}).bind(row);
				} else if (!this.hasLongPress && this.unbindLongPress) {
					this.unbindLongPress();
					this.unbindLongPress = null;
				}
			},
			// The row may leave the block with the press: "Undo" switches back through the actions, not the row.
			switchFavoriteFromMenu() {
				const wasOn = this.isFavoriteRow;
				const isDone = isFavorite => main_core.Type.isBoolean(isFavorite) && isFavorite !== wasOn;
				const recorder = this.beginRecord('favorite');
				const {
					target,
					hint
				} = this.favoriteRequest();
				const toggleFavorite = this.actions.toggleFavorite;
				recorder?.capture({
					revert: async () => {
						const isFavorite = await toggleFavorite(target, hint);
						return main_core.Type.isBoolean(isFavorite) && isFavorite === wasOn;
					}
				});
				return settleRowSwitch(() => recordSwitch(this.onToggleFavorite(), recorder, isDone, !wasOn), {
					opener: this.$refs.rowMenu?.$el ?? null,
					title: this.item.title,
					wasOn,
					onCode: 'NOTE_SIDEBAR_FAVORITE_ADDED_ARIA',
					offCode: 'NOTE_SIDEBAR_FAVORITE_REMOVED_ARIA',
					isDone,
					// A recorded switch is told by its toast.
					announce: recorder === null
				});
			},
			switchNotifyFromMenu() {
				const wasOn = this.isNotified && !this.isMuted;
				const isDone = written => written === true;
				const recorder = this.beginRecord('notify');
				const target = this.notifyTarget();
				const toggleNotify = this.actions.toggleFavoriteNotify;
				recorder?.capture({
					revert: async () => (await toggleNotify(target)) === true
				});
				return settleRowSwitch(() => recordSwitch(this.onToggleNotify(), recorder, isDone, !wasOn), {
					opener: this.$refs.rowMenu?.$el ?? null,
					title: this.item.title,
					wasOn,
					onCode: 'NOTE_SIDEBAR_NOTIFY_ON_DONE_ARIA',
					offCode: 'NOTE_SIDEBAR_NOTIFY_OFF_DONE_ARIA',
					isDone,
					announce: recorder === null
				});
			},
			onRowMenuOpen() {
				// The press that opened the menu of another row may as well have closed this one.
				this.isRowMenuOpen = this.$refs.rowMenu?.expanded === true;
			},
			onRowMenuClose() {
				this.isRowMenuOpen = false;
			},
			onSelectNotifyMode(mode) {
				void this.actions.setFavoriteNotify(this.notifyTarget(), mode);
			},
			onClearNotify() {
				void this.actions.clearFavoriteNotify(this.notifyTarget());
			},
			// A document of the branch keeps only what it is allowed to do there: mute what
			// reaches it and lift that mute. The depth of the subscription above it is not its to change.
			nestedNotifyState(doc) {
				// The only source of a bell for a row of the branch: no state, no bell, no room held for one.
				// Nothing else in tree-node has to know about the gate. Since the split a nested article takes
				// a subscription of its own (`self`, shipped) rather than only a `muted` override of coverage
				// from above, so the question is the same one the rows of the block and the activity line ask:
				// does a subscription surface exist here at all.
				if (!note_ui_documentHistory.hasSubscriptionSurface(note_ui_documentHistory.SUBSCRIPTION_SCOPE_DOCUMENT, this.notificationsEnabled)) {
					return null;
				}

				// A branch row the block knows nothing about is not "no bell" but "not subscribed": the whole
				// point of the split is that an article outside the list can be followed. The empty state is a
				// shared frozen object, so a row that stays unsubscribed keeps returning the same one.
				return this.state.favorites.notifyOf('document', Number(doc?.id)) ?? NESTED_NOTIFY_EMPTY;
			},
			onToggleNestedNotify(doc) {
				return this.actions.toggleFavoriteNotify({
					entityType: 'document',
					entityId: Number(doc?.id)
				});
			},
			onToggleExpanded() {
				void this.actions.toggleFavoriteExpanded(this.item);
			},
			onRetryBranch() {
				void this.actions.retryFavoriteBranch(this.item);
			},
			// A nested row expands in the block's space too, along the path of the row it hangs under -
			// `scope` is what keeps that path apart from the same document's other places in the block.
			nestedTarget(doc) {
				return {
					entityType: 'document',
					entityId: Number(doc?.id),
					collectionId: Number(doc?.collectionId),
					expandVia: this.isSharedBranch ? 'accessibleTree' : 'tree',
					scope: this.rowScope
				};
			},
			onToggleNested(doc) {
				void this.actions.toggleFavoriteExpanded(this.nestedTarget(doc));
			},
			// Read and written under one key: the branch of a nested row fails in this row's scope.
			nestedBranchError(doc) {
				return this.state.favorites.branchError('document', Number(doc?.id), this.rowScope);
			},
			onRetryNested(doc) {
				void this.actions.retryFavoriteBranch(this.nestedTarget(doc));
			},
			onOpenNested(doc) {
				void this.actions.openDocumentFromTree(doc, 'favorites');
			},
			canMoveNestedDocument(doc) {
				return canMoveFavoriteNested({
					mode: this.state.favorites.mode,
					row: this.item,
					doc,
					hasTreeRight: Boolean(this.actions.canManageDocument(doc))
				});
			},
			// The root of the branch takes a drag of its own nested rows; a top-level row or a file is the business
			// of the list and goes on up to it.
			rootBranchDragPayload(event) {
				if (!this.branchDocDragItem) {
					return null;
				}
				event.stopPropagation();
				return {
					branchElement: event.currentTarget,
					collectionId: this.branchCollectionId,
					parentId: this.branchParentId,
					nativeEvent: event,
					scope: this.rowScope
				};
			},
			onRootBranchDragEnter(event) {
				const payload = this.rootBranchDragPayload(event);
				if (payload) {
					this.actions.onDocBranchDragEnter(payload);
				}
			},
			onRootBranchDragOver(event) {
				const payload = this.rootBranchDragPayload(event);
				if (payload) {
					this.actions.onDocBranchDragOver(payload);
				}
			},
			onRootBranchDrop(event) {
				const payload = this.rootBranchDragPayload(event);
				if (payload) {
					void this.actions.onDocBranchDrop(payload);
				}
			},
			// The focus follows the row into the branch of this row, not into the first place the article is drawn.
			async onNestedMoveByKeyboard({
				doc,
				direction
			}) {
				await queueMove(async () => {
					const result = await this.actions.moveDocumentByKeyboard(doc, direction, this.dragBoundary);
					await this.$nextTick();
					const row = `[data-favorite-key="${this.rowScope}"] [data-tree-row][data-doc-id="${Number(doc.id)}"]`;
					restoreRowFocus(`${row} .tree-title-link`);
					ui_a11y.LiveAnnouncer.announce(documentMoveAnnouncement(result, doc, this.messages), 'assertive');
				});
			},
			onPrefetchNested(doc) {
				if (this.isSharedBranch) {
					this.actions.prefetchSharedDocumentChildren(doc);
					return;
				}
				this.actions.prefetchDocumentChildren(doc);
			}
		},
		// data-favorite-key: the key of the object the row stands for, carried by the holder rather than by
		// the row itself - a control inside the branch opened under it belongs to this row as much as its own
		// bell does, and the section reads the key off whatever holds the focus when a row leaves the list.
		// The template holds one root element and no comment above it: a row is a child of a TransitionGroup,
		// which takes single elements only.
		template: `
		<div
			class="favorite-item"
			:class="{ 'is-favorite-drop-after': isDropAfterExpanded }"
			:data-favorite-key="rowScope"
		>
			<div
				ref="row"
				class="favorite-row"
				:class="[
					{ 'is-active': isActive, 'is-drag-source': isDragSource, 'is-row-menu-open': isRowMenuOpen },
					dropClass,
				]"
				:data-favorite-row-id="item.id"
				v-bind="rowTreeAttrs"
				:draggable="isRowDraggable"
				@dragstart="onDragStart($event)"
				@dragend="actions.endFavoriteDrag()"
			>
				<!-- Holder of the highlight, the same one the knowledge-base and document rows carry: it
						 doubles as the row's leading inset and keeps the fill glued to the visible left edge. -->
				<span class="favorite-row__pill" aria-hidden="true"><span class="favorite-row__pill-fill"></span></span>
				<button
					v-if="canExpand"
					type="button"
					class="favorite-row__disclosure"
					:class="{ 'is-expanded': isExpanded }"
					:title="expandLabel"
					:aria-label="expandLabel"
					:aria-expanded="isExpanded.toString()"
					data-tree-toggle
					data-testid="note-sidebar-favorite-disclosure"
					@click.stop="onToggleExpanded"
				>
					<BIcon :name="Outline.CHEVRON_RIGHT_L" :size="16" color="var(--ui-color-base-1)" />
				</button>
				<span v-else class="favorite-row__disclosure-spacer" aria-hidden="true"></span>
				<span
					v-if="rowEmoji !== null"
					class="favorite-row__icon favorite-row__icon--emoji"
					aria-hidden="true"
				>{{ rowEmoji }}</span>
				<span
					v-else-if="isCollection"
					class="favorite-row__icon favorite-row__icon--collection note-collection-glyph"
					aria-hidden="true"
				></span>
				<BIcon v-else class="favorite-row__icon" :name="Outline.FILE" :size="18" />
				<form v-if="isRenaming" class="tree-title-form" @submit.prevent="applyRename">
					<input
						class="tree-title-input"
						type="text"
						maxlength="255"
						enterkeyhint="done"
						autocomplete="off"
						@vue:mounted="onRenameInputMounted"
						@keydown.enter="onRenameKeyEnter($event)"
						@keydown.escape="onRenameKeyEscape($event)"
						:aria-label="noteRename ? noteRename.label : null"
						@blur="onRenameBlur($event)"
						@click.stop
						ref="renameInput"
					/>
				</form>
				<span v-else class="row-title">
					<a
						:id="nameId"
						ref="titleLink"
						class="favorite-row__title"
						data-tree-focus
						:href="href"
						:title="item.title"
						:aria-keyshortcuts="moveShortcuts"
						draggable="false"
						data-testid="note-sidebar-favorite-title"
						@click="onOpen($event)"
						@mousedown="onTitleMouseDown"
						@dblclick="onTitleDoubleClick"
						@keydown="onMoveKeyDown"
					>{{ item.title }}</a>
					<span class="row-title__clip" aria-hidden="true"></span>
					<span class="row-title__cover" aria-hidden="true"></span>
				</span>
				<!-- The same holder the tree rows use, so both are pinned to the visible right edge of the
						 one scroll area they share. In the flow they were pinned to the edge of the content
						 instead, and the two drifted apart by a few pixels the moment a nested row made the
						 block scroll sideways. -->
				<span v-if="!isRenaming" class="tree-actions-anchor">
				<span class="favorite-row__actions" @click.capture="onRowActionsClickCapture">
					<!-- Depth to choose - the popover of the editor, one and the same control.
							 Nothing to choose - one press. -->
					<CollectionRowMenu
						v-if="hasRowMenu && isCollection"
						ref="rowMenu"
						class="favorite-row__btn favorite-row__btn--menu"
						:collection="rowCollection"
						:is-favorite="isFavoriteRow"
						:toggle-favorite="onToggleFavorite"
						:menu-key="rowMenuScope"
						@open="isRowMenuOpen = true"
						@close="onRowMenuClose"
					/>
					<ActionMenuButton
						v-else-if="hasRowMenu"
						ref="rowMenu"
						class="favorite-row__btn favorite-row__btn--menu"
						:get-items="getRowMenuItems"
						:menu-key="rowMenuScope"
						:service="noteRowMenu.service"
						:aria-label="rowMenuLabel"
						:size="20"
						test-id="note-sidebar-row-menu"
						@open="onRowMenuOpen"
						@close="onRowMenuClose"
					/>
					<SubscriptionBellView
						v-else-if="hasNotifyBell && hasNotifyDepth"
						:state="bellState"
						:is-saving="isNotifySaving"
						:messages="messages.notifyPopover"
						test-id="note-sidebar-favorite-notify"
						trigger-class="favorite-row__btn favorite-row__btn--notify"
						active-class="is-on"
						muted-class="is-muted"
						teleport-to="body"
						:popover-class="popoverClass"
						icon-class="favorite-row__btn-icon"
						@select-mode="onSelectNotifyMode"
						@unsubscribe="onClearNotify"
						@mute="onSelectNotifyMode('muted')"
						@resume="onClearNotify"
					/>
					<button
						v-else-if="hasNotifyBell"
						type="button"
						class="favorite-row__btn favorite-row__btn--notify"
						:class="{ 'is-on': isNotified, 'is-muted': isMuted }"
						:title="notifyLabel"
						:aria-label="messages.notifyState"
						:aria-pressed="isNotified.toString()"
						data-testid="note-sidebar-favorite-notify"
						@click.stop="onToggleNotify"
					>
						<BIcon :name="notifyIcon" :size="16" />
					</button>
					<!-- Both facts about the article are managed from the row, in either mode: they are
							 independent since the split, and a row of the notifications list that could not be
							 starred was the old coupling left in the interface. The nested rows of the branch
							 have always offered both. -->
					<button
						v-if="!hasRowMenu && !isMobileRow"
						type="button"
						class="favorite-row__btn favorite-row__btn--favorite"
						:class="{ 'is-on': isFavoriteRow }"
						:title="isFavoriteRow ? messages.favoriteOff : messages.favoriteOn"
						:aria-label="messages.favoriteState"
						:aria-pressed="isFavoriteRow.toString()"
						data-testid="note-sidebar-favorite-star"
						@click.stop="onToggleFavorite"
					>
						<BIcon :name="isFavoriteRow ? Solid.FAVORITE : Outline.FAVORITE" :size="16" />
					</button>
				</span>
				</span>
			</div>
			<ExpandTransition :loading="isBranchLoading">
			<div v-if="isExpanded" class="favorite-branch">
				<ul
					class="tree-branch"
					role="group"
					@dragenter="onRootBranchDragEnter"
					@dragover="onRootBranchDragOver"
					@drop="onRootBranchDrop"
				>
					<!-- Level 1, the same level a knowledge base gives its own root documents: the row above
							 stands where a knowledge-base row stands (its chevron on the left edge of the block),
							 not where a first-level document does. Handing the children the level they have in the
							 tree put them 43px from their parent's chevron instead of 20. -->
					<tree-node
						v-for="child in children"
						:key="child.id"
						:doc="child"
						:level="1"
						:selected-doc-id="state.selectedDocIdIn('favorites')"
						:expanded-docs="branchExpandedDocs"
						:get-children="getBranchChildren"
						:is-loading-children="isBranchChildrenLoading"
						:has-next-children="hasNextBranchChildren"
						:can-edit-document="canEditNestedDocument"
						:can-manage-document="canManageNestedDocument"
						:is-document-favorite="isDocumentFavorite"
						:toggle-document-favorite="toggleDocumentFavorite"
						:notify-state-of="nestedNotifyState"
						:toggle-notify="onToggleNestedNotify"
						:branch-error-of="nestedBranchError"
						:messages="messages"
						:tree-namespace="treeNamespace"
						row-context="favorites"
						:can-move-document="canMoveNestedDocument"
						:drag-scope="rowScope"
						:doc-drag-item="branchDocDragItem"
						:doc-drop-target="branchDocDropTarget"
						@toggle="onToggleNested"
						@open="onOpenNested"
						@prefetch-children="onPrefetchNested"
						@retry-branch="onRetryNested"
						@start-drag="actions.startDocDrag($event.doc, $event.nativeEvent, dragBoundary)"
						@end-drag="actions.endDocDrag()"
						@branch-drag-enter="actions.onDocBranchDragEnter($event)"
						@branch-drag-over="actions.onDocBranchDragOver($event)"
						@branch-drop="actions.onDocBranchDrop($event)"
						@move-by-keyboard="onNestedMoveByKeyboard($event)"
					/>
					<li v-if="isBranchLoading" class="sidebar-muted" role="none">
						<SidebarLoader :level="1" :tree-level="2" />
					</li>
					<li
						v-if="hasNextBranchPage"
						class="doc-load-more-sentinel js-doc-load-more-sentinel"
						:data-collection-id="branchCollectionId"
						:data-parent-id="sentinelParentId"
						:data-tree-namespace="treeNamespace"
						role="none"
						aria-hidden="true"
					/>
				</ul>
				<!-- The failure of one branch stays in its own row. An empty branch is not a
						 failure: personal grants can leave a branch with nothing visible in it. -->
				<div
					v-if="branchError !== null"
					class="sidebar-muted sidebar-muted--flow favorites-empty"
					:style="branchErrorStyle"
					role="treeitem"
					aria-level="2"
				>
					{{ branchError }}
					<button type="button" class="favorites-retry" data-testid="note-sidebar-favorite-branch-retry" @click="onRetryBranch">
						{{ messages.favoritesRetry }}
					</button>
				</div>
			</div>
			</ExpandTransition>
		</div>
	`
	};

	// Arrow keys walk the rows of a sidebar tree. The focus moves between the title links and no tabindex is
	// written: a roving tabindex would take the titles of all other rows out of the Tab order.

	const ROW = '[role="treeitem"]';
	const FOCUS = '[data-tree-focus]';
	const TOGGLE = '[data-tree-toggle]';
	function rowsOf(tree) {
		return [...tree.querySelectorAll(ROW)].filter(row => row.querySelector(FOCUS) !== null);
	}
	function levelOf(row) {
		const level = Number.parseInt(row.getAttribute('aria-level') ?? '', 10);
		return Number.isInteger(level) ? level : 1;
	}
	function expandedOf(row) {
		const expanded = row.getAttribute('aria-expanded');
		return expanded === null ? null : expanded === 'true';
	}

	// The area that really scrolls: a section of the web layout scrolls by itself, the phone layout scrolls the
	// whole panel and leaves the section as tall as its list.
	function scrollerOf$1(tree) {
		for (let node = tree.parentElement; node; node = node.parentElement) {
			const overflow = getComputedStyle(node).overflowY;
			if ((overflow === 'auto' || overflow === 'scroll' || overflow === 'overlay') && node.scrollHeight > node.clientHeight) {
				return node;
			}
		}
		return tree.closest('.tree-scroll') ?? tree.parentElement;
	}

	// Only the vertical position is adjusted: the browser's own scrolling on focus would also move the tree sideways.
	function revealRow(tree, row) {
		const scroller = scrollerOf$1(tree);
		if (!scroller) {
			return;
		}
		const box = row.getBoundingClientRect();
		const view = scroller.getBoundingClientRect();
		if (box.top < view.top) {
			scroller.scrollTop -= view.top - box.top;
		} else if (box.bottom > view.bottom) {
			scroller.scrollTop += Math.min(box.bottom - view.bottom, box.top - view.top);
		}
	}
	function focusRow(tree, row) {
		const target = row?.querySelector(FOCUS);
		if (!target) {
			return;
		}
		target.focus({
			preventScroll: true
		});
		revealRow(tree, row);
	}
	function parentRow(rows, index) {
		const level = levelOf(rows[index]);
		for (let position = index - 1; position >= 0; position--) {
			if (levelOf(rows[position]) === level - 1) {
				return rows[position];
			}
		}
		return null;
	}
	function expandOrEnter(tree, rows, index) {
		const row = rows[index];
		const expanded = expandedOf(row);
		if (expanded === false) {
			row.querySelector(TOGGLE)?.click();
			return;
		}
		const next = rows[index + 1] ?? null;
		if (expanded === true && next && levelOf(next) === levelOf(row) + 1) {
			focusRow(tree, next);
		}
	}
	function collapseOrLeave(tree, rows, index) {
		const row = rows[index];
		if (expandedOf(row) === true) {
			row.querySelector(TOGGLE)?.click();
			return;
		}
		focusRow(tree, parentRow(rows, index));
	}
	function moveTreeFocus(tree, event) {
		if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) {
			return false;
		}
		const target = event.target;
		if (!(target instanceof HTMLElement) || !target.matches(FOCUS) || !tree.contains(target)) {
			return false;
		}
		const rows = rowsOf(tree);
		const index = rows.findIndex(row => row.contains(target));
		if (index === -1) {
			return false;
		}
		switch (event.key) {
			case 'ArrowDown':
				focusRow(tree, rows[index + 1]);
				return true;
			case 'ArrowUp':
				focusRow(tree, rows[index - 1]);
				return true;
			case 'ArrowRight':
				expandOrEnter(tree, rows, index);
				return true;
			case 'ArrowLeft':
				collapseOrLeave(tree, rows, index);
				return true;
			case 'Home':
				focusRow(tree, rows[0]);
				return true;
			case 'End':
				focusRow(tree, rows[rows.length - 1]);
				return true;
			default:
				return false;
		}
	}

	// No wrapper around the scrolling box: it would take the pointer that the scrollbar visibility depends on.
	const ScrollArea = {
		name: 'ScrollArea',
		inheritAttrs: false,
		props: {
			modifier: {
				type: String,
				default: ''
			},
			// The id of the header that names the section: given, the scrolling box is the tree of the section.
			treeLabelledBy: {
				type: String,
				default: ''
			}
		},
		computed: {
			areaClass() {
				return this.modifier === '' ? ['tree-scroll'] : ['tree-scroll', `tree-scroll--${this.modifier}`];
			},
			treeAttrs() {
				return this.treeLabelledBy === '' ? {} : {
					role: 'tree',
					'aria-labelledby': this.treeLabelledBy
				};
			}
		},
		methods: {
			onTreeKeydown(event) {
				if (this.treeLabelledBy !== '' && moveTreeFocus(event.currentTarget, event)) {
					event.preventDefault();
				}
			}
		},
		template: `
		<div :class="areaClass" v-bind="$attrs">
			<slot name="beside"></slot>
			<div class="tree-scroll__frame">
				<div class="tree-scroll__inner" v-bind="treeAttrs" @keydown="onTreeKeydown"><slot></slot></div>
			</div>
		</div>
	`
	};

	// Distance from the edge of the list at which the next page is asked for.
	const SENTINEL_MARGIN$1 = 24;

	// Name of the row transition group, and the name used for the one change that carries none: nothing is
	// styled for it, so enter and leave are over within a frame.
	const ROW_TRANSITION = 'favorite-row';
	const ROW_TRANSITION_INSTANT = 'favorite-row-instant';

	// Keys of a list of rows, in the order the model holds them - the order a row leaving picks its
	// neighbour from. One key per object, the same one the rows are drawn under.
	function rowKeys(rows) {
		return (Array.isArray(rows) ? rows : []).map(row => favoriteKey(row.entityType, Number(row.entityId)));
	}

	// A page: the rows that were there stand where they stood and more follow them. Anything else - a row
	// starred, a row gone, a mode switched - reaches the head of the list or takes something out of it.
	// The key a row is drawn under, and the only handle on a row the component has once the group reports
	// it out.
	function rowKey(item) {
		return `${String(item?.entityType ?? '')}:${String(item?.entityId ?? '')}`;
	}
	function isAppend(previous, next) {
		const before = Array.isArray(previous) ? previous : [];
		const after = Array.isArray(next) ? next : [];
		if (before.length === 0 || after.length <= before.length) {
			return false;
		}
		return before.every((row, index) => row.entityType === after[index]?.entityType && Number(row.entityId) === Number(after[index]?.entityId));
	}
	const FavoritesSection = {
		name: 'FavoritesSection',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			ExpandTransition,
			FavoriteRow,
			ScrollArea,
			SidebarLoader,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			state: {
				type: Object,
				required: true
			},
			actions: {
				type: Object,
				required: true
			},
			messages: {
				type: Object,
				required: true
			},
			selectedDocId: {
				type: Number,
				default: null
			},
			selectedCollectionId: {
				type: Number,
				default: null
			},
			// Handed through to the nested tree rows: the star of a document has one implementation and it
			// lives in the sidebar root.
			isDocumentFavorite: {
				type: Function,
				required: true
			},
			toggleDocumentFavorite: {
				type: Function,
				required: true
			}
		},
		emits: ['open'],
		// The height floor of the section is published by a pass scheduled from appearance hooks only, and
		// a row leaving triggers none of them - so the pass is asked for once the row is out of the DOM.
		inject: {
			noteScheduleTreeMetrics: {
				default: null
			},
			// Same bridge the section transition uses, and for the same reason: the share has to stand where
			// the content stands, in the frame the content changes (see the watcher on `items`).
			noteRefreshSectionFloors: {
				default: null
			}
		},
		data() {
			return {
				ButtonSize: ui_vue3_components_button.ButtonSize,
				// A counter created together with the design-system button ignores its style,
				// so the numbers are set a tick after the switch is built.
				countersReady: false,
				rowTransition: ROW_TRANSITION,
				// A mode switch whose list is not read yet: the block holds the height it had until the page
				// lands. See onSelectMode.
				modeSwitchPending: false,
				// The press of a mode, and how many rows of the mode being left are still to be reported out
				// of the group because of it. See onRowLeft.
				modeSwitchPress: false,
				modeSwitchLeaves: 0,
				scrollRaf: 0,
				listScrollLeft: 0,
				// The depth popover of a row is teleported out of the panel (which clips it and
				// stands in the way of viewport positioning), so it no longer inherits the design-system
				// context of the application - the block carries the class for it, one subscription for
				// every row instead of one per row.
				themeContextClass: note_ui_themeContext.NoteThemeContext.getDesignSystemContext()
			};
		},
		created() {
			this.unsubscribeTheme = note_ui_themeContext.NoteThemeContext.subscribe(event => {
				this.themeContextClass = note_ui_themeContext.NoteThemeContext.resolveDesignSystemContext(event?.data?.theme ?? note_ui_themeContext.NoteThemeContext.get());
			});
		},
		mounted() {
			// The design-system button replaces its node in a later render; attributes written earlier would be lost.
			void this.$nextTick(() => {
				this.syncModeButtons();
				this.countersReady = true;
			});
		},
		updated() {
			void this.$nextTick(() => this.syncModeButtons());
		},
		beforeUnmount() {
			this.unsubscribeTheme?.();
			this.unsubscribeTheme = null;
			if (this.scrollRaf) {
				cancelAnimationFrame(this.scrollRaf);
				this.scrollRaf = 0;
			}
		},
		computed: {
			Outline: () => ui_iconSet_api_vue.Outline,
			// One section, two modes, two lists: the rows on screen are those of the mode that is on, and the
			// other list keeps its own rows, its own paging and its own error while it waits its turn.
			items() {
				return this.isNotificationsMode ? this.state.favorites.subscriptions : this.state.favorites.items;
			},
			// The row's depth popover is teleported to <body>, so it escapes the panel's stacking context.
			// Alongside the design-system context it carries a marker class that lets sidebar.css lift it
			// above the mobile nav drawer - teleported at its own z-index the popover lands behind the drawer.
			notifyPopoverClass() {
				return `${this.themeContextClass} note-sidebar-notify-popover`.trim();
			},
			// Kept in the store, not here: the rail of the collapsed panel is drawn instead of this component
			// and opens the block its entry leads to.
			isExpanded() {
				return this.state.favorites.sectionExpanded;
			},
			mode() {
				return this.state.favorites.mode;
			},
			isNotificationsMode() {
				return this.mode === FAVORITES_MODE_NOTIFICATIONS;
			},
			// Bootstrap flag off the sidebar root state - the same value the rows of the block read.
			notificationsEnabled() {
				return this.state.notificationsEnabled === true;
			},
			// The second mode lists what delivery reaches, and only an article followed with `self` is such
			// a row today - and only while the notifications option is on. Deliberately not narrowed by
			// `hasSubscriptions`: someone who follows nothing yet has to be able to get there and see the
			// empty state, or the mode is out of reach exactly when it is first wanted.
			hasModeSwitch() {
				return note_ui_documentHistory.hasSubscriptionSurface(note_ui_documentHistory.SUBSCRIPTION_SCOPE_DOCUMENT, this.notificationsEnabled);
			},
			// count is the server total, not the number of rows loaded so far.
			modes() {
				return [{
					id: FAVORITES_MODE_FAVORITES,
					label: this.messages.favoritesModeFavorites,
					testId: 'note-sidebar-favorites-mode-favorites',
					count: this.state.favorites.count,
					cap: this.state.favorites.countCap
				}, {
					id: FAVORITES_MODE_NOTIFICATIONS,
					label: this.messages.favoritesModeNotifications,
					testId: 'note-sidebar-favorites-mode-notifications',
					count: this.state.favorites.subscriptionsCount,
					cap: this.state.favorites.subscriptionsCountCap
				}];
			},
			// AC-017: the empty notifications list speaks of subscriptions, not of the favorites. The
			// favorites list is empty on screen only while the section is held there by something else (a
			// subscription the user has, or the mode they have just switched away from).
			emptyMessage() {
				return this.isNotificationsMode ? this.messages.subscriptionsEmpty : this.messages.favoritesEmpty;
			},
			chevronName() {
				return this.isExpanded ? ui_iconSet_api_vue.Outline.CHEVRON_TOP_L : ui_iconSet_api_vue.Outline.CHEVRON_DOWN_L;
			},
			loadError() {
				return this.isNotificationsMode ? this.state.favorites.subscriptionsError : this.state.favorites.error;
			},
			hasNextPage() {
				return this.isNotificationsMode ? this.state.favorites.subscriptionsHasNextPage : this.state.favorites.hasNextPage;
			},
			isLoadingPage() {
				return this.isNotificationsMode ? this.state.favorites.subscriptionsLoading : this.state.favorites.isLoading;
			},
			// Whether the list of the mode on screen has been read at all. One property for both modes, so
			// the empty notice below is written once: each mode answers for its own list.
			isListLoaded() {
				return this.isNotificationsMode ? this.state.favorites.subscriptionsLoaded : this.state.favorites.isLoaded;
			},
			// "Nothing here" is an answer, and an answer is only given once the list of the mode has been
			// read: the first entry into the notifications mode has its page on the wire, and the notice
			// would say the user follows nothing while the rows they follow are on their way.
			showsEmptyState() {
				return this.loadError === null && this.isListLoaded && !this.isLoadingPage && this.items.length === 0;
			},
			// What stands there instead, the way every other section of the panel shows a list it is still
			// reading. A page appended to rows already on screen is not announced: the rows are the answer.
			showsLoader() {
				return this.loadError === null && this.isLoadingPage && this.items.length === 0;
			},
			modeSwitchVisible() {
				return this.hasModeSwitch && this.isExpanded;
			},
			activeModeTestId() {
				return this.modes.find(item => item.id === this.mode)?.testId ?? '';
			},
			// What the disclosure of the header points aria-controls at. One favorites block to a panel and one
			// panel to a page, so the id is a constant rather than a per-instance counter.
			listId() {
				return 'note-sidebar-favorites-list';
			}
		},
		watch: {
			// Reset before the render that builds the switch, see countersReady.
			modeSwitchVisible(visible) {
				this.countersReady = false;
				if (visible) {
					void this.$nextTick(() => {
						this.countersReady = true;
					});
				}
			},
			// The freeze of the share ends where it was taken for: the first page of the mode just switched to
			// is in, and the block has a composition to land on. Published a tick later, so the pass runs with
			// the attribute already off the box - the rows arriving have marked the motion by then, and the
			// block travels to its new height once instead of twice.
			isLoadingPage(loading) {
				if (loading || !this.modeSwitchPending) {
					return;
				}
				this.modeSwitchPending = false;
				void this.$nextTick(() => {
					this.noteRefreshSectionFloors?.();
				});
			},
			// Every composition of the block arrives in one render - a mode switch, a page, a row starred
			// elsewhere. The scheduled pass publishes the share a frame later, and in that frame the new rows
			// stood inside the box the previous composition was given: clipped, then stepped to their own
			// height. `flush: 'post'` puts this after the rows are in the DOM and before the frame is painted,
			// so the box is at the content in the same frame the content changes - and nothing is animated
			// about it, which is what makes the filter answer the press instead of playing something first.
			items: [{
				// Before the DOM is patched, so the row that is leaving - and the control inside it holding
				// the focus - is still there to be read. See moveFocusOutOfLeavingRow.
				flush: 'pre',
				handler(next, previous) {
					this.moveFocusOutOfLeavingRow(next, previous);
					this.countRowsLeavingWithTheMode(next, previous);
				}
			}, {
				flush: 'post',
				handler(next, previous) {
					// A row joins or leaves at its full height in one frame, and everything below the block - the
					// knowledge bases among it - stepped a row's worth in that same frame. Marked before the share
					// is published, so the section carries them instead: 275ms, the length every section of the
					// panel moves in. Two changes are left abrupt on purpose. A page appended to the tail arrives
					// while the reader is scrolling the list, and the glide would take the thumb from under the
					// pointer doing the scrolling (it is hidden for the length of a section's motion). And the
					// mode switch answers the press it was given, in the frame of the press.
					// Every row stands the same height, so the block asks for a different one only when it holds a
					// different number of rows. The answer to a press replacing the row it drew provisionally is
					// the same composition over again, and marking that would take the thumb away for nothing.
					const resized = (Array.isArray(next) ? next.length : 0) !== (Array.isArray(previous) ? previous.length : 0);
					if (resized && this.rowTransition !== ROW_TRANSITION_INSTANT && !isAppend(previous, next)) {
						markSectionMotion(document.querySelector('.sidebar'));
					}
					this.noteRefreshSectionFloors?.();
				}
			}]
		},
		methods: {
			// After the leave transition, so the composition measured no longer counts the row that left: it
			// stays in flow for the length of its fade on purpose.
			onRowLeft() {
				// Rows of the mode being left go without a fade and without a glide: the switch answers the
				// press it was given. The group reports their leave all the same, and marking it here was the
				// one path that put the panel in motion for a press meant to be abrupt.
				if (this.modeSwitchLeaves > 0) {
					this.modeSwitchLeaves -= 1;
				} else {
					// The row held its place for the length of its fade, so the height the block loses is lost
					// here, a fade later - by which time the mark the removal itself set has run out. Marked
					// again, or the panel would glide the row away and then drop everything below it in one frame.
					markSectionMotion(document.querySelector('.sidebar'));
				}
				this.noteScheduleTreeMetrics?.();
			},
			// Rows of the mode being left go without a fade and without a glide: the switch answers the press
			// it was given. The group reports each of them a frame or two later, and by then nothing on the
			// component still says which press they belong to - so they are counted here, in the one place
			// that holds both compositions, and counted off again as they are reported.
			// A row of both lists at once - an article starred and followed - keeps its key across the switch
			// and never leaves, which is why this counts keys rather than rows.
			// One spelling of the key for the template and for the count above.
			rowKeyOf(item) {
				return rowKey(item);
			},
			countRowsLeavingWithTheMode(next, previous) {
				if (!this.modeSwitchPress) {
					return;
				}
				this.modeSwitchPress = false;
				const staying = new Set((Array.isArray(next) ? next : []).map(item => rowKey(item)));
				this.modeSwitchLeaves = (Array.isArray(previous) ? previous : []).filter(item => !staying.has(rowKey(item))).length;
			},
			// The press that takes a row out of the list stands on that row's own bell (AC-008), so the row
			// going away takes the focus to <body> with it. Run from a pre-flush watcher: the rows on screen
			// are still the previous ones, while the order a neighbour is picked from is the model's - the
			// list is free to have been redrawn since the press, and the removal itself only follows the
			// server's answer. Next row, the previous one for a row that was last, the button of the section
			// header for a list with nothing left (the list itself when there is no such button).
			moveFocusOutOfLeavingRow(next, previous) {
				const list = this.$refs.list;
				if (!(list instanceof HTMLElement)) {
					return;
				}
				const active = ui_a11y.FocusNavigator.getActiveElement(list);
				if (active === null || !list.contains(active)) {
					return;
				}
				const leaving = active.closest('[data-favorite-key]');
				if (!(leaving instanceof HTMLElement)) {
					return;
				}
				const kept = new Set(rowKeys(next));
				const key = leaving.dataset.favoriteKey;
				if (kept.has(key)) {
					return;
				}
				const order = rowKeys(previous);
				const index = order.indexOf(key);
				if (index < 0) {
					return;
				}
				const neighbour = order.slice(index + 1).find(row => kept.has(row)) ?? order.slice(0, index).reverse().find(row => kept.has(row)) ?? null;
				this.focusRowNeighbour(list, neighbour, active);
			},
			// The same control of the neighbouring row, so what changes is the place in the list and not what
			// the keyboard is standing on. A row that carries no such control is entered at its first one.
			focusRowNeighbour(list, neighbour, active) {
				const row = neighbour === null ? null : list.querySelector(`[data-favorite-key="${CSS.escape(neighbour)}"]`);
				if (!(row instanceof HTMLElement)) {
					const toggle = this.$refs.toggle;
					if (toggle instanceof HTMLElement && toggle.isConnected) {
						toggle.focus({
							preventScroll: true
						});
						return;
					}
					ui_a11y.FocusNavigator.focusContainer(list, {
						preventScroll: true
					});
					return;
				}
				const testId = active.dataset.testid;
				const sameControl = testId ? row.querySelector(`[data-testid="${CSS.escape(testId)}"]`) : null;
				const focused = sameControl instanceof HTMLElement ? ui_a11y.FocusNavigator.focusTarget(sameControl) : ui_a11y.FocusNavigator.focusFirst(row);
				if (focused === null) {
					ui_a11y.FocusNavigator.focusContainer(list, {
						preventScroll: true
					});
				}
			},
			isActiveItem(item) {
				return item.entityType === 'collection' ? Number(item.entityId) === this.selectedCollectionId && !this.selectedDocId : Number(item.entityId) === this.selectedDocId;
			},
			onToggle() {
				this.actions.toggleFavoritesSection();
			},
			modeStyle(mode) {
				return mode === this.mode ? ui_vue3_components_button.AirButtonStyle.FILLED : ui_vue3_components_button.AirButtonStyle.OUTLINE_NO_ACCENT;
			},
			modeState(mode) {
				return mode === this.mode ? ui_vue3_components_button.ButtonState.ACTIVE : null;
			},
			// The design-system counter defaults to the alert style; the filled half needs the inverted one.
			modeCounterStyle(mode) {
				return mode === this.mode ? ui_cnt.CounterStyle.FILLED_INVERTED : ui_cnt.CounterStyle.TINTED_NO_ACCENT;
			},
			// A count at the cap may be larger, so cap + 1 is passed to make the counter print "N+".
			modeCounter(item) {
				if (!this.countersReady) {
					return 0;
				}
				const count = Math.max(0, Number(item.count) || 0);
				const cap = Math.max(0, Number(item.cap) || 0);
				return cap > 0 && count >= cap ? cap + 1 : count;
			},
			// The design-system button takes no external attributes, so the ARIA state is written onto it here.
			syncModeButtons() {
				const row = this.$refs.modes;
				if (!(row instanceof HTMLElement)) {
					return;
				}
				for (const holder of row.children) {
					const button = holder.querySelector('button');
					if (!(button instanceof HTMLElement)) {
						continue;
					}
					button.setAttribute('aria-pressed', String(holder.dataset.testid === this.activeModeTestId));
					button.setAttribute('aria-controls', this.listId);
				}
			},
			onSelectMode(mode) {
				this.actions.setFavoritesSectionExpanded(true);
				// Rows leave without their fade for this one change: the box lands on the other mode's
				// composition in the same frame, and a row still fading inside it would be a row hanging out
				// of the box.
				this.rowTransition = ROW_TRANSITION_INSTANT;
				// Which rows the press takes off the screen is settled in the watcher below, where both
				// compositions are in hand.
				this.modeSwitchPress = true;
				void this.actions.setFavoritesMode(mode);
				// The mode is on from the call above, so what the block is about to draw is known right here.
				// A mode read before answers in this frame. A mode being read for the first time answers in a
				// few hundred milliseconds, and until then the only height it could publish is the height of
				// the loader - the block would give way to it and come back the moment the rows arrive, two
				// glides against each other for one press. It keeps the height it has instead and lands on the
				// composition of the new mode once, when there is one.
				this.modeSwitchPending = this.isLoadingPage;
				// Only the render the press itself causes is abrupt. The page that follows carries rows the
				// client could not know about, and those still arrive with the fade the block is drawn with.
				void this.$nextTick(() => {
					this.rowTransition = ROW_TRANSITION;
				});
			},
			onRetry() {
				if (this.isNotificationsMode) {
					void this.actions.loadSubscriptionsPage();
					return;
				}
				void this.actions.retryFavorites();
			},
			// The list scrolls inside itself past its share of the panel, so paging is driven from here
			// rather than from the sidebar's tree areas. One measurement per frame: the sentinel check
			// forces a layout flush and the answer cannot change more often than that.
			onListScroll(event) {
				const container = event.currentTarget;
				if (!(container instanceof HTMLElement)) {
					return;
				}

				// Title capping depends only on the horizontal offset, so vertical scrolling skips the pass.
				if (container.scrollLeft !== this.listScrollLeft) {
					this.listScrollLeft = container.scrollLeft;
					this.noteScheduleTreeMetrics?.();
				}
				if (this.scrollRaf) {
					return;
				}
				this.scrollRaf = requestAnimationFrame(() => {
					this.scrollRaf = 0;
					this.tryAutoLoad(container);
				});
			},
			// The mobile layout scrolls the whole panel and the list does not scroll by itself: its sentinels are
			// in sight when they are in the panel's sight.
			onPanelScroll(viewport) {
				const list = this.$refs.list;
				if (list instanceof HTMLElement) {
					this.tryAutoLoad(list, viewport);
				}
			},
			tryAutoLoad(container, viewport = container) {
				this.tryAutoLoadList(container, viewport);
				this.tryAutoLoadBranches(container, viewport);
			},
			tryAutoLoadList(container, viewport = container) {
				// A failed page is not asked for again by itself: the sentinel stays in view, so scrolling
				// would keep firing the same request. The next attempt is the user's.
				if (!this.hasNextPage || this.isLoadingPage || this.loadError !== null) {
					return;
				}
				const sentinel = container.querySelector('.js-favorites-load-more-sentinel');
				if (!(sentinel instanceof HTMLElement) || !this.isSentinelInView(viewport, sentinel)) {
					return;
				}
				void (this.isNotificationsMode ? this.actions.loadSubscriptionsPage() : this.actions.loadFavoritesPage());
			},
			// Branches expanded inside the block page the same way they do in the tree, only their
			// sentinels ride this list instead of a tree area - so they are routed from here, by the
			// namespace the sentinel carries.
			tryAutoLoadBranches(container, viewport = container) {
				for (const sentinel of container.querySelectorAll('.js-doc-load-more-sentinel')) {
					if (!(sentinel instanceof HTMLElement) || !this.isSentinelInView(viewport, sentinel)) {
						continue;
					}
					const collectionId = Number(sentinel.dataset.collectionId);
					if (!Number.isInteger(collectionId) || collectionId <= 0) {
						continue;
					}
					const rawParentId = sentinel.dataset.parentId || '';
					const parentId = rawParentId === 'root' ? null : Number(rawParentId);
					if (rawParentId !== 'root' && (!Number.isInteger(parentId) || parentId <= 0)) {
						continue;
					}
					const isShared = sentinel.dataset.treeNamespace === 'shared';
					const hasNext = isShared ? this.state.hasNextSharedChildren(collectionId, parentId) : this.state.hasNextChildren(collectionId, parentId);
					const isLoading = isShared ? this.state.isSharedChildrenLoading(collectionId, parentId) : this.state.isLoadingChildren(collectionId, parentId);
					if (!hasNext || isLoading) {
						continue;
					}
					const doc = {
						collectionId,
						id: parentId
					};
					const page = isShared ? this.actions.loadMoreSharedChildren(doc) : this.actions.loadMoreChildren(doc);
					// The next page of a branch arrives without notification states - one request
					// per page brings them, or the new rows would show no bell where a bell belongs.
					void Promise.resolve(page).then(() => this.actions.refreshFavoriteCoverage({
						collectionId,
						parentId,
						expandVia: isShared ? 'accessibleTree' : 'tree'
					}));
					break;
				}
			},
			isSentinelInView(container, sentinel) {
				const containerRect = container.getBoundingClientRect();
				const rect = sentinel.getBoundingClientRect();
				return !(rect.bottom < containerRect.top - SENTINEL_MARGIN$1 || rect.top > containerRect.bottom + SENTINEL_MARGIN$1);
			}
		},
		template: `
		<!-- Rendered even when empty so the panel does not jump on the first and last star.
				 The toggle's hit area is stretched over the whole row in CSS. -->
		<div
			class="sidebar-section-header"
			data-testid="note-sidebar-favorites-section"
		>
			<button
				ref="toggle"
				type="button"
				class="sidebar-section-header__toggle"
				:aria-expanded="isExpanded.toString()"
				:aria-controls="isExpanded ? listId : null"
				data-testid="note-sidebar-favorites-toggle"
				@click="onToggle"
			>
				<BIcon
					class="sidebar-section-header__glyph"
					:name="Outline.FAVORITE"
					:size="22"
					color="var(--ui-color-accent-main-primary)"
				/>
				<span id="note-sidebar-section-title-favorites" class="sidebar-section-header__title">{{ messages.favorites }}</span>
			</button>
			<BIcon
				class="sidebar-section-header__chevron"
				:name="chevronName"
				:size="16"
				color="var(--ui-color-base-1)"
				aria-hidden="true"
			/>
		</div>
		<!-- Outside the list so the section share counts only its rows (see refreshSectionFloors). -->
		<div
			v-if="modeSwitchVisible"
			ref="modes"
			class="favorites-modes"
			role="group"
			:aria-label="messages.favoritesModeSwitch"
			data-testid="note-sidebar-favorites-mode-switch"
		>
			<!-- The holder carries data-testid because the button takes no attributes of its own. -->
			<div
				v-for="(item, index) in modes"
				:key="item.id"
				class="favorites-mode"
				:data-testid="item.testId"
			>
				<UiButton
					:text="item.label"
					:size="ButtonSize.EXTRA_SMALL"
					:style="modeStyle(item.id)"
					:state="modeState(item.id)"
					:right-counter-value="modeCounter(item)"
					:right-counter-color="modeCounterStyle(item.id)"
					:remove-right-corners="index === 0"
					:remove-left-corners="index === modes.length - 1"
					wide
					@click="onSelectMode(item.id)"
				/>
			</div>
		</div>
		<ExpandTransition>
			<!-- The outer element is animated, the inner one scrolls: the animation clips overflow,
					 which would break the sticky row controls. -->
			<div
				v-if="isExpanded"
				:id="listId"
				ref="list"
				class="collection-list favorites-list"
				:data-floor-frozen="modeSwitchPending ? '' : null"
			>
				<!-- The drop gap is resolved against the whole area, so the area handles drag-over and drop. -->
				<ScrollArea
					modifier="favorites"
					tree-labelled-by="note-sidebar-section-title-favorites"
					@scroll.passive="onListScroll"
					@dragover="actions.onFavoriteListDragOver($event)"
					@drop="actions.onFavoriteListDrop($event)"
				>
				<template #beside>
					<!-- Beside the rows, not among them: the box below is as wide as its widest row, and a
							 line of prose in there set the width of the whole area - the message was cut off and
							 the area grew a horizontal bar. This is where the other sections keep theirs. -->
					<!-- The live region is the holder, which stands whether the list failed or not, rather than
							 the message, which does not: a region a screen reader met only at the moment it filled
							 is a region whose first message is dropped - and the first failure of a list is exactly
							 the one nothing else announces. Its content is the error of the mode that is on, so
							 nothing is said again while the same mode is redrawn. -->
					<div role="status" data-testid="note-sidebar-favorites-status">
						<div v-if="loadError !== null" class="sidebar-muted sidebar-muted--flow favorites-empty">
							{{ loadError }}
							<button type="button" class="favorites-retry" data-testid="note-sidebar-favorites-retry" @click="onRetry">
								{{ messages.favoritesRetry }}
							</button>
						</div>
					</div>
					<div
						v-if="showsEmptyState"
						class="sidebar-muted sidebar-muted--flow favorites-empty"
					>{{ emptyMessage }}</div>
				</template>
				<div v-if="showsLoader" class="sidebar-muted">
					<SidebarLoader :level="0" :tree-level="1" />
				</div>
				<!-- No wrapper tag: drag, the scroll sentinel and height floors rely on the flat structure. -->
				<TransitionGroup :name="rowTransition" @after-leave="onRowLeft">
					<FavoriteRow
						v-for="item in items"
						:key="rowKeyOf(item)"
						:item="item"
						:state="state"
						:actions="actions"
						:messages="messages"
						:is-active="isActiveItem(item)"
						:popover-class="notifyPopoverClass"
						:is-document-favorite="isDocumentFavorite"
						:toggle-document-favorite="toggleDocumentFavorite"
						@open="$emit('open', $event)"
					/>
				</TransitionGroup>
				<div
					v-if="hasNextPage"
					class="doc-load-more-sentinel js-favorites-load-more-sentinel"
					aria-hidden="true"
				></div>
				</ScrollArea>
			</div>
		</ExpandTransition>
		<div class="sidebar-section-divider" aria-hidden="true"></div>
	`
	};

	const PICKED_ROW = '.tree-row, .collection-row, .favorite-row';

	/**
	 * Marks the row a drag picks up for the picture the browser takes of it once `dragstart` is over, and only
	 * for that picture. An attribute and not a class: the class list of the row is rewritten in the same turn,
	 * when it becomes the source of the drag.
	 */
	function markDragPicture(event) {
		const target = event.target;
		if (event.defaultPrevented || !(target instanceof Element)) {
			return;
		}
		const row = target.closest(PICKED_ROW);
		if (row === null) {
			return;
		}
		row.dataset.dragPicture = '';
		setTimeout(() => {
			delete row.dataset.dragPicture;
		});
	}

	// The area of the panel a drag scrolls at its edge. A drag that never leaves the favorites block scrolls the list
	// of the block wherever the pointer is: past its bottom edge lie the knowledge bases, which it cannot drop on.
	// Any other drag scrolls the area under the pointer, and past the edge of every area - over "Archive", say - the
	// knowledge bases tree it is heading out of.
	function resolveDragScrollArea(root, {
		blockBound,
		under
	}) {
		if (blockBound) {
			const list = root.querySelector('.tree-scroll--favorites');
			return list instanceof HTMLElement ? list : null;
		}
		const area = under instanceof Element ? under.closest('.tree-scroll') : null;
		if (area instanceof HTMLElement && root.contains(area)) {
			return area;
		}
		const collections = root.querySelector('.tree-scroll--collections');
		return collections instanceof HTMLElement ? collections : null;
	}

	// Splits the panel height between sections: each gets min(content, even slice), leftovers go to the
	// others. Never below `minimum` unless the room is too small, since the panel itself does not scroll.
	function shareSectionRoom(contents, room, minimum) {
		const shares = Array.from({
			length: contents.length
		}, () => 0);
		if (contents.length === 0) {
			return shares;
		}
		const slice = Math.min(minimum, room / contents.length);
		const order = contents.map((content, index) => index).sort((a, b) => contents[a] - contents[b]);
		let remaining = room;
		let unserved = contents.length;
		for (const index of order) {
			const share = Math.min(contents[index], Math.max(remaining / unserved, slice));
			shares[index] = share;
			remaining = Math.max(0, remaining - share);
			unserved -= 1;
		}
		return shares;
	}

	const NoteEvent = {
		DOCUMENT_RENAMED: 'Note:documentRenamed',
		COLLECTION_RENAMED: 'Note:collectionRenamed',
		// Editor -> sidebar: the emoji of an open document was changed on this page (the initiator is left out
		// of the pull fan-out). Payload: `{ id, collectionId, emoji }`, emoji is null when it was removed.
		DOCUMENT_EMOJI_CHANGED: 'Note:documentEmojiChanged',
		// Payload: `{ collectionId, status: 'started' | 'cancelled' }`.
		COLLECTION_DELETION_STARTED: 'Note:collectionDeletionStarted',
		DOCUMENT_CHILDREN_CHANGED: 'Note:documentChildrenChanged',
		// An article was moved and the sidebar store already shows it in its new place: a move of this page
		// (`source: 'local'`, with the path of the new place) or one learned from pull (`source: 'pull'`).
		// Payload: `{ documentId, collectionId, parentId, fromCollectionId, source, operationId, path | null }`.
		DOCUMENT_MOVED: 'Note:documentMoved',
		// App -> editor: the path of the open article changed after a move of it or of an ancestor.
		// Payload: `{ documentId, collectionId, sharedCollectionId, collectionTitle, collectionState, parentId,
		// ancestors }`.
		DOCUMENT_PATH_CHANGED: 'Note:documentPathChanged',
		DOCUMENTS_BULK_RESTORED: 'Note:documentsBulkRestored',
		// Workspace → sidebar: a bulk archive/delete/move ran on the current page. The
		// initiator is excluded from the pull fan-out, so the sidebar tree must be
		// refreshed locally the same way a bulk restore refreshes it.
		DOCUMENTS_BULK_CHANGED: 'Note:documentsBulkChanged',
		// Cross-route bus: sidebar re-emits selected pull commands so other pages
		// (e.g. /shared/) can react without subscribing to BX.PULL directly.
		PULL_EVENT: 'Note:pullEvent',
		// Editor → app: after a push-driven capability refetch, app-level
		// routeDocumentContext.document needs the new recycleBinId/canRestore/etc
		// so menu actions (restoreFromTrash, hardDelete) can read them.
		DOCUMENT_ACCESS_SYNCED: 'Note:documentAccessSynced',
		// Bell (editor) / collection toggle (workspace) → app bus: a subscription was added or
		// removed. Retained as a general event; no in-app listener at present.
		SUBSCRIPTION_CHANGED: 'Note:subscriptionChanged',
		// Star (sidebar row, activity line, knowledge base page) -> every other star of the same object.
		// The pull event says the same thing a moment later, but the stars of one page have to agree
		// within the frame of the press, so the flag travels locally first.
		// Payload: `{ entityType, entityId, isFavorite }`.
		FAVORITE_CHANGED: 'Note:favoriteChanged',
		// The only public way in and out of the BitrixGPT panel. Payload
		// `{ desired?: 'open' | 'close' }`; without `desired` the shell toggles the current state. The
		// single listener is the note.app shell, which owns that state.
		AI_CHAT_TOGGLE_REQUESTED: 'Note:aiChatToggleRequested',
		// Who occupies the right rail: `{ owner: NoteRailOwner | null }`. Every resident
		// announces itself, and anyone seeing a foreign owner collapses.
		RAIL_OCCUPANCY_CHANGED: 'Note:railOccupancyChanged',
		// The row "Templates" of the sidebar, the crumb of a template -> the app shell, which opens the
		// window of the templates. No payload.
		TEMPLATES_OPEN_REQUESTED: 'Note:templatesOpenRequested'
	};

	// The three residents of the single right rail. The chat belongs to the app shell, the
	// other two to the document page — the vocabulary lives here, next to the event, rather than with
	// either side.
	const NoteRailOwner = Object.freeze({
		AI_CHAT: 'aiChat',
		HISTORY: 'history',
		HOTKEYS: 'hotkeys'
	});

	// The window of the templates lives with the app shell; the sidebar and the editor only ask for it.
	function requestTemplates() {
		main_core_events.EventEmitter.emit(NoteEvent.TEMPLATES_OPEN_REQUESTED, new main_core_events.BaseEvent({
			data: {}
		}));
	}

	// The copy of a cut title (.tree-row__peek) comes up over the row under the pointer
	// and on the open article. It helps only when it shows the whole title or at least this much more of it
	// than the row does; otherwise the row keeps its own title with the ellipsis of the browser.
	const COPY_MORE_PX = 40;
	const CUT = 'data-kb-name-cut';
	const NO_COPY = 'data-kb-name-no-copy';
	const COPY = '.tree-row__peek-title';
	const COPY_HOLDER = '.tree-row__peek-rest';
	// Any overflow brings up the ellipsis of the copy, so a whole title fits with no pixel to spare.
	function copyHelps(copy, nameWidth) {
		const isWhole = copy.scrollWidth <= copy.clientWidth;
		return isWhole ? copy.clientWidth > nameWidth : copy.clientWidth - nameWidth >= COPY_MORE_PX;
	}

	// Reads only. `room` is the width of the tree area: a row the copy does not help keeps its own title until
	// that width changes. A row without a copy (a base, a row of favorites, a row being renamed) is never cut.
	function measureTitleCut(row, name, room) {
		const hasCopy = row.querySelector(COPY_HOLDER) !== null;
		const isCut = hasCopy && name.scrollWidth - name.clientWidth > 1;
		const copy = isCut ? row.querySelector(COPY) : null;
		const isCopyUp = copy instanceof HTMLElement && copy.clientWidth > 0;
		return {
			row,
			isCut,
			helps: isCopyUp ? copyHelps(copy, name.clientWidth) : null,
			canShowCopy: isCut && (main_core.Dom.hasClass(row, 'is-active') || row.matches(':hover')),
			room: String(room)
		};
	}

	// Writes only where a mark actually moves. True when the copy has just come up and waits to be judged by
	// the next measure of the row.
	function writeTitleCut({
		row,
		isCut,
		helps,
		canShowCopy,
		room
	}) {
		const wasCut = row.getAttribute(CUT) === '1';
		if (!isCut || row.getAttribute(NO_COPY) !== room) {
			row.removeAttribute(NO_COPY);
		}
		let isMarked = isCut && !row.hasAttribute(NO_COPY);
		if (isMarked && helps === false) {
			isMarked = false;
			row.setAttribute(NO_COPY, room);
		}
		if (isMarked && !wasCut) {
			row.setAttribute(CUT, '1');
		} else if (!isMarked && row.hasAttribute(CUT)) {
			row.removeAttribute(CUT);
		}
		return isMarked && !wasCut && canShowCopy;
	}

	function announcement(code, doc) {
		return String(main_core.Loc.getMessage(code, {
			'#TITLE#': String(doc?.title ?? '')
		}) || '');
	}

	// A knowledge base has neighbours above and below it and nothing else, so the pair of keys the tree
	// uses to nest a row has nothing to nest here.
	const COLLECTION_MOVE_BY_KEY = Object.freeze({
		ArrowUp: KeyboardMove.UP,
		ArrowDown: KeyboardMove.DOWN
	});
	const COLLECTION_MOVE_SHORTCUTS = 'Control+Shift+ArrowUp Control+Shift+ArrowDown';

	// How long the scrollbar stays visible after scrolling stops when there is no pointer.
	const SCROLLBAR_FLASH_MS = 900;

	// The share of a section no other section may take from it, in rows. Five is what makes a list read as
	// a list: below that the section is a hint that something is there rather than a way to get to it.
	const SECTION_FLOOR_ROWS = 5;
	const SECTION_ROW_HEIGHT = 32;

	// The height transition of a section plus slack, so the panel is unmarked after the motion and not in
	// the middle of it. Held here rather than read back from the stylesheet: the value the sections move
	// over is one and the same, and a share published while unmarked lands in one step.
	const SECTION_SHARE_MS = 320;

	// A phone takes a tap for hover, and a screen without hover has nothing to rest the pointer on.
	function isTouchLayout() {
		return main_core.Dom.hasClass(document.documentElement, 'note-mobile') || window.matchMedia('(hover: none)').matches;
	}

	// The room a box keeps above and below whatever it holds.
	function blockPadding(element) {
		const style = getComputedStyle(element);
		return (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.paddingBottom) || 0);
	}

	// The strip a list area keeps clear at its right edge for its bar - the classic bar itself, or the lane of an
	// overlay one - read off a hidden area of the same kind.
	function measureAreaGutter(root) {
		const probe = document.createElement('div');
		probe.className = 'tree-scroll';
		probe.setAttribute('aria-hidden', 'true');
		probe.style.cssText = 'position: absolute; visibility: hidden; width: 100px; height: 1px; pointer-events: none;';
		root.append(probe);
		const lane = Number.parseFloat(getComputedStyle(probe).getPropertyValue('--note-scroll-lane')) || 0;
		const gutter = probe.offsetWidth - probe.clientWidth + lane;
		probe.remove();
		return Math.max(0, gutter);
	}
	const SidebarRootComponent = {
		name: 'SidebarRootComponent',
		components: {
			TreeNode,
			CollectionRowMenu,
			SidebarSearchRow,
			SidebarRail,
			SidebarFooter,
			SidebarLoader,
			BIcon: ui_iconSet_api_vue.BIcon,
			ExpandTransition,
			FavoritesSection,
			ScrollArea,
			ActionMenuButton: note_ui_actionMenu.ActionMenuButton
		},
		// <visually-hidden> comes from ui.a11y as a custom element, so it is not looked up among components.
		compilerOptions: {
			isCustomElement: tag => tag === 'visually-hidden'
		},
		props: {
			state: {
				type: Object,
				required: true
			},
			actions: {
				type: Object,
				required: true
			},
			messages: {
				type: Object,
				required: true
			},
			themeActions: {
				type: Object,
				default: null
			}
		},
		// Hidden in the public circuit: the pinned "Archive"/"Recycle bin" rows and the fallback "Shared with me"
		// row. Both are drawn without asking the permissions dictionary, which has no key for them.
		inject: {
			isPublicMode: {
				default: false
			},
			// A function default is a factory in Vue: it returns the no-op itself.
			openNoteSearch: {
				default: () => () => {}
			},
			// The base of the addresses of the circuit the shell runs in; the combat one by
			// default, so nothing changes where no base is provided.
			noteRouterBase: {
				default: '/note/'
			},
			// The flag of article templates, provided by the application once.
			templatesEnabled: {
				default: false
			}
		},
		// Tree rows live in TreeNode children. A child re-render - a row appearing, a star toggling
		// and with it the room its title has to leave - never reaches this component's updated()
		// hook, so the measure pass has to be reachable from down there.
		provide() {
			return {
				noteScheduleTreeMetrics: () => {
					this.scheduleTreeMetrics();
					this.scheduleSectionShares();
				},
				// Synchronous on purpose: what opens and closes the sections of the panel is the transition, and
				// the shares this publishes are what it moves them by. They have to stand at their destination
				// in the frame the motion starts, not one frame later.
				noteRefreshSectionFloors: hint => {
					if (this.$el instanceof HTMLElement) {
						this.refreshSectionFloors(this.$el, hint);
					}
				},
				// Whether the panel of sections is itself being drawn for the first time - the rail giving way
				// to it. A section appearing along with the panel has no motion of its own to play: what the
				// user asked for is the panel, and it is already on its way.
				noteSectionsAppearing: () => this.sectionsAppearing,
				// The rows of documents keep a column of their own for the emoji in the mobile layout.
				noteIsMobileLayout: () => Boolean(this.state.isMobile),
				// A batch of remembered branches is laid in at once: no branch of it plays its own motion, and the
				// panel is measured once when the batch is in (see the watcher below).
				noteMotionSuspended: () => this.state?.motionSuspended === true,
				noteMotionHeld: () => this.isMotionHeld(),
				noteIndentStep: () => indentStepFor(this.state?.isMobile === true),
				// The rows of the tree screen carry no "+" and no star: only their "..." stays.
				noteIsMobile: () => this.state?.isMobile === true,
				noteBranchWindow: this.state?.branchWindow ?? null,
				noteRename: this.state?.treeBranchesRenameEnabled === true ? {
					rowKey: () => this.state.renamingRowKey ?? null,
					start: (doc, rowKey) => this.startRenameDocument(doc, rowKey),
					save: (doc, title) => this.actions.confirmRenameDocument(doc.id, title, doc.collectionId, this.rowRenameOptions(doc)),
					cancel: () => this.actions.cancelRenameDocument(),
					label: main_core.Loc.getMessage('NOTE_SIDEBAR_RENAME_LABEL') ?? ''
				} : null,
				// The "..." of the rows of every section: one menu open at a time across the panel, the items
				// of manage handed to the actions of the sidebar with the document of the row.
				// The rows of the mobile layout: the native sheet of the application and the record for "Undo".
				noteRowSheet: {
					isMobile: () => this.state?.isMobile === true,
					port: this.actions.rowSheet ?? null,
					lastAction: this.actions.lastAction ?? null
				},
				noteRowMenu: {
					isEnabled: () => this.actions.isRowMenuEnabled?.() === true,
					service: this.rowMenuService,
					// `opener` is the "..." the item was taken from: the focus comes back to it, or to what is
					// next to the row when the row is gone. `recorder` keeps the action for "Undo" (mobile layout).
					handlers: {
						openMove: (doc, {
							opener = null,
							recorder = null
						} = {}) => this.openMoveDialogFromRow(doc, opener, recorder),
						archive: (doc, {
							opener = null,
							recorder = null
						} = {}) => this.removeRow(() => this.actions.archiveDocument(doc, {
							recorder
						}), opener, announcement('NOTE_SIDEBAR_ARCHIVE_DONE_ARIA', doc)),
						remove: (doc, {
							opener = null,
							recorder = null
						} = {}) => this.removeRow(() => this.actions.deleteDocument(doc, {
							recorder
						}), opener, announcement('NOTE_SIDEBAR_DELETE_DONE_ARIA', doc)),
						// The same scenarios the page of the base runs, with its confirmations.
						archiveCollection: (collection, {
							opener = null
						} = {}) => this.removeRow(() => this.actions.archiveCollection(collection), opener, announcement('NOTE_SIDEBAR_COLLECTION_ARCHIVE_DONE_ARIA', {
							title: collection.name
						})),
						removeCollection: (collection, {
							opener = null
						} = {}) => this.removeRow(() => this.actions.deleteCollection(collection), opener, announcement('NOTE_SIDEBAR_COLLECTION_DELETE_DONE_ARIA', {
							title: collection.name
						}))
					}
				}
			};
		},
		data() {
			return {
				isSidebarResizing: false,
				sidebarResizeStartX: 0,
				sidebarResizeStartWidth: 0,
				sidebarResizeX: 0,
				sidebarResizeRaf: 0,
				hoveredRow: null,
				renameCollectionCancelled: false,
				dragAutoScrollRaf: 0,
				dragAutoScrollSpeed: 0,
				dragLastClientX: 0,
				dragLastClientY: 0,
				dragOverCaptureHandler: null,
				dragScrollDuringDrag: null,
				dispatchingSyntheticDragOver: false,
				sidebarScrollRaf: 0,
				treeMetricsRaf: 0,
				treeMetricsAll: false,
				treeMetricsRows: ui_vue3.markRaw(new Set()),
				sectionSharesRaf: 0,
				sectionSharesDragging: false,
				// Set for the one render in which the rail gives way to the sections (see the watcher below).
				sectionsAppearing: false,
				sidebarResizeObserver: null,
				// The tree of the mobile layout is hidden away from its screen and in the search mode, and shown again.
				treeAreaObserver: null,
				treeAreaShown: false,
				treeAreaLayoutRaf: 0,
				// The mobile layout sizes a section by what it holds: a change of that is a share to publish anew.
				sectionAreaObserver: null,
				sectionAreas: ui_vue3.markRaw(new Set()),
				// Only the area under the pointer shows its scrollbar thumb.
				pointerScrollArea: null,
				pointerScrollHandler: null,
				pointerScrollLeaveHandler: null,
				scrollFlashHandler: null,
				scrollFlashTimers: ui_vue3.markRaw(new Map()),
				sharedSentinelObserver: null,
				observedSharedSentinel: null,
				sharedSentinelVisible: false,
				sharedPumpRunning: false,
				treeScrollLeft: ui_vue3.markRaw(new WeakMap()),
				// One ref function per base, kept: see TreeNode.registerBranch.
				rootBranchRefs: ui_vue3.markRaw(new Map()),
				rowMenuService: ui_vue3.markRaw(new note_ui_actionMenu.ActionMenuService({
					compact: true
				})),
				// The base whose "..." holds its menu open: the row keeps its hover look meanwhile.
				openCollectionMenuId: null,
				// The "..." of the header of "Shared with me" holds its menu open: the header keeps its hover look.
				sharedMenuOpen: false,
				// Lists folding away: the line of a collapsed empty section waits for its list to go.
				sharedListLeaving: false,
				collectionsListLeaving: false
			};
		},
		// Before the rows mount: they are registered with the window on the way in, and look for their scroller there.
		created() {
			// The tooltip of the dot of the collapsed "Shared with me": an instance of its own, kept out of the state.
			this.sharedHeaderTooltip = null;
			this.state.branchWindow?.setHost({
				// The mobile layout scrolls the whole panel in one area, the web one every section in its own.
				scrollerOf: namespace => {
					if (this.state.isMobile) {
						return this.$el?.querySelector?.('.sidebar-content') ?? null;
					}
					return this.treeAreaOf(namespace);
				},
				originOf: (namespace, scroller) => {
					const first = this.treeAreaOf(namespace)?.querySelector(namespace === 'shared' ? '.tree-scroll__inner > ul.tree-branch' : '.collection-row');
					return first ? first.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop : null;
				},
				holdMotion: () => this.holdMotion()
			});
		},
		mounted() {
			const content = this.$refs.sidebarContent;
			if (content) {
				this.dragOverCaptureHandler = event => this.onDragOverCapture(event);
				content.addEventListener('dragover', this.dragOverCaptureHandler, true);
				// Scroll does not bubble, but the capture path still walks the ancestors, so one listener
				// here covers both tree areas below.
				this.dragScrollDuringDrag = () => this.onScrollDuringDrag();
				content.addEventListener('scroll', this.dragScrollDuringDrag, {
					passive: true,
					capture: true
				});

				// The accessible-tree section can page through windows that yield nothing showable (rows
				// the user is denied, or nodes deep inside an already-shared subtree). While that lasts
				// the section renders empty, so it never scrolls and the scroll-driven sentinel check can
				// never fire — paging would stop with a live cursor. Visibility, unlike scrolling, still
				// reports the sentinel, so an empty section keeps paging exactly while it is on screen.
				if (typeof IntersectionObserver === 'function') {
					this.sharedSentinelObserver = new IntersectionObserver(entries => {
						this.sharedSentinelVisible = entries.some(entry => entry.isIntersecting);
						void this.pumpSharedSection();
					},
					// Viewport as the root, not the panel: the section scrolls inside its own tree area
					// now, and intersection already accounts for every clipping ancestor on the way.
					{
						rootMargin: '24px'
					});
					this.syncSharedSentinelObserver();
				}
			}

			// Which titles are cut is measured against the visible area, so a change of sidebar
			// width has to re-run the pass.
			if (this.$el instanceof HTMLElement) {
				// The whole panel: leaving over the adjacent width handle must hide the thumb too.
				this.pointerScrollHandler = event => this.syncPointerScrollArea(event);
				this.pointerScrollLeaveHandler = () => this.clearPointerScrollArea();
				// Where there is no pointer to be inside anything, the bar answers to the scrolling itself:
				// one listener for every area of the panel, capture phase because scroll does not bubble.
				this.scrollFlashHandler = event => {
					this.flashScrollbar(event.target);
					this.closeRowMenuOnScroll(event.target);
				};
				this.$el.addEventListener('scroll', this.scrollFlashHandler, true);
				this.$el.addEventListener('pointermove', this.pointerScrollHandler, true);
				this.$el.addEventListener('pointerleave', this.pointerScrollLeaveHandler);
			}
			if (typeof ResizeObserver === 'function' && this.$el instanceof HTMLElement) {
				this.sidebarResizeObserver = new ResizeObserver(() => {
					this.scheduleTreeMetrics();
					this.scheduleSectionShares();
				});
				this.sidebarResizeObserver.observe(this.$el);
			}
			this.syncSharedHeaderTip();
			if (typeof ResizeObserver === 'function' && content) {
				this.treeAreaObserver = new ResizeObserver(() => this.onTreeAreaResize());
				this.treeAreaObserver.observe(content);
			}
			this.scheduleTreeMetrics();
			this.scheduleSectionShares();
		},
		updated() {
			this.scheduleTreeMetrics();
			this.syncDragSectionShares();
			this.scheduleSectionShares();
			// The sentinel is v-if'd on sharedHasNextPage and re-created with the section, so the
			// observed node has to be re-pointed after a render. Cheap: one querySelector and an
			// identity check.
			this.syncSharedSentinelObserver();
		},
		beforeUnmount() {
			this.dropSharedHeaderTip();
			this.state.branchWindow?.destroy();
			this.clearSidebarResizeState();
			// Not part of the drag state: a drag that ends with the pointer still on the handle leaves the
			// boundary lit on purpose, so only going away clears this one.
			this.onSidebarResizeHover(false);
			this.stopDragAutoScroll();
			if (this.sidebarScrollRaf) {
				cancelAnimationFrame(this.sidebarScrollRaf);
				this.sidebarScrollRaf = 0;
			}
			if (this.treeMetricsRaf) {
				cancelAnimationFrame(this.treeMetricsRaf);
				this.treeMetricsRaf = 0;
			}
			this.treeMetricsRows.clear();
			if (this.sectionSharesRaf) {
				cancelAnimationFrame(this.sectionSharesRaf);
				this.sectionSharesRaf = 0;
			}
			if (this.$el instanceof HTMLElement) {
				if (this.scrollFlashHandler) {
					this.$el.removeEventListener('scroll', this.scrollFlashHandler, true);
				}
				if (this.pointerScrollHandler) {
					this.$el.removeEventListener('pointermove', this.pointerScrollHandler, true);
				}
				if (this.pointerScrollLeaveHandler) {
					this.$el.removeEventListener('pointerleave', this.pointerScrollLeaveHandler);
				}
			}
			for (const timer of this.scrollFlashTimers.values()) {
				clearTimeout(timer);
			}
			this.scrollFlashTimers.clear();
			this.clearPointerScrollArea();
			if (this.sidebarResizeObserver) {
				this.sidebarResizeObserver.disconnect();
				this.sidebarResizeObserver = null;
			}
			if (this.treeAreaObserver) {
				this.treeAreaObserver.disconnect();
				this.treeAreaObserver = null;
			}
			if (this.sectionAreaObserver) {
				this.sectionAreaObserver.disconnect();
				this.sectionAreaObserver = null;
			}
			this.sectionAreas.clear();
			if (this.treeAreaLayoutRaf) {
				cancelAnimationFrame(this.treeAreaLayoutRaf);
				this.treeAreaLayoutRaf = 0;
			}
			if (this.sharedSentinelObserver) {
				this.sharedSentinelObserver.disconnect();
				this.sharedSentinelObserver = null;
				this.observedSharedSentinel = null;
				this.sharedSentinelVisible = false;
			}
			const content = this.$refs.sidebarContent;
			if (content && this.dragOverCaptureHandler) {
				content.removeEventListener('dragover', this.dragOverCaptureHandler, true);
			}
			if (content && this.dragScrollDuringDrag) {
				content.removeEventListener('scroll', this.dragScrollDuringDrag, true);
			}
		},
		// The menu of the rows outlives each row and goes with the panel.
		unmounted() {
			this.rowMenuService.destroy();
		},
		computed: {
			landmarkLabel() {
				return main_core.Loc.getMessage('NOTE_SIDEBAR_LANDMARK_LABEL');
			},
			// The personal sections of the panel - the favorites block and the toggles that belong
			// to it. They exist for a reader with an account and do not exist for one without: the
			// permissions dictionary keeps rights on collections and has no key for a personal list, so
			// this is the one place that turns the circuit of the shell into the composition of sections.
			personalSectionsVisible() {
				return !this.isPublicMode;
			},
			// A nested row of the favorites block is dragged within its branch: the same article drawn in the tree
			// shows none of that drag.
			treeDocDragItem() {
				const item = this.state.docDragItem;
				return item && !item.boundary ? item : null;
			},
			treeDocDropTarget() {
				const target = this.state.docDropTarget;
				return target && !target.scope ? target : null;
			},
			// The "..." in place of the star of a base row, as on the rows of the articles.
			hasCollectionRowMenu() {
				return this.personalSectionsVisible && this.actions.isRowMenuEnabled?.() === true;
			},
			// "Shared with me" is drawn only where the server switched it on (SHARED_TREE_ENABLED).
			sharedSectionVisible() {
				return !this.isPublicMode && this.state.sharedTreeEnabled === true;
			},
			displayedCollections() {
				return this.state.collections;
			},
			// The rows each open knowledge base draws at its root, and the room left for those it leaves out.
			rootBranchRows() {
				const rows = {};
				for (const collection of this.displayedCollections) {
					const id = Number(collection.id);
					const docs = this.rootDocsFor(collection);
					const branchWindow = this.state.branchWindow;
					rows[id] = branchWindow ? branchWindow.rowsOf('collection', id, null, docs) : {
						rows: docs,
						head: 0,
						tail: 0,
						gaps: {}
					};
				}
				return rows;
			},
			displayedLoading() {
				return this.state.collectionsLoading;
			},
			childrenGetter() {
				return this.state.getChildren;
			},
			// Empty-state prose lives beside the scrolling tree, not inside it, so it wraps against
			// the panel width. Inside it would depend on the measured visible width and reflow to a
			// different line count right after the expand animation had already sized itself.
			isCollectionsEmpty() {
				return !this.displayedLoading && this.displayedCollections.length === 0;
			},
			// "Archive" and "Recycle bin": pinned below the lists on the web, the last rows of the tree screen.
			pinnedRows() {
				if (this.isPublicMode) {
					return [];
				}

				// The templates of every base the person reads; the window is the web's (M3).
				const templates = this.templatesEnabled && !this.state.isMobile ? [{
					id: 'templates',
					title: this.messages.templates,
					icon: 'o-template-plus',
					testId: 'note-sidebar-templates',
					active: false,
					open: () => requestTemplates()
				}] : [];
				return [...templates, {
					id: 'archive',
					title: this.messages.archive,
					icon: 'o-box-with-lid',
					testId: 'note-sidebar-archive',
					active: this.state.selectedArchiveView,
					open: () => this.actions.navigateToArchive()
				}, {
					id: 'recycle-bin',
					title: this.messages.recycleBin,
					icon: 'o-trashcan',
					testId: 'note-sidebar-recyclebin',
					active: this.state.selectedRecycleBinView,
					open: () => this.actions.navigateToRecycleBin()
				}];
			},
			canCreateCollection() {
				return Boolean(this.state.permissions?.canEditCollections);
			},
			isSharedEmpty() {
				return !this.state.sharedLoading && !this.state.sharedHasNextPage && this.state.sharedDocuments.length === 0;
			},
			// A collapsed section is read only once opened, so before the first read its emptiness is known only
			// from the number of its rows the page brought; with neither, nothing is said about it. Neither number
			// nor read list answers once a push made the section stale or the server counts new articles in it.
			isSharedKnownEmpty() {
				if (this.state.sharedStale === true || Number(this.state.sharedUnreadCount) > 0) {
					return false;
				}
				if (this.state.sharedHydrated === true) {
					return this.isSharedEmpty;
				}
				return this.state.sharedCountKnown === true && this.state.sharedCount === 0;
			},
			// A section known to be empty has no list to open: its line stands under the header whether the section
			// is open or not, so a press on the header moves nothing. Two lines swapped - one under the header, one
			// in the folding list - blinked and shook the panel on every press.
			sharedListShown() {
				return this.state.sharedSectionExpanded && !this.isSharedKnownEmpty;
			},
			collectionsListShown() {
				return this.state.collectionsSectionExpanded && !this.isCollectionsEmpty;
			},
			sharedEmptyLine() {
				return !this.sharedListShown && !this.sharedListLeaving && this.isSharedKnownEmpty;
			},
			collectionsEmptyLine() {
				return !this.collectionsListShown && !this.collectionsListLeaving && this.isCollectionsEmpty;
			},
			// New articles under a collapsed "Shared with me": the dot of a new row after its title, the number in its
			// tooltip and in the description of the header. The open section shows the dots of its rows instead.
			sharedHeaderDot() {
				return !this.state.sharedSectionExpanded && Number(this.state.sharedUnreadCount) > 0;
			},
			// A count at the cap may be larger: one less than the cap with a plus, as the counters of the panel print it.
			sharedNewTip() {
				const count = Math.max(0, Number(this.state.sharedUnreadCount) || 0);
				const cap = Math.max(0, Number(this.state.sharedUnreadCountCap) || 0);
				const isCapped = cap > 0 && count >= cap;
				const shown = isCapped ? cap - 1 : count;
				return String(main_core.Loc.getMessagePlural(this.messages.sharedNewTip, shown, {
					'#COUNT#': isCapped ? `${shown}+` : String(shown)
				}) || '');
			},
			// The "..." of the header holds one item, taking the dots away, so it stands only while there is a dot to
			// take: the server counts new articles, or a row of the list is new.
			sharedMenuVisible() {
				return this.state.sharedUnreadKnown === true && (Number(this.state.sharedUnreadCount) > 0 || this.state.sharedDocuments.some(doc => doc.isUnread === true));
			},
			sharedHeaderTip() {
				return this.sharedHeaderDot ? this.sharedNewTip : '';
			},
			sharedChevron() {
				return this.state.sharedSectionExpanded ? ui_iconSet_api_vue.Outline.CHEVRON_TOP_L : ui_iconSet_api_vue.Outline.CHEVRON_DOWN_L;
			},
			collectionsChevron() {
				return this.state.collectionsSectionExpanded ? ui_iconSet_api_vue.Outline.CHEVRON_TOP_L : ui_iconSet_api_vue.Outline.CHEVRON_DOWN_L;
			}
		},
		watch: {
			sharedHeaderTip: {
				handler() {
					this.syncSharedHeaderTip();
				},
				flush: 'post'
			},
			// Before the render that takes a list out, so the line never stands over it while it folds.
			sharedListShown(shown, wasShown) {
				this.sharedListLeaving = wasShown === true && shown === false;
			},
			collectionsListShown(shown, wasShown) {
				this.collectionsListLeaving = wasShown === true && shown === false;
			},
			// The handle is drawn only in the expanded panel, so collapsing takes it out from under the
			// pointer and no leave event follows: the boundary would stay lit with nothing to grab.
			'state.sidebarCollapsed': function (collapsed) {
				if (collapsed) {
					this.onSidebarResizeHover(false);
				}
			},
			'state.renamingCollectionId': function (value) {
				this.renameCollectionCancelled = false;
				if (value !== null) {
					this.$nextTick(() => {
						const input = this.$refs[`renameCollectionInput-${value}`];
						const el = Array.isArray(input) ? input[0] : input;
						if (el) {
							el.focus();
							el.select();
						}
					});
				}
			},
			// The panel of sections replaces the rail whole, so every section in it is drawn anew - and Vue
			// runs the enter transition of each, because the transition itself is new too. There is nothing
			// to open here: the sections were left as they stand, and one of them opening marks the panel, at
			// which point every section still finding its share is carried to it over 275ms instead of being
			// drawn at it. Set before the render (a watcher runs ahead of it) and cleared once it is over.
			'state.sidebarCollapsed': function (collapsed) {
				if (collapsed) {
					return;
				}
				this.sectionsAppearing = true;
				this.$nextTick(() => {
					this.sectionsAppearing = false;
					// The shares of a panel just drawn are published by a pass a frame away, and until it runs
					// every section stands at the height its own content gives it. Here instead, in the tick the
					// sections are in the document and before the frame is painted, so the panel is drawn at its
					// shares rather than stepping to them.
					if (this.$el instanceof HTMLElement) {
						this.refreshSectionFloors(this.$el);
					}
				});
			},
			'state.motionSuspended': function (suspended) {
				if (!(this.$el instanceof HTMLElement)) {
					return;
				}
				if (suspended) {
					this.$el.toggleAttribute('data-motion-held', true);
					return;
				}
				this.holdMotion();
				this.refreshSectionFloors(this.$el);
				this.refreshTreeMetrics();
			},
			// A load already in flight makes the pump a no-op, and the sentinel stays visible without
			// changing state, so nothing would re-arm it. Its completion is that re-arm.
			'state.sharedLoading': function (value) {
				if (!value) {
					void this.pumpSharedSection();
				}
			}
		},
		methods: {
			// A hit on the area's own scrollbar reports the area itself as the target.
			syncPointerScrollArea(event) {
				const target = event.target instanceof Element ? event.target : null;
				const area = target ? target.closest('.tree-scroll') : null;
				const next = area instanceof HTMLElement ? area : null;
				if (next === this.pointerScrollArea) {
					return;
				}
				this.clearPointerScrollArea();
				this.pointerScrollArea = next;
				if (next) {
					next.classList.add('is-pointer-inside');
				}
			},
			// Touch screens report no pointer position between gestures, so the bar is shown while the area scrolls.
			flashScrollbar(target) {
				const area = target instanceof Element ? target.closest('.tree-scroll') : null;
				if (!(area instanceof HTMLElement)) {
					return;
				}
				area.classList.add('is-scrolling');
				clearTimeout(this.scrollFlashTimers.get(area));
				this.scrollFlashTimers.set(area, setTimeout(() => {
					area.classList.remove('is-scrolling');
					this.scrollFlashTimers.delete(area);
				}, SCROLLBAR_FLASH_MS));
			},
			// The menu of a row stands where its "..." was: scrolled away from under it, the row takes it along.
			closeRowMenuOnScroll(target) {
				if (target instanceof Element && target.closest('.tree-scroll') && this.rowMenuService.isOpen()) {
					this.rowMenuService.close();
				}
			},
			clearPointerScrollArea() {
				if (this.pointerScrollArea) {
					this.pointerScrollArea.classList.remove('is-pointer-inside');
					this.pointerScrollArea = null;
				}
			},
			onOpenSearch() {
				if (!this.isPublicMode) {
					this.$nextTick(() => this.openNoteSearch());
				}
			},
			onSidebarResizeStart(event) {
				if (!(event instanceof MouseEvent) || event.button !== 0) {
					return;
				}
				if (!main_core.Type.isFunction(this.actions.setSidebarWidth)) {
					return;
				}
				if (this.state.sidebarCollapsed) {
					return;
				}
				event.preventDefault();
				this.isSidebarResizing = true;
				this.sidebarResizeStartX = event.clientX;
				this.sidebarResizeStartWidth = Number(this.state.sidebarWidth) || 280;
				main_core.Dom.addClass(document.body, 'note-sidebar-resizing');
				main_core.Event.bind(document, 'mousemove', this.onSidebarResizeMove);
				main_core.Event.bind(document, 'mouseup', this.onSidebarResizeEnd);
				main_core.Event.bind(window, 'blur', this.onSidebarResizeCancel);
			},
			// Hover of the handle, published for the header: while a drag is on, the pointer may leave the
			// handle and the boundary must stay lit, so the drag class is the one that decides then.
			onSidebarResizeHover(over) {
				if (over) {
					main_core.Dom.addClass(document.body, 'note-sidebar-resize-hover');
					return;
				}
				main_core.Dom.removeClass(document.body, 'note-sidebar-resize-hover');
			},
			onSidebarResizeMove(event) {
				if (!this.isSidebarResizing || !main_core.Type.isFunction(this.actions.setSidebarWidth)) {
					return;
				}

				// One width per frame: the pointer moves several times a frame, and every width re-renders the layout.
				this.sidebarResizeX = event.clientX;
				if (this.sidebarResizeRaf === 0) {
					this.sidebarResizeRaf = requestAnimationFrame(() => {
						this.sidebarResizeRaf = 0;
						this.applySidebarResizeWidth();
					});
				}
			},
			applySidebarResizeWidth() {
				const deltaX = this.sidebarResizeX - this.sidebarResizeStartX;
				this.actions.setSidebarWidth(this.sidebarResizeStartWidth + deltaX);
			},
			onSidebarResizeEnd() {
				if (!this.isSidebarResizing) {
					return;
				}

				// The last move may still wait for its frame: the width saved is the one the pointer left.
				if (this.sidebarResizeRaf !== 0) {
					this.applySidebarResizeWidth();
				}
				if (main_core.Type.isFunction(this.actions.saveSidebarWidth)) {
					this.actions.saveSidebarWidth(this.state.sidebarWidth);
				}
				this.clearSidebarResizeState();
			},
			onSidebarResizeCancel() {
				if (!this.isSidebarResizing) {
					return;
				}
				this.clearSidebarResizeState();
			},
			clearSidebarResizeState() {
				this.isSidebarResizing = false;
				if (this.sidebarResizeRaf !== 0) {
					cancelAnimationFrame(this.sidebarResizeRaf);
					this.sidebarResizeRaf = 0;
				}
				main_core.Dom.removeClass(document.body, 'note-sidebar-resizing');
				main_core.Event.unbind(document, 'mousemove', this.onSidebarResizeMove);
				main_core.Event.unbind(document, 'mouseup', this.onSidebarResizeEnd);
				main_core.Event.unbind(window, 'blur', this.onSidebarResizeCancel);
			},
			// The rail's search entry expands the panel and asks for the caret: with the field only
			// rendered in the expanded panel, focus has to wait for that render.
			onRailExpand(payload) {
				this.onToggleSidebarCollapsed();
				if (!payload?.focusSearch || this.state.sidebarCollapsed) {
					return;
				}
				this.$nextTick(() => {
					this.$refs.searchRow?.focusInput();
				});
			},
			onToggleSidebarCollapsed() {
				if (!main_core.Type.isFunction(this.actions.toggleSidebarCollapsed)) {
					return;
				}
				this.clearSidebarResizeState();
				const isCollapsed = Boolean(this.actions.toggleSidebarCollapsed());
				if (main_core.Type.isFunction(this.actions.saveSidebarState)) {
					this.actions.saveSidebarState({
						width: this.state.sidebarWidth,
						collapsed: isCollapsed
					});
				}
			},
			getSidebarToggleLabel() {
				return this.state.sidebarCollapsed ? main_core.Loc.getMessage('NOTE_SIDEBAR_TOGGLE_EXPAND') : main_core.Loc.getMessage('NOTE_SIDEBAR_TOGGLE_COLLAPSE');
			},
			isCollectionFavorite(collection) {
				return this.state.favorites.isFavorite('collection', Number(collection?.id));
			},
			collectionFavoriteLabel(collection) {
				return this.isCollectionFavorite(collection) ? this.messages.favoriteOff : this.messages.favoriteOn;
			},
			onToggleCollectionFavorite(collection, event) {
				event.stopPropagation();
				void this.toggleCollectionFavorite(collection);
			},
			toggleCollectionFavorite(collection) {
				return this.actions.toggleFavorite({
					entityType: 'collection',
					entityId: Number(collection?.id)
				},
				// What the row already knows, so the block draws it at once instead of after a read.
				{
					title: String(collection?.name ?? ''),
					emoji: collection?.emoji ?? null,
					canManagePermissions: collection?.canManagePermissions === true
				});
			},
			// A base of the tree is live: an archived one leaves the list.
			collectionRowMenuTarget(collection) {
				return {
					id: Number(collection.id),
					title: collection.name,
					emoji: collection.emoji ?? null,
					canManagePermissions: this.actions.canManageCollectionPermissions(collection),
					isArchived: false,
					rightsPending: false
				};
			},
			// The "+" of the row, which the phone does not draw, as the first item of its menu.
			collectionMenuCreate(collection) {
				if (!this.state.isMobile || !this.canEditCollection(collection)) {
					return null;
				}
				return () => this.actions.createDocumentForCollection(collection);
			},
			onCollectionMenuClose(collection) {
				if (this.openCollectionMenuId === Number(collection.id)) {
					this.openCollectionMenuId = null;
				}
			},
			// No bell until the row's notify state is loaded; the store reads it with the page of the row.
			sharedNotifyState(doc) {
				if (!note_ui_documentHistory.hasSubscriptionSurface(note_ui_documentHistory.SUBSCRIPTION_SCOPE_DOCUMENT, this.state.notificationsEnabled)) {
					return null;
				}
				return this.state.favorites.notifyOf('document', Number(doc?.id));
			},
			// The answer goes back to the row: the "..." of the row tells the result and settles the focus by it.
			onToggleSharedNotify(doc) {
				return this.actions.toggleFavoriteNotify({
					entityType: 'document',
					entityId: Number(doc?.id)
				});
			},
			// Star of a tree row - passed down the recursive TreeNode instead of read there, so the store
			// stays the only owner of the state.
			isDocumentFavorite(doc) {
				return this.state.favorites.isFavorite('document', Number(doc?.id));
			},
			toggleDocumentFavorite(doc, hint = null) {
				return this.actions.toggleFavorite({
					entityType: 'document',
					entityId: Number(doc?.id)
				},
				// The row of the tree carries everything a row of the block needs except the values the
				// server assigns, so the block draws it at once instead of after a read.
				{
					...hint,
					title: String(doc?.title ?? ''),
					emoji: doc?.emoji ?? null,
					collectionId: Number(doc?.collectionId),
					parentId: doc?.parentId ?? null,
					hasChildren: doc?.hasChildren === true
				});
			},
			onOpenFavorite(item) {
				if (item?.entityType === 'collection') {
					this.onCollectionPlateClick({
						id: Number(item.entityId),
						name: String(item.title ?? '')
					}, 'favorites');
					return;
				}
				note_analytics.NoteAnalytics.documentViewed('side_menu');
				this.actions.openDocument({
					id: Number(item.entityId)
				}, 'favorites');
			},
			treeAreaOf(namespace) {
				return this.$el?.querySelector?.(namespace === 'shared' ? '.tree-scroll--shared' : '.tree-scroll--collections') ?? null;
			},
			// The branch window leaves a hidden tree as it is (see BranchWindow.layout): the tree of the mobile
			// layout coming into sight again - its screen entered, the search left - is laid out once it is drawn.
			onTreeAreaResize() {
				const content = this.$refs.sidebarContent;
				const shown = content instanceof HTMLElement && content.clientHeight > 0;
				const appeared = shown && !this.treeAreaShown;
				this.treeAreaShown = shown;
				if (!appeared || !this.state.isMobile || !this.state.branchWindow || this.treeAreaLayoutRaf) {
					return;
				}
				this.treeAreaLayoutRaf = requestAnimationFrame(() => {
					this.treeAreaLayoutRaf = 0;
					this.state.branchWindow?.layout();
				});
			},
			// The mobile layout scrolls the panel as a whole: the end of the panel is the end of the list of bases.
			isCollectionsPagingArea(target) {
				if (this.state.isMobile) {
					return target === this.$refs.sidebarContent;
				}
				return main_core.Dom.hasClass(target, 'tree-scroll--collections');
			},
			onSidebarContentScroll(event) {
				if (this.state.isMobile) {
					this.onTreeAreaScroll(event);
				}
			},
			// Both axes of a tree area come through here: the panel itself no longer scrolls, so this is
			// also where paging on approach to the end of a list is decided.
			onTreeAreaScroll(event) {
				const target = event.target;
				// What the measure pass writes answers to the horizontal offset alone, so scrolling a list
				// down changes nothing in it. Run on every frame of every scroll it re-measured every row
				// of every area of the panel for nothing.
				if (target instanceof HTMLElement && this.hasAreaScrolledSideways(target)) {
					this.scheduleTreeMetrics();
				}
				this.onScrollDuringDrag();
				if (!(target instanceof HTMLElement)) {
					return;
				}

				// Scroll fires several times per frame, and the sentinel walk below measures every
				// sentinel — each measurement forces a layout flush. One pass per frame is as often as
				// the answer can change, so extra events are dropped rather than queued.
				if (this.sidebarScrollRaf) {
					return;
				}
				this.sidebarScrollRaf = requestAnimationFrame(() => {
					this.sidebarScrollRaf = 0;
					this.processSidebarScroll(target);
				});
			},
			// Horizontal offset of an area as the measure pass last saw it. Areas as keys in a weak map, so
			// an area that goes away with its section takes its entry with it.
			hasAreaScrolledSideways(area) {
				const offset = area.scrollLeft;
				if (this.treeScrollLeft.get(area) === offset) {
					return false;
				}
				this.treeScrollLeft.set(area, offset);
				return true;
			},
			scheduleTreeMetrics() {
				this.treeMetricsAll = true;
				this.requestTreeMetricsFrame();
			},
			// The pointer and the keyboard focus change the room of the row they enter and of the one they
			// leave, and nothing else in the panel. A pass over every row on each of them cost a frame of its
			// own on a long tree.
			scheduleRowMetrics(row) {
				if (!(row instanceof HTMLElement)) {
					return;
				}
				this.treeMetricsRows.add(row);
				this.requestTreeMetricsFrame();
			},
			requestTreeMetricsFrame() {
				if (this.treeMetricsRaf) {
					return;
				}
				this.treeMetricsRaf = requestAnimationFrame(() => {
					this.treeMetricsRaf = 0;
					const rows = this.treeMetricsAll ? null : [...this.treeMetricsRows];
					this.treeMetricsAll = false;
					this.treeMetricsRows.clear();
					this.refreshTreeMetrics(rows);
				});
			},
			// Kept apart from the pass above, which runs on every scroll frame: the shares answer to WHAT the
			// panel holds, not to where a list is scrolled. Recounted on a scroll they moved the section under
			// the finger every time scrolling brought in another page of rows.
			//
			// Once per change, never per frame. What a section opening or closing changes is known the moment
			// it starts - the shares of the layout it ends in - and the stylesheet carries the sections there
			// over the time the motion takes. Counted every frame instead, the arithmetic itself became the
			// animation: rounding, a guard against rewriting a share by a hair, and a section measured while
			// in motion each turned what should be one glide into steps of their own size.
			// The shares are frozen for as long as a row is being dragged (see refreshSectionFloors), so the
			// layout the drop ends in is published here, once, when the drag is over - and published with the
			// panel marked, so the sections move to it over the same transition they open with instead of
			// stepping there in one frame.
			syncDragSectionShares() {
				const dragging = this.isAnyDragActive();
				if (dragging === this.sectionSharesDragging) {
					return;
				}
				this.sectionSharesDragging = dragging;
				if (dragging) {
					return;
				}
				const root = this.$el;
				if (!(root instanceof HTMLElement)) {
					return;
				}
				const panel = root.querySelector('.sidebar-sections');
				if (!(panel instanceof HTMLElement)) {
					return;
				}

				// Marked first, so the sections move to the shares published below over the transition they
				// open with; the mark lasts the length of the motion, so the passes that follow - a branch
				// rendered, a page of a list loaded - land through it too and not beside it.
				markSectionMotion(panel, SECTION_SHARE_MS);
				this.refreshSectionFloors(root);
			},
			scheduleSectionShares() {
				if (this.sectionSharesRaf) {
					return;
				}
				this.sectionSharesRaf = requestAnimationFrame(() => {
					this.sectionSharesRaf = 0;
					if (this.$el instanceof HTMLElement) {
						this.refreshSectionFloors(this.$el);
					}
				});
			},
			// One pass per frame over every tree area: marks rows whose title is cut for the copy of the title to
			// come up over them (see utils/title-copy), marks the titles the ellipsis must leave alone (see
			// .row-title__clip), and publishes the strip the scroll bar takes off the right edge. The visible width
			// itself is never written: the stylesheet reads it as 100cqw of the area, and a custom property written
			// on an area restyles every row inside it.
			// Every measurement is taken before anything is written, so the pass costs one layout flush
			// instead of one per row.
			// Given rows, only their titles are measured, and the gutter is left as the full pass wrote it.
			refreshTreeMetrics(rows = null) {
				const root = this.$el;
				if (!(root instanceof HTMLElement) || !root.isConnected) {
					return;
				}

				// Every section scrolls in an area of the same kind, the block included, so one selector
				// reaches them all.
				const areas = [];
				for (const area of root.querySelectorAll('.tree-scroll')) {
					if (!(area instanceof HTMLElement)) {
						continue;
					}
					const scopes = rows === null ? [area] : rows.filter(row => area.contains(row));
					if (scopes.length === 0) {
						continue;
					}
					const inScopes = selector => scopes.flatMap(scope => [...scope.querySelectorAll(selector)]);

					// Room kept clear for an overlay scrollbar; zero where scrollbar-gutter reserves it.
					const lane = Number.parseFloat(getComputedStyle(area).getPropertyValue('--note-scroll-lane')) || 0;
					// getBoundingClientRect, floored: clientWidth rounds and can exceed the fractional width. The
					// vertical bar strip is subtracted because the border box includes it.
					const barStrip = area.offsetWidth - area.clientWidth;
					const boxWidth = area.getBoundingClientRect().width;
					const visibleWidth = Math.floor(boxWidth - barStrip) - lane;

					// A collapsed section measures zero wide (less the lane): nothing in it is in sight to mark.
					if (visibleWidth <= 0) {
						continue;
					}
					const room = area.clientWidth;
					const cuts = [];
					for (const name of inScopes('[data-kb-name]')) {
						// Only the rows of a tree carry a copy of their title.
						const row = name.closest('[data-tree-row], .collection-row');
						if (!(name instanceof HTMLElement) || !(row instanceof HTMLElement)) {
							continue;
						}
						cuts.push(measureTitleCut(row, name, room));
					}

					// The ellipsis of a title sticks to the visible edge as soon as the text comes within the width of
					// the ellipsis of the room the row keeps there, and it slides in over that width: a title that
					// ends inside that strip still fits and would show a part of the ellipsis. A position cannot
					// say whether the text fits, only a measure can.
					const bands = [];
					let ellipsisWidth = 0;
					for (const title of inScopes('.row-title')) {
						const name = title.firstElementChild;
						const clip = title.querySelector(':scope > .row-title__clip');
						const isMeasurable = title instanceof HTMLElement && name instanceof HTMLElement && clip instanceof HTMLElement;
						if (!isMeasurable) {
							continue;
						}
						if (ellipsisWidth === 0) {
							// --row-ellipsis-width is 1em of the ellipsis itself.
							ellipsisWidth = Number.parseFloat(getComputedStyle(clip).fontSize) || 0;
						}

						// How far the ellipsis has moved off its place right after the text.
						const shift = name.getBoundingClientRect().right - clip.getBoundingClientRect().left;
						bands.push({
							title,
							isBand: shift > 0.5 && shift <= ellipsisWidth + 0.5
						});
					}
					areas.push({
						// The strip the bar wants off the right edge - the width a classic bar reserves beside the
						// content, or the lane kept clear for an overlay one. The rows inside end before it; the
						// section headers above them run the full width, so a control in a header would stand
						// that much further right than the controls of every row under it unless it is inset by
						// the same amount. Measured as the box less the visible width, read back by the header in
						// the stylesheet.
						gutter: rows === null ? Math.max(0, area.offsetWidth - visibleWidth) : null,
						cuts,
						bands
					});
				}

				// With every list closed there is no area to read the strip off, and the headers stood that much
				// further right until the first one opened. A hidden area of the same kind takes the same strip.
				if (rows === null && !areas.some(({
					gutter
				}) => gutter !== null)) {
					areas.push({
						gutter: measureAreaGutter(root),
						cuts: [],
						bands: []
					});
				}

				// Writes only, and only where the value actually moved.
				for (const {
					gutter,
					cuts,
					bands
				} of areas) {
					const gutterWidth = gutter === null ? null : `${gutter}px`;
					if (gutterWidth !== null && root.style.getPropertyValue('--note-area-gutter') !== gutterWidth) {
						root.style.setProperty('--note-area-gutter', gutterWidth);
					}
					for (const cut of cuts) {
						// A copy that has just come up is judged by the next pass over its row.
						if (writeTitleCut(cut)) {
							this.scheduleRowMetrics(cut.row);
						}
					}
					for (const {
						title,
						isBand
					} of bands) {
						const mark = isBand ? '1' : '0';
						if (title.dataset.kbBand !== mark) {
							title.dataset.kbBand = mark;
						}
					}
				}
			},
			// The picture the browser carries a dragged row in: the drag is on by the time it is taken, see the
			// styles of `[data-drag-picture]`.
			onRowDragStart(event) {
				markDragPicture(event);
			},
			// The room a title leaves at the edge grows under the pointer and the keyboard focus (see
			// --row-name-reserve), and with it changes whether the title fits. Once per row the pointer enters,
			// not per move.
			onRowHoverChange(event) {
				const target = event.target;
				const row = target instanceof Element ? target.closest('.tree-row, .collection-row, .favorite-row') : null;
				if (row === this.hoveredRow) {
					return;
				}
				const previous = this.hoveredRow;
				this.hoveredRow = row;
				this.scheduleRowMetrics(previous);
				this.scheduleRowMetrics(row);
			},
			// Focus leaving a row and focus entering one come as two events, each carrying its own row.
			onRowFocusChange(event) {
				const target = event.target;
				this.scheduleRowMetrics(target instanceof Element ? target.closest('.tree-row, .collection-row, .favorite-row') : null);
			},
			// A section measured now would be measured half-way: a branch opening or closing inside it was
			// caught at no height at all by any pass that happened to run - a row rendered, a page of the list
			// loaded - and the share it was already heading for was overwritten, then came back in one step.
			// While something in there moves, the section keeps the share it was given when the motion
			// started: the share of the layout the motion ends in, which is where it is on its way to anyway.
			// `floorFrozen` is the same request made by a section that does not know yet what it will hold -
			// a list waiting for the first page of the mode it has just been switched to.
			keepsItsFloor(section) {
				return section.querySelector('.is-expand-animating') !== null || section.dataset.floorFrozen !== undefined;
			},
			// How much of the panel each open section keeps. Flex alone cannot answer this: shrink is shared
			// out in proportion to how much a section HOLDS, so the longest list always wins and every other
			// section is squeezed to nothing - whichever section carries the outsized factor, the one across
			// from it is the one that loses. The share is fair instead: a section gets its content or an even
			// slice of the room, whichever is smaller, and what a short section does not need goes to the
			// others (largest-remainder fill, shortest section served first) - see shareSectionRoom.
			// `hint` is what a branch opening or closing inside a section is about to add to it or take from it,
			// in pixels, before it has: a section only makes room for a branch in step with the branch if the
			// share it is heading for already counts what the branch will hold.
			refreshSectionFloors(root, hint = null) {
				const container = root.querySelector('.sidebar-sections');
				if (!(container instanceof HTMLElement)) {
					return;
				}

				// One scroll for the whole panel: the share of a section is all it holds, and it is what the section
				// moves by while the panel is in motion - at rest the stylesheet sizes the section by its content.
				const mobile = this.state.isMobile === true;
				if (mobile) {
					this.observeSectionAreas(container);
				}

				// While a row is being dragged the shares stand still. A drag changes what the panel holds - a
				// branch opens under the pointer, a row is counted out of the branch it is leaving - and a share
				// published then carries no transition, so the section stepped 30px down the moment the row was
				// picked up and 30px back when it was dropped, both in a single frame. The layout the drop ends
				// in is published once the drag is over, through the same transition the sections open with.
				if (!mobile && root.classList.contains('is-dragging')) {
					return;
				}
				const items = [];
				for (const section of root.querySelectorAll('.collection-list')) {
					const rows = section.querySelector('.tree-scroll__inner');
					if (!(section instanceof HTMLElement) || !(rows instanceof HTMLElement)) {
						continue;
					}

					// A section on its way out is counted out of the panel from the moment it starts leaving: the
					// room it still holds is room the others are about to get, and they may as well be on their way
					// into it while it empties. Counted by what it holds until it was gone, it handed the room over
					// in one step at the very end.
					if (section.dataset.expandLeaving) {
						continue;
					}

					// Measured from the row box, never from the area's own scrollHeight: that one reports the
					// height of the AREA once the area is the taller of the two, and a short list would hold
					// a band of empty space open under it. A line of prose - an empty section, a failed load -
					// sits beside the rows and is content of the section just the same.
					// Fractional heights, not `offsetHeight`: that one rounds, and a row box measured a
					// fraction short of what it holds leaves the area a pixel to scroll - a section with
					// nothing to scroll could be nudged up and down by it.
					let content = rows.getBoundingClientRect().height;
					for (const prose of section.querySelectorAll('.sidebar-muted--flow')) {
						content += prose instanceof HTMLElement ? prose.getBoundingClientRect().height : 0;
					}

					// The padding of the scrolling area belongs to the height the section needs. Without it a
					// list with room to spare still ended a few pixels short of its own contents, and a
					// section with nothing to scroll could be nudged up and down by exactly that much.
					const area = rows.closest('.tree-scroll');
					if (area instanceof HTMLElement) {
						content += blockPadding(area);

						// The horizontal bar takes height from the area, unlike the vertical one reserved by the gutter.
						content += area.offsetHeight - area.clientHeight;
					}
					const hinted = hint?.section === section && main_core.Type.isNumber(hint.growth);
					if (hinted) {
						content += hint.growth;
					}
					const frozen = !hinted && this.keepsItsFloor(section);
					items.push({
						section,
						frozen,
						content: frozen ? Number.parseFloat(section.style.getPropertyValue('--note-section-floor')) || content : Math.max(0, content)
					});
				}
				if (items.length === 0) {
					return;
				}
				if (mobile) {
					this.publishContentFloors(items);
					return;
				}

				// The room the lists share: the panel less its section headers, dividers and everything else in
				// the column. Fractional heights and rounded UP, both on purpose: `offsetHeight` rounds each
				// child to the nearest pixel, and half a pixel under-counted per child - eight of them in this
				// column - came back as a panel overflowing by a few pixels. Too little to see, enough to be
				// scrollable, and on a screen with a fractional pixel ratio there is such a remainder on every
				// row. Margins count too: the dividers carry them and the box does not, and flex items never
				// collapse margins, so summing them is exact.
				let fixed = 0;
				for (const child of container.children) {
					if (!(child instanceof HTMLElement) || child.classList.contains('collection-list')) {
						continue;
					}
					const style = getComputedStyle(child);
					fixed += child.getBoundingClientRect().height + (Number.parseFloat(style.marginTop) || 0) + (Number.parseFloat(style.marginBottom) || 0);
				}
				const style = getComputedStyle(container);
				fixed += (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.paddingBottom) || 0);

				// Two pixels per section are spoken for below, where each share is rounded UP (one) and then
				// given a spare pixel (two). Left in the pot, they come back as a panel overflowing by a hair -
				// too little to see, enough to be scrollable, and it was scrollable by exactly one pixel.
				const room = Math.max(0, container.clientHeight - Math.ceil(fixed) - items.length * 2);
				const shares = shareSectionRoom(items.map(item => item.content), room, SECTION_FLOOR_ROWS * SECTION_ROW_HEIGHT);
				items.forEach((item, index) => {
					item.floor = shares[index];
				});

				// Written in one go, after every read: the share of one section moves the others.
				for (const {
					section,
					floor,
					frozen
				} of items) {
					// Held at what it was given when the motion inside it started, and counted at that same
					// value above, so the sections around it are shared out against the room it really keeps.
					if (frozen) {
						continue;
					}

					// Inherited by the scrolling area inside, which carries the same floor. Rounded up and then
					// one pixel over: half a pixel short of the content is still something to scroll, and a
					// section with nothing to scroll that can be nudged up and down by a pixel reads as broken.
					// The spare pixel is under the last row, where nothing shows it.
					const value = floor > 0 ? Math.ceil(floor) + 1 : 0;
					const current = Number.parseFloat(section.style.getPropertyValue('--note-section-floor'));
					if (current === value || value === 0 && !Number.isFinite(current)) {
						continue;
					}

					// Nothing to serve is published as no share at all, not as a share of zero: the section is
					// sized by what it holds then, both at rest and while the panel is in motion, where the share
					// is the height itself and a zero would collapse a section whose content could not be
					// measured - one still loading, for instance.
					if (value === 0) {
						section.style.removeProperty('--note-section-floor');
						continue;
					}
					section.style.setProperty('--note-section-floor', `${value}px`);
				}
			},
			// The share of a section on the mobile layout: exactly what it holds, so the section ends its motion at
			// the height the stylesheet gives it at rest.
			publishContentFloors(items) {
				for (const {
					section,
					frozen,
					content
				} of items) {
					if (frozen) {
						continue;
					}
					const current = Number.parseFloat(section.style.getPropertyValue('--note-section-floor'));
					if (content <= 0) {
						if (Number.isFinite(current)) {
							section.style.removeProperty('--note-section-floor');
						}
						continue;
					}
					const value = Math.round(content * 100) / 100;
					if (current !== value) {
						section.style.setProperty('--note-section-floor', `${value}px`);
					}
				}
			},
			// A share is where a motion of the panel starts from, so it has to be current before the motion does:
			// rows loaded, a branch laid in or a title wrapped anew are published in the next frame. Until then the
			// flex minimum of the mobile stylesheet keeps the section as tall as what it holds.
			observeSectionAreas(container) {
				if (typeof ResizeObserver !== 'function') {
					return;
				}
				this.sectionAreaObserver ??= ui_vue3.markRaw(new ResizeObserver(() => {
					if (this.state.isMobile) {
						this.scheduleSectionShares();
					}
				}));
				for (const area of this.sectionAreas) {
					if (!area.isConnected) {
						this.sectionAreaObserver.unobserve(area);
						this.sectionAreas.delete(area);
					}
				}
				for (const area of container.querySelectorAll('.collection-list > .tree-scroll')) {
					if (!this.sectionAreas.has(area)) {
						this.sectionAreas.add(area);
						this.sectionAreaObserver.observe(area);
					}
				}
			},
			processSidebarScroll(target) {
				if (!target.isConnected) {
					return;
				}
				const offsetToBottom = target.scrollHeight - (target.scrollTop + target.clientHeight);
				// The next window of root collections belongs to the collections tree: the accessible-tree
				// area reaching its own end says nothing about it.
				if (offsetToBottom <= 64 && this.state.collectionsSectionExpanded && this.isCollectionsPagingArea(target)) {
					void this.actions.loadMoreCollections();
				}
				this.tryAutoLoadDocuments(target);
				this.tryAutoLoadShared(target);
				this.tryAutoLoadSharedChildren(target);
				if (this.state.isMobile && target === this.$refs.sidebarContent) {
					this.$refs.favoritesSection?.onPanelScroll(target);
				}
			},
			// The favorites block pages its own branches (see FavoritesSection.tryAutoLoadBranches): on the mobile
			// layout the panel holds its sentinels too.
			isTreeSentinel(sentinel) {
				return sentinel instanceof HTMLElement && sentinel.closest('.favorites-list') === null;
			},
			tryAutoLoadDocuments(container) {
				const sentinels = container.querySelectorAll('.js-doc-load-more-sentinel:not([data-tree-namespace="shared"])');
				if (sentinels.length === 0) {
					return;
				}
				const containerRect = container.getBoundingClientRect();
				for (const sentinel of sentinels) {
					if (!this.isTreeSentinel(sentinel)) {
						continue;
					}
					const rect = sentinel.getBoundingClientRect();
					if (rect.bottom < containerRect.top - 24 || rect.top > containerRect.bottom + 24) {
						continue;
					}
					const collectionId = Number(sentinel.dataset.collectionId);
					if (!Number.isFinite(collectionId) || collectionId <= 0) {
						continue;
					}
					const rawParentId = sentinel.dataset.parentId || '';
					const parentId = rawParentId === 'root' ? null : Number(rawParentId);
					if (rawParentId !== 'root' && (!Number.isFinite(parentId) || parentId <= 0)) {
						continue;
					}
					const hasNext = parentId === null ? this.state.hasRootNextPage(collectionId) : this.state.hasNextChildren(collectionId, parentId);
					if (!hasNext) {
						continue;
					}
					const isLoading = parentId === null ? this.state.isRootLoading(collectionId) : this.state.isLoadingChildren(collectionId, parentId);
					if (isLoading) {
						continue;
					}
					void this.actions.loadMoreChildren({
						collectionId,
						id: parentId
					});
					break;
				}
			},
			collectionDropClass(collection) {
				const target = this.state.collectionDropTarget;
				if (!target || Number(target.id) !== Number(collection.id)) {
					return '';
				}
				if (target.placement === 'before') {
					return 'is-drop-before';
				}
				if (this.actions.isCollectionExpanded(collection.id)) {
					return '';
				}
				return 'is-drop-after';
			},
			isCollectionDropAfterExpanded(collection) {
				const target = this.state.collectionDropTarget;
				if (!target || Number(target.id) !== Number(collection.id)) {
					return false;
				}
				return target.placement === 'after' && this.actions.isCollectionExpanded(collection.id);
			},
			onContentDragOver(event) {
				this.actions.onSidebarFileDragOver(event);
				this.actions.onCollectionViewportDragOver(event);
				this.actions.onDocViewportDragOver(event);
			},
			onContentDrop(event) {
				this.stopDragAutoScroll();
				// Unconditional: a drop on background/between rows must not leave fileDragItem stuck.
				this.actions.clearFileDrag();
				this.actions.onCollectionViewportDrop(event);
				this.actions.onDocViewportDrop(event);
			},
			isAnyDragActive() {
				return Boolean(this.state.docDragItem) || Boolean(this.state.collectionDragItem) || Boolean(this.state.fileDragItem)
				// [P3] A row of the favorites block is dragged inside the block, whose list scrolls on
				// its own - without this the auto-scroll never starts and a row cannot be carried past
				// the visible part of the block.
				|| Boolean(this.state.favorites.dragItem);
			},
			isFileDropInsideCollection(collection) {
				const target = this.state.fileDropTarget;
				return Boolean(target && Number(target.collectionId) === Number(collection.id) && target.parentId === null);
			},
			onDragOverCapture(event) {
				if (this.dispatchingSyntheticDragOver) {
					return;
				}
				if (!this.isAnyDragActive()) {
					this.stopDragAutoScroll();
					return;
				}
				this.dragLastClientX = event.clientX;
				this.dragLastClientY = event.clientY;
				this.updateDragAutoScrollSpeed();
			},
			onScrollDuringDrag() {
				if (!this.isAnyDragActive()) {
					return;
				}
				if (typeof this.actions.invalidateDndRectCache === 'function') {
					this.actions.invalidateDndRectCache();
				}
			},
			getDragScrollContainer() {
				const root = this.$el;
				if (!(root instanceof HTMLElement)) {
					return null;
				}

				// A top-level row of the block and a nested row bounded by its branch never leave the block.
				const blockBound = Boolean(this.state.favorites.dragItem) || Boolean(this.state.docDragItem?.boundary);
				return resolveDragScrollArea(root, {
					blockBound,
					under: blockBound ? null : document.elementFromPoint(this.dragLastClientX, this.dragLastClientY)
				});
			},
			updateDragAutoScrollSpeed() {
				const content = this.getDragScrollContainer();
				if (!content) {
					return;
				}
				const rect = content.getBoundingClientRect();
				const EDGE = 56;
				const MAX_SPEED = 2;
				let speed = 0;
				if (this.dragLastClientY < rect.top + EDGE && content.scrollTop > 0) {
					const ratio = Math.min(1, (rect.top + EDGE - this.dragLastClientY) / EDGE);
					speed = -Math.max(1, Math.ceil(ratio * MAX_SPEED));
				} else if (this.dragLastClientY > rect.bottom - EDGE && content.scrollTop + content.clientHeight < content.scrollHeight) {
					const ratio = Math.min(1, (this.dragLastClientY - (rect.bottom - EDGE)) / EDGE);
					speed = Math.max(1, Math.ceil(ratio * MAX_SPEED));
				}
				this.dragAutoScrollSpeed = speed;
				if (speed !== 0) {
					this.runDragAutoScrollFrame();
				}
			},
			runDragAutoScrollFrame() {
				if (this.dragAutoScrollRaf !== 0) {
					return;
				}
				this.dragAutoScrollRaf = requestAnimationFrame(() => {
					this.dragAutoScrollRaf = 0;
					if (!this.isAnyDragActive() || this.dragAutoScrollSpeed === 0) {
						return;
					}
					const content = this.getDragScrollContainer();
					if (!content) {
						return;
					}
					const before = content.scrollTop;
					content.scrollTop = before + this.dragAutoScrollSpeed;
					if (content.scrollTop !== before) {
						this.refireDragOverAtLastPos();
					}
					this.updateDragAutoScrollSpeed();
				});
			},
			refireDragOverAtLastPos() {
				const el = document.elementFromPoint(this.dragLastClientX, this.dragLastClientY);
				if (!el) {
					return;
				}
				const evt = new DragEvent('dragover', {
					bubbles: true,
					cancelable: true,
					clientX: this.dragLastClientX,
					clientY: this.dragLastClientY
				});
				this.dispatchingSyntheticDragOver = true;
				try {
					el.dispatchEvent(evt);
				} finally {
					this.dispatchingSyntheticDragOver = false;
				}
			},
			stopDragAutoScroll() {
				this.dragAutoScrollSpeed = 0;
				if (this.dragAutoScrollRaf !== 0) {
					cancelAnimationFrame(this.dragAutoScrollRaf);
					this.dragAutoScrollRaf = 0;
				}
			},
			onCollectionRowDragOver(collection, event) {
				if (event.dataTransfer?.types?.includes('Files')) {
					event.preventDefault();
					this.actions.onFileDragOverCollection(collection);
					return;
				}
				if (this.state.docDragItem) {
					this.actions.onDocCollectionDragOver(collection, event);
					return;
				}
				this.actions.onCollectionDragOver(collection, event);
			},
			async onCollectionRowDrop(collection, event) {
				if (event.dataTransfer?.types?.includes('Files')) {
					event.preventDefault();
					await this.actions.onFileDropOnCollection(collection, event);
					return;
				}
				if (this.state.docDragItem) {
					this.actions.onDocCollectionDrop(collection, event);
					return;
				}
				this.actions.onCollectionDrop(collection, event);
			},
			onRootBranchDragEnter(collection, event) {
				if (!this.state.docDragItem) {
					return;
				}
				this.actions.onDocBranchDragEnter({
					branchElement: event.currentTarget,
					collectionId: collection.id,
					parentId: null,
					nativeEvent: event
				});
			},
			onRootBranchDragOver(collection, event) {
				if (!this.state.docDragItem) {
					return;
				}
				this.actions.onDocBranchDragOver({
					branchElement: event.currentTarget,
					collectionId: collection.id,
					parentId: null,
					nativeEvent: event
				});
			},
			onRootBranchDrop(collection, event) {
				if (!this.state.docDragItem) {
					return;
				}
				this.actions.onDocBranchDrop({
					branchElement: event.currentTarget,
					collectionId: collection.id,
					parentId: null,
					nativeEvent: event
				});
			},
			// The keyboard counterpart of the drag. What moved is said out loud - the row travels under a
			// focus that stays on it, and without a word nothing tells a reader that anything happened at
			// all; an edge of the list is worth saying too, so a key that does nothing is not read as a
			// key that broke.
			async onDocumentMoveByKeyboard({
				doc,
				direction
			}) {
				await queueMove(async () => {
					const result = await this.actions.moveDocumentByKeyboard(doc, direction);
					await this.$nextTick();
					this.restoreMovedRowFocus(doc);
					ui_a11y.LiveAnnouncer.announce(documentMoveAnnouncement(result, doc, this.messages), 'assertive');
				});
			},
			// In the application the name is asked in its own sheet, the field of the row stays for the browser.
			async startRenameDocument(doc, rowKey) {
				const port = this.actions.rowSheet ?? null;
				if (this.state?.isMobile !== true || port?.canAskText?.() !== true) {
					this.actions.renameDocument(doc, rowKey);
					return;
				}
				const current = String(doc.title ?? '');
				const title = await port.askText({
					title: main_core.Loc.getMessage('NOTE_SIDEBAR_ROW_MENU_RENAME') ?? '',
					value: current,
					placeholder: main_core.Loc.getMessage('NOTE_SIDEBAR_RENAME_LABEL') ?? '',
					maxLength: 255
				});
				if (title !== null && title !== current) {
					await this.actions.confirmRenameDocument(doc.id, title, doc.collectionId, this.rowRenameOptions(doc));
				}
			},
			// In the mobile layout a rename is kept for "Undo".
			rowRenameOptions(doc) {
				const recorder = this.state?.isMobile === true ? this.actions.lastAction?.begin?.('rename', doc) : null;
				return recorder ? {
					recorder
				} : undefined;
			},
			// The "..." the window was opened from is where a reader who changed their mind returns. One who
			// moved the article lands on its row in the new place, else on the row it went into, else on the base
			// it went to, else next to the place it left - whatever of it is on screen once the window is gone.
			// A base the sidebar has loaded is opened down to the new place first, a closed one too.
			async openMoveDialogFromRow(doc, opener = null, recorder = null) {
				const fallbacks = rowFallbacks(opener);
				const docLink = id => `[data-tree-row][data-doc-id="${Number(id)}"] .tree-title-link`;
				const baseLink = id => `.collection-row[data-collection-id="${Number(id)}"] .collection-title-link`;
				return (await this.actions.openMoveDocumentDialog?.(doc, {
					opener,
					focusAfterMove: (destination, options) => focusFirstOnScreen([docLink(doc.id), Number(destination?.parentId) > 0 ? docLink(destination.parentId) : null, baseLink(destination?.collectionId), ...fallbacks], options),
					...(recorder === null ? {} : {
						recorder
					})
				})) === true;
			},
			// An item that takes the row away (archive, delete) is answered only after a confirmation and the
			// server: then the focus goes from the row that is gone to the one next to it, and the result is told.
			// A row that stays (an archived article in the favorites block) keeps the focus on its "...".
			async removeRow(run, opener, done) {
				const fallbacks = rowFallbacks(opener);
				const focusMoves = watchFocusMoves();
				let removed = false;
				try {
					removed = (await run()) === true;
					await this.$nextTick();
				} finally {
					focusMoves.stop();
				}
				if (removed && isRowGone(opener)) {
					// A focus left on the row while it is still drawn counts as lost, and so does one the platform
					// put back by its history after the row was taken out of the page.
					focusFirstOnScreen(fallbacks, {
						force: !focusMoves.isPutByReader()
					});
				} else {
					focusFirstOnScreen([opener, ...fallbacks]);
				}
				if (removed) {
					ui_a11y.LiveAnnouncer.announce(done, 'polite');
				}
				return removed;
			},
			restoreMovedRowFocus(doc) {
				restoreRowFocus(`[data-tree-row][data-doc-id="${Number(doc.id)}"] .tree-title-link`);
			},
			// The same second way for the row of a knowledge base: it says it is draggable, and until now
			// the mouse was the only hand that could take it up on that.
			collectionMoveShortcuts(collection) {
				return this.canEditCollection(collection) ? COLLECTION_MOVE_SHORTCUTS : null;
			},
			async onCollectionMoveKeyDown(collection, event) {
				if (!this.canEditCollection(collection) || !event.ctrlKey || !event.shiftKey || event.altKey || event.metaKey) {
					return;
				}
				const direction = COLLECTION_MOVE_BY_KEY[event.key] ?? null;
				if (direction === null) {
					return;
				}
				event.preventDefault();

				// A held key would queue a move per repeat, and the row would keep travelling long after
				// the hand let go.
				if (event.repeat) {
					return;
				}
				await queueMove(async () => {
					const result = await this.actions.moveCollectionByKeyboard(this.displayedCollections, collection, direction);
					await this.$nextTick();
					restoreRowFocus(`[data-collection-id="${Number(collection.id)}"] .collection-title-link`);
					ui_a11y.LiveAnnouncer.announce(this.collectionMoveAnnouncement(result, collection), 'assertive');
				});
			},
			collectionMoveAnnouncement(result, collection) {
				if (result === null) {
					return this.messages.keyboardMoveEdge;
				}
				const phrase = result.direction === KeyboardMove.UP ? this.messages.keyboardCollectionMovedUp : this.messages.keyboardCollectionMovedDown;
				return String(phrase).replace('#TITLE#', String(collection.name ?? ''));
			},
			onNestedBranchDragEnter(payload) {
				if (!this.state.docDragItem) {
					return;
				}
				this.actions.onDocBranchDragEnter(payload);
			},
			onNestedBranchDragOver(payload) {
				if (!this.state.docDragItem) {
					return;
				}
				this.actions.onDocBranchDragOver(payload);
			},
			onNestedBranchDrop(payload) {
				if (!this.state.docDragItem) {
					return;
				}
				this.actions.onDocBranchDrop(payload);
			},
			isDocDropInsideCollection(collection) {
				const target = this.treeDocDropTarget;
				if (!target) {
					return false;
				}
				return target.placement === 'inside' && Number(target.collectionId) === Number(collection.id) && (target.targetId === null || target.targetId === undefined);
			},
			canEditCollection(collection) {
				return this.actions.canEditCollection(collection);
			},
			getCollectionTitle(collection) {
				const title = String(collection?.name ?? '').trim();
				return title === '' ? null : title;
			},
			// A base without an emoji keeps its book.
			collectionEmoji(collection) {
				return main_core.Type.isStringFilled(collection?.emoji) ? collection.emoji : null;
			},
			onCollectionDragStart(collection, event) {
				if (!this.canEditCollection(collection)) {
					event.preventDefault();
					return;
				}
				this.actions.startCollectionDrag(collection, event);
			},
			isRenamingCollection(collection) {
				return this.state.renamingCollectionId === Number(collection.id);
			},
			onRenameCollectionKeyEnter(event) {
				event.target.blur();
			},
			onRenameCollectionKeyEscape(collection, event) {
				// The mobile panel closes on an Escape nobody answered, and this one is answered here.
				event?.preventDefault();
				this.renameCollectionCancelled = true;
				const input = this.$refs[`renameCollectionInput-${collection.id}`];
				const el = Array.isArray(input) ? input[0] : input;
				if (el) {
					el.blur();
				}
			},
			onRenameCollectionBlur(collection, event) {
				if (this.renameCollectionCancelled) {
					this.actions.cancelRenameCollection();
					return;
				}
				const value = event.target.value.trim();
				if (!value) {
					this.actions.cancelRenameCollection();
					return;
				}
				this.actions.confirmRenameCollection(Number(collection.id), value);
			},
			// Selects the base without expanding it; the chevron does that. Also used by the favorites block.
			onCollectionPlateClick(collection, origin = 'collections') {
				const id = Number(collection?.id);
				if (!Number.isInteger(id) || id <= 0) {
					return;
				}
				note_analytics.NoteAnalytics.collectionViewed('side_menu');
				this.actions.openCollection(collection, origin);
				if (typeof this.actions.navigateToWorkspace === 'function') {
					this.actions.navigateToWorkspace(id);
				}
			},
			collectionHref(collection) {
				const id = Number(collection?.id);
				return Number.isFinite(id) && id > 0 ? `${this.noteRouterBase}workspace/${id}/` : '';
			},
			// `origin` is the section pressed: a base appears in two of them and only that row is highlighted.
			onCollectionTitleClick(collection, event, origin = 'collections') {
				if (this.isRenamingCollection(collection)) {
					return;
				}
				// Let the browser handle modifier keys, middle/right click natively
				if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
					return;
				}
				event.preventDefault();
				this.onCollectionPlateClick(collection, origin);
			},
			// The row of a base is the first level of the tree of the section, named by the link of the base.
			collectionTreeAttrs(collection) {
				return {
					role: 'treeitem',
					'aria-level': 1,
					'aria-expanded': String(this.actions.isCollectionExpanded(collection.id)),
					'aria-selected': String(this.state.selectedCollectionIdIn('collections') === Number(collection.id) && !this.state.selectedDocId),
					'aria-labelledby': this.collectionNameId(collection)
				};
			},
			collectionNameId(collection) {
				return `note-sidebar-collection-name-${Number(collection?.id)}`;
			},
			// Set before the rows are patched: a row group that finds no move transition stops there instead of
			// measuring every row a batch has shifted. An attribute, not a class: the class list of the root is
			// Vue's to rewrite.
			// Read when a row group renders, not tracked: a row the window lets go while motion is held leaves at
			// once instead of staying drawn for two frames beside the spacer that already took its place.
			isMotionHeld() {
				return this.$el instanceof HTMLElement && this.$el.hasAttribute('data-motion-held');
			},
			holdMotion() {
				this.motionHolds = (this.motionHolds ?? 0) + 1;
				this.$el.toggleAttribute('data-motion-held', true);
				void this.$nextTick(() => {
					this.motionHolds--;
					if (this.motionHolds === 0 && !this.state.motionSuspended) {
						this.$el?.toggleAttribute('data-motion-held', false);
					}
				});
			},
			rootDocsFor(collection) {
				return this.state.getRootDocs(Number(collection?.id));
			},
			// The tooltip of the dot of the collapsed header, laid again whenever the number it tells changes.
			syncSharedHeaderTip() {
				this.dropSharedHeaderTip();
				const dot = this.$refs.sharedHeaderDot;
				if (this.sharedHeaderTip === '' || !(dot instanceof HTMLElement) || isTouchLayout()) {
					return;
				}
				this.sharedHeaderTooltip = new ui_system_tooltip.Tooltip({
					target: dot,
					content: this.sharedHeaderTip
				});
			},
			dropSharedHeaderTip() {
				this.sharedHeaderTooltip?.destroy();
				this.sharedHeaderTooltip = null;
			},
			getSharedMenuItems() {
				return [{
					text: this.messages.sharedMarkAll,
					testId: 'note-sidebar-shared-mark-all',
					onClick: () => {
						void this.actions.markAllSharedSeen();
						// The "..." goes with the dots it takes away, and the focus it got back goes with it: the header
						// takes it instead.
						void this.$nextTick(() => {
							const active = document.activeElement;
							if (!this.sharedMenuVisible && (active === null || active === document.body)) {
								this.$refs.sharedHeader?.focus();
							}
						});
					}
				}];
			},
			// The same press may have closed the menu it opened, so the state is the one of the button.
			onSharedMenuToggle() {
				this.sharedMenuOpen = this.$refs.sharedMenu?.expanded === true;
			},
			rootBranchRef(collection) {
				const id = Number(collection?.id);
				if (!this.rootBranchRefs.has(id)) {
					this.rootBranchRefs.set(id, element => {
						const list = element instanceof HTMLElement ? element : null;
						this.state.branchWindow?.register('collection', id, null, list);
					});
				}
				return this.rootBranchRefs.get(id);
			},
			rootSpacerRef(collection, edge) {
				const id = Number(collection?.id);
				const key = `${id}|${edge}`;
				if (!this.rootBranchRefs.has(key)) {
					this.rootBranchRefs.set(key, element => {
						const spacer = element instanceof HTMLElement ? element : null;
						this.state.branchWindow?.registerSpacer('collection', id, null, edge, spacer);
					});
				}
				return this.rootBranchRefs.get(key);
			},
			isRootBranchStubbed(collection) {
				return this.state.branchWindow?.isStubbed('collection', Number(collection?.id), null) === true;
			},
			rootBranchStubStyle(collection) {
				return {
					height: `${this.state.branchWindow.stubHeight('collection', Number(collection?.id), null)}px`
				};
			},
			onToggleSharedSection() {
				void this.actions.toggleSharedSection();
			},
			onSharedListLeft() {
				this.sharedListLeaving = false;
			},
			onCollectionsListLeft() {
				this.collectionsListLeaving = false;
			},
			// Global flat pagination of the accessible tree: pull the next page when the section
			// sentinel scrolls into view (the section can sit above the collections list, so the
			// bottom-of-scroll trigger used for collections would never reach it).
			tryAutoLoadShared(container) {
				if (!this.state.sharedSectionExpanded || !this.state.sharedHasNextPage || this.state.sharedLoading) {
					return;
				}
				const sentinel = container.querySelector('.js-shared-load-more-sentinel');
				if (!(sentinel instanceof HTMLElement)) {
					return;
				}
				const containerRect = container.getBoundingClientRect();
				const rect = sentinel.getBoundingClientRect();
				if (rect.bottom < containerRect.top - 24 || rect.top > containerRect.bottom + 24) {
					return;
				}
				void this.actions.loadMoreSharedTree();
			},
			syncSharedSentinelObserver() {
				const observer = this.sharedSentinelObserver;
				if (!observer) {
					return;
				}

				// updated() runs on every render of a busy sidebar; skip the DOM query outright whenever
				// the sentinel provably cannot be there.
				const content = this.$refs.sidebarContent;
				const mayExist = content && this.state.sharedHasNextPage;
				const sentinel = mayExist ? content.querySelector('.js-shared-load-more-sentinel') : null;
				if (sentinel === this.observedSharedSentinel) {
					return;
				}
				if (this.observedSharedSentinel) {
					observer.unobserve(this.observedSharedSentinel);
				}
				this.observedSharedSentinel = sentinel instanceof HTMLElement ? sentinel : null;
				if (this.observedSharedSentinel) {
					observer.observe(this.observedSharedSentinel);
				} else {
					this.sharedSentinelVisible = false;
				}
			},
			// Keeps paging the section while its sentinel stays on screen and nothing showable has
			// arrived yet. One request at a time, and it stops the moment the section shows something,
			// runs out of cursor, gets collapsed, or is scrolled out of view — so an empty section
			// reaches its first visible branch without ever putting a burst on the wire.
			async pumpSharedSection() {
				if (this.sharedPumpRunning) {
					return;
				}
				this.sharedPumpRunning = true;
				try {
					while (this.sharedSentinelVisible && this.state.sharedSectionExpanded && this.state.sharedHasNextPage && this.state.sharedDocuments.length === 0) {
						const cursorBefore = this.state.sharedCursor;
						// eslint-disable-next-line no-await-in-loop
						await this.actions.loadMoreSharedTree();
						// eslint-disable-next-line no-await-in-loop
						await this.$nextTick();
						this.syncSharedSentinelObserver();

						// No movement means the call declined to run — a load was already in flight. Its
						// completion re-arms the pump through the sharedLoading watcher; spinning here
						// would just burn frames.
						if (this.state.sharedCursor === cursorBefore) {
							break;
						}
					}
				} finally {
					this.sharedPumpRunning = false;
				}
			},
			// Per-branch pagination inside the accessible tree. Root branches paginate through the
			// section sentinel above, so only nested (data-parent-id numeric) sentinels are handled.
			tryAutoLoadSharedChildren(container) {
				if (!this.state.sharedSectionExpanded) {
					return;
				}
				const sentinels = container.querySelectorAll('.js-doc-load-more-sentinel[data-tree-namespace="shared"]');
				if (sentinels.length === 0) {
					return;
				}
				const containerRect = container.getBoundingClientRect();
				for (const sentinel of sentinels) {
					if (!this.isTreeSentinel(sentinel)) {
						continue;
					}
					const rect = sentinel.getBoundingClientRect();
					if (rect.bottom < containerRect.top - 24 || rect.top > containerRect.bottom + 24) {
						continue;
					}
					const collectionId = Number(sentinel.dataset.collectionId);
					const parentId = Number(sentinel.dataset.parentId);
					if (!Number.isFinite(collectionId) || collectionId <= 0 || !Number.isFinite(parentId) || parentId <= 0) {
						continue;
					}
					if (!this.state.hasNextSharedChildren(collectionId, parentId) || this.state.isSharedChildrenLoading(collectionId, parentId)) {
						continue;
					}
					void this.actions.loadMoreSharedChildren({
						collectionId,
						id: parentId
					});
					break;
				}
			}
		},
		template: `
		<aside
			class="sidebar"
			data-testid="note-sidebar-root"
			:class="{ 'is-collapsed': state.sidebarCollapsed, 'is-dragging': isAnyDragActive() }"
			:style="{ '--note-sidebar-width': \`\${state.sidebarEffectiveWidth}px\` }"
			:aria-label="landmarkLabel"
			@mouseover="onRowHoverChange"
			@mouseleave="onRowHoverChange"
			@dragstart="onRowDragStart"
			@focusin="onRowFocusChange"
			@focusout="onRowFocusChange"
		>
			<SidebarRail
				v-if="state.sidebarCollapsed"
				:state="state"
				:actions="actions"
				:messages="messages"
				@expand="onRailExpand"
				@open-search="onOpenSearch"
			/>
			<SidebarSearchRow
				ref="searchRow"
				:state="state"
				:actions="actions"
				@open-search="onOpenSearch"
			/>
			<div
				class="sidebar-layout"
				@dragenter="actions.onSidebarFileDragEnter($event)"
				@dragleave="actions.onSidebarFileDragLeave($event)"
				@dragover="onContentDragOver($event)"
				@drop="onContentDrop($event)"
			>
				<div
					class="sidebar-content"
					ref="sidebarContent"
					@scroll.passive="onSidebarContentScroll"
				>
					<div class="sidebar-sections">
						<FavoritesSection
							v-if="personalSectionsVisible"
							ref="favoritesSection"
							:state="state"
							:actions="actions"
							:messages="messages"
							:selected-doc-id="state.selectedDocIdIn('favorites')"
							:selected-collection-id="state.selectedCollectionIdIn('favorites')"
							:is-document-favorite="isDocumentFavorite"
							:toggle-document-favorite="toggleDocumentFavorite"
							@open="onOpenFavorite"
						/>
						<template v-if="sharedSectionVisible">
							<button
								type="button"
								class="sidebar-section-header"
								:title="state.sharedSectionExpanded ? messages.collapseShared : messages.expandShared"
								:aria-expanded="String(state.sharedSectionExpanded)"
								:class="{ 'sidebar-section-header--new': sharedHeaderDot }"
								ref="sharedHeader"
								:aria-describedby="sharedHeaderDot ? 'note-sidebar-shared-new-tip' : null"
								data-testid="note-sidebar-shared-section"
								@click="onToggleSharedSection()"
							>
								<!-- The description of the header: out of its name, read by the reference. -->
								<visually-hidden
									v-if="sharedHeaderDot"
									id="note-sidebar-shared-new-tip"
									aria-hidden="true"
								>{{ sharedNewTip }}</visually-hidden>
								<span class="sidebar-section-header__icon sidebar-section-header__icon--shared" aria-hidden="true">
									<BIcon name="o-forward" :size="22" color="var(--ui-color-accent-main-primary)" />
								</span>
								<span id="note-sidebar-section-title-shared" class="sidebar-section-header__title">{{ messages.sharedWithMe }}</span>
								<span
									v-if="sharedHeaderDot"
									ref="sharedHeaderDot"
									class="tree-row__new-dot"
									aria-hidden="true"
								></span>
								<BIcon
									class="sidebar-section-header__chevron"
									:name="sharedChevron"
									:size="16"
									color="var(--ui-color-base-1)"
									aria-hidden="true"
								/>
							</button>
							<!-- The header is a button itself, so its "..." stands next to it, over its right end. It is
									 never there with the line of an empty section, which follows the header. -->
							<div
								v-if="sharedMenuVisible"
								class="sidebar-section-more"
								:class="{ 'is-open': sharedMenuOpen }"
							>
								<span class="sidebar-section-more__box">
									<ActionMenuButton
										ref="sharedMenu"
										class="row-action-btn"
										:get-items="getSharedMenuItems"
										menu-key="shared-section"
										:service="rowMenuService"
										:aria-label="messages.sharedMenuAria"
										:size="20"
										test-id="note-sidebar-shared-menu"
										@open="onSharedMenuToggle"
										@close="sharedMenuOpen = false"
									/>
								</span>
							</div>
							<div
								v-if="sharedEmptyLine"
								class="sidebar-muted sidebar-muted--flow"
							>{{ messages.emptyShared }}</div>
							<!-- The hooks fall through to the transition inside, next to its own. -->
							<ExpandTransition
								:loading="state.sharedLoading && !state.sharedDocuments.length"
								@after-leave="onSharedListLeft"
								@leave-cancelled="onSharedListLeft"
							>
							<div
								v-if="sharedListShown"
								class="collection-list shared-list"
							>
							<ScrollArea modifier="shared" tree-labelled-by="note-sidebar-section-title-shared" @scroll.passive="onTreeAreaScroll">
							<template #beside>
								<div
									v-if="isSharedEmpty"
									class="sidebar-muted sidebar-muted--flow"
								>{{ messages.emptyShared }}</div>
							</template>
								<div v-if="state.sharedLoading && !state.sharedDocuments.length" class="sidebar-muted">
									<SidebarLoader :level="0" :tree-level="1" />
								</div>
								<ul class="tree-branch" role="none">
									<tree-node
										v-for="doc in state.sharedDocuments"
										:key="doc.id"
										:doc="doc"
										:level="0"
										:selected-doc-id="state.selectedDocIdIn('shared')"
										:expanded-docs="state.expandedDocs"
										:get-children="state.getSharedChildren"
										:is-loading-children="state.isSharedChildrenLoading"
										:has-next-children="state.hasNextSharedChildren"
										:can-edit-document="actions.canEditSharedDocument"
										:can-manage-document="actions.canManageSharedDocument"
										:is-document-favorite="isDocumentFavorite"
										:toggle-document-favorite="toggleDocumentFavorite"
										:notify-state-of="sharedNotifyState"
										:toggle-notify="onToggleSharedNotify"
										:messages="messages"
										tree-namespace="shared"
										@toggle="actions.toggleSharedDoc"
										@open="actions.openDocumentFromTree($event, 'shared')"
										@prefetch-children="actions.prefetchSharedDocumentChildren"
										@load-more="actions.loadMoreSharedChildren"
									/>
								</ul>
								<div
									v-if="state.sharedHasNextPage"
									class="doc-load-more-sentinel js-shared-load-more-sentinel"
									aria-hidden="true"
								/>
							</ScrollArea>
							</div>
							</ExpandTransition>
							<div class="sidebar-section-divider" aria-hidden="true"></div>
						</template>
						<div class="sidebar-section-header">
							<button
								type="button"
								class="sidebar-section-header__toggle"
								:title="state.collectionsSectionExpanded ? messages.collapseCollections : messages.expandCollections"
								:aria-expanded="String(state.collectionsSectionExpanded)"
								data-testid="note-sidebar-collections-section"
								@click="actions.toggleCollectionsSection()"
							>
								<span class="sidebar-section-header__icon note-collection-glyph" aria-hidden="true"></span>
								<span id="note-sidebar-section-title-collections" class="sidebar-section-header__title">{{ messages.collections }}</span>
							</button>
							<span v-if="canCreateCollection" class="sidebar-section-header__create">
								<button
									type="button"
									class="row-action-btn"
									:title="messages.createCollection"
									:aria-label="messages.createCollection"
									data-testid="note-sidebar-collections-create"
									@click.stop="actions.createCollection()"
								>
									<BIcon name="plus-l" :size="20" />
								</button>
							</span>
							<BIcon
								class="sidebar-section-header__chevron"
								:name="collectionsChevron"
								:size="16"
								color="var(--ui-color-base-1)"
								aria-hidden="true"
							/>
						</div>
						<div
							v-if="collectionsEmptyLine"
							class="sidebar-muted sidebar-muted--flow"
						>{{ messages.emptyCollections }}</div>
						<ExpandTransition
							:loading="displayedLoading && !displayedCollections.length"
							@after-leave="onCollectionsListLeft"
							@leave-cancelled="onCollectionsListLeft"
						>
						<div
							v-if="collectionsListShown"
							class="collection-list"
							@dragover="actions.onCollectionListDragOver($event)"
							@drop="actions.onCollectionListDrop($event)"
						>
						<ScrollArea modifier="collections" tree-labelled-by="note-sidebar-section-title-collections" @scroll.passive="onTreeAreaScroll">
						<template #beside>
							<div
								v-if="isCollectionsEmpty"
								class="sidebar-muted sidebar-muted--flow"
							>{{ messages.emptyCollections }}</div>
						</template>
							<div v-if="displayedLoading && !displayedCollections.length" class="sidebar-muted">
								<SidebarLoader :level="0" :tree-level="1" />
							</div>
							<div v-else>
								<!-- Move-only group: a knowledge base dragged to another place travels there, the
										 same as a document row and a row of the favorites block. -->
								<TransitionGroup name="sidebar-row">
								<div
									v-for="collection in displayedCollections"
									:key="collection.id"
									class="collection-item"
									:class="{ 'is-collection-drop-after': isCollectionDropAfterExpanded(collection) }"
								>
									<div
										class="collection-row"
										:data-collection-id="collection.id"
										:class="[
										{ 'is-active': state.selectedCollectionIdIn('collections') === Number(collection.id) && !state.selectedDocId },
										collectionDropClass(collection),
										{ 'is-drop-inside': isDocDropInsideCollection(collection) || isFileDropInsideCollection(collection) },
										{ 'is-drag-source': state.collectionDragItem && state.collectionDragItem.id === Number(collection.id) },
										{
											'has-actions': canEditCollection(collection)
												&& !isRenamingCollection(collection),
										},
										{ 'is-row-menu-open': openCollectionMenuId === Number(collection.id) }
										]"
										v-bind="collectionTreeAttrs(collection)"
										:draggable="canEditCollection(collection)"
										@mouseenter="actions.prefetchCollectionChildren(collection)"
										@dragstart="onCollectionDragStart(collection, $event)"
										@dragover="onCollectionRowDragOver(collection, $event)"
										@drop="onCollectionRowDrop(collection, $event)"
										@dragend="actions.endCollectionDrag"
									>
									<span class="collection-row__pill" aria-hidden="true"><span class="collection-row__pill-fill"></span></span>
									<span
										class="collection-link"
										:title="isRenamingCollection(collection) ? null : getCollectionTitle(collection)"
									>
										<button
											v-if="!isRenamingCollection(collection)"
											type="button"
											class="collection-disclosure"
											data-tree-toggle
											:class="{ 'is-expanded': actions.isCollectionExpanded(collection.id) }"
											:aria-label="actions.isCollectionExpanded(collection.id) ? messages.collapseSharedContainer : messages.expandSharedContainer"
											:aria-expanded="String(actions.isCollectionExpanded(collection.id))"
											@click.stop="actions.toggleCollectionExpanded(collection, { deep: $event.shiftKey })"
										>
											<BIcon name="chevron-right-l" :size="16" color="var(--ui-color-base-1)" />
										</button>
										<span
											v-if="collectionEmoji(collection)"
											class="collection-row__icon collection-row__emoji"
											aria-hidden="true"
										>{{ collectionEmoji(collection) }}</span>
										<span v-else class="collection-row__icon note-collection-glyph" aria-hidden="true"></span>
										<input
											v-if="isRenamingCollection(collection)"
											:id="collectionNameId(collection)"
											class="collection-title-input"
											type="text"
											:value="collection.name"
											@keydown.enter="onRenameCollectionKeyEnter($event)"
											@keydown.escape="onRenameCollectionKeyEscape(collection, $event)"
											@blur="onRenameCollectionBlur(collection, $event)"
											@click.stop
											:ref="'renameCollectionInput-' + collection.id"
										/>
										<span v-else class="row-title">
											<a
												:id="collectionNameId(collection)"
												class="collection-title collection-title-link"
												data-kb-name
												data-tree-focus
												:href="collectionHref(collection)"
												:aria-keyshortcuts="collectionMoveShortcuts(collection)"
												draggable="false"
												@click="onCollectionTitleClick(collection, $event)"
												@keydown="onCollectionMoveKeyDown(collection, $event)"
											>{{ collection.name }}</a>
											<span class="row-title__clip" aria-hidden="true"></span>
											<span class="row-title__cover" aria-hidden="true"></span>
										</span>
									</span>
									<div v-if="!isRenamingCollection(collection)" class="collection-actions-anchor">
									<div class="collection-actions">
										<button
											v-if="canEditCollection(collection) && !state.isMobile"
											class="row-action-btn"
											type="button"
											:title="messages.createDocument"
											:aria-label="messages.createDocument"
											@click.stop="actions.createDocumentForCollection(collection)"
										>
											<BIcon name="plus-l" :size="20" />
										</button>
										<CollectionRowMenu
											v-if="hasCollectionRowMenu"
											class="row-action-btn row-action-btn--menu"
											:collection="collectionRowMenuTarget(collection)"
											:is-favorite="isCollectionFavorite(collection)"
											:toggle-favorite="() => toggleCollectionFavorite(collection)"
											:create-document="collectionMenuCreate(collection)"
											:menu-key="'collections:collection:' + collection.id"
											@open="openCollectionMenuId = Number(collection.id)"
											@close="onCollectionMenuClose(collection)"
										/>
										<button
											v-else-if="personalSectionsVisible && !state.isMobile"
											class="row-action-btn row-action-btn--favorite"
											:class="{ 'is-on': isCollectionFavorite(collection) }"
											type="button"
											:title="collectionFavoriteLabel(collection)"
											:aria-label="collectionFavoriteLabel(collection)"
											:aria-pressed="isCollectionFavorite(collection).toString()"
											@click="onToggleCollectionFavorite(collection, $event)"
										>
											<BIcon :name="isCollectionFavorite(collection) ? 's-favorite' : 'o-favorite'" :size="16" />
										</button>
									</div>
									</div>
									</div>
									<ExpandTransition :loading="state.isRootLoading(collection.id)">
									<div
										v-if="actions.isCollectionExpanded(collection.id)"
										class="collection-tree"
									>
										<ul
											:ref="rootBranchRef(collection)"
											class="tree-branch"
											role="group"
											@dragenter="onRootBranchDragEnter(collection, $event)"
											@dragover.stop="onRootBranchDragOver(collection, $event)"
											@drop.stop="onRootBranchDrop(collection, $event)"
										>
											<li
												v-if="isRootBranchStubbed(collection)"
												class="tree-branch__stub"
												:style="rootBranchStubStyle(collection)"
												aria-hidden="true"
											></li>
											<template v-else>
											<li
												v-if="rootBranchRows[collection.id].head > 0"
												:ref="rootSpacerRef(collection, 'head')"
												class="tree-branch__stub"
												:style="{ height: rootBranchRows[collection.id].head + 'px' }"
												aria-hidden="true"
											></li>
											<!-- Move-only group: see the branch of TreeNode. -->
											<TransitionGroup name="sidebar-row" :css="!isMotionHeld()">
											<tree-node
												v-for="doc in rootBranchRows[collection.id].rows"
												:key="doc.id"
												:doc="doc"
												:gap-before="rootBranchRows[collection.id].gaps[doc.id] ?? 0"
												:gap-ref="rootSpacerRef(collection, 'gap:' + doc.id)"
												:level="1"
												:selected-doc-id="state.selectedDocIdIn('collections')"
												:expanded-docs="state.expandedDocs"
												:get-children="childrenGetter"
												:is-loading-children="state.isLoadingChildren"
												:has-next-children="state.hasNextChildren"
												:can-edit-document="actions.canEditDocument"
												:can-manage-document="actions.canManageDocument"
												:is-document-favorite="isDocumentFavorite"
												:toggle-document-favorite="toggleDocumentFavorite"
												:messages="messages"
												:doc-drag-item="treeDocDragItem"
												:doc-drop-target="treeDocDropTarget"
												:file-drop-target="state.fileDropTarget"
												:renaming-doc-id="state.renamingDocId"
												@toggle="actions.toggleDoc"
												@open="actions.openDocumentFromTree($event, 'collections')"
												@prefetch-children="actions.prefetchDocumentChildren"
												@load-more="actions.loadMoreChildren"
												@create-child="actions.createChildDocument"
												@rename-doc="actions.renameDocument"
												@delete-doc="actions.deleteDocument"
												@start-drag="actions.startDocDrag($event.doc, $event.nativeEvent)"
												@move-by-keyboard="onDocumentMoveByKeyboard($event)"
												@branch-drag-enter="onNestedBranchDragEnter($event)"
												@branch-drag-over="onNestedBranchDragOver($event)"
												@branch-drop="onNestedBranchDrop($event)"
												@end-drag="actions.endDocDrag"
												@confirm-rename-doc="actions.confirmRenameDocument($event.doc.id, $event.title, $event.doc.collectionId)"
												@cancel-rename-doc="actions.cancelRenameDocument()"
												@file-drag-over="actions.onFileDragOverDocument($event.doc)"
												@file-drop="actions.onFileDropOnDocument($event.doc, $event.nativeEvent)"
											/>
											</TransitionGroup>
											<li
												v-if="rootBranchRows[collection.id].tail > 0"
												:ref="rootSpacerRef(collection, 'tail')"
												class="tree-branch__stub"
												:style="{ height: rootBranchRows[collection.id].tail + 'px' }"
												aria-hidden="true"
											></li>
											<li v-if="state.isRootLoading(collection.id)" class="sidebar-muted" role="none">
												<SidebarLoader :level="1" :tree-level="2" />
											</li>
											<li
												v-if="state.hasRootNextPage(collection.id)"
												class="doc-load-more-sentinel js-doc-load-more-sentinel"
												:data-collection-id="collection.id"
												data-parent-id="root"
												role="none"
												aria-hidden="true"
											/>
											</template>
										</ul>
									</div>
									</ExpandTransition>
								</div>
								</TransitionGroup>
								<div v-if="displayedLoading && displayedCollections.length" class="sidebar-muted">
									<SidebarLoader :level="0" :tree-level="1" />
								</div>
							</div>
						</ScrollArea>
						</div>
						</ExpandTransition>
				</div>
				<div v-if="state.isMobile && pinnedRows.length" class="sidebar-pinned sidebar-pinned--inline">
					<div class="sidebar-section-divider" aria-hidden="true"></div>
					<button
						v-for="row in pinnedRows"
						:key="row.id"
						type="button"
						class="sidebar-fixed-row"
						:class="{ 'is-active': row.active }"
						:title="row.title"
						:data-testid="row.testId"
						@click="row.open()"
					>
						<BIcon
							class="sidebar-fixed-row__icon"
							:name="row.icon"
							:size="22"
							color="var(--ui-color-accent-main-primary)"
						/>
						<span class="sidebar-fixed-row__title">{{ row.title }}</span>
					</button>
				</div>
				</div>
			</div>
			<!-- Pinned below the lists; on the tree screen the same rows end the scrolled list (see above). -->
			<div v-if="!state.isMobile && pinnedRows.length" class="sidebar-pinned">
				<div class="sidebar-section-divider" aria-hidden="true"></div>
				<button
					v-for="row in pinnedRows"
					:key="row.id"
					type="button"
					class="sidebar-fixed-row"
					:class="{ 'is-active': row.active }"
					:title="row.title"
					:data-testid="row.testId"
					@click="row.open()"
				>
					<BIcon
						class="sidebar-fixed-row__icon"
						:name="row.icon"
						:size="22"
						color="var(--ui-color-accent-main-primary)"
					/>
					<span class="sidebar-fixed-row__title">{{ row.title }}</span>
				</button>
			</div>
			<SidebarFooter
				:state="state"
				:actions="actions"
				:theme-actions="themeActions"
				@toggle-collapsed="onToggleSidebarCollapsed"
			/>
			<!-- The pointer being over the handle is published on the body, because the line it lights up
					 runs higher than this panel: the header draws its own half of the same boundary and cannot
					 be reached from inside here by a selector. -->
			<div
				v-if="!state.sidebarCollapsed"
				class="sidebar-resizer"
				role="separator"
				aria-orientation="vertical"
				:aria-label="messages.resizeSidebar"
				@mousedown="onSidebarResizeStart"
				@mouseenter="onSidebarResizeHover(true)"
				@mouseleave="onSidebarResizeHover(false)"
			></div>
		</aside>
	`
	};

	// Same breakpoint as the editor's narrow layout. On a narrow window only one section stays open.
	const NARROW_VIEWPORT_QUERY = '(max-width: 600px)';
	function isNarrowViewport() {
		return typeof window.matchMedia === 'function' && window.matchMedia(NARROW_VIEWPORT_QUERY).matches;
	}

	function createInlineEditActions({
		collectionUseCases,
		documentUseCases
	}) {
		return {
			confirmRenameCollection: (id, name) => collectionUseCases.confirmRenameCollection(id, name),
			cancelRenameCollection: () => collectionUseCases.cancelRenameCollection(),
			confirmRenameDocument: (id, title, collectionId, options) => {
				return documentUseCases.confirmRenameDocument(id, title, collectionId, options);
			},
			cancelRenameDocument: () => documentUseCases.cancelRenameDocument()
		};
	}
	function createDndActions({
		collectionDndService,
		documentDndService,
		favoriteDndService
	}) {
		return {
			startFavoriteDrag: (row, event) => favoriteDndService.startDrag(row, event),
			onFavoriteListDragOver: event => favoriteDndService.onListDragOver(event),
			onFavoriteListDrop: event => favoriteDndService.onListDrop(event),
			endFavoriteDrag: () => favoriteDndService.endDrag(),
			startCollectionDrag: (collection, event) => collectionDndService.startDrag(collection, event),
			onCollectionDragOver: (collection, event) => collectionDndService.onDragOver(collection, event),
			onCollectionDrop: async (collection, event) => collectionDndService.onDrop(collection, event),
			onCollectionListDragOver: event => collectionDndService.onListDragOver(event),
			onCollectionListDrop: async event => collectionDndService.onListDrop(event),
			onCollectionViewportDragOver: event => collectionDndService.onViewportDragOver(event),
			onCollectionViewportDrop: async event => collectionDndService.onViewportDrop(event),
			endCollectionDrag: () => collectionDndService.endDrag(),
			startDocDrag: (doc, event, boundary = null) => documentDndService.startDrag(doc, event, boundary),
			onDocBranchDragEnter: payload => documentDndService.onBranchDragEnter(payload),
			onDocBranchDragOver: payload => documentDndService.onBranchDragOver(payload),
			onDocBranchDrop: async payload => documentDndService.onBranchDrop(payload),
			onDocCollectionDragOver: (collection, event) => documentDndService.onCollectionDragOver(collection, event),
			onDocCollectionDrop: async (collection, event) => documentDndService.onCollectionDrop(collection, event),
			onDocViewportDragOver: event => documentDndService.onViewportDragOver(event),
			onDocViewportDrop: async event => documentDndService.onViewportDrop(event),
			endDocDrag: () => documentDndService.clearDrag(),
			invalidateDndRectCache: () => {
				collectionDndService.invalidateDragRectCache();
				documentDndService.invalidateDragRectCache();
				favoriteDndService.invalidateDragRectCache();
			}
		};
	}
	function createFileDropActions({
		fileDropService
	}) {
		return {
			onSidebarFileDragEnter: event => fileDropService.onSidebarDragEnter(event),
			onSidebarFileDragOver: event => fileDropService.onSidebarDragOver(event),
			onSidebarFileDragLeave: event => fileDropService.onSidebarDragLeave(event),
			clearFileDrag: () => fileDropService.clearFileDrag(),
			onFileDragOverCollection: collection => fileDropService.resolveCollectionTarget(collection),
			onFileDropOnCollection: async (collection, event) => fileDropService.handleCollectionDrop(collection, event.dataTransfer.files),
			onFileDragOverDocument: doc => fileDropService.resolveDocumentTarget(doc),
			onFileDropOnDocument: async (doc, event) => fileDropService.handleDocumentDrop(doc, event.dataTransfer.files)
		};
	}
	function createSidebarActions({
		collectionUseCases,
		documentUseCases,
		collectionDndService,
		documentDndService,
		favoriteDndService,
		keyboardMoveService,
		fileDropService,
		messages,
		router,
		routeNames = {},
		setSidebarWidth = () => {},
		saveSidebarWidth = () => {},
		setSidebarMinWidth = () => {},
		setSidebarCollapsed = () => {},
		toggleSidebarCollapsed = () => false,
		saveSidebarState = () => {},
		setAiChatOpen = () => false,
		suppressSelectionScrollOnce = () => {},
		// A page of a list read above the selected row would push it out of sight.
		keepSelectedRowInSight = apply => apply(),
		// The row of the tree screen an article is opened from, kept for the way back (createTreeScreenMemory).
		rememberTreeRow = () => {},
		// A press on "Shared with me" is remembered with the open branches; a fold made by a narrow window is not.
		recordSharedOpen = () => {},
		favoriteActions = {},
		moveActions = {},
		// A getter, because the state is needed at the moment of a press.
		sectionsOpen = () => ({
			favorites: false,
			shared: false,
			collections: false
		}),
		// What the narrow window folds by itself stays open in the saved state; a press on the section
		// itself makes the saved state follow the screen again.
		keepSectionSaved = () => {},
		releaseSectionSaved = () => {},
		// Injectable for tests.
		isNarrow = isNarrowViewport,
		// The layout of the page (`state.isMobile`), read at the moment of the search.
		isMobileLayout = () => false
	}) {
		// On a narrow window only one section stays open. Sections are closed through their use cases
		// so that their side effects run as on a press, but the saved state keeps them open: the fold
		// belongs to the window, not to the reader, and a wide window gives the sections back.
		const collapseSectionsExcept = keep => {
			if (!isNarrow()) {
				return;
			}
			const open = sectionsOpen();
			if (keep !== 'collections' && open.collections) {
				keepSectionSaved('collections');
				collectionUseCases.toggleCollectionsSection();
			}
			if (keep !== 'shared' && open.shared) {
				void documentUseCases.toggleSharedSection();
			}
			if (keep !== 'favorites' && open.favorites && typeof favoriteActions.toggleFavoritesSection === 'function') {
				keepSectionSaved('favorites');
				favoriteActions.toggleFavoritesSection();
			}
		};
		return {
			// The favorites block and all three stars go through the store, nothing else.
			...favoriteActions,
			// The "..." of the rows and the "Move article" window.
			...moveActions,
			// Overridden after the spread: opening the block on a narrow window closes the other sections.
			toggleFavoritesSection: () => {
				const wasOpen = sectionsOpen().favorites;
				releaseSectionSaved('favorites');
				favoriteActions.toggleFavoritesSection?.();
				if (!wasOpen) {
					collapseSectionsExcept('favorites');
				}
			},
			// The notification filter forces the block open, so it opens a section too.
			setFavoritesSectionExpanded: expanded => {
				releaseSectionSaved('favorites');
				favoriteActions.setFavoritesSectionExpanded?.(expanded);
				if (expanded === true) {
					collapseSectionsExcept('favorites');
				}
			},
			setCollectionEmoji: (id, emoji) => collectionUseCases.setCollectionEmoji(id, emoji),
			canEditCollection: collection => collectionUseCases.canEditCollection(collection),
			canManageCollectionPermissions: collection => collectionUseCases.canManageCollectionPermissions(collection),
			canEditDocument: doc => documentUseCases.canEditDocument(doc),
			canManageDocument: doc => documentUseCases.canManageDocument(doc),
			openCollection: async (collection, origin) => collectionUseCases.openCollection(collection, origin),
			prefetchCollectionChildren: async collection => collectionUseCases.prefetchCollectionChildren(collection),
			isCollectionExpanded: collectionId => collectionUseCases.isCollectionExpanded(collectionId),
			toggleCollectionExpanded: async (collection, options) => collectionUseCases.toggleCollectionExpanded(collection, options),
			// Remembered the same way the width and the collapsed panel are: one write per press.
			toggleCollectionsSection: () => {
				const wasOpen = sectionsOpen().collections;
				releaseSectionSaved('collections');
				collectionUseCases.toggleCollectionsSection();
				saveSidebarState();
				if (!wasOpen) {
					collapseSectionsExcept('collections');
				}
			},
			toggleSharedSection: () => {
				const wasOpen = sectionsOpen().shared;
				const toggled = documentUseCases.toggleSharedSection();
				recordSharedOpen(!wasOpen);
				if (!wasOpen) {
					collapseSectionsExcept('shared');
				}
				return toggled;
			},
			ensureSharedLoaded: () => documentUseCases.ensureSharedLoaded(),
			markAllSharedSeen: () => documentUseCases.markAllSharedSeen(),
			loadMoreSharedTree: () => documentUseCases.loadMoreSharedTree(),
			toggleSharedDoc: doc => documentUseCases.toggleSharedDoc(doc),
			prefetchSharedDocumentChildren: doc => documentUseCases.prefetchSharedDocumentChildren(doc),
			loadMoreSharedChildren: async doc => documentUseCases.loadMoreSharedChildren(doc),
			// Accessible-tree section forces DnD off; editing keeps its own per-doc gate.
			canManageSharedDocument: () => false,
			canEditSharedDocument: doc => documentUseCases.canEditDocument(doc),
			loadMoreCollections: async () => collectionUseCases.loadMoreCollections(),
			refreshCollections: async () => collectionUseCases.refreshCollections(),
			openDocument: async (doc, origin) => documentUseCases.openDocument(doc, origin),
			// Same navigation, minus the reveal: the row the user clicked is in frame already.
			openDocumentFromTree: async (doc, origin) => {
				suppressSelectionScrollOnce();
				rememberTreeRow(doc, origin);
				return documentUseCases.openDocument(doc, origin);
			},
			prefetchDocumentChildren: async doc => documentUseCases.prefetchDocumentChildren(doc),
			toggleDoc: async (doc, options) => documentUseCases.toggleDoc(doc, options),
			loadMoreChildren: async doc => keepSelectedRowInSight(() => documentUseCases.loadMoreChildren(doc)),
			createCollection: async () => collectionUseCases.createCollection(),
			createDocument: async () => documentUseCases.createDocument(),
			// On the phone the tree opens on the favorites, and the new article is to be found on the way back:
			// its base is opened in a block of its own.
			createDocumentFromSidebar: async () => {
				const created = await documentUseCases.createDocumentFromSidebar();
				if (created && isMobileLayout() && !sectionsOpen().collections) {
					collectionUseCases.toggleCollectionsSection();
					collapseSectionsExcept('collections');
				}
				return created;
			},
			pickCollectionForDocument: async () => documentUseCases.pickCollectionForDocument(),
			createDocumentForCollection: async collection => documentUseCases.createDocumentForCollection(collection),
			createChildDocument: async (doc, options) => documentUseCases.createChildDocument(doc, options),
			revealDuplicatedDocument: async (doc, options) => documentUseCases.revealDuplicatedDocument(doc, options),
			revealCreatedDocument: async (doc, options) => documentUseCases.revealCreatedDocument(doc, options),
			openTemplate: async (doc, options) => documentUseCases.openTemplate(doc, options),
			renameCollection: async collection => collectionUseCases.renameCollection(collection),
			deleteCollection: async collection => collectionUseCases.deleteCollection(collection),
			archiveCollection: async collection => collectionUseCases.archiveCollection(collection),
			renameDocument: async (doc, rowKey = null) => documentUseCases.renameDocument(doc, rowKey),
			deleteDocument: async (doc, options) => documentUseCases.deleteDocument(doc, options),
			archiveDocument: async (doc, options) => documentUseCases.archiveDocument(doc, options),
			restoreDocument: async doc => documentUseCases.restoreDocument(doc),
			...createDndActions({
				collectionDndService,
				documentDndService,
				favoriteDndService
			}),
			moveDocumentByKeyboard: (doc, direction, boundary = null) => keyboardMoveService.moveDocument(doc, direction, boundary),
			moveFavoriteByKeyboard: (rows, row, direction) => keyboardMoveService.moveFavorite(rows, row, direction),
			moveCollectionByKeyboard: (rows, row, direction) => keyboardMoveService.moveCollection(rows, row, direction),
			...createFileDropActions({
				fileDropService
			}),
			...createInlineEditActions({
				collectionUseCases,
				documentUseCases
			}),
			setSidebarWidth: width => setSidebarWidth(width),
			saveSidebarWidth: width => saveSidebarWidth(width),
			setSidebarMinWidth: minWidth => setSidebarMinWidth(minWidth),
			setSidebarCollapsed: collapsed => setSidebarCollapsed(collapsed),
			toggleSidebarCollapsed: () => toggleSidebarCollapsed(),
			saveSidebarState: payload => saveSidebarState(payload),
			// The only way the shell flips the rail panel state - mutation goes through
			// actions everywhere in the module.
			setAiChatOpen: open => setAiChatOpen(open),
			navigateToShared: () => {
				if (router && routeNames.shared) {
					router.push({
						name: routeNames.shared
					});
				}
			},
			navigateToArchive: () => {
				if (router && routeNames.archive) {
					router.push({
						name: routeNames.archive
					});
				}
			},
			navigateToRecycleBin: () => {
				if (router && routeNames.recyclebin) {
					router.push({
						name: routeNames.recyclebin
					});
				}
			},
			navigateToWorkspace: collectionId => {
				const id = Number(collectionId);
				if (!router || !routeNames.workspace || !Number.isInteger(id) || id <= 0) {
					return;
				}
				router.push({
					name: routeNames.workspace,
					params: {
						id
					}
				});
			}
		};
	}

	class CollectionDndService {
		#dragState;
		#store;
		#api;
		#onFail;
		#cachedListElement = null;
		#cachedRects = null;
		#lastScrollTop = 0;
		#committed = false;
		constructor({
			dragState,
			store,
			api,
			onFail
		}) {
			this.#dragState = dragState;
			this.#store = store;
			this.#api = api;
			this.#onFail = onFail;
		}
		startDrag(collection, event) {
			this.#dragState.collectionItem = {
				id: Number(collection.id)
			};
			this.#dragState.collectionTarget = null;
			this.#committed = false;
			this.#invalidateRectCache();
			const transfer = event.dataTransfer;
			if (transfer) {
				transfer.effectAllowed = 'move';
				transfer.setData('text/plain', String(collection.id));
			}
		}
		onDragOver(collection, event) {
			if (!this.#dragState.collectionItem) {
				return;
			}
			event.preventDefault();
		}
		onListDragOver(event) {
			if (!this.#dragState.collectionItem || this.#dragState.docItem) {
				return;
			}
			event.preventDefault();
			const listNode = event.currentTarget;
			if (this.#cachedListElement !== listNode) {
				this.#cacheListRects(listNode);
			}

			// The list scrolls inside itself, not with the panel, so the cached rects go stale with the
			// tree area's own scroll position.
			const scrollParent = listNode.querySelector('.tree-scroll') ?? listNode.closest('.sidebar-content');
			if (scrollParent && scrollParent.scrollTop !== this.#lastScrollTop) {
				this.#lastScrollTop = scrollParent.scrollTop;
				this.#invalidateRectCache();
				this.#cacheListRects(listNode);
			}
			const target = this.#resolveCollectionGapTarget(event);
			if (!target) {
				return;
			}
			const current = this.#dragState.collectionTarget;
			if (current && Number(current.id) === Number(target.id) && current.placement === target.placement) {
				return;
			}
			this.#dragState.collectionTarget = target;
		}
		onViewportDragOver(event) {
			if (!this.#dragState.collectionItem || this.#dragState.docItem) {
				return;
			}
			const targetNode = event.target;
			if (targetNode instanceof HTMLElement && targetNode.closest('.collection-list')) {
				return;
			}
			const target = this.#resolveCollectionViewportTarget(event);
			if (!target) {
				return;
			}
			event.preventDefault();
			this.#dragState.collectionTarget = target;
		}
		async onDrop(collection, event) {
			if (!this.#dragState.collectionItem) {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			this.#tryCommitAndClear();
		}
		async onListDrop(event) {
			if (!this.#dragState.collectionItem || this.#dragState.docItem) {
				return;
			}
			event.preventDefault();
			this.#tryCommitAndClear();
		}
		async onViewportDrop(event) {
			if (!this.#dragState.collectionItem || this.#dragState.docItem) {
				return;
			}
			const targetNode = event.target;
			if (targetNode instanceof HTMLElement && targetNode.closest('.collection-list')) {
				return;
			}
			if (!this.#dragState.collectionTarget) {
				this.#dragState.collectionTarget = this.#resolveCollectionViewportTarget(event);
			}
			event.preventDefault();
			this.#tryCommitAndClear();
		}
		endDrag() {
			this.#tryCommitAndClear();
		}
		clearDrag() {
			this.#dragState.collectionItem = null;
			this.#dragState.collectionTarget = null;
			this.#invalidateRectCache();
		}
		#tryCommitAndClear() {
			if (this.#committed) {
				this.clearDrag();
				return;
			}
			const dragItem = this.#dragState.collectionItem;
			const target = this.#dragState.collectionTarget;
			this.clearDrag();
			if (!dragItem || !target || dragItem.id === Number(target.id)) {
				return;
			}
			this.#committed = true;
			void this.#applyMove(dragItem.id, Number(target.id), target.placement);
		}

		// The keyboard counterpart of the drag: same local patch, same request, only the target is named
		// outright instead of being found under the pointer.
		async moveCollection(dragId, targetId, placement) {
			if (!Number.isFinite(dragId) || !Number.isFinite(targetId) || dragId === targetId) {
				return false;
			}
			return await this.#applyMove(dragId, targetId, placement);
		}
		async #applyMove(dragId, targetId, placement) {
			// The position the server last confirmed for this base. The local patch renumbers the moved
			// base alone, so putting that one value back is what returns the order on a refusal.
			const confirmedPosition = this.#confirmedPositionOf(dragId);
			this.#store.actions.moveCollectionLocal(dragId, targetId, placement);
			return await this.#sendMove(dragId, targetId, placement, confirmedPosition);
		}
		#confirmedPositionOf(dragId) {
			const rows = this.#store.state?.collections?.value;
			const row = Array.isArray(rows) ? rows.find(item => Number(item?.id) === dragId) : null;
			const position = row ? Number(row.position) : Number.NaN;
			return Number.isFinite(position) ? position : null;
		}

		// The neighbour is named outright, not counted: the panel lists only the bases open to the
		// person, while their order is one for the whole portal, so a place counted here would point at
		// someone else's gap on the server.
		async #sendMove(dragId, targetId, placement, confirmedPosition = null) {
			try {
				const response = await this.#api.moveCollection(dragId, targetId, placement);
				const affected = Array.isArray(response?.affectedPositions) ? response.affectedPositions : [];
				if (affected.length > 0 && this.#store.actions.applyCollectionPositions) {
					this.#store.actions.applyCollectionPositions(affected);
				}
			} catch (error) {
				if (confirmedPosition !== null && this.#store.actions.applyCollectionPositions) {
					this.#store.actions.applyCollectionPositions([{
						id: dragId,
						position: confirmedPosition
					}]);
				}
				this.#onFail(error);
				return false;
			}
			return true;
		}
		#cacheListRects(listNode) {
			if (this.#cachedListElement === listNode) {
				return;
			}
			const rowNodes = [...listNode.querySelectorAll('.collection-row')];
			this.#cachedRects = rowNodes.map(row => {
				const rect = row.getBoundingClientRect();
				return {
					id: Number(row.dataset.collectionId),
					top: rect.top,
					bottom: rect.bottom,
					height: rect.height
				};
			});
			this.#cachedListElement = listNode;
		}
		#invalidateRectCache() {
			this.#cachedListElement = null;
			this.#cachedRects = null;
		}
		invalidateDragRectCache() {
			this.#invalidateRectCache();
		}
		#resolveCollectionGapTarget(event) {
			const rects = this.#cachedRects;
			if (!rects || rects.length === 0) {
				return null;
			}
			const pointerY = event.clientY;
			if (pointerY <= rects[0].top) {
				return {
					id: rects[0].id,
					placement: 'before'
				};
			}
			if (pointerY >= rects[rects.length - 1].bottom) {
				return {
					id: rects[rects.length - 1].id,
					placement: 'after'
				};
			}
			for (let i = 0; i < rects.length; i++) {
				const {
					id,
					top,
					height
				} = rects[i];
				const midY = top + height / 2;
				if (pointerY < midY) {
					if (i === 0) {
						return {
							id,
							placement: 'before'
						};
					}
					return {
						id: rects[i - 1].id,
						placement: 'after'
					};
				}
				const nextTop = i < rects.length - 1 ? rects[i + 1].top : null;
				if (nextTop === null || pointerY < nextTop) {
					return {
						id,
						placement: 'after'
					};
				}
			}
			return {
				id: rects[rects.length - 1].id,
				placement: 'after'
			};
		}
		#resolveCollectionViewportTarget(event) {
			const viewportNode = event.currentTarget;
			const listNode = viewportNode.querySelector('.collection-list');
			if (!(listNode instanceof HTMLElement)) {
				return null;
			}
			const rowNodes = [...listNode.querySelectorAll('.collection-row')];
			if (rowNodes.length === 0) {
				return null;
			}
			const pointerY = event.clientY;
			const firstId = Number(rowNodes[0].dataset.collectionId);
			const lastId = Number(rowNodes[rowNodes.length - 1].dataset.collectionId);
			if (!Number.isFinite(firstId) || !Number.isFinite(lastId)) {
				return null;
			}
			const listRect = listNode.getBoundingClientRect();
			if (pointerY < listRect.top) {
				return {
					id: firstId,
					placement: 'before'
				};
			}
			if (pointerY > listRect.bottom) {
				return {
					id: lastId,
					placement: 'after'
				};
			}
			return null;
		}
	}

	/**
	 * The 1-based place of the article among its neighbours, as the drag gives it to the server. The loaded
	 * part of a level is its beginning in the order of the server; the `position` field of the store has gaps.
	 */
	function positionAmong(queries, doc) {
		const siblings = queries?.getChildren?.(Number(doc?.collectionId), toNullableId(doc?.parentId)) ?? [];
		const index = siblings.findIndex(item => Number(item.id) === Number(doc?.id));
		return index < 0 ? null : index + 1;
	}

	/**
	 * The only last action of the tree that can be undone. An action becomes the record when it commits and
	 * replaces the previous one; a draft that is discarded leaves the record as it was.
	 */
	function createLastActionRecord() {
		let lastToken = 0;
		let record = null;
		return {
			begin(type, doc) {
				lastToken++;
				let draft = {
					token: lastToken,
					type,
					documentId: Number(doc?.id),
					collectionId: Number(doc?.collectionId),
					parentId: toNullableId(doc?.parentId),
					position: null,
					title: String(doc?.title ?? ''),
					hasChildren: Boolean(doc?.hasChildren),
					withNested: true,
					liftedChildren: null,
					after: {
						collectionId: Number(doc?.collectionId),
						parentId: toNullableId(doc?.parentId)
					}
				};
				return {
					capture(extra = {}) {
						if (draft !== null) {
							draft = {
								...draft,
								...extra
							};
						}
					},
					commit(after = {}) {
						if (draft === null) {
							return null;
						}
						record = {
							...draft,
							after: {
								...draft.after,
								...after
							}
						};
						draft = null;
						return record;
					},
					discard() {
						draft = null;
					}
				};
			},
			current() {
				return record;
			},
			take(token) {
				if (record === null || record.token !== token) {
					return null;
				}
				const taken = record;
				record = null;
				return taken;
			},
			clear(token) {
				if (record !== null && record.token === token) {
					record = null;
				}
			}
		};
	}
	function toNullableId(value) {
		const id = Number(value);
		return Number.isInteger(id) && id > 0 ? id : null;
	}

	// The pages of a level read at most after its first while looking for a row in it: a row further down is
	// not waited for, the focus goes to the parent or the base it went to instead.
	const MAX_REVEAL_PAGES = 5;

	// One move of an article for every way to ask for it: the drag, the keys and the dialog. The request,
	// the patch of the loaded branches and the events after it are the same; where the article lands
	// among its new neighbours is the caller's to say.
	class DocumentMoveUseCase {
		#api;
		#store;
		#uiState;
		#operations;
		#prepareChildren;
		constructor({
			api,
			store,
			uiState,
			operations,
			prepareChildren = null
		}) {
			this.#api = api;
			this.#store = store;
			this.#uiState = uiState;
			this.#operations = operations;
			this.#prepareChildren = prepareChildren;
		}

		// `onApplied` runs right after the store is patched and before anyone is told: the drag measures the
		// rows there, ahead of the reloads the events set off. `withNested: false` leaves the nested articles
		// behind: they rise to the place the article left. `recorder` keeps the move for "Undo": the place the
		// article leaves is read before the request, the record appears once the server has moved it.
		async moveTo(doc, destination, {
			onApplied = null,
			withNested = true,
			recorder = null
		} = {}) {
			if (recorder === null) {
				return this.#move(doc, destination, {
					onApplied,
					withNested
				});
			}
			await this.#recordFrom(doc, withNested !== false, recorder);
			const result = await this.#move(doc, destination, {
				onApplied,
				withNested
			});
			if (result.moved) {
				recorder.commit({
					collectionId: Number(destination.collectionId),
					parentId: toNullableInt(destination.parentId)
				});
			} else {
				recorder.discard();
			}
			return result;
		}
		async #move(doc, destination, {
			onApplied,
			withNested
		}) {
			const id = Number(doc.id);
			const fromCollectionId = Number(doc.collectionId);
			const stored = this.#store.queries.findLoadedDocument?.(fromCollectionId, id) ?? null;
			const fromParentId = toNullableInt(stored ? stored.parentId : doc.parentId);
			const toCollectionId = Number(destination.collectionId);
			const toParentId = toNullableInt(destination.parentId);
			let response = null;
			let operationId = null;
			try {
				if (this.#isExpandedUnloaded(toCollectionId, toParentId, destination.scope ?? null)) {
					await this.#store.actions.ensureChildrenLoaded(toCollectionId, toParentId);
				}
				operationId = this.#operations.issue();
				response = await this.#api.moveDocument(id, toCollectionId, toParentId, destination.position ?? null, {
					operationId,
					withNested: withNested !== false
				});
			} catch (error) {
				this.#operations.forget(operationId);
				return {
					moved: false,
					error
				};
			}
			this.#operations.settle(operationId);
			const childrenLifted = response.childrenLifted === true;
			// The level the article leaves closes once it holds nothing loaded; the nested articles that rise
			// into it open it again.
			const fromParentOpen = fromParentId !== null && Boolean(this.#store.state.expandedDocs?.[fromParentId]);
			const fromParentScopes = this.#scopesOpenWith(fromParentId);
			this.#store.actions.moveDocumentLocal({
				docId: id,
				fromCollectionId,
				fromParentId,
				toCollectionId,
				toParentId,
				placement: destination.placement,
				targetId: toNullableInt(destination.targetId),
				fallbackDoc: {
					id,
					collectionId: toCollectionId,
					parentId: toParentId,
					title: String(doc.title ?? ''),
					hasChildren: childrenLifted ? false : Boolean(doc.hasChildren),
					position: Number(doc.position || 0)
				}
			});
			this.#store.actions.applyDocumentPositions(response.affectedPositions);
			if (childrenLifted) {
				this.#liftChildren(id, {
					fromCollectionId,
					fromParentId,
					fromParentOpen,
					fromParentScopes,
					toCollectionId
				});
			}
			onApplied?.();
			const changedParents = new Map();
			if (fromParentId !== null) {
				changedParents.set(`${fromCollectionId}:${fromParentId}`, {
					parentId: fromParentId,
					collectionId: fromCollectionId
				});
			}
			if (toParentId !== null) {
				changedParents.set(`${toCollectionId}:${toParentId}`, {
					parentId: toParentId,
					collectionId: toCollectionId
				});
			}
			if (childrenLifted) {
				changedParents.set(`${toCollectionId}:${id}`, {
					parentId: id,
					collectionId: toCollectionId
				});
			}
			for (const data of changedParents.values()) {
				main_core_events.EventEmitter.emit(NoteEvent.DOCUMENT_CHILDREN_CHANGED, new main_core_events.BaseEvent({
					data
				}));
			}
			const path = response.path ?? null;
			main_core_events.EventEmitter.emit(NoteEvent.DOCUMENT_MOVED, new main_core_events.BaseEvent({
				data: {
					documentId: id,
					collectionId: toCollectionId,
					parentId: toParentId,
					fromCollectionId,
					source: 'local',
					operationId,
					path,
					withNested: !childrenLifted
				}
			}));
			return {
				moved: true,
				path
			};
		}

		// The place the article leaves, read from the store as the move itself reads it.
		async #recordFrom(doc, withNested, recorder) {
			const stored = this.#store.queries.findLoadedDocument?.(Number(doc.collectionId), Number(doc.id)) ?? doc;
			const hasChildren = Boolean(stored.hasChildren);
			recorder.capture({
				parentId: toNullableInt(stored.parentId),
				position: positionAmong(this.#store.queries, stored),
				title: String(stored.title ?? ''),
				hasChildren,
				withNested
			});
			await this.#prepareChildren?.({
				...stored,
				hasChildren
			}, withNested, recorder);
		}

		// The nested articles stayed and rose to the place the article left: the article holds nothing now,
		// and the level it left is read again to show them. A parent that was open stays open - in the tree and
		// in the branches of the favorites block it was open in - and whether it holds anything is what the
		// reading says.
		#liftChildren(id, {
			fromCollectionId,
			fromParentId,
			fromParentOpen,
			fromParentScopes,
			toCollectionId
		}) {
			const {
				actions,
				state,
				queries
			} = this.#store;
			actions.invalidateBranch(fromCollectionId, id);
			if (toCollectionId !== fromCollectionId) {
				actions.invalidateBranch(toCollectionId, id);
			}
			actions.updateDocumentLocal(id, {
				hasChildren: false,
				childCount: 0
			}, {
				collectionId: toCollectionId
			});
			delete state.expandedDocs?.[id];
			actions.invalidateBranch(fromCollectionId, fromParentId);
			if (fromParentId !== null) {
				actions.setParentHasChildrenLocal?.(fromCollectionId, fromParentId, true);
				if (fromParentOpen) {
					state.expandedDocs[fromParentId] = true;
				}
				for (const scope of fromParentScopes) {
					void actions.expandFavoriteNested(this.#favoriteTarget(fromCollectionId, fromParentId, scope));
				}
			}
			void Promise.resolve(actions.loadDocuments(fromCollectionId, fromParentId, false)).then(() => {
				if (fromParentId === null || !queries.isBranchLoaded(fromCollectionId, fromParentId)) {
					return;
				}
				const holds = queries.getChildren(fromCollectionId, fromParentId).length > 0;
				actions.setParentHasChildrenLocal?.(fromCollectionId, fromParentId, holds);
				if (!holds) {
					delete state.expandedDocs?.[fromParentId];
					for (const scope of fromParentScopes.filter(key => this.#isExpandedInScope(fromParentId, key))) {
						void actions.toggleFavoriteExpanded(this.#favoriteTarget(fromCollectionId, fromParentId, scope));
					}
				}
			});
		}

		// The scopes of the favorites block the article is open in, read before a move closes it there.
		#scopesOpenWith(docId) {
			const byScope = this.#store.state.favoritesExpandedDocs?.value ?? {};
			return docId === null ? [] : Object.keys(byScope).filter(scope => byScope[scope]?.[docId] === true);
		}
		#favoriteTarget(collectionId, docId, scope) {
			return {
				entityType: 'document',
				entityId: docId,
				collectionId,
				expandVia: 'tree',
				scope
			};
		}

		// The article moved from the window is shown where it went when the row of the base it went to is in
		// the sidebar, open or closed: the base and the chain of its new parent are opened and every level read
		// the way the sidebar reads it, page after page until the row stands in it. A base the list of bases
		// has not reached is not looked for. The chain is the one of the answer to the move, else the one the
		// sidebar holds; true once the row is drawn in its place.
		async reveal(docId, destination, path = null) {
			const id = Number(docId);
			const collectionId = Number(destination?.collectionId);
			const parentId = toNullableInt(destination?.parentId);
			if (!Number.isInteger(id) || id <= 0 || !this.#store.queries.findCollection?.(collectionId)) {
				return false;
			}
			const chain = this.#chainTo(id, parentId, path);
			if (chain === null) {
				return false;
			}
			this.#uiState.expandedCollections[collectionId] = true;
			for (const ancestorId of chain) {
				this.#store.state.expandedDocs[ancestorId] = true;
			}
			const levels = [null, ...chain];
			const rows = [...chain, id];
			const reached = await Promise.all(levels.map((levelId, index) => {
				return this.#reachRow(collectionId, levelId, rows[index]);
			}));
			return reached.every(Boolean);
		}

		// The ancestors of the new parent, root first, the parent last; null when neither knows it whole.
		#chainTo(docId, parentId, path) {
			if (parentId === null) {
				return [];
			}
			const known = this.#store.queries.getAncestorChain?.(docId) ?? null;
			const candidates = [path?.ancestors, known?.complete === true ? known.ancestors : null];
			for (const ancestors of candidates) {
				const ids = (Array.isArray(ancestors) ? ancestors : []).map(ancestor => toNullableInt(ancestor?.id)).filter(ancestorId => ancestorId !== null);
				if (ids.length > 0 && ids[ids.length - 1] === parentId) {
					return ids;
				}
			}
			return null;
		}
		async #reachRow(collectionId, parentId, rowId) {
			await this.#store.actions.ensureChildrenLoaded(collectionId, parentId);
			for (let page = 0;; page++) {
				const present = this.#store.queries.getChildren(collectionId, parentId).some(item => Number(item.id) === rowId);
				if (present) {
					return true;
				}
				if (page >= MAX_REVEAL_PAGES || !this.#store.queries.hasNextChildren(collectionId, parentId)) {
					return false;
				}

				// eslint-disable-next-line no-await-in-loop
				await this.#store.actions.loadDocuments(collectionId, parentId, true);
			}
		}

		// An open branch that was never read would be read after the move and show the article twice, or
		// not at all where it was put; it is read first. A branch of the favorites block opens in its own scope.
		#isExpandedUnloaded(collectionId, parentId, scope = null) {
			if (!Number.isFinite(collectionId) || collectionId <= 0) {
				return false;
			}
			const expanded = parentId === null ? Boolean(this.#uiState?.expandedCollections?.[collectionId]) : Boolean(this.#store.state.expandedDocs?.[parentId]) || this.#isExpandedInScope(parentId, scope);
			return expanded && !this.#store.queries.isBranchLoaded(collectionId, parentId);
		}
		#isExpandedInScope(parentId, scope) {
			if (!scope) {
				return false;
			}
			return this.#store.state.favoritesExpandedDocs?.value?.[scope]?.[parentId] === true;
		}
	}
	function toNullableInt(value) {
		if (value === null || value === undefined || value === '') {
			return null;
		}
		const parsed = Number(value);
		return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
	}

	const OPERATION_TTL_MS = 60 * 1000;
	const OPERATION_LIMIT = 50;
	function randomHex(bytes) {
		const values = new Uint8Array(bytes);
		if (main_core.Type.isFunction(globalThis.crypto?.getRandomValues)) {
			globalThis.crypto.getRandomValues(values);
		} else {
			for (let i = 0; i < bytes; i++) {
				values[i] = Math.floor(Math.random() * 256);
			}
		}
		return [...values].map(value => value.toString(16).padStart(2, '0')).join('');
	}

	// The moves this page asked for. The push describing a move reaches the tab that made it too, and
	// sometimes before the answer to the request: an id known here, pushed back with this user as the
	// initiator, is a move already applied locally. An id is kept while its request waits for the answer
	// and for the lifetime after the answer - the push may come later than the answer.
	class MoveOperationRegistry {
		// Issue or answer time by id; null while the request is still waiting for its answer.
		#issued = new Map();
		#ttlMs;
		#limit;
		#now;
		#currentUserId;
		constructor({
			ttlMs = OPERATION_TTL_MS,
			limit = OPERATION_LIMIT,
			now = () => Date.now(),
			currentUserId = null
		} = {}) {
			this.#ttlMs = ttlMs;
			this.#limit = limit;
			this.#now = now;
			this.#currentUserId = currentUserId;
		}
		issue() {
			this.#forgetExpired();
			const id = randomHex(16);
			this.#issued.set(id, null);
			while (this.#issued.size > this.#limit) {
				this.#issued.delete(this.#issued.keys().next().value);
			}
			return id;
		}

		// The request of the move is answered, either way: the lifetime of the id runs from here.
		settle(id) {
			if (main_core.Type.isStringFilled(id) && this.#issued.has(id)) {
				this.#issued.set(id, this.#now());
			}
		}

		// The request of the move failed: whatever the server did, a push of it is not taken as already applied.
		forget(id) {
			if (main_core.Type.isStringFilled(id)) {
				this.#issued.delete(id);
			}
		}
		has(id) {
			if (!main_core.Type.isStringFilled(id)) {
				return false;
			}
			this.#forgetExpired();
			return this.#issued.has(id);
		}

		// A push of a move of this page: its id and this user as the initiator. Anyone who can read the
		// push of a base sees the id, so the id alone does not make the move ours; a push that does not
		// name its initiator is applied.
		isOwn(id, initiatorUserId) {
			const initiator = Number(initiatorUserId);
			const currentUserId = this.#resolveCurrentUserId();
			return Number.isInteger(initiator) && initiator > 0 && initiator === currentUserId && this.has(id);
		}
		#resolveCurrentUserId() {
			const id = Number(this.#currentUserId ?? main_core.Loc.getMessage('USER_ID'));
			return Number.isInteger(id) && id > 0 ? id : 0;
		}
		#forgetExpired() {
			const now = this.#now();
			for (const [id, settledAt] of this.#issued) {
				if (settledAt !== null && now - settledAt > this.#ttlMs) {
					this.#issued.delete(id);
				}
			}
		}
	}

	// The branch of the favorites block a nested row was picked up in: the key of its top-level row, the base
	// and the root of the branch (null for a base, the article for an article). A drag of the tree has none.

	class DocumentDndService {
		#dragState;
		#store;
		#onFail;
		#uiState;
		#moveUseCase;
		#autoExpandDelayMs;
		#autoExpandTimer = null;
		#autoExpandKey = null;
		#cachedBranchElement = null;
		#cachedRects = null;
		constructor({
			dragState,
			store,
			api,
			onFail,
			uiState,
			moveUseCase = null,
			autoExpandDelayMs = 500
		}) {
			this.#dragState = dragState;
			this.#store = store;
			this.#onFail = onFail;
			this.#uiState = uiState;
			this.#moveUseCase = moveUseCase ?? new DocumentMoveUseCase({
				api,
				store,
				uiState,
				operations: new MoveOperationRegistry()
			});
			this.#autoExpandDelayMs = autoExpandDelayMs;
		}
		startDrag(doc, event, boundary = null) {
			this.#clearAutoExpand();
			this.#invalidateRectCache();
			this.#dragState.docItem = {
				id: Number(doc.id),
				collectionId: Number(doc.collectionId),
				parentId: this.#toNullableInt(doc.parentId),
				title: String(doc.title || ''),
				hasChildren: Boolean(doc.hasChildren),
				position: Number(doc.position || 0),
				boundary: this.#normalizeBoundary(boundary)
			};
			this.#dragState.docTarget = null;
			const transfer = event.dataTransfer;
			if (transfer) {
				transfer.effectAllowed = 'move';
				transfer.setData('text/plain', String(doc.id));
			}
		}
		onBranchDragEnter(payload) {
			if (!this.#dragState.docItem) {
				return;
			}
			if (!this.#acceptsScope(payload.scope)) {
				this.#refuseTarget();
				return;
			}
			payload.nativeEvent.preventDefault();
			this.#cacheBranchRects(payload.branchElement);
		}
		onBranchDragOver(payload) {
			if (!this.#dragState.docItem) {
				return;
			}
			if (!this.#acceptsScope(payload.scope)) {
				this.#refuseTarget();
				return;
			}
			if (this.#cachedBranchElement !== payload.branchElement) {
				this.#cacheBranchRects(payload.branchElement);
			}
			const collectionId = Number(payload.collectionId);
			const parentId = this.#toNullableInt(payload.parentId);
			const target = this.#resolveGapTarget(collectionId, parentId, payload.nativeEvent);
			if (this.#isOutOfBoundary(target)) {
				this.#refuseTarget();
				return;
			}
			payload.nativeEvent.preventDefault();
			if (!target) {
				return;
			}
			const current = this.#dragState.docTarget;
			if (current && Number(current.targetId) === Number(target.targetId) && current.placement === target.placement && Number(current.collectionId) === Number(target.collectionId) && current.parentId === target.parentId) {
				return;
			}
			this.#dragState.docTarget = target;
			if (target.placement === 'inside' && target.targetId !== null) {
				const doc = this.#store.queries.findLoadedDocument(collectionId, target.targetId);
				if (doc) {
					this.#scheduleDocAutoExpand(doc);
				} else {
					this.#clearAutoExpand();
				}
			} else if (target.placement === 'inside' && target.targetId === null) {
				this.#scheduleCollectionAutoExpand(collectionId);
			} else {
				this.#clearAutoExpand();
			}
		}
		async onBranchDrop(payload) {
			if (!this.#dragState.docItem) {
				return;
			}
			if (!this.#acceptsScope(payload.scope)) {
				this.#refuseTarget();
				return;
			}
			payload.nativeEvent.preventDefault();
			payload.nativeEvent.stopPropagation();
			this.#clearAutoExpand();
			const target = this.#dragState.docTarget;
			if (!target) {
				this.clearDrag();
				return;
			}
			await this.#moveDocumentWithTarget(target);
		}
		onViewportDragOver(event) {
			if (!this.#dragState.docItem) {
				return;
			}

			// Here only from outside of its own branch, a foreign one included: its own stops the event.
			if (this.#isBounded()) {
				this.#refuseTarget();
				return;
			}
			if (event.target instanceof HTMLElement && event.target.closest('.tree-branch')) {
				return;
			}
			if (event.target instanceof HTMLElement && event.target.closest('.collection-row')) {
				return;
			}
			event.preventDefault();
			const currentTarget = this.#dragState.docTarget;
			if (!currentTarget) {
				return;
			}
			const collectionId = Number(currentTarget.collectionId);
			const rootDocs = this.#store.queries.getChildren(collectionId, null);
			if (rootDocs.length === 0) {
				return;
			}
			const lastDoc = rootDocs[rootDocs.length - 1];
			const lastDocId = Number(lastDoc.id);
			const newTarget = {
				collectionId,
				parentId: null,
				targetId: lastDocId,
				placement: 'after'
			};
			if (Number(currentTarget.targetId) === lastDocId && currentTarget.placement === 'after' && currentTarget.parentId === null) {
				return;
			}
			this.#dragState.docTarget = newTarget;
			this.#clearAutoExpand();
		}
		async onViewportDrop(event) {
			if (!this.#dragState.docItem) {
				return;
			}
			if (this.#isBounded()) {
				this.#refuseTarget();
				return;
			}
			if (event.target instanceof HTMLElement && event.target.closest('.tree-branch')) {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			this.#clearAutoExpand();
			const target = this.#dragState.docTarget;
			if (!target) {
				this.clearDrag();
				return;
			}
			await this.#moveDocumentWithTarget(target);
		}
		onCollectionDragOver(collection, event) {
			if (!this.#dragState.docItem || !collection) {
				return;
			}
			if (this.#isBounded()) {
				this.#refuseTarget();
				return;
			}
			event.preventDefault();
			const current = this.#dragState.docTarget;
			if (current && current.placement === 'inside' && current.targetId === null && Number(current.collectionId) === Number(collection.id)) {
				return;
			}
			this.#dragState.docTarget = {
				collectionId: Number(collection.id),
				parentId: null,
				targetId: null,
				placement: 'inside'
			};
			this.#scheduleCollectionAutoExpand(Number(collection.id));
		}
		async onCollectionDrop(collection, event) {
			if (!this.#dragState.docItem || !collection) {
				return;
			}
			if (this.#isBounded()) {
				this.#refuseTarget();
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			this.#clearAutoExpand();
			const target = {
				collectionId: Number(collection.id),
				parentId: null,
				targetId: null,
				placement: 'inside'
			};
			await this.#moveDocumentWithTarget(target);
		}
		#isBounded() {
			return Boolean(this.#dragState.docItem?.boundary);
		}

		// The one gate of the drag: a place is taken only by a drag of its scope - a branch of the tree and a drag
		// of the tree have none.
		#acceptsScope(scope) {
			return (this.#dragState.docItem?.boundary?.scope ?? null) === (scope ?? null);
		}

		// Inside the root of a branch of the block is a drop on its top-level row, which is not in the branch.
		#isOutOfBoundary(target) {
			return Boolean(target) && this.#isBounded() && target.placement === 'inside' && target.targetId === null;
		}

		// A refused place takes no drop: the event is not claimed, so the browser shows no drop there.
		#refuseTarget() {
			this.#dragState.docTarget = null;
			this.#clearAutoExpand();
		}
		#normalizeBoundary(boundary) {
			if (!boundary) {
				return null;
			}
			return {
				scope: String(boundary.scope),
				collectionId: Number(boundary.collectionId),
				parentId: this.#toNullableInt(boundary.parentId)
			};
		}
		clearDrag() {
			this.#clearAutoExpand();
			this.#invalidateRectCache();
			this.#dragState.docItem = null;
			this.#dragState.docTarget = null;
		}

		// The branch a bounded drag came from is unmounted with the favorites mode and sends no dragend.
		// A drag of the tree keeps its rows and is not touched.
		resetBoundedDrag() {
			if (!this.#isBounded()) {
				return false;
			}
			this.clearDrag();
			return true;
		}
		async #moveDocumentWithTarget(target) {
			const dragItem = this.#dragState.docItem;
			if (!dragItem) {
				return;
			}
			try {
				await this.moveDocument(dragItem, target);
			} finally {
				this.clearDrag();
			}
		}

		// The move itself, told apart from the gesture that asks for it: the mouse comes here with the
		// row it dragged, the keyboard with the row the focus stands on, and both get the same checks,
		// the same request and the same repair of the state.
		async moveDocument(dragItem, target) {
			if (target.targetId === dragItem.id) {
				return false;
			}
			if (this.#isInvalidDocMoveTarget(dragItem, target)) {
				return false;
			}

			// Read while the row still stands where it was picked up, before anything is awaited: the move is a
			// request away and the branch it lands in may have to be loaded first, and both take frames the row
			// spends where it was.
			const travel = captureRowTravel(dragItem.id);
			const destination = {
				collectionId: target.collectionId,
				parentId: target.placement === 'inside' ? target.targetId : target.parentId,
				placement: target.placement,
				targetId: target.targetId,
				position: this.#resolveDocumentPosition(dragItem, target)
			};
			if (target.scope) {
				destination.scope = target.scope;
			}
			try {
				const result = await this.#moveUseCase.moveTo(dragItem, destination, {
					// After the patch, before the reloads the events of the move set off: what the row has to
					// travel is the distance to where the move itself put it, and what the sections have to move
					// by is what the two branches now hold.
					onApplied: () => {
						travel?.play();
						markSectionMotion(document.querySelector('.sidebar'));
					}
				});
				if (!result.moved) {
					this.#onFail(result.error);
					return false;
				}
			} catch (error) {
				this.#onFail(error);
				return false;
			}
			return true;
		}
		#resolveDocumentPosition(dragItem, target) {
			if (target.placement === 'root' || target.placement === 'inside') {
				return null;
			}
			const siblings = this.#store.queries.getChildren(target.collectionId, target.parentId);
			const siblingIds = siblings.map(item => Number(item.id)).filter(id => id !== dragItem.id);
			const targetIndex = siblingIds.indexOf(target.targetId);
			if (targetIndex < 0) {
				return null;
			}
			const insertIndex = target.placement === 'before' ? targetIndex : targetIndex + 1;
			return insertIndex + 1;
		}
		#cacheBranchRects(branchElement) {
			if (this.#cachedBranchElement === branchElement) {
				return;
			}
			const rows = [...branchElement.querySelectorAll(':scope > li > .tree-row')];
			this.#cachedRects = rows.map(row => {
				const rect = row.getBoundingClientRect();
				return {
					docId: Number(row.dataset.docId),
					top: rect.top,
					bottom: rect.bottom,
					height: rect.height
				};
			});
			this.#cachedBranchElement = branchElement;
		}
		#invalidateRectCache() {
			this.#cachedBranchElement = null;
			this.#cachedRects = null;
		}
		invalidateDragRectCache() {
			this.#invalidateRectCache();
		}
		#resolveGapTarget(collectionId, parentId, event) {
			const rects = this.#cachedRects;
			if (!rects || rects.length === 0) {
				return this.#withDragScope({
					collectionId,
					parentId,
					targetId: null,
					placement: 'inside'
				});
			}
			const result = this.#findGapPlacement(rects, event.clientY);
			return this.#withDragScope({
				collectionId,
				parentId,
				targetId: result.docId,
				placement: result.placement
			});
		}
		#withDragScope(target) {
			const scope = this.#dragScope();
			return scope === null ? target : {
				...target,
				scope
			};
		}
		#dragScope() {
			return this.#dragState.docItem?.boundary?.scope ?? null;
		}

		// A drag of the tree measures with the expansion of the tree, a drag bounded by a branch of the block with
		// the expansion of that branch's scope: the same article may be open in one and closed in the other.
		#isDocExpanded(docId) {
			const scope = this.#dragScope();
			if (scope === null) {
				return Boolean(this.#store.state.expandedDocs[docId]);
			}
			return this.#store.state.favoritesExpandedDocs.value[scope]?.[docId] === true;
		}
		#findGapPlacement(rects, pointerY) {
			for (let i = 0; i < rects.length; i++) {
				const {
					docId,
					top,
					height
				} = rects[i];
				if (pointerY < top + height * 0.25) {
					if (i === 0) {
						return {
							docId,
							placement: 'before'
						};
					}
					return {
						docId: rects[i - 1].docId,
						placement: 'after'
					};
				}
				if (pointerY < top + height * 0.75) {
					return {
						docId,
						placement: 'inside'
					};
				}
				if (this.#isDocExpanded(docId) && pointerY < top + height) {
					return {
						docId,
						placement: 'inside'
					};
				}
				const nextTop = i < rects.length - 1 ? rects[i + 1].top : null;
				if (nextTop === null || pointerY < nextTop) {
					return {
						docId,
						placement: 'after'
					};
				}
			}
			return {
				docId: rects[rects.length - 1].docId,
				placement: 'after'
			};
		}
		#scheduleDocAutoExpand(doc) {
			if (!doc) {
				return;
			}
			const collectionId = Number(doc.collectionId);
			const docId = Number(doc.id);
			if (!Number.isFinite(collectionId) || collectionId <= 0 || !Number.isFinite(docId) || docId <= 0) {
				return;
			}
			if (!doc.hasChildren) {
				this.#clearAutoExpand();
				return;
			}
			if (this.#isDocExpanded(docId)) {
				this.#clearAutoExpand();
				return;
			}
			const scope = this.#dragScope();
			const keyScope = scope === null ? '' : `${scope}/`;
			this.#scheduleAutoExpand(`doc:${keyScope}${collectionId}:${docId}`, async () => {
				const target = this.#dragState.docTarget;
				if (!target || target.placement !== 'inside' || Number(target.collectionId) !== collectionId || Number(target.targetId) !== docId || (target.scope ?? null) !== scope) {
					return;
				}
				if (this.#isDocExpanded(docId)) {
					return;
				}
				if (scope === null) {
					this.#store.state.expandedDocs[docId] = true;
					this.#invalidateRectCache();
					await this.#store.actions.ensureChildrenLoaded(collectionId, docId);
					return;
				}

				// Opened in the block alone: the tree keeps its own expansion of the same article.
				const opening = this.#store.actions.expandFavoriteNested({
					entityType: 'document',
					entityId: docId,
					collectionId,
					expandVia: 'tree',
					scope
				});
				this.#invalidateRectCache();
				await opening;
			});
		}
		#scheduleCollectionAutoExpand(collectionId) {
			if (!Number.isFinite(collectionId) || collectionId <= 0) {
				return;
			}
			if (this.#uiState.expandedCollections[collectionId]) {
				this.#clearAutoExpand();
				return;
			}
			this.#scheduleAutoExpand(`collection:${collectionId}`, async () => {
				const target = this.#dragState.docTarget;
				if (!target || target.placement !== 'inside' || Number(target.collectionId) !== collectionId || !(target.targetId === null || target.targetId === undefined)) {
					return;
				}
				const shouldExpandImmediately = this.#store.queries.isLoadingChildren(collectionId, null) || this.#store.queries.getChildren(collectionId, null).length > 0 || this.#store.queries.hasNextChildren(collectionId, null);
				if (shouldExpandImmediately) {
					this.#uiState.expandedCollections[collectionId] = true;
				}
				await this.#store.actions.ensureChildrenLoaded(collectionId, null);
				const hasChildren = this.#store.queries.getChildren(collectionId, null).length > 0 || this.#store.queries.hasNextChildren(collectionId, null);
				if (!hasChildren) {
					return;
				}
				this.#uiState.expandedCollections[collectionId] = true;
				this.#invalidateRectCache();
			});
		}
		#scheduleAutoExpand(key, callback) {
			if (this.#autoExpandKey === key) {
				return;
			}
			this.#clearAutoExpand();
			this.#autoExpandKey = key;
			this.#autoExpandTimer = setTimeout(() => {
				if (this.#autoExpandKey !== key) {
					return;
				}
				this.#autoExpandTimer = null;
				this.#autoExpandKey = null;
				void callback();
			}, this.#autoExpandDelayMs);
		}
		#clearAutoExpand() {
			if (this.#autoExpandTimer !== null) {
				clearTimeout(this.#autoExpandTimer);
				this.#autoExpandTimer = null;
			}
			this.#autoExpandKey = null;
		}
		#isInvalidDocMoveTarget(dragItem, target) {
			if (!target || target.targetId === null || target.targetId === undefined) {
				return false;
			}
			if (Number(dragItem.id) === Number(target.targetId)) {
				return true;
			}
			if (Number(dragItem.collectionId) !== Number(target.collectionId)) {
				return false;
			}
			let currentId = Number(target.targetId);
			let guard = 0;
			while (currentId > 0 && guard < 200) {
				guard += 1;
				if (currentId === Number(dragItem.id)) {
					return true;
				}
				const loadedDoc = this.#store.queries.findLoadedDocument(target.collectionId, currentId);
				if (!loadedDoc) {
					return false;
				}
				const nextParent = this.#toNullableInt(loadedDoc.parentId);
				if (nextParent === null) {
					return false;
				}
				currentId = Number(nextParent);
			}
			return false;
		}
		#toNullableInt(value) {
			if (value === null || value === undefined || value === '') {
				return null;
			}
			return Number(value);
		}
	}

	// [P3] Manual order of the favorites block, built on the same HTML5 drag events as the knowledge
	// base list. Geometry only: the order itself belongs to the store, which owns the list and answers
	// to the server. Rows are addressed by the id of the favorites row, the same key the
	// server uses in affectedPositions.
	class FavoriteDndService {
		#dragState;
		#store;
		#cachedListElement = null;
		#cachedRects = null;
		#lastScrollTop = 0;
		#committed = false;
		constructor({
			dragState,
			store
		}) {
			this.#dragState = dragState;
			this.#store = store;
		}
		startDrag(row, event) {
			const id = Number(row?.id);
			if (!Number.isInteger(id) || id <= 0) {
				return;
			}
			this.#dragState.favoriteItem = {
				id
			};
			this.#dragState.favoriteTarget = null;
			this.#committed = false;
			this.#invalidateRectCache();
			const transfer = event.dataTransfer;
			if (transfer) {
				transfer.effectAllowed = 'move';
				transfer.setData('text/plain', String(id));
			}
		}
		onListDragOver(event) {
			if (!this.#isOwnDrag()) {
				return;
			}
			const listNode = event.currentTarget;
			if (!(listNode instanceof HTMLElement)) {
				return;
			}
			event.preventDefault();
			if (this.#cachedListElement !== listNode) {
				this.#cacheListRects(listNode);
			}

			// The block scrolls inside itself rather than with the panel, so the cached rects go stale with
			// its own scroll position.
			if (listNode.scrollTop !== this.#lastScrollTop) {
				this.#lastScrollTop = listNode.scrollTop;
				this.#invalidateRectCache();
				this.#cacheListRects(listNode);
			}
			const target = this.#resolveGapTarget(event);
			if (!target) {
				return;
			}
			const current = this.#dragState.favoriteTarget;
			if (current && Number(current.id) === Number(target.id) && current.placement === target.placement) {
				return;
			}
			this.#dragState.favoriteTarget = target;
		}
		onListDrop(event) {
			if (!this.#isOwnDrag()) {
				return;
			}
			event.preventDefault();
			this.#tryCommitAndClear();
		}

		// A drag that ends anywhere but on the block moves nothing: the block is the only surface with a
		// drop target of its own, so there is no place outside it to commit to.
		endDrag() {
			this.clearDrag();
		}
		clearDrag() {
			this.#dragState.favoriteItem = null;
			this.#dragState.favoriteTarget = null;
			this.#invalidateRectCache();
		}
		invalidateDragRectCache() {
			this.#invalidateRectCache();
		}
		#isOwnDrag() {
			return Boolean(this.#dragState.favoriteItem) && !this.#dragState.docItem && !this.#dragState.collectionItem;
		}
		#tryCommitAndClear() {
			if (this.#committed) {
				this.clearDrag();
				return;
			}
			const dragItem = this.#dragState.favoriteItem;
			const target = this.#dragState.favoriteTarget;
			this.clearDrag();
			if (!dragItem || !target || dragItem.id === Number(target.id)) {
				return;
			}
			this.#committed = true;
			void this.#store.actions.moveFavoriteRow(dragItem.id, Number(target.id), target.placement);
		}
		#cacheListRects(listNode) {
			if (this.#cachedListElement === listNode) {
				return;
			}

			// Top-level rows only: the rows of an expanded branch are drawn by the tree and take
			// no part in the order of the block. A row of the block is the only thing .favorite-item ever
			// holds, so this says the same as a child selector without depending on how deep inside the
			// scrolling area the items are wrapped.
			const rowNodes = [...listNode.querySelectorAll('.favorite-item > .favorite-row')];
			this.#cachedRects = rowNodes.map(row => {
				const rect = row.getBoundingClientRect();
				return {
					id: Number(row.dataset.favoriteRowId),
					top: rect.top,
					bottom: rect.bottom,
					height: rect.height
				};
			});
			this.#cachedListElement = listNode;
		}
		#invalidateRectCache() {
			this.#cachedListElement = null;
			this.#cachedRects = null;
		}
		#resolveGapTarget(event) {
			const rects = this.#cachedRects;
			if (!rects || rects.length === 0) {
				return null;
			}
			const pointerY = event.clientY;
			if (pointerY <= rects[0].top) {
				return {
					id: rects[0].id,
					placement: 'before'
				};
			}
			if (pointerY >= rects[rects.length - 1].bottom) {
				return {
					id: rects[rects.length - 1].id,
					placement: 'after'
				};
			}
			for (let i = 0; i < rects.length; i++) {
				const {
					id,
					top,
					height
				} = rects[i];
				const midY = top + height / 2;
				if (pointerY < midY) {
					if (i === 0) {
						return {
							id,
							placement: 'before'
						};
					}
					return {
						id: rects[i - 1].id,
						placement: 'after'
					};
				}
				const nextTop = i < rects.length - 1 ? rects[i + 1].top : null;
				if (nextTop === null || pointerY < nextTop) {
					return {
						id,
						placement: 'after'
					};
				}
			}
			return {
				id: rects[rects.length - 1].id,
				placement: 'after'
			};
		}
	}

	// Isolated from DocumentDndService/CollectionDndService: this drag originates outside the
	// browser (OS file drag), so there is no startDrag on our side and the target shape differs
	// from docTarget/collectionTarget ({ collectionId, parentId } instead of before/after/inside).
	class FileDropService {
		#dragState;
		#store;
		#documentUseCases;
		#onFail;
		constructor({
			dragState,
			store,
			documentUseCases,
			onFail
		}) {
			this.#dragState = dragState;
			this.#store = store;
			this.#documentUseCases = documentUseCases;
			this.#onFail = onFail;
		}
		resolveCollectionTarget(collection) {
			if (collection && Boolean(collection.canEditCollection)) {
				this.#setFileDropTarget(Number(collection.id), null);
				return;
			}
			this.#clearFileDropTarget();
		}
		resolveDocumentTarget(doc) {
			if (doc && this.#canDropOnDocument(doc)) {
				this.#setFileDropTarget(Number(doc.collectionId), Number(doc.id));
				return;
			}
			this.#clearFileDropTarget();
		}

		// dragover fires continuously; only swap the reactive target when its identity actually changes,
		// so the recursive TreeNode subtree doesn't re-render (and findCollection doesn't rerun) per event.
		#setFileDropTarget(collectionId, parentId) {
			const current = this.#dragState.fileDropTarget;
			if (current && Number(current.collectionId) === collectionId && current.parentId === parentId) {
				return;
			}
			this.#dragState.fileDropTarget = {
				collectionId,
				parentId
			};
		}
		#clearFileDropTarget() {
			if (this.#dragState.fileDropTarget !== null) {
				this.#dragState.fileDropTarget = null;
			}
		}
		onSidebarDragEnter(event) {
			this.#trackFileDragIfPresent(event);
		}
		onSidebarDragOver(event) {
			this.#trackFileDragIfPresent(event);
		}
		onSidebarDragLeave(event) {
			const container = event.currentTarget;
			const nextTarget = event.relatedTarget;
			if (container instanceof HTMLElement && nextTarget instanceof Node && container.contains(nextTarget)) {
				// Still inside the sidebar container (moved to a child element) — not a real leave.
				return;
			}
			this.clearFileDrag();
		}
		clearFileDrag() {
			this.#dragState.fileDragItem = false;
			this.#dragState.fileDropTarget = null;
		}
		async handleCollectionDrop(collection, fileList) {
			if (!Boolean(collection?.canEditCollection)) {
				this.clearFileDrag();
				return;
			}
			await this.#handleDrop({
				collectionId: Number(collection.id),
				parentId: null
			}, fileList);
		}
		async handleDocumentDrop(doc, fileList) {
			if (!doc || !this.#canDropOnDocument(doc)) {
				this.clearFileDrag();
				return;
			}
			await this.#handleDrop({
				collectionId: Number(doc.collectionId),
				parentId: Number(doc.id)
			}, fileList);
		}
		async #handleDrop(target, fileList) {
			try {
				const {
					valid,
					skipped,
					overflow
				} = note_core.selectMarkdownFiles(fileList);
				note_core.notifySelection({
					skipped,
					overflow,
					validCount: valid.length
				});
				if (valid.length === 0) {
					return;
				}
				if (valid.length === 1) {
					await this.#handleSingleFile(target, valid[0]);
					return;
				}
				await this.#handleMultipleFiles(target, valid);
			} finally {
				this.clearFileDrag();
			}
		}
		async #handleSingleFile(target, entry) {
			try {
				const text = await entry.file.text();
				await this.#documentUseCases.createDocumentFromMarkdownFile(target.collectionId, target.parentId, entry.title, text, {
					open: true
				});
			} catch (error) {
				this.#onFail(error);
			}
		}
		async #handleMultipleFiles(target, entries) {
			const summary = await note_core.createDocumentsFromMarkdownFiles({
				collectionId: target.collectionId,
				parentId: target.parentId,
				entries,
				onCreated: (dto, entry) => this.#documentUseCases.insertCreatedDocument(dto, {
					collectionId: target.collectionId,
					parentId: target.parentId,
					title: entry.title
				})
			});
			note_core.notifyImportSummary(summary);
		}
		#canDropOnDocument(doc) {
			return Boolean(this.#store.queries.findCollection(Number(doc.collectionId))?.canEditCollection) || Boolean(doc?.canEditCollection);
		}
		#trackFileDragIfPresent(event) {
			if (!event.dataTransfer?.types?.includes('Files')) {
				return;
			}
			event.preventDefault();
			this.#dragState.fileDragItem = true;
		}
	}

	const MAX_BRANCH_LOAD_ITERATIONS = 100;
	class SidebarRouteSyncService {
		#store;
		#router;
		#uiState;
		#messages;
		#emitAction;
		#getRouteDocumentContext;
		#hydrateFromInitialContext;
		#rememberPath;
		#documentRouteName;
		#homeRouteName;
		#sharedRouteName;
		#archiveRouteName;
		#recycleBinRouteName;
		#workspaceRouteName;
		#searchRouteName;
		#treeRouteName;
		// The layer of the search is put by this service only; the panel leaving takes it off only if it is there.
		#publicMode;
		#api;
		#revealRow;
		#openSection;
		constructor({
			store,
			router,
			uiState,
			messages,
			emitAction,
			getRouteDocumentContext = () => null,
			hydrateFromInitialContext = null,
			rememberPath = () => {},
			routeNames = {},
			publicMode = false,
			api = null,
			revealRow = () => {},
			openSection = () => {}
		}) {
			this.#store = store;
			this.#router = router;
			this.#uiState = uiState;
			this.#messages = messages;
			this.#emitAction = emitAction;
			this.#getRouteDocumentContext = getRouteDocumentContext;
			this.#hydrateFromInitialContext = hydrateFromInitialContext ?? (context => store.actions.hydrateFromInitialContext(context));
			this.#rememberPath = rememberPath;
			this.#documentRouteName = routeNames.document || 'document';
			this.#homeRouteName = routeNames.home || 'home';
			this.#sharedRouteName = routeNames.shared || 'shared';
			this.#archiveRouteName = routeNames.archive || 'archive';
			this.#recycleBinRouteName = routeNames.recyclebin || 'recyclebin';
			this.#workspaceRouteName = routeNames.workspace || 'workspace';
			this.#searchRouteName = routeNames.search || 'search';
			this.#treeRouteName = routeNames.tree || 'tree';
			this.#publicMode = Boolean(publicMode);
			this.#api = api;
			this.#revealRow = revealRow;
			this.#openSection = openSection;
		}
		async bootstrap({
			skipInitialCollectionsLoad = false
		} = {}) {
			if (skipInitialCollectionsLoad) {
				this.#subscribeToPullEvents();
				return;
			}
			try {
				await this.#store.actions.loadCollections(false);
			} catch {
				// store already handles load errors
			}
			this.#subscribeToPullEvents();
		}
		#subscribeToPullEvents() {
			const subscribe = this.#store.actions?.subscribeToPullEvents;
			if (typeof subscribe !== 'function') {
				return;
			}
			try {
				subscribe();
			} catch {
				// Pull subscription is best-effort — never break bootstrap.
			}
		}
		destroy() {
			const unsubscribe = this.#store.actions?.unsubscribeFromPullEvents;
			if (typeof unsubscribe !== 'function') {
				return;
			}
			try {
				unsubscribe();
			} catch {
				// Best-effort teardown — never throw on destroy.
			}
		}
		getRouteDocumentId(route = this.#router?.currentRoute?.value) {
			if (!route || route.name !== this.#documentRouteName) {
				return 0;
			}
			const docId = Number(route.params?.id);
			return Number.isInteger(docId) && docId > 0 ? docId : 0;
		}
		async syncFromRouteContext(withCollectionFallback = false, options = {}) {
			const previousRouteName = String(options?.previousRouteName || '');
			const currentRouteName = String(this.#router?.currentRoute?.value?.name || '');
			if (currentRouteName === this.#sharedRouteName) {
				this.#store.actions.setSharedView(true);
				return;
			}
			if (currentRouteName === this.#archiveRouteName) {
				this.#store.actions.setArchiveView(true);
				return;
			}
			if (currentRouteName === this.#recycleBinRouteName) {
				this.#store.actions.setRecycleBinView(true);
				return;
			}
			this.#store.actions.setSharedView(false);
			this.#store.actions.setArchiveView(false);
			this.#store.actions.setRecycleBinView(false);
			if (currentRouteName === this.#searchRouteName) {
				// Search page does not belong to any collection — clear selection so
				// no sidebar item gets highlighted as active.
				this.#store.actions.clearSelection();
				return;
			}
			const syncOwnRoute = {
				[this.#workspaceRouteName]: () => this.#syncWorkspaceRoute(),
				[this.#treeRouteName]: () => this.#syncTreeRoute()
			}[currentRouteName];
			if (syncOwnRoute) {
				await syncOwnRoute();
				return;
			}
			const context = this.#getRouteDocumentContext();
			const status = String(context?.status || 'idle');
			const routeDocId = Number(context?.docId || this.getRouteDocumentId());
			if (status === 'ready' && main_core.Type.isPlainObject(context?.document)) {
				await this.#syncDocumentContext(context);
				return;
			}
			if (status === 'not_found' || status === 'error') {
				await this.#handleInvalidDocumentRoute(status);
				return;
			}
			if (status === 'loading' && Number.isInteger(routeDocId) && routeDocId > 0) {
				return;
			}
			await this.#ensureHomeCollectionSelected(withCollectionFallback, previousRouteName, currentRouteName);
			this.#store.actions.clearDocumentSelection();
		}

		// The bare tree screen is the way back from an article: the selected row and the open branches stay as
		// they were. With `doc` the chain of the article is opened and its row selected and brought into sight.
		async #syncTreeRoute() {
			const docId = this.#treeRouteDocId();
			if (docId === 0) {
				return;
			}
			let path = null;
			try {
				path = (await this.#api?.getDocumentPath(docId)) ?? null;
			} catch {
				// A refusal is handled as a missing document: the screen stays, without the parameter.
			}
			if (this.#treeRouteDocId() !== docId) {
				return;
			}
			const sharedCollectionId = this.#toNullableInt(path?.sharedCollectionId);
			if (sharedCollectionId !== null && sharedCollectionId > 0) {
				// Its base is not in the tree, so the row is the one of the shared section. The row is selected
				// even when its chain cannot be read: the article itself is there.
				await this.#revealSharedDocument(docId, sharedCollectionId, path);
				if (this.#treeRouteDocId() !== docId) {
					return;
				}
				this.#selectTreeRow(docId, 'shared');
				return;
			}
			const collectionId = this.#toNullableInt(path?.collectionId) ?? this.#publicCollectionId();
			const revealed = path !== null && collectionId !== null && collectionId > 0 && (await this.#revealTreeDocument(docId, collectionId, path));
			if (this.#treeRouteDocId() !== docId) {
				return;
			}
			if (!revealed) {
				await this.#dropTreeRouteDoc();
				return;
			}
			this.#selectTreeRow(docId, 'collections');
		}
		#treeRouteDocId() {
			const route = this.#router?.currentRoute?.value;
			if (!route || route.name !== this.#treeRouteName) {
				return 0;
			}
			const docId = Number(route.query?.doc);
			return Number.isInteger(docId) && docId > 0 ? docId : 0;
		}

		// The link names exactly one base, and a path climbed in its tree may not know it yet.
		#publicCollectionId() {
			if (!this.#publicMode) {
				return null;
			}
			return this.#toNullableInt(this.#store.state.collections.value[0]?.id);
		}

		// Every level of the chain is read the way the panel reads it, page after page, until its row stands in it;
		// the branches are opened only when the article itself was reached.
		async #revealTreeDocument(docId, collectionId, path) {
			const chain = (Array.isArray(path.ancestors) ? path.ancestors : []).map(ancestor => this.#toNullableInt(ancestor?.id)).filter(id => id !== null && id > 0);
			const parentId = this.#toNullableInt(path.parentId);
			if ((chain.length > 0 ? chain[chain.length - 1] : null) !== parentId) {
				return false;
			}
			await this.#reachCollection(collectionId);
			await this.#store.actions.selectCollection(collectionId, {
				preserveDocumentSelection: true
			});
			const levels = [null, ...chain];
			const rows = [...chain, docId];
			for (const [index, levelId] of levels.entries()) {
				// eslint-disable-next-line no-await-in-loop
				await this.#ensureDocumentLoaded(collectionId, levelId, rows[index], 0);
				const present = this.#store.queries.getChildren(collectionId, levelId).some(item => Number(item.id) === rows[index]);
				if (!present) {
					return false;
				}
			}
			await this.#openCollectionsSection();
			this.#uiState.expandedCollections[collectionId] = true;
			this.#expandAncestorDocs(collectionId, parentId);
			return true;
		}
		async #openCollectionsSection() {
			if (!this.#uiState.collectionsSectionExpanded) {
				await this.#openSection('collections');
			}
		}

		// The row of a base stands in the list only once the page of bases holding it is read. The page is asked to
		// go on until the base, so a base far down the list takes one read and not one per page before it.
		async #reachCollection(collectionId) {
			const isListed = () => this.#store.state.collections.value.some(item => Number(item?.id) === collectionId);
			for (let page = 0; page < MAX_BRANCH_LOAD_ITERATIONS && !isListed(); page++) {
				if (!this.#store.state.collectionsHasNextPage?.value) {
					return;
				}

				// eslint-disable-next-line no-await-in-loop
				if (!(await this.#store.actions.loadCollections(true, {
					throughId: collectionId
				}))) {
					return;
				}
			}
		}

		// The section draws the granted roots of a base and the branches under them: the chain of the answer is
		// cut at the first ancestor the reader may not see, so its first node is a root of the section.
		async #revealSharedDocument(docId, collectionId, path) {
			const chain = (Array.isArray(path.ancestors) ? path.ancestors : []).map(ancestor => this.#toNullableInt(ancestor?.id)).filter(id => id !== null && id > 0);
			if (!this.#uiState.sharedTreeEnabled || chain.length > 0 && chain[chain.length - 1] !== this.#toNullableInt(path.parentId)) {
				return false;
			}
			if (!this.#store.state.sharedSectionExpanded?.value) {
				await this.#openSection('shared');
			}
			const rows = [...chain, docId];
			if (!(await this.#reachSharedRoot(rows[0]))) {
				return false;
			}
			for (const [index, levelId] of chain.entries()) {
				// eslint-disable-next-line no-await-in-loop
				if (!(await this.#reachSharedRow(collectionId, levelId, rows[index + 1]))) {
					return false;
				}
			}
			for (const ancestorId of chain) {
				this.#store.state.expandedDocs[ancestorId] = true;
			}
			return true;
		}
		async #reachSharedRoot(rowId) {
			await this.#store.actions.ensureSharedLoaded();
			const isPresent = () => this.#store.state.sharedRootDocs.value.some(item => Number(item?.id) === rowId);
			for (let page = 0; page < MAX_BRANCH_LOAD_ITERATIONS; page++) {
				const cursor = this.#store.state.sharedCursor.value;
				if (isPresent() || !this.#store.state.sharedHasNextPage.value) {
					break;
				}

				// eslint-disable-next-line no-await-in-loop
				await this.#store.actions.loadMoreSharedTree();
				if (this.#store.state.sharedCursor.value === cursor) {
					break;
				}
			}
			return isPresent();
		}
		async #reachSharedRow(collectionId, parentId, rowId) {
			const parent = {
				collectionId,
				id: parentId
			};
			await this.#store.actions.prefetchSharedChildren(parent);
			const isPresent = () => this.#store.queries.getSharedChildren(collectionId, parentId).some(item => Number(item?.id) === rowId);
			const readCount = () => this.#store.queries.getSharedChildren(collectionId, parentId).length;
			for (let page = 0; page < MAX_BRANCH_LOAD_ITERATIONS; page++) {
				if (isPresent() || !this.#store.queries.hasNextSharedChildren(collectionId, parentId)) {
					break;
				}

				// A failed read leaves the branch as it was, and the next turn would ask the same page again.
				const before = readCount();
				// eslint-disable-next-line no-await-in-loop
				await this.#store.actions.loadMoreSharedChildren(parent);
				if (readCount() === before) {
					break;
				}
			}
			return isPresent();
		}

		// Brought into sight here and not only by a move of the selection: the row may be the selected one already,
		// and the branches just opened above it are still growing when the selection moves.
		#selectTreeRow(docId, origin) {
			this.#store.actions.selectDocument(docId, {
				origin
			});
			this.#revealRow(docId);
		}
		async #dropTreeRouteDoc() {
			const query = {
				...this.#router.currentRoute.value.query
			};
			delete query.doc;
			await this.#router.replace({
				name: this.#treeRouteName,
				query
			});
		}
		async #syncWorkspaceRoute() {
			const route = this.#router?.currentRoute?.value;
			const collectionId = Number(route?.params?.id);
			if (!Number.isInteger(collectionId) || collectionId <= 0) {
				this.#store.actions.clearSelection();
				return;
			}
			this.#store.actions.clearDocumentSelection();
			const currentSelectedId = Number(this.#store.state.selectedCollectionId.value);
			if (currentSelectedId === collectionId) {
				return;
			}

			// Selected, not expanded: only the chevron expands a base. Opening a document still expands
			// its base (see #syncDocumentContext).
			await this.#store.actions.selectCollection(collectionId);
		}
		async #syncDocumentContext(context) {
			const document = context.document;
			const docId = Number(document?.id);
			if (!Number.isInteger(docId) || docId <= 0) {
				await this.#handleInvalidDocumentRoute();
				return;
			}
			if (document?.sharedAccess === true) {
				// Its base is not in the tree, so the document is highlighted in the shared section.
				this.#store.actions.selectDocument(docId, {
					fallbackOrigin: 'shared'
				});
				this.#emitAction('onOpenDocument', {
					docId,
					collectionId: 0
				});
				return;
			}
			if (document?.isTemplate === true) {
				// A template lives in no base of the tree: nothing there is selected or opened for it.
				this.#store.actions.clearDocumentSelection();
				this.#emitAction('onOpenDocument', {
					docId,
					collectionId: 0
				});
				return;
			}
			if (document?.isTrashed === true) {
				// Trashed orphan documents may have collectionId === 0 (source collection gone).
				// Skip sidebar tree manipulation; editor renders trashed view from openContext.
				this.#store.actions.clearDocumentSelection();
				const rawCollectionId = Number(document?.collectionId);
				const trashedCollectionId = Number.isInteger(rawCollectionId) && rawCollectionId > 0 ? rawCollectionId : 0;
				this.#emitAction('onOpenDocument', {
					docId,
					collectionId: trashedCollectionId
				});
				return;
			}
			const collectionId = Number(document?.collectionId);
			if (!Number.isInteger(collectionId) || collectionId <= 0) {
				await this.#handleInvalidDocumentRoute();
				return;
			}

			// archived/trashed target is hidden from the sidebar tree, so skip expansion/selection for it
			const shouldExpandSidebarTree = !document?.isArchived && !document?.isTrashed;
			if (shouldExpandSidebarTree) {
				// The list of bases is read page by page: a base past the pages read has no row to open the chain in.
				// Reached and its section opened before the selection, so the row is brought into sight once drawn.
				await this.#reachCollection(collectionId);
				await this.#openCollectionsSection();
				if (Number(this.#getRouteDocumentContext()?.docId) !== docId) {
					return;
				}
				this.#uiState.expandedCollections[collectionId] = true;
			}

			// Selected before the open context lands: the context writes the id straight into the state, and
			// a selection made by it would keep the section of the previous one, where the row is not drawn.
			const openContext = main_core.Type.isPlainObject(context.openContext) ? context.openContext : null;
			if (openContext && shouldExpandSidebarTree) {
				this.#store.actions.selectDocument(docId);
			}
			if (openContext && this.#hydrateFromInitialContext(openContext)) {
				this.#emitAction('onOpenDocument', {
					docId,
					collectionId
				});
				return;
			}
			await this.#store.actions.selectCollection(collectionId, {
				preserveDocumentSelection: true
			});
			if (shouldExpandSidebarTree) {
				await this.#ensureDocumentLoaded(collectionId, this.#toNullableInt(document.parentId), docId, 0);
				this.#expandAncestorDocs(collectionId, this.#toNullableInt(document.parentId));
				this.#store.actions.selectDocument(docId);
			}
			this.#emitAction('onOpenDocument', {
				docId,
				collectionId
			});
		}
		async #handleInvalidDocumentRoute(status) {
			// On a phone a failed opening stays on the article with its retry: the page owns that screen.
			if (this.#uiState?.isMobile === true && status === 'error') {
				return;
			}

			// Toast + redirect are owned by pages/document-page.js (single source of truth for unavailable docs).
			// This handler stays as a safety-net to clear sidebar selection and ensure the user leaves the doc route.
			this.#store.actions.clearDocumentSelection();
			if (this.#router.currentRoute.value.name === this.#documentRouteName) {
				await this.#router.replace({
					name: this.#homeRouteName
				});
			}
		}
		async #ensureDocumentLoaded(collectionId, parentId, targetDocId, depth = 0) {
			const normalizedParentId = this.#toNullableInt(parentId);
			const targetId = Number(targetDocId);
			if (depth >= MAX_BRANCH_LOAD_ITERATIONS || !Number.isInteger(targetId) || targetId <= 0) {
				return;
			}
			const hasTargetLoaded = () => this.#store.queries.getChildren(collectionId, normalizedParentId).some(item => Number(item.id) === targetId);
			if (hasTargetLoaded()) {
				return;
			}
			await this.#store.actions.ensureChildrenLoaded(collectionId, normalizedParentId);
			if (hasTargetLoaded()) {
				return;
			}
			if (!this.#store.queries.hasNextChildren(collectionId, normalizedParentId)) {
				return;
			}

			// A failed read leaves the level as it was, and the next turn would ask the same page again.
			const readCount = () => this.#store.queries.getChildren(collectionId, normalizedParentId).length;
			const before = readCount();
			await this.#store.actions.loadDocuments(collectionId, normalizedParentId, true);
			if (hasTargetLoaded() || readCount() === before) {
				return;
			}
			await this.#ensureDocumentLoaded(collectionId, normalizedParentId, targetId, depth + 1);
		}
		async #ensureHomeCollectionSelected(withCollectionFallback, previousRouteName = '', currentRouteName = '') {
			if (!withCollectionFallback || this.#store.state.selectedCollectionId.value || this.#store.state.collections.value.length === 0) {
				return;
			}

			// Only redirect from HOME — other routes (search, etc.) fall through this
			// branch with status='idle' but must keep their URL intact.
			if (currentRouteName !== this.#homeRouteName) {
				return;
			}
			const firstId = Number(this.#store.state.collections.value[0].id);
			if (!Number.isInteger(firstId) || firstId <= 0) {
				return;
			}
			await this.#store.actions.selectCollection(firstId);

			// Loop guard: skip redirect when we just bounced back from workspace/document
			// (via workspace-page onNotFound/onArchived/onDeleted) — keep user on empty HomePage.
			if (previousRouteName === this.#workspaceRouteName || previousRouteName === this.#documentRouteName) {
				return;
			}

			// The route name above is the one this pass started with, and selecting the collection is a
			// round trip: a knowledge base opened, a document opened or a search made while it was in
			// flight would be overridden by the redirect below. Asked again, of the router itself.
			if (this.#router?.currentRoute?.value?.name !== this.#homeRouteName) {
				return;
			}

			// And the list is read again for the same reason: the base picked before the round trip may
			// have been deleted or lost its access meanwhile, and redirecting onto it lands the reader on
			// "no rights or deleted" instead of a knowledge base.
			const stillListed = this.#store.state.collections.value.some(item => Number(item?.id) === firstId);
			if (!stillListed) {
				return;
			}
			await this.#router.replace({
				name: this.#workspaceRouteName,
				params: {
					id: String(firstId)
				}
			});
		}
		#expandAncestorDocs(collectionId, parentId) {
			const visited = new Set();
			const path = [];
			let currentId = parentId;
			while (currentId !== null && currentId > 0 && !visited.has(currentId)) {
				visited.add(currentId);
				this.#store.state.expandedDocs[currentId] = true;
				path.push(currentId);
				const parentDoc = this.#store.queries.findLoadedDocument(collectionId, currentId);
				currentId = this.#toNullableInt(parentDoc?.parentId);
			}
			this.#rememberPath(collectionId, path.reverse());
		}
		#toNullableInt(value) {
			if (value === null || value === undefined || value === '') {
				return null;
			}
			return Number(value);
		}
	}

	// The list each section draws its rows in: the same article may stand in the favorites and in the tree.
	const SECTION_LISTS = {
		favorites: '.favorites-list',
		shared: '.shared-list',
		collections: '.tree-scroll--collections'
	};
	function isBareTree(route, treeRouteName) {
		return route?.name === treeRouteName && !route.query?.q && !route.query?.doc;
	}
	function isTreeView(route, treeRouteName) {
		return route?.name === treeRouteName && !route.query?.q;
	}
	function nextFrame() {
		return new Promise(resolve => {
			requestAnimationFrame(() => resolve());
		});
	}
	function findRow(scroller, key) {
		const list = scroller.querySelector(SECTION_LISTS[key.section] ?? SECTION_LISTS.collections);
		const docId = Number(key.path[key.path.length - 1]);
		if (!list || !Number.isInteger(docId) || docId <= 0) {
			return null;
		}
		return list.querySelector(`[data-tree-row][data-doc-id="${docId}"]`);
	}
	function isInView(scroller, row) {
		const view = scroller.getBoundingClientRect();
		const box = row.getBoundingClientRect();
		return box.top >= view.top && box.bottom <= view.bottom;
	}

	// The tree screen of the phone is hidden, not unmounted, while an article or the findings are shown, and a
	// hidden box loses its scroll offset. The offset of the tree is taken while it is still shown and given back
	// once the bare tree is shown again; the row the article was opened from is kept in sight. The findings keep
	// their own memory (note.app), the article always opens at the top.
	function createTreeScreenMemory({
		router,
		routeNames = {},
		getScroller,
		relayout = () => {}
	}) {
		const treeRouteName = routeNames.tree || 'tree';
		let savedOffset = null;
		let rememberedRow = null;
		// The row pressed on the way out; a leave by any other way (a favorite, the plus) keeps no row.
		let pressedRow = null;
		let generation = 0;
		const restore = async () => {
			const pass = ++generation;
			await ui_vue3.nextTick();
			await nextFrame();
			const scroller = getScroller();
			if (pass !== generation || !scroller || !isBareTree(router.currentRoute?.value, treeRouteName)) {
				return;
			}

			// The offset first: the window of branches decides what to draw by the part of the tree in sight.
			scroller.scrollTop = savedOffset;
			relayout();
			const row = rememberedRow === null ? null : findRow(scroller, rememberedRow);
			if (row && !isInView(scroller, row)) {
				row.scrollIntoView({
					block: 'nearest'
				});
			}
		};
		const removeBefore = router.beforeEach((to, from) => {
			if (isTreeView(from, treeRouteName) && !isTreeView(to, treeRouteName)) {
				const scroller = getScroller();
				if (scroller && scroller.clientHeight > 0) {
					savedOffset = scroller.scrollTop;
					rememberedRow = pressedRow;
				}
			}
			pressedRow = null;
		});
		const removeAfter = router.afterEach((to, from) => {
			if (savedOffset === null || !isBareTree(to, treeRouteName) || isBareTree(from, treeRouteName)) {
				return;
			}
			void restore();
		});
		return {
			rememberRow: key => {
				pressedRow = {
					section: key.section,
					path: [...key.path]
				};
			},
			dispose: () => {
				generation++;
				removeBefore?.();
				removeAfter?.();
			}
		};
	}

	// The record of the open branches, owned by the application root (note.app). The panel never touches the
	// browser storage itself.

	const KIND_COLLECTION = 'c';
	const KIND_DOCUMENT = 'd';
	const KIND_SHARED = 's';
	// What the server takes in one call, for the open nodes and for the branches in hand alike.
	const MAX_BRANCHES = 200;
	// A response puts off what does not fit into its budget; every round takes at least one branch, and the
	// whole record is 200 branches, so the guard is never what stops a healthy restore.
	const MAX_ROUNDS = 20;
	function branchKey(collectionId, parentId) {
		return `${collectionId}:${parentId === null ? 'root' : parentId}`;
	}

	// Opens the branches the reader left open, in one request right after the mount and in one request when a
	// row is opened again, and keeps the record of them up to date on every press.
	class TreeExpansionService {
		#api;
		#store;
		#uiState;
		#record;
		#keepSelectedRowInPlace;
		#isNarrow;
		#layoutWindow;
		// Nodes the reader closed while a batch was on its way: the batch must not open them again.
		#closedWhileReading = new Set();
		#reading = 0;
		#sharedRestored = false;
		#sharedRestore = null;
		// Layouts that hold the selected row in place go one after another: each measures the row on its own.
		#layQueue = Promise.resolve();
		constructor({
			api,
			store,
			uiState,
			record,
			keepSelectedRowInPlace = apply => apply(),
			isNarrow = () => false,
			layoutWindow = () => {}
		}) {
			this.#api = api;
			this.#store = store;
			this.#uiState = uiState;
			this.#record = record;
			this.#keepSelectedRowInPlace = keepSelectedRowInPlace;
			this.#isNarrow = isNarrow;
			this.#layoutWindow = layoutWindow;
		}

		// Once, right after the mount. The path to the open document is in the store by then and is not asked
		// for again; the branches arrive after it and push nothing under the selected row out of place.
		async restore() {
			const {
				sharedOpen,
				items
			} = this.#record.read();
			let shared = null;
			if (sharedOpen && this.#uiState.sharedTreeEnabled && !this.#isNarrow()) {
				if (!this.#store.state.sharedSectionExpanded.value) {
					void this.#store.actions.toggleSharedSection();
				}
				shared = this.restoreShared();
			}
			const collectionIds = items.filter(entry => entry.k === KIND_COLLECTION).map(entry => entry.id);
			const documents = items.filter(entry => entry.k === KIND_DOCUMENT).map(entry => ({
				id: entry.id,
				collectionId: entry.c
			}));
			if (collectionIds.length > 0 || documents.length > 0) {
				await this.#read({
					collectionIds,
					documents,
					loaded: this.#loadedOpenKeys(collectionIds, documents)
				}, true);
			}
			await shared;
		}

		// The open branches of "Shared with me", once a session: when the block opens, after the mount or on the
		// first press, the recorded ones come in one request. Each lands in the store whether or not its row is
		// on screen yet - the section draws a branch from the rows it holds.
		restoreShared() {
			if (this.#sharedRestore !== null) {
				return this.#sharedRestore;
			}
			if (this.#sharedRestored || !this.#uiState.sharedTreeEnabled) {
				return Promise.resolve();
			}
			this.#sharedRestored = true;
			this.#sharedRestore = this.#readShared().catch(() => false).then(read => {
				this.#sharedRestore = null;
				if (!read) {
					// The next opening of the block tries again.
					this.#sharedRestored = false;
				}
			});
			return this.#sharedRestore;
		}
		async #readShared() {
			const documentIds = this.#record.read().items.filter(entry => entry.k === KIND_SHARED).map(entry => entry.id).slice(-MAX_BRANCHES);
			if (documentIds.length === 0) {
				return true;
			}
			let readToken = null;
			return this.#rounds(documentIds, request => {
				readToken = this.#store.queries.sharedReadToken();
				return this.#api.listAccessibleBranches(request);
			}, async response => {
				await this.#lay(() => {
					this.#store.actions.applySharedBranches(response.branches, id => this.#closedWhileReading.has(`${KIND_SHARED}:${id}`), readToken);
				}, true);
				if (response.gone.length > 0) {
					this.#record.forget(response.gone.map(id => ({
						k: KIND_SHARED,
						id
					})));
				}
				const next = response.deferred.map(place => place.parentId).slice(0, MAX_BRANCHES);
				return next.length > 0 ? next : null;
			});
		}

		// A node opened again: the open branches under it that the store no longer holds - a re-read of the
		// base drops what was folded away - come in one request, together with the remembered ones under it.
		// What the store holds is opened in place. Without the record the tree read them branch by branch.
		async ensureOpenBranches(collectionId, parentId = null) {
			const remembered = new Set(this.#record.read().items.filter(entry => entry.k === KIND_DOCUMENT && entry.c === collectionId).map(entry => entry.id));
			const walk = this.#walkOpen(collectionId, parentId, remembered);
			for (const id of walk.openInPlace) {
				this.#store.state.expandedDocs[id] = true;
			}
			this.#layoutWindow();
			if (!walk.missing) {
				return;
			}
			const documents = new Map();
			const add = id => {
				if (!documents.has(id)) {
					documents.set(id, {
						id,
						collectionId
					});
				}
			};
			const loaded = new Set(walk.hydratedKeys);
			if (parentId === null) {
				[...walk.open, ...remembered].forEach(add);
			} else {
				[parentId, ...walk.open, ...remembered].forEach(add);
				const row = this.#store.queries.findLoadedDocument(collectionId, parentId);
				loaded.add(branchKey(collectionId, row?.parentId ?? null));
			}
			const collectionIds = parentId === null ? [collectionId] : [];
			const ownBranchInHand = this.#store.queries.isChildrenHydrated(collectionId, parentId);
			if (!ownBranchInHand) {
				this.#store.actions.setBranchLoading(collectionId, parentId, true);
			}
			let read = false;
			try {
				read = await this.#read({
					collectionIds,
					documents: [...documents.values()].slice(0, MAX_BRANCHES - collectionIds.length),
					loaded: [...loaded].slice(0, MAX_BRANCHES)
				}, false);
			} finally {
				if (!ownBranchInHand) {
					this.#store.actions.setBranchLoading(collectionId, parentId, false);
				}
			}

			// A batch that could not reach the branch (its row is not in hand to anchor it) reads it the old way.
			if (!read || !this.#store.queries.isChildrenHydrated(collectionId, parentId)) {
				await this.#store.actions.ensureChildrenLoaded(collectionId, parentId);
			}
		}

		// Shift with the arrow: the row opened with everything inside it, as far as the cap of the server reaches, in
		// one request. Only the pressed row moves; what opens under it comes in one block, and deeper branches that
		// did not fit stay closed with their arrows. The press itself is recorded by the caller.
		async expandDeep(collectionId, parentId = null) {
			const pressed = parentId === null ? `${KIND_COLLECTION}:${collectionId}` : `${KIND_DOCUMENT}:${parentId}`;
			if (parentId === null) {
				this.#uiState.expandedCollections[collectionId] = true;
			} else {
				this.#store.state.expandedDocs[parentId] = true;
			}
			this.#layoutWindow();
			const ownBranchInHand = this.#store.queries.isChildrenHydrated(collectionId, parentId);
			if (!ownBranchInHand) {
				this.#store.actions.setBranchLoading(collectionId, parentId, true);
			}
			let read = false;
			try {
				read = await this.#rounds({
					collectionId,
					parentId
				}, () => this.#api.listSubtree(collectionId, parentId), async response => {
					// Closed again before the answer came: its rows are taken, nothing under it opens.
					const keptClosed = this.#closedWhileReading.has(pressed);
					// The pressed row has moved already; the rows inside it come with no motion of their own.
					await this.#lay(() => {
						this.#store.actions.applyBranches(response.branches, id => keptClosed || this.#closedWhileReading.has(`${KIND_DOCUMENT}:${id}`));
					}, true);
					if (!keptClosed) {
						this.#rememberOpened(collectionId, response.expanded.filter(id => !this.#closedWhileReading.has(`${KIND_DOCUMENT}:${id}`)));
					}
					return null;
				});
			} finally {
				if (!ownBranchInHand) {
					this.#store.actions.setBranchLoading(collectionId, parentId, false);
				}
			}
			const stillOpen = parentId === null ? this.#uiState.expandedCollections[collectionId] === true : this.#store.state.expandedDocs[parentId] === true;
			if (stillOpen && (!read || !this.#store.queries.isChildrenHydrated(collectionId, parentId))) {
				await this.#store.actions.ensureChildrenLoaded(collectionId, parentId);
			}
		}

		// Shift with the arrow on an open row: the row and everything open inside it close, with no request. What the
		// store holds is found by its rows, what it does not by the parent each record keeps; for a base, every
		// record of it goes. The press itself is recorded by the caller.
		collapseDeep(collectionId, parentId = null) {
			const closed = new Set();
			const visit = parent => {
				for (const child of this.#store.queries.getChildren(collectionId, parent)) {
					const id = Number(child.id);
					if (closed.has(id)) {
						continue;
					}
					closed.add(id);
					visit(id);
				}
			};
			visit(parentId);
			const records = this.#record.read().items.filter(entry => entry.k === KIND_DOCUMENT && entry.c === collectionId);
			if (parentId === null) {
				records.forEach(entry => closed.add(entry.id));
			} else {
				const under = new Set([parentId, ...closed]);
				let grew = true;
				while (grew) {
					grew = false;
					for (const entry of records) {
						if (!under.has(entry.id) && entry.p !== null && under.has(entry.p)) {
							under.add(entry.id);
							closed.add(entry.id);
							grew = true;
						}
					}
				}
			}
			if (parentId === null) {
				this.#uiState.expandedCollections[collectionId] = false;
			} else {
				this.#store.state.expandedDocs[parentId] = false;
			}
			const forgotten = [];
			for (const id of closed) {
				if (this.#store.state.expandedDocs[id] === true) {
					this.#store.state.expandedDocs[id] = false;
				}
				this.#noteClosed(`${KIND_DOCUMENT}:${id}`, false);
				forgotten.push({
					k: KIND_DOCUMENT,
					id
				});
			}
			if (forgotten.length > 0) {
				this.#record.forget(forgotten);
			}
			this.#layoutWindow();
		}
		recordDocument(doc, expanded) {
			this.#recordNode(KIND_DOCUMENT, doc, expanded);
		}
		recordSharedDocument(doc, expanded) {
			this.#recordNode(KIND_SHARED, doc, expanded);
		}
		recordCollection(collectionId, expanded) {
			const id = Number(collectionId);
			this.#noteClosed(`${KIND_COLLECTION}:${id}`, expanded);
			if (expanded) {
				this.#record.remember([{
					k: KIND_COLLECTION,
					c: id,
					id,
					p: null
				}]);
			} else {
				this.#record.forget([{
					k: KIND_COLLECTION,
					id
				}]);
			}
		}
		recordSharedOpen(open) {
			this.#record.setSharedOpen(open);
			if (open) {
				void this.restoreShared();
			}
		}

		// The path to an opened document is opened for the reader and is remembered like any other press.
		rememberPath(collectionId, documentIds) {
			const id = Number(collectionId);
			if (!Number.isInteger(id) || id <= 0) {
				return;
			}
			const entries = [{
				k: KIND_COLLECTION,
				c: id,
				id,
				p: null
			}];
			for (const rawId of documentIds) {
				const documentId = Number(rawId);
				if (!Number.isInteger(documentId) || documentId <= 0) {
					continue;
				}
				const row = this.#store.queries.findLoadedDocument(id, documentId);
				entries.push({
					k: KIND_DOCUMENT,
					c: id,
					id: documentId,
					p: row?.parentId ?? null
				});
			}
			this.#record.remember(entries);
		}

		// One write for every branch a press opened: Shift opens up to 200 documents at once.
		#rememberOpened(collectionId, documentIds) {
			const entries = documentIds.map(id => ({
				k: KIND_DOCUMENT,
				c: collectionId,
				id,
				p: this.#store.queries.findLoadedDocument(collectionId, id)?.parentId ?? null
			}));
			if (entries.length > 0) {
				this.#record.remember(entries);
			}
		}
		#recordNode(kind, doc, expanded) {
			const id = Number(doc?.id);
			if (!Number.isInteger(id) || id <= 0) {
				return;
			}
			this.#noteClosed(`${kind}:${id}`, expanded);
			if (expanded) {
				this.#record.remember([{
					k: kind,
					c: Number(doc.collectionId),
					id,
					p: doc.parentId ?? null
				}]);
			} else {
				this.#record.forget([{
					k: kind,
					id
				}]);
			}
		}
		#noteClosed(key, expanded) {
			if (this.#reading === 0) {
				return;
			}
			if (expanded) {
				this.#closedWhileReading.delete(key);
			} else {
				this.#closedWhileReading.add(key);
			}
		}
		#read(request, holdLayout) {
			return this.#rounds(request, next => this.#api.listBranches(next), async response => {
				await this.#apply(response, holdLayout);
				this.#forgetGone(response);
				return this.#deferredRequest(response.deferred);
			});
		}

		// One request and the rounds its answer puts off. False when the first request failed: the tree stays as
		// it is and the record is not touched.
		async #rounds(request, ask, take) {
			this.#reading++;
			try {
				let next = request;
				for (let round = 0; round < MAX_ROUNDS && next !== null; round++) {
					let response = null;
					try {
						// eslint-disable-next-line no-await-in-loop
						response = await ask(next);
					} catch {
						return round > 0;
					}

					// eslint-disable-next-line no-await-in-loop
					next = await take(response);
				}
				return true;
			} finally {
				this.#reading--;
				if (this.#reading === 0) {
					this.#closedWhileReading.clear();
				}
			}
		}
		async #apply(response, holdLayout) {
			await this.#lay(() => {
				const {
					collectionIds
				} = this.#store.actions.applyBranches(response.branches, id => this.#closedWhileReading.has(`${KIND_DOCUMENT}:${id}`));
				for (const id of collectionIds) {
					if (!this.#closedWhileReading.has(`${KIND_COLLECTION}:${id}`)) {
						this.#uiState.expandedCollections[id] = true;
					}
				}
			}, holdLayout);
		}
		async #lay(lay, holdLayout) {
			const apply = () => {
				lay();
				this.#layoutWindow();
			};
			if (!holdLayout) {
				apply();
				return;
			}

			// Dozens of branches at once: no motion per branch, and the selected row stays where it stands.
			const run = this.#layQueue.then(() => this.#keepSelectedRowInPlace(async () => {
				this.#uiState.motionSuspended = true;
				try {
					apply();
					await ui_vue3.nextTick();
				} finally {
					this.#uiState.motionSuspended = false;
				}
			}));
			this.#layQueue = run.catch(() => {});
			await run;
		}
		#forgetGone(response) {
			const entries = [...response.gone.map(id => ({
				k: KIND_DOCUMENT,
				id
			})), ...response.goneCollections.map(id => ({
				k: KIND_COLLECTION,
				id
			}))];
			if (entries.length > 0) {
				this.#record.forget(entries);
			}
		}

		// The branches put off are asked for again, with the branches they hang in passed as already in hand:
		// that is how the server knows their parents are open.
		#deferredRequest(deferred) {
			if (!Array.isArray(deferred) || deferred.length === 0) {
				return null;
			}
			const collectionIds = [];
			const documents = [];
			const loaded = new Set();
			for (const {
				collectionId,
				parentId
			} of deferred) {
				if (parentId === null) {
					collectionIds.push(collectionId);
					continue;
				}
				documents.push({
					id: parentId,
					collectionId
				});
				const row = this.#store.queries.findLoadedDocument(collectionId, parentId);
				if (row) {
					loaded.add(branchKey(collectionId, row.parentId ?? null));
				}
			}
			return {
				collectionIds: collectionIds.slice(0, MAX_BRANCHES),
				documents: documents.slice(0, MAX_BRANCHES - Math.min(collectionIds.length, MAX_BRANCHES)),
				loaded: [...loaded].slice(0, MAX_BRANCHES)
			};
		}

		// Branches in hand that hang under an open node: passed so they are not read again.
		#loadedOpenKeys(collectionIds, documents) {
			const openBases = new Set(collectionIds);
			Object.keys(this.#uiState.expandedCollections).filter(id => this.#uiState.expandedCollections[id]).forEach(id => openBases.add(Number(id)));
			const openDocuments = new Set(documents.map(document => document.id));
			return this.#store.queries.hydratedBranchKeys().filter(key => {
				const [collectionId, parent] = key.split(':');
				if (parent === 'root') {
					return openBases.has(Number(collectionId));
				}
				return openDocuments.has(Number(parent)) || this.#store.state.expandedDocs[Number(parent)] === true;
			}).slice(0, MAX_BRANCHES);
		}

		// What under the node is open - by its flag or by the record - and whether the store holds all of it.
		#walkOpen(collectionId, parentId, remembered) {
			const result = {
				missing: false,
				open: [],
				openInPlace: [],
				hydratedKeys: []
			};
			const visited = new Set();
			const visit = parent => {
				if (!this.#store.queries.isChildrenHydrated(collectionId, parent)) {
					result.missing = true;
					return;
				}
				result.hydratedKeys.push(branchKey(collectionId, parent));
				for (const child of this.#store.queries.getChildren(collectionId, parent)) {
					const id = Number(child.id);
					const flagged = this.#store.state.expandedDocs[id] === true;
					if (visited.has(id) || !child.hasChildren || !flagged && !remembered.has(id)) {
						continue;
					}
					visited.add(id);
					result.open.push(id);
					if (!flagged && this.#store.queries.isChildrenHydrated(collectionId, id)) {
						result.openInPlace.push(id);
					}
					visit(id);
				}
			};
			visit(parentId);
			return result;
		}
	}

	/**
	 * The steps that take the tree back to where it was before the action, in the order to run them. The
	 * nested articles left behind return under the article, each to the end, in their former order.
	 */
	function buildUndoPlan(action) {
		switch (action?.type) {
			case 'rename':
				return [{
					op: 'rename',
					documentId: action.documentId,
					collectionId: action.collectionId,
					title: action.title
				}];
			case 'favorite':
			case 'notify':
				return [{
					op: 'toggle',
					revert: action.revert
				}];
			case 'move':
				return [moveBack(action), ...childrenBack(action)];
			case 'archive':
				return [{
					op: 'restoreArchived',
					documentId: action.documentId,
					withNested: action.withNested
				}, ...placeBack(action)];
			case 'delete':
				return [{
					op: 'findRecycled',
					documentId: action.documentId,
					collectionId: action.collectionId
				}, {
					op: 'restoreRecycled',
					documentId: action.documentId,
					withNested: action.withNested
				}, ...placeBack(action)];
			default:
				return [];
		}
	}

	/**
	 * The article to hand to the move: the row of the store once the branch is read again, else the
	 * snapshot of the record - where the article or the nested one is after the action.
	 */
	function docForMove(action, queries, id) {
		const isMain = Number(id) === action.documentId;
		const collectionId = isMain && action.type === 'move' ? action.after.collectionId : action.collectionId;
		const stored = queries?.findLoadedDocument?.(collectionId, Number(id)) ?? null;
		if (stored) {
			return stored;
		}
		if (isMain) {
			return {
				id: action.documentId,
				collectionId,
				parentId: action.type === 'move' ? toNullableId(action.after.parentId) : action.parentId,
				title: action.title,
				hasChildren: action.hasChildren
			};
		}
		const child = (action.liftedChildren ?? []).find(item => Number(item.id) === Number(id));
		return {
			id: Number(id),
			collectionId: action.collectionId,
			// A nested article left behind rises to the place its parent had.
			parentId: action.parentId,
			title: String(child?.title ?? ''),
			hasChildren: Boolean(child?.hasChildren)
		};
	}

	/**
	 * Whether the tree still shows what the action left: nothing has changed the article since. A nested
	 * article left behind but not known in full cannot be brought back, so such an action is not undone.
	 * Neither is one that took the article from a level the store did not hold: its place there is not known,
	 * and the server would put it back at the end of the level.
	 */
	function isUndoable(action, queries) {
		if (!action) {
			return false;
		}
		if (action.withNested === false && action.hasChildren && action.liftedChildren === null) {
			return false;
		}
		const stored = queries?.findLoadedDocumentAnywhere?.(action.documentId) ?? null;
		switch (action.type) {
			case 'rename':
				return stored === null || String(stored.title ?? '') === String(action.after.title ?? '');
			case 'favorite':
			case 'notify':
				return main_core.Type.isFunction(action.revert);
			case 'move':
				return action.position !== null && (stored === null || Number(stored.collectionId) === Number(action.after.collectionId) && toNullableId(stored.parentId) === toNullableId(action.after.parentId));
			case 'archive':
			case 'delete':
				return action.position !== null && stored === null;
			default:
				return false;
		}
	}

	/**
	 * Whether the nested articles left behind are still where the server lifted them: the former parent of
	 * the article in its former base. One the store does not hold is taken to be there.
	 */
	function liftedChildrenInPlace(action, queries) {
		if (action.withNested !== false) {
			return true;
		}
		return (action.liftedChildren ?? []).every(child => {
			const stored = queries?.findLoadedDocumentAnywhere?.(Number(child.id)) ?? null;
			return stored === null || Number(stored.collectionId) === action.collectionId && toNullableId(stored.parentId) === action.parentId;
		});
	}
	function moveBack(action) {
		return {
			op: 'move',
			documentId: action.documentId,
			to: {
				collectionId: action.collectionId,
				parentId: action.parentId,
				position: action.position
			}
		};
	}
	function childrenBack(action) {
		if (action.withNested !== false) {
			return [];
		}
		return (action.liftedChildren ?? []).map(child => ({
			op: 'move',
			documentId: Number(child.id),
			to: {
				collectionId: action.collectionId,
				parentId: action.documentId,
				position: null
			}
		}));
	}

	// A restored article is read again under its parent and put back to its place among the neighbours.
	function placeBack(action) {
		return [{
			op: 'reload',
			collectionId: action.collectionId,
			parentId: action.parentId
		}, moveBack(action), ...childrenBack(action)];
	}

	// The pages of the roots of the bin read at most while looking for the entry of a deleted article:
	// fresh deletions of others in the same base may come before it.
	const RECYCLE_LOOKUP_MAX_PAGES = 3;
	// The nested articles left behind are read in one page; a longer list is not undone.
	const CHILDREN_PAGE_SIZE = 50;
	/**
	 * "Undo" of the last action of the tree with the calls the sidebar already has. One undo per record:
	 * the record is taken before the first step, so a second press or a late clear finds nothing.
	 */
	class LastActionService {
		#api;
		#store;
		#record;
		#documentUseCases;
		#moveUseCase;
		#notifyError;
		#announce;
		#onCommit;
		constructor({
			api,
			store,
			record = null,
			documentUseCases,
			moveUseCase,
			notifyError,
			announce = message => ui_a11y.LiveAnnouncer.announce(message, 'polite'),
			onCommit = null
		}) {
			this.#api = api;
			this.#store = store;
			this.#record = record ?? createLastActionRecord();
			this.#documentUseCases = documentUseCases;
			this.#moveUseCase = moveUseCase;
			this.#notifyError = notifyError;
			this.#announce = announce;
			this.#onCommit = onCommit;
		}
		begin(type, doc) {
			const recorder = this.#record.begin(type, doc);
			return {
				capture: extra => recorder.capture(extra),
				commit: after => {
					const action = recorder.commit(after);
					if (action !== null && main_core.Type.isFunction(this.#onCommit)) {
						this.#onCommit(action);
					}
					return action;
				},
				discard: () => recorder.discard()
			};
		}
		current() {
			return this.#record.current();
		}
		clear(token) {
			this.#record.clear(token);
		}

		/**
		 * The nested articles that rise to the place of the article when it goes without them, in their
		 * order: from the store when the branch is loaded whole, else one page from the server. Null when they
		 * are not known in full; the action is then not undone.
		 */
		async prepareChildren(doc, withNested, recorder = null) {
			const children = withNested === false && doc?.hasChildren === true ? await this.#readChildren(doc) : null;
			recorder?.capture({
				liftedChildren: children
			});
			return children;
		}
		async undo(token) {
			const action = this.#record.take(token);
			if (action === null) {
				return 'stale';
			}
			try {
				if (!isUndoable(action, this.#store.queries) || !liftedChildrenInPlace(action, this.#store.queries)) {
					throw new Error('The tree changed since the action');
				}
				const context = {
					recycleBinEntryId: 0
				};
				for (const step of buildUndoPlan(action)) {
					// eslint-disable-next-line no-await-in-loop
					await this.#runStep(step, action, context);
				}
				this.#forgetOwnBranch(action);
				this.#announceUndone();
				return 'done';
			} catch {
				this.#notifyError(main_core.Loc.getMessage('NOTE_SIDEBAR_UNDO_FAILED') ?? '');
				await this.#reloadBothParents(action);
				return 'failed';
			}
		}

		// The row coming back is seen, not heard: a reader of the screen is told the toast acted.
		#announceUndone() {
			const message = String(main_core.Loc.getMessage('NOTE_SIDEBAR_UNDO_DONE_ARIA') ?? '');
			if (message !== '') {
				this.#announce(message);
			}
		}

		// The restored article got its nested articles back on the server: its branch is read on the next expand.
		#forgetOwnBranch(action) {
			if (action.type === 'archive' || action.type === 'delete') {
				this.#store.actions.invalidateBranch(action.collectionId, action.documentId);
			}
		}
		async #readChildren(doc) {
			const collectionId = Number(doc.collectionId);
			const id = Number(doc.id);
			const queries = this.#store.queries;
			if (queries.isChildrenHydrated?.(collectionId, id) && !queries.hasNextChildren?.(collectionId, id)) {
				return queries.getChildren(collectionId, id).map(child => toLiftedChild(child));
			}
			try {
				const page = await this.#api.listDocumentsByParent(collectionId, id, {
					limit: CHILDREN_PAGE_SIZE,
					fallbackToTree: false
				});
				return page.hasNextPage ? null : page.items.map(child => toLiftedChild(child));
			} catch {
				return null;
			}
		}
		async #runStep(step, action, context) {
			switch (step.op) {
				case 'rename':
					ensure(await this.#documentUseCases.confirmRenameDocument(step.documentId, step.title, step.collectionId, {
						silent: true
					}));
					break;
				case 'toggle':
					ensure((await step.revert()) !== false);
					break;
				case 'move':
					{
						const doc = docForMove(action, this.#store.queries, step.documentId);
						const result = await this.#moveUseCase.moveTo(doc, {
							...step.to,
							placement: 'inside',
							targetId: null
						});
						ensure(result?.moved === true);
						break;
					}
				case 'restoreArchived':
					{
						const result = await this.#api.restoreArchivedDocuments([step.documentId], step.withNested);
						ensure(result.processedCount > 0);
						break;
					}
				case 'findRecycled':
					context.recycleBinEntryId = await this.#findRecycleBinEntry(step.collectionId, step.documentId);
					break;
				case 'restoreRecycled':
					{
						const result = await this.#api.restoreRecycledDocuments([context.recycleBinEntryId], step.withNested);
						ensure(result.processedCount > 0);
						break;
					}
				case 'reload':
					await this.#reload(step.collectionId, step.parentId);
					break;
				default:
					throw new Error(`Unknown step ${step.op}`);
			}
		}
		async #findRecycleBinEntry(collectionId, documentId) {
			let cursor = null;
			for (let page = 0; page < RECYCLE_LOOKUP_MAX_PAGES; page++) {
				// eslint-disable-next-line no-await-in-loop
				const result = await this.#api.listRecycleBinRoots({
					collectionId,
					cursor
				});
				const entry = result.items.find(item => item.documentId === documentId);
				if (entry) {
					ensure(entry.canRestore === true && entry.recycleBinEntryId > 0);
					return entry.recycleBinEntryId;
				}
				if (result.nextCursor === null) {
					break;
				}
				cursor = result.nextCursor;
			}
			throw new Error('No entry of the article in the bin');
		}
		async #reload(collectionId, parentId) {
			this.#store.actions.invalidateBranch(collectionId, parentId);
			await this.#store.actions.loadDocuments(collectionId, parentId);
		}

		// After a failed undo the tree shows what the server has, where the article was and where it went.
		async #reloadBothParents(action) {
			const places = new Map();
			places.set(`${action.collectionId}:${action.parentId}`, [action.collectionId, action.parentId]);
			const after = [Number(action.after.collectionId), action.after.parentId ?? null];
			places.set(`${after[0]}:${after[1]}`, after);
			for (const [collectionId, parentId] of places.values()) {
				try {
					// eslint-disable-next-line no-await-in-loop
					await this.#reload(collectionId, parentId);
				} catch {
					// The tree is read again with the next refresh.
				}
			}
		}
	}
	function ensure(condition) {
		if (!condition) {
			throw new Error('The step of the undo was refused');
		}
	}
	function toLiftedChild(child) {
		return {
			id: Number(child.id),
			title: String(child.title ?? ''),
			hasChildren: Boolean(child.hasChildren)
		};
	}

	class CollectionUseCases {
		#api;
		#dialog;
		#store;
		#uiState;
		#messages;
		#onFail;
		#notifyError;
		#emitAction;
		#isDragging;
		#router;
		#homeRouteName;
		#documentRouteName;
		#workspaceRouteName;
		#getRouteDocumentContext;
		#saveSidebarState;
		#prefetchTimer = null;
		#emojiSeries = new Map();
		#handleExternalCollectionRenamed = null;
		#treeExpansion;
		constructor({
			api,
			dialog,
			store,
			uiState,
			messages,
			onFail,
			notify = content => note_ui_notify.notifyError({
				content,
				position: 'top-right'
			}),
			emitAction,
			isDragging = () => false,
			router = null,
			routeNames = {},
			getRouteDocumentContext,
			saveSidebarState = () => {},
			// The record of the open branches; absent with the feature off.
			treeExpansion = null
		}) {
			this.#treeExpansion = treeExpansion;
			this.#api = api;
			this.#dialog = dialog;
			this.#store = store;
			this.#uiState = uiState;
			this.#messages = messages;
			this.#onFail = onFail;
			this.#notifyError = notify;
			this.#emitAction = emitAction;
			this.#isDragging = isDragging;
			this.#router = router;
			this.#homeRouteName = routeNames.home || 'home';
			this.#documentRouteName = routeNames.document || 'document';
			this.#workspaceRouteName = routeNames.workspace || 'workspace';
			this.#getRouteDocumentContext = getRouteDocumentContext || (() => null);
			this.#saveSidebarState = saveSidebarState;
			this.#handleExternalCollectionRenamed = event => {
				const {
					id,
					name
				} = event.getData();
				const collectionId = Number(id);
				if (!Number.isInteger(collectionId) || collectionId <= 0) {
					return;
				}
				this.#store.actions.updateCollectionLocal(collectionId, {
					name: String(name || '')
				});
			};
			main_core_events.EventEmitter.subscribe(NoteEvent.COLLECTION_RENAMED, this.#handleExternalCollectionRenamed);
		}

		// Undoes what the constructor subscribed. See DocumentUseCases::destroy for why a global subscription
		// left behind is not merely untidy.
		destroy() {
			if (this.#handleExternalCollectionRenamed !== null) {
				main_core_events.EventEmitter.unsubscribe(NoteEvent.COLLECTION_RENAMED, this.#handleExternalCollectionRenamed);
				this.#handleExternalCollectionRenamed = null;
			}
		}
		isCollectionExpanded(collectionId) {
			return Boolean(this.#uiState.expandedCollections[Number(collectionId)]);
		}
		canCreateCollections() {
			return Boolean(this.#store.state.globalPermissions.canEditCollections);
		}
		canEditCollection(collection) {
			return Boolean(collection?.canEditCollection);
		}
		canManageCollectionPermissions(collection) {
			return Boolean(collection?.canManagePermissions);
		}
		async openCollection(collection, origin = 'collections') {
			await this.#store.actions.selectCollection(collection.id, {
				origin
			});
			this.#emitAction('onOpenCollection', {
				collectionId: Number(collection.id)
			});
		}
		prefetchCollectionChildren(collection) {
			clearTimeout(this.#prefetchTimer);
			if (!collection || this.#isDragging()) {
				return;
			}
			const collectionId = Number(collection.id);
			this.#prefetchTimer = setTimeout(() => {
				this.#store.actions.prefetchChildren(collectionId, null);
			}, 300);
		}

		// `deep` - Shift with the arrow: the base opens or closes with everything inside it.
		async toggleCollectionExpanded(collection, {
			deep = false
		} = {}) {
			const id = Number(collection.id);
			const nextValue = !this.isCollectionExpanded(id);
			if (deep && this.#treeExpansion) {
				this.#treeExpansion.recordCollection(id, nextValue);
				if (nextValue) {
					await this.#treeExpansion.expandDeep(id, null);
				} else {
					this.#treeExpansion.collapseDeep(id, null);
				}
				return;
			}
			this.#uiState.expandedCollections[id] = nextValue;
			this.#treeExpansion?.recordCollection(id, nextValue);
			if (nextValue && this.#treeExpansion) {
				await this.#treeExpansion.ensureOpenBranches(id, null);
			} else if (nextValue) {
				await this.#store.actions.ensureChildrenLoaded(id, null);
			}
			// Closing a base keeps the expanded state inside it, see toggleDocExpanded.
		}
		toggleCollectionsSection() {
			this.#uiState.collectionsSectionExpanded = !this.#uiState.collectionsSectionExpanded;
		}
		async loadMoreCollections() {
			if (this.#store.state.collectionsLoading.value || !this.#store.state.collectionsHasNextPage.value) {
				return;
			}
			await this.#store.actions.loadCollections(true);
		}
		async refreshCollections() {
			await this.#store.actions.loadCollections(false);
		}
		createCollection() {
			if (!this.canCreateCollections()) {
				return;
			}
			void note_permissions.App.openCollectionCreatePopup({
				onCreated: collection => this.#onCollectionCreated(collection)
			});
		}
		async #onCollectionCreated(collection) {
			const id = Number(collection?.id);
			if (!Number.isInteger(id) || id <= 0) {
				return;
			}
			const name = String(collection?.name || '');
			const maxPosition = this.#store.state.collections.value.reduce((max, item) => Math.max(max, Number(item?.position || 0)), 0);
			this.#store.actions.insertCollectionLocal({
				id,
				name,
				position: Number(collection?.position || maxPosition + 1),
				canEditCollection: true,
				canManagePermissions: true
			});
			main_core_events.EventEmitter.emit(NoteEvent.COLLECTION_RENAMED, new main_core_events.BaseEvent({
				data: {
					id,
					name
				}
			}));

			// A base created into a closed block opens it, and that is a state to remember like any other:
			// left unsaved, the block would close itself again on the next load.
			this.#uiState.collectionsSectionExpanded = true;
			this.#saveSidebarState();
			this.#uiState.expandedCollections[id] = true;
			await this.openCollection({
				id,
				name
			});
			if (this.#router && this.#workspaceRouteName) {
				await this.#router.push({
					name: this.#workspaceRouteName,
					params: {
						id
					}
				});
			}
		}
		renameCollection(collection) {
			if (!this.canEditCollection(collection)) {
				return;
			}
			this.#uiState.renamingCollectionId = Number(collection.id);
		}
		async confirmRenameCollection(collectionId, newName) {
			this.#uiState.renamingCollectionId = null;
			if (!newName) {
				return;
			}
			const id = Number(collectionId);
			const current = this.#store.queries.findCollection(id);
			const previousName = current ? String(current.name ?? '') : null;
			if (previousName === newName) {
				return;
			}
			this.#store.actions.updateCollectionLocal(id, {
				name: newName
			});
			try {
				await this.#api.updateCollection(id, newName);
				main_core_events.EventEmitter.emit(NoteEvent.COLLECTION_RENAMED, new main_core_events.BaseEvent({
					data: {
						id,
						name: newName
					}
				}));
			} catch (error) {
				if (previousName !== null) {
					this.#store.actions.updateCollectionLocal(id, {
						name: previousName
					});
				}
				this.#onFail(error);
			}
		}

		// The choice shows at once; one request per base is in flight, a choice made meanwhile waits as the next one.
		setCollectionEmoji(collectionId, emoji) {
			const id = Number(collectionId);
			if (!Number.isInteger(id) || id <= 0) {
				return Promise.resolve(false);
			}
			const shown = emoji ?? null;
			const series = this.#emojiSeries.get(id);
			const before = this.#store.queries.findCollection(id)?.emoji ?? null;
			this.#store.actions.updateCollectionLocal(id, {
				emoji: shown
			});
			if (series) {
				// The store moves away from our last guess only by a push; that is the value to go back to.
				if (before !== series.shown) {
					series.confirmed = before;
				}
				series.shown = shown;
				series.next?.resolve(true);
				return new Promise(resolve => {
					series.next = {
						emoji: shown,
						resolve
					};
				});
			}
			const opened = {
				confirmed: before,
				shown,
				next: null
			};
			this.#emojiSeries.set(id, opened);
			return this.#runCollectionEmojiSeries(id, shown);
		}
		async #runCollectionEmojiSeries(id, first) {
			const series = this.#emojiSeries.get(id);
			let request = first;
			let ok = true;
			let superseded = false;
			let resolveCurrent = null;
			for (;;) {
				try {
					// Requests of a base go one by one, so the server applies them in the order of the choices.
					// eslint-disable-next-line no-await-in-loop
					const answer = await this.#api.setCollectionEmoji(id, request);
					series.confirmed = answer?.emoji ?? null;
					ok = true;
				} catch {
					ok = false;
				}
				const next = series.next;
				if (!next) {
					break;
				}
				series.next = null;
				resolveCurrent?.(true);
				resolveCurrent = next.resolve;
				superseded = true;
				request = next.emoji;
			}
			this.#emojiSeries.delete(id);
			if (ok) {
				this.#store.actions.updateCollectionLocal(id, {
					emoji: series.confirmed
				});
			} else {
				// The picker phrase is loaded with the picker; the generic one covers a page without it.
				this.#notifyError(main_core.Loc.getMessage('NOTE_EMOJI_SAVE_ERROR') || this.#messages?.errorGeneric || '');

				// A push that landed during the series is newer than our guess: it stays.
				if ((this.#store.queries.findCollection(id)?.emoji ?? null) === series.shown) {
					this.#store.actions.updateCollectionLocal(id, {
						emoji: series.confirmed
					});
				}
			}
			resolveCurrent?.(ok);
			return superseded ? true : ok;
		}
		cancelRenameCollection() {
			this.#uiState.renamingCollectionId = null;
		}
		#isRouteDocumentInCollection(collectionId) {
			const normalizedCollectionId = Number(collectionId);
			if (!Number.isInteger(normalizedCollectionId) || normalizedCollectionId <= 0) {
				return false;
			}
			const route = this.#router?.currentRoute?.value;
			if (!route || route.name !== this.#documentRouteName) {
				return false;
			}
			const routeDoc = this.#getRouteDocumentContext()?.document ?? null;
			if (routeDoc && Number(routeDoc.collectionId) === normalizedCollectionId) {
				return true;
			}
			if (routeDoc) {
				return false;
			}
			const routeDocId = Number(route.params?.id);
			if (!Number.isInteger(routeDocId) || routeDocId <= 0) {
				return false;
			}
			return Boolean(this.#store.queries.findLoadedDocument(normalizedCollectionId, routeDocId));
		}
		#getFirstCollectionId(excludedCollectionId) {
			const collection = this.#store.state.collections.value.find(item => {
				const collectionId = Number(item?.id);
				return Number.isInteger(collectionId) && collectionId > 0 && collectionId !== excludedCollectionId;
			});
			const collectionId = Number(collection?.id);
			return Number.isInteger(collectionId) && collectionId > 0 ? collectionId : null;
		}
		#isSameCollectionCursor(left, right) {
			if (left === null || right === null) {
				return left === right;
			}
			return Number(left?.position) === Number(right?.position) && Number(left?.id) === Number(right?.id);
		}
		async #resolveNextCollectionId(excludedCollectionId) {
			let nextCollectionId = this.#getFirstCollectionId(excludedCollectionId);
			let retried = false;
			while (nextCollectionId === null && this.#store.state.collectionsHasNextPage.value) {
				const previousCursor = this.#store.state.collectionsCursor.value;
				let loaded = false;
				try {
					loaded = await this.#store.actions.loadCollections(true);
				} catch {
					loaded = false;
				}
				if (!loaded) {
					if (retried) {
						return {
							collectionId: null,
							loadFailed: true
						};
					}
					retried = true;
					try {
						loaded = await this.#store.actions.loadCollections(false);
					} catch {
						loaded = false;
					}
					if (!loaded) {
						return {
							collectionId: null,
							loadFailed: true
						};
					}
					nextCollectionId = this.#getFirstCollectionId(excludedCollectionId);
					continue;
				}
				nextCollectionId = this.#getFirstCollectionId(excludedCollectionId);
				if (nextCollectionId === null && this.#store.state.collectionsHasNextPage.value && this.#isSameCollectionCursor(previousCursor, this.#store.state.collectionsCursor.value)) {
					return {
						collectionId: null,
						loadFailed: false
					};
				}
			}
			return {
				collectionId: nextCollectionId,
				loadFailed: false
			};
		}
		#emitCollectionDeletionStatus(collectionId, status) {
			main_core_events.EventEmitter.emit(NoteEvent.COLLECTION_DELETION_STARTED, new main_core_events.BaseEvent({
				data: {
					collectionId,
					status
				}
			}));
		}

		// The page of the base, or an article of it, is what an archive or a deletion takes away from under
		// the reader: any other page stays where it is.
		#isRouteInCollection(collectionId) {
			const route = this.#router?.currentRoute?.value;
			if (route?.name === this.#workspaceRouteName && Number(route.params?.id) === collectionId) {
				return true;
			}
			return this.#isRouteDocumentInCollection(collectionId);
		}

		// What may be done to the base and to the articles of it is no longer what the favorites rows say.
		#forgetCollectionRights(collectionId) {
			this.#store.actions.suspendRowRights?.([collectionId]);
			this.#store.actions.invalidateFavorites?.();
		}
		async deleteCollection(collection) {
			if (!this.canManageCollectionPermissions(collection)) {
				return false;
			}
			const confirmed = await this.#dialog.confirm(this.#messages.confirmDeleteCollection, this.#messages.confirmDeleteCollectionTitle, this.#messages.delete, {
				destructive: true
			});
			if (!confirmed) {
				return false;
			}
			const collectionId = Number(collection.id);
			if (!Number.isInteger(collectionId) || collectionId <= 0) {
				return false;
			}
			this.#emitCollectionDeletionStatus(collectionId, 'started');
			try {
				await this.#api.deleteCollection(collectionId);
			} catch (error) {
				this.#emitCollectionDeletionStatus(collectionId, 'cancelled');
				this.#onFail(error);
				return false;
			}
			this.#forgetCollectionRights(collectionId);
			if (!this.#isRouteInCollection(collectionId)) {
				this.#removeCollection(collectionId);
				return true;
			}
			const {
				collectionId: nextCollectionId,
				loadFailed
			} = await this.#resolveNextCollectionId(collectionId);
			if (loadFailed) {
				this.#removeCollection(collectionId);
				this.#onFail(new Error('Collections loading failed'));
				return true;
			}
			if (nextCollectionId !== null) {
				await this.#router?.replace({
					name: this.#workspaceRouteName,
					params: {
						id: String(nextCollectionId)
					}
				});
			} else {
				await this.#router?.replace({
					name: this.#homeRouteName
				});
			}
			this.#removeCollection(collectionId);
			return true;
		}
		async archiveCollection(collection) {
			if (!this.canManageCollectionPermissions(collection)) {
				return false;
			}
			const confirmed = await this.#dialog.confirm(this.#messages.confirmArchiveCollection, this.#messages.confirmArchiveCollectionTitle, this.#messages.archiveConfirm);
			if (!confirmed) {
				return false;
			}
			const collectionId = Number(collection.id);
			if (!Number.isInteger(collectionId) || collectionId <= 0) {
				return false;
			}

			// The page of the base takes the base leaving the list for its own archive, not for a lost base.
			this.#emitCollectionDeletionStatus(collectionId, 'started');
			try {
				await this.#api.archiveCollection(collectionId);
			} catch (error) {
				this.#emitCollectionDeletionStatus(collectionId, 'cancelled');
				this.#onFail(error);
				return false;
			}
			this.#forgetCollectionRights(collectionId);
			const shouldLeavePage = this.#isRouteInCollection(collectionId);
			this.#removeCollection(collectionId);
			if (shouldLeavePage) {
				await this.#router?.replace({
					name: this.#homeRouteName
				});
			}
			return true;
		}
		#removeCollection(collectionId) {
			this.#store.actions.removeCollectionLocal(collectionId);
			delete this.#uiState.expandedCollections[collectionId];
		}
	}

	// A collection born in the picker has no permission dialog behind it: the creator ends up its sole
	// moderator, so the composition is fixed and known before the request leaves.
	const PICKER_CREATE_STATS = {
		admin: 1,
		reductorsCount: 0,
		viewersCount: 0,
		customCount: 0
	};
	const PICK_COLLECTION_LAYER = 'collection-picker';
	function openPickCollectionPopup(options) {
		const api = options?.api;
		const store = options?.store;
		const canCreateCollection = Boolean(options?.canCreateCollection);
		const onFail = main_core.Type.isFunction(options?.onFail) ? options.onFail : () => {};
		const layers = options?.layers ?? null;
		const controller = new AbortController();
		layers?.openLayer?.(PICK_COLLECTION_LAYER, () => controller.abort());
		return note_ui_collectionPicker.openCollectionPicker({
			title: main_core.Loc.getMessage('NOTE_SIDEBAR_PICK_COLLECTION_TITLE') || '',
			description: canCreateCollection ? main_core.Loc.getMessage('NOTE_SIDEBAR_PICK_COLLECTION_TEXT_WITH_CREATE') || '' : main_core.Loc.getMessage('NOTE_SIDEBAR_PICK_COLLECTION_TEXT') || '',
			placeholder: main_core.Loc.getMessage('NOTE_SIDEBAR_PICK_COLLECTION_PLACEHOLDER') || '',
			primaryLabel: main_core.Loc.getMessage('NOTE_SIDEBAR_PICK_COLLECTION_PRIMARY') || '',
			cancelLabel: main_core.Loc.getMessage('NOTE_SIDEBAR_PICK_COLLECTION_CANCEL') || '',
			canCreateCollection,
			signal: controller.signal,
			createFooterLabel: main_core.Loc.getMessage('NOTE_SIDEBAR_PICK_COLLECTION_FOOTER_CREATE') || '',
			onCreateCollection: async name => {
				try {
					const created = await api.createCollection(name);
					const id = Number(created?.id);
					if (!Number.isInteger(id) || id <= 0) {
						note_analytics.NoteAnalytics.collectionCreated(PICKER_CREATE_STATS, false);
						return null;
					}
					const collectionName = String(created?.name || name);
					if (store && store.actions && main_core.Type.isFunction(store.actions.insertCollectionLocal)) {
						const maxPosition = (store.state?.collections?.value || []).reduce((max, item) => Math.max(max, Number(item?.position || 0)), 0);
						store.actions.insertCollectionLocal({
							id,
							name: collectionName,
							position: Number(created?.position || maxPosition + 1),
							canEditCollection: true,
							canManagePermissions: true
						});
					}
					note_analytics.NoteAnalytics.collectionCreated(PICKER_CREATE_STATS, true);
					return {
						id,
						title: collectionName
					};
				} catch (error) {
					note_analytics.NoteAnalytics.collectionCreated(PICKER_CREATE_STATS, false);
					onFail(error);
					return null;
				}
			}
		}).finally(() => {
			layers?.closeLayer?.(PICK_COLLECTION_LAYER);
		});
	}

	const PAGE_SIZE = 50;
	// Documents one Shift-click puts on the screen at most, as the server counts them.
	const SUBTREE_CAP = 200;
	// The public read actions. Neither takes a knowledge base: the link points at exactly
	// one, and the pre-filter of the contour has already checked it.
	const PUBLIC_ACTION_COLLECTION = 'note.external.CollectionController.get';
	const PUBLIC_ACTION_LIST_BY_PARENT = 'note.external.DocumentController.listByParent';
	// Mirror of SubscriptionController::MAX_STATES_BATCH - the ceiling the endpoint silently trims to.
	const STATES_BATCH_SIZE = 200;

	// `throughId`: the page goes on until that base, so a base far down the list is reached in one read.

	// Cursor and target of the favorites list. entityType is the server's own wording.

	// DTO-01. A favorites row minus the position - the list has no order to keep - plus the star of the
	// article, which a row of this list cannot be assumed to carry.

	// A top-level row of "Shared with me": whether it is new to the reader, who shared it and when.

	// Both counters of the mode switch, carried by a page of either list when asked for (withCounts).

	class SidebarApi {
		#client;

		// The circuit is asked of the layer of requests, not of the components: a visitor gets 401 on
		// every combat reading, and a refusal in the middle of the panel reads as a broken list rather
		// than as an absent right.
		#publicMode = false;
		// The one base of a link, as its reading named it: the tree of the link carries no base on its nodes.
		#publicCollectionId = null;
		constructor(client, {
			publicMode = false
		} = {}) {
			this.#client = client;
			this.#publicMode = publicMode === true;
		}
		async listCollections({
			limit = PAGE_SIZE,
			cursor = null,
			throughId = null
		} = {}) {
			if (this.#publicMode) {
				return this.#loadPublicCollection();
			}
			const params = {
				limit
			};
			if (cursor !== null && main_core.Type.isPlainObject(cursor)) {
				params.afterPosition = cursor.position;
				params.afterId = cursor.id;
			}
			if (Number.isInteger(throughId) && throughId > 0) {
				params.throughId = throughId;
			}
			const data = await this.#client.run('note.infrastructure.CollectionController.list', params);
			if (!main_core.Type.isPlainObject(data) || !Array.isArray(data.items)) {
				return {
					items: [],
					hasNextPage: false,
					nextCursor: null,
					permissions: null
				};
			}
			const normalizedItems = data.items.map(item => this.#normalizeCollection(item)).filter(item => item !== null);
			const nextCursor = main_core.Type.isPlainObject(data.nextCursor) ? data.nextCursor : null;
			return {
				items: normalizedItems,
				hasNextPage: nextCursor !== null,
				nextCursor,
				permissions: this.#normalizeGlobalPermissions(data.permissions)
			};
		}

		// `fallbackToTree: false` - a failed listing is reported as such instead of being answered from
		// the whole tree, for a reader that pages every level on its own.
		async listDocumentsByParent(collectionId, parentId = null, {
			limit = PAGE_SIZE,
			cursor = null,
			fallbackToTree = true
		} = {}) {
			try {
				// The public action takes no knowledge base - the link points at exactly one - and takes its
				// cursor whole, the way the public list of articles does.
				const params = this.#publicMode ? {
					parentId,
					limit
				} : {
					collectionId,
					parentId,
					limit
				};
				if (cursor !== null && main_core.Type.isPlainObject(cursor)) {
					if (this.#publicMode) {
						params.afterCursor = cursor;
					} else {
						params.afterPosition = cursor.position;
						params.afterId = cursor.id;
					}
				}
				const data = await this.#client.run(this.#publicMode ? PUBLIC_ACTION_LIST_BY_PARENT : 'note.infrastructure.DocumentController.listByParent', params);
				if (!main_core.Type.isPlainObject(data) || !Array.isArray(data.documents)) {
					throw new TypeError('Invalid listByParent response');
				}
				const nextCursor = main_core.Type.isPlainObject(data.nextCursor) ? data.nextCursor : null;
				return {
					items: data.documents.map(item => this.#publicMode ? this.#normalizePublicDocument(item) : this.#normalizeDocument(item)).filter(item => item !== null),
					hasNextPage: nextCursor !== null,
					nextCursor
				};
			} catch (error) {
				if (fallbackToTree === false) {
					throw error;
				}
				const allDocs = await this.#loadParentFromTree(collectionId, parentId);
				return {
					items: allDocs,
					hasNextPage: false,
					nextCursor: null
				};
			}
		}

		// The open branches of the tree of bases in one request: the remembered bases and documents, and the keys
		// of the branches already in hand ("<cid>:<pid|root>"), which count as open but are not read again. The
		// server decides what is still visible and where the reader still has the right to look.
		async listBranches({
			collectionIds = [],
			documents = [],
			loaded = []
		} = {}) {
			if (this.#publicMode) {
				return this.#listPublicBranches(collectionIds, documents);
			}
			const data = await this.#client.run('note.infrastructure.DocumentController.listBranches', {
				collectionIds,
				documents,
				loaded
			});
			if (!main_core.Type.isPlainObject(data) || !this.#isBranchMap(data.branches)) {
				throw new TypeError('Invalid listBranches response');
			}
			return {
				branches: this.#normalizeBranches(data.branches),
				gone: this.#positiveInts(data.gone),
				goneCollections: this.#positiveInts(data.goneCollections),
				deferred: (Array.isArray(data.deferred) ? data.deferred : []).map(place => ({
					collectionId: this.#toPositiveInt(place?.collectionId),
					parentId: this.#toNullableInt(place?.parentId)
				})).filter(place => place.collectionId !== null)
			};
		}

		// Shift with the arrow: the branch with everything inside it, as far as the cap reaches. A branch opens only
		// whole within what is left of the cap; deeper ones stay closed. `expanded` - the documents whose branches
		// opened, the root of a base not among them.
		async listSubtree(collectionId, documentId = null) {
			if (this.#publicMode) {
				return this.#listPublicSubtree(collectionId, documentId);
			}
			const params = {
				collectionId
			};
			if (documentId !== null) {
				params.documentId = documentId;
			}
			const data = await this.#client.run('note.infrastructure.DocumentController.listSubtree', params);
			if (!main_core.Type.isPlainObject(data) || !this.#isBranchMap(data.branches)) {
				throw new TypeError('Invalid listSubtree response');
			}
			return {
				branches: this.#normalizeBranches(data.branches),
				expanded: this.#positiveInts(data.expanded)
			};
		}

		// The whole tree is in hand, so a branch is counted whole: the visitor sees it without pages.
		async #listPublicSubtree(collectionId, documentId) {
			const childrenOf = await this.#readPublicChildren();
			const branches = {};
			const expanded = [];
			let remaining = SUBTREE_CAP;
			let level = [documentId];
			while (level.length > 0 && remaining > 0) {
				const next = [];
				for (const parentId of level) {
					const rows = (childrenOf.get(parentId) ?? []).map(node => this.#normalizeTreeNode(node, parentId, collectionId)).filter(row => row !== null);
					if (rows.length === 0 || rows.length > remaining) {
						continue;
					}
					this.#sortDocumentsByPosition(rows);
					const key = `${collectionId}:${parentId === null ? 'root' : parentId}`;
					branches[key] = {
						documents: rows,
						nextCursor: null
					};
					remaining -= rows.length;
					if (parentId !== null) {
						expanded.push(parentId);
					}
					rows.forEach(row => next.push(row.id));
				}
				level = next;
			}
			return {
				branches,
				expanded
			};
		}

		// The tree of the base of a link by parent, the roots under null.
		async #readPublicChildren() {
			const childrenOf = new Map();
			const stack = [...(await this.#readTree(0))];
			while (stack.length > 0) {
				const node = stack.pop();
				const parentId = this.#toNullableInt(node?.parentId);
				if (!childrenOf.has(parentId)) {
					childrenOf.set(parentId, []);
				}
				childrenOf.get(parentId).push(node);
				this.#pushNodeChildren(stack, node);
			}
			return childrenOf;
		}

		// The visitor of a link has the whole tree of its base already - the same one the list of articles and the
		// breadcrumb read - so the branches are cut from it here and no request is made.
		async #listPublicBranches(collectionIds, documents) {
			const childrenOf = await this.#readPublicChildren();
			const known = new Set();
			for (const nodes of childrenOf.values()) {
				nodes.forEach(node => known.add(Number(node?.id)));
			}
			const open = new Set(documents.map(document => Number(document.id)));
			const branches = {};
			// The whole tree is in hand, so every open document is an anchor of its own, not only the ones
			// a base leads to.
			const queue = [...collectionIds.map(collectionId => ({
				collectionId,
				parentId: null
			})), ...documents.filter(document => known.has(Number(document.id))).map(document => ({
				collectionId: Number(document.collectionId),
				parentId: Number(document.id)
			}))];
			for (let i = 0; i < queue.length; i++) {
				const {
					collectionId,
					parentId
				} = queue[i];
				const key = `${collectionId}:${parentId === null ? 'root' : parentId}`;
				if (branches[key]) {
					continue;
				}
				const rows = (childrenOf.get(parentId) ?? []).map(node => this.#normalizeTreeNode(node, parentId, collectionId)).filter(row => row !== null);
				this.#sortDocumentsByPosition(rows);
				branches[key] = {
					documents: rows,
					nextCursor: null
				};
				rows.filter(row => open.has(row.id)).forEach(row => queue.push({
					collectionId,
					parentId: row.id
				}));
			}
			return {
				branches,
				gone: [...open].filter(id => !known.has(id)),
				goneCollections: [],
				deferred: []
			};
		}

		// PHP sends an empty map as [].
		#isBranchMap(value) {
			return main_core.Type.isPlainObject(value) || Array.isArray(value) && value.length === 0;
		}
		#normalizeBranches(branches) {
			const result = {};
			for (const [key, page] of Object.entries(branches)) {
				if (!main_core.Type.isPlainObject(page) || !Array.isArray(page.documents)) {
					continue;
				}
				result[key] = {
					documents: page.documents.map(item => this.#normalizeDocument(item)).filter(item => item !== null),
					nextCursor: main_core.Type.isPlainObject(page.nextCursor) ? page.nextCursor : null
				};
			}
			return result;
		}
		#positiveInts(values) {
			return (Array.isArray(values) ? values : []).map(value => this.#toPositiveInt(value)).filter(value => value !== null);
		}

		// Flat top level of the section, newest grant first; children are read per parent. The cursor is
		// {sharedAt, id}. The count of new rows comes with the first page only.
		async listAccessibleTree({
			limit = PAGE_SIZE,
			afterCursor = null
		} = {}) {
			const params = {
				limit
			};
			const isFirstPage = !main_core.Type.isPlainObject(afterCursor);
			if (!isFirstPage) {
				params.afterCursor = afterCursor;
			}
			const data = await this.#client.run('note.infrastructure.DocumentController.listAccessibleTree', params);
			if (!main_core.Type.isPlainObject(data) || !Array.isArray(data.documents)) {
				return {
					documents: [],
					nextCursor: null,
					unread: null
				};
			}
			const documents = data.documents.map(row => this.#normalizeSharedRootDocument(row)).filter(row => row !== null);
			return {
				documents,
				nextCursor: this.#normalizeSharedCursor(data.nextCursor),
				unread: isFirstPage && main_core.Type.isPlainObject(data.unread) ? this.#normalizeCount(data.unread) : null
			};
		}
		async markAllSharedSeen() {
			await this.#client.run('note.infrastructure.DocumentController.markAccessibleTreeSeen', {});
		}
		#normalizeSharedRootDocument(row) {
			const document = this.#normalizeDocument(row);
			if (document === null) {
				return null;
			}
			return {
				...document,
				isUnread: row.isUnread === true,
				sharedBy: main_core.Type.isString(row.sharedBy) ? row.sharedBy : '',
				sharedAt: this.#toNullableInt(row.sharedAt)
			};
		}

		// Direct children of one node of the accessible tree. Separate from listByParent,
		// which gates on collection VIEW — a right this section's users do not hold by definition.
		// The cursor is per-parent {position, id}, exactly like the collection tree's.
		async listAccessibleChildren(collectionId, parentId, {
			limit = PAGE_SIZE,
			cursor = null
		} = {}) {
			const params = {
				collectionId,
				parentId,
				limit
			};
			if (cursor !== null && main_core.Type.isPlainObject(cursor)) {
				params.afterCursor = cursor;
			}
			const data = await this.#client.run('note.infrastructure.DocumentController.listAccessibleChildren', params);
			if (!main_core.Type.isPlainObject(data) || !Array.isArray(data.documents)) {
				return {
					items: [],
					hasNextPage: false,
					nextCursor: null
				};
			}
			const nextCursor = main_core.Type.isPlainObject(data.nextCursor) ? data.nextCursor : null;
			return {
				items: data.documents.map(item => this.#normalizeSharedChild(item)).filter(item => item !== null),
				hasNextPage: nextCursor !== null,
				nextCursor
			};
		}

		// Only a top-level row of the section can be new: the flag is dropped below it.
		#normalizeSharedChild(row) {
			const document = this.#normalizeDocument(row);
			if (document !== null) {
				delete document.isUnread;
			}
			return document;
		}

		// The remembered open branches of "Shared with me", keyed as the section stores them (sharedKey).
		async listAccessibleBranches(documentIds) {
			const data = await this.#client.run('note.infrastructure.DocumentController.listAccessibleBranches', {
				documentIds
			});
			if (!main_core.Type.isPlainObject(data) || !this.#isBranchMap(data.branches)) {
				throw new TypeError('Invalid listAccessibleBranches response');
			}
			return {
				branches: this.#normalizeBranches(data.branches),
				gone: this.#positiveInts(data.gone),
				deferred: (Array.isArray(data.deferred) ? data.deferred : []).map(place => ({
					collectionId: this.#toPositiveInt(place?.collectionId),
					parentId: this.#toPositiveInt(place?.parentId)
				})).filter(place => place.collectionId !== null && place.parentId !== null)
			};
		}
		#normalizeSharedCursor(cursor) {
			if (!main_core.Type.isPlainObject(cursor)) {
				return null;
			}
			const sharedAt = this.#toInt(cursor.sharedAt);
			const id = this.#toPositiveInt(cursor.id);
			if (sharedAt === null || id === null) {
				return null;
			}
			return {
				sharedAt,
				id
			};
		}

		// One page of the personal favorites list. The end of the list is nextCursor === null:
		// the server refills a page whose rows the access filter dropped, so a short page is not the end.
		// `counts` is there only when asked for and answered: a server without it gets separate count reads.
		async listFavorites({
			limit = PAGE_SIZE,
			afterCursor = null,
			withCounts = false
		} = {}) {
			const params = {
				limit
			};
			if (main_core.Type.isPlainObject(afterCursor)) {
				params.afterCursor = afterCursor;
			}
			if (withCounts === true) {
				params.withCounts = 1;
			}
			const data = await this.#client.run('note.infrastructure.FavoriteController.list', params);
			return this.#withCounts(this.normalizeFavoritePage(data), data);
		}

		// One page of the personal subscriptions list (API-01). A separate list, not a filtered view of
		// the favorites: it has no order of its own, so its cursor is the row id alone and the rows carry no
		// position. The end of the list is nextCursor === null, for the same reason it is above.
		async listSubscriptions({
			limit = PAGE_SIZE,
			afterCursor = null,
			withCounts = false
		} = {}) {
			const params = {
				limit
			};
			const cursor = this.#normalizeSubscriptionCursor(afterCursor);
			if (cursor !== null) {
				params.afterCursor = cursor;
			}
			if (withCounts === true) {
				params.withCounts = 1;
			}
			const data = await this.#client.run('note.infrastructure.SubscriptionController.list', params);
			if (!main_core.Type.isPlainObject(data) || !Array.isArray(data.items)) {
				return {
					items: [],
					nextCursor: null
				};
			}
			return this.#withCounts({
				items: data.items.map(item => this.#normalizeSubscriptionRow(item)).filter(item => item !== null),
				nextCursor: this.#normalizeSubscriptionCursor(data.nextCursor)
			}, data);
		}
		#withCounts(page, data) {
			const counts = main_core.Type.isPlainObject(data) ? data.counts : null;
			if (!main_core.Type.isPlainObject(counts) || !main_core.Type.isPlainObject(counts.favorites) || !main_core.Type.isPlainObject(counts.subscriptions)) {
				return page;
			}
			return {
				...page,
				counts: {
					favorites: this.#normalizeCount(counts.favorites),
					subscriptions: this.#normalizeCount(counts.subscriptions)
				}
			};
		}

		// Separate requests so the counters show before the lists are read. Failures throw rather than
		// return zero, so the caller keeps its previous count.
		async countFavorites() {
			return this.#readCount('note.infrastructure.FavoriteController.count');
		}
		async countSubscriptions() {
			return this.#readCount('note.infrastructure.SubscriptionController.count');
		}
		async #readCount(action) {
			const data = await this.#client.run(action, {});
			if (!main_core.Type.isPlainObject(data)) {
				throw new TypeError(`${action} answered something other than a count`);
			}
			return this.#normalizeCount(data);
		}
		#normalizeCount(data) {
			return {
				count: Math.max(0, Number(data.count) || 0),
				// Needed to tell "N" from "N+".
				cap: Math.max(0, Number(data.cap) || 0)
			};
		}

		// One mapper for both sources of a page: the list action and the payload the page carries
		// for the first one. Public because the store hydrates from the second without going through here.
		normalizeFavoritePage(data) {
			if (!main_core.Type.isPlainObject(data) || !Array.isArray(data.items)) {
				return {
					items: [],
					hasNextPage: false,
					nextCursor: null
				};
			}
			const nextCursor = this.#normalizeFavoriteCursor(data.nextCursor);
			return {
				items: data.items.map(item => this.#normalizeFavoriteRow(item)).filter(item => item !== null),
				hasNextPage: nextCursor !== null,
				nextCursor
			};
		}

		// position is the ordinal of the insertion point (1 - first row); null puts the row first.
		// `item` is the finished row, in the shape `list` hands out - null when the object is not visible to
		// the caller any more (no rights, trashed, deleted), which is the caller's cue to re-read the list.
		async addFavorite(target, position = null) {
			const data = await this.#client.run('note.infrastructure.FavoriteController.add', {
				entityType: target.entityType,
				entityId: target.entityId,
				position: this.#toNullableInt(position)
			});
			if (!main_core.Type.isPlainObject(data)) {
				return {
					id: null,
					position: null,
					affectedPositions: [],
					item: null
				};
			}
			return {
				id: this.#toPositiveInt(data.id),
				position: this.#toInt(data.position),
				affectedPositions: this.#normalizeAffectedPositions(data.affectedPositions),
				item: this.normalizeFavoriteItem(data.item)
			};
		}

		// One row of the block from a source other than a page of the list: the answer to an add and the
		// push of one. Public for the same reason normalizeFavoritePage is - the store applies both.
		normalizeFavoriteItem(item) {
			return this.#normalizeFavoriteRow(item);
		}

		// Reports the state that was taken away: the position the row stood at. A subscription is no
		// longer among it - taking a star off leaves the subscription alone (EVENT-01).
		async removeFavorite(target) {
			const data = await this.#client.run('note.infrastructure.FavoriteController.remove', {
				entityType: target.entityType,
				entityId: target.entityId
			});
			if (!main_core.Type.isPlainObject(data) || !main_core.Type.isPlainObject(data.removed)) {
				return null;
			}
			return {
				position: this.#toInt(data.removed.position)
			};
		}

		// Reorders one row of the personal list; the response carries the recomputed positions.
		async moveFavorite(target, position) {
			const data = await this.#client.run('note.infrastructure.FavoriteController.move', {
				entityType: target.entityType,
				entityId: target.entityId,
				position: this.#toNullableInt(position)
			});
			if (!main_core.Type.isPlainObject(data)) {
				return {
					position: null,
					affectedPositions: []
				};
			}
			return {
				position: this.#toInt(data.position),
				affectedPositions: this.#normalizeAffectedPositions(data.affectedPositions)
			};
		}

		// Subscription depth. Independent of the favorites list: the server accepts a depth on any
		// object the caller can read, whether or not it has a favorites row.
		setSubscription(target, mode) {
			return this.#client.run('note.infrastructure.SubscriptionController.set', {
				scope: target.entityType,
				entityId: target.entityId,
				mode
			});
		}

		// Removes the caller's own subscription row - both "off" and lifting a mute.
		removeSubscription(target) {
			return this.#client.run('note.infrastructure.SubscriptionController.remove', {
				scope: target.entityType,
				entityId: target.entityId
			});
		}

		// Coverage states of the documents of one knowledge base. Documents the user cannot see are
		// absent from the answer, so an absent key means "no bell", not "no coverage".
		//
		// Asked in batches: the endpoint answers for STATES_BATCH_SIZE ids and drops the rest without saying
		// so. A branch is read whole on every page it grows by, so past that many rows the tail would keep
		// its bells hidden - and nothing on either side would report it.
		async getSubscriptionStates(collectionId, documentIds) {
			const ids = (Array.isArray(documentIds) ? documentIds : []).map(id => this.#toPositiveInt(id)).filter(id => id !== null);
			if (ids.length === 0) {
				return {};
			}
			const batches = [];
			for (let offset = 0; offset < ids.length; offset += STATES_BATCH_SIZE) {
				batches.push(ids.slice(offset, offset + STATES_BATCH_SIZE));
			}
			const answers = await Promise.all(batches.map(batch => this.#client.run('note.infrastructure.SubscriptionController.getStates', {
				collectionId,
				documentIds: batch
			})));
			const states = {};
			for (const data of answers) {
				if (!main_core.Type.isPlainObject(data) || !main_core.Type.isPlainObject(data.states)) {
					continue;
				}
				for (const [rawId, rawState] of Object.entries(data.states)) {
					const id = this.#toPositiveInt(rawId);
					if (id !== null) {
						states[String(id)] = this.#normalizeNotifyState(rawState);
					}
				}
			}
			return states;
		}
		#normalizeFavoriteRow(row) {
			if (!main_core.Type.isPlainObject(row)) {
				return null;
			}
			const id = this.#toPositiveInt(row.id);
			const entityId = this.#toPositiveInt(row.entityId);
			const collectionId = this.#toPositiveInt(row.collectionId);
			const entityType = row.entityType === 'collection' || row.entityType === 'document' ? row.entityType : null;
			if (id === null || entityId === null || collectionId === null || entityType === null) {
				return null;
			}
			return {
				...row,
				id,
				entityType,
				entityId,
				title: String(row.title ?? ''),
				position: this.#toInt(row.position) ?? 0,
				collectionId,
				parentId: this.#toNullableInt(row.parentId),
				hasChildren: Boolean(row.hasChildren),
				expandVia: row.expandVia === 'accessibleTree' ? 'accessibleTree' : 'tree',
				notify: this.#normalizeNotifyState(row.notify),
				...this.#normalizeRowRights(row)
			};
		}

		// C1. A field the server did not send is a refusal: the row menu offers nothing it cannot back.
		// The pending mark is the client's own and never comes from a read.
		#normalizeRowRights(row) {
			return {
				canEditCollection: row.canEditCollection === true,
				canManagePermissions: row.canManagePermissions === true,
				canEdit: row.canEdit === true,
				isArchived: row.isArchived === true,
				collectionArchived: row.collectionArchived === true,
				rightsPending: false
			};
		}

		// Coverage state of one row. Absent state reads as "no notifications" - the safe default.
		#normalizeNotifyState(notify) {
			const source = main_core.Type.isPlainObject(notify) ? notify : {};
			const inheritedSource = source.inheritedSource === 'subtree' || source.inheritedSource === 'collection' ? source.inheritedSource : null;
			return {
				mode: this.#normalizeNotifyMode(source.mode),
				subscribed: Boolean(source.subscribed),
				muted: Boolean(source.muted),
				inherited: Boolean(source.inherited),
				inheritedSource,
				notified: Boolean(source.notified)
			};
		}
		#normalizeNotifyMode(mode) {
			return ['self', 'subtree', 'all', 'muted'].includes(mode) ? mode : null;
		}

		// DTO-01 as the server hands it over: validated, never widened. The favorites normalizer is not
		// reused because it fills in a `position`, and a subscription row has none.
		#normalizeSubscriptionRow(row) {
			if (!main_core.Type.isPlainObject(row)) {
				return null;
			}
			const id = this.#toPositiveInt(row.id);
			const entityId = this.#toPositiveInt(row.entityId);
			const collectionId = this.#toPositiveInt(row.collectionId);
			if (id === null || entityId === null || collectionId === null || row.entityType !== 'document') {
				return null;
			}
			return {
				id,
				entityType: row.entityType,
				entityId,
				title: String(row.title ?? ''),
				emoji: main_core.Type.isStringFilled(row.emoji) ? row.emoji : null,
				collectionId,
				parentId: this.#toNullableInt(row.parentId),
				hasChildren: Boolean(row.hasChildren),
				expandVia: row.expandVia === 'accessibleTree' ? 'accessibleTree' : 'tree',
				// The other fact about the article, carried by the row so its star is drawn from the server's
				// answer instead of from whichever favorites pages happen to be loaded.
				isFavorite: row.isFavorite === true,
				notify: this.#normalizeNotifyState(row.notify),
				...this.#normalizeRowRights(row)
			};
		}
		#normalizeSubscriptionCursor(cursor) {
			if (!main_core.Type.isPlainObject(cursor)) {
				return null;
			}
			const id = this.#toPositiveInt(cursor.id);
			return id === null ? null : {
				id
			};
		}
		#normalizeFavoriteCursor(cursor) {
			if (!main_core.Type.isPlainObject(cursor)) {
				return null;
			}
			const position = this.#toInt(cursor.position);
			const id = this.#toPositiveInt(cursor.id);
			if (position === null || id === null) {
				return null;
			}
			return {
				position,
				id
			};
		}
		#normalizeAffectedPositions(rawList) {
			const entries = [];
			for (const entry of Array.isArray(rawList) ? rawList : []) {
				if (!main_core.Type.isPlainObject(entry)) {
					continue;
				}
				const entryId = this.#toPositiveInt(entry.id);
				const entryPosition = this.#toInt(entry.position);
				if (entryId === null || entryPosition === null) {
					continue;
				}
				entries.push({
					id: entryId,
					position: entryPosition
				});
			}
			return entries;
		}
		async createCollection(name) {
			const data = await this.#client.run('note.infrastructure.CollectionController.create', {
				name,
				position: 0
			});
			const normalized = this.#normalizeCollection(data);
			if (normalized) {
				return normalized;
			}
			const id = this.#toPositiveInt(data?.id);
			return {
				id: id ?? 0,
				name: String(name || ''),
				position: 0
			};
		}
		updateCollection(id, name) {
			return this.#client.run('note.infrastructure.CollectionController.update', {
				id,
				name
			});
		}
		async setCollectionEmoji(id, emoji) {
			const data = await this.#client.run('note.infrastructure.CollectionController.setEmoji', {
				id,
				emoji
			});
			const answered = main_core.Type.isPlainObject(data) && main_core.Type.isStringFilled(data.emoji) ? data.emoji : null;
			return {
				id: this.#toPositiveInt(data?.id) ?? id,
				emoji: answered
			};
		}
		deleteCollection(id) {
			return this.#client.run('note.infrastructure.CollectionController.delete', {
				id
			});
		}
		archiveCollection(id) {
			return this.#client.run('note.infrastructure.CollectionController.archive', {
				id
			});
		}
		async getMyCollectionAccess(id) {
			const data = await this.#client.run('note.infrastructure.CollectionController.getMyAccess', {
				id
			});
			if (!main_core.Type.isPlainObject(data)) {
				return null;
			}
			return {
				collectionId: Number(data.collectionId) || id,
				level: typeof data.level === 'string' ? data.level : 'none',
				policyLevel: typeof data.policyLevel === 'string' ? data.policyLevel : 'none',
				canEditCollection: Boolean(data.canEditCollection),
				canManagePermissions: Boolean(data.canManagePermissions)
			};
		}
		async moveCollection(id, targetId, placement) {
			const data = await this.#client.run('note.infrastructure.CollectionController.move', {
				id,
				targetId,
				placement
			});
			if (!main_core.Type.isPlainObject(data)) {
				return {
					position: null,
					affectedPositions: []
				};
			}
			return {
				position: this.#toInt(data.position),
				affectedPositions: this.#normalizeAffectedPositions(data.affectedPositions)
			};
		}
		async listManageableCollections(limit = 2) {
			const data = await this.#client.run('note.infrastructure.CollectionController.listManageableShort', {
				limit
			});
			if (!main_core.Type.isPlainObject(data) || !Array.isArray(data.items)) {
				return {
					items: [],
					hasMore: false
				};
			}
			const items = data.items.map(item => {
				if (!main_core.Type.isPlainObject(item)) {
					return null;
				}
				const id = this.#toPositiveInt(item.id);
				if (id === null) {
					return null;
				}
				return {
					id,
					name: String(item.name ?? '')
				};
			}).filter(item => item !== null);
			return {
				items,
				hasMore: Boolean(data.hasMore)
			};
		}

		// The answer of the creation, made by note.core. The place asked for stands in for what the server
		// left out.
		static normalizeCreatedDocument(data, collectionId, parentId = null) {
			return new SidebarApi(null).#normalizeCreatedDocument(data, collectionId, parentId);
		}
		#normalizeCreatedDocument(data, collectionId, parentId) {
			const normalized = this.#normalizeDocument(main_core.Type.isPlainObject(data) ? {
				collectionId,
				parentId,
				...data
			} : null);
			if (normalized) {
				return normalized;
			}
			const id = this.#toPositiveInt(data?.id);
			return {
				id: id ?? 0,
				collectionId: this.#toPositiveInt(collectionId) ?? 0,
				parentId: this.#toNullableInt(parentId),
				title: String(data?.title || ''),
				position: 0,
				hasChildren: false,
				isArchived: false
			};
		}
		updateDocument(id, title) {
			return this.#client.run('note.infrastructure.DocumentController.update', {
				id,
				title
			});
		}
		deleteDocument(id, withNested = true) {
			return this.#client.run('note.infrastructure.DocumentController.delete', {
				id,
				withNested: withNested ? 1 : 0
			});
		}
		archiveDocument(id, withNested = true) {
			return this.#client.run('note.infrastructure.DocumentController.archive', {
				id,
				withNested: withNested ? 1 : 0
			});
		}
		restoreDocument(id) {
			return this.#client.run('note.infrastructure.DocumentController.restore', {
				id
			});
		}
		restoreAllDocuments() {
			return this.#client.run('note.infrastructure.DocumentController.restoreAll', {});
		}

		// Archived articles back to the tree; with `withNested` their archived branch comes back with them.
		async restoreArchivedDocuments(documentIds, withNested) {
			const data = await this.#client.run('note.infrastructure.DocumentController.restoreMany', {
				documentIds,
				withNested: withNested ? 1 : 0
			});
			return {
				processedCount: processedCountOf(data)
			};
		}

		// The roots of the deletions in the bin of a base, the freshest first. Every deleted article whose
		// parent is alive is the root of its own deletion, so the nested articles of a big one never push it out.
		async listRecycleBinRoots({
			collectionId,
			cursor = null,
			limit = PAGE_SIZE
		}) {
			const data = await this.#client.run('note.infrastructure.RecycleBinController.level', {
				collectionId,
				parentId: null,
				cursor,
				limit
			});
			const items = main_core.Type.isPlainObject(data) && Array.isArray(data.items) ? data.items : [];
			return {
				items: items.map(item => ({
					documentId: Number(item?.documentId) || 0,
					recycleBinEntryId: Number(item?.recycleBinEntryId) || 0,
					canRestore: item?.canRestore === true
				})),
				nextCursor: main_core.Type.isPlainObject(data?.nextCursor) ? data.nextCursor : null
			};
		}

		// Deleted articles back from the bin to where they were.
		async restoreRecycledDocuments(recycleBinIds, withNested) {
			const data = await this.#client.run('note.infrastructure.RecycleBinController.restoreMany', {
				recycleBinIds,
				withNested: withNested ? 1 : 0
			});
			return {
				processedCount: processedCountOf(data)
			};
		}
		async listArchivedDocuments({
			limit = PAGE_SIZE,
			cursor = null
		} = {}) {
			const params = {
				limit
			};
			if (cursor !== null && main_core.Type.isPlainObject(cursor)) {
				params.afterCursor = cursor;
			}
			const data = await this.#client.run('note.infrastructure.DocumentController.listArchived', params);
			if (!main_core.Type.isPlainObject(data) || !Array.isArray(data.items)) {
				return {
					items: [],
					hasNextPage: false,
					nextCursor: null
				};
			}
			const nextCursor = main_core.Type.isPlainObject(data.nextCursor) ? data.nextCursor : null;
			return {
				items: data.items,
				hasNextPage: nextCursor !== null,
				nextCursor
			};
		}

		// `operationId` names the move for the push that describes it, so the tab that asked can tell its
		// own move from one made elsewhere.
		async moveDocument(id, collectionId, parentId, position, {
			operationId = null,
			withNested = true
		} = {}) {
			const params = {
				id,
				collectionId,
				parentId,
				position: this.#toNullableInt(position)
			};
			if (main_core.Type.isStringFilled(operationId)) {
				params.operationId = operationId;
			}

			// The nested articles travel unless told otherwise; only the exception is sent.
			if (withNested === false) {
				params.withNested = 0;
			}
			const data = await this.#client.run('note.infrastructure.DocumentController.move', params);
			if (!main_core.Type.isPlainObject(data)) {
				throw new TypeError('Invalid moveDocument response');
			}
			const responseId = this.#toPositiveInt(data.id);
			const persistedPosition = this.#toInt(data.position);
			const affectedPositions = this.#normalizeAffectedPositions(data.affectedPositions);
			const movedDocumentPosition = affectedPositions.find(entry => entry.id === responseId)?.position ?? null;
			if (responseId !== id || persistedPosition === null || !Array.isArray(data.affectedPositions) || affectedPositions.length !== data.affectedPositions.length || movedDocumentPosition !== persistedPosition) {
				throw new TypeError('Invalid moveDocument response');
			}
			const path = Array.isArray(data.ancestors) ? {
				ancestors: this.#normalizeAncestors(data.ancestors),
				collectionTitle: String(data.collectionTitle ?? ''),
				collectionEmoji: main_core.Type.isStringFilled(data.collectionEmoji) ? data.collectionEmoji : null,
				collectionState: main_core.Type.isString(data.collectionState) ? data.collectionState : ''
			} : null;
			return {
				id: responseId,
				position: persistedPosition,
				affectedPositions,
				path,
				childrenLifted: data.childrenLifted === true
			};
		}

		// C3. The path of a document read without its content; null when there is none (no such document,
		// or it is in the recycle bin). A refusal arrives as an error.
		async getDocumentPath(id) {
			if (this.#publicMode) {
				return this.#getPublicDocumentPath(id);
			}
			const data = await this.#client.run('note.infrastructure.DocumentController.getPath', {
				id
			});
			if (!main_core.Type.isPlainObject(data)) {
				return null;
			}
			return {
				collectionId: this.#toPositiveInt(data.collectionId),
				sharedCollectionId: this.#toPositiveInt(data.sharedCollectionId),
				collectionTitle: String(data.collectionTitle ?? ''),
				collectionEmoji: main_core.Type.isStringFilled(data.collectionEmoji) ? data.collectionEmoji : null,
				collectionState: main_core.Type.isString(data.collectionState) ? data.collectionState : '',
				parentId: this.#toNullableInt(data.parentId),
				ancestors: this.#normalizeAncestors(data.ancestors)
			};
		}

		// A visitor is refused the combat path, and the whole tree of the link is already in hand - the same one the
		// branches and the breadcrumb of the editor read - so the chain is climbed in it by parent.
		async #getPublicDocumentPath(id) {
			const targetId = this.#toPositiveInt(id);
			const nodes = new Map();
			const stack = [...(await this.#readTree(0))];
			while (stack.length > 0) {
				const node = stack.pop();
				const nodeId = main_core.Type.isPlainObject(node) ? this.#toPositiveInt(node.id) : null;
				if (nodeId !== null) {
					nodes.set(nodeId, node);
				}
				this.#pushNodeChildren(stack, node);
			}
			if (targetId === null || !nodes.has(targetId)) {
				return null;
			}
			const parentId = this.#toNullableInt(nodes.get(targetId).parentId);
			const ancestors = [];
			const visited = new Set([targetId]);
			let currentId = parentId;
			while (currentId !== null && nodes.has(currentId) && !visited.has(currentId)) {
				visited.add(currentId);
				const node = nodes.get(currentId);
				ancestors.unshift({
					id: currentId,
					title: String(node.title ?? '')
				});
				currentId = this.#toNullableInt(node.parentId);
			}
			return {
				collectionId: this.#publicCollectionId,
				sharedCollectionId: null,
				collectionTitle: '',
				collectionState: '',
				parentId,
				ancestors
			};
		}

		// Root first, the parent last; a rung without an id is dropped rather than drawn as a dead link.
		#normalizeAncestors(rawList) {
			const ancestors = [];
			for (const entry of Array.isArray(rawList) ? rawList : []) {
				const ancestorId = main_core.Type.isPlainObject(entry) ? this.#toPositiveInt(entry.id) : null;
				if (ancestorId !== null) {
					ancestors.push({
						id: ancestorId,
						title: String(entry.title ?? ''),
						emoji: main_core.Type.isStringFilled(entry.emoji) ? entry.emoji : null
					});
				}
			}
			return ancestors;
		}
		async #loadParentFromTree(collectionId, parentId) {
			const tree = await this.#readTree(collectionId);
			const docs = this.#collectTreeDocumentsByParent(tree, parentId ?? null, collectionId);
			this.#sortDocumentsByPosition(docs);
			return docs;
		}

		// The answer is the name of one knowledge base and nothing else. The two rights the panel reads
		// are substituted false instead of being guessed from a missing field - the dictionary of a
		// visitor is all-false - and there is no page after this one.
		async #loadPublicCollection() {
			const data = await this.#client.run(PUBLIC_ACTION_COLLECTION, {});
			const collection = main_core.Type.isPlainObject(data) ? this.#normalizeCollection({
				id: data.id,
				name: data.title,
				emoji: main_core.Type.isStringFilled(data.emoji) ? data.emoji : null,
				position: 0,
				canEditCollection: false,
				canManagePermissions: false
			}) : null;
			this.#publicCollectionId = collection === null ? null : this.#toPositiveInt(collection.id);
			return {
				items: collection === null ? [] : [collection],
				hasNextPage: false,
				nextCursor: null,
				permissions: null
			};
		}

		// The tree of the panel: a plain array of nodes in the combat circuit, `{items, truncated}` in the
		// public one. `truncated` is read and deliberately dropped: there is no second page to ask for -
		// the contract carries no cursor in any shape - and the combat circuit on the same budget of 5000
		// nodes tells the user nothing either.
		async #readTree(collectionId) {
			if (!this.#publicMode) {
				const tree = await this.#client.run('note.infrastructure.DocumentController.getTree', {
					collectionId
				});
				return Array.isArray(tree) ? tree : [];
			}

			// One tree of the link serves every parent the panel opens, and the same one serves the list of
			// articles and the breadcrumb of the editor: the memory of it belongs to the circuit, not to
			// this service.
			return note_client.readPublicTree(this.#client);
		}
		#collectTreeDocumentsByParent(tree, targetParentId, collectionId) {
			const docs = [];
			const stack = [...tree];
			while (stack.length > 0) {
				const node = stack.pop();
				const normalizedNode = this.#normalizeTreeNode(node, targetParentId, collectionId);
				if (normalizedNode) {
					docs.push(normalizedNode);
				}
				this.#pushNodeChildren(stack, node);
			}
			return docs;
		}
		#normalizeTreeNode(node, targetParentId, collectionId) {
			if (!main_core.Type.isPlainObject(node)) {
				return null;
			}
			const nodeParentId = node.parentId ?? null;
			if (nodeParentId !== targetParentId) {
				return null;
			}
			const children = Array.isArray(node.children) ? node.children : [];
			return this.#normalizeDocument({
				...node,
				// The node of the public answer carries no knowledge base: the only one it
				// can be is the base of the link, which the panel already knows.
				collectionId: node.collectionId ?? collectionId,
				hasChildren: children.length > 0
			});
		}
		#pushNodeChildren(stack, node) {
			if (!main_core.Type.isPlainObject(node)) {
				return;
			}
			const children = Array.isArray(node.children) ? node.children : [];
			for (let i = children.length - 1; i >= 0; i -= 1) {
				stack.push(children[i]);
			}
		}
		#sortDocumentsByPosition(documents) {
			documents.sort((a, b) => {
				const leftPos = Number(a.position || 0);
				const rightPos = Number(b.position || 0);
				if (leftPos !== rightPos) {
					return rightPos - leftPos;
				}
				return Number(b.id || 0) - Number(a.id || 0);
			});
		}
		#normalizeCollection(row) {
			if (!main_core.Type.isPlainObject(row)) {
				return null;
			}
			const id = this.#toPositiveInt(row.id);
			if (id === null) {
				return null;
			}
			return {
				...row,
				id,
				name: String(row.name ?? ''),
				position: this.#toInt(row.position) ?? 0,
				canEditCollection: Boolean(row.canEditCollection),
				canManagePermissions: Boolean(row.canManagePermissions)
			};
		}
		#normalizeDocument(row) {
			if (!main_core.Type.isPlainObject(row)) {
				return null;
			}
			const id = this.#toPositiveInt(row.id);
			const collectionId = this.#toPositiveInt(row.collectionId);
			if (id === null || collectionId === null) {
				return null;
			}
			return {
				...row,
				id,
				collectionId,
				parentId: this.#toNullableInt(row.parentId),
				title: String(row.title ?? ''),
				position: this.#toInt(row.position) ?? 0,
				hasChildren: Boolean(row.hasChildren),
				isArchived: Boolean(row.isArchived)
			};
		}

		// The public card has no date of the text of its own on an older server: the structural date stands
		// in for it, as it does for the card inside the portal.
		#normalizePublicDocument(row) {
			const document = this.#normalizeDocument(row);
			if (document === null) {
				return null;
			}
			document.changedAt = row.changedAt ?? row.updatedAt ?? null;
			if (row.childCount !== undefined && row.childCount !== null) {
				document.childCount = this.#toInt(row.childCount) ?? 0;
			}
			return document;
		}
		#toPositiveInt(value) {
			const normalized = this.#toInt(value);
			if (normalized === null || normalized <= 0) {
				return null;
			}
			return normalized;
		}
		#toNullableInt(value) {
			if (value === null || value === undefined || value === '') {
				return null;
			}
			return this.#toInt(value);
		}
		#toInt(value) {
			const parsed = Number(value);
			if (!Number.isFinite(parsed)) {
				return null;
			}
			return Math.trunc(parsed);
		}
		#normalizeGlobalPermissions(rawPermissions) {
			if (!main_core.Type.isPlainObject(rawPermissions)) {
				return null;
			}
			return {
				canEditCollections: Boolean(rawPermissions.canEditCollections),
				canEditGlobalPermissions: Boolean(rawPermissions.canEditGlobalPermissions),
				canImport: Boolean(rawPermissions.canImport),
				hasManageableCollection: Boolean(rawPermissions.hasManageableCollection)
			};
		}
	}

	// The count a bulk restore applied; zero when the answer carries none.
	function processedCountOf(data) {
		const outcome = main_core.Type.isPlainObject(data) ? data.outcome : null;
		return Number(outcome?.processedCount) || 0;
	}

	class DocumentUseCases {
		#api;
		#dialog;
		#store;
		#uiState;
		#messages;
		#onFail;
		#router;
		#documentRouteName;
		#homeRouteName;
		#workspaceRouteName;
		#isDragging;
		#getRouteDocumentContext;
		#reloadRouteDocumentContext;
		#openingDocumentId = 0;
		#handleExternalDocRenamed;
		#handleExternalDocEmojiChanged;
		#handleExternalFavoriteChanged;
		#handleExternalNotifyChanged;
		#handleBulkDocumentsRestored;
		#handleBulkDocumentsChanged;
		#handleDocumentMoved;
		#prefetchTimer = null;
		#treeExpansion;
		#renameChannel;
		#layers;
		#handleChannelMessage = null;
		#prepareChildren;
		constructor({
			api,
			dialog,
			store,
			uiState,
			messages,
			onFail,
			router,
			routeNames = {},
			isDragging = () => false,
			getRouteDocumentContext,
			reloadRouteDocumentContext = null,
			// The record of the open branches; absent with the feature off.
			treeExpansion = null,
			// Other tabs of this browser hear a rename here; the server does not push it back to the one who made it.
			renameChannel = null,
			// The registry of layers of the page: a back press closes the base picker.
			layers = null,
			// `LastActionService.prepareChildren`: reads the nested articles an action without them leaves behind.
			prepareChildren = null
		}) {
			this.#layers = layers;
			this.#prepareChildren = prepareChildren;
			this.#treeExpansion = treeExpansion;
			this.#renameChannel = renameChannel;
			this.#api = api;
			this.#dialog = dialog;
			this.#store = store;
			this.#uiState = uiState;
			this.#messages = messages;
			this.#onFail = onFail;
			this.#router = router;
			this.#documentRouteName = routeNames.document || 'document';
			this.#homeRouteName = routeNames.home || 'home';
			this.#workspaceRouteName = routeNames.workspace || 'workspace';
			this.#isDragging = isDragging;
			this.#getRouteDocumentContext = getRouteDocumentContext || (() => null);
			this.#reloadRouteDocumentContext = reloadRouteDocumentContext;
			this.#handleExternalDocRenamed = event => {
				const {
					id,
					title,
					collectionId
				} = event.getData();
				this.#store.actions.updateDocumentLocal(Number(id), {
					title
				}, {
					collectionId: Number(collectionId)
				});
			};
			main_core_events.EventEmitter.subscribe(NoteEvent.DOCUMENT_RENAMED, this.#handleExternalDocRenamed);
			if (this.#renameChannel !== null) {
				this.#handleChannelMessage = event => {
					const {
						type,
						id,
						title,
						collectionId
					} = event.data ?? {};
					if (type === 'documentRenamed' && Number(id) > 0 && typeof title === 'string') {
						main_core_events.EventEmitter.emit(NoteEvent.DOCUMENT_RENAMED, new main_core_events.BaseEvent({
							data: {
								id: Number(id),
								title,
								collectionId: Number(collectionId)
							}
						}));
					}
				};
				this.#renameChannel.addEventListener('message', this.#handleChannelMessage);
			}

			// The initiator tab gets no pull for its own change, so the tree, the shared section and the favorites
			// copy are patched from the local event.
			this.#handleExternalDocEmojiChanged = event => {
				const {
					id,
					collectionId,
					emoji
				} = event?.getData?.() ?? {};
				const documentId = Number(id);
				if (!Number.isInteger(documentId) || documentId <= 0) {
					return;
				}
				const normalized = main_core.Type.isStringFilled(emoji) ? emoji : null;
				this.#store.actions.updateDocumentLocal(documentId, {
					emoji: normalized
				}, {
					collectionId: Number(collectionId)
				});
				this.#store.actions.applySharedDocumentUpdate?.({
					documentId,
					emoji: normalized
				});
			};
			main_core_events.EventEmitter.subscribe(NoteEvent.DOCUMENT_EMOJI_CHANGED, this.#handleExternalDocEmojiChanged);

			// A star pressed outside the sidebar (activity line of the editor, knowledge base page): adopt the
			// flag now instead of waiting for the pull round-trip, the same way a rename is adopted.
			this.#handleExternalFavoriteChanged = event => {
				this.#store.actions.applyExternalFavorite(event.getData() || {});
			};
			main_core_events.EventEmitter.subscribe(NoteEvent.FAVORITE_CHANGED, this.#handleExternalFavoriteChanged);

			// Same for the bell: pressed in the editor or on the knowledge base page, it has to reach the row
			// of the block now rather than on the pull round-trip.
			this.#handleExternalNotifyChanged = event => {
				this.#store.actions.applyExternalNotify(event?.getData?.() ?? {});
			};
			main_core_events.EventEmitter.subscribe(NoteEvent.SUBSCRIPTION_CHANGED, this.#handleExternalNotifyChanged);
			this.#handleBulkDocumentsRestored = async event => {
				const data = event.getData() || {};
				const restoredCollections = Array.isArray(data.restoredCollections) ? data.restoredCollections : [];
				restoredCollections.forEach(collection => this.#ensureCollectionInStore(collection));
				await this.#refreshLoadedBranches();
			};
			main_core_events.EventEmitter.subscribe(NoteEvent.DOCUMENTS_BULK_RESTORED, this.#handleBulkDocumentsRestored);
			this.#handleBulkDocumentsChanged = async () => {
				// Bulk archive/delete/move on the workspace page: same broad refresh as a
				// restore — the initiator never receives the corresponding pull payload.
				await this.#refreshLoadedBranches();
			};
			main_core_events.EventEmitter.subscribe(NoteEvent.DOCUMENTS_BULK_CHANGED, this.#handleBulkDocumentsChanged);

			// A move of this page or one learned from pull: the rows of the lists follow the article.
			this.#handleDocumentMoved = event => {
				this.#store.actions.applyDocumentMoved(event?.getData?.() ?? {});
			};
			main_core_events.EventEmitter.subscribe(NoteEvent.DOCUMENT_MOVED, this.#handleDocumentMoved);
		}

		// Every subscription of the constructor, undone. The sidebar is mounted more than once in a session,
		// and these listeners are global: one left behind keeps the store of the dead mount alive and goes on
		// answering into it, so a single star pressed elsewhere costs a reactive update - and, for the bulk
		// events, a full re-read of every loaded branch - once per mount there has ever been.
		destroy() {
			clearTimeout(this.#prefetchTimer);
			this.#prefetchTimer = null;
			main_core_events.EventEmitter.unsubscribe(NoteEvent.DOCUMENT_RENAMED, this.#handleExternalDocRenamed);
			main_core_events.EventEmitter.unsubscribe(NoteEvent.DOCUMENT_EMOJI_CHANGED, this.#handleExternalDocEmojiChanged);
			main_core_events.EventEmitter.unsubscribe(NoteEvent.FAVORITE_CHANGED, this.#handleExternalFavoriteChanged);
			main_core_events.EventEmitter.unsubscribe(NoteEvent.SUBSCRIPTION_CHANGED, this.#handleExternalNotifyChanged);
			main_core_events.EventEmitter.unsubscribe(NoteEvent.DOCUMENTS_BULK_RESTORED, this.#handleBulkDocumentsRestored);
			main_core_events.EventEmitter.unsubscribe(NoteEvent.DOCUMENTS_BULK_CHANGED, this.#handleBulkDocumentsChanged);
			main_core_events.EventEmitter.unsubscribe(NoteEvent.DOCUMENT_MOVED, this.#handleDocumentMoved);
			if (this.#renameChannel !== null) {
				this.#renameChannel.removeEventListener('message', this.#handleChannelMessage);
				this.#renameChannel.close();
				this.#renameChannel = null;
			}
		}

		// Invalidate every hydrated branch and eagerly reload the expanded collections so the
		// user sees the new tree state without having to re-interact.
		async #refreshLoadedBranches() {
			this.#store.actions.invalidateAllChildren();
			const expandedCollectionIds = Object.keys(this.#uiState.expandedCollections).filter(id => this.#uiState.expandedCollections[id]).map(id => Number(id)).filter(id => Number.isInteger(id) && id > 0);
			await Promise.all(expandedCollectionIds.map(id => this.#store.actions.ensureChildrenLoaded(id, null)));
		}

		// A row reached through a grant on the document carries the right from the server: its base is not in the store.
		canEditDocument(doc) {
			const collectionId = Number(doc?.collectionId);
			return this.#canEditCollection(collectionId) || doc?.canEdit === true;
		}
		canManageDocument(doc) {
			const collectionId = Number(doc?.collectionId);
			if (this.#canEditCollection(collectionId)) {
				return true;
			}

			// archived/shared docs: collection isn't in sidebar store, trust the per-doc flag from backend
			return Boolean(doc?.canEditCollection);
		}
		canManageDocumentPermissions(doc) {
			const collectionId = Number(doc?.collectionId);
			return this.#canManagePermissionsInCollection(collectionId);
		}

		// [P2] Accessible-tree ("Shared with me") section. DnD is forced off here; TreeNode couples the
		// create-child affordance to the same canManage gate, so with DnD off create-child is off in this
		// section too — a deliberate trade-off since TreeNode must stay untouched (only props change).
		async toggleSharedSection() {
			await this.#store.actions.toggleSharedSection();
		}
		async ensureSharedLoaded() {
			await this.#store.actions.ensureSharedLoaded();
		}

		// The one item of the "..." of the header: every new article of the section seen at once.
		async markAllSharedSeen() {
			await this.#store.actions.markAllSharedSeen();
		}
		async loadMoreSharedTree() {
			await this.#store.actions.loadMoreSharedTree();
		}
		toggleSharedDoc(doc) {
			this.#treeExpansion?.recordSharedDocument(doc, !this.#store.state.expandedDocs[Number(doc?.id)]);
			this.#store.actions.toggleSharedDocExpanded(doc);
		}

		// Same debounce as prefetchDocumentChildren: a hover across the tree must not fire a request
		// per row, and an already-loaded branch is served from the namespace.
		prefetchSharedDocumentChildren(doc) {
			clearTimeout(this.#prefetchTimer);
			if (!doc) {
				return;
			}
			const collectionId = Number(doc.collectionId);
			const parentId = Number(doc.id);
			const hasLoadedChildren = this.#store.queries.getSharedChildren(collectionId, parentId).length > 0;
			if (!doc.hasChildren && !hasLoadedChildren) {
				return;
			}
			this.#prefetchTimer = setTimeout(() => {
				void this.#store.actions.prefetchSharedChildren(doc);
			}, 300);
		}
		async loadMoreSharedChildren(doc) {
			await this.#store.actions.loadMoreSharedChildren(doc);
		}

		// `origin` is the pressed row's section: route sync knows only the document, and pressing the
		// already open document does not navigate at all.
		async openDocument(doc, origin) {
			const documentId = Number(doc.id);
			if (!Number.isInteger(documentId) || documentId <= 0) {
				return;
			}
			this.#store.actions.selectDocument(documentId, {
				origin
			});
			if (this.#openingDocumentId === documentId) {
				return;
			}
			if (this.#getRouteDocumentId() === documentId) {
				return;
			}
			this.#openingDocumentId = documentId;
			try {
				await this.#router.push({
					name: this.#documentRouteName,
					params: {
						id: documentId
					}
				});
			} finally {
				if (this.#openingDocumentId === documentId) {
					this.#openingDocumentId = 0;
				}
			}
		}
		prefetchDocumentChildren(doc) {
			clearTimeout(this.#prefetchTimer);
			if (!doc || this.#isDragging()) {
				return;
			}
			const collectionId = Number(doc.collectionId);
			const parentId = Number(doc.id);
			const hasLoadedChildren = this.#store.queries.getChildren(collectionId, parentId).length > 0;
			if (!doc.hasChildren && !hasLoadedChildren) {
				return;
			}
			this.#prefetchTimer = setTimeout(() => {
				this.#store.actions.prefetchChildren(collectionId, parentId);
			}, 300);
		}

		// `deep` - Shift with the arrow: the row opens or closes with everything inside it.
		async toggleDoc(doc, {
			deep = false
		} = {}) {
			const expanded = this.#store.state.expandedDocs[Number(doc?.id)] === true;
			this.#treeExpansion?.recordDocument(doc, !expanded);
			if (deep && this.#treeExpansion) {
				if (expanded) {
					this.#treeExpansion.collapseDeep(Number(doc.collectionId), Number(doc.id));
				} else {
					await this.#treeExpansion.expandDeep(Number(doc.collectionId), Number(doc.id));
				}
				return;
			}
			await this.#store.actions.toggleDocExpanded(doc);
		}
		async loadMoreChildren(doc) {
			await this.#store.actions.loadDocuments(Number(doc.collectionId), doc.id === null || doc.id === undefined ? null : Number(doc.id), true);
		}
		async createDocument() {
			const collectionId = this.#store.state.selectedCollectionId.value;
			if (!collectionId) {
				return;
			}
			if (!this.#canEditCollection(collectionId)) {
				return;
			}
			await this.confirmCreateDocument(collectionId, null);
		}
		async createDocumentFromSidebar() {
			try {
				const collectionId = await this.#pickCollection();
				return collectionId === null ? false : await this.#createDocumentInCollection(collectionId);
			} catch (error) {
				this.#onFail(error);
				return false;
			}
		}

		/**
		 * The base a new article goes to, asked the way "Create" asks it: the only base the person may write
		 * to is taken outright, else they pick one. Null when they pick none or the list was not read.
		 */
		async pickCollectionForDocument() {
			try {
				return await this.#pickCollection();
			} catch (error) {
				this.#onFail(error);
				return null;
			}
		}
		async #pickCollection() {
			const {
				items,
				hasMore
			} = await this.#api.listManageableCollections(2);
			if (Array.isArray(items) && items.length === 1 && !hasMore) {
				return Number(items[0].id);
			}
			const canCreateCollection = !this.#uiState.isMobile && Boolean(this.#store.state.globalPermissions?.canEditCollections);
			const picked = await openPickCollectionPopup({
				api: this.#api,
				store: this.#store,
				canCreateCollection,
				onFail: this.#onFail,
				layers: this.#layers
			});
			return picked ? Number(picked.collectionId) : null;
		}
		async #createDocumentInCollection(collectionId) {
			if (!Number.isInteger(collectionId) || collectionId <= 0) {
				return false;
			}
			await this.#store.actions.selectCollection(collectionId);
			this.#uiState.expandedCollections[collectionId] = true;
			return this.confirmCreateDocument(collectionId, null);
		}
		async createDocumentForCollection(collection) {
			if (!collection) {
				return;
			}
			if (!this.#canEditCollection(Number(collection.id))) {
				return;
			}
			await this.#store.actions.selectCollection(collection.id);
			this.#uiState.expandedCollections[Number(collection.id)] = true;
			await this.confirmCreateDocument(Number(collection.id), null);
		}

		// `fromNativeSheet`: chosen in the sheet of the application, the title of the new article waits for a touch.
		async createChildDocument(doc, {
			fromNativeSheet = false
		} = {}) {
			if (!doc) {
				return;
			}
			const collectionId = Number(doc.collectionId);
			if (!this.#canEditCollection(collectionId)) {
				return;
			}
			const parentId = Number(doc.id);
			this.#store.state.expandedDocs[parentId] = true;
			await this.confirmCreateDocument(collectionId, parentId, {
				fromNativeSheet
			});
		}
		async confirmCreateDocument(collectionId, parentId, {
			fromNativeSheet = false
		} = {}) {
			try {
				// The server names an untitled article and marks its title as default.
				const doc = SidebarApi.normalizeCreatedDocument(await note_core.createDocument({
					collectionId,
					parentId
				}), collectionId, parentId);
				const docTitle = main_core.Type.isStringFilled(doc?.title) ? doc.title : '';
				const nextPosition = this.#store.queries.getChildren(collectionId, parentId).length + 1;
				// The list as it stands before the row joins it: the rows under the place it takes have a row of
				// height to give up, and the section a row of height to grow by. Left to the render alone, both
				// happened in a single frame.
				const arrival = captureRowArrival(parentId);
				const insertedDoc = this.#store.actions.insertDocumentLocal({
					...doc,
					collectionId,
					parentId,
					title: docTitle,
					position: Number(doc?.position || nextPosition),
					hasChildren: Boolean(doc?.hasChildren ?? false)
				}, {
					forceCreateBranch: true
				});
				arrival?.play();
				markSectionMotion(document.querySelector('.sidebar'));
				main_core_events.EventEmitter.emit(NoteEvent.DOCUMENT_RENAMED, new main_core_events.BaseEvent({
					data: {
						id: Number(insertedDoc?.id || doc?.id),
						title: docTitle,
						collectionId
					}
				}));
				if (parentId !== null) {
					main_core_events.EventEmitter.emit(NoteEvent.DOCUMENT_CHILDREN_CHANGED, new main_core_events.BaseEvent({
						data: {
							parentId,
							collectionId
						}
					}));
				}
				if (Number(insertedDoc?.id) > 0) {
					await this.openDocument(insertedDoc);
					const routeContext = this.#getRouteDocumentContext();
					if (routeContext) {
						routeContext.autoEdit = true;
						routeContext.titleDefault = doc?.isTitleDefault === true;
						routeContext.titleFocusOnTouch = fromNativeSheet === true;
					}
				}
				return Number(insertedDoc?.id) > 0;
			} catch (error) {
				this.#onFail(error);
				return false;
			}
		}

		// The copy of an article, made by the editor: it lands right under its original. The server has already
		// placed it and moved the rows below it, so no optimistic row is drawn and no place is guessed - and a
		// pull of the same creation may have arrived first, in which case the row is merged, not doubled. A
		// branch never opened stays unopened: its parent only learns it has children.
		async revealDuplicatedDocument(doc, {
			open = true
		} = {}) {
			await this.#revealDocument(doc, {
				open
			});
		}

		// An article created by the editor, revealed the same way as a copy. `edit` opens it ready for typing.
		async revealCreatedDocument(doc, {
			open = false,
			edit = false
		} = {}) {
			const opened = await this.#revealDocument(doc, {
				open
			});
			if (!opened || !edit) {
				return;
			}
			const routeContext = this.#getRouteDocumentContext();
			if (routeContext) {
				routeContext.autoEdit = true;
				routeContext.titleDefault = doc.isTitleDefault === true;
			}
		}

		// A template lives in no base of the tree: it opens by its route alone. `edit` opens it ready for typing;
		// a new one keeps its default name behind the hint.
		async openTemplate(doc, {
			edit = false
		} = {}) {
			const documentId = Number(doc?.id);
			if (!Number.isInteger(documentId) || documentId <= 0) {
				return;
			}
			await this.openDocument({
				id: documentId
			});
			const routeContext = edit ? this.#getRouteDocumentContext() : null;
			if (routeContext) {
				routeContext.autoEdit = true;
				routeContext.titleDefault = doc.isTitleDefault === true;
			}
		}

		// Resolves to whether the document was opened.
		async #revealDocument(doc, {
			open
		}) {
			const documentId = Number(doc?.id);
			if (!Number.isInteger(documentId) || documentId <= 0) {
				return false;
			}
			const parentId = this.#toNullableInt(doc.parentId);
			const collectionId = Number(doc.collectionId);
			const arrival = captureRowArrival(parentId);
			if (main_core.Type.isArrayFilled(doc.affectedPositions)) {
				this.#store.actions.applyDocumentPositions(doc.affectedPositions);
			}
			const insertedDoc = this.#store.actions.insertDocumentLocal({
				...doc,
				hasChildren: false
			});
			arrival?.play();
			markSectionMotion(document.querySelector('.sidebar'));
			if (parentId !== null) {
				main_core_events.EventEmitter.emit(NoteEvent.DOCUMENT_CHILDREN_CHANGED, new main_core_events.BaseEvent({
					data: {
						parentId,
						collectionId
					}
				}));
			}
			if (!open) {
				return false;
			}
			await this.openDocument(insertedDoc ?? doc);
			return true;
		}

		// Standalone from confirmCreateDocument: throws on failure so the caller (file drop
		// service) can show the failure its own way.
		async createDocumentFromMarkdownFile(collectionId, parentId, title, markdown, {
			open = false
		} = {}) {
			this.#expandCreationPlace(collectionId, parentId);
			const dto = await note_core.createDocument({
				collectionId,
				parentId,
				title,
				markdown
			});
			const insertedDoc = this.insertCreatedDocument(dto, {
				collectionId,
				parentId,
				title
			});
			if (open && Number(insertedDoc?.id) > 0) {
				await this.openDocument(insertedDoc);
				const routeContext = this.#getRouteDocumentContext();
				if (routeContext) {
					routeContext.autoEdit = true;
				}
			}
			return insertedDoc;
		}

		// The row of an article note.core has just created from a file, under the place it was created in.
		insertCreatedDocument(dto, {
			collectionId,
			parentId,
			title
		}) {
			this.#expandCreationPlace(collectionId, parentId);
			const doc = SidebarApi.normalizeCreatedDocument(dto, collectionId, parentId);
			const nextPosition = this.#store.queries.getChildren(collectionId, parentId).length + 1;
			const insertedDoc = this.#store.actions.insertDocumentLocal({
				...doc,
				collectionId,
				parentId,
				title,
				position: Number(doc?.position || nextPosition),
				hasChildren: Boolean(doc?.hasChildren ?? false)
			}, {
				forceCreateBranch: true
			});
			main_core_events.EventEmitter.emit(NoteEvent.DOCUMENT_RENAMED, new main_core_events.BaseEvent({
				data: {
					id: Number(insertedDoc?.id || doc?.id),
					title,
					collectionId
				}
			}));
			if (parentId !== null) {
				main_core_events.EventEmitter.emit(NoteEvent.DOCUMENT_CHILDREN_CHANGED, new main_core_events.BaseEvent({
					data: {
						parentId,
						collectionId
					}
				}));
			}
			return insertedDoc;
		}
		#expandCreationPlace(collectionId, parentId) {
			if (parentId === null) {
				this.#uiState.expandedCollections[collectionId] = true;
			} else {
				this.#store.state.expandedDocs[parentId] = true;
			}
		}

		// `rowKey` names the one place the field opens in: a document drawn in the tree and in a list opens one field.
		renameDocument(doc, rowKey = null) {
			if (!this.canEditDocument(doc)) {
				return;
			}
			this.#uiState.renamingDocId = Number(doc.id);
			this.#uiState.renamingRowKey = rowKey;
		}

		// Resolves to whether the title was saved; on a failure the field stays open with what was typed.
		// `silent` leaves the failure to the caller: "Undo" reports its own. Its field is none of the undo's:
		// one opened while the undo was on its way stays as it is.
		async confirmRenameDocument(docId, newTitle, collectionId, {
			silent = false,
			recorder = null
		} = {}) {
			if (!newTitle) {
				this.cancelRenameDocument();
				recorder?.discard();
				return false;
			}
			try {
				const stored = recorder === null ? null : this.#store.queries.findLoadedDocument?.(Number(collectionId), Number(docId)) ?? null;
				if (stored) {
					recorder.capture({
						parentId: this.#toNullableInt(stored.parentId),
						position: positionAmong(this.#store.queries, stored),
						title: String(stored.title ?? '')
					});
				}
				await this.#api.updateDocument(Number(docId), newTitle);
				note_analytics.NoteAnalytics.documentUpdated(true);
				// Closed before the row takes the new title: the field must not outlive the save and be saved again.
				if (!silent && this.#uiState.renamingDocId === Number(docId)) {
					this.cancelRenameDocument();
				}
				this.#store.actions.updateDocumentLocal(Number(docId), {
					title: newTitle
				}, {
					collectionId: Number(collectionId)
				});
				main_core_events.EventEmitter.emit(NoteEvent.DOCUMENT_RENAMED, new main_core_events.BaseEvent({
					data: {
						id: Number(docId),
						title: newTitle,
						collectionId: Number(collectionId)
					}
				}));
				this.#renameChannel?.postMessage({
					type: 'documentRenamed',
					id: Number(docId),
					title: newTitle,
					collectionId: Number(collectionId)
				});
				recorder?.commit({
					title: newTitle
				});
				return true;
			} catch (error) {
				recorder?.discard();
				note_analytics.NoteAnalytics.documentUpdated(false);
				if (!silent) {
					this.#onFail(error);
				}
				return false;
			}
		}
		cancelRenameDocument() {
			this.#uiState.renamingDocId = null;
			this.#uiState.renamingRowKey = null;
		}
		async restoreDocument(doc) {
			if (!this.canManageDocument(doc)) {
				return;
			}
			const documentId = Number(doc.id);
			if (!Number.isInteger(documentId) || documentId <= 0) {
				return;
			}
			try {
				const restored = await this.#api.restoreDocument(documentId);
				// What may be done to the articles of both bases changed with the article, and only a read of
				// the lists tells how; the initiator never receives the push of its own restore.
				this.#store.actions.suspendRowRights([doc.collectionId, restored?.collectionId]);
				if (restored && Number(restored.id) > 0) {
					this.#ensureCollectionInStore(restored.restoredCollection);
					const restoredDoc = {
						...restored,
						id: Number(restored.id),
						collectionId: Number(restored.collectionId),
						parentId: restored.parentId === null || restored.parentId === undefined || restored.parentId === '' ? null : Number(restored.parentId),
						title: String(restored.title ?? doc.title ?? ''),
						position: Number(restored.position ?? doc.position ?? 0),
						hasChildren: Boolean(restored.hasChildren ?? doc.hasChildren ?? false),
						isArchived: false
					};
					const inserted = this.#store.actions.insertDocumentLocal(restoredDoc, {
						forceCreateBranch: true
					});

					// Expand the collection and ancestor chain so the restored doc is visible.
					this.#uiState.expandedCollections[restoredDoc.collectionId] = true;
					let ancestorId = restoredDoc.parentId;
					const visited = new Set();
					while (Number.isInteger(ancestorId) && ancestorId > 0 && !visited.has(ancestorId)) {
						visited.add(ancestorId);
						this.#store.state.expandedDocs[ancestorId] = true;
						const ancestorDoc = this.#store.queries.findLoadedDocument(restoredDoc.collectionId, ancestorId);
						ancestorId = ancestorDoc?.parentId === null || ancestorDoc?.parentId === undefined ? null : Number(ancestorDoc.parentId);
					}
					if (restoredDoc.parentId !== null) {
						main_core_events.EventEmitter.emit(NoteEvent.DOCUMENT_CHILDREN_CHANGED, new main_core_events.BaseEvent({
							data: {
								parentId: restoredDoc.parentId,
								collectionId: restoredDoc.collectionId
							}
						}));
					}
					if (inserted) {
						main_core_events.EventEmitter.emit(NoteEvent.DOCUMENT_RENAMED, new main_core_events.BaseEvent({
							data: {
								id: restoredDoc.id,
								title: restoredDoc.title,
								collectionId: restoredDoc.collectionId
							}
						}));
					}
				}
				if (this.#getRouteDocumentId() === documentId && this.#reloadRouteDocumentContext) {
					await this.#reloadRouteDocumentContext();
				}
			} catch (error) {
				this.#onFail(error);
			}
		}

		// True once the server has taken the article away.
		async archiveDocument(doc, {
			recorder = null
		} = {}) {
			if (!this.canManageDocument(doc)) {
				recorder?.discard();
				return false;
			}

			// Offer the "with nested" choice only when the node actually has children; the
			// checkbox defaults to ON (cascade), unchecking it lifts the children one level up.
			const hasChildren = this.#resolveHasChildren(doc);
			const {
				confirmed,
				withNested
			} = await this.#dialog.confirmArchive({
				message: this.#messages.confirmArchiveDocument,
				title: this.#messages.confirmArchiveDocumentTitle,
				confirmText: this.#messages.archiveConfirm,
				offerNested: hasChildren,
				nestedLabel: this.#messages.archiveWithNested,
				nestedDefault: true
			});
			if (!confirmed) {
				recorder?.discard();
				return false;
			}
			try {
				await this.#recordRemoval(doc, hasChildren, withNested, recorder);
				await this.#api.archiveDocument(Number(doc.id), withNested);
				const collectionId = Number(doc.collectionId);
				const parentId = this.#toNullableInt(doc.parentId);
				const shouldLeaveDocumentPage = this.#isRouteDocumentInSubtree(Number(doc.id), collectionId);
				this.#store.actions.markListsAfterDocumentArchive({
					collectionId,
					documentIds: [Number(doc.id)],
					// The descendants went along, and the client does not know them all.
					requestRefetch: withNested === true && hasChildren
				});
				this.#store.actions.removeDocumentLocal(collectionId, parentId, Number(doc.id));
				// Whether the tree held the article or not: the lists may hold it, and the rows of its base
				// wait for them to be read again.
				this.#store.actions.suspendRowRights([collectionId]);

				// Without cascade the direct children were re-hung onto this node's parent
				// (grandparent, or root when parentId is null) — refetch that branch so they resurface.
				if (!withNested && hasChildren) {
					this.#store.actions.invalidateBranch(collectionId, parentId);
					await this.#store.actions.loadDocuments(collectionId, parentId, false);
				}
				if (parentId !== null) {
					main_core_events.EventEmitter.emit(NoteEvent.DOCUMENT_CHILDREN_CHANGED, new main_core_events.BaseEvent({
						data: {
							parentId,
							collectionId
						}
					}));
				}
				if (shouldLeaveDocumentPage) {
					await this.#redirectAfterDocumentRemoval(collectionId);
				}
				recorder?.commit();
				return true;
			} catch (error) {
				recorder?.discard();
				this.#onFail(error);
				return false;
			}
		}

		// True once the server has taken the article away.
		async deleteDocument(doc, {
			recorder = null
		} = {}) {
			if (!this.canManageDocument(doc)) {
				recorder?.discard();
				return false;
			}

			// Offer the "with nested" choice only when the node actually has children; the
			// checkbox defaults to ON (cascade), unchecking it lifts the children one level up.
			const hasChildren = this.#resolveHasChildren(doc);
			const {
				confirmed,
				withNested
			} = await this.#dialog.confirmDelete({
				message: this.#messages.confirmDeleteDocument,
				title: this.#messages.confirmDeleteDocumentTitle,
				confirmText: this.#messages.delete,
				offerNested: hasChildren,
				nestedLabel: this.#messages.deleteWithNested,
				nestedDefault: true
			});
			if (!confirmed) {
				recorder?.discard();
				return false;
			}
			try {
				await this.#recordRemoval(doc, hasChildren, withNested, recorder);
				await this.#api.deleteDocument(Number(doc.id), withNested);
				const collectionId = Number(doc.collectionId);
				const parentId = this.#toNullableInt(doc.parentId);
				const shouldLeaveDocumentPage = this.#isRouteDocumentInSubtree(Number(doc.id), collectionId);
				this.#store.actions.markListsAfterDocumentDelete({
					collectionId,
					documentIds: [Number(doc.id)],
					// The descendants went along, and the client does not know them all.
					requestRefetch: withNested === true && hasChildren
				});
				this.#store.actions.removeDocumentLocal(collectionId, parentId, Number(doc.id));
				// Whether the tree held the article or not: the lists may hold it, and the rows of its base
				// wait for them to be read again.
				this.#store.actions.suspendRowRights([collectionId]);

				// Without cascade the direct children were re-hung onto this node's parent
				// (grandparent, or root when parentId is null) — refetch that branch so they resurface.
				if (!withNested && hasChildren) {
					this.#store.actions.invalidateBranch(collectionId, parentId);
					await this.#store.actions.loadDocuments(collectionId, parentId, false);
				}
				if (parentId !== null) {
					main_core_events.EventEmitter.emit(NoteEvent.DOCUMENT_CHILDREN_CHANGED, new main_core_events.BaseEvent({
						data: {
							parentId,
							collectionId
						}
					}));
				}
				if (shouldLeaveDocumentPage) {
					await this.#redirectAfterDocumentRemoval(collectionId);
				}
				recorder?.commit();
				return true;
			} catch (error) {
				recorder?.discard();
				this.#onFail(error);
				return false;
			}
		}

		// The place of the article and the nested ones it leaves behind are read before the server takes it away.
		async #recordRemoval(doc, hasChildren, withNested, recorder) {
			if (recorder === null) {
				return;
			}
			recorder.capture({
				parentId: this.#toNullableInt(doc.parentId),
				position: positionAmong(this.#store.queries, doc),
				title: String(doc.title ?? ''),
				hasChildren,
				withNested: withNested !== false
			});
			await this.#prepareChildren?.({
				...doc,
				hasChildren
			}, withNested !== false, recorder);
		}
		async #redirectAfterDocumentRemoval(collectionId) {
			this.#store.actions.clearDocumentSelection();
			const targetRoute = this.#findCollection(collectionId) ? {
				name: this.#workspaceRouteName,
				params: {
					id: collectionId
				}
			} : {
				name: this.#homeRouteName
			};
			await this.#router.replace(targetRoute);
		}
		#toNullableInt(value) {
			if (value === null || value === undefined || value === '') {
				return null;
			}
			return Number(value);
		}

		// The `get` bootstrap payload (a document already loaded in the sidebar tree) omits
		// hasChildren, while getOpenContext includes it. Trust an explicit boolean on the doc,
		// otherwise fall back to the sidebar store, which carries the flag from list/tree responses.
		#resolveHasChildren(doc) {
			if (typeof doc?.hasChildren === 'boolean') {
				return doc.hasChildren;
			}
			const stored = this.#store.queries.findLoadedDocumentAnywhere(Number(doc?.id));
			return Boolean(stored?.hasChildren);
		}
		#getRouteDocumentId() {
			const route = this.#router?.currentRoute?.value;
			if (!route || route.name !== this.#documentRouteName) {
				return 0;
			}
			const docId = Number(route.params?.id);
			return Number.isInteger(docId) && docId > 0 ? docId : 0;
		}
		#isRouteDocumentInSubtree(rootDocId, collectionId) {
			const normalizedRootId = Number(rootDocId);
			const normalizedCollectionId = Number(collectionId);
			const routeDocId = this.#getRouteDocumentId();
			if (!Number.isInteger(normalizedRootId) || normalizedRootId <= 0 || !Number.isInteger(normalizedCollectionId) || normalizedCollectionId <= 0 || routeDocId <= 0) {
				return false;
			}
			if (routeDocId === normalizedRootId) {
				return true;
			}
			const routeContext = this.#getRouteDocumentContext();
			const routeDoc = routeContext?.document ?? null;
			if (!routeDoc || Number(routeDoc.collectionId) !== normalizedCollectionId) {
				return false;
			}
			const visited = new Set([routeDocId]);
			let parentId = this.#toNullableInt(routeDoc.parentId);
			while (parentId !== null && Number.isInteger(parentId) && parentId > 0 && !visited.has(parentId)) {
				if (parentId === normalizedRootId) {
					return true;
				}
				visited.add(parentId);
				const parent = this.#store.queries.findLoadedDocument(normalizedCollectionId, parentId);
				if (!parent) {
					return false;
				}
				parentId = this.#toNullableInt(parent.parentId);
			}
			return false;
		}
		#ensureCollectionInStore(restoredCollection) {
			if (!main_core.Type.isPlainObject(restoredCollection)) {
				return;
			}
			const collectionId = Number(restoredCollection.id);
			if (!Number.isInteger(collectionId) || collectionId <= 0) {
				return;
			}
			if (this.#findCollection(collectionId)) {
				return;
			}
			this.#store.actions.insertCollectionLocal({
				...restoredCollection,
				id: collectionId
			});

			// Restored collections must appear collapsed so the user doesn't see
			// an expanded node with no loaded children until hover triggers prefetch.
			delete this.#uiState.expandedCollections[collectionId];
		}
		#findCollection(collectionId) {
			const normalizedCollectionId = Number(collectionId);
			if (!Number.isInteger(normalizedCollectionId) || normalizedCollectionId <= 0) {
				return null;
			}
			return this.#store.state.collections.value.find(item => Number(item.id) === normalizedCollectionId) ?? null;
		}
		#canEditCollection(collectionId) {
			return Boolean(this.#findCollection(collectionId)?.canEditCollection);
		}
		#canManagePermissionsInCollection(collectionId) {
			return Boolean(this.#findCollection(collectionId)?.canManagePermissions);
		}
	}

	function sortDocuments(docs) {
		return [...docs].sort((a, b) => {
			const leftPos = Number(a?.position || 0);
			const rightPos = Number(b?.position || 0);
			if (leftPos !== rightPos) {
				return rightPos - leftPos;
			}
			return Number(b?.id || 0) - Number(a?.id || 0);
		});
	}

	// Rows of a branch merged into the rows a branch already holds - the open context, a batch of remembered
	// branches. Whatever was loaded wins field by field (it may carry what only listByParent brings, the size of
	// the level for one), keeps its order and the branch keeps its cursor; a row it lacks goes where its position
	// puts it.
	function mergeIntoLoaded(loaded, incoming) {
		const result = [...loaded];
		const indexById = new Map(result.map((doc, index) => [Number(doc.id), index]));
		for (const doc of incoming) {
			const index = indexById.get(Number(doc.id));
			if (index !== undefined) {
				result[index] = {
					...doc,
					...result[index]
				};
				continue;
			}
			const before = result.findIndex(row => comesBefore(doc, row));
			result.splice(before < 0 ? result.length : before, 0, doc);
			indexById.clear();
			result.forEach((row, rowIndex) => indexById.set(Number(row.id), rowIndex));
		}
		return result;
	}

	// The order of listByParent: position descending, then id descending.
	function comesBefore(left, right) {
		const leftPosition = Number(left.position || 0);
		const rightPosition = Number(right.position || 0);
		if (leftPosition !== rightPosition) {
			return leftPosition > rightPosition;
		}
		return Number(left.id || 0) > Number(right.id || 0);
	}
	function normalizeDocumentForStore(doc, normalizeParentId, fallback = {}) {
		const id = Number(doc?.id ?? fallback.id ?? 0);
		const collectionId = Number(doc?.collectionId ?? fallback.collectionId ?? 0);
		const parentIdValue = doc?.parentId ?? fallback.parentId;
		const parentId = normalizeParentId(parentIdValue);
		if (!Number.isFinite(id) || id <= 0 || !Number.isFinite(collectionId) || collectionId <= 0) {
			return null;
		}
		return {
			...doc,
			id,
			collectionId,
			parentId,
			title: String(doc?.title ?? fallback.title ?? ''),
			position: Number.isFinite(Number(doc?.position)) ? Number(doc.position) : Number.isFinite(Number(fallback.position)) ? Number(fallback.position) : 0,
			hasChildren: Boolean(doc?.hasChildren ?? fallback.hasChildren ?? false),
			// How many documents lie inside. The sidebar row itself only needs to know whether there are
			// any, but the same node is drawn as a card in the block of nested documents, and the sole of
			// a card says the number. Kept explicitly so a merge of a partial update does not drop it.
			childCount: Number(doc?.childCount ?? fallback.childCount ?? 0) || 0,
			isArchived: Boolean(doc?.isArchived ?? fallback.isArchived ?? false)
		};
	}

	// What a push can make stale, one key per read behind it.
	const RefreshKey = Object.freeze({
		SHARED: 'shared',
		FAVORITES: 'favorites',
		SUBSCRIPTIONS: 'subscriptions',
		FAVORITES_COUNT: 'favoritesCount',
		SUBSCRIPTIONS_COUNT: 'subscriptionsCount',
		// The list of bases: on screen in the panel and its rail, and the rights of the tree are read off it.
		COLLECTIONS: 'collections'
	});

	// The rights of one base: a key per base, so a burst about one of them is answered by one read of it.
	function collectionAccessKey(collectionId) {
		return `collectionAccess:${Number(collectionId)}`;
	}
	// Every re-read a push asks for goes through here. A push only marks what it touched; the read follows
	// 1-3 s later if the reader can see it, and every push landing in that window is answered by the same
	// read. Nothing is read for a closed section, a key that is not on screen (the other mode of the block)
	// or a background tab: the mark waits for the section, the mode or the tab, and is answered then by one
	// read.
	//
	// Each mark raises the generation of its key, and a read covers the generation it set out at: a mark
	// landing while it is on the wire leaves the key marked, and one more read follows. A failed read leaves
	// the mark as it was. A read of the same data made elsewhere (a list answer carrying the counters)
	// settles the generation it covered, and the read of its own is not made.
	function createRefreshCoordinator({
		isOpen,
		isPageVisible,
		isKeyActive = () => true,
		read,
		random = Math.random
	}) {
		const generations = new Map();
		const settled = new Map();
		const timers = new Map();
		const reading = new Set();
		let destroyed = false;
		const generationOf = key => generations.get(key) ?? 0;
		const isMarked = key => generationOf(key) > (settled.get(key) ?? 0);
		const canRead = key => isPageVisible() && isOpen(key) && isKeyActive(key);
		const settle = (key, generation) => {
			settled.set(key, Math.max(generation, settled.get(key) ?? 0));
		};
		const cancel = key => {
			clearTimeout(timers.get(key));
			timers.delete(key);
		};
		function schedule(key) {
			// The window opens with the first push and is not moved by the next ones, so a burst is read
			// once and still within 1-3 s of its start.
			if (destroyed || timers.has(key) || !canRead(key)) {
				return;
			}
			const delay = REFRESH_DELAY_MIN_MS + Math.floor(random() * REFRESH_DELAY_JITTER_MS);
			timers.set(key, setTimeout(() => {
				timers.delete(key);
				void flush(key);
			}, delay));
		}
		async function flush(key) {
			cancel(key);
			// A read on the wire is never joined by a second one: it is followed by one if it did not cover
			// the newest mark.
			if (destroyed || reading.has(key) || !isMarked(key) || !canRead(key)) {
				return;
			}
			const generation = generationOf(key);
			reading.add(key);
			try {
				await read(key);
				settle(key, generation);
			} catch (error) {
				console.error('[NOTE PULL SIDEBAR] re-read failed', key, error);
				return;
			} finally {
				reading.delete(key);
			}
			if (isMarked(key)) {
				schedule(key);
			}
		}
		return {
			mark: key => {
				if (destroyed) {
					return;
				}
				generations.set(key, generationOf(key) + 1);
				schedule(key);
			},
			// The reader asked for it by opening the section or the mode, so there is nothing to wait for.
			onSectionOpen: key => {
				void flush(key);
			},
			onPageVisible: () => {
				for (const key of generations.keys()) {
					void flush(key);
				}
			},
			isMarked,
			generationOf,
			settle,
			destroy: () => {
				destroyed = true;
				for (const key of timers.keys()) {
					cancel(key);
				}
			}
		};
	}

	// "Shared with me" section: documents reachable via document-level grants only. The top level is a
	// flat list (sharedRootDocs); branches live in their own namespace (sharedDocsByParent, via sharedKey).
	class SidebarAccessibleTreeActions {
		#api;
		#state;
		#sharedKey;
		#setError;
		#onBranchesDropped;
		#markStale;
		#onSectionOpen;
		#isNotifyEnabled;
		#patchFavorite;
		// Bumped by every read of the first page: a next page asked before it continues a list that is gone.
		#sharedPageGeneration = 0;
		// When the new rows and their count last changed, on one clock: a failed "mark all" puts back only what
		// nothing has changed since. A next page touches neither the rows above it nor the count.
		#sharedUnreadClock = 0;
		#sharedCountChangedAt = 0;
		#sharedRowsChangedAt = 0;
		#sharedRowChangedAt = new Map();
		#notify;
		#messages;
		constructor({
			api,
			state,
			sharedKey,
			setError,
			notify,
			messages,
			onBranchesDropped,
			markStale,
			onSectionOpen,
			isNotifyEnabled,
			patchFavorite
		}) {
			this.#api = api;
			this.#state = state;
			this.#sharedKey = sharedKey;
			this.#setError = setError;
			this.#notify = main_core.Type.isFunction(notify) ? notify : () => {};
			this.#messages = main_core.Type.isPlainObject(messages) ? messages : {};
			this.#onBranchesDropped = onBranchesDropped ?? (() => {});
			this.#markStale = markStale ?? (() => {});
			this.#onSectionOpen = onSectionOpen ?? (() => {});
			this.#isNotifyEnabled = typeof isNotifyEnabled === 'function' ? isNotifyEnabled : () => false;
			this.#patchFavorite = main_core.Type.isFunction(patchFavorite) ? patchFavorite : () => false;
		}
		getSharedChildren(collectionId, parentId = null) {
			const key = this.#sharedKey(collectionId, parentId);
			return this.#state.sharedDocsByParent[key] || [];
		}

		// Nested branches load per parent, exactly like the collection tree; root branches arrive with
		// the section page and paginate globally, so they never report their own loading/next state.
		isSharedChildrenLoading(collectionId, parentId = null) {
			if (parentId === null) {
				return false;
			}
			return this.#state.sharedDocsLoadingByParent[this.#sharedKey(collectionId, parentId)] === true;
		}
		hasNextSharedChildren(collectionId, parentId = null) {
			if (parentId === null) {
				return false;
			}
			return this.#state.sharedDocsHasNextPageByParent[this.#sharedKey(collectionId, parentId)] === true;
		}

		// Whether the branch has actually been read. The favorites block asks it to tell an empty branch
		// (a valid answer) from a branch whose read failed.
		isSharedBranchHydrated(collectionId, parentId) {
			return this.#state.sharedDocsHydratedByParent[this.#sharedKey(collectionId, parentId)] === true;
		}
		toggleSharedDocExpanded(doc) {
			const docId = Number(doc?.id);
			if (!Number.isFinite(docId) || docId <= 0) {
				return;
			}
			const isNextExpanded = !this.#state.expandedDocs[docId];
			this.#state.expandedDocs[docId] = isNextExpanded;
			if (isNextExpanded) {
				void this.prefetchSharedChildren(doc);
			}

			// Closing keeps the descendants' expanded flags, as in the regular tree: both share one namespace.
		}

		// Taken before a read of the section goes out and handed back with its answer, see applySharedBranches().
		sharedReadToken() {
			return this.#state.sharedStaleToken;
		}

		// The remembered open branches of the section, rows and open flags in one block: a flag set without its
		// rows would draw a loader, and the serial refill below would read the branch again. A branch read
		// meanwhile is as fresh as this one and is kept. An answer older than an invalidation is laid in all the
		// same, but not as read: the re-read of the section the invalidation asked for reads it again.
		applySharedBranches(branches, isClosed = () => false, readToken = null) {
			const fresh = readToken === null || readToken === this.#state.sharedStaleToken;
			const arrived = [];
			for (const [key, page] of Object.entries(branches ?? {})) {
				const place = parseSharedKey(key);
				if (place === null || place.parentId === null || !Array.isArray(page?.documents)) {
					continue;
				}
				if (this.#state.sharedDocsHydratedByParent[key] !== true) {
					this.#state.sharedDocsByParent[key] = sortDocuments(page.documents);
					this.#state.sharedDocsCursorByParent[key] = page.nextCursor ?? null;
					this.#state.sharedDocsHasNextPageByParent[key] = Boolean(page.nextCursor);
					this.#state.sharedDocsHydratedByParent[key] = fresh;
					arrived.push(...page.documents);
				}
				if (!isClosed(place.parentId)) {
					this.#state.expandedDocs[place.parentId] = true;
				}
			}
			this.#takeNotifyStates(arrived);
		}

		// Hover/expand entry point — one request per branch, then served from the namespace.
		async prefetchSharedChildren(doc) {
			const collectionId = Number(doc?.collectionId);
			const parentId = Number(doc?.id);
			if (!Number.isFinite(collectionId) || collectionId <= 0 || !Number.isFinite(parentId) || parentId <= 0) {
				return;
			}
			if (this.#state.sharedDocsHydratedByParent[this.#sharedKey(collectionId, parentId)] === true) {
				return;
			}
			await this.loadSharedChildren(collectionId, parentId, false);
		}
		async loadMoreSharedChildren(doc) {
			const collectionId = Number(doc?.collectionId);
			const parentId = Number(doc?.id);
			if (!Number.isFinite(collectionId) || collectionId <= 0 || !Number.isFinite(parentId) || parentId <= 0) {
				return;
			}
			const key = this.#sharedKey(collectionId, parentId);
			if (this.#state.sharedDocsLoadingByParent[key] === true || this.#state.sharedDocsHasNextPageByParent[key] !== true) {
				return;
			}
			await this.loadSharedChildren(collectionId, parentId, true);
		}
		async loadSharedChildren(collectionId, parentId, append = false) {
			const key = this.#sharedKey(collectionId, parentId);
			// Coalesce concurrent first loads (hover + expand fire together on a click).
			if (!append && this.#state.sharedDocsRequestByParent[key]) {
				await this.#state.sharedDocsRequestByParent[key];
				return;
			}
			const request = this.#loadSharedChildrenRequest(collectionId, parentId, append, key);
			if (append) {
				await request;
				return;
			}
			this.#state.sharedDocsRequestByParent[key] = request;
			try {
				await request;
			} finally {
				if (this.#state.sharedDocsRequestByParent[key] === request) {
					delete this.#state.sharedDocsRequestByParent[key];
				}
			}
		}
		async #loadSharedChildrenRequest(collectionId, parentId, append, key) {
			this.#state.sharedDocsLoadingByParent[key] = true;
			try {
				// One page, one request: the server never answers an empty page with a live cursor.
				const cursor = append ? this.#state.sharedDocsCursorByParent[key] || null : null;
				const response = await this.#api.listAccessibleChildren(collectionId, parentId, {
					limit: PAGE_SIZE$1,
					cursor
				});
				const merged = append ? this.#mergeSharedDocs(this.#state.sharedDocsByParent[key] || [], response.items) : response.items;
				this.#state.sharedDocsByParent[key] = sortDocuments(merged);
				this.#state.sharedDocsCursorByParent[key] = response.nextCursor || null;
				this.#state.sharedDocsHasNextPageByParent[key] = response.hasNextPage;
				this.#state.sharedDocsHydratedByParent[key] = true;
				this.#takeNotifyStates(response.items);

				// Detached on purpose: the branch is filled and must stop showing a spinner, its expanded
				// descendants refill behind it.
				void this.#refetchExpandedBranches(this.#state.sharedDocsByParent[key]);
			} catch (error) {
				this.#setError(error?.message || 'Accessible children loading failed', () => this.loadSharedChildren(collectionId, parentId, append), error);
			} finally {
				this.#state.sharedDocsLoadingByParent[key] = false;
			}
		}

		// A branch that stays expanded across a section reload (pull cascade) must fill itself again:
		// the reload drops every nested branch, and without this the user would stare at an empty
		// disclosure until hovering it. Recursion happens naturally — each restored level restores its
		// own expanded children.
		//
		// One branch at a time: a wide expanded tree would otherwise put every branch on the wire at
		// once on every cascade, and each of those requests can itself walk several server pages.
		async #refetchExpandedBranches(docs) {
			for (const doc of docs) {
				if (this.#state.expandedDocs[Number(doc?.id)] === true) {
					// eslint-disable-next-line no-await-in-loop
					await this.prefetchSharedChildren(doc);
				}
			}
		}
		#mergeSharedDocs(current, incoming) {
			const merged = [...current];
			for (const doc of incoming) {
				const index = merged.findIndex(item => Number(item.id) === Number(doc.id));
				if (index >= 0) {
					merged[index] = {
						...merged[index],
						...doc
					};
					continue;
				}
				merged.push(doc);
			}
			return merged;
		}
		async toggleSharedSection() {
			const nextExpanded = !this.#state.sharedSectionExpanded.value;
			this.#state.sharedSectionExpanded.value = nextExpanded;
			if (nextExpanded) {
				// Before the lazy load: what a push marked is read first, and the load joins those reads.
				this.#onSectionOpen(RefreshKey.SHARED);
				await this.ensureSharedLoaded();
			}
		}

		// The re-read of the section a push asked for: only a page already on screen and out of date.
		async reloadStaleSharedSection() {
			if (!this.#state.sharedHydrated.value || !this.#state.sharedStale.value) {
				return;
			}
			await this.loadSharedTree(false);
		}

		// Lazy entry point: the first expand (or the next expand after a pull marked the set stale)
		// triggers the API-03 request; a collapsed section never touches the network.
		async ensureSharedLoaded() {
			if (this.#state.sharedHydrated.value && !this.#state.sharedStale.value) {
				return;
			}
			await this.loadSharedTree(false);
		}
		async loadMoreSharedTree() {
			if (this.#state.sharedLoading.value || !this.#state.sharedHasNextPage.value || this.#state.sharedCursor.value === null) {
				return;
			}
			await this.loadSharedTree(true);
		}
		async loadSharedTree(append = false) {
			// Coalesce concurrent (re)loads — this is what keeps a double-delivered documentAccessCascade
			// (personal channel path 1 + path 2) from firing two overlapping refetches.
			while (!append && this.#state.sharedRequest) {
				await this.#state.sharedRequest;
				if (!this.#state.sharedStale.value) {
					return;
				}

				// Still stale: the read we waited on had already started when the invalidation landed, so
				// its result is out of date. Loop instead of falling through — with several callers parked
				// here they would otherwise each start a read of their own; this way the first one to wake
				// issues it and the rest park on that one.
			}
			const request = this.#loadSharedTreeRequest(append);
			if (append) {
				await request;
				return;
			}
			this.#state.sharedRequest = request;
			try {
				await request;
			} finally {
				if (this.#state.sharedRequest === request) {
					this.#state.sharedRequest = null;
				}
			}
		}
		async #loadSharedTreeRequest(append) {
			this.#state.sharedLoading.value = true;
			// Snapshotted before the request goes out: an invalidation that lands while it is in flight
			// makes the response obsolete on arrival, and clearing the flag then would swallow the cascade
			// for good.
			const staleToken = this.#state.sharedStaleToken;
			if (!append) {
				this.#sharedPageGeneration++;
			}
			const generation = this.#sharedPageGeneration;
			// A first page read meanwhile has replaced the list and its cursor. A next page read past the old
			// cursor would skip the rows a new grant pushed over the page boundary and put the old cursor back,
			// so its answer is dropped: the fresh list offers its own next page.
			const isSuperseded = () => generation !== this.#sharedPageGeneration;
			try {
				// One page, one request: the server never answers an empty page with a live cursor.
				const afterCursor = append ? this.#state.sharedCursor.value : null;
				const response = await this.#api.listAccessibleTree({
					limit: PAGE_SIZE$1,
					afterCursor
				});
				if (isSuperseded()) {
					return;
				}
				this.#hydrateAccessibleTree(response, append);
				this.#takeUnread(response, append);
				this.#state.sharedCursor.value = response.nextCursor || null;
				this.#state.sharedHasNextPage.value = this.#state.sharedCursor.value !== null;
				this.#state.sharedHydrated.value = true;
				// Only when nothing invalidated the section meanwhile: a pull cascade that lands during
				// the read must keep the set stale, so the next expand refetches it.
				if (this.#state.sharedStaleToken === staleToken) {
					this.#state.sharedStale.value = false;
				}
				this.#takeNotifyStates(response.documents);
			} catch (error) {
				if (!isSuperseded()) {
					this.#setError(error?.message || 'Accessible tree loading failed', () => this.loadSharedTree(append), error);
				}
			} finally {
				// The read that superseded this one owns the flag now.
				if (!isSuperseded()) {
					this.#state.sharedLoading.value = false;
				}
			}
		}

		// The page arrives ordered by grant date and must not be re-sorted. Branches are kept: the
		// favorites block reads them from the same namespace.
		#hydrateAccessibleTree(response, append) {
			const documents = Array.isArray(response?.documents) ? response.documents : [];
			const current = append ? this.#state.sharedRootDocs.value : [];
			this.#state.sharedRootDocs.value = this.#mergeSharedDocs(current, documents);
			if (!append) {
				this.#sharedRowsChangedAt = this.#tick();
			}

			// One serial chain over the rows that stand open, not one per row: a cascade on a wide tree
			// would otherwise put the whole section on the wire at once.
			void this.#refetchExpandedBranches(this.#state.sharedRootDocs.value);
		}

		// The count of new rows belongs to the first page; a flagged row on any page says the server knows
		// about new rows at all.
		#takeUnread(response, append) {
			if (!append && main_core.Type.isPlainObject(response?.unread)) {
				this.setSharedUnreadCount(response.unread.count, response.unread.cap);
				this.#state.sharedUnreadKnown.value = true;
			}
			const documents = Array.isArray(response?.documents) ? response.documents : [];
			if (documents.some(doc => doc?.isUnread === true)) {
				this.#state.sharedUnreadKnown.value = true;
			}
		}

		// A count above zero is the server's word that new rows are there, even before the list is read: the "..."
		// of a collapsed section offers to take its dot away.
		setSharedUnreadCount(count, cap = 0) {
			this.#sharedCountChangedAt = this.#tick();
			this.#state.sharedUnreadCount.value = Math.max(0, Number(count) || 0);
			this.#state.sharedUnreadCountCap.value = Math.max(0, Number(cap) || 0);
			if (this.#state.sharedUnreadCount.value > 0) {
				this.#state.sharedUnreadKnown.value = true;
			}
		}

		// No count from the server leaves the emptiness of the section unknown, which is not the same as zero.
		setSharedCount(count, cap = 0) {
			if (count === null || count === undefined) {
				this.#state.sharedCount.value = 0;
				this.#state.sharedCountCap.value = 0;
				this.#state.sharedCountKnown.value = false;
				return;
			}
			this.#state.sharedCount.value = Math.max(0, Number(count) || 0);
			this.#state.sharedCountCap.value = Math.max(0, Number(cap) || 0);
			this.#state.sharedCountKnown.value = true;
		}

		// The article was opened in this tab. At the cap the real number is unknown, so it is left for the
		// server to correct.
		markSharedOpened(docId) {
			const id = Number(docId);
			const roots = this.#state.sharedRootDocs.value;
			if (!roots.some(doc => Number(doc.id) === id && doc.isUnread === true)) {
				return;
			}
			this.#state.sharedRootDocs.value = roots.map(doc => Number(doc.id) === id ? {
				...doc,
				isUnread: false
			} : doc);
			this.#sharedRowChangedAt.set(id, this.#tick());
			const count = this.#state.sharedUnreadCount.value;
			if (count > 0 && count < this.#state.sharedUnreadCountCap.value) {
				this.#state.sharedUnreadCount.value = count - 1;
				this.#sharedCountChangedAt = this.#tick();
			}
		}
		async markAllSharedSeen() {
			const cleared = new Set();
			this.#state.sharedRootDocs.value = this.#state.sharedRootDocs.value.map(doc => {
				if (doc.isUnread !== true) {
					return doc;
				}
				cleared.add(Number(doc.id));
				return {
					...doc,
					isUnread: false
				};
			});
			const count = this.#state.sharedUnreadCount.value;
			this.#state.sharedUnreadCount.value = 0;
			const clearedAt = this.#tick();
			try {
				await this.#api.markAllSharedSeen();
			} catch (error) {
				// The dots and the count come back where nothing newer was told meanwhile: there its word stays.
				if (this.#sharedRowsChangedAt < clearedAt) {
					this.#state.sharedRootDocs.value = this.#state.sharedRootDocs.value.map(doc => {
						const id = Number(doc.id);
						const untouched = (this.#sharedRowChangedAt.get(id) ?? 0) < clearedAt;
						return cleared.has(id) && untouched && doc.isUnread !== true ? {
							...doc,
							isUnread: true
						} : doc;
					});
				}
				if (this.#sharedCountChangedAt < clearedAt) {
					this.#state.sharedUnreadCount.value = count;
				}
				this.#notify(this.#messages.sharedMarkAllFailed || error?.message || '');
			}
		}
		#tick() {
			this.#sharedUnreadClock++;
			return this.#sharedUnreadClock;
		}

		// Personal push: the new count and the rows that changed state. The list is not read for it.
		applySharedUnreadChange(params) {
			this.setSharedUnreadCount(params?.count, params?.cap);
			this.#state.sharedUnreadKnown.value = true;

			// "Mark all as seen" on another page of the reader: no row of the section stays new.
			if (params?.allRead === true) {
				this.#state.sharedRootDocs.value = this.#state.sharedRootDocs.value.map(doc => doc.isUnread === true ? {
					...doc,
					isUnread: false
				} : doc);
				this.#sharedRowsChangedAt = this.#tick();
				return;
			}
			const read = this.#idSet(params?.read);
			const unread = this.#idSet(params?.unread);
			if (read.size === 0 && unread.size === 0) {
				return;
			}
			const changedAt = this.#tick();
			for (const id of [...read, ...unread]) {
				this.#sharedRowChangedAt.set(id, changedAt);
			}
			this.#state.sharedRootDocs.value = this.#state.sharedRootDocs.value.map(doc => {
				const id = Number(doc.id);
				if (unread.has(id)) {
					return doc.isUnread === true ? doc : {
						...doc,
						isUnread: true
					};
				}
				if (read.has(id)) {
					return doc.isUnread === true ? {
						...doc,
						isUnread: false
					} : doc;
				}
				return doc;
			});
		}
		#idSet(ids) {
			const set = new Set();
			for (const rawId of Array.isArray(ids) ? ids : []) {
				const id = Number(rawId);
				if (Number.isInteger(id) && id > 0) {
					set.add(id);
				}
			}
			return set;
		}

		// Pull cascade of a document-level ACL change. Arrives on the personal
		// channel (the receiver has no collection VIEW, so no NOTE_COLLECTION_* watch). A collapsed
		// section only marks itself stale - the refetch is deferred to the next expand (lazy). Both
		// the documentIds and requestRefetch shapes reload just the section, never the whole sidebar:
		// API-03 is a single flat-paginated endpoint, so a surgical per-branch refetch is not possible.
		// Returns whether the cascade concerns the section, i.e. whether favorites need a re-read too.
		applyDocumentAccessCascade(params) {
			if (!params || typeof params !== 'object') {
				return false;
			}
			const collectionId = Number(params.collectionId);
			if (!Number.isFinite(collectionId) || collectionId <= 0) {
				return false;
			}

			// Document grants inside a base the user can view cannot change this section, and the cascade
			// is also broadcast to every viewer of the base.
			if (this.#viewsCollection(collectionId)) {
				return false;
			}

			// A grant narrowed on an ancestor takes its descendants out of the tree while the ancestor
			// itself stays a branch root, so the nested branches must be re-read, not just the page.
			this.#invalidateSection(true);
			return true;
		}

		// Bases beyond the loaded pages read as not viewable: at worst an extra re-read.
		#viewsCollection(collectionId) {
			const collections = this.#state.collections.value || [];
			return collections.some(collection => Number(collection.id) === collectionId);
		}

		// Tree events that arrive on the personal channel carry sharedScope and are applied in place,
		// exactly like the collection tree applies its own pull events - a rename or a new child must
		// not cost a section reload. Only changes that can move a branch ROOT in or out of the
		// accessible set fall back to a refetch: roots are derived server-side (a granted node whose
		// parent is outside the set), so no local patch can place them correctly.
		// A push names only what changed: a rename carries no emoji, an emoji change carries no title.
		applySharedDocumentUpdate(params) {
			const documentId = Number(params?.documentId);
			if (!Number.isFinite(documentId) || documentId <= 0) {
				return false;
			}
			const patch = {};
			if (main_core.Type.isStringFilled(params.title)) {
				patch.title = params.title;
			}
			if ('emoji' in params) {
				patch.emoji = main_core.Type.isStringFilled(params.emoji) ? params.emoji : null;
			}
			if (Object.keys(patch).length === 0) {
				return false;
			}

			// Top-level rows and branches alike; neither field affects ordering, so nothing is re-sorted.
			const patched = this.#patchSharedDocument(documentId, patch);
			// A grant recipient learns of the change on this channel only, the row of his favorites included.
			const favoriteChanged = this.#patchFavorite('document', documentId, patch);
			return patched || favoriteChanged;
		}

		// The bell states come with the rows themselves, so a row is drawn with its bell at once. A state
		// already known is kept: it may be a toggle newer than the page that brings the row.
		#takeNotifyStates(documents) {
			if (!this.#isNotifyEnabled() || !Array.isArray(documents)) {
				return;
			}
			for (const doc of documents) {
				const key = String(Number(doc?.id));
				if (main_core.Type.isPlainObject(doc?.notify) && this.#state.favoritesCoverage[key] === undefined) {
					this.#state.favoritesCoverage[key] = doc.notify;
				}
			}
		}

		// documentCreate / documentRestore: a node appears inside an already granted subtree. A node created
		// next to a sibling (a copy under its original) moves the rows below it, and their places come along -
		// or, too many to name, requestRefetch says the branch has to be read again.
		applySharedDocumentUpsert(params) {
			const documentId = Number(params?.documentId);
			const collectionId = Number(params?.collectionId);
			if (!Number.isFinite(documentId) || documentId <= 0 || !Number.isFinite(collectionId) || collectionId <= 0) {
				return false;
			}
			if (params?.requestRefetch === true) {
				this.#invalidateSection(true);
				return true;
			}
			this.#applySharedPositions(params?.affectedPositions);
			const parentId = params?.parentId == null ? null : Number(params.parentId);
			if (parentId === null || !Number.isFinite(parentId) || parentId <= 0) {
				this.#invalidateSection();
				return true;
			}

			// The parent's disclosure must appear even when its branch has never been opened.
			this.#patchSharedDocument(parentId, {
				hasChildren: true
			});
			const key = this.#sharedKey(collectionId, parentId);
			if (this.#state.sharedDocsHydratedByParent[key] !== true) {
				// Branch not opened yet — the fetch happens on expand, the disclosure above is enough.
				return true;
			}
			const bucket = this.#state.sharedDocsByParent[key] || [];
			const node = {
				id: documentId,
				collectionId,
				parentId,
				position: Number.isFinite(Number(params?.position)) ? Number(params.position) : 0,
				title: typeof params?.title === 'string' ? params.title : '',
				emoji: main_core.Type.isStringFilled(params?.emoji) ? params.emoji : null,
				hasChildren: params?.hasChildren === true
			};
			const index = bucket.findIndex(item => Number(item.id) === documentId);
			const merged = [...bucket];
			if (index >= 0) {
				merged[index] = {
					...merged[index],
					...node
				};
			} else {
				merged.push(node);
			}
			this.#state.sharedDocsByParent[key] = sortDocuments(merged);
			return true;
		}

		// documentArchive / documentDelete / collectionArchive / collectionDelete: the ids leave the
		// accessible tree. The payload carries whole subtrees, so descendants arrive with their root.
		applySharedDocumentRemoval(params) {
			const collectionId = Number(params?.collectionId);
			if (!Number.isFinite(collectionId) || collectionId <= 0) {
				return false;
			}
			if (params?.requestRefetch === true) {
				// Too many ids to name, so what left the tree is unknown: the nested branches are as
				// suspect as the page.
				this.#invalidateSection(true);
				return true;
			}
			const documentIds = Array.isArray(params?.documentIds) ? params.documentIds : [];
			if (documentIds.length === 0) {
				return false;
			}
			const orphanedParents = new Set();
			let removed = false;
			for (const rawId of documentIds) {
				const documentId = Number(rawId);
				if (!Number.isFinite(documentId) || documentId <= 0) {
					continue;
				}
				const roots = this.#state.sharedRootDocs.value;
				if (roots.some(doc => Number(doc.id) === documentId)) {
					this.#state.sharedRootDocs.value = roots.filter(doc => Number(doc.id) !== documentId);
					removed = true;
				}
				for (const [key, docs] of Object.entries(this.#state.sharedDocsByParent)) {
					const index = docs.findIndex(doc => Number(doc.id) === documentId);
					if (index < 0) {
						continue;
					}
					const parentId = docs[index].parentId == null ? null : Number(docs[index].parentId);
					this.#state.sharedDocsByParent[key] = docs.filter(doc => Number(doc.id) !== documentId);
					removed = true;
					if (parentId !== null && parentId > 0) {
						orphanedParents.add(parentId);
					}
				}

				// The removed node may have parented a hydrated branch — drop it so a later expand of a
				// restored node does not render children swept together with it.
				this.#dropSharedBranch(collectionId, documentId);
				delete this.#state.expandedDocs[documentId];
			}

			// A parent that just lost its last visible child must lose its disclosure too.
			for (const parentId of orphanedParents) {
				const key = this.#sharedKey(collectionId, parentId);
				if ((this.#state.sharedDocsByParent[key] || []).length === 0) {
					this.#patchSharedDocument(parentId, {
						hasChildren: false
					});
				}
			}
			return removed;
		}

		// A base came back out of the bin, bringing documents back into the accessible tree. Which ones
		// is not something a local patch can decide - a document thrown away before the base stayed in
		// the bin - so the section is re-read, nested branches included.
		applySharedCollectionRestore(params) {
			const collectionId = Number(params?.collectionId);
			if (!Number.isFinite(collectionId) || collectionId <= 0) {
				return false;
			}
			this.#invalidateSection(true);
			return true;
		}

		// The base was removed for good. No ids travel with that push - the base is the whole address -
		// so its top-level documents and every branch hydrated under it go at once.
		applySharedCollectionDropped(params) {
			const collectionId = Number(params?.collectionId);
			if (!Number.isFinite(collectionId) || collectionId <= 0) {
				return false;
			}
			let dropped = false;
			for (const key of Object.keys(this.#state.sharedDocsByParent)) {
				const coordinates = parseSharedKey(key);
				if (coordinates === null || coordinates.collectionId !== collectionId) {
					continue;
				}
				for (const doc of this.#state.sharedDocsByParent[key]) {
					delete this.#state.expandedDocs[Number(doc.id)];
				}
				this.#dropSharedBranch(collectionId, coordinates.parentId);
				dropped = true;
			}
			const roots = this.#state.sharedRootDocs.value;
			const nextRoots = roots.filter(doc => Number(doc.collectionId) !== collectionId);
			if (nextRoots.length !== roots.length) {
				this.#state.sharedRootDocs.value = nextRoots;
				dropped = true;
			}
			return dropped;
		}
		#applySharedPositions(entries) {
			if (!Array.isArray(entries) || entries.length === 0) {
				return;
			}
			const positionById = new Map();
			for (const entry of entries) {
				const id = Number(entry?.id);
				const position = Number(entry?.position);
				if (Number.isInteger(id) && id > 0 && Number.isFinite(position)) {
					positionById.set(id, position);
				}
			}
			for (const [key, docs] of Object.entries(this.#state.sharedDocsByParent)) {
				if (!docs.some(doc => positionById.has(Number(doc.id)))) {
					continue;
				}
				this.#state.sharedDocsByParent[key] = sortDocuments(docs.map(doc => positionById.has(Number(doc.id)) ? {
					...doc,
					position: positionById.get(Number(doc.id))
				} : doc));
			}
		}

		// A document may be both a top-level row and inside a branch, so both are patched.
		#patchSharedDocument(documentId, patch) {
			let patched = false;
			const roots = this.#state.sharedRootDocs.value;
			if (roots.some(doc => Number(doc.id) === documentId)) {
				this.#state.sharedRootDocs.value = roots.map(doc => Number(doc.id) === documentId ? {
					...doc,
					...patch
				} : doc);
				patched = true;
			}
			for (const docs of Object.values(this.#state.sharedDocsByParent)) {
				const index = docs.findIndex(doc => Number(doc.id) === documentId);
				if (index >= 0) {
					docs[index] = {
						...docs[index],
						...patch
					};
					patched = true;
				}
			}
			return patched;
		}
		#dropSharedBranch(collectionId, parentId) {
			const key = this.#sharedKey(collectionId, parentId);
			delete this.#state.sharedDocsByParent[key];
			delete this.#state.sharedDocsHydratedByParent[key];
			delete this.#state.sharedDocsHasNextPageByParent[key];
			delete this.#state.sharedDocsCursorByParent[key];
		}

		// `staleNested` is for the events that can change what a branch HOLDS rather than merely add a
		// root: those have to reach the nested branches too, and the page alone never does.
		#invalidateSection(staleNested = false) {
			this.markSharedStale();
			// Before the page, and regardless of whether this section is on screen: the marks are what make
			// the nested branches re-read at all (see #staleNestedBranches), and they are drawn elsewhere too.
			if (staleNested) {
				this.#staleNestedBranches();
			}

			// A collapsed or never hydrated section is read on the next expand (lazy).
			this.#markStale(RefreshKey.SHARED);
		}

		// An access change lands on a subtree, not on a page: a descendant can lose the grant
		// it was held by while its parent keeps one of its own. The page re-reads branch ROOTS and drops
		// only the branches it re-reads, so every nested branch stayed hydrated and kept showing a child
		// whose access had just been taken away - here, and in the favorites block, which draws its
		// branches out of this very namespace.
		//
		// Rows are deliberately left in place: what is on screen holds until its replacement arrives, so
		// a branch that is still granted does not blink. Only the hydration marks go - and they are what
		// makes the readers actually go back to the server, because the branch loader is a prefetch and
		// returns at once on a branch it believes it already holds.
		#staleNestedBranches() {
			const branches = [];
			for (const key of Object.keys(this.#state.sharedDocsHydratedByParent)) {
				const coordinates = parseSharedKey(key);
				// Root branches belong to the page and are re-read by it.
				if (coordinates === null || coordinates.parentId === null) {
					continue;
				}
				delete this.#state.sharedDocsHydratedByParent[key];
				branches.push(coordinates);
			}
			if (branches.length > 0) {
				this.#onBranchesDropped(branches);
			}
		}
		markSharedStale() {
			this.#state.sharedStale.value = true;
			this.#state.sharedStaleToken++;
		}
	}

	class SidebarCollectionActions {
		#api;
		#state;
		#setError;
		#setGlobalPermissions;
		#removeBranch;
		#refreshCollectionWatches;
		#patchFavorite;
		#markListStale;
		#markAccessStale;
		constructor({
			api,
			state,
			setError,
			setGlobalPermissions,
			removeBranch,
			refreshCollectionWatches,
			patchFavorite = () => false,
			markListStale = null,
			markAccessStale = null
		}) {
			this.#api = api;
			this.#state = state;
			this.#setError = setError;
			this.#setGlobalPermissions = setGlobalPermissions;
			this.#removeBranch = removeBranch;
			this.#patchFavorite = patchFavorite;
			this.#refreshCollectionWatches = typeof refreshCollectionWatches === 'function' ? refreshCollectionWatches : () => {};
			// Every push that changes which bases the reader has asks for one re-read of the list, through the
			// refresh coordinator of the store: a base shared with him arrives as its creation and then as the
			// change of its access, and both are answered by the same read.
			this.#markListStale = main_core.Type.isFunction(markListStale) ? markListStale : () => this.reloadCollectionList();
			// The rights of a base are read the same way, one key per base.
			this.#markAccessStale = main_core.Type.isFunction(markAccessStale) ? markAccessStale : collectionId => {
				this.refreshCollectionAccess(collectionId).catch(error => {
					console.error('[NOTE PULL SIDEBAR] capability refresh failed', collectionId, error);
				});
			};
		}
		insertCollectionLocal(collection) {
			if (!collection) {
				return null;
			}
			const normalizedId = Number(collection.id);
			if (!Number.isFinite(normalizedId) || normalizedId <= 0) {
				return null;
			}
			const nextItem = {
				...collection,
				id: normalizedId,
				name: String(collection.name || ''),
				position: Number.isFinite(Number(collection.position)) ? Number(collection.position) : 0
			};
			this.#state.collections.value = this.#mergeCollections(this.#state.collections.value, [nextItem]);
			return nextItem;
		}
		#sortCollections(items) {
			return [...items].sort((a, b) => {
				const leftPos = Number(a?.position || 0);
				const rightPos = Number(b?.position || 0);
				if (leftPos !== rightPos) {
					return rightPos - leftPos;
				}
				return Number(b?.id || 0) - Number(a?.id || 0);
			});
		}
		#mergeCollections(base, incoming) {
			const byId = new Map();
			for (const item of base) {
				const id = Number(item?.id);
				if (Number.isInteger(id) && id > 0) {
					byId.set(id, item);
				}
			}
			for (const item of incoming) {
				const id = Number(item?.id);
				if (!Number.isInteger(id) || id <= 0) {
					continue;
				}
				byId.set(id, byId.has(id) ? {
					...byId.get(id),
					...item
				} : item);
			}
			return this.#sortCollections([...byId.values()]);
		}
		updateCollectionLocal(collectionId, patch = {}) {
			const normalizedId = Number(collectionId);
			if (!Number.isFinite(normalizedId) || normalizedId <= 0) {
				return false;
			}
			const index = this.#state.collections.value.findIndex(item => Number(item.id) === normalizedId);
			if (index >= 0) {
				const next = [...this.#state.collections.value];
				next[index] = {
					...next[index],
					...patch
				};
				this.#state.collections.value = next;
			}

			// A favorite base may be absent from the loaded pages. The row of the favorites block keeps its own copy of the name and the emoji (see patchFavorite).
			const favoriteFields = {
				title: patch.name
			};
			if ('emoji' in patch) {
				favoriteFields.emoji = patch.emoji;
			}
			const patchedFavorite = this.#patchFavorite('collection', normalizedId, favoriteFields);
			return index >= 0 || patchedFavorite;
		}

		// The global copy flagged granteesNotified has been answered by personalCollectionCreate already, or
		// the base is not the reader's to see. Without the flag it is the only signal there is.
		applyCollectionCreate(params) {
			if (params?.granteesNotified === true) {
				return;
			}
			this.#markListStale();
		}
		applyPersonalCollectionCreate() {
			this.#markListStale();
		}
		applyCollectionDelete(params) {
			if (!params) {
				return false;
			}
			const collectionId = Number(params.collectionId);
			if (!Number.isInteger(collectionId) || collectionId <= 0) {
				return false;
			}
			return this.removeCollectionLocal(collectionId);
		}
		applyCollectionArchive(params) {
			if (!params) {
				return false;
			}
			const collectionId = Number(params.collectionId);
			if (!Number.isInteger(collectionId) || collectionId <= 0) {
				return false;
			}

			// Archived collection lives on under /note/archive/ — lazy-refetch when user opens that view.
			return this.removeCollectionLocal(collectionId);
		}
		applyCollectionRestore(params) {
			if (!params) {
				return null;
			}
			const collectionId = Number(params.collectionId);
			if (!Number.isInteger(collectionId) || collectionId <= 0) {
				return null;
			}
			const inserted = this.insertCollectionLocal({
				id: collectionId,
				name: typeof params.name === 'string' ? params.name : '',
				position: Number.isFinite(Number(params.position)) ? Number(params.position) : 0,
				policyLevel: Number.isFinite(Number(params.policyLevel)) ? Number(params.policyLevel) : 0,
				emoji: main_core.Type.isStringFilled(params.emoji) ? params.emoji : null
			});
			if (inserted) {
				this.#refreshCollectionWatches();
			}
			return inserted;
		}

		// The base came back out of the bin. The same command arrives twice: the global payload names the
		// base, the collection one names the documents that came back with it. Only the first is this
		// method's business, and it is the only one carrying a name.
		applyCollectionRestoreFromBin(params) {
			if (!params || !main_core.Type.isString(params.name)) {
				return null;
			}
			if (params.isArchived === true) {
				// An archived base comes back to /note/archive/, not to the list.
				return null;
			}
			return this.applyCollectionRestore(params);
		}

		// The base is gone for good. It already left the list when it went to the bin, but a client that
		// was not listening then still shows it, so the removal is repeated rather than assumed.
		applyCollectionHardDelete(params) {
			return this.applyCollectionDelete(params);
		}
		applyCollectionCapabilities(params) {
			const collectionId = Number(params?.collectionId);
			if (!Number.isInteger(collectionId) || collectionId <= 0) {
				return;
			}
			this.#markAccessStale(collectionId);
		}
		applyCollectionListInvalidated() {
			this.#markListStale();
		}
		patchCollectionCapabilities(collectionId, capabilities) {
			const normalizedId = Number(collectionId);
			if (!Number.isInteger(normalizedId) || normalizedId <= 0) {
				return false;
			}
			const patch = {};
			if (typeof capabilities.policyLevel === 'string') {
				patch.policyLevel = capabilities.policyLevel;
			}
			if (typeof capabilities.canEditCollection === 'boolean') {
				patch.canEditCollection = capabilities.canEditCollection;
			}
			if (typeof capabilities.canManagePermissions === 'boolean') {
				patch.canManagePermissions = capabilities.canManagePermissions;
			}
			if (Object.keys(patch).length === 0) {
				return false;
			}
			return this.updateCollectionLocal(normalizedId, patch);
		}

		// The re-read a push asked for: the rights of the reader on the base as they are now. A failed read
		// throws, so the push stays unanswered and is read again.
		async refreshCollectionAccess(collectionId) {
			const access = await this.#api.getMyCollectionAccess(collectionId);
			if (!access) {
				return;
			}
			if (access.level === 'none') {
				// Lost-access path: collection drops out of the sidebar; /shared/ takes over via list-invalidation.
				this.removeCollectionLocal(collectionId);
				return;
			}
			this.patchCollectionCapabilities(collectionId, {
				policyLevel: access.policyLevel,
				canEditCollection: access.canEditCollection,
				canManagePermissions: access.canManagePermissions
			});
		}

		// The re-read a push asked for: the first page again, and the pull tags of what it brought.
		async reloadCollectionList() {
			await this.loadCollections(false);
			this.#refreshCollectionWatches();
		}
		applyCollectionUpdate(params) {
			if (!params) {
				return false;
			}
			const collectionId = Number(params.collectionId);
			if (!Number.isInteger(collectionId) || collectionId <= 0) {
				return false;
			}

			// A push names only what changed: a rename carries no emoji, an emoji change carries no name.
			const patch = {};
			if (typeof params.name === 'string') {
				patch.name = params.name;
			}
			if ('emoji' in params) {
				patch.emoji = main_core.Type.isStringFilled(params.emoji) ? params.emoji : null;
			}
			if (Object.keys(patch).length === 0) {
				return false;
			}
			return this.updateCollectionLocal(collectionId, patch);
		}
		removeCollectionLocal(collectionId) {
			const normalizedId = Number(collectionId);
			if (!Number.isFinite(normalizedId) || normalizedId <= 0) {
				return false;
			}
			const nextCollections = this.#state.collections.value.filter(item => Number(item.id) !== normalizedId);
			if (nextCollections.length === this.#state.collections.value.length) {
				return false;
			}
			this.#state.collections.value = nextCollections;
			this.#state.collectionsCursor.value = null;
			const keyPrefix = `${normalizedId}:`;
			const docIdsToCollapse = [];
			for (const [key, docs] of Object.entries(this.#state.docsByParent)) {
				if (!key.startsWith(keyPrefix)) {
					continue;
				}
				if (Array.isArray(docs)) {
					for (const doc of docs) {
						const docId = Number(doc?.id);
						if (Number.isInteger(docId) && docId > 0) {
							docIdsToCollapse.push(docId);
						}
					}
				}
				const [, parentToken] = key.split(':');
				const parentId = parentToken === 'root' ? null : Number(parentToken);
				this.#removeBranch(normalizedId, parentId);
			}
			for (const docId of docIdsToCollapse) {
				delete this.#state.expandedDocs[docId];
			}
			if (this.#state.selectedCollectionId.value === normalizedId) {
				this.#state.selectedCollectionId.value = null;
				this.#state.selectedDocId.value = null;
			}
			return true;
		}
		moveCollectionLocal(dragId, targetId, placement) {
			const list = this.#state.collections.value.filter(item => Number(item.id) !== dragId);
			const dragItem = this.#state.collections.value.find(item => Number(item.id) === dragId);
			if (!dragItem) {
				return;
			}
			const targetIndex = list.findIndex(item => Number(item.id) === targetId);
			if (targetIndex < 0) {
				return;
			}

			// Synthesise a position above/below the target so the optimistic order matches the
			// upcoming server response. The server returns authoritative values via applyCollectionPositions.
			const beforeItem = placement === 'before' ? list[targetIndex - 1] ?? null : list[targetIndex];
			const afterItem = placement === 'before' ? list[targetIndex] : list[targetIndex + 1] ?? null;
			const beforePos = beforeItem ? Number(beforeItem.position) : null;
			const afterPos = afterItem ? Number(afterItem.position) : null;
			let optimisticPosition;
			if (beforePos !== null && afterPos !== null) {
				optimisticPosition = Math.floor((beforePos + afterPos) / 2);
			} else if (beforePos !== null) {
				optimisticPosition = beforePos - 1;
			} else if (afterPos !== null) {
				optimisticPosition = afterPos + 1;
			} else {
				optimisticPosition = Number(dragItem.position) || 0;
			}
			const insertIndex = placement === 'before' ? targetIndex : targetIndex + 1;
			list.splice(insertIndex, 0, {
				...dragItem,
				position: optimisticPosition
			});
			this.#state.collections.value = this.#sortCollections(list);
			this.#state.collectionsCursor.value = null;
		}
		applyCollectionPositions(entries) {
			if (!Array.isArray(entries) || entries.length === 0) {
				return;
			}
			const patchById = new Map();
			for (const entry of entries) {
				const id = Number(entry?.id);
				const position = Number(entry?.position);
				if (!Number.isInteger(id) || id <= 0 || !Number.isFinite(position)) {
					continue;
				}
				patchById.set(id, position);
			}
			if (patchById.size === 0) {
				return;
			}
			const next = this.#state.collections.value.map(item => {
				const id = Number(item?.id);
				return patchById.has(id) ? {
					...item,
					position: patchById.get(id)
				} : item;
			});
			this.#state.collections.value = this.#sortCollections(next);
		}
		async applyCollectionMove(params) {
			if (!params) {
				return;
			}
			if (params.requestRefetch === true) {
				await this.loadCollections(false);
				return;
			}
			const entries = Array.isArray(params.affectedPositions) ? params.affectedPositions : [];
			if (entries.length > 0) {
				this.applyCollectionPositions(entries);
			}
		}
		async loadCollections(append = false, {
			throughId = null
		} = {}) {
			this.#state.collectionsLoading.value = true;
			try {
				const effectiveAppend = append && this.#state.collectionsCursor.value !== null;
				const cursor = effectiveAppend ? this.#state.collectionsCursor.value : null;
				const response = await this.#api.listCollections({
					limit: PAGE_SIZE$1,
					cursor,
					throughId
				});
				if (this.#setGlobalPermissions && response?.permissions) {
					this.#setGlobalPermissions(response.permissions);
				}
				this.#state.collections.value = this.#mergeCollections(this.#state.collections.value, response.items);
				this.#state.collectionsCursor.value = response.nextCursor;
				this.#state.collectionsHasNextPage.value = response.hasNextPage;
				return true;
			} catch (error) {
				this.#setError(error?.message || 'Collections loading failed', () => this.loadCollections(append), error);
				return false;
			} finally {
				this.#state.collectionsLoading.value = false;
			}
		}
	}

	class SidebarDocumentActions {
		#api;
		#state;
		#queries;
		#keyOf;
		#normalizeParentId;
		#setBranchDocs;
		#removeBranch;
		#setError;
		#patchFavorite;
		constructor({
			api,
			state,
			queries,
			keyOf,
			normalizeParentId,
			setBranchDocs,
			removeBranch,
			setError,
			patchFavorite = () => false
		}) {
			this.#api = api;
			this.#state = state;
			this.#queries = queries;
			this.#keyOf = keyOf;
			this.#normalizeParentId = normalizeParentId;
			this.#setBranchDocs = setBranchDocs;
			this.#patchFavorite = patchFavorite;
			this.#removeBranch = removeBranch;
			this.#setError = setError;
		}
		invalidateChildren(collectionId, parentId = null) {
			const key = this.#keyOf(collectionId, parentId);
			this.#state.docsHydratedByParent[key] = false;
			this.#state.docsStaleByParent[key] = true;
			this.#state.docsOffsetByParent[key] = 0;
			this.#state.docsCursorByParent[key] = null;
			this.#state.docsHasNextPageByParent[key] = true;
		}

		// Hard reset for a branch: drop cached docs in addition to cursor/hydration flags.
		// Used by realtime handlers when the server signals a branch needs full refetch.
		invalidateBranch(collectionId, parentId = null) {
			const key = this.#keyOf(collectionId, parentId);
			this.#state.docsByParent[key] = [];
			this.#state.docsHydratedByParent[key] = false;
			this.#state.docsStaleByParent[key] = true;
			this.#state.docsOffsetByParent[key] = 0;
			this.#state.docsCursorByParent[key] = null;
			this.#state.docsHasNextPageByParent[key] = true;
		}
		invalidateAllChildren() {
			for (const key of Object.keys(this.#state.docsHydratedByParent)) {
				this.#state.docsHydratedByParent[key] = false;
				this.#state.docsStaleByParent[key] = true;
				this.#state.docsOffsetByParent[key] = 0;
				this.#state.docsCursorByParent[key] = null;
				this.#state.docsHasNextPageByParent[key] = true;
			}
		}

		// Cascade reset for an entire collection — used when a cascade push requests refetch
		// and the loaded sub-branches under the root must also be invalidated.
		invalidateCollectionTree(collectionId) {
			const cid = Number(collectionId);
			if (!Number.isFinite(cid) || cid <= 0) {
				return;
			}
			const prefix = `${cid}:`;
			for (const key of Object.keys(this.#state.docsByParent)) {
				if (!key.startsWith(prefix)) {
					continue;
				}
				this.#state.docsByParent[key] = [];
				this.#state.docsHydratedByParent[key] = false;
				this.#state.docsStaleByParent[key] = true;
				this.#state.docsOffsetByParent[key] = 0;
				this.#state.docsCursorByParent[key] = null;
				this.#state.docsHasNextPageByParent[key] = true;
			}
		}

		// Drop child-branch caches keyed by every id in `parentIds` — used after cascade
		// archive/delete so loaded sub-branches under each removed doc are also flushed.
		invalidateBranchesByParentIds(collectionId, parentIds) {
			const cid = Number(collectionId);
			if (!Number.isFinite(cid) || cid <= 0 || !Array.isArray(parentIds)) {
				return;
			}
			for (const rawId of parentIds) {
				const pid = Number(rawId);
				if (!Number.isFinite(pid) || pid <= 0) {
					continue;
				}
				const key = this.#keyOf(cid, pid);
				if (this.#state.docsByParent[key] === undefined) {
					continue;
				}
				this.#state.docsByParent[key] = [];
				this.#state.docsHydratedByParent[key] = false;
				this.#state.docsStaleByParent[key] = true;
				this.#state.docsOffsetByParent[key] = 0;
				this.#state.docsCursorByParent[key] = null;
				this.#state.docsHasNextPageByParent[key] = true;
			}
		}

		/**
		 * A parent carries two marks of its branch: whether anything lies inside, and how many. The row of
		 * the sidebar only ever asks the first, but the same node is drawn as a card in the block of nested
		 * documents, and the sole of a card prints the number - so the two are written together. Left to
		 * the server alone, the number came back only with the next reload of the page.
		 */
		#setParentHasChildren(collectionId, parentId, value) {
			const normalizedParentId = this.#normalizeParentId(parentId);
			if (normalizedParentId === null) {
				return;
			}
			const hasChildren = Boolean(value);
			this.#updateDocumentInCollection(collectionId, doc => {
				if (Number(doc.id) !== Number(normalizedParentId)) {
					return doc;
				}

				// Nothing inside means nothing to count; "there are some" says nothing about how many, so
				// the number already known stays as it is.
				const childCount = hasChildren ? Number(doc.childCount) || 0 : 0;
				if (Boolean(doc.hasChildren) === hasChildren && (Number(doc.childCount) || 0) === childCount) {
					return doc;
				}
				return {
					...doc,
					hasChildren,
					childCount
				};
			});
		}

		// One document more or less inside the parent. The count never goes below zero: a branch whose
		// number was never read answers zero, and a removal out of it must not turn that into a negative.
		#shiftParentChildCount(collectionId, parentId, delta) {
			const normalizedParentId = this.#normalizeParentId(parentId);
			if (normalizedParentId === null || delta === 0) {
				return;
			}
			this.#updateDocumentInCollection(collectionId, doc => {
				if (Number(doc.id) !== Number(normalizedParentId)) {
					return doc;
				}
				const current = Number(doc.childCount) || 0;
				const next = Math.max(0, current + delta);
				if (next === current) {
					return doc;
				}
				return {
					...doc,
					childCount: next,
					hasChildren: next > 0
				};
			});
		}
		setParentHasChildrenLocal(collectionId, parentId, value) {
			this.#setParentHasChildren(collectionId, parentId, value);
		}
		insertDocumentLocal(doc, options = {}) {
			const normalized = normalizeDocumentForStore(doc, this.#normalizeParentId);
			if (!normalized) {
				return null;
			}
			const parentId = this.#normalizeParentId(normalized.parentId);
			// A document the store has never seen is one more inside its parent; an upsert of one it
			// already holds is the same document arriving twice and changes no count. Asked before the
			// branch is touched, while the answer still describes the state the parent's number was read in.
			const isNewToStore = !this.#queries.isDocumentLoadedAnywhere(Number(normalized.id));
			if (!this.#queries.isBranchLoaded(normalized.collectionId, parentId) && !options.forceCreateBranch) {
				if (parentId !== null) {
					if (isNewToStore) {
						this.#shiftParentChildCount(normalized.collectionId, parentId, 1);
					}
					this.#setParentHasChildren(normalized.collectionId, parentId, true);
				}
				return normalized;
			}
			const key = this.#keyOf(normalized.collectionId, parentId);
			const docs = [...(this.#state.docsByParent[key] || [])];
			const existingIndex = docs.findIndex(item => Number(item.id) === Number(normalized.id));
			if (existingIndex >= 0) {
				docs[existingIndex] = {
					...docs[existingIndex],
					...normalized
				};
			} else {
				docs.push(normalized);
			}
			this.#setBranchDocs(normalized.collectionId, parentId, sortDocuments(docs));
			if (parentId !== null) {
				if (isNewToStore) {
					this.#shiftParentChildCount(normalized.collectionId, parentId, 1);
				}
				this.#setParentHasChildren(normalized.collectionId, parentId, true);
			}
			return normalized;
		}

		// Applies a documentUpdate push payload to local docs. Idempotent:
		// patches by id across every loaded branch via updateDocumentLocal.
		// A push names only what changed: a rename carries no emoji, an emoji change carries no title.
		applyDocumentUpdate(params) {
			if (!params || typeof params !== 'object') {
				return false;
			}
			const documentId = Number(params.documentId);
			if (!Number.isFinite(documentId) || documentId <= 0) {
				return false;
			}
			const patch = {};
			if (typeof params.title === 'string' && params.title !== '') {
				patch.title = params.title;
			}
			if ('emoji' in params) {
				patch.emoji = main_core.Type.isStringFilled(params.emoji) ? params.emoji : null;
			}
			if (Object.keys(patch).length === 0) {
				return false;
			}
			const collectionId = Number(params.collectionId);
			const options = Number.isFinite(collectionId) && collectionId > 0 ? {
				collectionId
			} : {};
			return this.updateDocumentLocal(documentId, patch, options);
		}

		// forceCreateBranch is intentionally absent: materialising a collapsed
		// branch from a single sibling would mask the rest until full reload.
		// A document created next to a sibling (a copy under its original) moves the rows below it: their new
		// places come with the payload, or - too many to name - requestRefetch asks to re-read the branch.
		applyDocumentCreate(params) {
			if (!params || typeof params !== 'object') {
				return false;
			}
			const documentId = Number(params.documentId);
			const collectionId = Number(params.collectionId);
			if (!Number.isFinite(documentId) || documentId <= 0) {
				return false;
			}
			if (!Number.isFinite(collectionId) || collectionId <= 0) {
				return false;
			}
			const parentId = this.#normalizeParentId(params.parentId);
			if (params.requestRefetch === true && this.#queries.isBranchLoaded(collectionId, parentId)) {
				return this.#refetchBranch(collectionId, parentId);
			}
			if (Array.isArray(params.affectedPositions) && params.affectedPositions.length > 0) {
				this.applyDocumentPositions(params.affectedPositions);
			}
			const position = Number.isFinite(Number(params.position)) ? Number(params.position) : 0;
			const title = typeof params.title === 'string' ? params.title : '';
			const hasChildren = params.hasChildren === true;
			const emoji = main_core.Type.isStringFilled(params.emoji) ? params.emoji : null;
			const inserted = this.insertDocumentLocal({
				id: documentId,
				collectionId,
				parentId,
				position,
				title,
				emoji,
				hasChildren
			});
			return inserted !== null;
		}
		async #refetchBranch(collectionId, parentId) {
			// A load already under way may have been answered before the new document existed, and
			// loadDocuments() would hand back that answer: let it land, then read the branch once more.
			const pending = this.#state.docsRequestByParent[this.#keyOf(collectionId, parentId)];
			if (pending) {
				try {
					await pending;
				} catch {
					// The caller of that load reports its failure; the read below is the one that counts.
				}
			}
			this.invalidateBranch(collectionId, parentId);
			await this.loadDocuments(collectionId, parentId, false);
			return true;
		}

		// Applies a documentRestore push payload. Idempotent:
		// upserts the doc into the loaded branch by id. For Phase 1 wired to
		// DOCUMENT_RESTORE only — Phase 2 will add DOCUMENT_CREATE.
		applyDocumentActive(params) {
			if (!params || typeof params !== 'object') {
				return false;
			}
			const documentId = Number(params.documentId);
			const collectionId = Number(params.collectionId);
			if (!Number.isFinite(documentId) || documentId <= 0) {
				return false;
			}
			if (!Number.isFinite(collectionId) || collectionId <= 0) {
				return false;
			}
			const parentId = this.#normalizeParentId(params.parentId);
			const position = Number.isFinite(Number(params.position)) ? Number(params.position) : 0;
			const title = typeof params.title === 'string' ? params.title : '';
			const hasChildren = params.hasChildren === true;
			const emoji = main_core.Type.isStringFilled(params.emoji) ? params.emoji : null;
			const inserted = this.insertDocumentLocal({
				id: documentId,
				collectionId,
				parentId,
				position,
				title,
				emoji,
				hasChildren
			}, {
				forceCreateBranch: true
			});
			return inserted !== null;
		}

		// The base came back out of the bin and its documents came back with it. Their titles and places
		// are not in the payload, and what stayed in the bin is not either, so the tree is re-read rather
		// than patched.
		async applyCollectionTreeRestore(params) {
			const collectionId = Number(params?.collectionId);
			if (!Number.isFinite(collectionId) || collectionId <= 0) {
				return false;
			}
			this.invalidateCollectionTree(collectionId);
			await this.loadDocuments(collectionId, null, false);
			return true;
		}

		// Applies a documentArchive / documentDelete push payload. Both events
		// share the same "remove these ids from sidebar" shape — only the editor
		// reacts differently (archived vs recycle-bin freeze).
		async applyDocumentRemoval(params) {
			if (!params || typeof params !== 'object') {
				return false;
			}
			const collectionId = Number(params.collectionId);
			if (!Number.isFinite(collectionId) || collectionId <= 0) {
				return false;
			}
			if (params.requestRefetch === true) {
				// Tree-wide invalidate: the cascade may have pruned sub-branches that were already
				// hydrated under collapsed parents — a root-only reset would leave stale child caches.
				this.invalidateCollectionTree(collectionId);
				await this.loadDocuments(collectionId, null, false);
				return true;
			}
			const documentIds = Array.isArray(params.documentIds) ? params.documentIds : null;
			if (!documentIds || documentIds.length === 0) {
				return false;
			}
			let removed = false;
			for (const rawId of documentIds) {
				const documentId = Number(rawId);
				if (!Number.isFinite(documentId) || documentId <= 0) {
					continue;
				}
				const located = this.#queries.findLoadedDocumentAnywhere(documentId);
				const parentId = located ? this.#normalizeParentId(located.parentId) : null;
				if (this.removeDocumentLocal(collectionId, parentId, documentId)) {
					removed = true;
				}
			}

			// Each removed doc may itself parent a hydrated branch — drop those caches so a later
			// expand doesn't render documents already swept by the cascade.
			this.invalidateBranchesByParentIds(collectionId, documentIds);
			return removed;
		}

		// Applies a list of {id, position} entries across loaded branches and
		// resorts those branches. Symmetric with applyCollectionPositions.
		applyDocumentPositions(entries) {
			if (!Array.isArray(entries) || entries.length === 0) {
				return false;
			}
			const patchById = new Map();
			for (const entry of entries) {
				const id = Number(entry?.id);
				const position = Number(entry?.position);
				if (!Number.isInteger(id) || id <= 0 || !Number.isFinite(position)) {
					continue;
				}
				patchById.set(id, position);
			}
			if (patchById.size === 0) {
				return false;
			}
			let changed = false;
			for (const [key, docs] of Object.entries(this.#state.docsByParent)) {
				if (!Array.isArray(docs)) {
					continue;
				}
				let branchChanged = false;
				const nextDocs = docs.map(doc => {
					const id = Number(doc?.id);
					if (!patchById.has(id)) {
						return doc;
					}
					branchChanged = true;
					return {
						...doc,
						position: patchById.get(id)
					};
				});
				if (!branchChanged) {
					continue;
				}
				this.#state.docsByParent[key] = sortDocuments(nextDocs);
				changed = true;
			}
			return changed;
		}

		// Applies a documentMove push payload. Handles two shapes:
		// - requestRefetch=true: fall back to invalidate+reload of both branches.
		// - Standard: optimistic move + applyDocumentPositions for siblings.
		async applyDocumentMove(params) {
			if (!params || typeof params !== 'object') {
				return false;
			}
			const documentId = Number(params.documentId);
			const toCollectionId = Number(params.collectionId);
			if (!Number.isFinite(documentId) || documentId <= 0 || !Number.isFinite(toCollectionId) || toCollectionId <= 0) {
				return false;
			}
			const fromCollectionId = Number.isFinite(Number(params.fromCollectionId)) ? Number(params.fromCollectionId) : toCollectionId;
			const toParentId = this.#normalizeParentId(params.parentId);
			const fromParentId = this.#normalizeParentId(params.fromParentId);

			// The nested articles stayed and rose to the place the article left: what the article held is gone.
			if (params.childrenLifted === true) {
				this.invalidateBranch(fromCollectionId, documentId);
				if (fromCollectionId !== toCollectionId) {
					this.invalidateBranch(toCollectionId, documentId);
				}
				delete this.#state.expandedDocs[documentId];
			}
			if (params.requestRefetch === true) {
				this.invalidateBranch(fromCollectionId, fromParentId);
				if (fromCollectionId !== toCollectionId || fromParentId !== toParentId) {
					this.invalidateBranch(toCollectionId, toParentId);
				}
				const reloads = [this.loadDocuments(fromCollectionId, fromParentId, false)];
				if (fromCollectionId !== toCollectionId || fromParentId !== toParentId) {
					reloads.push(this.loadDocuments(toCollectionId, toParentId, false));
				}
				await Promise.all(reloads);
				return true;
			}
			const fallbackDoc = {
				id: documentId,
				collectionId: toCollectionId,
				parentId: toParentId,
				position: Number.isFinite(Number(params.position)) ? Number(params.position) : 0,
				title: typeof params.title === 'string' ? params.title : '',
				emoji: main_core.Type.isStringFilled(params.emoji) ? params.emoji : null,
				hasChildren: Boolean(params.hasChildren)
			};
			const moved = this.moveDocumentLocal({
				docId: documentId,
				fromCollectionId,
				fromParentId,
				toCollectionId,
				toParentId,
				fallbackDoc
			});
			if (Array.isArray(params.affectedPositions) && params.affectedPositions.length > 0) {
				this.applyDocumentPositions(params.affectedPositions);
			}

			// Server tells us authoritatively whether fromParent still has children —
			// covers the case where receiver never loaded that branch, so local
			// `handleParentBecameEmpty` can't decide.
			if (fromParentId !== null && typeof params.fromParentHasChildren === 'boolean') {
				this.#setParentHasChildren(fromCollectionId, fromParentId, params.fromParentHasChildren);
			}
			return moved !== null;
		}
		updateDocumentLocal(docId, patch = {}, options = {}) {
			const normalizedDocId = Number(docId);
			if (!Number.isFinite(normalizedDocId) || normalizedDocId <= 0) {
				return false;
			}
			const normalizedCollectionId = Number(options.collectionId || 0);
			const keyPrefix = normalizedCollectionId > 0 ? `${normalizedCollectionId}:` : '';
			let changed = false;
			for (const [key, docs] of Object.entries(this.#state.docsByParent)) {
				if (!Array.isArray(docs) || keyPrefix && !key.startsWith(keyPrefix)) {
					continue;
				}
				let branchChanged = false;
				const nextDocs = docs.map(currentDoc => {
					if (Number(currentDoc.id) !== normalizedDocId) {
						return currentDoc;
					}
					branchChanged = true;
					return {
						...currentDoc,
						...patch
					};
				});
				if (!branchChanged) {
					continue;
				}
				this.#state.docsByParent[key] = nextDocs;
				changed = true;
			}

			// The favorites block reads its own list, so its copy of the title and the emoji lives outside the
			// branches above - and an object can be in the block while no loaded branch of the tree holds it.
			const favoriteFields = {
				title: patch.title
			};
			if ('emoji' in patch) {
				favoriteFields.emoji = patch.emoji;
			}
			const favoriteChanged = this.#patchFavorite('document', normalizedDocId, favoriteFields);
			return changed || favoriteChanged;
		}
		removeDocumentLocal(collectionId, parentId, docId) {
			const normalizedCollectionId = Number(collectionId);
			const normalizedParentId = this.#normalizeParentId(parentId);
			const normalizedDocId = Number(docId);
			if (!Number.isFinite(normalizedCollectionId) || normalizedCollectionId <= 0 || !Number.isFinite(normalizedDocId) || normalizedDocId <= 0) {
				return false;
			}
			const descendants = this.#collectLoadedDescendantIds(normalizedCollectionId, normalizedDocId);
			const idsToDelete = new Set([normalizedDocId, ...descendants]);
			const keyPrefix = `${normalizedCollectionId}:`;
			// Only this document counts against the parent - the descendants going with it were never
			// inside it. Asked before the branches are swept, while the document is still there to find.
			const wasLoadedChild = this.#queries.getChildren(normalizedCollectionId, normalizedParentId).some(item => Number(item.id) === normalizedDocId);
			let removed = false;
			for (const [key, docs] of Object.entries(this.#state.docsByParent)) {
				if (!key.startsWith(keyPrefix) || !Array.isArray(docs)) {
					continue;
				}
				const nextDocs = docs.filter(item => !idsToDelete.has(Number(item.id)));
				if (nextDocs.length === docs.length) {
					continue;
				}
				this.#state.docsByParent[key] = nextDocs;
				this.#state.docsOffsetByParent[key] = nextDocs.length;
				removed = true;
			}
			for (const id of idsToDelete) {
				delete this.#state.expandedDocs[id];
				this.#removeBranch(normalizedCollectionId, id);
			}
			if (removed) {
				if (wasLoadedChild) {
					this.#shiftParentChildCount(normalizedCollectionId, normalizedParentId, -1);
				}
				this.#handleParentBecameEmpty(normalizedCollectionId, normalizedParentId);
			}
			return removed;
		}
		moveDocumentLocal({
			docId,
			fromCollectionId,
			fromParentId,
			toCollectionId,
			toParentId,
			placement = 'inside',
			targetId = null,
			fallbackDoc = null
		}) {
			const normalizedDocId = Number(docId);
			const fromCollection = Number(fromCollectionId);
			const toCollection = Number(toCollectionId);
			const fromParent = this.#normalizeParentId(fromParentId);
			const toParent = this.#normalizeParentId(toParentId);
			const collectionChanged = fromCollection !== toCollection;
			const descendantsToInvalidate = collectionChanged ? this.#collectLoadedDescendantIds(fromCollection, normalizedDocId) : null;
			let movedDoc = this.#extractDocumentFromBranch(fromCollection, fromParent, normalizedDocId);
			if (!movedDoc) {
				movedDoc = this.#queries.findLoadedDocument(fromCollection, normalizedDocId);
			}
			movedDoc = normalizeDocumentForStore(movedDoc || fallbackDoc, this.#normalizeParentId, {
				id: normalizedDocId,
				collectionId: toCollection,
				parentId: toParent
			});
			if (!movedDoc) {
				return null;
			}
			const nextDoc = {
				...movedDoc,
				collectionId: toCollection,
				parentId: toParent
			};
			this.#insertDocumentIntoBranch(nextDoc, toCollection, toParent, placement, targetId);

			// A move is one document leaving a parent for another, so both counters move with it.
			// Reordering inside the same parent moves nothing: the branch keeps every document it had.
			const parentChanged = collectionChanged || fromParent !== toParent;
			if (parentChanged) {
				this.#shiftParentChildCount(fromCollection, fromParent, -1);
			}
			this.#handleParentBecameEmpty(fromCollection, fromParent);
			if (toParent !== null) {
				if (parentChanged) {
					this.#shiftParentChildCount(toCollection, toParent, 1);
				}
				this.#setParentHasChildren(toCollection, toParent, true);
			}
			if (descendantsToInvalidate) {
				for (const descId of descendantsToInvalidate) {
					this.#removeBranch(fromCollection, descId);
					delete this.#state.expandedDocs[descId];
				}
			}
			return nextDoc;
		}
		async loadDocuments(collectionId, parentId = null, append = false) {
			const key = this.#keyOf(collectionId, parentId);
			if (!append && this.#state.docsRequestByParent[key]) {
				await this.#state.docsRequestByParent[key];
				return;
			}
			const request = this.#loadDocumentsRequest(collectionId, parentId, append, key);
			if (append) {
				await request;
				return;
			}
			this.#state.docsRequestByParent[key] = request;
			try {
				await request;
			} finally {
				if (this.#state.docsRequestByParent[key] === request) {
					delete this.#state.docsRequestByParent[key];
				}
			}
		}
		async prefetchChildren(collectionId, parentId = null) {
			if (this.#queries.isChildrenHydrated(collectionId, parentId)) {
				return;
			}
			await this.loadDocuments(collectionId, parentId, false);
		}
		async ensureChildrenLoaded(collectionId, parentId = null) {
			await this.prefetchChildren(collectionId, parentId);
		}
		#updateDocumentInCollection(collectionId, updater) {
			const keyPrefix = `${Number(collectionId)}:`;
			let changed = false;
			for (const [key, docs] of Object.entries(this.#state.docsByParent)) {
				if (!key.startsWith(keyPrefix) || !Array.isArray(docs)) {
					continue;
				}
				let branchChanged = false;
				const nextDocs = docs.map(doc => {
					const nextDoc = updater(doc);
					if (nextDoc !== doc) {
						branchChanged = true;
					}
					return nextDoc;
				});
				if (!branchChanged) {
					continue;
				}
				this.#state.docsByParent[key] = nextDocs;
				changed = true;
			}
			return changed;
		}
		#collectLoadedDescendantIds(collectionId, docId) {
			const descendants = new Set();
			const stack = [Number(docId)];
			while (stack.length > 0) {
				const currentId = stack.pop();
				if (!Number.isFinite(currentId)) {
					continue;
				}
				const children = this.#queries.getChildren(collectionId, currentId);
				for (const child of children) {
					const childId = Number(child.id);
					if (!Number.isFinite(childId) || descendants.has(childId)) {
						continue;
					}
					descendants.add(childId);
					stack.push(childId);
				}
			}
			return descendants;
		}
		#extractDocumentFromBranch(collectionId, parentId, docId) {
			const key = this.#keyOf(collectionId, parentId);
			const docs = this.#state.docsByParent[key];
			if (!Array.isArray(docs)) {
				return null;
			}
			const index = docs.findIndex(item => Number(item.id) === Number(docId));
			if (index < 0) {
				return null;
			}
			const removed = docs[index];
			const nextDocs = [...docs.slice(0, index), ...docs.slice(index + 1)];
			this.#state.docsByParent[key] = nextDocs;
			this.#state.docsOffsetByParent[key] = nextDocs.length;
			return removed;
		}
		#handleParentBecameEmpty(collectionId, parentId) {
			const normalizedCollectionId = Number(collectionId);
			const normalizedParentId = this.#normalizeParentId(parentId);
			if (!Number.isFinite(normalizedCollectionId) || normalizedCollectionId <= 0 || normalizedParentId === null) {
				return false;
			}
			if (!this.#queries.isBranchLoaded(normalizedCollectionId, normalizedParentId)) {
				return false;
			}
			const siblings = this.#queries.getChildren(normalizedCollectionId, normalizedParentId);
			if (siblings.length > 0) {
				return false;
			}
			this.#setParentHasChildren(normalizedCollectionId, normalizedParentId, false);
			delete this.#state.expandedDocs[normalizedParentId];
			this.#collapseInFavoriteBranches(normalizedParentId);
			return true;
		}

		// Branches of the favorites block keep their own expansion, one flag per place: `<scope>/document:<id>`
		// (see favoriteExpandKey). A top-level row of the block has no scope and is left as it is.
		#collapseInFavoriteBranches(docId) {
			const suffix = `/${favoriteKey('document', docId)}`;
			for (const key of Object.keys(this.#state.favoritesExpanded)) {
				if (key.endsWith(suffix)) {
					delete this.#state.favoritesExpanded[key];
				}
			}
		}
		#insertDocumentIntoBranch(doc, collectionId, parentId, placement = 'inside', targetId = null) {
			if (!this.#queries.isBranchLoaded(collectionId, parentId)) {
				return false;
			}
			const key = this.#keyOf(collectionId, parentId);
			const docs = [...(this.#state.docsByParent[key] || [])].filter(item => Number(item.id) !== Number(doc.id));
			let insertIndex = docs.length;
			if ((placement === 'before' || placement === 'after') && Number.isFinite(Number(targetId))) {
				const targetIndex = docs.findIndex(item => Number(item.id) === Number(targetId));
				if (targetIndex >= 0) {
					insertIndex = placement === 'before' ? targetIndex : targetIndex + 1;
				}
			}
			docs.splice(insertIndex, 0, doc);
			this.#setBranchDocs(collectionId, parentId, docs);
			return true;
		}
		#mergeDocs(base, incoming) {
			const byId = new Map();
			for (const item of base) {
				const id = Number(item?.id);
				if (Number.isInteger(id) && id > 0) {
					byId.set(id, item);
				}
			}
			for (const item of incoming) {
				const id = Number(item?.id);
				if (!Number.isInteger(id) || id <= 0) {
					continue;
				}
				byId.set(id, byId.has(id) ? {
					...byId.get(id),
					...item
				} : item);
			}
			return sortDocuments([...byId.values()]);
		}
		async #loadDocumentsRequest(collectionId, parentId, append, key) {
			this.#state.docsLoadingByParent[key] = true;
			try {
				const hasCursor = (this.#state.docsCursorByParent[key] || null) !== null;
				const effectiveAppend = append && hasCursor;
				const cursor = effectiveAppend ? this.#state.docsCursorByParent[key] : null;
				const response = await this.#api.listDocumentsByParent(collectionId, parentId, {
					limit: PAGE_SIZE$1,
					cursor
				});
				this.#state.docsByParent[key] = effectiveAppend ? this.#mergeDocs(this.#state.docsByParent[key] || [], response.items) : sortDocuments(response.items);
				this.#state.docsOffsetByParent[key] = this.#state.docsByParent[key].length;
				this.#state.docsCursorByParent[key] = response.nextCursor || null;
				this.#state.docsHasNextPageByParent[key] = response.hasNextPage;
				this.#state.docsHydratedByParent[key] = true;
				this.#state.docsStaleByParent[key] = false;
			} catch (error) {
				this.#setError(error?.message || 'Documents loading failed', () => this.loadDocuments(collectionId, parentId, append), error);
			} finally {
				this.#state.docsLoadingByParent[key] = false;
			}
		}
	}

	class SidebarErrorActions {
		// Silent: sidebar errors are surfaced by page wrappers (workspace/document) as a single toast + redirect.
		setError() {}
	}

	class SidebarExpansionActions {
		#state;
		#keyOf;
		#getChildren;
		#ensureChildrenLoaded;
		#loadOpenBranches;
		constructor({
			state,
			keyOf,
			getChildren,
			ensureChildrenLoaded,
			loadOpenBranches = null
		}) {
			this.#state = state;
			this.#keyOf = keyOf;
			this.#getChildren = getChildren;
			this.#ensureChildrenLoaded = ensureChildrenLoaded;
			this.#loadOpenBranches = loadOpenBranches;
		}

		// Descendants keep their expanded flags, so reopening restores the subtree; they render
		// only when every ancestor is open.
		async toggleDocExpanded(doc) {
			const docId = Number(doc.id);
			const isNextExpanded = !this.#state.expandedDocs[docId];
			this.#state.expandedDocs[docId] = isNextExpanded;
			if (!isNextExpanded) {
				return;
			}
			if (this.#loadOpenBranches !== null) {
				await this.#loadOpenBranches(Number(doc.collectionId), docId);
				return;
			}
			await this.#loadExpandedBranch(Number(doc.collectionId), docId, new Set());
		}

		// Branches read in one batch, laid into the store in one go: rows, cursors and the open flags of their
		// parents together, so a remembered branch never stands open over a loader. A branch already in hand is
		// merged into, not replaced. `isKeptClosed` names the rows the reader closed while the batch was on its
		// way: their rows are taken, their flags are not.
		applyBranches(branches, isKeptClosed = () => false) {
			const collectionIds = [];
			for (const [rawKey, page] of Object.entries(main_core.Type.isPlainObject(branches) ? branches : {})) {
				const match = /^([1-9]\d*):(root|[1-9]\d*)$/.exec(rawKey);
				if (match === null || !Array.isArray(page?.documents)) {
					continue;
				}
				const collectionId = Number(match[1]);
				const parentId = match[2] === 'root' ? null : Number(match[2]);
				this.#layBranch(collectionId, parentId, page);
				if (parentId === null) {
					collectionIds.push(collectionId);
				} else if (page.documents.length > 0 && !isKeptClosed(parentId)) {
					this.#state.expandedDocs[parentId] = true;
				}
			}
			return {
				collectionIds
			};
		}
		setBranchLoading(collectionId, parentId, loading) {
			this.#state.docsLoadingByParent[this.#keyOf(collectionId, parentId)] = loading === true;
		}
		#layBranch(collectionId, parentId, page) {
			const key = this.#keyOf(collectionId, parentId);
			const loaded = this.#state.docsByParent[key];
			if (this.#state.docsHydratedByParent[key] === true && this.#state.docsStaleByParent[key] !== true && Array.isArray(loaded)) {
				this.#state.docsByParent[key] = mergeIntoLoaded(loaded, page.documents);
				this.#state.docsOffsetByParent[key] = this.#state.docsByParent[key].length;
				return;
			}
			const cursor = main_core.Type.isPlainObject(page.nextCursor) ? page.nextCursor : null;
			this.#state.docsByParent[key] = page.documents;
			this.#state.docsOffsetByParent[key] = page.documents.length;
			this.#state.docsLoadingByParent[key] = false;
			this.#state.docsCursorByParent[key] = cursor;
			this.#state.docsHasNextPageByParent[key] = cursor !== null;
			this.#state.docsHydratedByParent[key] = true;
			this.#state.docsStaleByParent[key] = false;
		}

		// A re-read of the base drops the branches folded away under a closed row while their rows keep
		// the expanded flag: reopened, such a row would stand open over nothing. So every descendant the
		// reopening reveals open has its branch read too; a branch already in hand costs no request.
		// The tree without remembered branches goes this way; with them one batch does the same.
		async #loadExpandedBranch(collectionId, parentId, visited) {
			visited.add(parentId);
			await this.#ensureChildrenLoaded(collectionId, parentId);
			const expanded = this.#getChildren(collectionId, parentId).filter(child => Boolean(child.hasChildren)).map(child => Number(child.id)).filter(childId => this.#state.expandedDocs[childId] === true && !visited.has(childId));
			await Promise.all(expanded.map(childId => this.#loadExpandedBranch(collectionId, childId, visited)));
		}
	}

	// What the pressed star knows about its own object. Only the title is required: a row without one
	// cannot be drawn, and the caller that has none keeps the old behaviour (a re-read of the list).

	// A row of the block or a document nested in a branch of it: the second one carries the expansion
	// path of the row it hangs under, so both take the same route through ALG-02.

	// A change of the rows of articles the lists hold, made on this side before the lists are read
	// again: the rows of whole knowledge bases marked pending, or one article put in its new place.

	const LIST_FAVORITES = 'favorites';
	const LIST_SUBSCRIPTIONS = 'subscriptions';
	const ENTITY_TYPES = ['document', 'collection'];
	const POSITIVE_MODES = ['self', 'subtree', 'all'];
	// Modes that reach further than the object they are written on: everything under it becomes covered,
	// and every bell under it changes with them.
	const COVERING_MODES = ['subtree', 'all'];
	const MODE_MUTED = 'muted';
	const EMPTY_NOTIFY = Object.freeze({
		mode: null,
		subscribed: false,
		muted: false,
		inherited: false,
		inheritedSource: null,
		notified: false
	});

	// Where a write of the direct row leads, computed rather than re-read: the write is optimistic and
	// the row has to be right on the frame of the press.
	//
	// MODES-01: `notified` is the predicate of the notification filter and says only what the transport
	// delivers - a direct row in a mode the shipping holds for this scope. Coverage from above is not
	// touched by a row of one's own, so `inherited` carries over as it was, and it no longer counts
	// towards `notified`: nothing is delivered through inheritance. Read from the same map the server
	// reads its own list from, so the server's answer to the very same press agrees with this.
	function nextNotifyState(scope, current, mode) {
		const base = current ?? EMPTY_NOTIFY;
		return {
			...base,
			mode: mode ?? null,
			subscribed: POSITIVE_MODES.includes(mode),
			muted: mode === MODE_MUTED,
			notified: note_ui_documentHistory.isShippedSubscriptionMode(scope, mode)
		};
	}

	// [P1] Favorites block: the whole list lives on the server, so every gesture goes through here -
	// the components own no state of their own. Reads come back through the store (state + queries).
	class SidebarFavoriteActions {
		#api;
		#state;
		#messages;
		#notify;
		#isFavorite;
		#ensureChildrenLoaded;
		#ensureAccessibleChildrenLoaded;
		#isBranchLoaded;
		#isAccessibleBranchLoaded;
		#getBranchDocs;
		#notifyStateOf;
		#applyingExternalFavorite = false;
		#applyingExternalNotify = false;
		#refreshingInheritance = false;
		#inheritanceRefreshQueued = false;
		#announcingNotify = false;
		#announcingFavorite = false;
		// The page of the subscriptions list on the wire, if any: the mode switch and the scroll sentinel
		// both ask for one, and the second of them must join the first instead of reading the same page
		// again - which of the two pages it is decides whether joining answers the second caller at all.
		#subscriptionsRequest = null;
		#subscriptionsRequestAppend = false;
		// Presses still waiting for their answer, by key. A page read dispatched before the press was
		// built from state older than it, so its response must not be allowed to undo the press. `row` is
		// the provisional row the press put in the block, if it could build one, and `hadRow` whether a
		// removal took a loaded row out (the page it leaves short is closed once the removal is answered).
		#unanswered = new Map();
		// Presses whose answer has already arrived, and which a read still on its way may not undo. The
		// hold above is released the moment the answer lands, and a page read dispatched before that
		// answer was built from state older than it: landing afterwards it rebuilt the list from rows the
		// server had not changed yet, and the row the user had just put out came back with nothing left to
		// take it away again. An answered press therefore stays here, stamped with the count below, until
		// every read that set out before it has landed.
		#settled = new Map();
		// Answers counted, in order. A read carries the count it set out at, and on landing it is bound by
		// every answer stamped later - those are the ones it cannot know about.
		#generation = 0;
		// Reads on their way, by their own number, each with the count it set out at: what says whether an
		// answer is still worth holding on to.
		#readsInFlight = new Map();
		#readSeq = 0;
		// The sequence of favorites pages: every first page starts a new one. A next page belongs to the
		// sequence it set out in, and once the list is being replaced it has no say - neither its rows, nor
		// its cursor, its error or the loading state.
		#favoritesSequence = 0;
		// Generations of invalidation: every mark and every patch of the rows of a list is one. A read
		// carries the generation it set out at, and on landing it is bound by every change made later -
		// it was read from a server that had not seen them (see #replayRowOperations).
		#invalidation = 0;
		#rowOperations = {
			[LIST_FAVORITES]: [],
			[LIST_SUBSCRIPTIONS]: []
		};
		// The generation the subscriptions list was marked stale at, and the one the first page on the
		// wire set out at: only a page read from that generation on answers the mark.
		#subscriptionsStaleGeneration = 0;
		#subscriptionsRequestGeneration = 0;
		// The refresh coordinator: what a push changed is marked here and re-read when it is seen.
		#markStale = () => {};
		#onSectionOpen = () => {};
		// What a read answers in the coordinator: a page read anywhere covers the marks it set out after, and
		// a page carrying the counters covers theirs.
		#isRefreshMarked = () => false;
		#refreshGenerationOf = () => 0;
		#settleRefresh = () => {};
		// Whether the personal lists of an account exist for this reader at all. They do for anyone with
		// an account, and they do not for a reader who has none: there is no list to read, so the block
		// is not read rather than read and refused.
		#personalListsEnabled = true;
		// Without the mode switch nothing shows the counters, so they are not re-read.
		#isModeSwitchEnabled = () => true;
		constructor({
			api,
			state,
			messages,
			notify,
			isFavorite,
			ensureChildrenLoaded,
			ensureAccessibleChildrenLoaded,
			isBranchLoaded,
			isAccessibleBranchLoaded,
			getBranchDocs,
			notifyStateOf,
			personalListsEnabled = true,
			isModeSwitchEnabled = () => true,
			markStale = () => {},
			onSectionOpen = () => {},
			isMarked = () => false,
			generationOf = () => 0,
			settle = () => {}
		}) {
			this.#api = api;
			this.#state = state;
			this.#messages = messages || {};
			this.#notify = notify;
			this.#isFavorite = isFavorite;
			this.#ensureChildrenLoaded = ensureChildrenLoaded;
			this.#ensureAccessibleChildrenLoaded = ensureAccessibleChildrenLoaded;
			this.#isBranchLoaded = isBranchLoaded;
			this.#isAccessibleBranchLoaded = isAccessibleBranchLoaded;
			this.#getBranchDocs = getBranchDocs;
			this.#notifyStateOf = notifyStateOf;
			this.#personalListsEnabled = personalListsEnabled !== false;
			this.#isModeSwitchEnabled = isModeSwitchEnabled;
			this.#markStale = markStale;
			this.#onSectionOpen = onSectionOpen;
			this.#isRefreshMarked = isMarked;
			this.#refreshGenerationOf = generationOf;
			this.#settleRefresh = settle;
		}

		// A row of the block carries its own copy of the title and the emoji (the list is its own read, not a
		// view over the tree), so a change has to reach it as well - including for an object no loaded branch
		// holds. Called from the local patchers of documents and collections: one gesture, one place to change.
		// Only the fields present are applied: an empty title is never one, a null emoji removes the emoji.
		patchFavorite(entityType, entityId, fields = {}) {
			const target = this.#normalizeTarget({
				entityType,
				entityId
			});
			if (target === null || !main_core.Type.isPlainObject(fields)) {
				return false;
			}
			const row = this.#findRow(target);
			const patched = row !== null && this.#applyCopyPatch(row, fields, patch => this.#patchRow(target, patch));
			// The tracked list holds rows of its own, loaded apart from the favorites.
			const subscription = this.#findSubscriptionRow(target);
			const patchedSubscription = subscription !== null && this.#applyCopyPatch(subscription, fields, patch => this.#patchSubscriptionRow(target, patch));
			return patched || patchedSubscription;
		}
		#applyCopyPatch(row, fields, apply) {
			const patch = {};
			if (main_core.Type.isStringFilled(fields.title) && row.title !== fields.title) {
				patch.title = fields.title;
			}
			if ('emoji' in fields) {
				const emoji = main_core.Type.isStringFilled(fields.emoji) ? fields.emoji : null;
				if ((row.emoji ?? null) !== emoji) {
					patch.emoji = emoji;
				}
			}
			if (Object.keys(patch).length === 0) {
				return false;
			}
			apply(patch);
			return true;
		}

		// First page taken from the payload the page was rendered with, instead of a request of
		// its own - the block is painted together with the knowledge bases, which arrive the same way.
		// Answers whether it had anything to take: without a payload the caller reads the page itself.
		hydrateFavorites(payload) {
			if (payload === null || payload === undefined) {
				return false;
			}
			const page = this.#api.normalizeFavoritePage(payload);
			this.#state.favorites.value = this.#sort(page.items);
			this.#state.favoritesCursor.value = page.nextCursor;
			this.#state.favoritesHasNextPage.value = page.hasNextPage;
			this.#state.favoritesHydrated.value = true;
			this.#state.favoritesStale.value = false;
			this.#state.favoritesError.value = null;
			this.#state.favoritesErrorOnAppend.value = false;

			// Same index the loaded pages feed: the stars of objects on this page must not wait for the row
			// they belong to to be looked up.
			for (const row of page.items) {
				this.#state.favoriteIndex[favoriteKey(row.entityType, row.entityId)] = true;
			}
			return true;
		}

		// First read and every following page: which of the two it is follows from the state,
		// so the caller (a scroll sentinel, the block on mount) never has to decide.
		async loadFavoritesPage() {
			if (this.#state.favoritesStale.value || !this.#state.favoritesHydrated.value) {
				await this.#load(false);
				return;
			}
			if (this.#state.favoritesHasNextPage.value) {
				await this.#load(true);
			}
		}

		// Second attempt at whatever failed: the next page keeps the rows already loaded, the
		// first page is re-read from scratch.
		async retryFavorites() {
			if (this.#state.favoritesErrorOnAppend.value) {
				await this.#load(true);
				return;
			}
			await this.reloadFavorites();
		}
		async reloadFavorites() {
			this.#state.favoritesStale.value = true;
			this.#state.favoritesStaleToken++;
			await this.#load(false);
		}

		// Which rows the block holds is the server's answer, and it is decided by things the block never
		// sees: access taken away or handed out, and the life of the object itself. A row whose object the
		// user has just lost stays on screen with nothing behind it, one they have just been given never
		// appears, a document moved to the bin is hidden from the list while its row keeps standing here,
		// and a physically deleted object takes its row with it. None of that is derivable on this side -
		// the list is re-read.
		//
		// The membership row itself is deliberately left alone by the server when access changes (a
		// favorite outlives the access), so a returned grant brings the row back where it stood.
		//
		// The same holds for the notifications list. Which of the two a push touches is the answer of the
		// rules table; here they are marked like the other readers of the same pushes: a cascade names every
		// document it touched and arrives as a burst, and one read after it answers the whole burst.
		invalidateLists({
			favorites,
			subscriptions,
			counts
		}) {
			if (!this.#personalListsEnabled) {
				return;
			}

			// The lists go first, so the counters can see that a page is coming to carry them.
			this.#scheduleReread([...(favorites ? [LIST_FAVORITES] : []), ...(subscriptions ? [LIST_SUBSCRIPTIONS] : [])]);
			if (counts) {
				this.#markStale(RefreshKey.FAVORITES_COUNT);
				this.#markStale(RefreshKey.SUBSCRIPTIONS_COUNT);
			}
		}

		// Every list a burst touched is marked for the refresh coordinator, which reads it once after the burst.
		// A list nothing has been read into yet has nothing on screen to correct - its first read carries the
		// change on its own.
		#scheduleReread(lists) {
			const due = lists.filter(list => this.#isListRead(list) || this.#isListReading(list));
			if (due.includes(LIST_FAVORITES)) {
				this.#markStale(RefreshKey.FAVORITES);
			}
			if (due.includes(LIST_SUBSCRIPTIONS)) {
				this.#markStale(RefreshKey.SUBSCRIPTIONS);
			}
		}
		#isListRead(list) {
			return list === LIST_SUBSCRIPTIONS ? this.#state.subscriptionsLoaded.value : this.#state.favoritesHydrated.value;
		}

		// A page on its way was read from a server that may not know a change made now - even into a list
		// that holds nothing yet, or none of the rows the change touches.
		#isListReading(list) {
			return list === LIST_SUBSCRIPTIONS ? this.#subscriptionsRequest !== null : this.#readsInFlight.size > 0;
		}

		// A move out of a knowledge base, an archive or a deletion changes what may be done to every
		// article of the base it touched, and only the server knows how. The rows of articles of these
		// bases in both lists lose their manage items until the lists are read again; a list with no such
		// row is neither marked nor read.
		suspendRowRights(collectionIds) {
			const ids = new Set((Array.isArray(collectionIds) ? collectionIds : []).map(id => Number(id)).filter(id => Number.isInteger(id) && id > 0));
			if (ids.size === 0) {
				return;
			}
			this.#recordRowOperation({
				collectionIds: ids,
				patch: {
					rightsPending: true
				}
			}, true);
		}

		// The rows of a moved article follow it to its new place in both lists. The right in the new base
		// is known after a move of our own (true), known to be absent (false) or unknown (null): an unknown
		// one keeps the manage items away until the lists are read again.
		patchFavoritePlacement(documentId, {
			collectionId,
			parentId = null,
			canEditCollection = null
		} = {}) {
			const id = Number(documentId);
			const targetCollectionId = Number(collectionId);
			if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(targetCollectionId) || targetCollectionId <= 0) {
				return;
			}
			const targetParentId = Number(parentId);
			const patch = {
				collectionId: targetCollectionId,
				parentId: Number.isInteger(targetParentId) && targetParentId > 0 ? targetParentId : null,
				collectionArchived: false
			};
			if (canEditCollection === true) {
				// A manager of the base reads the article through the tree of the base, not through a grant.
				Object.assign(patch, {
					canEditCollection: true,
					expandVia: 'tree',
					rightsPending: false
				});
			} else if (canEditCollection === false) {
				Object.assign(patch, {
					canEditCollection: false,
					rightsPending: false
				});
			} else {
				patch.rightsPending = true;
			}
			this.#recordRowOperation({
				documentId: id,
				patch
			}, patch.rightsPending === true);
		}

		// A change of the rows starts a new generation for every list holding a row it touches: it is
		// applied now, kept against the reads already on their way, and - when it leaves something unknown -
		// answered by a read of those lists.
		#recordRowOperation(change, needsReread) {
			const lists = [LIST_FAVORITES, LIST_SUBSCRIPTIONS].filter(list => this.#isListReading(list) || this.#rowsOf(list).value.some(row => this.#concernsRow(row, change)));
			if (lists.length === 0) {
				return;
			}
			this.#invalidation += 1;
			const operation = {
				...change,
				generation: this.#invalidation
			};
			for (const list of lists) {
				this.#rowOperations[list].push(operation);
				const rows = this.#rowsOf(list);
				rows.value = rows.value.map(row => this.#applyRowOperation(row, operation));
			}
			if (!needsReread) {
				return;
			}

			// Stale at once rather than when the timer fires: a read already on its way lands before it, and
			// it must not take the mark for its own answer.
			if (lists.includes(LIST_FAVORITES)) {
				this.#state.favoritesStale.value = true;
				this.#state.favoritesStaleToken++;
			}
			if (lists.includes(LIST_SUBSCRIPTIONS)) {
				this.#state.subscriptionsStale.value = true;
				this.#subscriptionsStaleGeneration = this.#invalidation;
			}
			this.#scheduleReread(lists);
		}
		#rowsOf(list) {
			return list === LIST_SUBSCRIPTIONS ? this.#state.subscriptions : this.#state.favorites;
		}

		// Only rows of articles: a knowledge base row answers for itself.
		#concernsRow(row, operation) {
			if (row?.entityType !== 'document') {
				return false;
			}
			return operation.collectionIds instanceof Set ? operation.collectionIds.has(Number(row.collectionId)) : Number(row.entityId) === operation.documentId;
		}
		#applyRowOperation(row, operation) {
			return this.#concernsRow(row, operation) ? {
				...row,
				...operation.patch
			} : row;
		}

		// A landing page was read before every change made after it set out, so those are applied over it.
		// A first page read from a server that knew a change answers it, and the change is forgotten; a
		// failed read leaves the rows as they are, marks included.
		#replayRowOperations(list, readGeneration, isFirstPage) {
			const later = this.#rowOperations[list].filter(operation => operation.generation > readGeneration);
			if (later.length > 0) {
				const rows = this.#rowsOf(list);
				rows.value = rows.value.map(row => later.reduce((current, operation) => this.#applyRowOperation(current, operation), row));
			}
			if (isFirstPage) {
				this.#rowOperations[list] = later;
			}
		}
		setFavoritesSectionExpanded(expanded) {
			this.#setSectionExpanded(expanded === true);
		}
		toggleFavoritesSection() {
			this.#setSectionExpanded(!this.#state.favoritesSectionExpanded.value);
		}

		// The list and the counters of the mode switch are drawn only in an open block, so what a push
		// marked while it was closed is read when it opens.
		#setSectionExpanded(expanded) {
			const opened = expanded && !this.#state.favoritesSectionExpanded.value;
			this.#state.favoritesSectionExpanded.value = expanded;
			if (opened) {
				// Only the list of the mode on screen is read; the counters wait for it if it carries them.
				this.#onSectionOpen(RefreshKey.FAVORITES);
				this.#onSectionOpen(RefreshKey.SUBSCRIPTIONS);
				this.#onCountsVisible();
			}
		}

		// The two modes hold two lists, so a switch replaces nothing and waits for nothing: the rows of
		// the mode being left stay where they are, and the mode being entered draws whatever it has already
		// read. Only a mode that has never been read costs a request, and only its first one.
		hydrateHasSubscriptions(hasSubscriptions) {
			this.#state.hasSubscriptions.value = hasSubscriptions === true;
		}

		// Seeded from the mount payload so the counters show without a request.
		setFavoritesCount(count, cap = 0) {
			this.#state.favoritesCount.value = Math.max(0, Number(count) || 0);
			this.#state.favoritesCountCap.value = Math.max(0, Number(cap) || 0);
		}
		setSubscriptionsCount(count, cap = 0) {
			this.#state.subscriptionsCount.value = Math.max(0, Number(count) || 0);
			this.#state.subscriptionsCountCap.value = Math.max(0, Number(cap) || 0);
		}

		// Counts are server-side, so every change applied in place must re-read them.
		async refreshFavoritesCount() {
			await this.#refreshCount({
				read: () => this.#api.countFavorites(),
				apply: (count, cap) => this.setFavoritesCount(count, cap),
				pending: 'favoritesCountRequest',
				queued: 'favoritesCountQueued',
				again: () => this.refreshFavoritesCount()
			});
		}
		async refreshSubscriptionsCount() {
			await this.#refreshCount({
				read: () => this.#api.countSubscriptions(),
				apply: (count, cap) => {
					this.setSubscriptionsCount(count, cap);
					// Keep the flag in sync: the block relies on it while nothing is starred.
					this.#state.hasSubscriptions.value = this.#state.subscriptionsCount.value > 0;
				},
				pending: 'subscriptionsCountRequest',
				queued: 'subscriptionsCountQueued',
				again: () => this.refreshSubscriptionsCount()
			});
		}

		// A call during a running read queues exactly one extra read: the running one may predate the change.
		async #refreshCount({
			read,
			apply,
			pending,
			queued,
			again
		}) {
			if (!this.#isModeSwitchEnabled()) {
				return;
			}
			if (this.#state[pending]) {
				this.#state[queued] = true;
				await this.#state[pending];
				return;
			}
			const request = (async () => {
				try {
					const {
						count,
						cap
					} = await read();
					apply(count, cap);
				} catch {
					// Keep the previous value: zero would read as "nothing here".
				} finally {
					this.#state[pending] = null;
				}
				if (this.#state[queued]) {
					this.#state[queued] = false;
					await again();
				}
			})();
			this.#state[pending] = request;
			await request;
		}
		async setFavoritesMode(mode) {
			const next = mode === FAVORITES_MODE_NOTIFICATIONS ? FAVORITES_MODE_NOTIFICATIONS : FAVORITES_MODE_FAVORITES;
			if (this.#state.favoritesMode.value === next) {
				return;
			}
			this.#state.favoritesMode.value = next;
			if (next === FAVORITES_MODE_NOTIFICATIONS) {
				// A list never read costs its first page, and so does one a subscription written elsewhere has
				// marked stale (EVENT-01): both are answered by the same first page, never by an append. A list
				// a push marked while the other mode was on screen is read by the coordinator, once.
				if (!this.#state.subscriptionsLoaded.value || this.#state.subscriptionsStale.value) {
					await this.#loadSubscriptions(false);
				} else {
					this.#onSectionOpen(RefreshKey.SUBSCRIPTIONS);
				}
				this.#onCountsVisible();
				return;
			}
			if (this.#state.favoritesHydrated.value) {
				this.#onSectionOpen(RefreshKey.FAVORITES);
			} else {
				await this.loadFavoritesPage();
			}
			this.#onCountsVisible();
		}

		// The coordinator reads the notifications list through here: always its first page, and never by
		// joining a read that set out before the mark it answers.
		async reloadSubscriptions() {
			while (this.#subscriptionsRequest !== null) {
				// eslint-disable-next-line no-await-in-loop
				await this.#subscriptionsRequest;
			}
			await this.#loadSubscriptions(false);
		}

		// The counters are read on their own only when no page of the list on screen is coming to carry them;
		// the coordinator tells which. Asked again whenever that may have changed.
		#onCountsVisible() {
			this.#onSectionOpen(RefreshKey.FAVORITES_COUNT);
			this.#onSectionOpen(RefreshKey.SUBSCRIPTIONS_COUNT);
		}

		// Whether a first page about to be read should carry both counters: they are marked, and the switch
		// that draws them is there.
		#countGenerations() {
			const marked = this.#isRefreshMarked(RefreshKey.FAVORITES_COUNT) || this.#isRefreshMarked(RefreshKey.SUBSCRIPTIONS_COUNT);
			if (!marked || !this.#isModeSwitchEnabled()) {
				return null;
			}
			return {
				favorites: this.#refreshGenerationOf(RefreshKey.FAVORITES_COUNT),
				subscriptions: this.#refreshGenerationOf(RefreshKey.SUBSCRIPTIONS_COUNT)
			};
		}

		// What a first page answered: the marks of its list made before it set out, and the counters if it
		// carried them. A server that did not carry them leaves the counters to reads of their own.
		#settleFirstPage(listKey, listGeneration, counted, counts) {
			this.#settleRefresh(listKey, listGeneration);
			if (counted !== null && counts) {
				this.setFavoritesCount(counts.favorites.count, counts.favorites.cap);
				this.setSubscriptionsCount(counts.subscriptions.count, counts.subscriptions.cap);
				this.#state.hasSubscriptions.value = this.#state.subscriptionsCount.value > 0;
				this.#settleRefresh(RefreshKey.FAVORITES_COUNT, counted.favorites);
				this.#settleRefresh(RefreshKey.SUBSCRIPTIONS_COUNT, counted.subscriptions);
			}
			this.#onCountsVisible();
		}

		// First read and every following page of the subscriptions list, the same way loadFavoritesPage
		// answers for the favorites: which of the two it is follows from the state. It is the retry as well -
		// a failed first page left the list unread, a failed next page left the cursor where it was.
		async loadSubscriptionsPage() {
			// A stale list is answered by its first page, never by an append: the retry after a failed re-read
			// and the scroll sentinel included.
			if (!this.#state.subscriptionsLoaded.value || this.#state.subscriptionsStale.value) {
				await this.#loadSubscriptions(false);
				return;
			}

			// The end of the list is the absent cursor, never a short page: the server drops rows whose
			// document went out of sight between two reads.
			if (this.#state.subscriptionsCursor.value !== null) {
				await this.#loadSubscriptions(true);
			}
		}

		// The single path in and out of the list, shared by all three stars. `hint` is what the
		// caller knows about the object it starred, so the row can be drawn within the frame of the press
		// instead of after a re-read (see #provisionalRow).
		async toggleFavorite(target, hint = null) {
			const normalized = this.#normalizeTarget(target);
			if (normalized === null) {
				return false;
			}
			const key = favoriteKey(normalized.entityType, normalized.entityId);
			if (this.#state.favoritesPending[key] === true) {
				// A press while the previous one is unanswered is dropped rather than queued: the server
				// state is not known yet, so the only thing a second request could do is race the first.
				return this.#isFavorite(normalized.entityType, normalized.entityId);
			}
			const wasFavorite = this.#isFavorite(normalized.entityType, normalized.entityId);
			this.#state.favoritesPending[key] = true;
			this.#unanswered.set(key, {
				target: normalized,
				value: !wasFavorite,
				row: null
			});
			try {
				return wasFavorite ? await this.#removeFavorite(normalized) : await this.#addFavorite(normalized, hint);
			} finally {
				delete this.#state.favoritesPending[key];
				this.#unanswered.delete(key);
				// The press is answered - by the write, or by the refusal that rolled it back - so what the
				// block holds now is what a read older than the answer may not undo. Read off the state
				// rather than from the intent: a rolled-back press settles at the value it went back to.
				const value = this.#isFavorite(normalized.entityType, normalized.entityId);
				this.#settle(normalized, value, value ? this.#findRow(normalized) : null);
			}
		}

		// (NORMATIVE) Expansion of a block row. The flag goes into the block's own space, the
		// branch comes from the namespace the server named in expandVia: the regular branch action would
		// turn a user down for a document they see only through a personal grant.
		async toggleFavoriteExpanded(item) {
			const target = this.#normalizeExpandTarget(item);
			if (target === null) {
				return;
			}
			const key = this.#expandKeyOf(target);
			const next = this.#state.favoritesExpanded[key] !== true;
			this.#state.favoritesExpanded[key] = next;
			if (!next) {
				// The branch data are shared with the tree and stay where they are: collapsing here must
				// not collapse the same nodes in the tree, and re-expanding must not cost a request.
				// The coverage map is ours alone though, and re-expanding always re-reads it, so it is
				// dropped here instead of growing with every branch opened during the session.
				this.#forgetBranchCoverage(target);
				return;
			}
			await this.#loadFavoriteBranch(target, key);
		}

		// Opening on the way of a move inside a branch of the block (a hover, a keystroke into a row): a row
		// already open stays open - a toggle would close it under the pointer. The tree is not touched.
		async expandFavoriteNested(item) {
			const target = this.#normalizeExpandTarget(item);
			if (target === null) {
				return;
			}
			const key = this.#expandKeyOf(target);
			if (this.#state.favoritesExpanded[key] === true) {
				return;
			}
			this.#state.favoritesExpanded[key] = true;
			await this.#loadFavoriteBranch(target, key);
		}

		// Second attempt at a branch, offered inside the row that failed.
		async retryFavoriteBranch(item) {
			const target = this.#normalizeExpandTarget(item);
			if (target === null) {
				return;
			}
			await this.#loadFavoriteBranch(target, this.#expandKeyOf(target));
		}
		async #loadFavoriteBranch(target, key) {
			delete this.#state.favoritesBranchError[key];
			const branch = this.#branchOf(target);
			// Remembered before the read: a re-read of the coverage of an opened branch (see
			// #refreshInheritance) needs these coordinates, and the row alone does not carry them.
			this.#state.favoritesBranchContext[key] = branch;

			// A knowledge base opens its root branch, a document its own.
			if (target.entityType === 'collection') {
				await this.#ensureChildrenLoaded(branch.collectionId, null);
				this.#reportBranchResult(key, this.#isBranchLoaded(branch.collectionId, null));
				await this.refreshFavoriteCoverage(branch);
				return;
			}
			if (target.expandVia === 'tree') {
				await this.#ensureChildrenLoaded(target.collectionId, target.entityId);
				this.#reportBranchResult(key, this.#isBranchLoaded(target.collectionId, target.entityId));
			} else {
				await this.#ensureAccessibleChildrenLoaded(target.collectionId, target.entityId);
				this.#reportBranchResult(key, this.#isAccessibleBranchLoaded(target.collectionId, target.entityId));
			}
			await this.refreshFavoriteCoverage(branch);
		}

		// The branches of the block are not its own copies - they are read from the two document
		// namespaces of the panel. When one of those namespaces drops a branch (the accessible-tree section
		// re-reading its first page, an access cascade), every row of the block standing open on it reads it
		// again. Without this the row kept its chevron open over nothing until the same branch happened to
		// be opened somewhere else.
		reloadOpenBranches(branches) {
			if (!Array.isArray(branches) || branches.length === 0) {
				return;
			}
			const dropped = new Set(branches.map(branch => this.#branchId(branch)));
			for (const [key, branch] of Object.entries(this.#state.favoritesBranchContext)) {
				if (branch?.expandVia === 'tree' || !dropped.has(this.#branchId(branch))) {
					continue;
				}
				void this.#reloadBranch(key, branch);
			}
		}
		#branchId(branch) {
			const parentId = branch?.parentId ?? null;
			return `${Number(branch?.collectionId)}:${parentId === null ? 'root' : Number(parentId)}`;
		}
		async #reloadBranch(key, branch) {
			await this.#ensureAccessibleChildrenLoaded(branch.collectionId, branch.parentId);
			this.#reportBranchResult(key, this.#isAccessibleBranchLoaded(branch.collectionId, branch.parentId));
			await this.refreshFavoriteCoverage(branch);
		}

		// Branch a row opens, in the coordinates refreshFavoriteCoverage speaks: a knowledge base opens the
		// roots of its own tree, a document the children of itself.
		#branchOf(target) {
			return target.entityType === 'collection' ? {
				collectionId: target.entityId,
				parentId: null,
				expandVia: 'tree'
			} : {
				collectionId: target.collectionId,
				parentId: target.entityId,
				expandVia: target.expandVia
			};
		}
		#expandKeyOf(target) {
			return favoriteExpandKey(target.entityType, target.entityId, target.scope);
		}

		// Mirror of refreshFavoriteCoverage: the states of the branch that has just been collapsed.
		#forgetBranchCoverage(target) {
			const branch = this.#branchOf(target);
			delete this.#state.favoritesBranchContext[this.#expandKeyOf(target)];
			for (const doc of this.#branchDocsOf(branch)) {
				delete this.#state.favoritesCoverage[String(Number(doc?.id))];
			}
		}

		// A subscription on a knowledge base covers every document in it, and a subtree subscription
		// everything below itself - so a write of that kind changes the state of rows it never touched. Their
		// coverage is the server's answer, not something derivable here: the list is re-read and every opened
		// branch re-reads its states. Without this the bells of the descendants keep the coverage that has
		// just been switched off, and a press on one of them acts on a state that no longer exists.
		async #refreshInheritance() {
			if (this.#refreshingInheritance) {
				// A second change while the re-read is in flight would read the state of the first one. One
				// more pass after the current one covers it, however many changes arrived meanwhile.
				this.#inheritanceRefreshQueued = true;
				return;
			}
			this.#refreshingInheritance = true;
			try {
				do {
					this.#inheritanceRefreshQueued = false;
					// The rows of the notifications list carry the same bells: read now if that mode is on
					// screen, on entering it otherwise.
					if (this.#state.subscriptionsLoaded.value) {
						this.#markStale(RefreshKey.SUBSCRIPTIONS);
						this.#onSectionOpen(RefreshKey.SUBSCRIPTIONS);
					}
					// eslint-disable-next-line no-await-in-loop
					await this.reloadFavorites();
					// Every opened branch at once, not a request per branch: one press on a knowledge base with
					// a dozen rows expanded would otherwise open a dozen parallel connections, and the whole
					// set again if another change arrived while they were in flight.
					// eslint-disable-next-line no-await-in-loop
					await this.#refreshCoverageOf(Object.values(this.#state.favoritesBranchContext));
				} while (this.#inheritanceRefreshQueued);
			} finally {
				this.#refreshingInheritance = false;
			}
		}

		// Does the change of this object's own row reach other rows: a knowledge base always does, a document
		// only through a covering mode - on the way in or on the way out.
		#coversOtherRows(target, previousMode, nextMode) {
			if (target.entityType === 'collection') {
				return true;
			}
			return COVERING_MODES.includes(previousMode) || COVERING_MODES.includes(nextMode);
		}

		// Coverage of the documents of one branch: one request per branch, never one per row.
		// Called on expansion and on every following page of the branch - a page that arrives without
		// states would draw rows with no bell where a bell belongs.
		async refreshFavoriteCoverage(params) {
			await this.#refreshCoverageOf([params]);
		}

		// The same read for any number of branches. Branches of one knowledge base share a request - the
		// endpoint answers per knowledge base, not per branch - and a document reachable from two of them
		// is asked about once.
		async #refreshCoverageOf(branches) {
			const idsByCollection = new Map();
			for (const branch of branches) {
				const collectionId = Number(branch?.collectionId);
				if (!Number.isInteger(collectionId) || collectionId <= 0) {
					continue;
				}
				let ids = idsByCollection.get(collectionId);
				if (ids === undefined) {
					ids = new Set();
					idsByCollection.set(collectionId, ids);
				}
				for (const doc of this.#branchDocsOf(branch)) {
					const id = Number(doc?.id);
					if (Number.isInteger(id) && id > 0) {
						ids.add(id);
					}
				}
			}
			await Promise.all([...idsByCollection.entries()].filter(([, ids]) => ids.size > 0).map(([collectionId, ids]) => this.#loadCoverage(collectionId, [...ids])));
		}
		async #loadCoverage(collectionId, ids) {
			let states = null;
			try {
				states = await this.#api.getSubscriptionStates(collectionId, ids);
			} catch {
				// A bell that cannot be drawn is not a failure of the branch: the rows are there and
				// readable, so the row keeps quiet instead of reporting an error it cannot act on.
				return;
			}
			for (const [id, state] of Object.entries(states)) {
				this.#state.favoritesCoverage[id] = state;
			}
		}

		// Documents of one branch, in the namespace the row expands through.
		#branchDocsOf(branch) {
			const collectionId = Number(branch?.collectionId);
			if (!Number.isInteger(collectionId) || collectionId <= 0) {
				return [];
			}
			const rawParentId = branch?.parentId ?? null;
			const docs = this.#getBranchDocs(collectionId, rawParentId === null ? null : Number(rawParentId), branch?.expandVia === 'accessibleTree');
			return Array.isArray(docs) ? docs : [];
		}

		// One press of a bell that has no depth to choose: a covered object is muted, a muted one
		// resumes, a subscribed one goes silent, and an object in the list with nothing arriving subscribes.
		// The same rule the bell of the editor follows.
		//
		// MODES-01: every branch that leans on a mode outside the shipping stands behind the map, so in the
		// shipping the press comes down to a pair - a shipped subscription goes off, anything else goes on.
		// The branches themselves stay in working order: returning a mode to the map is all it takes.
		// True once the server has taken the change.
		async toggleFavoriteNotify(target) {
			const normalized = this.#normalizeTarget(target);
			if (normalized === null) {
				return false;
			}
			const current = this.#notifyStateOf(normalized.entityType, normalized.entityId);
			const canMute = note_ui_documentHistory.isShippedSubscriptionMode(normalized.entityType, MODE_MUTED);
			// A mute counts only while there is coverage to suppress. The negative row survives the covering
			// subscription being switched off, and treating that leftover as "muted" would spend the press on
			// deleting a row nothing depends on - the bell would look unresponsive.
			const isMuted = canMute && current?.muted === true && current?.inherited === true;
			// Q-1: only a row in a shipped mode is a subscription to switch off. A legacy row of another mode
			// is shown as off (see FavoriteRow.isNotified), so the press has to write rather than delete -
			// set() upserts, and the row repairs itself into the shipped mode.
			const isSubscribed = current?.subscribed === true && note_ui_documentHistory.isShippedSubscriptionMode(normalized.entityType, current?.mode);
			if (isMuted || isSubscribed) {
				return this.clearFavoriteNotify(normalized);
			}
			if (canMute && current?.inherited === true) {
				// Outside the list only muting is on offer, and muting is what a covered object
				// gets here too: the depth of the covering subscription is not this row's to change.
				return this.setFavoriteNotify(normalized, MODE_MUTED);
			}
			const mode = this.#shippedModeOf(normalized.entityType);
			if (mode === null) {
				// Nothing to write: a knowledge base is subscribed with `all` alone, and `all` is not shipped.
				// Its row carries no bell either, so this is unreachable from the interface - it only keeps the
				// action honest for a caller that has one.
				return false;
			}
			return this.setFavoriteNotify(normalized, mode);
		}

		// Explicit depth, chosen in the popover of a row with nested documents.
		async setFavoriteNotify(target, mode) {
			return this.#writeNotify(target, mode);
		}

		// "Off" for a direct subscription and "resume" for a muted object are the same call.
		async clearFavoriteNotify(target) {
			return this.#writeNotify(target, null);
		}

		// subscriptionSet. Idempotent: the initiator is not excluded from the broadcast, so
		// this lands on top of the change it describes. Objects the sidebar knows nothing about are
		// skipped - inventing a state for them would light a bell on a row nobody asked about.
		applySubscriptionSet(params) {
			const mode = this.#normalizeMode(params?.mode);
			const target = this.#normalizeTarget({
				entityType: params?.scope,
				entityId: Number(params?.entityId)
			});
			this.#raiseHasSubscriptions(target, mode);
			// EVENT-01: a subscription written in another tab belongs somewhere in this list, and where is
			// the server's answer - the order is keyed on row ids the client has never seen. So the list is
			// marked stale and re-read from its first page on the next entry into the mode, instead of a row
			// being invented at a place of our choosing. Our own echo has nothing to re-read for.
			if (!this.#holdsSubscription(target, mode)) {
				this.#markSubscriptionsStale();
			}
			this.#applyRemoteMode(params, mode);
			this.#markStale(RefreshKey.SUBSCRIPTIONS_COUNT);
		}

		// subscriptionRemove. Since [P1] this is a subscription of its own going away and nothing else: a
		// star taken off no longer cascades into one (EVENT-01).
		applySubscriptionRemove(params) {
			const target = this.#normalizeTarget({
				entityType: params?.scope,
				entityId: Number(params?.entityId)
			});
			if (target !== null) {
				// AC-013. Done outside #applyRemoteMode on purpose: that path answers the bell of a row, and a
				// row that stands ONLY in the notifications list has no notification state to read, so it
				// would be taken for an object the sidebar knows nothing about and left alone.
				this.#dropSubscriptionRow(target);
			}
			this.#applyRemoteMode(params, null);
			this.#markStale(RefreshKey.SUBSCRIPTIONS_COUNT);
		}

		// A list nobody has read yet has nothing to lose and nothing to re-read: the first entry into the
		// mode will read it whole anyway.
		#markSubscriptionsStale() {
			// Unless its first page is on its way: that page may be older than the mark.
			if (!this.#state.subscriptionsLoaded.value && this.#subscriptionsRequest === null) {
				return;
			}
			this.#state.subscriptionsStale.value = true;
			this.#subscriptionsStaleGeneration = this.#invalidation;
			// The mode is already on screen, so there is no next entry into it to carry the re-read: the
			// list would stand without the row until the user switched modes or reloaded the page. The read
			// the switch would have done happens here instead, and the flag above still covers the mode
			// nobody is looking at.
			if (this.#state.favoritesMode.value === FAVORITES_MODE_NOTIFICATIONS) {
				void this.#loadSubscriptions(false);
			}
		}

		// DTO-02: the section itself is the only way into the notifications mode, and with nothing starred
		// it stands on this flag alone. So the flag follows the first subscription that reaches the list,
		// whoever wrote it - otherwise the mode is out of reach until the page is reloaded.
		#raiseHasSubscriptions(target, mode) {
			if (target !== null && note_ui_documentHistory.isShippedSubscriptionMode(target.entityType, mode)) {
				this.#state.hasSubscriptions.value = true;
			}
		}

		// And the one fact that lowers it again. The client keeps no count of subscriptions, but a list read
		// to its end IS one: its rows are judged by the very predicate the server answers DTO-02 with, so an
		// empty list with no cursor left is "follows nothing" and not a guess. Asked only of a list that has
		// been read - an unread one says nothing about the world.
		#settleHasSubscriptions() {
			if (!this.#state.subscriptionsLoaded.value || this.#state.subscriptionsCursor.value !== null) {
				return;
			}
			this.#state.hasSubscriptions.value = this.#state.subscriptions.value.length > 0;
		}

		// Whether the list on screen already stands as the event describes it. Our own write comes back
		// through the push channel as well (the initiator is not excluded from the broadcast), and by then
		// this tab has applied it: the mode is the one the block holds - the test #applyRemoteMode makes
		// for the same reason - and the row is where the write left it. A write that would ADD a row to the
		// list is not settled by that: the place of a new row is the server's answer.
		#holdsSubscription(target, mode) {
			if (target === null) {
				return false;
			}
			const current = this.#notifyStateOf(target.entityType, target.entityId);
			if (current === null || (current.mode ?? null) !== mode) {
				return false;
			}
			return !note_ui_documentHistory.isShippedSubscriptionMode(target.entityType, mode) || this.#findSubscriptionRow(target) !== null;
		}
		#applyRemoteMode(params, mode) {
			const target = this.#normalizeTarget({
				entityType: params?.scope,
				entityId: Number(params?.entityId)
			});
			if (target === null) {
				return;
			}
			const current = this.#notifyStateOf(target.entityType, target.entityId);
			// A covering change is worth following even for an object the block draws no row for: what it
			// covers may well be on screen. Anything else concerns a row that is not here.
			const covers = this.#coversOtherRows(target, current?.mode ?? null, mode);
			if (current === null) {
				if (covers) {
					void this.#refreshInheritance();
				}
				return;
			}

			// Our own write comes back through this channel too (the initiator is not excluded), and by then
			// the block already holds the mode being announced - re-reading everything again would cost a
			// second reload of the list per press. A mode that differs is news, and news is followed.
			const isKnown = (current.mode ?? null) === mode;
			this.#patchNotify(target, nextNotifyState(target.entityType, current, mode));
			if (covers && !isKnown) {
				void this.#refreshInheritance();
			}
		}
		async #writeNotify(target, mode) {
			const normalized = this.#normalizeTarget(target);
			if (normalized === null) {
				return false;
			}
			const key = favoriteKey(normalized.entityType, normalized.entityId);
			if (this.#state.favoritesNotifyPending[key] === true) {
				return false;
			}

			// Optimistic: the state a successful call leads to follows from DTO-02 alone - a direct row
			// never changes the coverage an object gets from above - so nothing has to be re-read.
			const previous = this.#notifyStateOf(normalized.entityType, normalized.entityId);
			this.#patchNotify(normalized, nextNotifyState(normalized.entityType, previous, mode));
			this.#state.favoritesNotifyPending[key] = true;
			try {
				await (mode === null ? this.#api.removeSubscription(normalized) : this.#api.setSubscription(normalized, mode));
				this.#raiseHasSubscriptions(normalized, mode);

				// The list gained a row, and where it belongs in the order is the server's answer, so it is
				// re-read rather than invented here (EVENT-01) - the same treatment a subscription written in
				// another tab gets. Asked for on our own write instead of waiting for its echo from the push:
				// the write has to reach the list even where the channel is silent.
				if (note_ui_documentHistory.isShippedSubscriptionMode(normalized.entityType, mode) && this.#findSubscriptionRow(normalized) === null) {
					this.#markSubscriptionsStale();
				}

				// AC-008 / AC-009: the row leaves the notifications list once the removal is ANSWERED. Not
				// optimistically: the list is paged by a cursor over a server-side order, so a row taken out
				// of the middle of a read window has nowhere to be put back if the call fails. A press that
				// only resumes a muted object drops nothing - a muted object is on no page of this list.
				if (mode === null) {
					this.#dropSubscriptionRow(normalized);
				}
				if (this.#coversOtherRows(normalized, previous?.mode ?? null, mode)) {
					await this.#refreshInheritance();
				}

				// Second announcement, this one with the server's answer behind it: a listener that cannot
				// derive coverage on its own (the bell of the editor under a subscribed knowledge base) waits
				// for exactly this one instead of the push.
				this.#announceNotify(normalized, this.#notifyStateOf(normalized.entityType, normalized.entityId), true);
				void this.refreshSubscriptionsCount();
				return true;
			} catch (error) {
				// The failed change goes back to what it was and the composition of the list is
				// untouched: notifications and membership are separate things.
				this.#patchNotify(normalized, previous);
				this.#notify(this.#messages.favoriteNotifyFailed || error?.message || '');
				return false;
			} finally {
				delete this.#state.favoritesNotifyPending[key];
			}
		}

		// Both surfaces of the same state: the row of the block and the coverage map its branch reads.
		#patchNotify(target, notify) {
			if (notify === null) {
				return;
			}
			if (this.#findRow(target) !== null) {
				this.#patchRow(target, {
					notify
				});
			}

			// The same object may stand in both lists, and the row of the notifications mode reads its bell
			// from its own copy of the DTO - patching only the favorites would leave that bell behind.
			this.#patchSubscriptionRow(target, {
				notify
			});
			if (target.entityType === 'document' && this.#state.favoritesCoverage[String(target.entityId)] !== undefined) {
				this.#state.favoritesCoverage[String(target.entityId)] = notify;
			}

			// Same reasoning as the star: the bell of the open document has to follow the bell of the row
			// within the frame of the press, and pull only confirms it a moment later.
			if (!this.#applyingExternalNotify) {
				this.#announceNotify(target, notify, false);
			}
		}

		// One announcement of a notification state over the local bus. `confirmed` says whether the
		// server has already accepted the change: a listener that has to re-read something (coverage from
		// above) can only trust the confirmed one.
		#announceNotify(target, notify, confirmed) {
			if (notify === null) {
				return;
			}

			// Delivery is synchronous and the bus carries no sender, so the flag is what tells our own echo
			// (see applyExternalNotify) apart from a foreign announcement.
			this.#announcingNotify = true;
			try {
				main_core_events.EventEmitter.emit(NoteEvent.SUBSCRIPTION_CHANGED, new main_core_events.BaseEvent({
					data: {
						scope: target.entityType,
						entityId: target.entityId,
						state: notify,
						confirmed
					}
				}));
			} finally {
				this.#announcingNotify = false;
			}
		}

		// The other side of SUBSCRIPTION_CHANGED: the bell of the editor or of the knowledge base page was
		// pressed, so the row adopts the state without waiting for pull.
		applyExternalNotify(params) {
			if (this.#announcingNotify) {
				// Our own announcement, delivered back to us because the bus has one channel for everyone.
				return;
			}
			const target = this.#normalizeTarget({
				entityType: params?.scope,
				entityId: Number(params?.entityId)
			});
			if (target === null) {
				return;
			}
			const state = params?.state ?? null;
			const previous = this.#notifyStateOf(target.entityType, target.entityId);
			this.#applyingExternalNotify = true;
			try {
				if (state === null) {
					// A sender that reports no state (the plain "something changed" signal) leaves the row to the
					// server: coverage from above cannot be derived from that, and the page carries notify per row.
					void this.reloadFavorites();
					return;
				}
				this.#patchNotify(target, state);
			} finally {
				this.#applyingExternalNotify = false;
			}
			if (params?.confirmed === true) {
				// A subscription written anywhere makes the section reachable, the bell of the editor
				// included. Only the confirmed announcement counts: an optimistic one may still fail.
				this.#raiseHasSubscriptions(target, state.mode ?? null);

				// And the list of the mode gains a row the same way, whoever pressed the bell. The editor
				// stands in this tab, so this is the announcement the list hears - the push is the same news
				// arriving again, and by then the mark is spent.
				if (note_ui_documentHistory.isShippedSubscriptionMode(target.entityType, state.mode ?? null) && this.#findSubscriptionRow(target) === null) {
					this.#markSubscriptionsStale();
				}
			}

			// Only once the sender has the server's answer: re-reading on the optimistic announcement would
			// read the state from before the write and put it back on screen (`confirmed` in the payload).
			if (params?.confirmed === true && this.#coversOtherRows(target, previous?.mode ?? null, state.mode ?? null)) {
				void this.#refreshInheritance();
			}
		}
		#normalizeMode(mode) {
			return [...POSITIVE_MODES, MODE_MUTED].includes(mode) ? mode : null;
		}

		// The mode one press writes for the scope: the first the shipping holds, the same rule the bell of
		// the editor follows for its own toggle. Absent - the scope ships no subscription at all.
		#shippedModeOf(entityType) {
			return note_ui_documentHistory.SHIPPED_SUBSCRIPTION_MODES[entityType]?.[0] ?? null;
		}

		// The branch loaders answer with state rather than by throwing: a branch that is still not there
		// after the read is the failure, and an empty one that did arrive is a valid answer.
		#reportBranchResult(key, isLoaded) {
			if (isLoaded) {
				return;
			}
			this.#state.favoritesBranchError[key] = this.#messages.favoritesBranchError || '';
		}
		#normalizeExpandTarget(item) {
			const target = this.#normalizeTarget(item);
			const collectionId = Number(item?.collectionId);
			if (target === null || !Number.isInteger(collectionId) || collectionId <= 0) {
				return null;
			}
			return {
				...target,
				collectionId,
				expandVia: item?.expandVia === 'accessibleTree' ? 'accessibleTree' : 'tree',
				scope: typeof item?.scope === 'string' ? item.scope : ''
			};
		}

		// favoriteAdd. Idempotent by contract: the initiator is not excluded from the
		// broadcast, so this lands on top of the optimistic change it describes.
		async applyFavoriteAdd(params) {
			const target = this.#normalizeTarget(params);
			if (target === null) {
				return;
			}
			this.#setIndex(target, true);
			this.#applyPositions(params?.affectedPositions);
			this.#markStale(RefreshKey.FAVORITES_COUNT);

			// The push carries the finished row, in the same shape a page of the list does - so a
			// row the block has never seen goes in from here, and one it holds (the provisional row of a press
			// of our own) is replaced by it.
			const item = this.#api.normalizeFavoriteItem(params?.item);
			if (item !== null) {
				this.#putRow(item);
				return;
			}
			const row = this.#findRow(target);
			if (row === null) {
				// No row in the payload and none on screen: only a page of the list can put a complete one in
				// the block, and the new row is on the first one (it goes in on top).
				await this.reloadFavorites();
				return;
			}
			const position = Number(params?.position);
			if (Number.isFinite(position)) {
				this.#patchRow(target, {
					position
				});
			}
		}

		// favoriteRemove.
		applyFavoriteRemove(params) {
			const target = this.#normalizeTarget(params);
			if (target === null) {
				return;
			}
			this.#setIndex(target, false);
			this.#dropRow(target);
			this.#markStale(RefreshKey.FAVORITES_COUNT);
		}

		// favoriteMove. Mass renumbering arrives as requestRefetch instead of positions.
		async applyFavoriteMove(params) {
			if (params?.requestRefetch === true) {
				await this.reloadFavorites();
				return;
			}
			const target = this.#normalizeTarget(params);
			if (target === null) {
				return;
			}
			if (this.#findRow(target) === null) {
				// A row carried in from beyond the loaded pages can land inside the visible range, and
				// patching only touches rows already loaded - it would stay invisible until a reload. Same
				// answer favoriteAdd gives for a row it has never seen.
				await this.reloadFavorites();
				return;
			}

			// The same code as a move of our own: an event of another session differs only in where the
			// numbers came from.
			this.#applyServerPosition(target, params);
		}

		// Manual order. The gap comes from the drag as a pair of row ids; the order moves at once
		// and is then overwritten by what the server confirmed - two sessions reordering the same list can
		// only converge on the server's answer.
		async moveFavoriteRow(dragId, targetId, placement) {
			const rows = this.#state.favorites.value;
			const dragRow = rows.find(row => Number(row.id) === Number(dragId)) ?? null;
			const targetRow = rows.find(row => Number(row.id) === Number(targetId)) ?? null;
			if (dragRow === null || targetRow === null || dragRow === targetRow) {
				return false;
			}
			const target = this.#normalizeTarget(dragRow);
			if (target === null) {
				return false;
			}

			// The position the server last confirmed for this row. Putting that one value back is
			// what returns the order - and unlike a snapshot of the whole list it cannot resurrect a row
			// that left the block while the request was in flight.
			const confirmedPosition = Number(dragRow.position);
			const position = this.#insertPositionOf(dragRow, targetRow, placement);
			this.#reorderLocal(dragRow, targetRow, placement);
			let response = null;
			try {
				response = await this.#api.moveFavorite(target, position);
			} catch (error) {
				if (Number.isFinite(confirmedPosition)) {
					this.#patchRow(target, {
						position: confirmedPosition
					});
				}
				this.#notify(this.#messages.favoriteMoveFailed || error?.message || '');
				return false;
			}
			this.#applyServerPosition(target, response);
			return true;
		}

		// The moved row is patched last: the renumbering carries a value for it too, and the one the
		// server assigned to the move itself is the newer of the two.
		#applyServerPosition(target, response) {
			this.#applyPositions(response?.affectedPositions);
			const position = Number(response?.position);
			if (Number.isFinite(position)) {
				this.#patchRow(target, {
					position
				});
			}
			this.#refreshCursorFromTail();
		}

		// The cursor is the position of the last loaded row, and reordering moves it: left as it
		// was, the next page would be asked for from a place no row stands in any more.
		#refreshCursorFromTail() {
			if (this.#state.favoritesCursor.value === null) {
				return;
			}

			// A row the server has not named yet (a provisional row of a press in flight) is no cursor: the
			// next page would be asked for from a position and an id the list does not have.
			const rows = this.#state.favorites.value;
			const tail = [...rows].reverse().find(row => Number(row.id) > 0) ?? null;
			if (tail === null) {
				return;
			}
			this.#state.favoritesCursor.value = {
				position: Number(tail.position),
				id: Number(tail.id)
			};
		}

		// The ordinal number of the insertion point in the list, counted without the row being
		// moved: 1 is the first row. The client never computes a POSITION of its own.
		#insertPositionOf(dragRow, targetRow, placement) {
			const ids = this.#state.favorites.value.map(row => Number(row.id)).filter(id => id !== Number(dragRow.id));
			const targetIndex = ids.indexOf(Number(targetRow.id));
			if (targetIndex < 0) {
				return null;
			}
			return (placement === 'before' ? targetIndex : targetIndex + 1) + 1;
		}

		// Optimistic order. A position between the two neighbours of the gap is synthesised so the row
		// sorts where it was dropped; the authoritative values arrive with the response.
		#reorderLocal(dragRow, targetRow, placement) {
			const list = this.#state.favorites.value.filter(row => Number(row.id) !== Number(dragRow.id));
			const targetIndex = list.findIndex(row => Number(row.id) === Number(targetRow.id));
			if (targetIndex < 0) {
				return;
			}
			const insertIndex = placement === 'before' ? targetIndex : targetIndex + 1;
			// Order is POSITION DESC: the row above the gap holds the higher value.
			const above = insertIndex > 0 ? Number(list[insertIndex - 1].position) : null;
			const below = insertIndex < list.length ? Number(list[insertIndex].position) : null;
			let position = Number(dragRow.position) || 0;
			if (above !== null && below !== null) {
				position = Math.floor((above + below) / 2);
			} else if (above !== null) {
				position = above - 1;
			} else if (below !== null) {
				position = below + 1;
			}
			list.splice(insertIndex, 0, {
				...dragRow,
				position
			});
			this.#state.favorites.value = list;
		}
		async #addFavorite(target, hint) {
			// Optimistic: the star fills in and the row goes into the block before the round trip, both
			// falling back on failure. The provisional row carries the key of the real one, so the answer
			// replaces it where it stands instead of remounting a row the user is already looking at.
			this.#setIndex(target, true);
			const hasProvisional = this.#insertProvisionalRow(target, hint);
			let response = null;
			try {
				response = await this.#api.addFavorite(target, null);
			} catch (error) {
				this.#setIndex(target, false);
				if (hasProvisional) {
					this.#dropRow(target);
				}
				this.#notify(this.#messages.favoriteAddFailed || error?.message || '');
				return false;
			}
			this.#applyPositions(response.affectedPositions);
			void this.refreshFavoritesCount();
			if (response.item !== null) {
				this.#putRow(response.item);
				return true;
			}

			// No row in the answer: the object is not in the list the server would hand out (rights, trash),
			// or an older server answered. Which rows the block holds is its answer either way.
			await this.reloadFavorites();
			return true;
		}

		// A row built from what the pressed star knows, standing in until the server's own row arrives.
		// Everything but the values only the server assigns; an empty title is no row at all - a nameless
		// row would be worse than the wait it saves.
		#provisionalRow(target, hint) {
			const title = typeof hint?.title === 'string' ? hint.title.trim() : '';
			if (title === '') {
				return null;
			}
			const collectionId = target.entityType === 'collection' ? target.entityId : Number(hint?.collectionId);
			const parentId = Number(hint?.parentId);
			return {
				// The server names the row (id) and where it stands (position). Until then the row sorts to
				// the top, which is where an added row goes.
				id: null,
				entityType: target.entityType,
				entityId: target.entityId,
				title,
				emoji: typeof hint?.emoji === 'string' && hint.emoji !== '' ? hint.emoji : null,
				position: this.#topPosition() + 1,
				collectionId: Number.isInteger(collectionId) && collectionId > 0 ? collectionId : 0,
				parentId: Number.isInteger(parentId) && parentId > 0 ? parentId : null,
				// A chevron is only offered for a branch the row knows how to read.
				hasChildren: hint?.hasChildren === true && Number.isInteger(collectionId) && collectionId > 0,
				expandVia: hint?.expandVia === 'accessibleTree' ? 'accessibleTree' : 'tree',
				notify: {
					...EMPTY_NOTIFY
				},
				// What the star knows about the base; an unknown right is a refusal, as in a page of the list.
				canEditCollection: hint?.canEditCollection === true,
				canManagePermissions: hint?.canManagePermissions === true,
				isArchived: hint?.isArchived === true,
				collectionArchived: hint?.collectionArchived === true,
				rightsPending: false,
				isProvisional: true
			};
		}

		// Answers whether the block took a provisional row: the caller has to know whether there is one to
		// take back if the write fails.
		#insertProvisionalRow(target, hint) {
			if (this.#findRow(target) !== null) {
				return false;
			}
			const row = this.#provisionalRow(target, hint);
			if (row === null) {
				return false;
			}
			this.#putRow(row);
			// Kept with the press: a page read landing before the answer rebuilds the list from the server's
			// rows, and the provisional row is on none of them yet (see #reapplyUnanswered).
			const pending = this.#unanswered.get(favoriteKey(target.entityType, target.entityId));
			if (pending !== undefined) {
				pending.row = row;
			}
			return true;
		}

		// One finished row into the block, in place of whatever stood under its key.
		#putRow(row) {
			const target = this.#normalizeTarget(row);
			if (target === null) {
				return;
			}
			const rest = this.#state.favorites.value.filter(item => !(item.entityType === target.entityType && Number(item.entityId) === target.entityId));
			this.#state.favorites.value = this.#sort([...rest, row]);
		}

		// Position of the first row of the block; order is POSITION DESC.
		#topPosition() {
			const rows = this.#state.favorites.value;
			return rows.length > 0 ? Number(rows[0].position) || 0 : 0;
		}

		// Removal.
		async #removeFavorite(target) {
			const snapshot = this.#snapshotOf(target);
			this.#setIndex(target, false);
			this.#dropRow(target);
			try {
				await this.#api.removeFavorite(target);
			} catch (error) {
				this.#rollback(target, snapshot);
				this.#notify(this.#messages.favoriteRemoveFailed || error?.message || '');
				return true;
			}
			void this.refreshFavoritesCount();

			// Taking a row out reports nothing: the star itself is the feedback, and a toast for every press
			// is noise. There is no undo offer - the row goes back by pressing the star again, so the
			// removal response is not read here.
			return false;
		}
		async #load(append) {
			// No lists, no read: the block settles empty instead of standing with a loader and then an
			// error. Held here rather than at every caller - the block, the scroll sentinel, the pushes
			// and every gesture that re-reads the list all end up in this one place.
			if (!this.#personalListsEnabled) {
				this.#state.favoritesHydrated.value = true;
				this.#state.favoritesStale.value = false;
				this.#state.favoritesLoading.value = false;
				this.#state.favoritesError.value = null;
				return;
			}

			// A next page asked for while the first page of the list is read anew ("Retry" after a failed next
			// page, the scroll sentinel) would be a page of the old list, its cursor from the old pages: the new
			// first page answers it, and its own next page is asked for from there.
			if (append && this.#state.favoritesRequest) {
				await this.#state.favoritesRequest;
				return;
			}

			// Concurrent first reads collapse into one, the same way the accessible tree does it.
			while (!append && this.#state.favoritesRequest) {
				// eslint-disable-next-line no-await-in-loop
				await this.#state.favoritesRequest;
				if (!this.#state.favoritesStale.value) {
					return;
				}
			}
			const request = this.#loadRequest(append);
			if (append) {
				await request;
				return;
			}
			this.#state.favoritesRequest = request;
			try {
				await request;
			} finally {
				if (this.#state.favoritesRequest === request) {
					this.#state.favoritesRequest = null;
				}
			}
		}
		async #loadRequest(append) {
			this.#state.favoritesLoading.value = true;
			const sequence = append ? this.#favoritesSequence : ++this.#favoritesSequence;
			const isCurrent = () => sequence === this.#favoritesSequence;
			const staleToken = this.#state.favoritesStaleToken;
			// The count this read sets out at: the answers stamped after it are the ones its page cannot
			// know about, and they are applied over it when it lands.
			const readGeneration = this.#generation;
			const readInvalidation = this.#invalidation;
			const readId = ++this.#readSeq;
			this.#readsInFlight.set(readId, readGeneration);
			const listGeneration = this.#refreshGenerationOf(RefreshKey.FAVORITES);
			const counted = append ? null : this.#countGenerations();
			try {
				const response = await this.#api.listFavorites({
					limit: PAGE_SIZE$1,
					afterCursor: append ? this.#state.favoritesCursor.value : null,
					...(counted === null ? {} : {
						withCounts: true
					})
				});
				if (!isCurrent()) {
					return;
				}
				this.#state.favorites.value = append ? this.#merge(this.#state.favorites.value, response.items) : this.#sort(response.items);
				this.#state.favoritesCursor.value = response.nextCursor;
				this.#state.favoritesHasNextPage.value = response.hasNextPage;
				this.#state.favoritesHydrated.value = true;
				this.#state.favoritesError.value = null;
				this.#state.favoritesErrorOnAppend.value = false;
				if (this.#state.favoritesStaleToken === staleToken) {
					this.#state.favoritesStale.value = false;
				}
				for (const row of response.items) {
					this.#state.favoriteIndex[favoriteKey(row.entityType, row.entityId)] = true;
				}
				this.#reapplySettled(readGeneration);
				this.#reapplyUnanswered();
				this.#replayRowOperations(LIST_FAVORITES, readInvalidation, !append);
				if (!append) {
					this.#settleFirstPage(RefreshKey.FAVORITES, listGeneration, counted, response.counts);
				}
			} catch (error) {
				if (!isCurrent()) {
					return;
				}

				// The failure stays inside the block: the rest of the sidebar is untouched and
				// the block itself offers a retry.
				this.#state.favoritesError.value = this.#messages.favoritesLoadError || error?.message || '';
				this.#state.favoritesErrorOnAppend.value = append;
			} finally {
				if (isCurrent()) {
					this.#state.favoritesLoading.value = false;
				}
				this.#readsInFlight.delete(readId);
				this.#pruneSettled();
			}
		}
		async #loadSubscriptions(append) {
			while (this.#subscriptionsRequest !== null) {
				// Joining the request in flight answers the caller only when both ask for the same page. A
				// first read that joined an append would return with the list still holding its old rows and
				// its stale mark still up - the re-read the mark asked for would be lost until the next entry
				// into the mode. So it waits the append out and then reads its own page. The same goes for a
				// first page that set out before the list was marked: it cannot answer the mark.
				const joined = this.#subscriptionsRequestAppend === append && (append || this.#subscriptionsRequestGeneration >= this.#subscriptionsStaleGeneration);
				// eslint-disable-next-line no-await-in-loop
				await this.#subscriptionsRequest;
				if (joined) {
					return;
				}
			}
			const readGeneration = this.#invalidation;
			const request = this.#readSubscriptionsPage(append, readGeneration);
			this.#subscriptionsRequest = request;
			this.#subscriptionsRequestAppend = append;
			this.#subscriptionsRequestGeneration = readGeneration;
			try {
				await request;
			} finally {
				if (this.#subscriptionsRequest === request) {
					this.#subscriptionsRequest = null;
				}
			}
		}
		async #readSubscriptionsPage(append, readGeneration) {
			this.#state.subscriptionsLoading.value = true;
			this.#state.subscriptionsError.value = null;
			const listGeneration = this.#refreshGenerationOf(RefreshKey.SUBSCRIPTIONS);
			const counted = append ? null : this.#countGenerations();
			try {
				const page = await this.#api.listSubscriptions({
					limit: PAGE_SIZE$1,
					afterCursor: append ? this.#state.subscriptionsCursor.value : null,
					...(counted === null ? {} : {
						withCounts: true
					})
				});
				this.#state.subscriptions.value = append ? [...this.#state.subscriptions.value, ...page.items] : page.items;
				this.#state.subscriptionsCursor.value = page.nextCursor;
				this.#state.subscriptionsLoaded.value = true;
				if (!append && readGeneration >= this.#subscriptionsStaleGeneration) {
					this.#state.subscriptionsStale.value = false;
				}
				this.#settleHasSubscriptions();

				// The star of a row of this list comes from the same index the favorites pages feed, so both
				// modes and the tree answer with one state. The rows carry the server's flag (DTO-01), and a
				// press still outlives the page it raced - hence the reapply below, as in the favorites read.
				for (const row of page.items) {
					this.#state.favoriteIndex[favoriteKey(row.entityType, row.entityId)] = row.isFavorite === true;
				}
				this.#reapplyUnanswered();
				this.#replayRowOperations(LIST_SUBSCRIPTIONS, readGeneration, !append);
				if (!append) {
					this.#settleFirstPage(RefreshKey.SUBSCRIPTIONS, listGeneration, counted, page.counts);
				}
			} catch (error) {
				// The failure stays inside the mode that asked for the page: the favorites list keeps its
				// own rows and its own error, and the section offers a retry.
				this.#state.subscriptionsError.value = this.#messages.favoritesLoadError || error?.message || '';
			} finally {
				this.#state.subscriptionsLoading.value = false;
			}
		}

		// A page read that set out before the press was built from state older than it, so returning it
		// verbatim would light a star back up that the user has just put out - and put it out again a moment
		// later, when the answer to the press arrives. The press wins until it is answered.
		#reapplyUnanswered() {
			for (const {
				target,
				value,
				row
			} of this.#unanswered.values()) {
				this.#setIndex(target, value);
				if (!value) {
					this.#dropRow(target);
					continue;
				}

				// The row the press put in the block belongs to the press as well: the page that has just
				// landed was read before it and knows nothing of it yet.
				if (row !== null && this.#findRow(target) === null) {
					this.#putRow(row);
				}
			}
		}

		/**
		 * The answer to a press, remembered until every read that set out before it has landed. Called
		 * where the hold of {@see #unanswered} is released - the moment the block stops being protected
		 * by it and a read older than the answer could still hand the old row back.
		 *
		 * `row` is what the block is to hold for this object; null for a removal, and null for an addition
		 * whose row the block already carries - a landing page brings its own copy of that one.
		 */
		#settle(target, value, row = null) {
			if (this.#readsInFlight.size === 0) {
				// Nothing is on its way, so nothing can arrive built from state older than this answer: a read
				// dispatched from here on asks a server that already knows it.
				this.#settled.clear();
				return;
			}
			this.#generation += 1;
			this.#settled.set(favoriteKey(target.entityType, target.entityId), {
				target,
				value,
				row,
				generation: this.#generation
			});
		}

		// Answers the landing page could not know about - those stamped after it set out - applied over it.
		#reapplySettled(readGeneration) {
			for (const {
				target,
				value,
				row,
				generation
			} of this.#settled.values()) {
				if (generation < readGeneration) {
					continue;
				}
				this.#setIndex(target, value);
				if (!value) {
					this.#dropRow(target);
					continue;
				}
				if (row !== null && this.#findRow(target) === null) {
					this.#putRow(row);
				}
			}
		}

		// An answer older than every read still on its way is one no page can contradict any more.
		#pruneSettled() {
			let oldest = Number.POSITIVE_INFINITY;
			for (const generation of this.#readsInFlight.values()) {
				oldest = Math.min(oldest, generation);
			}
			for (const [key, entry] of this.#settled) {
				if (entry.generation < oldest) {
					this.#settled.delete(key);
				}
			}
		}
		#snapshotOf(target) {
			const row = this.#findRow(target);
			return {
				row: row === null ? null : {
					...row
				}
			};
		}
		#rollback(target, snapshot) {
			this.#setIndex(target, true);
			if (snapshot.row !== null) {
				this.#state.favorites.value = this.#sort([...this.#state.favorites.value, snapshot.row]);
			}
		}
		#setIndex(target, value) {
			const key = favoriteKey(target.entityType, target.entityId);
			const previous = this.#state.favoriteIndex[key];
			this.#state.favoriteIndex[key] = value;

			// Every star of the object on this page has to agree within the frame of the press, and the pull
			// event only arrives a moment later - so the flag is announced locally from the one place that
			// writes it. Announcing an adopted value back would bounce it, hence the guard.
			if (previous !== value && !this.#applyingExternalFavorite) {
				// Guarded the same way as the bell: the announcement comes back through the bus, and adopting
				// our own would cost a re-read of the list on every press (see applyExternalFavorite).
				this.#announcingFavorite = true;
				try {
					main_core_events.EventEmitter.emit(NoteEvent.FAVORITE_CHANGED, new main_core_events.BaseEvent({
						data: {
							entityType: target.entityType,
							entityId: target.entityId,
							isFavorite: value
						}
					}));
				} finally {
					this.#announcingFavorite = false;
				}
			}
		}

		// The other side of FAVORITE_CHANGED: a star pressed outside the sidebar (the activity line of the
		// editor, the knowledge base page) lands here, so the row lights up without waiting for pull.
		applyExternalFavorite(params) {
			if (this.#announcingFavorite) {
				return;
			}
			const target = this.#normalizeTarget(params);
			if (target === null) {
				return;
			}
			const value = params?.isFavorite === true;
			// `confirmed` says the sender has the server's answer behind it - the answer to the write, or the
			// refusal that rolled it back. Until then the press of another surface is as unanswered as one of
			// our own, and is protected the same way (see #reapplyUnanswered).
			const confirmed = params?.confirmed === true;
			const key = favoriteKey(target.entityType, target.entityId);
			this.#applyingExternalFavorite = true;
			try {
				this.#setIndex(target, value);
			} finally {
				this.#applyingExternalFavorite = false;
			}
			const pending = this.#unanswered.get(key) ?? null;
			if (confirmed) {
				// The hold goes, so what the answer decided is kept against the reads that set out before it
				// (see #settle). The row of an addition arrives with the answer below, and is put there.
				this.#unanswered.delete(key);
				this.#settle(target, value, null);
			}
			const row = this.#findRow(target);
			if (!value) {
				// A provisional row is not a loaded one: taking it back leaves no hole in the page behind it.
				const droppedLoadedRow = row !== null && row.isProvisional !== true;
				if (row !== null) {
					this.#dropRow(target);
				}
				if (!confirmed) {
					// Nothing is re-read while the removal is unanswered: a page read racing it can be built
					// from state older than the press and would hand the row straight back.
					this.#unanswered.set(key, {
						target,
						value: false,
						row: null,
						hadRow: droppedLoadedRow
					});
					return;
				}

				// A loaded row that left the block leaves the page one row short, and only a read closes it -
				// but there is nothing to close it with unless the server still holds a next page.
				if ((droppedLoadedRow || pending?.hadRow === true) && this.#state.favoritesHasNextPage.value) {
					void this.reloadFavorites();
				}
				return;
			}

			// The sender that has the server's answer reports the finished row with it, so the block
			// completes the row it drew on the press without a read of its own and without waiting for pull.
			const item = this.#api.normalizeFavoriteItem(params?.item);
			if (item !== null) {
				this.#putRow(item);
				if (confirmed) {
					// The finished row belongs to the answer as much as the flag does: a page read older than
					// it carries no such row, and this is what puts it back over one (see #reapplySettled).
					this.#settle(target, true, item);
				}
				return;
			}
			if (confirmed) {
				// Answered, and the answer carried no row: an older server, or an object the list does not
				// hand out. A provisional row cannot be left standing on that.
				if (row === null || row.isProvisional === true) {
					void this.reloadFavorites();
				}
				return;
			}

			// The optimistic announcement of the press: the star reports what it knows about its object, so the
			// row appears within the frame of the press. A star with no title to report keeps the read.
			if (row === null && !this.#insertProvisionalRow(target, params?.hint)) {
				void this.reloadFavorites();
				return;
			}
			this.#unanswered.set(key, {
				target,
				value: true,
				row: this.#findRow(target)
			});
		}
		#findRow(target) {
			return this.#state.favorites.value.find(row => row.entityType === target.entityType && Number(row.entityId) === target.entityId) ?? null;
		}
		#dropRow(target) {
			this.#state.favorites.value = this.#state.favorites.value.filter(row => !(row.entityType === target.entityType && Number(row.entityId) === target.entityId));
			if (this.#findSubscriptionRow(target) === null) {
				this.#clearRowExpansion(target);
			}
		}

		// A row that leaves the block takes its expansion with it - its own and that of everything opened
		// inside its branch, whose keys carry the row's key as their scope. Back in the block, it comes back
		// closed rather than with the branches it had before it was removed. The expansion space is shared by
		// the two modes (one key per object), so it is only cleared once the object is out of both lists.
		#clearRowExpansion(target) {
			const key = favoriteKey(target.entityType, target.entityId);
			const scopePrefix = `${key}/`;
			for (const map of [this.#state.favoritesExpanded, this.#state.favoritesBranchError, this.#state.favoritesBranchContext]) {
				for (const stored of Object.keys(map)) {
					if (stored === key || stored.startsWith(scopePrefix)) {
						delete map[stored];
					}
				}
			}
		}

		// The second list (STATE-01). Its rows are read-only apart from these three: the list has no
		// order to maintain, no index behind it and no provisional rows, so it needs none of the bookkeeping
		// the favorites list carries.

		#findSubscriptionRow(target) {
			return this.#state.subscriptions.value.find(row => row.entityType === target.entityType && Number(row.entityId) === target.entityId) ?? null;
		}
		#patchSubscriptionRow(target, patch) {
			if (this.#findSubscriptionRow(target) === null) {
				return;
			}
			this.#state.subscriptions.value = this.#state.subscriptions.value.map(row => row.entityType === target.entityType && Number(row.entityId) === target.entityId ? {
				...row,
				...patch
			} : row);
		}

		// The row is taken out of the array in place. The page is NOT re-read and the cursor is NOT moved:
		// the cursor names the window already read, and a row leaving the middle of it moves nothing - a
		// re-read from the old cursor would skip rows nobody has scrolled past yet.
		#dropSubscriptionRow(target) {
			if (!this.#state.subscriptionsLoaded.value || this.#findSubscriptionRow(target) === null) {
				return;
			}
			this.#state.subscriptions.value = this.#state.subscriptions.value.filter(row => !(row.entityType === target.entityType && Number(row.entityId) === target.entityId));
			// The row that just left may have been the last one the user followed, and the section stands on
			// that answer once the favorites are empty too.
			this.#settleHasSubscriptions();
			if (this.#findRow(target) === null) {
				this.#clearRowExpansion(target);
			}
		}
		#patchRow(target, patch) {
			const next = this.#state.favorites.value.map(row => row.entityType === target.entityType && Number(row.entityId) === target.entityId ? {
				...row,
				...patch
			} : row);
			this.#state.favorites.value = this.#sort(next);
		}
		#applyPositions(rawEntries) {
			const positionByRowId = new Map();
			for (const entry of Array.isArray(rawEntries) ? rawEntries : []) {
				const id = Number(entry?.id);
				const position = Number(entry?.position);
				if (Number.isInteger(id) && id > 0 && Number.isFinite(position)) {
					positionByRowId.set(id, position);
				}
			}
			if (positionByRowId.size === 0) {
				return;
			}
			const next = this.#state.favorites.value.map(row => positionByRowId.has(Number(row.id)) ? {
				...row,
				position: positionByRowId.get(Number(row.id))
			} : row);
			this.#state.favorites.value = this.#sort(next);
		}
		#merge(current, incoming) {
			const merged = [...current];
			for (const row of incoming) {
				const index = merged.findIndex(item => Number(item.id) === Number(row.id));
				if (index >= 0) {
					merged[index] = {
						...merged[index],
						...row
					};
					continue;
				}
				merged.push(row);
			}
			return this.#sort(merged);
		}

		// Server order: POSITION DESC, ID DESC.
		#sort(rows) {
			return [...rows].sort((left, right) => {
				const leftPosition = Number(left?.position || 0);
				const rightPosition = Number(right?.position || 0);
				if (leftPosition !== rightPosition) {
					return rightPosition - leftPosition;
				}
				return Number(right?.id || 0) - Number(left?.id || 0);
			});
		}
		#normalizeTarget(target) {
			const entityType = target?.entityType;
			const entityId = Number(target?.entityId);
			if (!ENTITY_TYPES.includes(entityType) || !Number.isInteger(entityId) || entityId <= 0) {
				return null;
			}
			return {
				entityType,
				entityId
			};
		}
	}

	class SidebarHydrationActions {
		#state;
		#keyOf;
		#normalizeParentId;
		constructor({
			state,
			keyOf,
			normalizeParentId
		}) {
			this.#state = state;
			this.#keyOf = keyOf;
			this.#normalizeParentId = normalizeParentId;
		}
		hydrateFromInitialContext(context) {
			if (!main_core.Type.isPlainObject(context)) {
				return false;
			}
			const normalizedDocument = this.#normalizeDocument(context.document);
			if (!normalizedDocument) {
				return false;
			}
			const selectedCollectionId = this.#toPositiveInt(context.selectedCollectionId ?? context.collectionId ?? normalizedDocument.collectionId);
			const selectedDocId = this.#toPositiveInt(context.selectedDocId ?? normalizedDocument.id);
			if (selectedCollectionId === null || selectedDocId === null) {
				return false;
			}
			this.#hydrateBranches(context.branches, selectedCollectionId, context.branchCursors);
			this.#hydrateExpandedDocs(context.expandedDocs);
			this.#state.selectedCollectionId.value = selectedCollectionId;
			this.#state.selectedDocId.value = selectedDocId;
			return true;
		}
		hydrateInitialCollections(payload) {
			if (!main_core.Type.isPlainObject(payload)) {
				return false;
			}
			this.setGlobalPermissions(payload.permissions);
			const rawItems = Array.isArray(payload.items) ? payload.items : [];
			const collections = rawItems.map(item => this.#normalizeCollection(item)).filter(item => item !== null);
			this.#state.collections.value = collections;
			this.#state.collectionsCursor.value = payload.nextCursor ?? null;
			this.#state.collectionsHasNextPage.value = payload.nextCursor !== null && payload.nextCursor !== undefined;
			this.#state.collectionsLoading.value = false;
			return true;
		}
		setGlobalPermissions(rawPermissions) {
			const normalized = this.#normalizeGlobalPermissions(rawPermissions);
			this.#state.globalPermissions.canEditCollections = normalized.canEditCollections;
			this.#state.globalPermissions.canEditGlobalPermissions = normalized.canEditGlobalPermissions;
			this.#state.globalPermissions.canImport = normalized.canImport;
			this.#state.globalPermissions.canImportWiki = normalized.canImportWiki;
			this.#state.globalPermissions.canImportLanding = normalized.canImportLanding;
			this.#state.globalPermissions.canImportOutline = normalized.canImportOutline;
			this.#state.globalPermissions.hasUnfinishedOutlineImport = normalized.hasUnfinishedOutlineImport;
			this.#state.globalPermissions.hasManageableCollection = normalized.hasManageableCollection;
			this.#state.globalPermissions.canOfferMigrator = normalized.canOfferMigrator;
			this.#state.globalPermissions.canInstallMarketApps = normalized.canInstallMarketApps;
			this.#state.globalPermissions.migratorUrl = normalized.migratorUrl;
		}

		// The open context brings the first page of each level and the node of the chain pinned after it. A level
		// already read by listByParent may hold more than that page: it is merged into, keeping its rows, their
		// order and its own cursor, so a jump from favorites or search never cuts what was scrolled to.
		#hydrateBranches(rawBranches, fallbackCollectionId, rawBranchCursors = {}) {
			if (!main_core.Type.isPlainObject(rawBranches)) {
				return;
			}
			const branchCursors = main_core.Type.isPlainObject(rawBranchCursors) ? rawBranchCursors : {};
			for (const [rawKey, rawDocuments] of Object.entries(rawBranches)) {
				const branchMeta = this.#parseBranchKey(rawKey, fallbackCollectionId);
				if (!branchMeta) {
					continue;
				}
				const documents = Array.isArray(rawDocuments) ? rawDocuments.map(item => this.#normalizeDocument(item)).filter(item => item !== null) : [];
				const key = this.#keyOf(branchMeta.collectionId, branchMeta.parentId);
				const loadedDocs = this.#state.docsByParent[key];
				if (this.#state.docsHydratedByParent[key] === true && Array.isArray(loadedDocs)) {
					this.#state.docsByParent[key] = mergeIntoLoaded(loadedDocs, documents);
					this.#state.docsOffsetByParent[key] = this.#state.docsByParent[key].length;
					continue;
				}
				const cursor = main_core.Type.isPlainObject(branchCursors[rawKey]) ? branchCursors[rawKey] : null;
				this.#state.docsByParent[key] = documents;
				this.#state.docsOffsetByParent[key] = documents.length;
				this.#state.docsLoadingByParent[key] = false;
				this.#state.docsCursorByParent[key] = cursor;
				this.#state.docsHasNextPageByParent[key] = cursor !== null;
				this.#state.docsHydratedByParent[key] = true;
				this.#state.docsStaleByParent[key] = false;
			}
		}
		#hydrateExpandedDocs(rawExpandedDocs) {
			if (!main_core.Type.isPlainObject(rawExpandedDocs)) {
				return;
			}
			for (const [rawDocId, rawIsExpanded] of Object.entries(rawExpandedDocs)) {
				const docId = this.#toPositiveInt(rawDocId);
				if (docId === null || !rawIsExpanded) {
					continue;
				}
				this.#state.expandedDocs[docId] = true;
			}
		}
		#parseBranchKey(rawKey, fallbackCollectionId) {
			if (!main_core.Type.isStringFilled(rawKey)) {
				return null;
			}
			const [rawCollectionId, rawParentToken] = rawKey.split(':');
			const collectionId = this.#toPositiveInt(rawCollectionId) ?? fallbackCollectionId;
			if (collectionId === null) {
				return null;
			}
			if (rawParentToken === 'root') {
				return {
					collectionId,
					parentId: null
				};
			}
			const parentId = this.#normalizeParentId(rawParentToken);
			if (parentId === null) {
				return null;
			}
			return {
				collectionId,
				parentId
			};
		}
		#normalizeCollection(rawCollection) {
			if (!main_core.Type.isPlainObject(rawCollection)) {
				return null;
			}
			const id = this.#toPositiveInt(rawCollection.id);
			if (id === null) {
				return null;
			}
			const name = String(rawCollection.name ?? '').trim();
			return {
				...rawCollection,
				id,
				name: name === '' ? `#${id}` : name,
				position: Number.isFinite(Number(rawCollection.position)) ? Number(rawCollection.position) : 0,
				canEditCollection: Boolean(rawCollection.canEditCollection),
				canManagePermissions: Boolean(rawCollection.canManagePermissions),
				hasDescription: Boolean(rawCollection.hasDescription),
				mainDocumentId: Number(rawCollection.mainDocumentId) || 0
			};
		}
		#normalizeDocument(rawDocument) {
			if (!main_core.Type.isPlainObject(rawDocument)) {
				return null;
			}
			const id = this.#toPositiveInt(rawDocument.id);
			const collectionId = this.#toPositiveInt(rawDocument.collectionId);
			if (id === null || collectionId === null) {
				return null;
			}
			return {
				...rawDocument,
				id,
				collectionId,
				parentId: this.#normalizeParentId(rawDocument.parentId),
				title: String(rawDocument.title ?? ''),
				collectionTitle: String(rawDocument.collectionTitle ?? ''),
				position: Number.isFinite(Number(rawDocument.position)) ? Number(rawDocument.position) : 0,
				hasChildren: Boolean(rawDocument.hasChildren),
				isArchived: Boolean(rawDocument.isArchived)
			};
		}
		#toPositiveInt(value) {
			const parsed = Number(value);
			if (!Number.isInteger(parsed) || parsed <= 0) {
				return null;
			}
			return parsed;
		}
		#normalizeGlobalPermissions(rawPermissions) {
			if (!main_core.Type.isPlainObject(rawPermissions)) {
				return {
					canEditCollections: false,
					canEditGlobalPermissions: false,
					canImport: false,
					canImportWiki: false,
					canImportLanding: false,
					canImportOutline: false,
					hasUnfinishedOutlineImport: false,
					hasManageableCollection: false,
					canOfferMigrator: false,
					canInstallMarketApps: false,
					migratorUrl: ''
				};
			}
			return {
				canEditCollections: Boolean(rawPermissions.canEditCollections),
				canEditGlobalPermissions: Boolean(rawPermissions.canEditGlobalPermissions),
				canImport: Boolean(rawPermissions.canImport),
				canImportWiki: Boolean(rawPermissions.canImportWiki),
				canImportLanding: Boolean(rawPermissions.canImportLanding),
				canImportOutline: Boolean(rawPermissions.canImportOutline),
				hasUnfinishedOutlineImport: Boolean(rawPermissions.hasUnfinishedOutlineImport),
				hasManageableCollection: Boolean(rawPermissions.hasManageableCollection),
				canOfferMigrator: Boolean(rawPermissions.canOfferMigrator),
				canInstallMarketApps: Boolean(rawPermissions.canInstallMarketApps),
				migratorUrl: main_core.Type.isString(rawPermissions.migratorUrl) ? rawPermissions.migratorUrl : ''
			};
		}
	}

	const PullCommand = Object.freeze({
		DOCUMENT_CREATE: 'documentCreate',
		DOCUMENT_UPDATE: 'documentUpdate',
		DOCUMENT_MOVE: 'documentMove',
		DOCUMENT_ARCHIVE: 'documentArchive',
		DOCUMENT_RESTORE: 'documentRestore',
		DOCUMENT_DELETE: 'documentDelete',
		DOCUMENT_HARD_DELETE: 'documentHardDelete',
		DOCUMENT_MENTION_TARGET_CHANGED: 'documentMentionTargetChanged',
		COLLECTION_CREATE: 'collectionCreate',
		// Personal channel: a new base the reader can see. Its global copy then comes flagged granteesNotified.
		PERSONAL_COLLECTION_CREATE: 'personalCollectionCreate',
		COLLECTION_UPDATE: 'collectionUpdate',
		COLLECTION_MOVE: 'collectionMove',
		COLLECTION_ARCHIVE: 'collectionArchive',
		COLLECTION_RESTORE: 'collectionRestore',
		COLLECTION_DELETE: 'collectionDelete',
		// A base lying in the bin: brought back whole, or removed for good.
		COLLECTION_RESTORE_FROM_BIN: 'collectionRestoreFromBin',
		COLLECTION_HARD_DELETE: 'collectionHardDelete',
		COLLECTION_CAPABILITIES: 'collectionCapabilities',
		COLLECTION_LIST_INVALIDATED: 'collectionListInvalidated',
		DOCUMENT_ACCESS_CASCADE: 'documentAccessCascade',
		// Personal channel: an open access request of the reader closed without a grant. Meant for the
		// refusal screen of note.app, which reads it off the shared bus; the trees have nothing to do.
		DOCUMENT_ACCESS_REQUEST_CLOSED: 'documentAccessRequestClosed',
		// Personal channel: the composition of the favorites block.
		FAVORITE_ADD: 'favoriteAdd',
		FAVORITE_REMOVE: 'favoriteRemove',
		FAVORITE_MOVE: 'favoriteMove',
		// Personal channel: the notification state of an object of the block.
		SUBSCRIPTION_SET: 'subscriptionSet',
		SUBSCRIPTION_REMOVE: 'subscriptionRemove',
		// Personal channel: something of a base touched rows of the personal lists of the reader.
		PERSONAL_LISTS_CHANGED: 'personalListsChanged',
		// Personal channel: the count of new articles of "Shared with me" and the rows that changed state.
		SHARED_UNREAD_CHANGED: 'sharedUnreadChanged'
	});

	// Bases the rows of a list stand on. A row reached through the accessible tree is left out: the user has
	// no access to its base as a whole.
	function rowWatchCollectionIds(rows) {
		const ids = new Set();
		for (const row of Array.isArray(rows) ? rows : []) {
			if (row?.expandVia === 'accessibleTree') {
				continue;
			}
			const id = Number(row?.entityType === 'collection' ? row?.entityId : row?.collectionId);
			if (Number.isInteger(id) && id > 0) {
				ids.add(id);
			}
		}
		return [...ids];
	}
	class SidebarPullActions {
		#state;
		#handlers;
		#subscriptions;
		#subscribed;
		#isPublicMode;
		constructor({
			state,
			handlers,
			publicMode = false
		}) {
			this.#state = state;
			this.#handlers = handlers || {};
			// pull.Config.extendWatch inherits the core auth filter and refuses an anonymous caller: in the
			// public circuit the visitor gets the channels the server itself subscribed him to, and asks for
			// nothing on top of them.
			this.#isPublicMode = publicMode === true;
			this.#subscriptions = [];
			this.#subscribed = false;
		}
		subscribeToPullEvents() {
			if (this.#subscribed) {
				this.#refreshCollectionWatches();
				return;
			}
			if (!main_core.Type.isFunction(BX?.PULL?.subscribe)) {
				return;
			}
			const knownCommands = new Set(Object.values(PullCommand));
			const handler = data => {
				// Drop foreign/out-of-spec pushes before any bus traffic or warn noise —
				// only commands declared in PullCommand are routed.
				if (!data || !knownCommands.has(data.command)) {
					return;
				}

				// Cross-route bus: re-emit on EventEmitter so non-sidebar pages
				// (e.g. /shared/) can react without subscribing to BX.PULL directly.
				main_core_events.EventEmitter.emit(NoteEvent.PULL_EVENT, new main_core_events.BaseEvent({
					data: {
						command: data.command,
						params: data.params || {}
					}
				}));
				const dispatch = this.#handlers[data.command];
				if (typeof dispatch !== 'function') {
					console.warn('[NOTE PULL SIDEBAR] no handler for', data.command);
					return;
				}
				dispatch(data.params || {});
			};
			const unsubscribeServer = BX.PULL.subscribe({
				type: pull_client.PullClient.SubscriptionType.Server,
				moduleId: 'note',
				callback: handler
			});
			if (main_core.Type.isFunction(unsubscribeServer)) {
				this.#subscriptions.push(unsubscribeServer);
			}
			if (!this.#isPublicMode) {
				BX.PULL.extendWatch('NOTE_GLOBAL');
				this.#refreshCollectionWatches();
			}
			this.#subscribed = true;
		}
		unsubscribeFromPullEvents() {
			for (const unsub of this.#subscriptions) {
				if (main_core.Type.isFunction(unsub)) {
					unsub();
				}
			}
			this.#subscriptions = [];
			this.#subscribed = false;
		}
		refreshCollectionWatches() {
			this.#refreshCollectionWatches();
		}
		#refreshCollectionWatches() {
			if (this.#isPublicMode || !main_core.Type.isFunction(BX?.PULL?.extendWatch)) {
				return;
			}

			// A row of favorites or notifications may stand on a base outside the loaded pages of the list.
			const ids = new Set([...(this.#state.collections.value || []).map(collection => Number(collection?.id)), ...rowWatchCollectionIds(this.#state.favorites.value), ...rowWatchCollectionIds(this.#state.subscriptions.value)]);
			for (const id of ids) {
				if (!Number.isInteger(id) || id <= 0) {
					continue;
				}
				BX.PULL.extendWatch(`NOTE_COLLECTION_${id}`);
				BX.PULL.extendWatch(`NOTE_COLLECTION_${id}_ACL`);
			}
		}
	}

	// Sections a row can be selected in; anything else falls back to the list of bases.
	const PLACES = new Set(['collections', 'shared', 'favorites']);
	function placeOf(origin) {
		return PLACES.has(origin) ? String(origin) : 'collections';
	}
	class SidebarSelectionActions {
		#state;
		#ensureChildrenLoaded;
		constructor({
			state,
			ensureChildrenLoaded
		}) {
			this.#state = state;
			this.#ensureChildrenLoaded = ensureChildrenLoaded;
		}
		async selectCollection(collectionId, options = {}) {
			const preserveDocumentSelection = Boolean(options?.preserveDocumentSelection);
			const sameCollection = this.#state.selectedCollectionId.value === Number(collectionId);
			this.#state.selectedCollectionId.value = Number(collectionId);
			// A base selected along with a document does not change the highlighted section.
			if (!preserveDocumentSelection) {
				this.#rememberPlace(options?.origin, !sameCollection);
			}
			this.#state.selectedSharedView.value = false;
			this.#state.selectedArchiveView.value = false;
			this.#state.selectedRecycleBinView.value = false;
			if (!preserveDocumentSelection) {
				this.#state.selectedDocId.value = null;
			}
			await this.#ensureChildrenLoaded(this.#state.selectedCollectionId.value, null);
		}
		selectDocument(docId, options = {}) {
			if (docId === null || docId === undefined || docId === '') {
				this.#state.selectedDocId.value = null;
				return;
			}
			const sameDoc = this.#state.selectedDocId.value === Number(docId);
			this.#state.selectedDocId.value = Number(docId);
			this.#rememberPlace(options?.origin, !sameDoc, options?.fallbackOrigin);
			this.#state.selectedSharedView.value = false;
			this.#state.selectedArchiveView.value = false;
			this.#state.selectedRecycleBinView.value = false;
		}

		// Without an origin the section is kept, and reset to `fallback` (default: bases) only when the
		// selection changed. Route sync passes no origin so it does not override the pressed row.
		#rememberPlace(origin, changed, fallback = undefined) {
			if (origin !== undefined) {
				this.#state.selectedOrigin.value = placeOf(origin);
			} else if (changed) {
				this.#state.selectedOrigin.value = placeOf(fallback);
			}
		}
		clearSelection() {
			this.#state.selectedCollectionId.value = null;
			this.#state.selectedDocId.value = null;
		}
		clearDocumentSelection() {
			this.#state.selectedDocId.value = null;
		}
		setSharedView(active) {
			const next = Boolean(active);
			this.#state.selectedSharedView.value = next;
			if (next) {
				this.#state.selectedCollectionId.value = null;
				this.#state.selectedDocId.value = null;
				this.#state.selectedArchiveView.value = false;
				this.#state.selectedRecycleBinView.value = false;
			}
		}
		setArchiveView(active) {
			const next = Boolean(active);
			this.#state.selectedArchiveView.value = next;
			if (next) {
				this.#state.selectedCollectionId.value = null;
				this.#state.selectedDocId.value = null;
				this.#state.selectedSharedView.value = false;
				this.#state.selectedRecycleBinView.value = false;
			}
		}
		setRecycleBinView(active) {
			const next = Boolean(active);
			this.#state.selectedRecycleBinView.value = next;
			if (next) {
				this.#state.selectedCollectionId.value = null;
				this.#state.selectedDocId.value = null;
				this.#state.selectedSharedView.value = false;
				this.#state.selectedArchiveView.value = false;
			}
		}
	}

	class SidebarStoreQueries {
		#state;
		#keyOf;
		#treeFavoriteFlags;
		#favoriteRowsByKey;
		#subscriptionRowsByKey;
		constructor(state, keyOf) {
			this.#state = state;
			this.#keyOf = keyOf;
			// [P2] The block's expansion space as TreeNode reads expansion: by document id - but one map per
			// top-level row, because that is the scope a place belongs to (see favoriteExpandKey). Rows
			// nested in a branch of the block are ordinary tree rows, and this is what lets them share one
			// component with the tree while answering to the block's own flags, without a document opened
			// under one row opening the same document under another.
			this.favoritesExpandedDocs = ui_vue3.computed(() => {
				const byScope = {};
				for (const [key, value] of Object.entries(this.#state.favoritesExpanded)) {
					const separator = key.lastIndexOf('/');
					if (value !== true || separator < 0) {
						continue;
					}
					const scope = key.slice(0, separator);
					const [entityType, entityId] = key.slice(separator + 1).split(':');
					if (entityType !== 'document') {
						continue;
					}
					byScope[scope] = byScope[scope] ?? {};
					byScope[scope][entityId] = true;
				}
				return byScope;
			});
			// Both of the maps below answer a question every rendered row asks on every reactivity tick.
			// Kept as keyed maps rather than a scan per row: with the sidebar loaded the scan is over all
			// loaded documents, so a row-by-row lookup is quadratic in the size of the tree.
			this.#treeFavoriteFlags = ui_vue3.computed(() => {
				const flags = {};
				// Regular buckets last: the same document reachable both ways answers from the tree the star
				// of the block was drawn in, which is the order findLoadedDocumentAnywhere kept.
				for (const buckets of [this.#state.sharedDocsByParent, this.#state.docsByParent]) {
					for (const docs of Object.values(buckets)) {
						if (!Array.isArray(docs)) {
							continue;
						}
						for (const doc of docs) {
							flags[String(Number(doc.id))] = doc.isFavorite === true;
						}
					}
				}
				return flags;
			});
			this.#favoriteRowsByKey = ui_vue3.computed(() => {
				const rows = {};
				for (const item of this.#state.favorites.value) {
					rows[favoriteKey(item.entityType, Number(item.entityId))] = item;
				}
				return rows;
			});
			this.#subscriptionRowsByKey = ui_vue3.computed(() => {
				const rows = {};
				for (const item of this.#state.subscriptions.value) {
					rows[favoriteKey(item.entityType, Number(item.entityId))] = item;
				}
				return rows;
			});
			this.currentRootDocs = ui_vue3.computed(() => {
				if (!this.#state.selectedCollectionId.value) {
					return [];
				}
				return this.getChildren(this.#state.selectedCollectionId.value, null);
			});
		}
		getChildren(collectionId, parentId = null) {
			const key = this.#keyOf(collectionId, parentId);
			return this.#state.docsByParent[key] || [];
		}
		findLoadedDocument(collectionId, docId) {
			const normalizedCollectionId = Number(collectionId);
			const normalizedDocId = Number(docId);
			const keyPrefix = `${normalizedCollectionId}:`;
			for (const [key, docs] of Object.entries(this.#state.docsByParent)) {
				if (!key.startsWith(keyPrefix) || !Array.isArray(docs)) {
					continue;
				}
				const found = docs.find(doc => Number(doc.id) === normalizedDocId);
				if (found) {
					return found;
				}
			}
			return null;
		}
		findLoadedDocumentAnywhere(docId) {
			const normalizedDocId = Number(docId);
			if (!Number.isInteger(normalizedDocId) || normalizedDocId <= 0) {
				return null;
			}
			for (const docs of Object.values(this.#state.docsByParent)) {
				if (!Array.isArray(docs)) {
					continue;
				}
				const found = docs.find(doc => Number(doc.id) === normalizedDocId);
				if (found) {
					return found;
				}
			}
			return null;
		}
		isDocumentLoadedAnywhere(docId) {
			return this.findLoadedDocumentAnywhere(docId) !== null;
		}

		// Returns ancestors from the closest-to-root to the direct parent (the document itself excluded).
		// Walks docsByParent: keys are `${collectionId}:${parentId}`. Stops if the chain breaks.
		getAncestorsForDocument(docId) {
			return this.getAncestorChain(docId).ancestors;
		}

		// The same chain, and whether it reached the root of the base: a branch that was never loaded
		// breaks it, and then what was found is only its lower part.
		getAncestorChain(docId) {
			const startId = Number(docId);
			if (!Number.isInteger(startId) || startId <= 0) {
				return {
					ancestors: [],
					complete: false
				};
			}
			const ancestors = [];
			const visited = new Set();
			let currentId = startId;
			while (currentId > 0 && !visited.has(currentId)) {
				visited.add(currentId);
				let foundDoc = null;
				let parentId = 0;
				for (const [key, docs] of Object.entries(this.#state.docsByParent)) {
					if (!Array.isArray(docs)) {
						continue;
					}
					const found = docs.find(doc => Number(doc.id) === currentId);
					if (!found) {
						continue;
					}
					foundDoc = found;
					const colonIndex = key.indexOf(':');
					const parentPart = colonIndex >= 0 ? key.slice(colonIndex + 1) : '';
					parentId = parentPart === 'root' ? 0 : Number(parentPart) || 0;
					break;
				}
				if (!foundDoc) {
					return {
						ancestors,
						complete: false
					};
				}
				if (currentId !== startId) {
					ancestors.unshift({
						id: Number(foundDoc.id),
						title: String(foundDoc.title || ''),
						...(typeof foundDoc.emoji === 'string' && foundDoc.emoji !== '' ? {
							emoji: foundDoc.emoji
						} : {})
					});
				}
				currentId = parentId;
			}
			return {
				ancestors,
				complete: currentId === 0
			};
		}
		findCollection(collectionId) {
			const normalizedId = Number(collectionId);
			if (!Number.isInteger(normalizedId) || normalizedId <= 0) {
				return null;
			}
			const collections = this.#state.collections.value;
			if (!Array.isArray(collections)) {
				return null;
			}
			return collections.find(collection => Number(collection.id) === normalizedId) || null;
		}

		// The star of any row. Two sources feed the answer: the index the block keeps (loaded
		// pages, optimistic toggles, pull events) and, for objects no loaded page mentions, the isFavorite
		// flag the server puts on the entity itself (TPL-01). The index wins - it is the fresher of the two.
		isFavorite(entityType, entityId) {
			const id = Number(entityId);
			if (!Number.isInteger(id) || id <= 0) {
				return false;
			}
			const indexed = this.#state.favoriteIndex[favoriteKey(entityType, id)];
			if (indexed !== undefined) {
				return indexed === true;
			}
			if (entityType === 'collection') {
				return this.findCollection(id)?.isFavorite === true;
			}
			return this.#treeFavoriteFlags.value[String(id)] === true;
		}

		// [P2] Expansion of a top-level block row. Nested rows are answered by favoritesExpandedDocs.
		isFavoriteExpanded(entityType, entityId) {
			return this.#state.favoritesExpanded[favoriteExpandKey(entityType, entityId)] === true;
		}

		// Notification state of one object. A row of the block answers from the list it came
		// with - EITHER list, since the section draws two of them and a followed article need not be
		// starred; a document nested in an opened branch answers from the coverage map (API-06). Objects
		// no list and no opened branch mentions have no state - and no bell.
		favoriteNotify(entityType, entityId) {
			const id = Number(entityId);
			if (!Number.isInteger(id) || id <= 0) {
				return null;
			}
			const key = favoriteKey(entityType, id);
			const row = this.#favoriteRowsByKey.value[key] ?? this.#subscriptionRowsByKey.value[key];
			if (row !== undefined) {
				return row.notify ?? null;
			}
			return entityType === 'document' ? this.#state.favoritesCoverage[String(id)] ?? null : null;
		}
		isFavoriteNotifyPending(entityType, entityId) {
			return this.#state.favoritesNotifyPending[favoriteKey(entityType, Number(entityId))] === true;
		}

		// The failure of a branch belongs to the PLACE that opened it, so it is asked for by the
		// same key the loader wrote it under - scope included (see favoriteExpandKey). Asked without the
		// scope, the failure of a nested branch was never found and its row stood open over nothing.
		favoriteBranchError(entityType, entityId, scope = '') {
			return this.#state.favoritesBranchError[favoriteExpandKey(entityType, entityId, scope)] ?? null;
		}
		isLoadingChildren(collectionId, parentId = null) {
			const key = this.#keyOf(collectionId, parentId);
			return Boolean(this.#state.docsLoadingByParent[key]);
		}
		hasNextChildren(collectionId, parentId = null) {
			const key = this.#keyOf(collectionId, parentId);
			return Boolean(this.#state.docsHasNextPageByParent[key]);
		}
		isChildrenHydrated(collectionId, parentId = null) {
			const key = this.#keyOf(collectionId, parentId);
			return Boolean(this.#state.docsHydratedByParent[key]) && !this.#state.docsStaleByParent[key];
		}

		// Keys of the branches of the tree of bases in hand and up to date, in the "<cid>:<pid|root>" form.
		hydratedBranchKeys() {
			return Object.keys(this.#state.docsHydratedByParent).filter(key => this.#state.docsHydratedByParent[key] === true && !this.#state.docsStaleByParent[key]);
		}
		isBranchLoaded(collectionId, parentId = null) {
			const key = this.#keyOf(collectionId, parentId);
			return Boolean(this.#state.docsHydratedByParent[key]) || Array.isArray(this.#state.docsByParent[key]);
		}
	}

	class SidebarBranchUtils {
		#state;
		#keyOf;
		constructor(state, keyOf) {
			this.#state = state;
			this.#keyOf = keyOf;
		}
		setBranchDocs(collectionId, parentId, list, {
			keepHasNext = true
		} = {}) {
			const key = this.#keyOf(collectionId, parentId);
			const normalizedList = Array.isArray(list) ? list : [];
			this.#state.docsByParent[key] = normalizedList;
			this.#state.docsOffsetByParent[key] = normalizedList.length;
			this.#state.docsHydratedByParent[key] = true;
			this.#state.docsStaleByParent[key] = false;
			if (!keepHasNext) {
				this.#state.docsHasNextPageByParent[key] = false;
			}
		}
		removeBranch(collectionId, parentId = null) {
			const key = this.#keyOf(collectionId, parentId);
			delete this.#state.docsByParent[key];
			delete this.#state.docsLoadingByParent[key];
			delete this.#state.docsHasNextPageByParent[key];
			delete this.#state.docsOffsetByParent[key];
			delete this.#state.docsCursorByParent[key];
			delete this.#state.docsHydratedByParent[key];
			delete this.#state.docsStaleByParent[key];
			delete this.#state.docsRequestByParent[key];
		}
	}

	// Which personal lists a push costs a read. The table is pure: what the client holds comes in the context,
	// and the caller marks the keys the answer names. The mode of the block is not asked: it decides which
	// marked list is read, never which one is marked.

	// A row leaves, changes a flag or its chevron: a list is marked only if it can hold what changed.
	const PRESENT = 'present';
	// A row comes back, and a row hidden by a lost access is not on the client to be checked: the list is
	// marked whatever it holds, unless the owners of rows were told on their personal channels.
	const RETURNED = 'returned';
	// Gone for good: the rows went with the bin already.
	const IGNORE = 'ignore';
	const RULES = Object.freeze({
		// An archived document keeps its star (only the chevron may follow) and leaves the notifications.
		documentArchive: {
			favorites: PRESENT,
			subscriptions: PRESENT
		},
		documentDelete: {
			favorites: PRESENT,
			subscriptions: PRESENT
		},
		collectionArchive: {
			favorites: PRESENT,
			subscriptions: PRESENT
		},
		collectionDelete: {
			favorites: PRESENT,
			subscriptions: PRESENT
		},
		// Unarchiving a base lifts the flag of the base alone: its documents stay in the archive.
		collectionRestore: {
			favorites: PRESENT,
			subscriptions: IGNORE
		},
		collectionCapabilities: {
			favorites: PRESENT,
			subscriptions: PRESENT
		},
		documentRestore: {
			favorites: RETURNED,
			subscriptions: RETURNED
		},
		collectionRestoreFromBin: {
			favorites: RETURNED,
			subscriptions: RETURNED
		},
		collectionListInvalidated: {
			favorites: RETURNED,
			subscriptions: RETURNED
		},
		documentHardDelete: {
			favorites: IGNORE,
			subscriptions: IGNORE
		},
		collectionHardDelete: {
			favorites: IGNORE,
			subscriptions: IGNORE
		}
	});

	// Pushes about a whole base: a row of the base itself or of any document of it is what they touch.
	const COLLECTION_WIDE = new Set(['collectionArchive', 'collectionDelete', 'collectionRestore', 'collectionCapabilities']);
	const NOTHING = Object.freeze({
		favorites: false,
		subscriptions: false,
		counts: false
	});
	const BOTH = Object.freeze({
		favorites: true,
		subscriptions: true,
		counts: true
	});

	// The copy a document grantee receives (sharedScope) is judged like any other: their rows follow the
	// document as well.
	function resolveListRefresh(command, payload, ctx) {
		if (command === 'personalListsChanged') {
			return BOTH;
		}
		if (command === 'documentAccessCascade') {
			return resolveAccessCascade(payload, ctx);
		}
		const rule = RULES[command];
		if (!rule) {
			return NOTHING;
		}
		const favorites = applies(rule.favorites, 'favorites', command, payload, ctx);
		const subscriptions = applies(rule.subscriptions, 'subscriptions', command, payload, ctx);
		return {
			favorites,
			subscriptions,
			counts: favorites || subscriptions
		};
	}

	// A cascade inside a base the reader views changes nothing of the lists; past that the push does not say
	// whether access was given or taken.
	function resolveAccessCascade(payload, ctx) {
		const collectionId = Number(payload?.collectionId);
		if (!Number.isFinite(collectionId) || collectionId <= 0 || ctx.isCollectionVisible(collectionId)) {
			return NOTHING;
		}
		return isOwnersNotified(payload) ? NOTHING : BOTH;
	}
	function applies(rule, list, command, payload, ctx) {
		if (rule === RETURNED) {
			return !isOwnersNotified(payload);
		}
		if (rule === PRESENT) {
			return isPresent(list, command, payload, ctx);
		}
		return false;
	}
	function isOwnersNotified(payload) {
		return payload?.ownersNotified === true;
	}
	function isPresent(list, command, payload, ctx) {
		// Data the client does not have: the ids were not sent, or the rows are not read to the end.
		if (payload?.requestRefetch === true || hasNextPage(list, ctx)) {
			return true;
		}
		const collectionId = Number(payload?.collectionId);
		if (COLLECTION_WIDE.has(command) && Number.isInteger(collectionId) && collectionId > 0) {
			if (list === 'favorites' && ctx.hasFavoriteRow?.('collection', collectionId) === true) {
				return true;
			}
			if (ctx.holdsCollection?.(list, collectionId) === true) {
				return true;
			}
		}
		const documentIds = documentIdsOf(payload);
		if (documentIds.length === 0) {
			return false;
		}
		const hasRow = list === 'favorites' ? id => ctx.hasFavoriteRow?.('document', id) === true : id => ctx.hasSubscriptionRow?.(id) === true;
		return documentIds.some(hasRow) || ctx.isParentTouched?.(documentIds, list) === true || ctx.isSubtreeUnknown?.(documentIds, list) === true;
	}
	function hasNextPage(list, ctx) {
		return list === 'favorites' ? ctx.favoritesHasNextPage === true : ctx.subscriptionsHasNextPage === true;
	}
	function documentIdsOf(payload) {
		const raw = Array.isArray(payload?.documentIds) ? payload.documentIds : [payload?.documentId];
		return raw.map(id => Number(id)).filter(id => Number.isInteger(id) && id > 0);
	}

	class SidebarStoreState {
		constructor() {
			this.collections = ui_vue3.ref([]);
			this.collectionsLoading = ui_vue3.ref(false);
			this.collectionsCursor = ui_vue3.ref(null);
			this.collectionsHasNextPage = ui_vue3.ref(true);
			this.globalPermissions = ui_vue3.reactive({
				canEditCollections: false,
				canEditGlobalPermissions: false,
				canImport: false,
				canImportWiki: false,
				canImportLanding: false,
				canImportOutline: false,
				hasUnfinishedOutlineImport: false,
				hasManageableCollection: false,
				canOfferMigrator: false,
				canInstallMarketApps: false,
				migratorUrl: ''
			});
			this.selectedCollectionId = ui_vue3.ref(null);
			this.selectedDocId = ui_vue3.ref(null);
			this.selectedSharedView = ui_vue3.ref(false);
			this.selectedArchiveView = ui_vue3.ref(false);
			this.selectedRecycleBinView = ui_vue3.ref(false);
			this.expandedDocs = ui_vue3.reactive({});
			this.docsByParent = ui_vue3.reactive({});
			this.docsLoadingByParent = ui_vue3.reactive({});
			this.docsHasNextPageByParent = ui_vue3.reactive({});
			this.docsOffsetByParent = ui_vue3.reactive({});
			this.docsCursorByParent = ui_vue3.reactive({});
			this.docsHydratedByParent = ui_vue3.reactive({});
			this.docsStaleByParent = ui_vue3.reactive({});
			this.docsRequestByParent = {};

			// Accessible-tree ("Shared with me") section — a branch namespace parallel to docsByParent,
			// keyed via sharedKey/sharedRootKey. The expanded flag lives here (not in feature uiState)
			// because the pull handler must read it to honour the lazy-load / mark-stale contract.
			this.sharedSectionExpanded = ui_vue3.ref(false);
			this.sharedLoading = ui_vue3.ref(false);
			this.sharedHydrated = ui_vue3.ref(false);
			this.sharedStale = ui_vue3.ref(false);
			// Bumped by every invalidation. A read that started before the bump must not report the
			// section fresh: its response predates the change that marked it stale. Plain counter —
			// nothing renders it.
			this.sharedStaleToken = 0;
			this.sharedHasNextPage = ui_vue3.ref(false);
			this.sharedCursor = ui_vue3.ref(null);
			// Top level of the section: a flat list, newest grant first, not grouped by base.
			this.sharedRootDocs = ui_vue3.ref([]);
			this.sharedDocsByParent = ui_vue3.reactive({});
			// Per-branch loading/cursor bookkeeping for the nested levels, mirroring docs*ByParent.
			// Root branches are excluded: they arrive with the section page and paginate globally.
			this.sharedDocsLoadingByParent = ui_vue3.reactive({});
			this.sharedDocsHasNextPageByParent = ui_vue3.reactive({});
			this.sharedDocsCursorByParent = ui_vue3.reactive({});
			this.sharedDocsHydratedByParent = ui_vue3.reactive({});
			this.sharedDocsRequestByParent = {};
			// Section the selection was made in: the same row can appear in several, only one is highlighted.
			this.selectedOrigin = ui_vue3.ref('collections');
			this.sharedRequest = null;
			// New top-level rows of the section, server-side and capped like the favorites counters. Known
			// once the server has said anything about new rows: without that the section looks as before.
			this.sharedUnreadCount = ui_vue3.ref(0);
			this.sharedUnreadCountCap = ui_vue3.ref(0);
			this.sharedUnreadKnown = ui_vue3.ref(false);
			// Rows of the section from the page data, to tell an empty collapsed section without reading it.
			this.sharedCount = ui_vue3.ref(0);
			this.sharedCountCap = ui_vue3.ref(0);
			this.sharedCountKnown = ui_vue3.ref(false);

			// [P1] Favorites block. The list is server-owned and paginated by its own keyset cursor.
			this.favorites = ui_vue3.ref([]);
			// Whether the block stands open. Here rather than inside the component drawing it, for the same
			// reason sharedSectionExpanded is here: the rail of the collapsed panel opens the block its entry
			// leads to, and the rail is drawn instead of that component, not around it.
			// Closed by default so it does not push the tree of bases down.
			this.favoritesSectionExpanded = ui_vue3.ref(false);
			this.favoritesLoading = ui_vue3.ref(false);
			this.favoritesHydrated = ui_vue3.ref(false);
			this.favoritesStale = ui_vue3.ref(false);
			// Bumped by every invalidation, same contract as sharedStaleToken: a read that started before
			// the bump must not report the list fresh.
			this.favoritesStaleToken = 0;
			this.favoritesHasNextPage = ui_vue3.ref(false);
			this.favoritesCursor = ui_vue3.ref(null);
			this.favoritesError = ui_vue3.ref(null);
			// Which read failed. A failed next page is retried as a next page: re-reading the
			// first one would throw away the rows already on screen and put the user back at the top.
			this.favoritesErrorOnAppend = ui_vue3.ref(false);
			// Stars ask this index, keyed `entityType:entityId`, because they also live on objects that are
			// on no loaded page of the block. Written per key only - never wiped as a whole, or a page would
			// report everything it omits as unstarred.
			this.favoriteIndex = ui_vue3.reactive({});
			// Toggles in flight, same keys: a second press must not put the same change on the wire twice.
			this.favoritesPending = ui_vue3.reactive({});
			this.favoritesRequest = null;

			// (NORMATIVE, STATE-01) The section draws one of two modes, and each mode owns its list. Which
			// one is on is deliberately not persisted: every load of the page starts on the favorites.
			this.favoritesMode = ui_vue3.ref(FAVORITES_MODE_FAVORITES);
			// Mode switch counters, server-side and seeded from the mount payload. Each comes with its
			// cap to tell "N" from "N+"; cap zero means no count was taken.
			this.favoritesCount = ui_vue3.ref(0);
			this.favoritesCountCap = ui_vue3.ref(0);
			this.subscriptionsCount = ui_vue3.ref(0);
			this.subscriptionsCountCap = ui_vue3.ref(0);
			// Read in flight and whether one extra read is queued, per counter.
			this.favoritesCountRequest = null;
			this.favoritesCountQueued = false;
			this.subscriptionsCountRequest = null;
			this.subscriptionsCountQueued = false;
			// Whether the user follows anything at all, from the start context: with nothing starred it is
			// what keeps the section on screen, and without it the notifications mode is unreachable.
			this.hasSubscriptions = ui_vue3.ref(false);
			// The second list. Kept apart from `favorites` rather than swapped into it: a mode switch must
			// neither throw away the loaded favorites nor show the rows of the other mode before its page
			// lands. Its cursor is `{ id }` - the list has no order of its own, so no position to key on.
			this.subscriptions = ui_vue3.ref([]);
			this.subscriptionsCursor = ui_vue3.ref(null);
			this.subscriptionsLoading = ui_vue3.ref(false);
			this.subscriptionsLoaded = ui_vue3.ref(false);
			this.subscriptionsError = ui_vue3.ref(null);
			// Set by a subscription this list does not hold yet (EVENT-01): where a new row belongs in the
			// order is the server's answer, so the list is re-read from its first page rather than guessed
			// at here - on the next entry into the mode, or at once when the mode is already on screen and
			// there is no next entry to wait for. Cleared by that read.
			this.subscriptionsStale = ui_vue3.ref(false);

			// [P2] Expansion space of the block, same keys. Deliberately separate from expandedDocs: the
			// same document may be open here and closed in the tree. Only the flags are separate -
			// the branches themselves are read from docsByParent / sharedDocsByParent, so a branch already
			// loaded for the tree is not loaded again and an edit in the tree shows up here at once.
			this.favoritesExpanded = ui_vue3.reactive({});
			// [P4] Coverage states (DTO-02) of the documents inside opened branches of the block, keyed by
			// document id. Read with API-06 once per branch: the branch responses of the tree carry no
			// notifications and must not - the tree itself draws no bells.
			this.favoritesCoverage = ui_vue3.reactive({});
			// Which branch each opened row reads, keyed the same way as favoritesExpanded:
			// `{ collectionId, parentId, expandVia }`. A subscription on a knowledge base (or on a subtree)
			// changes the coverage of every document under it, and re-reading that needs the branch
			// coordinates - the coverage map itself is keyed by document id and cannot give them back.
			// Not reactive: nothing renders it.
			this.favoritesBranchContext = {};
			// Notification writes in flight, keyed `entityType:entityId`: a second press must not race the
			// first, and the popover of the row disables its options while one is on the wire.
			this.favoritesNotifyPending = ui_vue3.reactive({});
			// Branch of a block row that failed to load, same keys. Kept per row so the failure stays
			// inside the row it belongs to instead of taking the whole block down.
			this.favoritesBranchError = ui_vue3.reactive({});
		}
	}

	class SidebarStore {
		#refreshCoordinator;
		#onVisibilityChange;
		#unsubscribeFromPullEvents;
		#stopRowWatches;

		// `moveOperations` - the moves this page asked for (MoveOperationRegistry): their pushes are already
		// applied by the move itself.
		constructor(api, {
			messages = {},
			notify = () => {},
			isModeSwitchEnabled = () => true,
			publicMode = false,
			// Present with remembered branches: reopening a row reads the open branches under it in one batch.
			loadOpenBranches = null,
			moveOperations = null,
			// A failed read of the tree with the way to make it again: `(message, retry, error) => void`.
			onLoadError = null
		} = {}) {
			const bind = (instance, methodName) => instance[methodName].bind(instance);
			const internalState = new SidebarStoreState();
			const errorActions = new SidebarErrorActions();
			const queryService = new SidebarStoreQueries(internalState, keyOf$2);
			const branchUtils = new SidebarBranchUtils(internalState, keyOf$2);
			const setBranchDocs = (collectionId, parentId, list, options = {}) => {
				branchUtils.setBranchDocs(collectionId, parentId, list, options);
			};
			const removeBranch = (collectionId, parentId = null) => {
				branchUtils.removeBranch(collectionId, parentId);
			};
			const setError = (message, retry = null, error = null) => {
				errorActions.setError(message);
				if (retry && onLoadError) {
					onLoadError(message, retry, error);
				}
			};

			// Every re-read a push asks for goes through the coordinator. Late-bound readers: they are the
			// actions built below, which mark what a push changed through this very coordinator.
			const refreshReaders = {};
			const isPageVisible = () => document.visibilityState !== 'hidden';
			const listOnScreen = () => internalState.favoritesMode.value === FAVORITES_MODE_NOTIFICATIONS ? RefreshKey.SUBSCRIPTIONS : RefreshKey.FAVORITES;
			// The marks of the coordinator live in plain maps; the revision tells the panel that they moved, so a
			// collapsed section a push made stale does not claim to be empty.
			const refreshRevision = ui_vue3.ref(0);
			const refreshCoordinator = createRefreshCoordinator({
				isOpen: key => {
					switch (key) {
						case RefreshKey.SHARED:
							return internalState.sharedSectionExpanded.value;
						// The counters of the mode switch are drawn in the open block only.
						case RefreshKey.FAVORITES:
						case RefreshKey.SUBSCRIPTIONS:
						case RefreshKey.FAVORITES_COUNT:
						case RefreshKey.SUBSCRIPTIONS_COUNT:
							return internalState.favoritesSectionExpanded.value;
						// The list of bases is drawn whatever state its section is in (the rail, the rights of the tree).
						default:
							return true;
					}
				},
				isPageVisible,
				// One list of the block is on screen at a time; the other one waits for its mode. The counters
				// wait for a page of the list on screen when one is due: it carries them.
				isKeyActive: key => {
					switch (key) {
						case RefreshKey.FAVORITES:
						case RefreshKey.SUBSCRIPTIONS:
							return key === listOnScreen();
						case RefreshKey.FAVORITES_COUNT:
						case RefreshKey.SUBSCRIPTIONS_COUNT:
							return isModeSwitchEnabled() && !refreshCoordinator.isMarked(listOnScreen());
						default:
							return true;
					}
				},
				// Settled here too, with the generation the coordinator set out at, so the panel sees the mark go
				// together with the answer; the coordinator settles the same generation right after.
				read: async key => {
					const generation = refreshCoordinator.generationOf(key);
					await refreshReaders[key]?.();
					settleRefresh(key, generation);
				}
			});
			this.#refreshCoordinator = refreshCoordinator;
			const markRefresh = key => {
				refreshCoordinator.mark(key);
				refreshRevision.value++;
			};
			const settleRefresh = (key, generation) => {
				refreshCoordinator.settle(key, generation);
				refreshRevision.value++;
			};
			const markedRef = key => ui_vue3.computed(() => {
				void refreshRevision.value;
				return refreshCoordinator.isMarked(key);
			});
			this.#onVisibilityChange = () => {
				if (isPageVisible()) {
					refreshCoordinator.onPageVisible();
				}
			};
			main_core.Event.bind(document, 'visibilitychange', this.#onVisibilityChange);

			// Late-bound: favoriteActions is constructed below, after the collaborators it needs.
			let favoriteActionsRef = null;
			// Late-bound: pullActions is constructed below after the dispatch table is built.
			let pullActionsRef = null;
			// A rename or a new emoji has to reach the copy the favorites block keeps, and the local patchers
			// are the choke points every such change passes through - local edit, pull, adopted event alike.
			const patchFavorite = (entityType, entityId, fields) => favoriteActionsRef?.patchFavorite(entityType, entityId, fields) === true;
			const documentActions = new SidebarDocumentActions({
				api,
				state: internalState,
				queries: queryService,
				keyOf: keyOf$2,
				normalizeParentId,
				setBranchDocs,
				removeBranch,
				setError,
				patchFavorite
			});
			const hydrationActions = new SidebarHydrationActions({
				state: internalState,
				keyOf: keyOf$2,
				normalizeParentId
			});
			const accessibleTreeActions = new SidebarAccessibleTreeActions({
				api,
				state: internalState,
				sharedKey,
				setError,
				notify,
				messages,
				// Late-bound like patchFavorite above: the block is built below, and it is the other
				// reader of this namespace.
				onBranchesDropped: branches => favoriteActionsRef?.reloadOpenBranches(branches),
				patchFavorite,
				markStale: markRefresh,
				onSectionOpen: refreshCoordinator.onSectionOpen,
				// Rows of the section draw bells exactly when the mode switch is there.
				isNotifyEnabled: isModeSwitchEnabled
			});
			const applyDocumentAccessCascade = bind(accessibleTreeActions, 'applyDocumentAccessCascade');
			const collectionActions = new SidebarCollectionActions({
				api,
				state: internalState,
				setError,
				setGlobalPermissions: bind(hydrationActions, 'setGlobalPermissions'),
				removeBranch,
				refreshCollectionWatches: () => pullActionsRef?.refreshCollectionWatches(),
				patchFavorite,
				markListStale: () => refreshCoordinator.mark(RefreshKey.COLLECTIONS),
				// The reader of a base's key is registered with its first mark: the keys are not known ahead.
				markAccessStale: collectionId => {
					const key = collectionAccessKey(collectionId);
					refreshReaders[key] ??= () => collectionActions.refreshCollectionAccess(collectionId);
					refreshCoordinator.mark(key);
				}
			});
			const ensureChildrenLoaded = bind(documentActions, 'ensureChildrenLoaded');
			const selectionActions = new SidebarSelectionActions({
				state: internalState,
				ensureChildrenLoaded
			});
			const favoriteActions = new SidebarFavoriteActions({
				api,
				state: internalState,
				messages,
				notify,
				isFavorite: bind(queryService, 'isFavorite'),
				// The block owns the expansion flags, not the branches: both namespaces are read
				// through their existing loaders, so a branch is never fetched twice.
				ensureChildrenLoaded,
				ensureAccessibleChildrenLoaded: (collectionId, parentId) => accessibleTreeActions.prefetchSharedChildren({
					collectionId,
					id: parentId
				}),
				isBranchLoaded: bind(queryService, 'isBranchLoaded'),
				isAccessibleBranchLoaded: bind(accessibleTreeActions, 'isSharedBranchHydrated'),
				// Which documents an opened branch holds - the set whose coverage is asked for.
				getBranchDocs: (collectionId, parentId, isShared) => isShared ? accessibleTreeActions.getSharedChildren(collectionId, parentId) : queryService.getChildren(collectionId, parentId),
				notifyStateOf: bind(queryService, 'favoriteNotify'),
				// A visitor of a public link has no account and therefore no personal lists: the block is
				// hidden by the shell, and the reads behind it are not made at all.
				personalListsEnabled: !publicMode,
				// Without the mode switch its counters are not read.
				isModeSwitchEnabled,
				markStale: markRefresh,
				onSectionOpen: refreshCoordinator.onSectionOpen,
				isMarked: refreshCoordinator.isMarked,
				generationOf: refreshCoordinator.generationOf,
				settle: settleRefresh
			});
			favoriteActionsRef = favoriteActions;

			// A list read that failed keeps its mark: the block shows the error, and the read is made again
			// when the reader comes back to it.
			const failedListRead = error => {
				if (error !== null) {
					throw new Error(String(error));
				}
			};
			Object.assign(refreshReaders, {
				[RefreshKey.SHARED]: () => accessibleTreeActions.reloadStaleSharedSection(),
				[RefreshKey.FAVORITES]: async () => {
					await favoriteActions.reloadFavorites();
					failedListRead(internalState.favoritesError.value);
				},
				[RefreshKey.SUBSCRIPTIONS]: async () => {
					await favoriteActions.reloadSubscriptions();
					failedListRead(internalState.subscriptionsError.value);
				},
				[RefreshKey.FAVORITES_COUNT]: () => favoriteActions.refreshFavoritesCount(),
				[RefreshKey.SUBSCRIPTIONS_COUNT]: () => favoriteActions.refreshSubscriptionsCount(),
				[RefreshKey.COLLECTIONS]: () => collectionActions.reloadCollectionList()
			});
			const expansionActions = new SidebarExpansionActions({
				state: internalState,
				keyOf: keyOf$2,
				getChildren: bind(queryService, 'getChildren'),
				ensureChildrenLoaded,
				loadOpenBranches
			});

			// What the client holds of the personal lists, as the rules table asks it.
			const listRowsOf = list => list === 'subscriptions' ? internalState.subscriptions.value : internalState.favorites.value;
			const holdsRow = (list, entityType, entityId) => listRowsOf(list).some(row => row.entityType === entityType && Number(row.entityId) === Number(entityId));
			const holdsCollection = (list, collectionId) => listRowsOf(list).some(row => Number(row.collectionId) === collectionId || row.entityType === 'collection' && Number(row.entityId) === collectionId);
			// Where the loaded documents hang, by the branch of either tree that holds them.
			const placesOfLoaded = () => {
				const places = new Map();
				for (const buckets of [internalState.docsByParent, internalState.sharedDocsByParent]) {
					for (const [key, docs] of Object.entries(buckets)) {
						const [parent, collection] = key.split(':').reverse();
						const place = {
							collectionId: Number(collection),
							parentId: parent === 'root' ? null : Number(parent)
						};
						for (const doc of Array.isArray(docs) ? docs : []) {
							places.set(Number(doc.id), place);
						}
					}
				}
				return places;
			};
			const listContextOf = params => {
				const collectionId = Number(params?.collectionId);
				let places = null;
				const placeOf = documentId => {
					places ??= placesOfLoaded();
					return places.get(documentId) ?? null;
				};
				const holdsBase = list => collectionId > 0 ? holdsCollection(list, collectionId) : listRowsOf(list).length > 0;
				return {
					hasFavoriteRow: (entityType, entityId) => holdsRow('favorites', entityType, entityId),
					hasSubscriptionRow: documentId => holdsRow('subscriptions', 'document', documentId),
					// The chevron of a row follows its children, and the row of a base follows its roots.
					isParentTouched: (documentIds, list) => documentIds.some(id => {
						const place = placeOf(id);
						if (place === null) {
							return false;
						}
						return place.parentId === null ? holdsRow(list, 'collection', place.collectionId) : holdsRow(list, 'document', place.parentId);
					}),
					// A document no branch holds may hang under any row of its base.
					isSubtreeUnknown: (documentIds, list) => holdsBase(list) && documentIds.some(id => placeOf(id) === null),
					holdsCollection,
					// A list not read yet is not known to be empty: the counter it shows still follows the push.
					favoritesHasNextPage: !internalState.favoritesHydrated.value || internalState.favoritesHasNextPage.value === true,
					subscriptionsHasNextPage: !internalState.subscriptionsLoaded.value || internalState.subscriptionsCursor.value !== null,
					isCollectionVisible: id => queryService.findCollection(id) !== null,
					mode: listOnScreen() === RefreshKey.SUBSCRIPTIONS ? 'subscriptions' : 'favorites'
				};
			};

			// Pull-router dispatch table. Phase 1 handlers are wired below.
			// Which personal lists a push costs a read is answered by the rules table. It is asked before the
			// trees take the push: where a document stood is read off them, and the push takes it away.
			const alsoRefreshLists = (command, handler) => params => {
				const refresh = resolveListRefresh(command, params, listContextOf(params));
				const result = handler(params);
				favoriteActions.invalidateLists(refresh);
				return result;
			};
			const applyDocumentUpdate = bind(documentActions, 'applyDocumentUpdate');
			const applyDocumentMove = bind(documentActions, 'applyDocumentMove');
			// To the bin and back: the server hides trashed documents from the list, so the row has to go
			// with the document and come back with it.
			const applyDocumentRemoval = bind(documentActions, 'applyDocumentRemoval');
			const applyDocumentActive = bind(documentActions, 'applyDocumentActive');
			const applyDocumentCreate = bind(documentActions, 'applyDocumentCreate');
			const applyCollectionCreate = bind(collectionActions, 'applyCollectionCreate');
			const applyPersonalCollectionCreate = bind(collectionActions, 'applyPersonalCollectionCreate');
			const applyCollectionDelete = bind(collectionActions, 'applyCollectionDelete');
			const applyCollectionArchive = bind(collectionActions, 'applyCollectionArchive');
			const applyCollectionRestore = bind(collectionActions, 'applyCollectionRestore');
			// Two payloads under one command: the global one names the base and puts it back in the list,
			// the collection one names the documents that came back with it. The field that arrived says
			// which, and the base alone is not enough - what was thrown away before it stays in the bin.
			const applyCollectionRestoreFromBin = params => {
				if (params?.documentIds || params?.requestRefetch === true) {
					return documentActions.applyCollectionTreeRestore(params);
				}

				// Branches cached before the base went to the bin are worth nothing now: its documents
				// left the tree and came back, and not all of them came back.
				documentActions.invalidateCollectionTree(Number(params?.collectionId));
				return collectionActions.applyCollectionRestoreFromBin(params);
			};

			// The base is gone for good: it leaves the list and its branches leave the cache.
			const applyCollectionHardDelete = params => {
				documentActions.invalidateCollectionTree(Number(params?.collectionId));
				return collectionActions.applyCollectionHardDelete(params);
			};
			const applyCollectionUpdate = bind(collectionActions, 'applyCollectionUpdate');
			const applyCollectionMove = bind(collectionActions, 'applyCollectionMove');
			const applyCollectionCapabilities = bind(collectionActions, 'applyCollectionCapabilities');
			const applyCollectionListInvalidated = bind(collectionActions, 'applyCollectionListInvalidated');
			// Pull-driven applies: emit DOCUMENT_CHILDREN_CHANGED for affected parents so
			// editor children-block (note-app subscription) refreshes on remote events.
			const emitChildrenChanged = (collectionId, parentId) => {
				const pid = Number(parentId);
				const cid = Number(collectionId);
				if (!Number.isFinite(pid) || pid <= 0 || !Number.isFinite(cid) || cid <= 0) {
					return;
				}
				main_core_events.EventEmitter.emit(NoteEvent.DOCUMENT_CHILDREN_CHANGED, new main_core_events.BaseEvent({
					data: {
						parentId: pid,
						collectionId: cid
					}
				}));
			};
			const pullDocumentCreate = async params => {
				const result = await applyDocumentCreate(params);
				emitChildrenChanged(params?.collectionId, params?.parentId);
				return result;
			};
			const pullDocumentMove = async params => {
				// The push of a move of this tab, which may come before the answer to the request: the move
				// applies itself and tells the page when the answer is in.
				if (moveOperations?.isOwn(params?.operationId, params?.initiatorUserId)) {
					return false;
				}
				const result = await applyDocumentMove(params);
				const childrenLifted = params?.childrenLifted === true;
				emitChildrenChanged(params?.fromCollectionId ?? params?.collectionId, params?.fromParentId);
				emitChildrenChanged(params?.collectionId, params?.parentId);
				if (childrenLifted) {
					emitChildrenChanged(params?.collectionId, params?.documentId);
				}

				// A move of many articles at once names no article: the branches are read again, and there
				// is no single move to tell the page about.
				const documentId = Number(params?.documentId);
				const collectionId = Number(params?.collectionId);
				if (!Number.isInteger(documentId) || documentId <= 0 || !Number.isInteger(collectionId) || collectionId <= 0) {
					return result;
				}
				main_core_events.EventEmitter.emit(NoteEvent.DOCUMENT_MOVED, new main_core_events.BaseEvent({
					data: {
						documentId,
						collectionId,
						parentId: normalizeParentId(params?.parentId),
						fromCollectionId: Number(params?.fromCollectionId ?? collectionId),
						source: 'pull',
						operationId: main_core.Type.isStringFilled(params?.operationId) ? params.operationId : null,
						path: null,
						withNested: !childrenLifted
					}
				}));
				return result;
			};

			// The rows of a moved article in both lists follow it. The right in the new base is ours after a
			// move of our own, the one the list of bases states after a move made elsewhere, and unknown for
			// a base the list has not shown. A move to another base changes what may be done to the articles
			// of the base it left, so their rows wait for the lists to be read again - marked before the
			// moved row is patched, which takes it out of that base.
			const applyDocumentMoved = payload => {
				const documentId = Number(payload?.documentId);
				const collectionId = Number(payload?.collectionId);
				if (!Number.isInteger(documentId) || documentId <= 0 || !Number.isInteger(collectionId) || collectionId <= 0) {
					return;
				}
				const fromCollectionId = Number(payload?.fromCollectionId);
				if (Number.isInteger(fromCollectionId) && fromCollectionId > 0 && fromCollectionId !== collectionId) {
					favoriteActions.suspendRowRights([fromCollectionId]);
				}
				let canEditCollection = true;
				if (payload?.source !== 'local') {
					const collection = queryService.findCollection(collectionId);
					canEditCollection = collection ? collection.canEditCollection === true : null;
				}
				favoriteActions.patchFavoritePlacement(documentId, {
					collectionId,
					parentId: normalizeParentId(payload?.parentId),
					canEditCollection
				});
			};
			const pullDocumentActive = async params => {
				const result = await applyDocumentActive(params);
				emitChildrenChanged(params?.collectionId, params?.parentId);
				return result;
			};
			const pullDocumentRemoval = async params => {
				// Pre-compute affected parents from store before removal mutates it.
				const affectedParents = [];
				const ids = Array.isArray(params?.documentIds) ? params.documentIds : [];
				for (const rawId of ids) {
					const id = Number(rawId);
					if (!Number.isFinite(id) || id <= 0) {
						continue;
					}
					const found = queryService.findLoadedDocumentAnywhere(id);
					if (found && Number(found.parentId) > 0) {
						affectedParents.push({
							collectionId: Number(found.collectionId),
							parentId: Number(found.parentId)
						});
					}
				}
				const result = await applyDocumentRemoval(params);
				for (const ap of affectedParents) {
					emitChildrenChanged(ap.collectionId, ap.parentId);
				}
				return result;
			};

			// Tree events reach a document-grant recipient on their personal channel, marked with
			// sharedScope: the collection namespace is not theirs to touch (they have no collection
			// access), so those payloads are applied to the accessible-tree namespace instead.
			const sharedScoped = params => params?.sharedScope === true;
			const applySharedUpsert = bind(accessibleTreeActions, 'applySharedDocumentUpsert');
			const applySharedUpdate = bind(accessibleTreeActions, 'applySharedDocumentUpdate');
			const applySharedRemoval = bind(accessibleTreeActions, 'applySharedDocumentRemoval');
			const routeByScope = (sharedHandler, collectionHandler) => params => sharedScoped(params) ? sharedHandler(params) : collectionHandler(params);
			const handlers = {
				[PullCommand.DOCUMENT_CREATE]: routeByScope(applySharedUpsert, pullDocumentCreate),
				[PullCommand.DOCUMENT_UPDATE]: routeByScope(applySharedUpdate, applyDocumentUpdate),
				[PullCommand.DOCUMENT_MOVE]: pullDocumentMove,
				[PullCommand.DOCUMENT_ARCHIVE]: alsoRefreshLists(PullCommand.DOCUMENT_ARCHIVE, routeByScope(applySharedRemoval, pullDocumentRemoval)),
				[PullCommand.DOCUMENT_RESTORE]: alsoRefreshLists(PullCommand.DOCUMENT_RESTORE, routeByScope(applySharedUpsert, pullDocumentActive)),
				[PullCommand.DOCUMENT_DELETE]: alsoRefreshLists(PullCommand.DOCUMENT_DELETE, routeByScope(applySharedRemoval, pullDocumentRemoval)),
				// Nothing left for the trees to do: the document left them when it went to the bin.
				[PullCommand.DOCUMENT_HARD_DELETE]: alsoRefreshLists(PullCommand.DOCUMENT_HARD_DELETE, () => {}),
				[PullCommand.DOCUMENT_MENTION_TARGET_CHANGED]: () => {},
				[PullCommand.COLLECTION_CREATE]: applyCollectionCreate,
				[PullCommand.PERSONAL_COLLECTION_CREATE]: applyPersonalCollectionCreate,
				[PullCommand.COLLECTION_UPDATE]: applyCollectionUpdate,
				[PullCommand.COLLECTION_MOVE]: applyCollectionMove,
				[PullCommand.COLLECTION_ARCHIVE]: alsoRefreshLists(PullCommand.COLLECTION_ARCHIVE, routeByScope(applySharedRemoval, applyCollectionArchive)),
				[PullCommand.COLLECTION_RESTORE]: alsoRefreshLists(PullCommand.COLLECTION_RESTORE, applyCollectionRestore),
				[PullCommand.COLLECTION_DELETE]: alsoRefreshLists(PullCommand.COLLECTION_DELETE, routeByScope(applySharedRemoval, applyCollectionDelete)),
				[PullCommand.COLLECTION_RESTORE_FROM_BIN]: alsoRefreshLists(PullCommand.COLLECTION_RESTORE_FROM_BIN, routeByScope(bind(accessibleTreeActions, 'applySharedCollectionRestore'), applyCollectionRestoreFromBin)),
				// No sharedScope twin: the push carries no ids, so both namespaces read the base alone.
				[PullCommand.COLLECTION_HARD_DELETE]: alsoRefreshLists(PullCommand.COLLECTION_HARD_DELETE, params => {
					accessibleTreeActions.applySharedCollectionDropped(params);
					return applyCollectionHardDelete(params);
				}),
				[PullCommand.COLLECTION_CAPABILITIES]: alsoRefreshLists(PullCommand.COLLECTION_CAPABILITIES, applyCollectionCapabilities),
				[PullCommand.COLLECTION_LIST_INVALIDATED]: alsoRefreshLists(PullCommand.COLLECTION_LIST_INVALIDATED, applyCollectionListInvalidated),
				[PullCommand.DOCUMENT_ACCESS_CASCADE]: alsoRefreshLists(PullCommand.DOCUMENT_ACCESS_CASCADE, applyDocumentAccessCascade),
				// Routed for the refusal screen alone (re-emitted on the bus above the handlers): nothing the
				// reader could not see has changed in any tree.
				[PullCommand.DOCUMENT_ACCESS_REQUEST_CLOSED]: () => {},
				// Addressed to the owners of rows a change of the base may have touched: the trees took the
				// broadcast copy, the lists are marked here.
				[PullCommand.PERSONAL_LISTS_CHANGED]: alsoRefreshLists(PullCommand.PERSONAL_LISTS_CHANGED, () => {}),
				[PullCommand.FAVORITE_ADD]: bind(favoriteActions, 'applyFavoriteAdd'),
				[PullCommand.FAVORITE_REMOVE]: bind(favoriteActions, 'applyFavoriteRemove'),
				[PullCommand.FAVORITE_MOVE]: bind(favoriteActions, 'applyFavoriteMove'),
				[PullCommand.SUBSCRIPTION_SET]: bind(favoriteActions, 'applySubscriptionSet'),
				[PullCommand.SUBSCRIPTION_REMOVE]: bind(favoriteActions, 'applySubscriptionRemove'),
				[PullCommand.SHARED_UNREAD_CHANGED]: bind(accessibleTreeActions, 'applySharedUnreadChange')
			};
			const pullActions = new SidebarPullActions({
				state: internalState,
				handlers,
				publicMode
			});
			pullActionsRef = pullActions;
			this.#unsubscribeFromPullEvents = bind(pullActions, 'unsubscribeFromPullEvents');
			// The bases of the rows of both lists are watched too: the favorites by the set of their bases, so a
			// reorder asks for nothing, the notifications on every read of the list.
			this.#stopRowWatches = [ui_vue3.watch(() => rowWatchCollectionIds(internalState.favorites.value).join(','), () => pullActions.refreshCollectionWatches()), ui_vue3.watch(internalState.subscriptions, () => pullActions.refreshCollectionWatches())];
			this.state = {
				collections: internalState.collections,
				collectionsLoading: internalState.collectionsLoading,
				collectionsHasNextPage: internalState.collectionsHasNextPage,
				globalPermissions: internalState.globalPermissions,
				selectedCollectionId: internalState.selectedCollectionId,
				selectedOrigin: internalState.selectedOrigin,
				selectedDocId: internalState.selectedDocId,
				selectedSharedView: internalState.selectedSharedView,
				selectedArchiveView: internalState.selectedArchiveView,
				selectedRecycleBinView: internalState.selectedRecycleBinView,
				expandedDocs: internalState.expandedDocs,
				currentRootDocs: queryService.currentRootDocs,
				sharedSectionExpanded: internalState.sharedSectionExpanded,
				sharedLoading: internalState.sharedLoading,
				sharedHydrated: internalState.sharedHydrated,
				sharedStale: internalState.sharedStale,
				sharedHasNextPage: internalState.sharedHasNextPage,
				sharedCursor: internalState.sharedCursor,
				sharedRootDocs: internalState.sharedRootDocs,
				sharedUnreadCount: internalState.sharedUnreadCount,
				sharedUnreadCountCap: internalState.sharedUnreadCountCap,
				sharedUnreadKnown: internalState.sharedUnreadKnown,
				sharedCount: internalState.sharedCount,
				sharedCountCap: internalState.sharedCountCap,
				sharedCountKnown: internalState.sharedCountKnown,
				favorites: internalState.favorites,
				favoritesSectionExpanded: internalState.favoritesSectionExpanded,
				favoritesLoading: internalState.favoritesLoading,
				favoritesHydrated: internalState.favoritesHydrated,
				favoritesStale: internalState.favoritesStale,
				favoritesListMarked: markedRef(RefreshKey.FAVORITES),
				favoritesCountMarked: markedRef(RefreshKey.FAVORITES_COUNT),
				favoritesHasNextPage: internalState.favoritesHasNextPage,
				favoritesError: internalState.favoritesError,
				favoritesMode: internalState.favoritesMode,
				favoritesCount: internalState.favoritesCount,
				favoritesCountCap: internalState.favoritesCountCap,
				subscriptionsCount: internalState.subscriptionsCount,
				subscriptionsCountCap: internalState.subscriptionsCountCap,
				hasSubscriptions: internalState.hasSubscriptions,
				subscriptions: internalState.subscriptions,
				subscriptionsCursor: internalState.subscriptionsCursor,
				subscriptionsLoading: internalState.subscriptionsLoading,
				subscriptionsLoaded: internalState.subscriptionsLoaded,
				subscriptionsStale: internalState.subscriptionsStale,
				subscriptionsListMarked: markedRef(RefreshKey.SUBSCRIPTIONS),
				subscriptionsCountMarked: markedRef(RefreshKey.SUBSCRIPTIONS_COUNT),
				subscriptionsError: internalState.subscriptionsError,
				favoritesExpandedDocs: queryService.favoritesExpandedDocs
			};
			this.actions = {
				setError,
				hydrateFromInitialContext: bind(hydrationActions, 'hydrateFromInitialContext'),
				hydrateInitialCollections: bind(hydrationActions, 'hydrateInitialCollections'),
				setGlobalPermissions: bind(hydrationActions, 'setGlobalPermissions'),
				invalidateChildren: bind(documentActions, 'invalidateChildren'),
				invalidateBranch: bind(documentActions, 'invalidateBranch'),
				invalidateAllChildren: bind(documentActions, 'invalidateAllChildren'),
				setParentHasChildrenLocal: bind(documentActions, 'setParentHasChildrenLocal'),
				insertDocumentLocal: bind(documentActions, 'insertDocumentLocal'),
				updateDocumentLocal: bind(documentActions, 'updateDocumentLocal'),
				applyDocumentUpdate,
				applySharedDocumentUpdate: applySharedUpdate,
				applyDocumentMove,
				applyDocumentPositions: bind(documentActions, 'applyDocumentPositions'),
				// The same applies are what a local path calls: its initiator never receives the push.
				applyDocumentRemoval: alsoRefreshLists(PullCommand.DOCUMENT_DELETE, applyDocumentRemoval),
				applyDocumentActive: alsoRefreshLists(PullCommand.DOCUMENT_RESTORE, applyDocumentActive),
				// The initiator of a removal from the tree menu: its lists are judged by the rules of the push it
				// will not receive, before the tree loses the document.
				markListsAfterDocumentArchive: alsoRefreshLists(PullCommand.DOCUMENT_ARCHIVE, () => {}),
				markListsAfterDocumentDelete: alsoRefreshLists(PullCommand.DOCUMENT_DELETE, () => {}),
				applyDocumentCreate,
				removeDocumentLocal: bind(documentActions, 'removeDocumentLocal'),
				moveDocumentLocal: bind(documentActions, 'moveDocumentLocal'),
				applyDocumentMoved,
				loadDocuments: bind(documentActions, 'loadDocuments'),
				prefetchChildren: bind(documentActions, 'prefetchChildren'),
				ensureChildrenLoaded,
				insertCollectionLocal: bind(collectionActions, 'insertCollectionLocal'),
				updateCollectionLocal: bind(collectionActions, 'updateCollectionLocal'),
				applyCollectionCreate,
				applyCollectionDelete: alsoRefreshLists(PullCommand.COLLECTION_DELETE, applyCollectionDelete),
				applyCollectionArchive: alsoRefreshLists(PullCommand.COLLECTION_ARCHIVE, applyCollectionArchive),
				applyCollectionRestore: alsoRefreshLists(PullCommand.COLLECTION_RESTORE, applyCollectionRestore),
				applyCollectionUpdate,
				applyCollectionMove,
				applyCollectionCapabilities,
				applyCollectionListInvalidated,
				patchCollectionCapabilities: bind(collectionActions, 'patchCollectionCapabilities'),
				removeCollectionLocal: bind(collectionActions, 'removeCollectionLocal'),
				moveCollectionLocal: bind(collectionActions, 'moveCollectionLocal'),
				applyCollectionPositions: bind(collectionActions, 'applyCollectionPositions'),
				loadCollections: bind(collectionActions, 'loadCollections'),
				selectCollection: bind(selectionActions, 'selectCollection'),
				// Any path that opens an article in this tab - a row, a link, the route - takes its mark off.
				selectDocument: (docId, options) => {
					selectionActions.selectDocument(docId, options);
					accessibleTreeActions.markSharedOpened(Number(docId));
				},
				clearSelection: bind(selectionActions, 'clearSelection'),
				clearDocumentSelection: bind(selectionActions, 'clearDocumentSelection'),
				setSharedView: bind(selectionActions, 'setSharedView'),
				setArchiveView: bind(selectionActions, 'setArchiveView'),
				setRecycleBinView: bind(selectionActions, 'setRecycleBinView'),
				toggleDocExpanded: bind(expansionActions, 'toggleDocExpanded'),
				applyBranches: bind(expansionActions, 'applyBranches'),
				setBranchLoading: bind(expansionActions, 'setBranchLoading'),
				subscribeToPullEvents: bind(pullActions, 'subscribeToPullEvents'),
				unsubscribeFromPullEvents: bind(pullActions, 'unsubscribeFromPullEvents'),
				toggleSharedSection: bind(accessibleTreeActions, 'toggleSharedSection'),
				ensureSharedLoaded: bind(accessibleTreeActions, 'ensureSharedLoaded'),
				loadMoreSharedTree: bind(accessibleTreeActions, 'loadMoreSharedTree'),
				toggleSharedDocExpanded: bind(accessibleTreeActions, 'toggleSharedDocExpanded'),
				prefetchSharedChildren: bind(accessibleTreeActions, 'prefetchSharedChildren'),
				applySharedBranches: bind(accessibleTreeActions, 'applySharedBranches'),
				loadMoreSharedChildren: bind(accessibleTreeActions, 'loadMoreSharedChildren'),
				applyDocumentAccessCascade,
				setSharedUnreadCount: bind(accessibleTreeActions, 'setSharedUnreadCount'),
				setSharedCount: bind(accessibleTreeActions, 'setSharedCount'),
				markSharedOpened: bind(accessibleTreeActions, 'markSharedOpened'),
				markAllSharedSeen: bind(accessibleTreeActions, 'markAllSharedSeen'),
				applySharedUnreadChange: bind(accessibleTreeActions, 'applySharedUnreadChange'),
				hydrateFavorites: bind(favoriteActions, 'hydrateFavorites'),
				loadFavoritesPage: bind(favoriteActions, 'loadFavoritesPage'),
				reloadFavorites: bind(favoriteActions, 'reloadFavorites'),
				retryFavorites: bind(favoriteActions, 'retryFavorites'),
				setFavoritesMode: bind(favoriteActions, 'setFavoritesMode'),
				loadSubscriptionsPage: bind(favoriteActions, 'loadSubscriptionsPage'),
				hydrateHasSubscriptions: bind(favoriteActions, 'hydrateHasSubscriptions'),
				setFavoritesCount: bind(favoriteActions, 'setFavoritesCount'),
				setSubscriptionsCount: bind(favoriteActions, 'setSubscriptionsCount'),
				refreshFavoritesCount: bind(favoriteActions, 'refreshFavoritesCount'),
				refreshSubscriptionsCount: bind(favoriteActions, 'refreshSubscriptionsCount'),
				setFavoritesSectionExpanded: bind(favoriteActions, 'setFavoritesSectionExpanded'),
				toggleFavoritesSection: bind(favoriteActions, 'toggleFavoritesSection'),
				toggleFavorite: bind(favoriteActions, 'toggleFavorite'),
				applyExternalFavorite: bind(favoriteActions, 'applyExternalFavorite'),
				applyExternalNotify: bind(favoriteActions, 'applyExternalNotify'),
				moveFavoriteRow: bind(favoriteActions, 'moveFavoriteRow'),
				toggleFavoriteExpanded: bind(favoriteActions, 'toggleFavoriteExpanded'),
				expandFavoriteNested: bind(favoriteActions, 'expandFavoriteNested'),
				retryFavoriteBranch: bind(favoriteActions, 'retryFavoriteBranch'),
				refreshFavoriteCoverage: bind(favoriteActions, 'refreshFavoriteCoverage'),
				toggleFavoriteNotify: bind(favoriteActions, 'toggleFavoriteNotify'),
				setFavoriteNotify: bind(favoriteActions, 'setFavoriteNotify'),
				clearFavoriteNotify: bind(favoriteActions, 'clearFavoriteNotify'),
				suspendRowRights: bind(favoriteActions, 'suspendRowRights'),
				// A base archived or deleted here: its own favorites row is read again with the block.
				invalidateFavorites: () => favoriteActions.invalidateLists({
					favorites: true,
					subscriptions: false,
					counts: true
				}),
				patchFavoritePlacement: bind(favoriteActions, 'patchFavoritePlacement')
			};
			this.queries = {
				getChildren: bind(queryService, 'getChildren'),
				findCollection: bind(queryService, 'findCollection'),
				findLoadedDocument: bind(queryService, 'findLoadedDocument'),
				findLoadedDocumentAnywhere: bind(queryService, 'findLoadedDocumentAnywhere'),
				isDocumentLoadedAnywhere: bind(queryService, 'isDocumentLoadedAnywhere'),
				getAncestorsForDocument: bind(queryService, 'getAncestorsForDocument'),
				getAncestorChain: bind(queryService, 'getAncestorChain'),
				isLoadingChildren: bind(queryService, 'isLoadingChildren'),
				hasNextChildren: bind(queryService, 'hasNextChildren'),
				isChildrenHydrated: bind(queryService, 'isChildrenHydrated'),
				hydratedBranchKeys: bind(queryService, 'hydratedBranchKeys'),
				isBranchLoaded: bind(queryService, 'isBranchLoaded'),
				getSharedChildren: bind(accessibleTreeActions, 'getSharedChildren'),
				sharedReadToken: bind(accessibleTreeActions, 'sharedReadToken'),
				isSharedChildrenLoading: bind(accessibleTreeActions, 'isSharedChildrenLoading'),
				hasNextSharedChildren: bind(accessibleTreeActions, 'hasNextSharedChildren'),
				isFavorite: bind(queryService, 'isFavorite'),
				isFavoriteExpanded: bind(queryService, 'isFavoriteExpanded'),
				favoriteBranchError: bind(queryService, 'favoriteBranchError'),
				favoriteNotify: bind(queryService, 'favoriteNotify'),
				isFavoriteNotifyPending: bind(queryService, 'isFavoriteNotifyPending')
			};
		}

		// Nothing the store scheduled may outlive it: no pending re-read, no listener, no pull subscription.
		destroy() {
			this.#stopRowWatches.forEach(stop => stop());
			this.#unsubscribeFromPullEvents();
			main_core.Event.unbind(document, 'visibilitychange', this.#onVisibilityChange);
			this.#refreshCoordinator.destroy();
		}
	}
	function createSidebarStore(api, options = {}) {
		return new SidebarStore(api, options);
	}

	function buildSidebarMessages() {
		const msg = code => main_core.Loc.getMessage(code);
		return {
			brandName: msg('NOTE_SIDEBAR_BRAND_NAME'),
			brandSuffix: msg('NOTE_SIDEBAR_BRAND_SUFFIX'),
			knowledgeBase: msg('NOTE_SIDEBAR_KNOWLEDGE_BASE'),
			collections: msg('NOTE_SIDEBAR_COLLECTIONS'),
			documents: msg('NOTE_SIDEBAR_DOCUMENTS'),
			emptyCollections: msg('NOTE_SIDEBAR_EMPTY_COLLECTIONS'),
			emptyDocuments: msg('NOTE_SIDEBAR_EMPTY_DOCUMENTS'),
			createDocument: msg('NOTE_SIDEBAR_CREATE_DOCUMENT'),
			createCollection: msg('NOTE_SIDEBAR_CREATE_COLLECTION'),
			createChildDocument: msg('NOTE_SIDEBAR_CREATE_CHILD_DOCUMENT'),
			delete: msg('NOTE_SIDEBAR_DELETE'),
			deleteWithNested: msg('NOTE_SIDEBAR_DELETE_WITH_NESTED'),
			confirmDeleteCollection: msg('NOTE_SIDEBAR_CONFIRM_DELETE_COLLECTION_MSGVER_1'),
			confirmDeleteCollectionTitle: msg('NOTE_SIDEBAR_CONFIRM_DELETE_COLLECTION_TITLE'),
			confirmDeleteDocument: msg('NOTE_SIDEBAR_CONFIRM_DELETE_DOCUMENT_MSGVER_1'),
			confirmDeleteDocumentTitle: msg('NOTE_SIDEBAR_CONFIRM_DELETE_DOCUMENT_TITLE'),
			archiveConfirm: msg('NOTE_APP_ARCHIVE'),
			confirmArchiveCollection: msg('NOTE_SIDEBAR_CONFIRM_ARCHIVE_COLLECTION'),
			confirmArchiveCollectionTitle: msg('NOTE_SIDEBAR_CONFIRM_ARCHIVE_COLLECTION_TITLE'),
			archiveWithNested: msg('NOTE_SIDEBAR_ARCHIVE_WITH_NESTED'),
			confirmArchiveDocument: msg('NOTE_APP_CONFIRM_ARCHIVE_DOCUMENT'),
			confirmArchiveDocumentTitle: msg('NOTE_APP_CONFIRM_ARCHIVE_DOCUMENT_TITLE'),
			promptCollectionName: msg('NOTE_SIDEBAR_PROMPT_COLLECTION_NAME'),
			errorGeneric: msg('NOTE_SIDEBAR_ERROR_GENERIC'),
			moveAccessEscalation: msg('NOTE_SIDEBAR_MOVE_ACCESS_ESCALATION'),
			errorDocumentNotFound: msg('NOTE_SIDEBAR_ERROR_DOCUMENT_NOT_FOUND'),
			openPermissions: msg('NOTE_SIDEBAR_OPEN_PERMISSIONS'),
			sharedWithMe: msg('NOTE_SIDEBAR_SHARED_WITH_ME'),
			expandShared: msg('NOTE_SIDEBAR_SHARED_EXPAND'),
			collapseShared: msg('NOTE_SIDEBAR_SHARED_COLLAPSE'),
			expandSharedContainer: msg('NOTE_SIDEBAR_SHARED_CONTAINER_EXPAND'),
			collapseSharedContainer: msg('NOTE_SIDEBAR_SHARED_CONTAINER_COLLAPSE'),
			emptyShared: msg('NOTE_SIDEBAR_SHARED_EMPTY'),
			templates: msg('NOTE_SIDEBAR_MENU_TEMPLATES'),
			// The name of a new article of "Shared with me" told by a screen reader: its dot is not told.
			rowNewLabel: msg('NOTE_SIDEBAR_ROW_NEW_LABEL'),
			// Who shared a new article and when.
			rowSharedHint: msg('NOTE_SIDEBAR_ROW_SHARED_HINT'),
			// The code and not the text: the form of the phrase follows the number, so it is taken at the place of
			// use with Loc.getMessagePlural(sharedNewTip, count, { '#COUNT#': ... }).
			sharedNewTip: 'NOTE_SIDEBAR_SHARED_NEW_TIP',
			sharedMenuAria: msg('NOTE_SIDEBAR_SHARED_MENU_ARIA'),
			sharedMarkAll: msg('NOTE_SIDEBAR_SHARED_MARK_ALL'),
			sharedMarkAllFailed: msg('NOTE_SIDEBAR_SHARED_MARK_ALL_FAILED'),
			archive: msg('NOTE_SIDEBAR_ARCHIVE'),
			recycleBin: msg('NOTE_SIDEBAR_RECYCLE_BIN'),
			search: msg('NOTE_SIDEBAR_SEARCH_PLACEHOLDER'),
			favorites: msg('NOTE_SIDEBAR_FAVORITES'),
			favoriteOn: msg('NOTE_SIDEBAR_FAVORITE_ON'),
			favoriteOff: msg('NOTE_SIDEBAR_FAVORITE_OFF'),
			// Name of the star, the one it keeps in both states: what the press does is in its tooltip, what
			// the row is now is in aria-pressed.
			favoriteState: msg('NOTE_SIDEBAR_FAVORITE_STATE'),
			notifyOn: msg('NOTE_SIDEBAR_NOTIFY_ON'),
			notifyOff: msg('NOTE_SIDEBAR_NOTIFY_OFF'),
			// Name of the bell, the one it keeps whatever the state: what the press does is in its tooltip.
			notifyState: msg('NOTE_SIDEBAR_NOTIFY_STATE'),
			// Said after a move done from the keyboard: the row travels where the eye would have dragged it,
			// and the announcement is all a reader gets of that journey.
			keyboardMovedUp: msg('NOTE_SIDEBAR_KEYBOARD_MOVED_UP'),
			keyboardMovedDown: msg('NOTE_SIDEBAR_KEYBOARD_MOVED_DOWN'),
			keyboardMovedIn: msg('NOTE_SIDEBAR_KEYBOARD_MOVED_IN'),
			keyboardMovedOut: msg('NOTE_SIDEBAR_KEYBOARD_MOVED_OUT'),
			keyboardMoveEdge: msg('NOTE_SIDEBAR_KEYBOARD_MOVE_EDGE'),
			keyboardCollectionMovedUp: msg('NOTE_SIDEBAR_KEYBOARD_COLLECTION_MOVED_UP'),
			keyboardCollectionMovedDown: msg('NOTE_SIDEBAR_KEYBOARD_COLLECTION_MOVED_DOWN'),
			keyboardFavoriteMovedUp: msg('NOTE_SIDEBAR_KEYBOARD_FAVORITE_MOVED_UP'),
			keyboardFavoriteMovedDown: msg('NOTE_SIDEBAR_KEYBOARD_FAVORITE_MOVED_DOWN'),
			// Accessible names of the two mode buttons of the section header - the buttons carry an icon
			// each, so the name is all a screen reader and a tooltip have to go on.
			favoritesModeFavorites: msg('NOTE_SIDEBAR_FAVORITES_MODE_FAVORITES'),
			favoritesModeNotifications: msg('NOTE_SIDEBAR_FAVORITES_MODE_NOTIFICATIONS'),
			// Name of the group those two buttons stand in. The section title is read out right before it, so
			// a name repeating it would say nothing about what the group is for.
			favoritesModeSwitch: msg('NOTE_SIDEBAR_FAVORITES_MODE_SWITCH'),
			favoritesEmpty: msg('NOTE_SIDEBAR_FAVORITES_EMPTY_HINT'),
			subscriptionsEmpty: msg('NOTE_SIDEBAR_SUBSCRIPTIONS_EMPTY'),
			favoritesLoadError: msg('NOTE_SIDEBAR_FAVORITES_LOAD_ERROR'),
			favoritesRetry: msg('NOTE_SIDEBAR_FAVORITES_RETRY'),
			favoritesBranchError: msg('NOTE_SIDEBAR_FAVORITES_BRANCH_ERROR'),
			favoriteExpand: msg('NOTE_SIDEBAR_FAVORITE_EXPAND'),
			favoriteCollapse: msg('NOTE_SIDEBAR_FAVORITE_COLLAPSE'),
			favoriteAddFailed: msg('NOTE_SIDEBAR_FAVORITE_ADD_FAILED'),
			favoriteRemoveFailed: msg('NOTE_SIDEBAR_FAVORITE_REMOVE_FAILED'),
			favoriteMoveFailed: msg('NOTE_SIDEBAR_FAVORITE_MOVE_FAILED'),
			favoriteNotifyFailed: msg('NOTE_SIDEBAR_FAVORITE_NOTIFY_FAILED'),
			// Wording of the depth chooser, taken from the extension that owns the popover - the
			// same phrases the bell of the editor shows, not a second copy of them.
			notifyPopover: note_ui_documentHistory.createHistoryMessages(),
			expandCollections: msg('NOTE_SIDEBAR_COLLECTIONS_EXPAND'),
			collapseCollections: msg('NOTE_SIDEBAR_COLLECTIONS_COLLAPSE'),
			resizeSidebar: msg('NOTE_SIDEBAR_RESIZE')
		};
	}

	const SIDEBAR_COLLAPSED_WIDTH = 48;

	// Everything the favorites section and the stars are allowed to read.
	function createFavoritesState(store, dragState) {
		return {
			get items() {
				return store.state.favorites.value;
			},
			// Whether the block itself stands open, as opposed to `isExpanded` below, which answers for a row.
			get sectionExpanded() {
				return store.state.favoritesSectionExpanded.value;
			},
			get isLoading() {
				return store.state.favoritesLoading.value;
			},
			get isLoaded() {
				return store.state.favoritesHydrated.value;
			},
			// What a push or a change of the list made out of date, and not yet read again: until then what the
			// block holds or counts is not known.
			get isStale() {
				return store.state.favoritesStale.value || store.state.favoritesListMarked.value;
			},
			get isCountStale() {
				return store.state.favoritesCountMarked.value;
			},
			get hasNextPage() {
				return store.state.favoritesHasNextPage.value;
			},
			get error() {
				return store.state.favoritesError.value;
			},
			// Which of the two modes the section draws, and everything the second one is drawn from. The
			// end of the subscriptions list is the absent cursor, so that is what the sentinel is offered.
			get mode() {
				return store.state.favoritesMode.value;
			},
			// Mode switch counters with their caps: reaching the cap means "N+".
			get count() {
				return store.state.favoritesCount.value;
			},
			get countCap() {
				return store.state.favoritesCountCap.value;
			},
			get subscriptionsCount() {
				return store.state.subscriptionsCount.value;
			},
			get subscriptionsCountCap() {
				return store.state.subscriptionsCountCap.value;
			},
			get hasSubscriptions() {
				return store.state.hasSubscriptions.value;
			},
			get subscriptions() {
				return store.state.subscriptions.value;
			},
			get subscriptionsLoading() {
				return store.state.subscriptionsLoading.value;
			},
			get subscriptionsLoaded() {
				return store.state.subscriptionsLoaded.value;
			},
			get subscriptionsStale() {
				return store.state.subscriptionsStale.value || store.state.subscriptionsListMarked.value;
			},
			get subscriptionsCountStale() {
				return store.state.subscriptionsCountMarked.value;
			},
			get subscriptionsError() {
				return store.state.subscriptionsError.value;
			},
			get subscriptionsHasNextPage() {
				return store.state.subscriptionsCursor.value !== null;
			},
			isFavorite: (entityType, entityId) => store.queries.isFavorite(entityType, entityId),
			// [P2] Expansion inside the block: the flag of a top-level row, and the same space projected onto
			// document ids for the tree rows nested under it - one map per top-level row, because a place in
			// the block is what carries the flag, not the object (see favoriteExpandKey).
			get expandedDocsByRow() {
				return store.state.favoritesExpandedDocs.value;
			},
			// [P3] Drag of the block: the row being carried and the gap it would go into.
			get dragItem() {
				return dragState.favoriteItem;
			},
			get dropTarget() {
				return dragState.favoriteTarget;
			},
			isExpanded: (entityType, entityId) => store.queries.isFavoriteExpanded(entityType, entityId),
			// Notification state of a row of the block or of a document inside one of its branches,
			// and whether a write on it is still on the wire.
			notifyOf: (entityType, entityId) => store.queries.favoriteNotify(entityType, entityId),
			isNotifyPending: (entityType, entityId) => store.queries.isFavoriteNotifyPending(entityType, entityId),
			branchError: (entityType, entityId, scope) => store.queries.favoriteBranchError(entityType, entityId, scope)
		};
	}
	function createSidebarRootState({
		store,
		uiState,
		dragState,
		getRouteDocumentId,
		branchWindow = null
	}) {
		const documentsLoading = ui_vue3.computed(() => {
			if (!store.state.selectedCollectionId.value) {
				return false;
			}
			return store.queries.isLoadingChildren(store.state.selectedCollectionId.value, null);
		});
		const hasManageableCollection = ui_vue3.computed(() => {
			const items = store.state.collections.value;
			if (!Array.isArray(items)) {
				return false;
			}
			return items.some(collection => Boolean(collection?.canEditCollection));
		});
		const permissions = ui_vue3.computed(() => ({
			...store.state.globalPermissions,
			hasManageableCollection: hasManageableCollection.value
		}));
		return {
			favorites: createFavoritesState(store, dragState),
			get collections() {
				return store.state.collections.value;
			},
			get collectionsLoading() {
				return store.state.collectionsLoading.value;
			},
			get collectionsHasNextPage() {
				return store.state.collectionsHasNextPage.value;
			},
			get permissions() {
				return permissions.value;
			},
			get documentsLoading() {
				return documentsLoading.value;
			},
			get selectedCollectionId() {
				return store.state.selectedCollectionId.value;
			},
			get selectedOrigin() {
				return store.state.selectedOrigin.value;
			},
			// The same row can appear in several sections; only the one the selection was made in gets the id.
			selectedDocIdIn: place => store.state.selectedOrigin.value === place ? store.state.selectedDocId.value : null,
			selectedCollectionIdIn: place => store.state.selectedOrigin.value === place ? store.state.selectedCollectionId.value : null,
			get selectedDocId() {
				return getRouteDocumentId() || store.state.selectedDocId.value;
			},
			get selectedSharedView() {
				return store.state.selectedSharedView.value;
			},
			get selectedArchiveView() {
				return store.state.selectedArchiveView.value;
			},
			get selectedRecycleBinView() {
				return store.state.selectedRecycleBinView.value;
			},
			get collectionsSectionExpanded() {
				return uiState.collectionsSectionExpanded;
			},
			get sharedSectionExpanded() {
				return store.state.sharedSectionExpanded.value;
			},
			get sharedLoading() {
				return store.state.sharedLoading.value;
			},
			get sharedHydrated() {
				return store.state.sharedHydrated.value;
			},
			// A push changed the section and its list was not read again: a collapsed section is read only once opened.
			get sharedStale() {
				return store.state.sharedStale.value;
			},
			get sharedHasNextPage() {
				return store.state.sharedHasNextPage.value;
			},
			get sharedCursor() {
				return store.state.sharedCursor.value;
			},
			// Flat top level: the bases of these documents are not accessible, so they are not drawn.
			get sharedDocuments() {
				return store.state.sharedRootDocs.value;
			},
			// New top-level rows with their cap: reaching the cap means "N+".
			get sharedUnreadCount() {
				return store.state.sharedUnreadCount.value;
			},
			get sharedUnreadCountCap() {
				return store.state.sharedUnreadCountCap.value;
			},
			// Whether the server tells new articles at all: a number of the first page, a flagged row or a push.
			get sharedUnreadKnown() {
				return store.state.sharedUnreadKnown.value;
			},
			get sharedCount() {
				return store.state.sharedCount.value;
			},
			get sharedCountKnown() {
				return store.state.sharedCountKnown.value;
			},
			get sidebarWidth() {
				return uiState.sidebarWidth;
			},
			get sidebarCollapsed() {
				return uiState.sidebarCollapsed;
			},
			get isMobile() {
				return Boolean(uiState.isMobile);
			},
			get notificationsEnabled() {
				return Boolean(uiState.notificationsEnabled);
			},
			// Off for a portal administrator: he sees every base in full, so the section has nothing to add.
			get sharedTreeEnabled() {
				return Boolean(uiState.sharedTreeEnabled);
			},
			get treeBranchesRenameEnabled() {
				return Boolean(uiState.treeBranchesRenameEnabled);
			},
			get motionSuspended() {
				return uiState.motionSuspended === true;
			},
			// Which branches stand as stubs while out of sight (BranchWindow); null with the feature off.
			branchWindow,
			get sidebarEffectiveWidth() {
				return uiState.sidebarCollapsed ? SIDEBAR_COLLAPSED_WIDTH : uiState.sidebarWidth;
			},
			get aiChatOpen() {
				return Boolean(uiState.aiChatOpen);
			},
			expandedDocs: store.state.expandedDocs,
			get currentRootDocs() {
				return store.state.currentRootDocs.value;
			},
			get docDragItem() {
				return dragState.docItem;
			},
			get docDropTarget() {
				return dragState.docTarget;
			},
			get collectionDragItem() {
				return dragState.collectionItem;
			},
			get collectionDropTarget() {
				return dragState.collectionTarget;
			},
			get fileDragItem() {
				return dragState.fileDragItem;
			},
			get fileDropTarget() {
				return dragState.fileDropTarget;
			},
			get renamingDocId() {
				return uiState.renamingDocId;
			},
			get renamingRowKey() {
				return uiState.renamingRowKey;
			},
			get renamingCollectionId() {
				return uiState.renamingCollectionId;
			},
			getChildren: store.queries.getChildren,
			isLoadingChildren: store.queries.isLoadingChildren,
			hasNextChildren: store.queries.hasNextChildren,
			getRootDocs: collectionId => store.queries.getChildren(collectionId, null),
			isRootLoading: collectionId => store.queries.isLoadingChildren(collectionId, null),
			hasRootNextPage: collectionId => store.queries.hasNextChildren(collectionId, null),
			getSharedChildren: store.queries.getSharedChildren,
			isSharedChildrenLoading: store.queries.isSharedChildrenLoading,
			hasNextSharedChildren: store.queries.hasNextSharedChildren
		};
	}

	let dialogCount = 0;

	// The dialog of the platform leaves the window and its cross without a name: the window is named by its
	// title, the cross by a phrase of its own.
	function nameDialog(content) {
		const container = content.closest('.popup-window');
		const title = container?.querySelector('.ui-system-dialog__header-left > :first-child');
		if (title) {
			dialogCount += 1;
			title.id = title.id || `note-sidebar-confirm-${dialogCount}-title`;
			container.setAttribute('aria-labelledby', title.id);
		}
		const close = container?.querySelector('.ui-system-dialog__header-close-btn');
		if (close) {
			close.setAttribute('type', 'button');
			close.setAttribute('aria-label', main_core.Loc.getMessage('NOTE_SIDEBAR_MOVE_DIALOG_CLOSE_ARIA') || '');
		}
	}
	class DialogService {
		#sheetPort;
		#openDialogs = new Set();
		#sheetQuestions = 0;

		// With a port of native sheets the archive and delete confirms open as a sheet of the shell.
		constructor({
			sheetPort = null
		} = {}) {
			this.#sheetPort = sheetPort;
		}
		confirm(message, title = '', confirmText = '',
		// `plainMessage` - the message as text for the native sheet when the web one carries escaped names.
		{
			destructive = false,
			plainMessage = null
		} = {}) {
			if (this.#isNative()) {
				return this.#confirmInSheet({
					message: plainMessage ?? message,
					title,
					confirmText
				}, destructive).then(({
					confirmed
				}) => confirmed);
			}
			return new Promise(resolve => {
				let isResolved = false;
				const finish = value => {
					if (isResolved) {
						return;
					}
					isResolved = true;
					resolve(value);
				};
				const content = main_core.Tag.render`
				<div class="note-sidebar-confirm-content">
					${String(message || '')}
				</div>
			`;
				const dialog = new ui_system_dialog.Dialog({
					title,
					content,
					width: 420,
					hasOverlay: true,
					overlay: true,
					centerButtons: [new ui_buttons.Button({
						text: String(main_core.Loc.getMessage('NOTE_SIDEBAR_CANCEL') || 'Cancel'),
						size: ui_buttons.ButtonSize.LARGE,
						style: ui_buttons.AirButtonStyle.FILLED,
						useAirDesign: true,
						dataset: {
							testid: 'note-dialog-cancel'
						},
						onclick: () => {
							finish(false);
							dialog.hide();
						}
					}), new ui_buttons.Button({
						text: String(confirmText || title || main_core.Loc.getMessage('NOTE_SIDEBAR_DELETE') || 'OK'),
						size: ui_buttons.ButtonSize.LARGE,
						style: ui_buttons.AirButtonStyle.PLAIN,
						useAirDesign: true,
						dataset: {
							testid: 'note-dialog-confirm'
						},
						onclick: () => {
							finish(true);
							dialog.hide();
						}
					})],
					events: {
						onShow: () => nameDialog(content),
						onHide: () => {
							this.#openDialogs.delete(dialog);
							finish(false);
						}
					}
				});
				note_ui_themeContext.NoteThemeContext.themeDialog(dialog, content);
				this.#openDialogs.add(dialog);
				dialog.show();
			});
		}

		// Same layout as confirm(), plus an optional "with nested" checkbox. Resolves with
		// { confirmed, withNested }. When offerNested is false the checkbox is hidden and
		// withNested defaults to true (the backend cascades by default anyway).
		confirmDelete(options) {
			return this.#isNative() ? this.#confirmInSheet(options, true) : this.#confirmWithNested(options);
		}

		// Archive counterpart of confirmDelete — same checkbox mechanics, no destructive styling
		// (archiving isn't destructive). Resolves with { confirmed, withNested }.
		confirmArchive(options) {
			return this.#isNative() ? this.#confirmInSheet(options, false) : this.#confirmWithNested(options);
		}
		#isNative() {
			return this.#sheetPort?.isNative() === true;
		}

		// Only the confirm item counts as consent; a closed sheet or any other answer is a refusal.
		#confirmInSheet({
			message = '',
			title = '',
			confirmText = '',
			offerNested = false,
			nestedLabel = '',
			nestedDefault = true
		}, destructive) {
			const toggle = offerNested ? {
				label: String(nestedLabel || ''),
				value: Boolean(nestedDefault)
			} : null;
			this.#sheetQuestions++;
			return this.#sheetPort.open({
				kind: 'confirm',
				title: String(title || ''),
				confirm: {
					message: String(message || ''),
					toggle,
					confirmLabel: String(confirmText || title || main_core.Loc.getMessage('NOTE_SIDEBAR_DELETE') || 'OK'),
					destructive
				}
			}).finally(() => {
				this.#sheetQuestions--;
			}).then(choice => {
				if (choice?.itemId !== 'confirm') {
					return {
						confirmed: false,
						withNested: true
					};
				}
				return {
					confirmed: true,
					withNested: toggle ? Boolean(choice.value) : true
				};
			});
		}
		#confirmWithNested({
			message = '',
			title = '',
			confirmText = '',
			offerNested = false,
			nestedLabel = '',
			nestedDefault = true
		}) {
			return new Promise(resolve => {
				let isResolved = false;
				let checkbox = null;
				const finish = confirmed => {
					if (isResolved) {
						return;
					}
					isResolved = true;
					const withNested = offerNested ? Boolean(checkbox?.checked) : true;
					resolve({
						confirmed,
						withNested
					});
				};
				const content = main_core.Tag.render`
				<div class="note-sidebar-confirm-content">
					${String(message || '')}
				</div>
			`;
				if (offerNested) {
					checkbox = main_core.Tag.render`<input type="checkbox" class="note-sidebar-confirm-checkbox-input" />`;
					checkbox.checked = Boolean(nestedDefault);
					const nestedRow = main_core.Tag.render`
					<label class="note-sidebar-confirm-checkbox">
						${checkbox}
						<span>${String(nestedLabel || '')}</span>
					</label>
				`;
					content.appendChild(nestedRow);
				}
				const dialog = new ui_system_dialog.Dialog({
					title,
					content,
					width: 420,
					hasOverlay: true,
					overlay: true,
					centerButtons: [new ui_buttons.Button({
						text: String(main_core.Loc.getMessage('NOTE_SIDEBAR_CANCEL') || 'Cancel'),
						size: ui_buttons.ButtonSize.LARGE,
						style: ui_buttons.AirButtonStyle.FILLED,
						useAirDesign: true,
						dataset: {
							testid: 'note-dialog-cancel'
						},
						onclick: () => {
							finish(false);
							dialog.hide();
						}
					}), new ui_buttons.Button({
						text: String(confirmText || title || main_core.Loc.getMessage('NOTE_SIDEBAR_DELETE') || 'OK'),
						size: ui_buttons.ButtonSize.LARGE,
						style: ui_buttons.AirButtonStyle.PLAIN,
						useAirDesign: true,
						dataset: {
							testid: 'note-dialog-confirm'
						},
						onclick: () => {
							finish(true);
							dialog.hide();
						}
					})],
					events: {
						onShow: () => nameDialog(content),
						onHide: () => {
							this.#openDialogs.delete(dialog);
							finish(false);
						}
					}
				});
				note_ui_themeContext.NoteThemeContext.themeDialog(dialog, content);
				this.#openDialogs.add(dialog);
				dialog.show();
			});
		}

		// The questions still open, answered as refusals: a page that goes away takes its questions with it.
		close() {
			[...this.#openDialogs].forEach(dialog => dialog.hide());
			this.#openDialogs.clear();
			if (this.#sheetQuestions > 0) {
				this.#sheetPort.close();
			}
		}
		requestText({
			title = '',
			value = ''
		}) {
			return new Promise(resolve => {
				const input = document.createElement('input');
				input.className = 'ui-ctl-element';
				input.value = value;
				ui_dialogs_messagebox.MessageBox.show({
					title,
					message: input,
					modal: true,
					buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
					popupOptions: {
						designSystemContext: note_ui_themeContext.NoteThemeContext.getDesignSystemContext()
					},
					onOk: messageBox => {
						const nextValue = String(input.value || '').trim();
						messageBox.close();
						resolve(nextValue || null);
					},
					onCancel: messageBox => {
						messageBox.close();
						resolve(null);
					}
				});
				setTimeout(() => {
					input.focus();
				}, 0);
			});
		}
	}

	let toggleCount = 0;

	// "With nested articles" of the "Move article" window: whether what lies under the moved articles goes
	// along. Unticked, it says what becomes of the nested articles instead.
	const MoveNestedToggle = {
		name: 'MoveNestedToggle',
		components: {
			UiCheckbox: ui_system_checkbox.Vue.Checkbox
		},
		props: {
			checked: {
				type: Boolean,
				required: true
			},
			disabled: {
				type: Boolean,
				default: false
			},
			label: {
				type: String,
				required: true
			},
			keepsChildren: {
				type: String,
				required: true
			}
		},
		emits: ['update:checked'],
		data() {
			toggleCount += 1;
			return {
				inputId: `note-move-dialog-nested-${toggleCount}`,
				noteId: `note-move-dialog-nested-note-${toggleCount}`
			};
		},
		template: `
		<div class="note-move-dialog__nested" data-testid="note-move-dialog-nested">
			<div class="note-move-dialog__nested-row">
				<UiCheckbox
					:id="inputId"
					:model-value="checked"
					:disabled="disabled"
					:aria-describedby="checked ? null : noteId"
					data-testid="note-move-dialog-nested-input"
					@update:model-value="$emit('update:checked', $event)"
				/>
				<label :for="inputId" class="note-move-dialog__nested-label">{{ label }}</label>
			</div>
			<p
				v-if="!checked"
				:id="noteId"
				class="note-move-dialog__nested-note"
				data-testid="note-move-dialog-nested-note"
			>{{ keepsChildren }}</p>
		</div>
	`
	};

	const ROOT = 'root';
	// The next page of a level is asked for a little before its sentinel scrolls into view.
	const SENTINEL_MARGIN = '0px 0px 120px 0px';
	// The title of the item with the focus is in view across when it starts no closer to the right edge than
	// this; else the tree is panned to it, the chevron before it in view too.
	const TITLE_ROOM = 96;
	const TITLE_CONTEXT = 32;
	let treeCount = 0;
	function no() {
		return false;
	}
	function nothing() {}

	// A variable the rows answer to is written only when it changes: a write lays the rows out again. The window
	// is the only one to write them, so what it wrote last is what the element holds.
	const writtenVariables = new WeakMap();
	function writeVariable(element, name, value) {
		const written = writtenVariables.get(element) ?? new Map();
		if (written.get(name) !== value) {
			main_core.Dom.style(element, name, value);
			written.set(name, value);
			writtenVariables.set(element, written);
		}
	}

	// The tree of the "Move article" window: the root of the chosen base and its articles, drawn with the
	// rows of the sidebar in their `move-target` context. The rows read the tree of the window and tell it
	// what was pressed; the keys of the tree are the window's own.
	const MoveDocumentDialog = {
		name: 'MoveDocumentDialog',
		components: {
			TreeNode,
			SidebarLoader,
			Loader: note_ui_loader.Loader,
			MoveNestedToggle
		},
		props: {
			tree: {
				type: Object,
				required: true
			},
			// `error` of the last attempt to move, shown in the window; `submitting` while the move is on its way;
			// `collectionTitle` of the base the tree shows; `nested` - whether the "with nested articles" toggle
			// is shown and ticked.
			view: {
				type: Object,
				required: true
			},
			messages: {
				type: Object,
				required: true
			},
			setNested: {
				type: Function,
				default: null
			}
		},
		data() {
			treeCount += 1;
			return {
				focusedId: ROOT,
				currentPlaceId: `note-move-dialog-current-${treeCount}`,
				placeLabelId: `note-move-dialog-place-${treeCount}`
			};
		},
		computed: {
			model() {
				return this.tree;
			},
			state() {
				return this.tree.state;
			},
			hasCollection() {
				return this.state.collectionId !== null;
			},
			isOpening() {
				return this.state.opening === true;
			},
			rootChildren() {
				return this.model.childrenOf(null);
			},
			isRootSelected() {
				return this.state.selection !== null && this.state.selection.parentId === null;
			},
			selectedDocId() {
				return this.state.selection?.parentId ?? null;
			},
			focusedDocId() {
				return this.focusedId === ROOT ? null : this.focusedId;
			},
			// The root of the tree is the base itself; until its title is known it is named by the phrase.
			rootTitle() {
				return this.view.collectionTitle || this.messages.root;
			},
			isRootCurrent() {
				return this.model.isCurrentPlace(null);
			},
			rowMessages() {
				return {
					favoritesRetry: this.messages.retry
				};
			},
			// The parts of the tree that change what is on screen: the rows to observe and the item to keep.
			renderKey() {
				return JSON.stringify([this.state.collectionId, this.state.opening, this.state.chain, this.state.expanded, Object.entries(this.state.branches).map(([key, branch]) => [key, branch.status, branch.items.length])]);
			}
		},
		watch: {
			renderKey: {
				handler() {
					this.observeSentinels();
					this.keepFocusedItem();
					this.publishLayout();
				},
				flush: 'post'
			},
			// A base opened anew, or the chain of the article arrived: the item to land on is the chosen place.
			'state.collectionId': function () {
				this.focusSelection();
			},
			'state.chain': function (value) {
				if (value !== 'loading') {
					this.focusSelection();
				}
			},
			// The tree comes on screen whole: the focus asked for while it was hidden lands on the chosen place,
			// unless the person has put it on a control meanwhile. The window itself holds it until then: its
			// focus trap puts it on the container once shown. The control the window was opened from is no
			// such place: the menu it was opened from gives the focus back to it as it goes, and without the
			// focus trap of the portal nothing takes it from there.
			'state.opening': function (value) {
				if (value) {
					return;
				}
				const pending = this.pendingFocus;
				this.pendingFocus = null;
				const active = document.activeElement;
				const untouched = pending !== null && (!active || !active.isConnected || active === pending.element || active === pending.opener || active.contains(this.$el));
				this.focusSelection({
					force: untouched
				});
			}
		},
		created() {
			// Asked while the tree was still hidden: the element that had the focus then, to know whether
			// the person has put it somewhere else meanwhile.
			this.pendingFocus = null;
		},
		mounted() {
			this.observer = new IntersectionObserver(this.onSentinels, {
				root: this.$refs.scroller,
				rootMargin: SENTINEL_MARGIN
			});
			this.focusSelection();
			this.observeSentinels();
			this.publishLayout();
			if (main_core.Type.isFunction(window.ResizeObserver)) {
				this.resizeObserver = new ResizeObserver(() => this.publishLayout());
				this.resizeObserver.observe(this.$refs.scroller);
			}
		},
		beforeUnmount() {
			this.observer?.disconnect();
			this.observer = null;
			this.resizeObserver?.disconnect();
			this.resizeObserver = null;
		},
		methods: {
			no,
			nothing,
			getChildren(collectionId, parentId) {
				return this.model.childrenOf(parentId);
			},
			isLoadingChildren(collectionId, parentId) {
				return this.model.isLoading(parentId);
			},
			hasNextChildren(collectionId, parentId) {
				return this.model.hasNext(parentId);
			},
			branchErrorOf(doc) {
				return this.model.branchError(doc.id) ? this.messages.branchError : null;
			},
			isTargetDisabled(doc) {
				return !this.model.isSelectable(doc.id);
			},
			// The place the article stands in is told as such to a screen reader.
			descriptionOf(doc) {
				return this.model.isCurrentPlace(doc.id) ? this.currentPlaceId : null;
			},
			// The place a move is on its way to stays chosen until the answer.
			select(id) {
				if (!this.view.submitting) {
					this.model.select(id);
				}
			},
			onSelect(doc) {
				this.focusedId = Number(doc.id);
				this.select(doc.id);
			},
			onSelectRoot() {
				this.focusedId = ROOT;
				this.select(null);
			},
			onToggle(doc) {
				// The item that had the focus may be inside the branch that closes. A pressed chevron may take the
				// focus itself, and it takes no keys: the focus goes to its item.
				const id = Number(doc.id);
				const hadFocus = this.$refs.tree?.contains(document.activeElement) === true;
				this.focusedId = id;
				this.model.toggle(doc);
				if (hadFocus) {
					this.$nextTick(() => {
						this.itemOf(id)?.focus();
					});
				}
			},
			onNestedChange(checked) {
				this.setNested?.(checked);
			},
			onRetry(doc) {
				this.model.retry(doc === null ? null : doc.id);
			},
			// The width of the tree on screen, as the sidebar publishes it for its own areas: the highlight of a row
			// and the end of a title answer to it, so they stay in view while the tree is panned. The tree itself is
			// as wide as its deepest row needs and no wider: a title that grows as the tree is panned does not
			// widen it.
			publishLayout() {
				const scroller = this.$refs.scroller;
				if (!(scroller instanceof HTMLElement)) {
					return;
				}

				// Everything is read before anything is written: a write between two reads would lay the window out
				// once more.
				const style = getComputedStyle(scroller);
				const padding = (Number.parseFloat(style.paddingLeft) || 0) + (Number.parseFloat(style.paddingRight) || 0);
				const width = Math.floor(scroller.clientWidth - padding);
				if (width <= 0) {
					return;
				}
				let treeWidth = width;
				for (const row of scroller.querySelectorAll('.tree-row')) {
					treeWidth = Math.max(treeWidth, Math.ceil(Number.parseFloat(getComputedStyle(row).minWidth) || 0));
				}
				const pan = Math.round(scroller.scrollLeft);
				writeVariable(scroller, '--kb-vw', `${width}px`);
				writeVariable(scroller, '--note-move-tree-width', `${treeWidth}px`);
				writeVariable(scroller, '--note-move-tree-pan', `${pan}px`);
			},
			// How far the tree is panned: a title reaches the right edge of what is on screen. A scroll up or down
			// leaves the pan as it was, and the titles are not laid out again for it.
			publishPan() {
				const scroller = this.$refs.scroller;
				if (scroller instanceof HTMLElement) {
					writeVariable(scroller, '--note-move-tree-pan', `${Math.round(scroller.scrollLeft)}px`);
				}
			},
			// Every sentinel is observed anew after a change: one that stays in view after its page arrived
			// would otherwise never be reported again.
			observeSentinels() {
				if (!this.observer) {
					return;
				}
				this.observer.disconnect();
				for (const sentinel of this.$el.querySelectorAll('.js-doc-load-more-sentinel')) {
					this.observer.observe(sentinel);
				}
			},
			onSentinels(entries) {
				for (const entry of entries) {
					if (entry.isIntersecting) {
						const parentId = entry.target.dataset.parentId;
						this.model.loadMore(parentId ? Number(parentId) : null);
					}
				}
			},
			items() {
				return [...(this.$refs.tree?.querySelectorAll('li[role="treeitem"]') ?? [])];
			},
			idOf(item) {
				if (item.hasAttribute('data-move-root')) {
					return ROOT;
				}
				return Number(item.querySelector(':scope > .tree-row')?.dataset.docId);
			},
			itemOf(id) {
				return this.items().find(item => this.idOf(item) === id) ?? null;
			},
			focusItem(item) {
				if (!item) {
					return;
				}
				this.focusedId = this.idOf(item);
				this.putFocus(item);
			},
			// The item holds its whole branch: the row of it is what has to be in view, the start of its title too.
			putFocus(item) {
				item.focus({
					preventScroll: true
				});
				item.querySelector(':scope > .tree-row')?.scrollIntoView?.({
					block: 'nearest'
				});
				this.revealTitle(item);
			},
			// A deep item starts past the right edge of a narrow window: the tree is panned to the start of its
			// title. The titles follow the pan as they always do.
			revealTitle(item) {
				const scroller = this.$refs.scroller;
				const title = item.querySelector(':scope > .tree-row .tree-title');
				if (!(scroller instanceof HTMLElement) || !(title instanceof HTMLElement)) {
					return;
				}
				const left = scroller.scrollLeft;
				const start = title.getBoundingClientRect().left - scroller.getBoundingClientRect().left - scroller.clientLeft + left;
				const room = Math.min(TITLE_ROOM, scroller.clientWidth / 2);
				if (start >= left && start <= left + scroller.clientWidth - room) {
					return;
				}
				scroller.scrollLeft = Math.max(0, Math.round(start - TITLE_CONTEXT));
			},
			// `force` puts the focus there even from outside the tree: the window gives back a focus it lost.
			focusSelection({
				force = false
			} = {}) {
				const hadFocus = force || this.$refs.tree?.contains(document.activeElement) === true;
				this.focusedId = this.selectedDocId ?? ROOT;
				this.$nextTick(() => {
					const item = this.itemOf(this.focusedId);
					item?.querySelector(':scope > .tree-row')?.scrollIntoView?.({
						block: 'nearest'
					});
					if (hadFocus && item) {
						this.putFocus(item);
					}
				});
			},
			// Wherever the item with the focus went (a branch read anew, another base), the tree keeps one
			// item the Tab key lands on.
			keepFocusedItem() {
				if (this.hasCollection && !this.isOpening && this.itemOf(this.focusedId) === null) {
					this.focusedId = ROOT;
				}
			},
			onFocusIn(event) {
				const item = event.target.closest?.('li[role="treeitem"]');
				if (item && item === event.target) {
					this.focusedId = this.idOf(item);
				}
			},
			// The window may be shown before the tree has drawn the base it opened: the focus lands once it has.
			// `opener` is the control the window was opened from.
			focus(opener = null) {
				if (this.isOpening) {
					this.pendingFocus = {
						element: document.activeElement,
						opener
					};
					return;
				}
				this.$nextTick(() => {
					const item = this.itemOf(this.focusedId);
					if (item) {
						this.putFocus(item);
					}
				});
			},
			onKeydown(event) {
				const item = event.target;
				if (!item.matches?.('li[role="treeitem"]') || event.altKey || event.ctrlKey || event.metaKey) {
					return;
				}
				const handled = this.handleKey(event.key, item);
				if (handled) {
					event.preventDefault();
					event.stopPropagation();
				}
			},
			handleKey(key, item) {
				const items = this.items();
				const index = items.indexOf(item);
				const moves = {
					ArrowDown: () => items[index + 1],
					ArrowUp: () => items[index - 1],
					Home: () => items[0],
					End: () => items[items.length - 1]
				};
				if (moves[key]) {
					this.focusItem(moves[key]() ?? null);
					return true;
				}
				switch (key) {
					case 'ArrowRight':
						this.expandOrEnter(items, index);
						return true;
					case 'ArrowLeft':
						this.collapseOrLeave(items, index);
						return true;
					case 'Enter':
					case ' ':
						this.choose(item);
						return true;
					default:
						return false;
				}
			},
			// A closed branch opens; an open one is stepped into.
			expandOrEnter(items, index) {
				const item = items[index];
				const expanded = item.getAttribute('aria-expanded');
				if (expanded === 'false') {
					this.model.toggle(this.idOf(item));
					return;
				}
				const next = items[index + 1];
				if (expanded === 'true' && next && this.levelOf(next) === this.levelOf(item) + 1) {
					this.focusItem(next);
				}
			},
			// An open branch closes; anything else steps up to its parent. The root of the base stays open.
			collapseOrLeave(items, index) {
				const item = items[index];
				const id = this.idOf(item);
				if (item.getAttribute('aria-expanded') === 'true' && id !== ROOT) {
					this.model.toggle(id);
					return;
				}
				this.focusItem(this.parentItemOf(items, index));
			},
			choose(item) {
				if (item.getAttribute('aria-disabled') === 'true') {
					return;
				}
				const id = this.idOf(item);
				this.select(id === ROOT ? null : id);
			},
			levelOf(item) {
				return Number(item.getAttribute('aria-level'));
			},
			parentItemOf(items, index) {
				const level = this.levelOf(items[index]);
				for (let i = index - 1; i >= 0; i--) {
					if (this.levelOf(items[i]) < level) {
						return items[i];
					}
				}
				return null;
			}
		},
		template: `
		<div class="note-move-dialog__body">
			<div
				v-if="view.error"
				class="note-move-dialog__error"
				role="alert"
				data-testid="note-move-dialog-error"
			>{{ view.error }}</div>
			<span :id="currentPlaceId" hidden>{{ messages.currentPlace }}</span>
			<div :id="placeLabelId" class="note-move-dialog__label">{{ messages.placeLabel }}</div>
			<div
				ref="scroller"
				class="note-move-dialog__tree"
				:aria-busy="isOpening ? 'true' : null"
				@scroll.passive="publishPan"
			>
				<div
					v-if="isOpening"
					class="note-move-dialog__loader"
					data-testid="note-move-dialog-loader"
				>
					<Loader />
				</div>
				<ul
					v-else-if="hasCollection"
					ref="tree"
					class="tree-branch"
					role="tree"
					:aria-labelledby="placeLabelId"
					data-testid="note-move-dialog-tree"
					@keydown="onKeydown"
					@focusin="onFocusIn"
				>
					<li
						class="is-move-target"
						role="treeitem"
						aria-level="1"
						aria-expanded="true"
						:aria-label="rootTitle"
						:aria-selected="String(isRootSelected)"
						:aria-describedby="isRootCurrent ? currentPlaceId : null"
						:tabindex="focusedId === 'root' ? 0 : -1"
						data-move-root
					>
						<div
							class="tree-row is-move-target"
							:class="{ 'is-active': isRootSelected }"
							style="--indent: 12px"
							data-testid="note-move-dialog-root"
							@click="onSelectRoot"
						>
							<span class="tree-row__pill" aria-hidden="true">
								<span class="tree-row__pill-fill"></span>
							</span>
							<span class="tree-item tree-button" :title="rootTitle">
								<span class="tree-row__indent" aria-hidden="true"></span>
								<span class="tree-disclosure-spacer note-move-dialog__root-glyph" aria-hidden="true">
									<span class="collection-row__icon note-collection-glyph"></span>
								</span>
								<span class="tree-title">{{ rootTitle }}</span>
							</span>
						</div>
						<ul class="tree-branch tree-children" role="group">
							<TreeNode
								v-for="doc in rootChildren"
								:key="doc.id"
								:doc="doc"
								:level="1"
								:selected-doc-id="selectedDocId"
								:expanded-docs="state.expanded"
								:get-children="getChildren"
								:is-loading-children="isLoadingChildren"
								:has-next-children="hasNextChildren"
								:can-edit-document="no"
								:can-manage-document="no"
								:is-document-favorite="no"
								:toggle-document-favorite="nothing"
								:branch-error-of="branchErrorOf"
								:messages="rowMessages"
								tree-namespace="move-target"
								row-context="move-target"
								:is-target-disabled="isTargetDisabled"
								:target-description-of="descriptionOf"
								:focused-doc-id="focusedDocId"
								@toggle="onToggle"
								@select="onSelect"
								@retry-branch="onRetry"
							/>
							<li v-if="model.isLoading(null)" class="sidebar-muted" role="none">
								<SidebarLoader :level="1" />
							</li>
							<li
								v-if="model.branchError(null)"
								class="sidebar-muted sidebar-muted--flow favorites-empty note-move-dialog__root-error"
								role="none"
							>
								{{ messages.branchError }}
								<button type="button" class="favorites-retry" @click="onRetry(null)">
									{{ messages.retry }}
								</button>
							</li>
							<li
								v-if="model.hasNext(null)"
								class="doc-load-more-sentinel js-doc-load-more-sentinel"
								data-parent-id=""
								role="none"
								aria-hidden="true"
							/>
						</ul>
					</li>
				</ul>
			</div>
			<MoveNestedToggle
				v-if="view.nested.shown"
				:checked="view.nested.checked"
				:disabled="view.submitting"
				:label="messages.withNested"
				:keeps-children="messages.keepsChildren"
				@update:checked="onNestedChange"
			/>
		</div>
	`
	};

	const ROOT_KEY$1 = 'root';
	function toId$1(value) {
		if (value === null || value === undefined || value === '') {
			return null;
		}
		const id = Number(value);
		return Number.isInteger(id) && id > 0 ? id : null;
	}
	function keyOf$1(parentId) {
		return parentId === null ? ROOT_KEY$1 : String(parentId);
	}

	// The places the "Move article" window offers: a base, its root and its articles read a page per level.
	// The window draws it with the rows of the sidebar, but the data is its own - the branches of the sidebar
	// hold other cursors and other answers, and are never borrowed. Every answer belongs to the base it was
	// asked in: once another base is opened, whatever was on its way for the previous one is dropped.
	class MoveTargetTree {
		#loadBranch;
		#documents;
		// The articles being moved and the rows the rule of the caller leaves out: none of them is a place, and
		// none of them opens, so nothing nested in them is ever on screen.
		#excluded;
		#excludeRow;
		// The place all the articles share, when the caller knows it better than the articles do.
		#place;
		#locate;
		#generation = 0;
		#requests = 0;
		// The levels the opening waits for.
		#awaited = new Set();

		// One article (`document`) or many (`documents`). `locate` tells where the one article stands as the
		// page knows it now, if it knows: the sidebar may see it moved while the window is open. `excludeRow`
		// leaves out more rows than the articles themselves; `place` is where all of them stand.
		constructor({
			loadBranch,
			document = null,
			documents = null,
			excludeRow = null,
			place = null,
			locate = null
		}) {
			this.#loadBranch = loadBranch;
			this.#locate = main_core.Type.isFunction(locate) ? locate : () => null;
			this.#excludeRow = main_core.Type.isFunction(excludeRow) ? excludeRow : () => false;
			this.#documents = (main_core.Type.isArray(documents) ? documents : [document]).map(item => ({
				id: toId$1(item?.id),
				collectionId: toId$1(item?.collectionId),
				parentId: toId$1(item?.parentId)
			}));
			this.#excluded = new Set(this.#documents.map(item => item.id).filter(id => id !== null));
			this.#place = main_core.Type.isPlainObject(place) ? {
				collectionId: toId$1(place.collectionId),
				parentId: toId$1(place.parentId)
			} : null;
			this.state = ui_vue3.reactive({
				collectionId: null,
				chain: 'ready',
				selection: null,
				expanded: {},
				branches: {},
				pinned: {},
				origin: null,
				opening: false
			});
		}

		// Opens a base on the place of the article: the chain of its ancestors (root first, the parent last)
		// is opened and its parent chosen. A chain still on its way closes the choice until it comes; one that
		// never comes leaves the root of the base with nothing chosen, and is not asked for again.
		open(collectionId, chain = null) {
			this.#reset(collectionId);
			this.state.origin = null;
			if (this.state.collectionId === null) {
				return;
			}
			this.state.opening = true;
			this.#load(null);
			if (main_core.Type.isArray(chain)) {
				this.#applyChain(chain);
				return;
			}
			if (!chain || !main_core.Type.isFunction(chain.then)) {
				return;
			}
			const generation = this.#generation;
			this.state.chain = 'loading';
			Promise.resolve(chain).then(links => {
				if (generation !== this.#generation) {
					return;
				}
				if (!main_core.Type.isArray(links)) {
					throw new TypeError('No chain of ancestors');
				}
				this.state.chain = 'ready';
				this.#applyChain(links);
			}).catch(() => {
				if (generation === this.#generation) {
					this.state.chain = 'failed';
					this.#settleOpening();
				}
			});
		}

		// Another base picked in the window: its root, nothing chosen in it yet.
		setCollection(collectionId) {
			if (toId$1(collectionId) === this.state.collectionId) {
				return;
			}
			this.#reset(collectionId);
			if (this.state.collectionId !== null) {
				this.#load(null);
			}
		}
		toggle(doc) {
			const id = toId$1(main_core.Type.isObject(doc) ? doc.id : doc);
			if (id === null || !this.isSelectable(id)) {
				return;
			}
			if (this.state.expanded[id]) {
				delete this.state.expanded[id];
				return;
			}
			this.state.expanded[id] = true;
			if (!this.state.branches[keyOf$1(id)]) {
				this.#load(id);
			}
		}
		loadMore(parentId) {
			const id = toId$1(parentId);
			const branch = this.state.branches[keyOf$1(id)];
			if (branch?.status !== 'loaded' || branch.nextCursor === null) {
				return;
			}
			this.#load(id, branch.nextCursor);
		}

		// A failed page is asked for again; a level that was read is read anew from its first page.
		retry(parentId) {
			const id = toId$1(parentId);
			const branch = this.state.branches[keyOf$1(id)];
			if (this.state.collectionId === null || branch?.status === 'loading') {
				return;
			}
			this.#load(id, branch?.status === 'error' ? branch.cursor : null);
		}
		select(parentId) {
			if (this.state.chain === 'loading' || this.state.collectionId === null) {
				return false;
			}
			const id = toId$1(parentId);
			if (id !== null && !this.isSelectable(id)) {
				return false;
			}
			this.state.selection = {
				parentId: id
			};
			return true;
		}

		// The article itself is no place for it, and neither is anything nested in it: the row of the article
		// never opens, so nothing nested in it is ever on screen. The same goes for every row left out.
		isSelectable(id) {
			return !this.#excluded.has(toId$1(id));
		}
		canSubmit(place = null) {
			const selection = this.state.selection;
			if (this.state.chain === 'loading' || this.state.collectionId === null || selection === null) {
				return false;
			}
			const current = this.currentPlace(place);
			return current === null || current.collectionId !== this.state.collectionId || current.parentId !== selection.parentId;
		}

		// The place of the article: the one given, else the one the page knows now, else the one of the chain the
		// choice was preselected by, and only without any of them the place the article was opened with. Many
		// articles have a place only when they all stand in one; null otherwise.
		currentPlace(place = null) {
			if (this.#documents.length !== 1) {
				return place ?? this.#place ?? this.#sharedPlace();
			}
			const current = place ?? this.#locate() ?? this.state.origin ?? this.#documents[0];
			return {
				collectionId: toId$1(current.collectionId),
				parentId: toId$1(current.parentId)
			};
		}
		isCurrentPlace(parentId) {
			const current = this.currentPlace();
			return this.state.collectionId !== null && current !== null && current.collectionId === this.state.collectionId && current.parentId === toId$1(parentId);
		}

		// Last among the children of the chosen parent: the server puts it there when no position is given.
		destination() {
			const selection = this.state.selection;
			if (selection === null || this.state.collectionId === null) {
				return null;
			}
			return {
				collectionId: this.state.collectionId,
				parentId: selection.parentId,
				placement: 'inside',
				targetId: selection.parentId,
				position: null
			};
		}

		// Forgets the chosen place, saying which level it stood in - the one to read again when the place is gone.
		// A gone place that was a link of the chain is unpinned too: the level read anew no longer brings it.
		dropSelection() {
			const selection = this.state.selection;
			this.state.selection = null;
			if (selection === null) {
				return null;
			}
			if (selection.parentId === null) {
				return {
					parentId: null
				};
			}
			const holder = this.#holderOf(selection.parentId);
			this.#forget(selection.parentId);
			return holder === undefined ? null : {
				parentId: holder
			};
		}

		// A link of the chain stands in its level from the start, after what was read there, until the page
		// that holds it arrives: then it is drawn in its own place, once.
		childrenOf(parentId) {
			const key = keyOf$1(toId$1(parentId));
			const items = this.state.branches[key]?.items ?? [];
			const pinned = this.state.pinned[key] ?? [];
			if (pinned.length === 0) {
				return items;
			}
			const present = new Set(items.map(item => item.id));
			return [...items, ...pinned.filter(link => !present.has(link.id))];
		}
		isLoading(parentId) {
			return this.state.branches[keyOf$1(toId$1(parentId))]?.status === 'loading';
		}
		hasNext(parentId) {
			const branch = this.state.branches[keyOf$1(toId$1(parentId))];
			return branch?.status === 'loaded' && branch.nextCursor !== null;
		}
		branchError(parentId) {
			return this.state.branches[keyOf$1(toId$1(parentId))]?.status === 'error';
		}
		#sharedPlace() {
			const [first] = this.#documents;
			if (!first || first.collectionId === null) {
				return null;
			}
			const shared = this.#documents.every(item => {
				return item.collectionId === first.collectionId && item.parentId === first.parentId;
			});
			return shared ? {
				collectionId: first.collectionId,
				parentId: first.parentId
			} : null;
		}
		#reset(collectionId) {
			this.#generation += 1;
			this.#awaited = new Set();
			this.state.opening = false;
			this.state.collectionId = toId$1(collectionId);
			this.state.chain = 'ready';
			this.state.selection = null;
			this.state.expanded = {};
			this.state.branches = {};
			this.state.pinned = {};
		}
		#applyChain(links) {
			const collectionId = this.state.collectionId;
			let parentId = null;
			for (const link of links) {
				const id = toId$1(link?.id);
				if (id === null) {
					continue;
				}
				const key = keyOf$1(parentId);
				this.state.pinned[key] = [...(this.state.pinned[key] ?? []), {
					id,
					collectionId,
					parentId,
					title: String(link.title ?? ''),
					hasChildren: true
				}];
				this.state.expanded[id] = true;
				this.#load(id);
				parentId = id;
			}
			this.state.selection = {
				parentId
			};
			this.state.origin = {
				collectionId,
				parentId
			};
			this.#settleOpening();
		}

		// The opening is over once the chain is known (or never will be) and the root and every level of the
		// chain have answered, whether with a page or with an error.
		#settleOpening() {
			if (!this.state.opening || this.state.chain === 'loading') {
				return;
			}
			for (const key of this.#awaited) {
				if (this.state.branches[key]?.status === 'loading') {
					return;
				}
			}
			this.#awaited = new Set();
			this.state.opening = false;
		}
		#excludeRows(items) {
			for (const item of items) {
				if (this.#excludeRow(item)) {
					this.#excluded.add(item.id);
				}
			}
		}

		// Takes a gone place out of the chain and closes it, with the links the chain pinned below it.
		#forget(id) {
			const key = keyOf$1(id);
			const below = this.state.pinned[key] ?? [];
			for (const level of Object.keys(this.state.pinned)) {
				this.state.pinned[level] = this.state.pinned[level].filter(link => link.id !== id);
			}
			delete this.state.pinned[key];
			delete this.state.branches[key];
			delete this.state.expanded[id];
			for (const link of below) {
				this.#forget(link.id);
			}
		}
		#holderOf(id) {
			const keys = new Set([...Object.keys(this.state.branches), ...Object.keys(this.state.pinned)]);
			for (const key of keys) {
				const parentId = key === ROOT_KEY$1 ? null : Number(key);
				if (this.childrenOf(parentId).some(item => item.id === id)) {
					return parentId;
				}
			}
			return undefined;
		}
		#load(parentId, cursor = null) {
			const collectionId = this.state.collectionId;
			const generation = this.#generation;
			const key = keyOf$1(parentId);
			const previous = this.state.branches[key];
			this.#requests += 1;
			const request = this.#requests;
			if (this.state.opening) {
				this.#awaited.add(key);
			}
			this.state.branches[key] = {
				status: 'loading',
				items: cursor === null ? [] : previous?.items ?? [],
				nextCursor: null,
				cursor,
				request
			};
			const isCurrent = () => {
				return generation === this.#generation && this.state.branches[key]?.request === request;
			};
			let answer = null;
			try {
				answer = Promise.resolve(this.#loadBranch(collectionId, parentId, cursor));
			} catch (error) {
				answer = Promise.reject(error);
			}
			answer.then(page => {
				if (!isCurrent()) {
					return;
				}
				const branch = this.state.branches[key];
				branch.items = mergeItems(branch.items, page?.items, collectionId, parentId);
				this.#excludeRows(branch.items);
				branch.nextCursor = main_core.Type.isPlainObject(page?.nextCursor) ? page.nextCursor : null;
				branch.status = 'loaded';
				this.#settleOpening();
			}).catch(() => {
				if (isCurrent()) {
					this.state.branches[key].status = 'error';
					this.#settleOpening();
				}
			});
		}
	}
	function mergeItems(current, incoming, collectionId, parentId) {
		const merged = [...current];
		const present = new Set(current.map(item => item.id));
		for (const item of main_core.Type.isArray(incoming) ? incoming : []) {
			const id = toId$1(item?.id);
			if (id === null || present.has(id)) {
				continue;
			}
			present.add(id);
			merged.push({
				...item,
				id,
				collectionId,
				parentId
			});
		}
		return merged;
	}

	// The window is a layer of the page for the back press of the mobile application: back closes it, and
	// only the next one closes the drawer under it.
	const MOVE_DOCUMENT_DIALOG_LAYER = 'note-move-document-dialog';
	const ACCESS_ESCALATION = 'NOTE_MOVE_ACCESS_ESCALATION';
	// Refusals that mean the chosen place is gone or is no place: only these drop the choice and read its
	// level again.
	const TARGET_GONE_CODES = new Set(['DOCUMENT_TRASHED', 'NOTE_MOVE_TARGET_ARCHIVED', 'NOTE_MOVE_TARGET_NOT_FOUND', 'NOTE_INVALID_TARGET']);
	let windowCount = 0;

	// `dismissed`: the caller has nothing to move any more (its set is gone), and the window goes without a word.

	let current = null;
	function phrase(messages, key, code) {
		return String(messages?.[key] || main_core.Loc.getMessage(code) || '');
	}
	function toId(value) {
		const id = Number(value);
		return Number.isInteger(id) && id > 0 ? id : null;
	}
	function codesOf(error) {
		if (main_core.Type.isArray(error?.codes)) {
			return error.codes.map(String);
		}
		return main_core.Type.isStringFilled(error?.code) ? [error.code] : [];
	}
	function readPath(doc, api) {
		return Promise.resolve().then(() => api.getDocumentPath(doc.id)).then(path => {
			if (!path || !main_core.Type.isArray(path.ancestors)) {
				throw new Error('No path of the document');
			}
			return {
				ancestors: path.ancestors,
				collectionTitle: String(path.collectionTitle ?? '')
			};
		});
	}

	// The ancestors of the article, root first: from the branches the sidebar holds when they reach the root
	// of the base, else from the route of the article open on the page, else read from the server.
	function resolveChain(doc, store, route, api) {
		const known = store?.queries?.getAncestorChain?.(doc.id);
		if (known?.complete === true) {
			return known.ancestors;
		}
		if (route && toId(route.documentId) === toId(doc.id) && main_core.Type.isArray(route.ancestors)) {
			return route.ancestors;
		}
		return readPath(doc, api).then(path => path.ancestors);
	}
	function collectionTitleOf(doc, store, route) {
		const collection = store?.queries?.findCollection?.(doc.collectionId);
		return String(collection?.name || doc.collectionTitle || route?.collectionTitle || '');
	}
	function createButton(text, style, testid, onclick) {
		return new ui_buttons.Button({
			text,
			size: ui_buttons.ButtonSize.LARGE,
			style,
			useAirDesign: true,
			dataset: {
				testid: `note-move-dialog-${testid}`
			},
			onclick
		});
	}
	// One opening of the window, from the show to the one way out.
	class MoveDocumentWindow {
		#options;
		#messages;
		#many;
		#document = null;
		#sourceCollectionId;
		#resolve;
		#closed = false;
		#view;
		#tree;
		#picker = null;
		#pickerSlot;
		#countNode;
		#shown = false;
		#id;
		#submitButton;
		#app;
		#component;
		#dialog = null;
		#popup = null;
		#destination = null;
		// The moved article being shown in its new place in the sidebar: the focus waits for it.
		#revealing = null;
		// Who moves the focus while the focus waits: the person, or the platform putting a lost focus back by its
		// history (a row taken out of the page as the branch is read anew).
		#focusMoves = null;
		// Whether the window held the focus as it started hiding: whatever has the focus once it is gone (the
		// focus trap of the window gives it back to the opener) got it from the window, not from the person.
		#heldFocus = false;
		// A base picked while a move was on its way (the list of bases open over the window), followed once refused.
		#pickedWhileSubmitting = false;
		#stopButtonSync;
		constructor(options, resolve) {
			this.#options = options;
			this.#messages = options.messages ?? {};
			this.#resolve = resolve;
			this.#many = options.mode === 'many';
			const nested = this.#many ? options.nested ?? null : null;
			this.#view = ui_vue3.reactive({
				error: null,
				submitting: false,
				collectionTitle: '',
				nested: {
					shown: nested?.shown === true,
					checked: nested?.checked !== false
				}
			});
			const loadBranch = (collectionId, parentId, cursor) => this.#loadBranch(collectionId, parentId, cursor);
			if (this.#many) {
				this.#sourceCollectionId = toId(options.sourceCollectionId);
				this.#tree = new MoveTargetTree({
					documents: main_core.Type.isArray(options.documents) ? options.documents : [],
					excludeRow: options.excludeRow ?? null,
					place: options.place ?? null,
					loadBranch
				});
			} else {
				this.#document = {
					id: toId(options.doc.id),
					collectionId: toId(options.doc.collectionId),
					parentId: toId(options.doc.parentId)
				};
				this.#sourceCollectionId = this.#document.collectionId;
				this.#tree = new MoveTargetTree({
					document: this.#document,
					loadBranch,
					locate: () => this.#storedPlace()
				});
			}
			windowCount += 1;
			this.#id = `note-move-dialog-${windowCount}`;
		}
		open() {
			const {
				layers,
				store,
				collectionTitle = ''
			} = this.#options;
			const submitText = this.#options.submitText || main_core.Loc.getMessage('NOTE_SIDEBAR_MOVE_DIALOG_SUBMIT') || '';
			this.#submitButton = createButton(submitText, ui_buttons.AirButtonStyle.FILLED, 'submit', () => {
				this.#submit();
			});
			this.#submitButton.setDisabled(true);
			const cancelText = main_core.Loc.getMessage('NOTE_SIDEBAR_PICK_COLLECTION_CANCEL') || '';
			const cancelButton = createButton(cancelText, ui_buttons.AirButtonStyle.PLAIN, 'cancel', () => {
				this.close();
			});
			const mount = main_core.Tag.render`<div class="note-move-dialog__mount"></div>`;
			this.#pickerSlot = main_core.Tag.render`
			<div
				class="note-move-dialog__picker"
				role="group"
				aria-labelledby="${this.#id}-collection"
			></div>
		`;
			const hint = this.#options.hint || main_core.Loc.getMessage(this.#many ? 'NOTE_SIDEBAR_MOVE_DIALOG_HINT_MANY' : 'NOTE_SIDEBAR_MOVE_DIALOG_HINT') || '';
			this.#countNode = main_core.Tag.render`
			<p
				id="${this.#id}-count"
				class="note-move-dialog__count"
				data-testid="note-move-dialog-count"
				hidden
			></p>
		`;
			const content = main_core.Tag.render`
			<div class="note-move-dialog" data-testid="note-move-dialog">
				<p id="${this.#id}-hint" class="note-move-dialog__hint" data-testid="note-move-dialog-hint">
					${main_core.Text.encode(hint)}
				</p>
				${this.#countNode}
				<div class="note-move-dialog__field">
					<div id="${this.#id}-collection" class="note-move-dialog__label">
						${main_core.Text.encode(main_core.Loc.getMessage('NOTE_SIDEBAR_MOVE_DIALOG_COLLECTION_LABEL') || '')}
					</div>
					${this.#pickerSlot}
				</div>
				${mount}
			</div>
		`;
			this.#mountTree(mount);
			this.#showCount();
			const chain = this.#many ? null : this.#openSingle();
			if (this.#many) {
				const collection = store?.queries?.findCollection?.(this.#sourceCollectionId);
				this.#placePicker(String(collection?.name || collectionTitle || ''));
			} else {
				this.#offerNested();
			}
			const title = this.#options.title || main_core.Loc.getMessage(this.#many ? 'NOTE_SIDEBAR_MOVE_DIALOG_TITLE_MANY' : 'NOTE_SIDEBAR_MOVE_DIALOG_TITLE') || '';
			this.#dialog = new ui_system_dialog.Dialog({
				title,
				content,
				width: 520,
				hasOverlay: true,
				centerButtons: [this.#submitButton, cancelButton],
				events: {
					onShow: () => this.#nameWindow(content),
					onAfterShow: () => {
						this.#shown = true;
						this.#picker?.applyTheme();
						this.#component.focus(this.#options.opener ?? null);
					},
					onHide: () => this.#exit(),
					onAfterHide: () => {
						this.#app.unmount();
						this.#giveFocusBack();
					}
				}
			});
			note_ui_themeContext.NoteThemeContext.themeDialog(this.#dialog, content, {
				extraClass: 'note-move-document-dialog'
			});
			layers?.openLayer?.(MOVE_DOCUMENT_DIALOG_LAYER, () => this.close());
			main_core.Event.bind(document, 'keydown', this.#holdEscape, true);
			this.#tree.open(this.#sourceCollectionId, chain);
			this.#dialog.show();
		}

		// The title of a base the sidebar has not read comes with the path of the article, and so does the
		// chain: one read for both. Until it comes the picker waits, so as not to show an empty base.
		#openSingle() {
			const {
				doc,
				store,
				api,
				route = null
			} = this.#options;
			const title = collectionTitleOf(doc, store, route);
			if (title !== '') {
				this.#placePicker(title);
				return resolveChain(doc, store, route, api);
			}
			const path = readPath(doc, api);
			path.then(({
				collectionTitle
			}) => this.#placePicker(collectionTitle)).catch(() => this.#placePicker(''));
			return path.then(({
				ancestors
			}) => ancestors);
		}

		// "With nested articles" is offered for an article that holds any, ticked: the way a move has always
		// gone. Whether it holds any is asked of the server when neither the sidebar nor the page knows.
		#offerNested() {
			const {
				doc,
				store,
				api
			} = this.#options;
			const stored = store?.queries?.findLoadedDocument?.(this.#document.collectionId, this.#document.id) ?? null;
			const hasChildren = stored?.hasChildren ?? doc.hasChildren;
			if (hasChildren === true) {
				this.#view.nested.shown = true;
				return;
			}
			if (hasChildren === false) {
				return;
			}
			Promise.resolve().then(() => api.listDocumentsByParent(this.#document.collectionId, this.#document.id, {
				limit: 1,
				fallbackToTree: false
			})).then(page => {
				if (!this.#closed && main_core.Type.isArrayFilled(page?.items)) {
					this.#view.nested.shown = true;
				}
			}).catch(() => {});
		}

		// The volume is a line of its own: it never holds the window, and one that never comes is not shown.
		#showCount() {
			const {
				count = null
			} = this.#options;
			if (count === null || count === undefined) {
				return;
			}
			Promise.resolve(count).then(value => {
				const number = Number(value);
				if (this.#closed || !Number.isInteger(number) || number < 0) {
					return;
				}
				const text = main_core.Loc.getMessagePlural('NOTE_SIDEBAR_MOVE_DIALOG_COUNT', number, {
					'#COUNT#': number
				}) || '';
				this.#countNode.textContent = text;
				this.#countNode.hidden = text === '';
			}).catch(() => {});
		}
		close() {
			this.#dialog?.hide();
		}
		#loadBranch(collectionId, parentId, cursor) {
			return this.#options.api.listDocumentsByParent(collectionId, parentId, {
				cursor,
				fallbackToTree: false
			}).then(page => ({
				items: page?.items ?? [],
				nextCursor: page?.hasNextPage ? page.nextCursor ?? null : null
			}));
		}
		#placePicker(title) {
			if (this.#closed || this.#picker !== null) {
				return;
			}
			this.#view.collectionTitle = title;
			this.#picker = this.#createPicker(title);
			this.#pickerSlot.append(this.#picker.node);
			if (this.#shown) {
				this.#picker.applyTheme();
			}
		}

		// The window is named by its title, and its cross by a phrase of its own: the dialog of the platform
		// leaves both without a name.
		#nameWindow(content) {
			const container = content.closest('.popup-window');
			this.#popup = container;
			const title = container?.querySelector('.ui-system-dialog__header-left > :first-child');
			if (title) {
				title.id = `${this.#id}-title`;
				container.setAttribute('aria-labelledby', title.id);
				const described = this.#options.count === null || this.#options.count === undefined ? `${this.#id}-hint` : `${this.#id}-hint ${this.#id}-count`;
				container.setAttribute('aria-describedby', described);
			}
			const close = container?.querySelector('.ui-system-dialog__header-close-btn');
			if (close) {
				close.setAttribute('type', 'button');
				close.setAttribute('aria-label', main_core.Loc.getMessage('NOTE_SIDEBAR_MOVE_DIALOG_CLOSE_ARIA') || '');
			}
		}
		#createPicker(title) {
			const createSelector = this.#options.createSelector ?? note_ui_collectionPicker.createCollectionSelector;
			const picker = createSelector({
				placeholder: main_core.Loc.getMessage('NOTE_SIDEBAR_PICK_COLLECTION_PLACEHOLDER') || '',
				accessLevel: 'manage',
				preselectedCollection: {
					id: this.#sourceCollectionId,
					title
				},
				// The preselected base reports itself too: the tree takes the same base as no change. While a move
				// is on its way the tree keeps the place it was sent to; it follows the picker once refused.
				onSelectionChange: () => {
					if (this.#view.submitting) {
						this.#pickedWhileSubmitting = true;
						return;
					}
					this.#view.error = null;
					this.#followPicker(picker);
				}
			});
			return picker;
		}

		// The tree opens the base chosen in the picker, and its root is named after it.
		#followPicker(picker) {
			const collection = picker.getSelectedCollection();
			this.#tree.setCollection(collection?.id ?? null);
			this.#view.collectionTitle = collection?.title ?? '';
		}
		#mountTree(mount) {
			const keepsChildren = this.#many ? 'NOTE_SIDEBAR_MOVE_DIALOG_KEEPS_CHILDREN' : 'NOTE_SIDEBAR_MOVE_DIALOG_KEEPS_CHILDREN_SINGLE';
			this.#app = ui_vue3.BitrixVue.createApp(MoveDocumentDialog, {
				tree: this.#tree,
				view: this.#view,
				messages: {
					placeLabel: main_core.Loc.getMessage('NOTE_SIDEBAR_MOVE_DIALOG_PLACE_LABEL') || '',
					root: main_core.Loc.getMessage('NOTE_SIDEBAR_MOVE_DIALOG_ROOT') || '',
					currentPlace: main_core.Loc.getMessage('NOTE_SIDEBAR_MOVE_DIALOG_CURRENT_ARIA') || '',
					branchError: phrase(this.#messages, 'favoritesBranchError', 'NOTE_SIDEBAR_FAVORITES_BRANCH_ERROR'),
					retry: phrase(this.#messages, 'favoritesRetry', 'NOTE_SIDEBAR_FAVORITES_RETRY'),
					withNested: main_core.Loc.getMessage('NOTE_SIDEBAR_MOVE_DIALOG_WITH_NESTED') || '',
					keepsChildren: main_core.Loc.getMessage(keepsChildren) || ''
				},
				setNested: checked => {
					this.#view.nested.checked = checked === true;
				}
			});
			this.#component = this.#app.mount(mount);
			this.#stopButtonSync = ui_vue3.watchEffect(() => {
				const ready = !this.#view.submitting && this.#tree.canSubmit();
				this.#submitButton.setDisabled(!ready);
			});
		}

		// The place of the article as the sidebar holds it: it may have seen it moved since the window opened.
		// An article the sidebar does not hold stands where the chain the window opened on puts it.
		#storedPlace() {
			if (this.#document === null) {
				return null;
			}
			const stored = this.#options.store?.queries?.findLoadedDocument?.(this.#document.collectionId, this.#document.id) ?? null;
			return stored ? {
				collectionId: toId(stored.collectionId),
				parentId: toId(stored.parentId)
			} : null;
		}

		// main.popup closes the window on the keyup of Escape; the drawer of the sidebar under it closes on the
		// keydown nobody has answered. Answered here, the press closes the window only.
		#holdEscape = event => {
			if (event.key === 'Escape') {
				event.preventDefault();
			}
		};

		// The one way out, whatever led to it: cancel, the cross, Escape, a press outside, success, the back
		// press of the application or the sidebar going away.
		#exit() {
			if (this.#closed) {
				return;
			}
			this.#closed = true;
			const active = document.activeElement;
			this.#heldFocus = !active || active === document.body || !active.isConnected || this.#popup?.contains(active) === true;
			this.#picker?.destroy();
			this.#options.layers?.closeLayer?.(MOVE_DOCUMENT_DIALOG_LAYER);
			main_core.Event.unbind(document, 'keydown', this.#holdEscape, true);
			this.#stopButtonSync();
			if (current === this) {
				current = null;
			}

			// A move of one article on its way when the window went is not undone by it: the window answers once
			// it comes. The move of many is the caller's to follow: the window answers as it goes.
			if (this.#many || !this.#view.submitting) {
				this.#resolve(false);
			}
		}
		async #submit() {
			if (this.#closed || this.#view.submitting || !this.#tree.canSubmit()) {
				return;
			}

			// Where the article is sent, kept as it was sent: the place the focus goes after it.
			const destination = this.#tree.destination();
			const withNested = this.#view.nested.checked;
			this.#view.submitting = true;
			this.#view.error = null;
			this.#submitButton.setWaiting(true);
			this.#pickerSlot.inert = true;
			this.#pickedWhileSubmitting = false;
			let result = null;
			try {
				result = this.#many ? await this.#submitMany(destination, withNested) : await this.#options.moveUseCase.moveTo(this.#options.doc, destination, this.#singleMoveOptions(withNested));
			} catch (error) {
				result = {
					moved: false,
					error
				};
			}
			this.#view.submitting = false;
			this.#submitButton.setWaiting(false);
			this.#pickerSlot.inert = false;
			if (this.#closed) {
				this.#settleAfterExit(result, destination);
				return;
			}
			if (result?.dismissed === true) {
				this.close();
				return;
			}
			if (result?.moved) {
				this.#destination = destination ?? {};
				this.#revealing = this.#many ? null : this.#reveal(destination, result.path ?? null);
				this.#resolve(true);
				this.close();
				return;
			}
			this.#refuse(result?.error ?? null);
			if (this.#pickedWhileSubmitting && this.#picker) {
				this.#followPicker(this.#picker);
			}
		}

		// The window went while the move was on its way: what came of it is told all the same, once - by the window
		// for one article, by the caller for many. The focus is no longer the window's to hold: the moved article
		// is shown where it went, and the focus follows it only if the row it stood on went away with it.
		#settleAfterExit(result, destination) {
			const moved = result?.moved === true;
			if (!this.#many) {
				if (moved) {
					this.#destination = destination ?? {};
					this.#revealing = this.#reveal(destination, result.path ?? null);
					void this.#placeFocusAfterReveal(true, null, false);
					this.#announceMoved();
				} else {
					const content = main_core.Text.encode(this.#refusalMessage(result?.error ?? null));
					note_ui_notify.notifyError({
						content,
						position: 'top-right'
					});
				}
			}
			this.#resolve(moved);
		}

		// The move of many is the caller's; its id is this page's, so that the push of it is known as such.
		#singleMoveOptions(withNested) {
			const recorder = this.#options.recorder ?? null;
			return recorder === null ? {
				withNested
			} : {
				withNested,
				recorder
			};
		}
		async #submitMany(destination, withNested) {
			const operations = this.#options.operations ?? null;
			const operationId = operations?.issue() ?? null;
			let result = null;
			try {
				result = await this.#options.onSubmit(destination, {
					withNested,
					operationId
				});
			} catch (error) {
				operations?.forget(operationId);
				throw error;
			}
			if (result?.moved) {
				operations?.settle(operationId);
			} else {
				operations?.forget(operationId);
			}
			return result;
		}

		// Shows the moved article in the sidebar where it went, if the sidebar has loaded the base it went to. Never
		// fails: the focus waits for it either way.
		#reveal(destination, path) {
			const reveal = this.#options.moveUseCase?.reveal;
			if (!main_core.Type.isFunction(reveal) || destination === null) {
				return null;
			}
			this.#focusMoves = watchFocusMoves();
			return Promise.resolve().then(() => reveal.call(this.#options.moveUseCase, this.#document.id, destination, path)).then(() => ui_vue3.nextTick()).catch(() => {});
		}

		// The window is gone: the focus it held goes where the move left the article, else back to the control
		// the window was opened from. The move is told once, by the window that made it.
		#giveFocusBack() {
			// A focus left inside the window that is going away is a lost one.
			if (this.#popup?.contains(document.activeElement) === true) {
				document.activeElement.blur();
			}
			const moved = this.#destination !== null;
			if (this.#revealing === null) {
				this.#placeFocus(moved, this.#heldFocus);
			} else {
				void this.#placeFocusAfterReveal(moved, document.activeElement);
			}

			// The move of many is told by the caller, along with what came of it.
			if (moved && !this.#many) {
				this.#announceMoved();
			}
		}
		#announceMoved() {
			const title = String(this.#options.doc?.title ?? '');
			ui_a11y.LiveAnnouncer.announce(String(main_core.Loc.getMessage('NOTE_SIDEBAR_MOVE_DONE_ARIA', {
				'#TITLE#': title
			}) || ''), 'polite');
		}

		// The row is drawn in its new place only once its branches are read. The focus the window gave back
		// meanwhile is still the window's to move, and so is one the platform put back by its history, unless
		// the person has put it elsewhere - or has opened another window, which holds the focus of its own.
		async #placeFocusAfterReveal(moved, given, held = this.#heldFocus) {
			const opened = windowCount;
			await this.#revealing;
			const active = document.activeElement;
			const putByPlatform = this.#focusMoves?.isPutByReader() === false;
			this.#focusMoves?.stop();
			this.#focusMoves = null;
			if (windowCount !== opened) {
				return;
			}
			const untouched = active === given || !active || active === document.body || !active.isConnected || putByPlatform;
			this.#placeFocus(moved, held && untouched);
		}
		#placeFocus(moved, force) {
			const {
				opener = null,
				focusAfterMove = null
			} = this.#options;
			const placed = moved && main_core.Type.isFunction(focusAfterMove) && focusAfterMove(this.#destination, {
				force
			}) === true;
			const active = document.activeElement;
			const lost = !active || active === document.body || !active.isConnected;
			if (!placed && lost && opener instanceof HTMLElement && opener.isConnected) {
				opener.focus();
			}
		}
		#refusalMessage(error) {
			if (codesOf(error).includes(ACCESS_ESCALATION)) {
				return phrase(this.#messages, 'moveAccessEscalation', 'NOTE_SIDEBAR_MOVE_ACCESS_ESCALATION');
			}
			return String(error?.message || phrase(this.#messages, 'errorGeneric', 'NOTE_SIDEBAR_ERROR_GENERIC'));
		}
		#refuse(error) {
			const codes = codesOf(error);
			this.#view.error = this.#refusalMessage(error);

			// The place is gone: it is no longer offered, and the level it stood in is read again.
			if (codes.some(code => TARGET_GONE_CODES.has(code))) {
				const dropped = this.#tree.dropSelection();
				if (dropped !== null) {
					this.#tree.retry(dropped.parentId);
				}
			}
			this.#restoreFocus();
		}

		// The waiting button gave the focus up; once the refusal is on screen it goes back to the chosen place
		// (or the root of the base), unless the person has put it somewhere meanwhile.
		#restoreFocus() {
			ui_vue3.nextTick(() => {
				const active = document.activeElement;
				const lost = !active || active === document.body || active.disabled === true || !active.isConnected;
				if (!this.#closed && lost) {
					this.#component.focusSelection({
						force: true
					});
				}
			});
		}
	}

	/**
	 * "Move article": the base and the parent the article goes to, picked in a window. Resolves with true
	 * when the article was moved, false for every other way out. A window closed while the move is on its way
	 * resolves once the move answers, with what came of it. One window at a time: opening another closes the
	 * one on screen.
	 */
	function openMoveDocumentDialog(options) {
		closeMoveDocumentDialog();
		return new Promise(resolve => {
			const opening = new MoveDocumentWindow(options, resolve);
			current = opening;
			opening.open();
		});
	}

	/**
	 * "Move articles": the same window for many articles at once. The base they come from is open on its root,
	 * nothing chosen; the move itself is `onSubmit`, and a refusal it reports keeps the window open. The window
	 * resolves as it goes, false while a move is still on its way: what comes of that move is the caller's.
	 */
	function openMoveDocumentsDialog(options) {
		return openMoveDocumentDialog({
			...options,
			mode: 'many'
		});
	}
	function closeMoveDocumentDialog() {
		current?.close();
	}

	/**
	 * The message after an action of a row, with "Undo" while the action can be undone. Only the newest
	 * message is live: a new one closes the previous, so an "Undo" left on screen never acts on a stale record.
	 * The message going away by any way drops its record.
	 */
	function createRowActionNotify({
		undo,
		clear,
		isUndoable,
		showWithAction = note_ui_notify.notifyWithAction,
		showPlain = note_ui_notify.notify
	}) {
		let current = null;
		const closeCurrent = () => {
			const previous = current;
			current = null;
			previous?.close();
		};
		return {
			show(action) {
				closeCurrent();
				const content = rowDoneContent(action);
				if (content === '') {
					return;
				}
				if (!isUndoable(action)) {
					showPlain({
						content,
						position: 'top-right'
					});
					return;
				}
				const token = action.token;
				const handle = showWithAction({
					content,
					action: 'undo',
					onAction: () => {
						void undo(token);
					},
					onClose: () => {
						if (current === handle) {
							current = null;
						}
						clear(token);
					}
				});
				current = handle;
			},
			destroy() {
				closeCurrent();
			}
		};
	}

	// A switch tells which way it went with `after.enabled`; a rename names the new title.
	function rowDoneContent(action) {
		const title = action.type === 'rename' ? action.after?.title : action.title;
		const switchCode = prefix => `${prefix}_${action.after?.enabled === true ? 'ON' : 'OFF'}`;
		const code = {
			rename: 'NOTE_SIDEBAR_ROW_DONE_RENAME',
			move: 'NOTE_SIDEBAR_ROW_DONE_MOVE',
			archive: 'NOTE_SIDEBAR_ROW_DONE_ARCHIVE',
			delete: 'NOTE_SIDEBAR_ROW_DONE_DELETE',
			favorite: switchCode('NOTE_SIDEBAR_ROW_DONE_FAVORITE'),
			notify: switchCode('NOTE_SIDEBAR_ROW_DONE_NOTIFY')
		}[action.type];

		// The balloon takes markup: the title of the article is text.
		return code ? rowResultPhrase(code, main_core.Text.encode(String(title ?? ''))) : '';
	}

	/**
	 * The way of the sidebar to the native sheets. The facade owns the protocol - the sheet id, foreign
	 * answers, one sheet at a time - so nothing of it is kept here.
	 */
	function createRowSheetPort(sheet = note_ui_mobileBridge.NoteNativeSheet) {
		return {
			isNative: () => sheet.isAvailable() === true,
			open: spec => sheet.open(spec),
			close: () => {
				sheet.close();
			},
			// The field of the app: after a native sheet the page gets no keyboard of its own.
			canAskText: () => sheet.isAvailable('input') === true,
			askText: spec => sheet.askText(spec)
		};
	}

	// The rows a branch of the tree is drawn of, in px. A row of a document and of a knowledge base is 30 (the
	// mobile layout passes its own), the loader of a branch is 32, the load-more sentinel 1: a stub has to stand
	// exactly where the rows would.
	const ROW_HEIGHT = 30;
	const LOADER_HEIGHT = 32;
	const SENTINEL_HEIGHT = 1;

	// What a tree of the panel is drawn from: the rows of a branch, whether a row is open, whether a branch is
	// still loading or goes on.

	// One row of the top level of a scrolling area and the branch it opens: a knowledge base opens its root
	// branch, a document of "Shared with me" opens its own.

	function memoKey(collectionId, parentId) {
		return `${collectionId}:${parentId === null ? 'root' : parentId}`;
	}

	// The height of the list of children of a branch: its rows, the open branches under them, the loader and
	// the sentinel.
	function branchHeight(source, collectionId, parentId, memo = new Map(), rowHeight = ROW_HEIGHT) {
		const key = memoKey(collectionId, parentId);
		if (memo.has(key)) {
			return memo.get(key);
		}
		let height = 0;
		for (const child of source.children(collectionId, parentId)) {
			height += rowHeight;
			const id = Number(child.id);
			if (source.isExpanded(id)) {
				height += branchHeight(source, collectionId, id, memo, rowHeight);
			}
		}
		if (source.isLoading(collectionId, parentId)) {
			height += LOADER_HEIGHT;
		}
		if (source.hasNext(collectionId, parentId)) {
			height += SENTINEL_HEIGHT;
		}
		memo.set(key, height);
		return height;
	}

	// The open branches of an area in the order they are drawn, each with its top from the first row of the
	// area. `visit` answers whether to go inside a branch: a branch left as a stub draws nothing under it.
	// `onRow` sees the top of every row passed on the way.
	function walkArea(source, rows, visit, onRow = null, rowHeight = ROW_HEIGHT) {
		const memo = new Map();
		let offset = 0;
		for (const row of rows) {
			if (row.docId !== null) {
				onRow?.(row.docId, offset);
			}
			offset += rowHeight;
			if (!row.open) {
				continue;
			}
			const height = branchHeight(source, row.collectionId, row.parentId, memo, rowHeight);
			if (visit({
				collectionId: row.collectionId,
				parentId: row.parentId,
				top: offset,
				height
			})) {
				walkBranch(source, row.collectionId, row.parentId, offset, visit, onRow, memo, rowHeight);
			}
			offset += height;
		}
	}

	// The open branches under one branch whose list starts at `top`.
	function walkBranch(source, collectionId, parentId, top, visit, onRow = null, memo = new Map(), rowHeight = ROW_HEIGHT) {
		let offset = top;
		for (const child of source.children(collectionId, parentId)) {
			const id = Number(child.id);
			onRow?.(id, offset);
			offset += rowHeight;
			if (!source.isExpanded(id)) {
				continue;
			}
			const height = branchHeight(source, collectionId, id, memo, rowHeight);
			if (visit({
				collectionId,
				parentId: id,
				top: offset,
				height
			})) {
				walkBranch(source, collectionId, id, offset, visit, onRow, memo, rowHeight);
			}
			offset += height;
		}
	}

	// One scrolling tree of the panel: what it is drawn from, its top level, and the row the panel keeps in place
	// when a batch of branches is laid in above it (null where nothing is kept in place).

	// What the panel tells the window of its DOM: the scrolling box of a tree, the top of its first row in the
	// coordinates of the box's content (null while the tree draws no rows), and a way to have the rows about to be
	// drawn or let go come and leave at once, without the motion of a row group.

	// The rows of a list to draw, the room the rows left out take above and below them, and between them: a
	// pinned row far from the rows in sight is drawn alone, with the room of the rows skipped before it.

	function pathKey(collectionId, parentId) {
		return `${collectionId}:${parentId === null ? 'root' : parentId}`;
	}

	// The records of one call come in the order they were taken, and a busy page takes a few before the call is
	// made: a list in a section still opening is out of the box, then in. Only the last one tells where it stands.
	function latestRecords(records) {
		const latest = new Map();
		records.forEach(record => latest.set(record.target, record));
		return [...latest.values()];
	}

	// Keeps the rows of a branch out of the DOM while the branch is out of sight: the list of children of an open
	// node is either its rows or one stub exactly as tall as they are. A long list seen in part draws only the
	// rows in sight, between two spacers as tall as the rows left out. The number of rows mounted follows the
	// height of the panel, not the number of open branches or the length of a list.
	//
	// Rows or stub is decided by the geometry of the store whenever a batch of branches is laid in, in the same
	// block, so that nothing is mounted only to be folded away and nothing visible starts as a stub. Scrolling
	// is left to two observers per tree: a stub or a spacer coming within a screen of sight is mounted, a branch
	// more than two screens away is folded back. A branch that holds the selected row, the row in focus or the row
	// being renamed is never folded, and those rows are always drawn.
	class BranchWindow {
		#areas;
		#pathOf;
		#pinnedDocIds;
		#isDragging;
		#rowHeightOf;
		#stubs = ui_vue3.reactive({});
		#ranges = ui_vue3.reactive({});
		#focus = ui_vue3.reactive({
			keys: [],
			docId: null
		});
		#pinned;
		#pinnedRows;
		#host = null;
		#elements = new Map();
		#spacers = new Map();
		// Lists and spacers handed over before they are in the document, by their slot.
		#pending = new Map();
		#places = new WeakMap();
		#observers = new Map();
		// The box the panel named for each tree at the last layout: see #rebind().
		#hostScrollers = new Map();
		constructor({
			areas,
			pathOf,
			pinnedDocIds,
			isDragging = () => false,
			rowHeight = () => ROW_HEIGHT
		}) {
			this.#areas = areas;
			this.#pathOf = pathOf;
			this.#pinnedDocIds = pinnedDocIds;
			this.#isDragging = isDragging;
			this.#rowHeightOf = rowHeight;
			this.#pinned = ui_vue3.computed(() => {
				const keys = new Set(this.#focus.keys);
				for (const docId of pinnedDocIds()) {
					const id = Number(docId);
					if (Number.isInteger(id) && id > 0) {
						this.#pathOf(id).forEach(key => keys.add(key));
					}
				}
				return keys;
			});
			// The selected, the renamed and the focused rows and every row on the way down to them.
			this.#pinnedRows = ui_vue3.computed(() => {
				const rows = new Set();
				if (this.#focus.docId !== null) {
					rows.add(this.#focus.docId);
					this.#focus.keys.forEach(key => rows.add(Number(key.split(':')[1])));
				}
				for (const docId of pinnedDocIds()) {
					const id = Number(docId);
					if (Number.isInteger(id) && id > 0) {
						rows.add(id);
						this.#pathOf(id).forEach(key => rows.add(Number(key.split(':')[1])));
					}
				}
				return rows;
			});
		}
		setHost(host) {
			this.#host = host;
		}
		isStubbed(namespace, collectionId, parentId) {
			if (this.#stubs[this.#key(namespace, collectionId, parentId)] === undefined) {
				return false;
			}
			return !this.#pinned.value.has(pathKey(collectionId, parentId));
		}

		// The height a branch had when it was folded, while its rows stay as they were; otherwise the one its rows
		// add up to.
		stubHeight(namespace, collectionId, parentId) {
			const area = this.#areas[namespace];
			const height = area ? branchHeight(area.source, collectionId, parentId, new Map(), this.#rowHeightOf()) : 0;
			const stub = this.#stubs[this.#key(namespace, collectionId, parentId)];
			return stub?.measured !== null && stub?.measured !== undefined && stub.height === height ? stub.measured : height;
		}
		rowsOf(namespace, collectionId, parentId, children) {
			const range = this.#ranges[this.#key(namespace, collectionId, parentId)];
			const area = this.#areas[namespace];
			if (!range || !area) {
				return {
					rows: children,
					head: 0,
					tail: 0,
					gaps: {}
				};
			}
			const memo = new Map();
			const pinned = this.#pinnedRows.value;
			const rows = [];
			const gaps = {};
			let head = null;
			let room = 0;
			children.forEach((child, index) => {
				if (!this.#isDrawn(child, index, range, pinned)) {
					room += this.#rowHeight(area.source, collectionId, child, memo);
					return;
				}
				if (head === null) {
					head = room;
				} else if (room > 0) {
					gaps[Number(child.id)] = room;
				}
				room = 0;
				rows.push(child);
			});
			return {
				rows,
				head: head ?? 0,
				tail: head === null ? 0 : room,
				gaps
			};
		}

		// The list of children of an open node, drawn (element) or gone (null).
		register(namespace, collectionId, parentId, element) {
			const key = this.#key(namespace, collectionId, parentId);
			const current = this.#elements.get(key) ?? this.#pending.get(key) ?? null;
			if (current === element) {
				return;
			}
			this.#pending.delete(key);
			if (current !== null) {
				this.#unobserve(current);
				this.#elements.delete(key);
			}
			if (element === null) {
				delete this.#stubs[key];
				delete this.#ranges[key];
				return;
			}
			this.#whenInDocument(key, element, () => {
				const scroller = this.#scrollerOf(namespace, element);
				if (!(scroller instanceof HTMLElement)) {
					return;
				}
				this.#elements.set(key, element);
				this.#places.set(element, {
					key,
					namespace,
					collectionId,
					parentId,
					scroller,
					spacer: false
				});
				this.#observe(scroller, element);
			});
		}

		// The room above (head) or below (tail) the rows a list draws, drawn (element) or gone (null).
		registerSpacer(namespace, collectionId, parentId, edge, element) {
			const key = this.#key(namespace, collectionId, parentId);
			const slot = `${key}|${edge}`;
			const current = this.#spacers.get(slot) ?? this.#pending.get(slot) ?? null;
			if (current === element) {
				return;
			}
			this.#pending.delete(slot);
			if (current !== null) {
				this.#unobserve(current);
				this.#spacers.delete(slot);
			}
			if (element === null) {
				return;
			}
			this.#whenInDocument(slot, element, () => {
				const scroller = this.#scrollerOf(namespace, element);
				if (!(scroller instanceof HTMLElement)) {
					return;
				}
				this.#spacers.set(slot, element);
				this.#places.set(element, {
					key,
					namespace,
					collectionId,
					parentId,
					scroller,
					spacer: true
				});
				this.#observe(scroller, element);
			});
		}

		// Rows or stub for every open branch, by the store as it stands now and the part of each tree that will be
		// in sight once the panel has kept the selected row in place. A tree with no box to be seen in (the panel
		// hidden) is left as it is: there is no sight to decide by, and the first layout once it shows decides it.
		layout() {
			if (this.#host === null) {
				return;
			}
			const rowHeight = this.#rowHeightOf();
			const before = this.#shape();
			for (const [namespace, area] of Object.entries(this.#areas)) {
				const scroller = this.#host.scrollerOf(namespace);
				if (scroller !== null && this.#hostScrollers.get(namespace) !== scroller) {
					this.#hostScrollers.set(namespace, scroller);
					this.#rebind(namespace);
				}
				if (scroller === null || !this.#hasGeometry(scroller)) {
					continue;
				}
				const origin = this.#host.originOf(namespace, scroller);
				if (origin === null) {
					continue;
				}

				// Only what will be in sight: the screen of reserve around it is mounted by the observer right
				// after, as a task of its own, out of sight - one long task split in two.
				const rows = area.rows();
				const top = this.#keptTop(area, rows, scroller, origin, rowHeight);
				const sight = this.#sightOf(scroller, top, 0);
				const keep = this.#sightOf(scroller, top, 2);
				walkArea(area.source, rows, place => {
					this.#decide(namespace, {
						...place,
						top: origin + place.top
					}, sight, keep);
					return false;
				}, null, rowHeight);
			}

			// Rows let go leave at once, the same as when the observers move the window: drawn for two more frames
			// beside the spacer that took their place, they pushed down the rows below, and the knowledge bases
			// after them flew across the panel to their place.
			if (this.#shape() !== before) {
				this.#host?.holdMotion?.();
			}
		}

		// What every list draws, whatever the order its entry was written in.
		#shape() {
			const sorted = entries => Object.keys(entries).sort().map(key => [key, entries[key]]);
			return JSON.stringify([sorted(this.#ranges), sorted(this.#stubs)]);
		}
		destroy() {
			for (const [scroller, observer] of this.#observers) {
				observer.near.disconnect();
				observer.far.disconnect();
				observer.resize?.disconnect();
				scroller.removeEventListener('focusin', observer.onFocus);
				scroller.removeEventListener('focusout', observer.onFocus);
			}
			this.#observers.clear();
			this.#elements.clear();
			this.#spacers.clear();
			this.#pending.clear();
			this.#hostScrollers.clear();
			this.#host = null;
		}

		// The layout of the panel changes the box a tree scrolls in (the whole panel on the phone, its own area on
		// the wide layout), while the lists stay mounted: their observers move over to the new box, otherwise they
		// would keep judging by one that no longer scrolls.
		#rebind(namespace) {
			for (const element of [...this.#elements.values(), ...this.#spacers.values()]) {
				const place = this.#places.get(element);
				if (!place || place.namespace !== namespace) {
					continue;
				}
				const scroller = this.#scrollerOf(namespace, element);
				if (!(scroller instanceof HTMLElement) || scroller === place.scroller) {
					continue;
				}
				this.#unobserve(element);
				this.#places.set(element, {
					...place,
					scroller
				});
				this.#observe(scroller, element);
			}
		}

		// A list mounted together with the row it hangs from is handed over before that row is in the document
		// (a batch of branches draws a whole chain in one patch): its box is looked up once the patch is done.
		#whenInDocument(slot, element, attach) {
			if (element.isConnected) {
				attach();
				return;
			}
			this.#pending.set(slot, element);
			queueMicrotask(() => {
				if (this.#pending.get(slot) !== element) {
					return;
				}
				this.#pending.delete(slot);
				if (element.isConnected) {
					attach();
				}
			});
		}

		// The box the panel scrolls a tree in, or the tree area the list is drawn in while the panel has not said.
		#scrollerOf(namespace, element) {
			const scroller = this.#host?.scrollerOf(namespace) ?? null;
			return scroller?.contains(element) ? scroller : element.closest('.tree-scroll');
		}
		#key(namespace, collectionId, parentId) {
			return `${namespace}|${pathKey(collectionId, parentId)}`;
		}

		// Where the top of the box will stand: the panel scrolls by as much as the rows above the selected row grow,
		// so the selected row keeps its place in sight.
		#keptTop(area, rows, scroller, origin, rowHeight) {
			const selected = area.selectedDocId();
			const node = selected ? scroller.querySelector(`.collection-tree [data-doc-id="${selected}"]`) : null;
			if (node === null) {
				return scroller.scrollTop;
			}
			let selectedTop = null;
			walkArea(area.source, rows, () => true, (docId, top) => {
				if (docId === selected) {
					selectedTop = top;
				}
			}, rowHeight);
			if (selectedTop === null) {
				return scroller.scrollTop;
			}
			return origin + selectedTop - (node.getBoundingClientRect().top - scroller.getBoundingClientRect().top);
		}

		// display: none on the panel or on a box above it leaves the box without a height.
		#hasGeometry(scroller) {
			return scroller.clientHeight > 0;
		}
		#sightOf(scroller, top, reserve = 1) {
			const screen = scroller.clientHeight;
			return {
				top: top - screen * reserve,
				bottom: top + screen * (1 + reserve)
			};
		}
		#isDrawn(child, index, range, pinned) {
			return index >= range.from && index < range.to || pinned.has(Number(child.id));
		}
		#rowHeight(source, collectionId, child, memo) {
			const id = Number(child.id);
			const rowHeight = this.#rowHeightOf();
			return rowHeight + (source.isExpanded(id) ? branchHeight(source, collectionId, id, memo, rowHeight) : 0);
		}

		// A list already drawn out of sight is left to the far observer, so that the two screens of hysteresis hold.
		#decide(namespace, place, sight, keep) {
			const key = this.#key(namespace, place.collectionId, place.parentId);
			const inSight = place.top < sight.bottom && place.top + place.height > sight.top;
			if (inSight || this.#pinned.value.has(pathKey(place.collectionId, place.parentId))) {
				this.#draw(namespace, place, sight, keep);
				return;
			}
			if (this.#elements.has(key) && this.#stubs[key] === undefined) {
				return;
			}
			delete this.#ranges[key];
			this.#stubs[key] = {
				height: place.height,
				measured: null
			};
		}

		// The rows of a drawn list in sight, added to those it already draws within `keep`, and the open branches
		// under them. Rows it drew beyond `keep` go back into the spacers.
		#draw(namespace, place, sight, keep) {
			const {
				collectionId,
				parentId
			} = place;
			const key = this.#key(namespace, collectionId, parentId);
			const source = this.#areas[namespace].source;
			const children = source.children(collectionId, parentId);
			const memo = new Map();
			const tops = [];
			const heights = [];
			let from = children.length;
			let to = 0;
			let keptFrom = children.length;
			let keptTo = 0;
			let offset = place.top;
			children.forEach((child, index) => {
				const height = this.#rowHeight(source, collectionId, child, memo);
				if (offset < sight.bottom && offset + height > sight.top) {
					from = Math.min(from, index);
					to = index + 1;
				}
				if (offset < keep.bottom && offset + height > keep.top) {
					keptFrom = Math.min(keptFrom, index);
					keptTo = index + 1;
				}
				tops.push(offset);
				heights.push(height);
				offset += height;
			});

			// A list in the document with no range draws all its rows: those within `keep` stay drawn as well.
			const whole = this.#elements.has(key) ? {
				from: 0,
				to: children.length
			} : undefined;
			const drawn = this.#stubs[key] === undefined ? this.#ranges[key] ?? whole : undefined;
			const drawnFrom = drawn ? Math.max(drawn.from, keptFrom) : children.length;
			const drawnTo = drawn ? Math.min(drawn.to, keptTo) : 0;
			if (drawnFrom < drawnTo) {
				from = Math.min(from, drawnFrom);
				to = Math.max(to, drawnTo);
			}
			from = Math.min(from, to);
			delete this.#stubs[key];
			if (from === 0 && to >= children.length) {
				delete this.#ranges[key];
			} else if (drawn?.from !== from || drawn?.to !== to) {
				this.#ranges[key] = {
					from,
					to
				};
			}
			const pinned = this.#pinnedRows.value;
			children.forEach((child, index) => {
				const id = Number(child.id);
				if (this.#isDrawn(child, index, {
					from,
					to
				}, pinned) && source.isExpanded(id)) {
					const rowHeight = this.#rowHeightOf();
					const branch = {
						collectionId,
						parentId: id,
						top: tops[index] + rowHeight
					};
					this.#decide(namespace, {
						...branch,
						height: heights[index] - rowHeight
					}, sight, keep);
				}
			});
		}
		#observe(scroller, element) {
			let observer = this.#observers.get(scroller);
			if (!observer) {
				// In shares of the box: the panel may be laid out collapsed and grow later.
				observer = {
					near: new IntersectionObserver(records => this.#onNear(scroller, records), {
						root: scroller,
						rootMargin: '100% 0px'
					}),
					far: new IntersectionObserver(records => this.#onFar(scroller, records), {
						root: scroller,
						rootMargin: '200% 0px'
					}),
					onFocus: event => this.#onFocus(scroller, event),
					resize: typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.#onResize(scroller)) : null,
					height: scroller.clientHeight,
					count: 0
				};
				scroller.addEventListener('focusin', observer.onFocus);
				scroller.addEventListener('focusout', observer.onFocus);
				observer.resize?.observe(scroller);
				this.#observers.set(scroller, observer);
			}
			observer.near.observe(element);
			observer.far.observe(element);
			observer.count++;
		}

		// A box that grows - a section opening, a taller window - brings near the lists the observer already told
		// about while it was small, and drawn for that small sight: the observer would not tell again, so it is asked.
		#onResize(scroller) {
			const observer = this.#observers.get(scroller);
			if (!observer) {
				return;
			}
			const height = scroller.clientHeight;
			const grown = height > observer.height;
			observer.height = height;
			if (!grown) {
				return;
			}
			for (const element of [...this.#elements.values(), ...this.#spacers.values()]) {
				if (this.#places.get(element)?.scroller === scroller) {
					observer.near.unobserve(element);
					observer.near.observe(element);
				}
			}
		}
		#unobserve(element) {
			const place = this.#places.get(element);
			const observer = place ? this.#observers.get(place.scroller) : null;
			if (!observer) {
				return;
			}
			observer.near.unobserve(element);
			observer.far.unobserve(element);
			observer.count--;
			if (observer.count === 0) {
				observer.near.disconnect();
				observer.far.disconnect();
				observer.resize?.disconnect();
				place.scroller.removeEventListener('focusin', observer.onFocus);
				place.scroller.removeEventListener('focusout', observer.onFocus);
				this.#observers.delete(place.scroller);
			}
		}

		// A stub or a spacer coming near draws the rows of its list in sight and decides the open branches under
		// them at once, from where the list stands: otherwise they would follow as stubs, a frame per level. Half a
		// screen more than the observer looks at: a spacer drawn up to its edge would stay "near" and not be told
		// again.
		#onNear(scroller, records) {
			if (!this.#hasGeometry(scroller)) {
				return;
			}
			const view = scroller.getBoundingClientRect();
			const sight = this.#sightOf(scroller, scroller.scrollTop, 1.5);
			const keep = this.#sightOf(scroller, scroller.scrollTop, 2);
			let drawn = false;
			for (const record of latestRecords(records)) {
				const place = record.isIntersecting ? this.#places.get(record.target) : null;
				const list = place ? this.#elements.get(place.key) : null;
				if (!list || !place.spacer && this.#stubs[place.key] === undefined) {
					continue;
				}
				const {
					namespace,
					collectionId,
					parentId
				} = place;
				const top = list.getBoundingClientRect().top - view.top + scroller.scrollTop;
				const height = branchHeight(this.#areas[namespace].source, collectionId, parentId, new Map(), this.#rowHeightOf());
				this.#draw(namespace, {
					collectionId,
					parentId,
					top,
					height
				}, sight, keep);
				drawn = true;
			}

			// After the rows are asked for: the panel lets motion back once they are patched.
			if (drawn) {
				this.#host?.holdMotion?.();
			}
		}

		// A drag scrolls the panel under the pointer and drops into rows: nothing is folded away while it lasts.
		// A hidden box tells every list it is out of sight: nothing is folded for that either.
		#onFar(scroller, records) {
			if (this.#isDragging() || !this.#hasGeometry(scroller)) {
				return;
			}
			let folded = false;
			for (const record of latestRecords(records)) {
				const place = record.isIntersecting ? null : this.#places.get(record.target);
				if (!place || place.spacer || this.#stubs[place.key] !== undefined || this.#pinned.value.has(pathKey(place.collectionId, place.parentId)) || this.#holdsPinnedRow(record.target)) {
					continue;
				}
				delete this.#ranges[place.key];
				this.#stubs[place.key] = {
					height: branchHeight(this.#areas[place.namespace].source, place.collectionId, place.parentId, new Map(), this.#rowHeightOf()),
					measured: record.boundingClientRect.height
				};
				folded = true;
			}
			if (folded) {
				this.#host?.holdMotion?.();
			}
		}

		// The way up from a row of "Shared with me" is not in the store the paths are read from: the rows drawn in
		// the list tell instead.
		#holdsPinnedRow(list) {
			return this.#pinnedDocIds().some(docId => {
				const id = Number(docId);
				return Number.isInteger(id) && id > 0 && list.querySelector(`.tree-row[data-doc-id="${id}"]`) !== null;
			});
		}
		#onFocus(scroller, event) {
			if (event.type === 'focusout' && scroller.contains(event.relatedTarget)) {
				return;
			}

			// Read off the lists the row is drawn in rather than the store: a row of "Shared with me" knows its
			// parent but not the rest of the way up.
			const keys = [];
			let list = event.type === 'focusin' ? event.target?.closest?.('ul') : null;
			while (list instanceof HTMLElement && scroller.contains(list)) {
				const place = this.#places.get(list);
				if (place) {
					keys.push(pathKey(place.collectionId, place.parentId));
				}
				list = list.parentElement?.closest('ul') ?? null;
			}
			if (keys.join() !== this.#focus.keys.join()) {
				this.#focus.keys = keys;
			}
			const row = event.type === 'focusin' ? event.target?.closest?.('[data-doc-id]') : null;
			const docId = row ? Number(row.dataset.docId) : null;
			const focused = Number.isInteger(docId) && docId > 0 ? docId : null;
			if (focused !== this.#focus.docId) {
				this.#focus.docId = focused;
			}
		}
	}

	const AUTO_EXPAND_DELAY_MS = 500;
	const SIDEBAR_DEFAULT_WIDTH = 280;
	const SIDEBAR_MIN_WIDTH = 280;
	const SIDEBAR_MAX_WIDTH = 540;
	// A row of the tree on the mobile layout, 44 pt to be hit by a finger.
	const MOBILE_ROW_HEIGHT = 44;
	// Longer than the growth of a branch (ExpandTransition): a row is never left unrevealed by a lost transition end.
	const REVEAL_GROWTH_WAIT_MS = 1000;
	// Longer than a smooth scroll of the browser: a box whose `scrollend` never comes is not held as scrolling.
	const REVEAL_SCROLL_MS = 1000;
	const revealsInFlight = new WeakMap();
	function createDragState() {
		return ui_vue3.reactive({
			docItem: null,
			docTarget: null,
			collectionItem: null,
			collectionTarget: null,
			// [P3] Order of the favorites block: its own pair, so a row of the block is never a target of
			// the document or knowledge base drag and the other way round.
			favoriteItem: null,
			favoriteTarget: null,
			// External OS-driven file drag (no local startDrag) has its own target shape { collectionId, parentId }.
			fileDragItem: false,
			fileDropTarget: null
		});
	}
	function normalizeSidebarMinWidth(minWidth) {
		const numericMin = Number(minWidth);
		if (!Number.isFinite(numericMin)) {
			return SIDEBAR_MIN_WIDTH;
		}
		return Math.max(SIDEBAR_MIN_WIDTH, Math.min(SIDEBAR_MAX_WIDTH, Math.ceil(numericMin)));
	}
	function normalizeSidebarWidth(width, minWidth = SIDEBAR_MIN_WIDTH) {
		const normalizedMin = normalizeSidebarMinWidth(minWidth);
		const normalizedWidth = Number(width);
		if (!Number.isFinite(normalizedWidth)) {
			return Math.max(normalizedMin, SIDEBAR_DEFAULT_WIDTH);
		}
		return Math.max(normalizedMin, Math.min(SIDEBAR_MAX_WIDTH, Math.trunc(normalizedWidth)));
	}
	function normalizeSidebarCollapsed(collapsed) {
		return Boolean(collapsed);
	}

	// A saved block state, as it travels: the server answers with a boolean, the option itself holds 'Y'/'N',
	// and a panel drawn before either arrives has its blocks open.
	// `fallback` is the section default when nothing was saved: it differs per section.
	function normalizeSidebarSection(expanded, fallback = true) {
		if (expanded === undefined || expanded === null) {
			return fallback;
		}
		return expanded !== false && expanded !== 'N';
	}

	/**
	 * The blocks the panel opens with. The phone shows one block and does not read the state the web saved:
	 * the favorites when there is anything in them, the bases otherwise.
	 */
	function resolveInitialSections({
		isMobile = false,
		sidebarOptions = null,
		initialFavorites = null,
		favoritesCount = 0
	} = {}) {
		if (isMobile) {
			const hasFavorites = Number(favoritesCount) > 0 || main_core.Type.isArray(initialFavorites?.items) && initialFavorites.items.length > 0;
			return {
				favorites: hasFavorites,
				collections: !hasFavorites
			};
		}
		const options = main_core.Type.isPlainObject(sidebarOptions) ? sidebarOptions : {};
		return {
			favorites: normalizeSidebarSection(options.favoritesOpen, false),
			collections: normalizeSidebarSection(options.collectionsOpen)
		};
	}
	function createUiState(sidebarWidth = SIDEBAR_DEFAULT_WIDTH, sidebarCollapsed = false, isMobile = false, notificationsEnabled = false, sharedTreeEnabled = false, collectionsSectionExpanded = true, treeBranchesRenameEnabled = false) {
		return ui_vue3.reactive({
			expandedCollections: {},
			collectionsSectionExpanded: normalizeSidebarSection(collectionsSectionExpanded),
			// Backend-owned: without it the "Shared with me" section never reads the server.
			sharedTreeEnabled: Boolean(sharedTreeEnabled),
			sidebarMinWidth: SIDEBAR_MIN_WIDTH,
			sidebarWidth: normalizeSidebarWidth(sidebarWidth, SIDEBAR_MIN_WIDTH),
			sidebarCollapsed: normalizeSidebarCollapsed(sidebarCollapsed),
			isMobile: Boolean(isMobile),
			// Bootstrap-level UI feature flag used by document and workspace notification affordances.
			notificationsEnabled: Boolean(notificationsEnabled),
			// Remembered branches, Shift-toggle and rename in the row; off, the tree behaves as before the feature.
			treeBranchesRenameEnabled: Boolean(treeBranchesRenameEnabled),
			// Set while a batch of remembered branches is laid in: they appear at once, without a motion each.
			motionSuspended: false,
			renamingDocId: null,
			renamingRowKey: null,
			renamingCollectionId: null,
			// Whether the BitrixGPT rail panel is expanded. Owned by the shell, never by the
			// panel: the panel is mounted once and only its geometry collapses.
			aiChatOpen: false
		});
	}
	function applyExpandedCollectionsFromContext(uiState, context) {
		const expandedCollectionsState = uiState.expandedCollections;
		const expandedCollections = main_core.Type.isPlainObject(context?.expandedCollections) ? context.expandedCollections : {};
		for (const [rawCollectionId, rawIsExpanded] of Object.entries(expandedCollections)) {
			const collectionId = Number(rawCollectionId);
			if (!Number.isInteger(collectionId) || collectionId <= 0 || !rawIsExpanded) {
				continue;
			}
			expandedCollectionsState[collectionId] = true;
		}
		if (Object.keys(expandedCollectionsState).length > 0) {
			return;
		}
		if (Boolean(context?.document?.isArchived)) {
			return;
		}
		const fallbackCollectionId = Number(context?.selectedCollectionId ?? context?.collectionId ?? context?.document?.collectionId ?? 0);
		if (Number.isInteger(fallbackCollectionId) && fallbackCollectionId > 0) {
			expandedCollectionsState[fallbackCollectionId] = true;
		}
	}

	// The one allowed toast call of the module: always top-right. Only failures reach it - a gesture that
	// worked is reported by the control that was pressed, not by a balloon.
	function createNotifier() {
		return content => {
			if (!main_core.Type.isStringFilled(content)) {
				return;
			}
			note_ui_notify.notifyError({
				content,
				position: 'top-right'
			});
		};
	}

	// A failed read of the tree on the phone: one message on screen offers to make again every read that failed
	// while it is there. On a wide layout the tree stays silent, as before. The failure that opens the message
	// picks its text: a lost connection says so, anything else reads as a generic failure.
	function createLoadErrorNotifier({
		isMobile,
		content,
		genericContent,
		show = note_ui_notify.notifyWithAction
	}) {
		let pending = null;
		return (message, retry, error) => {
			if (!isMobile()) {
				return;
			}
			if (pending) {
				pending.push(retry);
				return;
			}

			// Each message owns its batch: a message closed late must not drop the batch of the next one.
			const batch = [retry];
			const release = () => {
				if (pending === batch) {
					pending = null;
				}
			};
			pending = batch;
			const isNetworkError = note_client.NoteRequestError.fromRejection(error).codes.includes(note_client.NETWORK_ERROR_CODE);
			show({
				content: isNetworkError ? content : genericContent,
				action: 'retry',
				error: true,
				onAction: () => {
					release();
					batch.splice(0).forEach(repeat => {
						void repeat();
					});
				},
				onClose: () => {
					release();
					batch.length = 0;
				}
			});
		};
	}

	// A refused action of an article row on the phone: the reason goes into a toast. The server's own text when it
	// sent one, the connection phrase of the tree for a lost request, a generic failure otherwise. The wide layout
	// keeps its silent store error.
	function createRowFailureNotifier({
		isMobile,
		networkContent,
		genericContent,
		show = note_ui_notify.notifyError
	}) {
		return error => {
			if (!isMobile()) {
				return;
			}
			const reason = note_client.NoteRequestError.fromRejection(error);
			let content = genericContent;
			if (reason.codes.includes(note_client.NETWORK_ERROR_CODE)) {
				content = networkContent;
			} else if (reason.response !== null && !reason.isRequestFailure && main_core.Type.isStringFilled(reason.message)) {
				content = main_core.Text.encode(reason.message);
			}
			if (main_core.Type.isStringFilled(content)) {
				show({
					content,
					position: 'top-right'
				});
			}
		};
	}
	function scrollerOf(node) {
		let current = node.parentElement;
		while (current) {
			const overflow = getComputedStyle(current).overflowY;
			if ((overflow === 'auto' || overflow === 'scroll' || overflow === 'overlay') && current.scrollHeight > current.clientHeight) {
				return current;
			}
			current = current.parentElement;
		}
		return null;
	}

	// The panel is scrolled by hand rather than by `scrollIntoView`: the browser moves the starting
	// point of the keyboard walk to the element that method scrolls to, and the first Tab of the page
	// then lands in the middle of the tree instead of on the link that skips the panel.
	async function scrollSelectedDocIntoView(docId, collectionId = null) {
		const normalizedId = Number(collectionId ?? docId);
		if (!Number.isInteger(normalizedId) || normalizedId <= 0) {
			return;
		}
		await ui_vue3.nextTick();
		const node = document.querySelector(collectionId ? `.collection-row[data-collection-id="${normalizedId}"]` : `[data-doc-id="${normalizedId}"]`);
		const scroller = node ? scrollerOf(node) : null;
		if (!scroller) {
			return;
		}
		const row = node.getBoundingClientRect();
		const view = scroller.getBoundingClientRect();
		const centered = scroller.scrollTop + (row.top - view.top) - (collectionId ? 0 : (view.height - row.height) / 2);
		scroller.scrollTo({
			top: Math.max(0, centered),
			behavior: 'smooth'
		});
		revealsInFlight.set(scroller, performance.now() + REVEAL_SCROLL_MS);
		scroller.addEventListener('scrollend', () => revealsInFlight.delete(scroller), {
			once: true
		});
	}

	// Writing scrollTop stops a smooth scroll where it is: while a reveal is on its way, a shift of the row is
	// followed by aiming the reveal again.
	function isRevealInFlight(scroller) {
		return (revealsInFlight.get(scroller) ?? 0) > performance.now();
	}

	// The top of the row in the content of the box, which the panel scrolling meanwhile does not move.
	function contentTopOf(scroller, node) {
		return node.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
	}
	function isInSight(scroller, node) {
		const row = node.getBoundingClientRect();
		const view = scroller.getBoundingClientRect();
		return row.bottom > view.top && row.top < view.bottom;
	}

	// The branches a path opens grow into place, and until they have the panel is not as tall as the row needs: the
	// row is brought into sight once nothing in the tree is growing.
	async function revealRowAfterGrowth(docId, collectionId = null) {
		await ui_vue3.nextTick();
		const deadline = performance.now() + REVEAL_GROWTH_WAIT_MS;
		while (document.querySelector('.is-expand-animating') && performance.now() < deadline) {
			// eslint-disable-next-line no-await-in-loop
			await new Promise(resolve => {
				requestAnimationFrame(resolve);
			});
		}
		await scrollSelectedDocIntoView(docId, collectionId);
	}

	// A batch of branches laid in above the selected row pushes it down by their height: the panel is scrolled by
	// as much, so the row stays where the reader sees it. A page of a list read above the row (the row opened by
	// a link stands pinned after the first page) is the same, but only for a row in sight or on its way there.
	async function keepSelectedRowInPlace(selectedDocId, apply, {
		onlyInSight = false
	} = {}) {
		const id = Number(selectedDocId);
		const node = Number.isInteger(id) && id > 0 ? document.querySelector(`.collection-tree [data-doc-id="${id}"]`) : null;
		const scroller = node ? scrollerOf(node) : null;
		const top = scroller ? contentTopOf(scroller, node) : 0;
		const kept = scroller !== null && (!onlyInSight || isInSight(scroller, node) || isRevealInFlight(scroller));
		await apply();
		if (!kept || !node.isConnected) {
			return;
		}
		await ui_vue3.nextTick();
		const shift = contentTopOf(scroller, node) - top;
		if (shift === 0) {
			return;
		}
		if (isRevealInFlight(scroller)) {
			void scrollSelectedDocIntoView(id);
			return;
		}
		scroller.scrollTop += shift;
	}
	function createHydrateFromInitialContext(store, uiState, treeExpansion) {
		return context => {
			const isHydrated = store.actions.hydrateFromInitialContext(context);
			if (!isHydrated) {
				return false;
			}
			applyExpandedCollectionsFromContext(uiState, context);
			if (treeExpansion !== null && !context?.document?.isArchived) {
				const expandedDocs = main_core.Type.isPlainObject(context.expandedDocs) ? context.expandedDocs : {};
				treeExpansion.rememberPath(context.selectedCollectionId ?? context.collectionId ?? context.document?.collectionId, Object.keys(expandedDocs).filter(id => expandedDocs[id]));
			}
			return true;
		};
	}
	function createHydrateInitialCollections(store) {
		return payload => store.actions.hydrateInitialCollections(payload);
	}
	function createHydrationApi(store, uiState, treeExpansion) {
		return {
			hydrateFromInitialContext: createHydrateFromInitialContext(store, uiState, treeExpansion),
			hydrateInitialCollections: createHydrateInitialCollections(store)
		};
	}

	// The panel of the mobile layout is a drawer, and a drawer that opens collapsed shows nothing. So the
	// layout switch expands it and remembers what the desktop had, to give it back when the window widens
	// again. Only through setSidebarCollapsed: saveSidebarState would write "expanded" into CUserOptions
	// and there would be no desktop preference left to return to. Mirrors the server-side decision of
	// note.editor/class.php, where a stored collapsed=Y is ignored on a mobile entry.
	function createMobileLayoutSetter(sidebarUiState, setSidebarCollapsed) {
		const uiState = sidebarUiState;
		let collapsedBeforeMobileLayout = null;
		if (uiState.isMobile) {
			collapsedBeforeMobileLayout = uiState.sidebarCollapsed;
			setSidebarCollapsed(false);
		}
		return isMobileLayout => {
			const nextIsMobile = Boolean(isMobileLayout);
			if (nextIsMobile === Boolean(uiState.isMobile)) {
				return nextIsMobile;
			}
			uiState.isMobile = nextIsMobile;
			if (nextIsMobile) {
				collapsedBeforeMobileLayout = uiState.sidebarCollapsed;
				setSidebarCollapsed(false);
			} else if (collapsedBeforeMobileLayout !== null) {
				setSidebarCollapsed(collapsedBeforeMobileLayout);
				collapsedBeforeMobileLayout = null;
			}
			return nextIsMobile;
		};
	}

	// The store switches the mode of the block and knows nothing of the drag state, so the drag of a nested
	// row that leaves with the mode is dropped here.
	function watchBoundedDragMode(store, documentDndService) {
		return ui_vue3.watch(() => store.state.favoritesMode.value, mode => {
			if (mode !== FAVORITES_MODE_FAVORITES) {
				documentDndService.resetBoundedDrag();
			}
		});
	}

	// `isFavoritesSectionExpanded` is asked of the store rather than kept here: that flag lives there, because
	// the rail of the collapsed panel opens the block its entry leads to. Everything the option holds is
	// written on every save - CUserOptions replaces the whole value, so a save carrying only what changed
	// would take the rest of the panel's state with it.
	// `persistState` is how the public circuit keeps the same panel state without the portal settings: a
	// visitor has no account to write CUserOptions against, so the application root hands in a writer
	// backed by browser storage. Absent - the combat circuit - the state goes to CUserOptions exactly as
	// before. Whichever writer takes it, the record is always whole.
	function createSidebarPersistenceHandlers(uiState, isFavoritesSectionExpanded, persistState = null) {
		const sidebarUiState = uiState;
		let pendingWrite = 0;
		// Sections a narrow window folded by itself. The record goes on saying they are open until the reader
		// presses the section: a desktop state is not the window's to change.
		const keptOpen = {
			favorites: false,
			collections: false
		};
		// One gesture can change two of these at once: the entry of the collapsed rail expands the panel AND
		// opens the block it leads to. Written as two requests, each carrying the whole option, they raced -
		// whichever landed last decided, and the block came back closed. So the state is written once, after
		// the gesture that changed it is over, and what it writes is the state as it then stands.
		const flushWrite = () => {
			pendingWrite = 0;
			const state = {
				width: sidebarUiState.sidebarWidth,
				collapsed: sidebarUiState.sidebarCollapsed,
				favoritesOpen: isFavoritesSectionExpanded() || keptOpen.favorites,
				collectionsOpen: Boolean(sidebarUiState.collectionsSectionExpanded) || keptOpen.collections
			};
			if (main_core.Type.isFunction(persistState)) {
				persistState(state);
				return;
			}
			void main_core.ajax.runAction('main.userOption.saveOptions', {
				json: {
					newValues: [{
						c: 'note',
						n: 'sidebar',
						v: {
							width: state.width,
							collapsed: state.collapsed ? 'Y' : 'N',
							favoritesOpen: state.favoritesOpen ? 'Y' : 'N',
							collectionsOpen: state.collectionsOpen ? 'Y' : 'N'
						}
					}]
				}
			}).catch(() => {
				// Keep UI state even if persistence fails.
			});
		};
		const saveSidebarState = ({
			width = sidebarUiState.sidebarWidth,
			collapsed = sidebarUiState.sidebarCollapsed
		} = {}) => {
			sidebarUiState.sidebarWidth = normalizeSidebarWidth(width, sidebarUiState.sidebarMinWidth);
			sidebarUiState.sidebarCollapsed = normalizeSidebarCollapsed(collapsed);

			// The phone opens its blocks by a rule of its own (resolveInitialSections), so what it shows is not
			// the web's to keep.
			if (pendingWrite !== 0 || sidebarUiState.isMobile) {
				return;
			}
			pendingWrite = setTimeout(flushWrite, 0);
		};
		const setSidebarWidth = width => {
			sidebarUiState.sidebarWidth = normalizeSidebarWidth(width, sidebarUiState.sidebarMinWidth);
		};
		const saveSidebarWidth = width => {
			const normalizedWidth = normalizeSidebarWidth(width, sidebarUiState.sidebarMinWidth);
			sidebarUiState.sidebarWidth = normalizedWidth;
			saveSidebarState({
				width: normalizedWidth,
				collapsed: sidebarUiState.sidebarCollapsed
			});
		};
		const setSidebarMinWidth = minWidth => {
			const normalizedMin = normalizeSidebarMinWidth(minWidth);
			if (normalizedMin === sidebarUiState.sidebarMinWidth) {
				return;
			}
			sidebarUiState.sidebarMinWidth = normalizedMin;
			if (sidebarUiState.sidebarWidth < normalizedMin) {
				sidebarUiState.sidebarWidth = normalizedMin;
			}
		};
		const setSidebarCollapsed = collapsed => {
			sidebarUiState.sidebarCollapsed = normalizeSidebarCollapsed(collapsed);
			return sidebarUiState.sidebarCollapsed;
		};
		const toggleSidebarCollapsed = () => {
			sidebarUiState.sidebarCollapsed = !sidebarUiState.sidebarCollapsed;
			return sidebarUiState.sidebarCollapsed;
		};
		const setSidebarMobile = createMobileLayoutSetter(sidebarUiState, setSidebarCollapsed);

		// Not persisted, unlike its neighbours: the panel always starts collapsed on a fresh page.
		const setAiChatOpen = open => {
			sidebarUiState.aiChatOpen = Boolean(open);
			return sidebarUiState.aiChatOpen;
		};
		const keepSectionSaved = section => {
			if (Object.hasOwn(keptOpen, section)) {
				keptOpen[section] = true;
			}
		};
		const releaseSectionSaved = section => {
			if (Object.hasOwn(keptOpen, section)) {
				keptOpen[section] = false;
			}
		};
		return {
			saveSidebarState,
			keepSectionSaved,
			releaseSectionSaved,
			setSidebarWidth,
			saveSidebarWidth,
			setSidebarMinWidth,
			setSidebarCollapsed,
			toggleSidebarCollapsed,
			setSidebarMobile,
			setAiChatOpen
		};
	}
	function createStoreProxy(store) {
		return {
			// The tree is re-read by the owner of the transition - the application root - after the
			// public link password is confirmed: until then the mount data carry no names and no titles, so
			// the skeleton has nothing to unfold. No new store action appears, only a published one.
			loadCollections: () => store.actions.loadCollections(false),
			ensureChildrenLoaded: (collectionId, parentId) => store.actions.ensureChildrenLoaded(collectionId, parentId),
			findCollection: collectionId => store.queries.findCollection(collectionId),
			findLoadedDocument: (collectionId, docId) => store.queries.findLoadedDocument(collectionId, docId),
			findLoadedDocumentAnywhere: docId => store.queries.findLoadedDocumentAnywhere(docId),
			getAncestorsForDocument: docId => store.queries.getAncestorsForDocument(docId),
			hasNextChildren: (collectionId, parentId) => store.queries.hasNextChildren(collectionId, parentId),
			loadMoreChildren: (collectionId, parentId) => store.actions.loadDocuments(collectionId, parentId, true),
			// Shared counterparts: a document reached through a document-level grant has no collection
			// branch to read, its children live in the accessible-tree namespace.
			ensureSharedChildrenLoaded: (collectionId, parentId) => store.actions.prefetchSharedChildren({
				collectionId,
				id: parentId
			}),
			loadMoreSharedChildren: (collectionId, parentId) => store.actions.loadMoreSharedChildren({
				collectionId,
				id: parentId
			}),
			isDocumentLoaded: docId => store.queries.isDocumentLoadedAnywhere(docId),
			setSharedView: active => store.actions.setSharedView(active),
			setArchiveView: active => store.actions.setArchiveView(active),
			setRecycleBinView: active => store.actions.setRecycleBinView(active),
			insertCollectionLocal: collection => store.actions.insertCollectionLocal(collection),
			updateCollectionLocal: (collectionId, patch) => store.actions.updateCollectionLocal(Number(collectionId), patch),
			removeArchivedCollectionLocal: collectionId => store.actions.removeCollectionLocal(Number(collectionId)),
			isCollectionSelected: collectionId => Number(store.state.selectedCollectionId.value) === Number(collectionId),
			clearCollectionSelection: () => store.actions.clearSelection(),
			// The page of a knowledge base re-reads the block when the server turns a subscription
			// down for an object that is not in the list any more.
			reloadFavorites: () => store.actions.reloadFavorites(),
			// Star of the knowledge base page: one implementation of the gesture for every star.
			toggleFavorite: (target, hint) => store.actions.toggleFavorite(target, hint)
		};
	}

	// The "..." of the rows and the "Move article" window. Both stay out of the public circuit, as the
	// manage gestures always have; the layout of the page does not matter. `navigationState` is the registry
	// of the layers of the page: the back press of the mobile application closes the window before the drawer.
	function createMoveActions({
		publicMode,
		api,
		store,
		moveUseCase,
		moveOperations,
		navigationState,
		messages,
		moveDocumentDialog,
		rowSheet,
		lastActionService
	}) {
		return {
			isRowMenuEnabled: () => !publicMode,
			// The native sheets of the application and the record of the last action for "Undo".
			rowSheet,
			lastAction: {
				begin: (type, doc) => lastActionService.begin(type, doc),
				undo: token => lastActionService.undo(token),
				clear: token => lastActionService.clear(token),
				current: () => lastActionService.current()
			},
			openMoveDocumentDialog: async (doc, {
				route = null,
				opener = null,
				focusAfterMove = null,
				recorder = null
			} = {}) => {
				if (publicMode) {
					return false;
				}
				return moveDocumentDialog.open({
					doc,
					api,
					store,
					moveUseCase,
					route,
					layers: navigationState,
					messages,
					opener,
					focusAfterMove,
					...(recorder === null ? {} : {
						recorder
					})
				});
			},
			// "Move articles" of the page of a base: the same window for many articles, moved by `onSubmit`.
			openMoveDocumentsDialog: async (options = {}) => {
				if (publicMode) {
					return false;
				}
				return moveDocumentDialog.openMany({
					...options,
					api,
					store,
					operations: moveOperations,
					layers: navigationState,
					messages
				});
			},
			getDocumentPath: documentId => api.getDocumentPath(documentId),
			isOwnMoveOperation: (operationId, initiatorUserId) => moveOperations.isOwn(operationId, initiatorUserId)
		};
	}
	function createSidebarState(store, uiState, dragState, routeSyncService, branchWindow) {
		return createSidebarRootState({
			store,
			uiState,
			dragState,
			getRouteDocumentId: () => routeSyncService.getRouteDocumentId(),
			branchWindow
		});
	}

	// The branches a row of the tree hangs in, from its own up to the root of its base.
	function branchPathOf(store, docId) {
		const keys = [];
		let doc = store.queries.findLoadedDocumentAnywhere(docId);
		for (let depth = 0; doc && depth < 64; depth++) {
			const collectionId = Number(doc.collectionId);
			const parentId = Number(doc.parentId) > 0 ? Number(doc.parentId) : null;
			keys.push(`${collectionId}:${parentId === null ? 'root' : parentId}`);
			doc = parentId === null ? null : store.queries.findLoadedDocument(collectionId, parentId);
		}
		return keys;
	}
	function createBranchWindow(store, uiState, dragState) {
		const isExpanded = docId => store.state.expandedDocs[docId] === true;
		return new BranchWindow({
			areas: {
				collection: {
					source: {
						children: store.queries.getChildren,
						isExpanded,
						isLoading: store.queries.isLoadingChildren,
						hasNext: store.queries.hasNextChildren
					},
					rows: () => (store.state.collections.value ?? []).map(collection => ({
						docId: null,
						collectionId: Number(collection.id),
						parentId: null,
						open: Boolean(uiState.expandedCollections[Number(collection.id)])
					})),
					selectedDocId: () => Number(store.state.selectedDocId.value) || null
				},
				// The panel does not hold this tree in place, so neither does the window.
				shared: {
					source: {
						children: store.queries.getSharedChildren,
						isExpanded,
						isLoading: store.queries.isSharedChildrenLoading,
						hasNext: store.queries.hasNextSharedChildren
					},
					rows: () => (store.state.sharedRootDocs.value ?? []).map(doc => ({
						docId: Number(doc.id),
						collectionId: Number(doc.collectionId),
						parentId: Number(doc.id),
						open: isExpanded(Number(doc.id))
					})),
					selectedDocId: () => null
				}
			},
			pathOf: docId => branchPathOf(store, docId),
			pinnedDocIds: () => [store.state.selectedDocId.value, uiState.renamingDocId],
			isDragging: () => Boolean(dragState.docItem || dragState.collectionItem),
			rowHeight: () => uiState.isMobile ? MOBILE_ROW_HEIGHT : ROW_HEIGHT
		});
	}
	function createSidebarRuntime({
		router,
		emitAction,
		getRouteDocumentContext,
		reloadRouteDocumentContext,
		routeNames,
		api,
		dialog,
		dragState,
		uiState,
		store,
		messages,
		onFail,
		initialFavorites,
		hasSubscriptions,
		persistSidebarState,
		treeExpansion,
		branchWindow,
		stopBranchRelayout,
		publicMode,
		navigationState,
		moveOperations,
		moveDocumentDialog,
		rowSheet
	}) {
		const isDragging = () => Boolean(dragState.docItem || dragState.collectionItem);
		const hydrationApi = createHydrationApi(store, uiState, treeExpansion);
		// A row clicked in the tree is already in frame: scrolling it to the centre would only jerk the
		// panel away from where the pointer is. Only navigation coming from outside the tree - a direct
		// link, initial context, search, favourites, a link inside a document - has to reveal the row, and only
		// once the section and the branches it opens have grown: measured earlier, the box is a few pixels tall.
		let skipNextSelectionScroll = false;
		ui_vue3.watch(() => store.state.selectedDocId.value, newId => {
			if (skipNextSelectionScroll) {
				skipNextSelectionScroll = false;
				return;
			}
			void revealRowAfterGrowth(newId);
		}, {
			flush: 'post'
		});
		// Prune expandedCollections for ids no longer present (NONE→VIEW must enter collapsed).
		ui_vue3.watch(() => store.state.collections.value.map(c => Number(c?.id)), currentIds => {
			const presentIds = new Set(currentIds.filter(id => Number.isInteger(id) && id > 0));
			for (const key of Object.keys(uiState.expandedCollections)) {
				if (!presentIds.has(Number(key))) {
					delete uiState.expandedCollections[key];
				}
			}
		});
		const routeSyncService = new SidebarRouteSyncService({
			store,
			router,
			uiState,
			messages,
			emitAction,
			getRouteDocumentContext,
			routeNames,
			publicMode,
			hydrateFromInitialContext: hydrationApi.hydrateFromInitialContext,
			rememberPath: (collectionId, documentIds) => treeExpansion?.rememberPath(collectionId, documentIds),
			api,
			revealRow: revealRowAfterGrowth,
			// Late-bound: the actions are built below, and a section is opened only by a pass of a route.
			openSection: section => section === 'shared' ? actions.toggleSharedSection() : actions.toggleCollectionsSection()
		});
		// Routers of the unit tests are bare addresses, without guards.
		const treeScreenMemory = main_core.Type.isFunction(router?.beforeEach) ? createTreeScreenMemory({
			router,
			routeNames,
			getScroller: () => document.querySelector('.sidebar-content'),
			relayout: () => branchWindow?.layout()
		}) : null;
		const persistenceHandlers = createSidebarPersistenceHandlers(uiState, () => store.state.favoritesSectionExpanded.value, persistSidebarState);
		const collectionUseCases = new CollectionUseCases({
			api,
			dialog,
			store,
			uiState,
			messages,
			onFail,
			emitAction,
			isDragging,
			router,
			routeNames,
			getRouteDocumentContext,
			saveSidebarState: persistenceHandlers.saveSidebarState,
			treeExpansion
		});
		// Late-bound: the service of the last action is built on the use cases that read the nested articles with it.
		let lastActionService = null;
		const prepareChildren = async (doc, withNested, recorder) => lastActionService?.prepareChildren(doc, withNested, recorder) ?? null;
		const notifyRowFailure = createRowFailureNotifier({
			isMobile: () => Boolean(uiState.isMobile),
			networkContent: String(main_core.Loc.getMessage('NOTE_SIDEBAR_LOAD_FAILED') ?? ''),
			genericContent: String(messages.errorGeneric ?? '')
		});
		const documentUseCases = new DocumentUseCases({
			api,
			dialog,
			store,
			uiState,
			messages,
			onFail: error => {
				onFail(error);
				notifyRowFailure(error);
			},
			router,
			routeNames,
			isDragging,
			getRouteDocumentContext,
			reloadRouteDocumentContext,
			treeExpansion,
			layers: navigationState,
			prepareChildren,
			renameChannel: uiState.treeBranchesRenameEnabled && !publicMode && typeof BroadcastChannel === 'function' ? new BroadcastChannel('note.tree') : null
		});
		const collectionDndService = new CollectionDndService({
			dragState,
			store,
			api,
			onFail
		});
		// One move of an article for the drag, the keys and the window, with the ids the store knows as its own.
		const moveUseCase = new DocumentMoveUseCase({
			api,
			store,
			uiState,
			operations: moveOperations,
			prepareChildren
		});
		const rowActionNotify = createRowActionNotify({
			undo: token => lastActionService.undo(token),
			clear: token => lastActionService.clear(token),
			isUndoable: action => isUndoable(action, store.queries)
		});
		lastActionService = new LastActionService({
			api,
			store,
			documentUseCases,
			moveUseCase,
			notifyError: createNotifier(),
			onCommit: action => rowActionNotify.show(action)
		});
		const documentDndService = new DocumentDndService({
			dragState,
			store,
			api,
			onFail,
			uiState,
			autoExpandDelayMs: AUTO_EXPAND_DELAY_MS,
			moveUseCase
		});
		watchBoundedDragMode(store, documentDndService);
		const favoriteDndService = new FavoriteDndService({
			dragState,
			store
		});
		const keyboardMoveService = new KeyboardMoveService({
			store,
			documentDndService,
			collectionDndService
		});
		const fileDropService = new FileDropService({
			dragState,
			store,
			documentUseCases,
			onFail,
			messages
		});
		const actions = createSidebarActions({
			collectionUseCases,
			documentUseCases,
			collectionDndService,
			documentDndService,
			favoriteDndService,
			keyboardMoveService,
			fileDropService,
			messages,
			router,
			routeNames,
			isMobileLayout: () => Boolean(uiState.isMobile),
			setSidebarWidth: persistenceHandlers.setSidebarWidth,
			saveSidebarWidth: persistenceHandlers.saveSidebarWidth,
			setSidebarMinWidth: persistenceHandlers.setSidebarMinWidth,
			setSidebarCollapsed: persistenceHandlers.setSidebarCollapsed,
			toggleSidebarCollapsed: persistenceHandlers.toggleSidebarCollapsed,
			saveSidebarState: persistenceHandlers.saveSidebarState,
			keepSectionSaved: persistenceHandlers.keepSectionSaved,
			releaseSectionSaved: persistenceHandlers.releaseSectionSaved,
			setAiChatOpen: persistenceHandlers.setAiChatOpen,
			suppressSelectionScrollOnce: () => {
				skipNextSelectionScroll = true;
			},
			keepSelectedRowInSight: apply => keepSelectedRowInPlace(store.state.selectedDocId.value, apply, {
				onlyInSight: true
			}),
			rememberTreeRow: (doc, origin) => treeScreenMemory?.rememberRow({
				section: origin,
				path: [...store.queries.getAncestorChain(Number(doc?.id)).ancestors.map(ancestor => Number(ancestor.id)), Number(doc?.id)]
			}),
			recordSharedOpen: open => treeExpansion?.recordSharedOpen(open),
			moveActions: createMoveActions({
				publicMode,
				api,
				store,
				moveUseCase,
				moveOperations,
				navigationState,
				messages,
				moveDocumentDialog,
				rowSheet,
				lastActionService
			}),
			// Favorites and shared flags live in the store, the tree of bases in uiState.
			sectionsOpen: () => ({
				favorites: store.state.favoritesSectionExpanded.value === true,
				shared: store.state.sharedSectionExpanded.value === true,
				collections: uiState.collectionsSectionExpanded === true
			}),
			favoriteActions: {
				toggleFavorite: (target, hint) => store.actions.toggleFavorite(target, hint),
				loadFavoritesPage: () => store.actions.loadFavoritesPage(),
				reloadFavorites: () => store.actions.reloadFavorites(),
				retryFavorites: () => store.actions.retryFavorites(),
				setFavoritesMode: mode => store.actions.setFavoritesMode(mode),
				loadSubscriptionsPage: () => store.actions.loadSubscriptionsPage(),
				// Both of these are how the block is opened and closed, so both are where the state is
				// remembered - by the same route the width and the collapsed panel take.
				setFavoritesSectionExpanded: expanded => {
					// The mode switch forces the block open on every press, and most of those presses find it
					// open already: only a state that changed is worth a write.
					const wasExpanded = store.state.favoritesSectionExpanded.value;
					store.actions.setFavoritesSectionExpanded(expanded);
					if (store.state.favoritesSectionExpanded.value !== wasExpanded) {
						persistenceHandlers.saveSidebarState();
					}
				},
				toggleFavoritesSection: () => {
					store.actions.toggleFavoritesSection();
					persistenceHandlers.saveSidebarState();
				},
				toggleFavoriteExpanded: item => store.actions.toggleFavoriteExpanded(item),
				retryFavoriteBranch: item => store.actions.retryFavoriteBranch(item),
				refreshFavoriteCoverage: params => store.actions.refreshFavoriteCoverage(params),
				toggleFavoriteNotify: target => store.actions.toggleFavoriteNotify(target),
				setFavoriteNotify: (target, mode) => store.actions.setFavoriteNotify(target, mode),
				clearFavoriteNotify: target => store.actions.clearFavoriteNotify(target)
			}
		});
		const state = createSidebarState(store, uiState, dragState, routeSyncService, branchWindow);
		const storeProxy = createStoreProxy(store);

		// Whether the user follows anything (DTO-02). Travels with the first page and for the same reason:
		// with nothing starred it is what keeps the section - and the notifications mode - on screen.
		store.actions.hydrateHasSubscriptions(hasSubscriptions);

		// The block is painted with the rest of the sidebar, and hiding an empty one needs a
		// confirmed empty page - so its first page is there from the start: taken from the page when the
		// server rendered it in, read up front otherwise.
		if (!store.actions.hydrateFavorites(initialFavorites)) {
			void store.actions.loadFavoritesPage();
		}
		return {
			state,
			actions,
			store: storeProxy,
			messages,
			// The remembered branches are asked for at once and not waited for: the document opens in the time it
			// always did, and the branches come after it.
			bootstrap: async (options = {}) => {
				void treeExpansion?.restore();
				return routeSyncService.bootstrap(options);
			},
			syncFromRouteContext: async (withCollectionFallback = false, options = {}) => routeSyncService.syncFromRouteContext(withCollectionFallback, options),
			// Driven by the application root, which owns the layout predicate; the panel itself never
			// decides it is mobile.
			setSidebarMobile: persistenceHandlers.setSidebarMobile,
			revealCollection: async id => {
				while (!store.queries.findCollection(id) && store.state.collectionsHasNextPage.value) {
					const before = store.state.collections.value.length;
					// eslint-disable-next-line no-await-in-loop
					await store.actions.loadCollections(true, {
						throughId: id
					});
					if (store.state.collections.value.length === before) {
						break;
					}
				}
				const collection = store.queries.findCollection(id);
				if (!collection) {
					return;
				}
				if (!uiState.collectionsSectionExpanded) {
					collectionUseCases.toggleCollectionsSection();
				}
				await store.actions.selectCollection(id);
				if (!collectionUseCases.isCollectionExpanded(id)) {
					await collectionUseCases.toggleCollectionExpanded(collection);
				}
				await revealRowAfterGrowth(0, id);
			},
			hydrateInitialCollections: hydrationApi.hydrateInitialCollections,
			hydrateFromInitialContext: hydrationApi.hydrateFromInitialContext,
			...storeProxy,
			destroy: () => {
				stopBranchRelayout();
				routeSyncService.destroy();
				treeScreenMemory?.dispose();
				// The use cases hold global EventEmitter subscriptions, which outlive the mount unless they
				// are taken down here.
				documentUseCases.destroy();
				collectionUseCases.destroy();
				moveDocumentDialog.close();
				// The message of the last action goes with the mount, and its record with it.
				rowActionNotify.destroy();
				const last = lastActionService.current();
				if (last !== null) {
					lastActionService.clear(last.token);
				}
				store.destroy();
			}
		};
	}
	function createSidebarFeature({
		router,
		emitAction = () => {},
		getRouteDocumentContext = () => null,
		reloadRouteDocumentContext = null,
		routeNames = {
			home: 'home',
			document: 'document',
			search: 'search',
			shared: 'shared',
			archive: 'archive',
			recyclebin: 'recyclebin'
		},
		sidebarOptions = null,
		isMobile = false,
		notificationsEnabled = false,
		sharedTreeEnabled = false,
		treeBranchesRenameEnabled = false,
		initialFavorites = null,
		hasSubscriptions = false,
		favoritesCount = 0,
		favoritesCountCap = 0,
		subscriptionsCount = 0,
		subscriptionsCountCap = 0,
		// "Shared with me": new top-level rows, and the rows of the section - null when the page has no count.
		sharedUnreadCount = 0,
		sharedUnreadCountCap = 0,
		sharedCount = null,
		sharedCountCap = 0,
		// Public circuit only: a writer of the panel state backed by browser storage instead of
		// CUserOptions (see createSidebarPersistenceHandlers).
		persistSidebarState = null,
		publicMode = false,
		// The record of the open branches (TreeExpansionRecord), given only with the feature on.
		treeExpansionRecord = null,
		// The registry of the layers of the page (NoteNavigationState of note.app); none outside the app.
		navigationState = null,
		// The window of "Move article"; replaced only where it cannot be shown, as in the unit tests.
		moveDocumentDialog = {
			open: openMoveDocumentDialog,
			openMany: openMoveDocumentsDialog,
			close: closeMoveDocumentDialog
		},
		// The way to the native sheets of the application; replaced only in the unit tests.
		rowSheetPort = null
	}) {
		const api = new SidebarApi(new note_client.AjaxControllerClient(), {
			publicMode
		});
		const rowSheet = rowSheetPort ?? createRowSheetPort();
		const dialog = new DialogService({
			sheetPort: rowSheet
		});
		const dragState = createDragState();
		const initialSidebarWidth = normalizeSidebarWidth(main_core.Type.isPlainObject(sidebarOptions) ? sidebarOptions.width : SIDEBAR_DEFAULT_WIDTH);
		const initialSidebarCollapsed = normalizeSidebarCollapsed(main_core.Type.isPlainObject(sidebarOptions) ? sidebarOptions.collapsed : false);
		// The two blocks the panel remembers. "Shared with me" is not among them on purpose: it is closed by
		// default and reads its tree only when opened, so remembering it open would mean a request on every
		// load of the page.
		const initialSections = resolveInitialSections({
			isMobile,
			sidebarOptions,
			initialFavorites,
			favoritesCount
		});
		const uiState = createUiState(initialSidebarWidth, initialSidebarCollapsed, Boolean(isMobile), Boolean(notificationsEnabled), Boolean(sharedTreeEnabled), initialSections.collections, Boolean(treeBranchesRenameEnabled));
		const messages = buildSidebarMessages();
		// Late-bound: the service reads and writes the store built next.
		let treeExpansion = null;
		// The moves this page asked for: the store skips their pushes, the drag and the window issue them.
		const moveOperations = new MoveOperationRegistry();
		const store = createSidebarStore(api, {
			messages,
			notify: createNotifier(),
			// The favorites counters are shown only in the mode switch.
			isModeSwitchEnabled: () => note_ui_documentHistory.hasSubscriptionSurface(note_ui_documentHistory.SUBSCRIPTION_SCOPE_DOCUMENT, Boolean(uiState.notificationsEnabled)),
			publicMode,
			loadOpenBranches: treeBranchesRenameEnabled && treeExpansionRecord !== null ? (collectionId, parentId) => treeExpansion.ensureOpenBranches(collectionId, parentId) : null,
			moveOperations,
			onLoadError: createLoadErrorNotifier({
				isMobile: () => Boolean(uiState.isMobile),
				content: String(main_core.Loc.getMessage('NOTE_SIDEBAR_LOAD_FAILED') ?? ''),
				genericContent: String(messages.errorGeneric ?? '')
			})
		});
		// With the feature off every row is mounted, as before it.
		const branchWindow = treeBranchesRenameEnabled ? createBranchWindow(store, uiState, dragState) : null;
		// The rows change height with the layout: the window decides again once they are drawn at the new one.
		const stopBranchRelayout = branchWindow ? ui_vue3.watch(() => Boolean(uiState.isMobile), () => requestAnimationFrame(() => branchWindow.layout())) : () => {};
		if (treeBranchesRenameEnabled && treeExpansionRecord !== null) {
			treeExpansion = new TreeExpansionService({
				api,
				store,
				uiState,
				record: treeExpansionRecord,
				keepSelectedRowInPlace: apply => keepSelectedRowInPlace(store.state.selectedDocId.value, apply),
				isNarrow: isNarrowViewport,
				layoutWindow: () => branchWindow.layout()
			});
		}
		// Straight onto the state the block is drawn from, before anything renders: the block belongs to the
		// store (the rail reaches it from outside the component), so this is where its saved state lands.
		store.actions.setFavoritesSectionExpanded(initialSections.favorites);
		// Counters are seeded from the payload so they show before any list is read.
		store.actions.setFavoritesCount(favoritesCount, favoritesCountCap);
		store.actions.setSubscriptionsCount(subscriptionsCount, subscriptionsCountCap);
		store.actions.setSharedUnreadCount(sharedUnreadCount, sharedUnreadCountCap);
		store.actions.setSharedCount(sharedCount, sharedCountCap);
		const onFail = error => {
			// A move blocked because it would escalate subtree access gets its own "needs moderator"
			// message; everything else falls back to the server text or a generic error.
			if (error?.code === 'NOTE_MOVE_ACCESS_ESCALATION') {
				store.actions.setError(messages.moveAccessEscalation);
				return;
			}
			store.actions.setError(error?.message || messages.errorGeneric);
		};
		return createSidebarRuntime({
			router,
			emitAction,
			getRouteDocumentContext,
			reloadRouteDocumentContext,
			routeNames,
			api,
			dialog,
			dragState,
			uiState,
			store,
			messages,
			onFail,
			initialFavorites,
			hasSubscriptions: Boolean(hasSubscriptions),
			persistSidebarState,
			treeExpansion,
			branchWindow,
			stopBranchRelayout,
			publicMode: Boolean(publicMode),
			navigationState,
			moveOperations,
			moveDocumentDialog,
			rowSheet
		});
	}

	const ROOT_KEY = 'root';
	function keyOf(collectionId, parentId) {
		return `${collectionId ?? 'none'}:${parentId ?? ROOT_KEY}`;
	}

	/**
	 * The live branch as a tree for a list of cards: which nodes are open is the list's business, the
	 * documents themselves are the sidebar's. Drawn this way by the block of documents nested in a
	 * document and by the list of a knowledge base alike.
	 *
	 * A list used to pull its deeper levels through an endpoint of its own, so the same branch was
	 * read twice - once for the row in the sidebar, once for the card - and a rename or a move applied to
	 * one of them left the other showing yesterday. Reading the store makes it one branch: what the
	 * sidebar has already loaded opens here without a request, and what opens here is there too.
	 *
	 * A document reached through a personal grant keeps its children in the accessible-tree namespace,
	 * which is why every read comes in two flavours.
	 */
	function createSidebarBranchTree({
		state,
		store,
		isShared = () => false
	}) {
		const flags = ui_vue3.reactive({
			expanded: {}
		});
		const shared = () => isShared() === true;
		const itemsOf = (collectionId, parentId) => {
			const cid = Number(collectionId) || 0;
			const pid = Number(parentId) || 0;
			if (!state || cid <= 0 || pid <= 0) {
				return [];
			}
			const items = shared() ? state.getSharedChildren?.(cid, pid) : state.getChildren?.(cid, pid);
			return Array.isArray(items) ? items : [];
		};
		const loadingOf = (collectionId, parentId) => {
			const cid = Number(collectionId) || 0;
			const pid = Number(parentId) || 0;
			if (!state || cid <= 0 || pid <= 0) {
				return false;
			}
			return shared() ? state.isSharedChildrenLoading?.(cid, pid) === true : state.isLoadingChildren?.(cid, pid) === true;
		};
		const hasNextOf = (collectionId, parentId) => {
			const cid = Number(collectionId) || 0;
			const pid = Number(parentId) || 0;
			if (!state || cid <= 0 || pid <= 0) {
				return false;
			}
			return shared() ? state.hasNextSharedChildren?.(cid, pid) === true : state.hasNextChildren?.(cid, pid) === true;
		};
		const load = (collectionId, parentId) => {
			const cid = Number(collectionId) || 0;
			const pid = Number(parentId) || 0;
			if (!store || cid <= 0 || pid <= 0) {
				return;
			}
			if (shared()) {
				void store.ensureSharedChildrenLoaded?.(cid, pid);
				return;
			}
			void store.ensureChildrenLoaded?.(cid, pid);
		};
		return {
			level(collectionId, parentId) {
				return {
					expanded: flags.expanded[keyOf(collectionId, parentId)] === true,
					loading: loadingOf(collectionId, parentId),
					cursor: hasNextOf(collectionId, parentId) ? {
						store: true
					} : null,
					items: itemsOf(collectionId, parentId)
				};
			},
			children(node) {
				return itemsOf(node?.collectionId ?? null, node?.documentId ?? null);
			},
			isExpanded(node) {
				return flags.expanded[keyOf(node?.collectionId ?? null, node?.documentId ?? null)] === true;
			},
			toggle(node) {
				const collectionId = node?.collectionId ?? null;
				const parentId = node?.documentId ?? null;
				const key = keyOf(collectionId, parentId);
				const open = flags.expanded[key] !== true;
				flags.expanded[key] = open;
				if (open) {
					// A no-op on a branch the sidebar already holds.
					load(collectionId, parentId);
				}
			},
			ensure(collectionId, parentId = null) {
				if (flags.expanded[keyOf(collectionId, parentId)] === true) {
					load(collectionId, parentId);
				}
			},
			loadMore(collectionId, parentId = null) {
				const cid = Number(collectionId) || 0;
				const pid = Number(parentId) || 0;
				if (!store || cid <= 0 || pid <= 0 || loadingOf(cid, pid)) {
					return;
				}
				if (shared()) {
					void store.loadMoreSharedChildren?.(cid, pid);
					return;
				}
				void store.loadMoreChildren?.(cid, pid);
			},
			reset() {
				// Only the open flags are ours to drop: the documents belong to the sidebar and stay.
				flags.expanded = {};
			}
		};
	}

	exports.DialogService = DialogService;
	exports.NoteEvent = NoteEvent;
	exports.NoteRailOwner = NoteRailOwner;
	exports.SidebarRootComponent = SidebarRootComponent;
	exports.createRowSheetPort = createRowSheetPort;
	exports.createSidebarBranchTree = createSidebarBranchTree;
	exports.createSidebarFeature = createSidebarFeature;
	exports.requestTemplates = requestTemplates;

})(this.BX.Note.Sidebar = this.BX.Note.Sidebar || {}, BX, BX.Main, BX.Vue3, BX.UI.IconSet, window, window, BX.UI.Accessibility, BX.Note, BX.Note.Ui, BX.Note.Ui, BX.UI.System.Tooltip, BX.Note.Ui, BX.SidePanel, BX.Note.Permissions, BX.Note.Ui, BX.UI.Notification, BX.Vue3.Components, BX.UI, BX.Note.Ui, BX.Note.Ui, BX.Event, BX.Note, BX.Note.Core, BX.Note.Ui, BX, BX.UI, BX.UI.Dialogs, BX.UI.System, BX.UI.System.Checkbox);
//# sourceMappingURL=sidebar.bundle.js.map
