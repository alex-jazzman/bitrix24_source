// The section can open with an intro cover - the host plays a short clip natively OVER the map
// (its own WebView forbids script-started <video> playback, and a native cover also hides the
// WebView's white pre-paint and the host's own floating controls). While the cover runs, the routes
// load and draw underneath; the page's part of the choreography is to hold its markers hidden and
// drop them into place when the host says the cover is gone (the INTRO_REVEAL command).
export const INTRO_HOLD_PARAM = 'introHold';

// Two ways for held markers to arrive, and which one is right depends on what the marker means.
//   SCATTER - the section opening. Everything on the map bursts out of the middle of the screen and
//             flies to its place, nearest first. Used for the intro cover's hand-over, where the map
//             is being introduced and there is nothing on it yet for the motion to contradict.
//   DROP    - a route opening under the user's tap. The points fall a short way onto the line that is
//             about to grow through them, so they have to land ON that line: sending them out from
//             the centre of the screen would cross the path they belong to.
export const INTRO_REVEAL_MODE = {
	SCATTER: 'scatter',
	DROP: 'drop',
};

// Once the cover is gone the markers fall onto the map: from this far above their place, over this
// long, accelerating into the landing. The numbers live in check-in-map.css as literals (a stylesheet
// cannot read exports); intro-overlay.test.js pins the two in step.
export const INTRO_DROP_OFFSET_PX = 30;
export const INTRO_DROP_DURATION_MS = 140;

// The scatter's own numbers, mirrored in check-in-map.css the same way. The flight is long enough to
// be read as a flight rather than a jump, and the stagger spreads the start times across the burst by
// distance - the marker nearest the middle leaves first, the farthest last, so the whole thing reads
// as one wave going outwards instead of every marker moving at once.
export const INTRO_SCATTER_DURATION_MS = 900;
export const INTRO_SCATTER_STAGGER_MS = 260;

// Custom properties the reveal writes onto each marker: where its flight starts (a vector back to the
// middle of the map) and when it starts. The animation itself is in the stylesheet and reads them.
export const SCATTER_X_PROPERTY = '--ci-scatter-x';
export const SCATTER_Y_PROPERTY = '--ci-scatter-y';
export const SCATTER_DELAY_PROPERTY = '--ci-scatter-delay';

const MARKER_SELECTOR = '.maplibregl-marker';

// How long the drop-in stays armed after the reveal: markers whose data lands a beat late still fall
// into place instead of popping in. Long enough for a slow route load, short enough that a pan around
// the map minutes later does not rain markers.
export const INTRO_REVEAL_WINDOW_MS = 6000;

// The reveal command comes from the host when its cover finishes. If it never comes - the host died
// mid-intro, the bridge dropped the message - the day must not stay hidden forever: the hold lets go
// on its own after this long. Comfortably past any clip the design would ship (~5s) plus its fade.
export const INTRO_HOLD_FALLBACK_MS = 12000;

// While the cover runs the markers are on the map but not yet "delivered" - they hide under this
// class and fall in when it is swapped for the reveal class (see check-in-map.css).
export const INTRO_HOLD_CLASS = 'ci-intro-hold';
export const INTRO_REVEAL_CLASS = 'ci-intro-reveal';
export const INTRO_SCATTER_CLASS = 'ci-intro-scatter';

/**
 * Measures every held marker against the middle of the map and writes its flight onto it: the vector
 * back to that middle, which is where the marker starts, and a delay proportional to how far out it
 * stands.
 *
 * Reads every rectangle before writing a single property, so the burst costs one layout pass instead
 * of one per marker. Markers the zoom has collapsed are display:none and measure 0x0 - they are
 * skipped rather than sent flying from a corner.
 *
 * @param {HTMLElement} container
 */
function applyScatterVectors(container)
{
	const box = container.getBoundingClientRect();
	const centerX = box.left + (box.width / 2);
	const centerY = box.top + (box.height / 2);

	const flights = [];
	container.querySelectorAll(MARKER_SELECTOR).forEach((marker) => {
		const rect = marker.getBoundingClientRect();
		if (rect.width === 0 && rect.height === 0)
		{
			return;
		}

		const dx = rect.left + (rect.width / 2) - centerX;
		const dy = rect.top + (rect.height / 2) - centerY;
		flights.push({ marker, dx, dy, distance: Math.hypot(dx, dy) });
	});

	const farthest = flights.reduce((max, flight) => Math.max(max, flight.distance), 0);

	flights.forEach(({ marker, dx, dy, distance }) => {
		const share = farthest > 0 ? distance / farthest : 0;
		marker.style.setProperty(SCATTER_X_PROPERTY, `${-dx}px`);
		marker.style.setProperty(SCATTER_Y_PROPERTY, `${-dy}px`);
		marker.style.setProperty(SCATTER_DELAY_PROPERTY, `${Math.round(share * INTRO_SCATTER_STAGGER_MS)}ms`);
	});
}

function clearScatterVectors(container)
{
	container.querySelectorAll(MARKER_SELECTOR).forEach((marker) => {
		marker.style.removeProperty(SCATTER_X_PROPERTY);
		marker.style.removeProperty(SCATTER_Y_PROPERTY);
		marker.style.removeProperty(SCATTER_DELAY_PROPERTY);
	});
}

