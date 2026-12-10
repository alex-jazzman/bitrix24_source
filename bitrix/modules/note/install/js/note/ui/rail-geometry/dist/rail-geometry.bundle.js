/* eslint-disable */
this.BX = this.BX || {};
this.BX.Note = this.BX.Note || {};
(function (exports) {
	'use strict';

	/*
	 * Width limit and placement mode of the chat panel.
	 *
	 * The two numbers below are copies, and they have to be: `--note-history-width` is declared locally
	 * on `.note-version-timeline` and is not readable from outside, and the comfortable document width
	 * is a CSS variable of note.editor. Keep them here, in one block, with their sources — if the
	 * column's width ever changes, DOC_COMFORT_WIDTH must be changed by hand, there is no link in code.
	 * (editor.css duplicates the timeline width as the fallback of --note-rail-width, so the precedent
	 * exists.)
	 */

	// editor.css — :root { --note-document-width: 680px }
	const DOC_COMFORT_WIDTH = 680;

	// document-history/src/style.css (--note-history-width), the widest rail resident of a fixed width:
	// ui/hotkeys/src/style.css (--note-hotkeys-panel-width) is narrower, so the document keeps more next
	// to it.
	const RAIL_PANEL_WIDTH = 380;
	const PANEL_MIN_WIDTH = 320;

	// Q-1: the width every open starts from. The panel is resizable, but the width is deliberately not
	// persisted anywhere — a drag lives until the page is reloaded, and then this number is back. Its
	// origin is the portal's own right panel (intranet airtemplate.php:237), from the time the setting
	// was shared; the setting itself is no longer read or written.
	const PANEL_WIDTH = 360;

	/**
	 * What the document keeps when a rail resident is open: its whole comfortable column. The column is
	 * narrow enough that giving part of it to the panel would leave too short a line, so a window that
	 * cannot hold both lays the panel over the document instead. The panel's limit is derived from what
	 * is left after this guarantee — not as a share of the window — which is why on a wide window the
	 * chat can go considerably wider than the timeline.
	 */
	const DOC_FLOOR = DOC_COMFORT_WIDTH;
	function clamp(min, value, max) {
		return Math.max(min, Math.min(max, value));
	}

	// Geometry is read from live layout, so a missing or broken value is normal input. Without this
	// every arithmetic result would silently become NaN, and NaN written into a CSS variable collapses
	// the panel to zero without a single error in the console.
	function toNumber(value) {
		const number = Number(value);
		return Number.isFinite(number) ? number : 0;
	}

	/**
	 * @param viewportWidth documentElement.clientWidth — NOT window.innerWidth, which includes the
	 *   scrollbar and would shift the overlay threshold by its width.
	 * @param sidebarWidth effective navigation width, i.e. the logo width when it is collapsed.
	 * @param desiredWidth width asked for by the current drag; 0 or absent means "no drag yet, open at
	 *   PANEL_WIDTH". Nothing outside the live gesture ever passes a value here — the width is not
	 *   stored, so there is no saved number to feed in.
	 */
	function resolveRailGeometry({
		viewportWidth,
		sidebarWidth,
		desiredWidth
	}) {
		const desired = toNumber(desiredWidth) > 0 ? toNumber(desiredWidth) : PANEL_WIDTH;
		const available = Math.max(0, toNumber(viewportWidth) - toNumber(sidebarWidth));
		const maxPanelWidth = available - DOC_FLOOR;
		if (maxPanelWidth >= PANEL_MIN_WIDTH) {
			return {
				mode: 'inline',
				width: clamp(PANEL_MIN_WIDTH, desired, maxPanelWidth),
				maxWidth: maxPanelWidth
			};
		}
		return {
			mode: 'overlay',
			// The outer min() is required: on a very narrow window the panel minimum exceeds the space
			// available, and without it the panel ends up wider than the row and gets clipped by its
			// overflow instead of simply taking whatever is left.
			width: Math.min(available, Math.max(PANEL_MIN_WIDTH, desired)),
			maxWidth: available
		};
	}

	exports.DOC_COMFORT_WIDTH = DOC_COMFORT_WIDTH;
	exports.DOC_FLOOR = DOC_FLOOR;
	exports.PANEL_MIN_WIDTH = PANEL_MIN_WIDTH;
	exports.PANEL_WIDTH = PANEL_WIDTH;
	exports.RAIL_PANEL_WIDTH = RAIL_PANEL_WIDTH;
	exports.resolveRailGeometry = resolveRailGeometry;

})(this.BX.Note.Ui = this.BX.Note.Ui || {});
//# sourceMappingURL=rail-geometry.bundle.js.map