/**
 * Whether the host opened the page under an intro cover and expects it to hold the markers.
 *
 * @param {string} search the page's location.search
 * @returns {boolean}
 */
export function isIntroHoldRequested(search)
{
	return new URLSearchParams(typeof search === 'string' ? search : '').get(INTRO_HOLD_PARAM) === 'Y';
}

// Two things can be holding the very same markers back at the very same time: the cover the section
// opens under, and a day opened under the reader's tap while that cover is still up (MARKERS_HOLD).
// They hold by one class on one container, so the class cannot belong to whichever of them wrote it -
// the first to let go would uncover markers the other one is still hiding, and the one left holding
// would then play its arrival over a day that has been standing on the screen for seconds. The class
// belongs to the CONTAINER: it goes on with the first hold taken and comes off with the last one
// released, and the arrival is played once, by the release that empties the set.
const holdsByContainer = new WeakMap();

// The arrival class a delivery has left on the container, and the timer that takes it off at the end of its
// window (deliverMarkers). A hold taken while that window is open ends it at once (closeArrival).
const arrivalsByContainer = new WeakMap();

/**
 * Takes the class of the latest arrival off the container before its window is over, together with the timer
 * that would have done it. The next arrival must not share the container with it: while both classes stand
 * the stylesheet's later rule wins, so the newer arrival would play the older one's animation, started on
 * markers still held - and taking the older class off on its own timer would switch the markers standing by
 * then to the newer arrival, played over a day that has been on the screen for seconds.
 *
 * @param {HTMLElement} container
 */
function closeArrival(container)
{
	const arrival = arrivalsByContainer.get(container);
	if (!arrival)
	{
		return;
	}

	arrivalsByContainer.delete(container);
	clearTimeout(arrival.timer);
	container.classList.remove(arrival.revealClass);
	if (arrival.revealClass === INTRO_SCATTER_CLASS)
	{
		clearScatterVectors(container);
	}
}

/**
 * Plays the arrival of the whole held set. Called once per hold, by the release that let the last hold
 * go, so what is delivered here is every marker standing under the class.
 *
 * @param {HTMLElement} container
 * @param {string} mode one of INTRO_REVEAL_MODE
 */
function deliverMarkers(container, mode)
{
	const isScatter = mode === INTRO_REVEAL_MODE.SCATTER;

	// The vectors are measured while the hold still owns the markers, i.e. against the places they
	// are standing in. Held markers are hidden by visibility rather than display for exactly this:
	// their boxes are real and measurable before anything of them is shown.
	if (isScatter)
	{
		applyScatterVectors(container);
	}

	const revealClass = isScatter ? INTRO_SCATTER_CLASS : INTRO_REVEAL_CLASS;
	container.classList.remove(INTRO_HOLD_CLASS);
	container.classList.add(revealClass);
	arrivalsByContainer.set(container, {
		revealClass,
		timer: setTimeout(() => closeArrival(container), INTRO_REVEAL_WINDOW_MS),
	});
}

/**
 * Holds the markers for the length of the host's intro cover and delivers them on reveal.
 *
 * A hold taken while another one is still on the container joins it rather than replaces it: the
 * markers stay hidden until every hold has been released, and they arrive once, on the last release.
 * A hold taken in the window of an earlier arrival ends that window (closeArrival).
 *
 * @param {Object} options
 * @param {HTMLElement} options.container the map's container - classes that hold and deliver the
 *   markers go here
 * @param {string} [options.mode] one of INTRO_REVEAL_MODE; see it for which arrival suits what
 * @param {Function} [options.onReveal] called once when this hold releases, even if another hold remains
 * @returns {{reveal: Function}} handle the INTRO_REVEAL command calls; idempotent, and called by the
 *   fallback timer when the command never arrives. It releases THIS hold; the markers arrive when the
 *   last hold on the container has been released
 */
export function startIntroHold({ container, mode = INTRO_REVEAL_MODE.DROP, onReveal })
{
	const held = holdsByContainer.get(container) ?? { holders: new Set(), mode };
	// The newest reason to hold is the one that decides how the set arrives, and it keeps deciding after
	// its own release: a route hold means a line has been drawn through these markers while they were
	// hidden, and points that belong to a line have to land ON it. The opening burst would send them out
	// of the middle of the screen, across that very line (see INTRO_REVEAL_MODE).
	held.mode = mode;
	holdsByContainer.set(container, held);

	const holder = {};
	held.holders.add(holder);
	closeArrival(container);
	container.classList.add(INTRO_HOLD_CLASS);

	let isReleased = false;
	const reveal = () => {
		if (isReleased)
		{
			return;
		}

		isReleased = true;
		held.holders.delete(holder);
		if (held.holders.size === 0)
		{
			holdsByContainer.delete(container);
			deliverMarkers(container, held.mode);
		}

		onReveal?.();
	};

	setTimeout(reveal, INTRO_HOLD_FALLBACK_MS);

	return { reveal };
}
