import './css/check-in-map.css';
import { doesRouteFitView } from './heading-visibility';
import { selectHeadingArrows } from './heading-spacing';
import { findClearHeadings } from './heading-clearance';
import { findHeadingsWithinStretch } from './heading-stretch';
import { isIntroHoldRequested, startIntroHold, INTRO_REVEAL_MODE } from './intro-overlay';
import { Factory } from 'location.source';
import { CheckInMapEventType, CheckinMapCommandType } from 'location.core';
import { MarkerType } from './marker-type';
import { buildIconKey } from './icon-key';
import { MarkerIconFactory, OFFICE_PLATE_MAX_FACES } from './marker-icon-factory';
import { ClusterIconFactory, CLUSTER_MAX_SHOWCASE_MEMBERS } from './cluster-icon-factory';
import { ClusterShowcase } from './cluster-showcase';
import { attachPhotoFallback } from './photo-fallback';
import {
	CI_XN_ZOOM_THRESHOLD,
	CI_TREMBLE_CYCLE_S,
	CI_MARKER_SIZE,
	CI_OFFICE_PIN,
	PLATE_MIN_ZOOM,
} from './checkin-tokens';
import {
	collapseThreshold,
	collectCollapseAvatars,
	collectCollapsePins,
	collectCollapsePoints,
	shouldCollapseAt,
} from './route-collapse';

const MAP_CONTAINER_SELECTOR = '#check-in-map';

attachPhotoFallback(document);

// Hides everything the engine draws while the map stands on a stand-in centre (see init).
const STAND_IN_CENTER_CLASS = 'ci-stand-in-center';
// What the camera writes on the container: `far` hides the xN of a stack, `collapsed` takes the route's
// own figures off the map (see applyZoomState). Named rather than written in place because a new map has
// to take them back off as surely as a camera puts them on (see forgetPreviousMap).
const ZOOM_FAR_CLASS = 'ci-zoom-far';
const ZOOM_COLLAPSED_CLASS = 'ci-zoom-collapsed';
// A tap is a choice of an object, not a move of the map, and a finger resting on the glass jitters by
// a pixel or two - so the touch has to travel before the gesture counts as one. This is the usual slop
// of a drag.
const MANUAL_MOVE_SLOP_PX = 10;

// A drag holds the finger down for seconds and raises touchmove at the frame rate. The host only needs
// to know that the user has taken the map over, so the frames of one gesture are coalesced into windows
// this long. The window belongs to the gesture alone: a press of a control is a single call, and a window
// over it would take the report away rather than thin it out (see reportManualMove).
const GESTURE_REPORT_WINDOW_MS = 300;

// The commands with a button of the map's own control column behind them. Those buttons are drawn by the
// native component on top of the webview, so the press itself never reaches this page - the command is
// the whole of what the page gets to read it by. Pressing one is the user taking the camera over just as
// a drag is. Everything else the host sends is the host drawing its own scene, the frames of the camera
// it follows the live marker with included, and must stay silent.
const USER_CAMERA_COMMANDS = new Set([
	CheckinMapCommandType.ZOOM_IN,
	CheckinMapCommandType.ZOOM_OUT,
	CheckinMapCommandType.FIT_TO_LAYERS,
]);

// The hold choreography by the names the host sends it over the bridge (CommandType of layout/ui/map in
// mobile). The page ships apart from location.core and may run with a core that predates these commands:
// its enum has no keys for them then, and a missed MARKERS_DROP would leave the day hidden until the
// hold's own fallback. The core's name is followed whenever it has one.
const HOLD_COMMAND_WIRE_NAMES = {
	INTRO_REVEAL: 'introReveal',
	MARKERS_HOLD: 'markersHold',
	MARKERS_DROP: 'markersDrop',
};

const holdCommandName = (key) => CheckinMapCommandType[key] ?? HOLD_COMMAND_WIRE_NAMES[key];

/**
 * Where the touches sit and how widely they are spread. A drag moves the centre; a pinch changes the
 * spread while the centre may not move at all. Together they cover every gesture that moves the camera,
 * and a single still finger answers neither. The count comes along because both readings are averages
 * over the touches that are down: comparing two of them taken over a different number of fingers
 * measures the change of the hand and not a move of the map.
 * @returns {?{x: Number, y: Number, spread: Number, count: Number}}
 */
const getTouchGeometry = (touches) => {
	const points = Array.from(touches ?? []);
	if (points.length === 0)
	{
		return null;
	}

	const x = points.reduce((sum, point) => sum + point.clientX, 0) / points.length;
	const y = points.reduce((sum, point) => sum + point.clientY, 0) / points.length;
	const spread = points.reduce(
		(sum, point) => sum + Math.hypot(point.clientX - x, point.clientY - y),
		0,
	) / points.length;

	return { x, y, spread, count: points.length };
};

// Every marker the route puts on the map. They stand at its two extremes and all along it, so the box
// they span together is a good enough stand-in for how much of the screen the route takes. The heading
// arrows cannot be among them however the list grows: they are a symbol layer of the engine and not dom
// nodes at all, so they can no longer end up deciding their own visibility.
const ROUTE_MARKER_SELECTOR = [
	'.ci-start-dot-marker',
	'.ci-finish-marker',
	'.ci-avatar-marker',
	'.ci-route-end-marker',
	'.ci-num-pin-marker',
	'.ci-auto-dot-marker',
	'.ci-stack-marker',
].join(', ');
// The pins taking turns in the shiver queue, and the container property that tells them how wide
// one turn is (see .ci-avatar--tremble in check-in-map.css).
const TREMBLE_MARKER_SELECTOR = '.ci-avatar--tremble';
const TREMBLE_SLOT_PROPERTY = '--ci-tremble-slot';

// A camera report to the host, debounced past the pinch: the host regroups the route's stacks by the
// zoom the map actually stands at, both ways - a tap-zoom that spread a group apart is undone by
// zooming back out. The name is a literal over the bridge, like 'layerClicked': the host matches it
// verbatim (layout/ui/map forwards every event, its enum has no CAMERA_CHANGED).
const CAMERA_CHANGED_EVENT = 'cameraChanged';
const CAMERA_CHANGED_DEBOUNCE_MS = 300;

// While a route is being delivered - markers landing, layers growing, the camera fitting - the
// heading arrows are candidates without a settled screen to be judged against, and they spray the
// route like debris. They stay down until the traffic has been quiet for this long.
const HEADING_SETTLE_MS = 900;

class CheckInMap
{
	#touchAnchor = null;
	#lastGestureReportAt = 0;

	constructor()
	{
		this.mapService = null;
		this.standsOnStandInCenter = false;
		// The route figures currently on the map, kept across ADD/REMOVE/CLEAR: whether they should come
		// off at this camera is a fact about THEIR spacing and THEIR boxes (route-collapse), so the map
		// has to know where they are and what each is drawn as - their DOM boxes are no use, a collapsed
		// marker is display:none and measures 0x0.
		this.collapsePointsById = new Map();
		// The markers a day could be left standing on - the employee's pin, or the finish disc a closed day
		// ends on instead - kept the same way and for the same reason: the collapse hands the day over to
		// one of them, so whether there is one to hand it to is a part of the decision (see applyZoomState).
		this.collapsePinIds = new Set();
		// The you-are-here avatars by id: a live day collapses only once they touch its figures.
		this.collapseAvatarsById = new Map();
		// Recomputed on every change to the markers and only compared against on a zoom.
		this.collapseThreshold = null;
		// The zoom the camera last stopped at, so a change to the MARKERS re-judges the collapse without
		// waiting for the next zoom event.
		this.lastZoom = null;
		// The zoom of the latest frame of a zoom still in progress, null once it ends: until then a change
		// to the markers is judged at it, not at lastZoom (see refreshZoomState).
		this.frameZoom = null;
		// The two states the heading arrows are held down by, kept as facts rather than as container
		// classes: the arrows are a layer of the engine now, and no stylesheet reaches a layer.
		this.routePointsCollapsed = false;
		this.headingsSettling = false;
		// The host's intro cover, when it opened the page under one: the markers hide behind its hold
		// class from the very first render, and drop into place on the INTRO_REVEAL command.
		this.introHold = null;
		this.clusterShowcase = new ClusterShowcase();
		// The route-appear hold: the host holds the markers of an opening route (MARKERS_HOLD), lets
		// the camera fit, and drops them (MARKERS_DROP) before the line starts growing. It can lie over
		// the intro's hold - the cover need not be gone before a day is opened - and the two are counted
		// against the container rather than owning its class each: the markers stay hidden until both
		// have let go (see startIntroHold).
		this.routeHold = null;
		this.cameraEventTimer = null;
		this.headingSettleTimer = null;
		this.subscribeToEvents();
		this.#subscribeToManualMove();
		this.startIntroHoldWhenRequested();
	}

	// Gestures that move the camera by hand are reported to the host, so it can drop a mode of its own
	// that keeps the camera elsewhere. The listeners capture: the engine handles these events on its
	// own canvas inside the container, and a bubbling listener would be at its mercy.
	#subscribeToManualMove()
	{
		const container = document.querySelector(MAP_CONTAINER_SELECTOR);
		if (!container)
		{
			return;
		}

		const options = { capture: true, passive: true };
		container.addEventListener('touchstart', this.#onTouchStart, options);
		container.addEventListener('touchmove', this.#onTouchMove, options);
		container.addEventListener('wheel', this.#onWheel, options);
	}

	// Every gesture starts here, a second finger landing mid-drag included: the anchor is rebuilt from
	// the touches that are down now, so a pinch is measured from where it began rather than from where
	// the first finger landed.
	#onTouchStart = (event) => {
		this.#touchAnchor = getTouchGeometry(event.touches);
	};

	#onTouchMove = (event) => {
		const anchor = this.#touchAnchor;
		const current = getTouchGeometry(event.touches);
		if (!anchor || !current)
		{
			return;
		}

		// A finger lifted out of a pinch takes the centre halfway to the finger that stays and drops the
		// spread to zero - a jump well past the slop, with the map never touched. touchstart covers the
		// opposite direction; this covers the lift, and the gesture goes on being measured from where the
		// hand now is.
		if (current.count !== anchor.count)
		{
			this.#touchAnchor = current;

			return;
		}

		const hasMoved = Math.hypot(current.x - anchor.x, current.y - anchor.y) > MANUAL_MOVE_SLOP_PX
			|| Math.abs(current.spread - anchor.spread) > MANUAL_MOVE_SLOP_PX;

		if (hasMoved)
		{
			this.#reportGesture();
		}
	};

	#onWheel = () => {
		this.#reportGesture();
	};

	// A gesture goes on raising events for as long as the hand is on the glass, and the host learns nothing
	// from the frames that follow the first one.
	#reportGesture()
	{
		const now = Date.now();
		if (now - this.#lastGestureReportAt < GESTURE_REPORT_WINDOW_MS)
		{
			return;
		}

		this.#lastGestureReportAt = now;
		this.#reportManualMove();
	}

	#reportManualMove()
	{
		// eslint-disable-next-line no-undef
		BXNativeBridge?.sendEvent(CheckInMapEventType.MAP_MOVED_BY_USER, {});
	}

	/**
	 * The host may open the page under an intro cover it plays natively over the map (see
	 * intro-overlay). The hold starts here, before INIT_MAP arrives, so no marker of the first render
	 * is ever seen standing - they all arrive with the drop.
	 */
	startIntroHoldWhenRequested()
	{
		const container = document.querySelector(MAP_CONTAINER_SELECTOR);
		// Clusters are the engine's to create and recreate; the showcase learns of them from the DOM.
		this.clusterShowcase.observe(container);
		if (!container || !isIntroHoldRequested(window.location.search))
		{
			return;
		}

		this.introHold = startIntroHold({
			container,
			mode: INTRO_REVEAL_MODE.SCATTER,
			onReveal: () => {
				this.introHold = null;
				if (this.mapService)
				{
					this.setPageBackground();
				}
			},
		});
	}

	trackCollapsePoints(markers)
	{
		collectCollapsePoints(markers).forEach((place, id) => this.collapsePointsById.set(id, place));
		collectCollapsePins(markers).forEach((id) => this.collapsePinIds.add(id));
		// An id re-sent as another marker is no avatar any more.
		const avatars = collectCollapseAvatars(markers);
		(Array.isArray(markers) ? markers : []).forEach((marker) => {
			const id = String(marker?.id);
			if (!avatars.has(id))
			{
				this.collapseAvatarsById.delete(id);
			}
		});
		avatars.forEach((coords, id) => this.collapseAvatarsById.set(id, coords));
		this.refreshCollapseThreshold();
		this.refreshZoomState();
	}

	refreshCollapseThreshold()
	{
		this.collapseThreshold = collapseThreshold(
			[...this.collapsePointsById.values()],
			[...this.collapseAvatarsById.values()],
		);
	}

	/**
	 * Collapsing is a trade, so a day with no marker to be handed to is never collapsed (see
	 * applyZoomState).
	 * @param {number} zoom
	 * @returns {boolean}
	 */
	isCollapsedAt(zoom)
	{
		return this.collapsePinIds.size > 0 && shouldCollapseAt(zoom, this.collapseThreshold);
	}

	// In the course of a zoom only the collapse is judged, at its latest frame: the rest waits for the end.
	refreshZoomState()
	{
		if (Number.isFinite(this.frameZoom))
		{
			this.applyCollapseFrame(this.frameZoom);

			return;
		}

		if (Number.isFinite(this.lastZoom))
		{
			this.applyZoomState(this.lastZoom);
		}
	}

	/**
	 * The section can be opened before the first GPS fix - geolocation switched on while it was already
	 * loading - and then the host command carries no centre. No engine builds a map without one, so the
	 * portal region point from the page bootstrap stands in. That point is a place the user has nothing
	 * to do with, so the map is held out of sight until a camera command lands it on real coordinates
	 * (see revealMap); until then the container shows its own background, the same colour the host
	 * paints behind the WebView.
	 */
	init(props)
	{
		const hasHostCenter = this.isValidCenter(props?.mapCenter);
		const mapCenter = hasHostCenter ? props.mapCenter : this.getDefaultMapCenter();
		if (!this.isValidCenter(mapCenter))
		{
			console.error('INIT_MAP carries no map center and the page has no default point');

			return;
		}

		const preparedProps = { ...this.getPreparedProps(props), mapCenter };

		// A previous map would otherwise stay alive in the same container, and the MapLibre engine keeps
		// its tile protocol in a global registry - it has to release it before the new map registers one.
		// The reference goes whatever the engine does on the way out, so a destroy that throws leaves the
		// next INIT_MAP a clean slate instead of a service half torn down.
		try
		{
			this.mapService?.destroy();
		}
		finally
		{
			this.mapService = null;
			// The clusters of that map went with it, so the showcase cycles running on them stop here
			// rather than at their next step, a rest period later. The container outlives the map: the
			// showcase goes straight back to watching it for the clusters the new map will draw.
			this.clusterShowcase.dispose();
			this.clusterShowcase.observe(document.querySelector(MAP_CONTAINER_SELECTOR));
			this.forgetPreviousMap();
		}

		this.setStandInCenter(!hasHostCenter);

		const mapService = this.createMapService();
		// Kept before init() so that an initialisation that throws still releases its resources on the
		// next INIT_MAP.
		this.mapService = mapService;
		// The page takes two camera events from the engine, and the end of a pan is neither: a pan leaves the
		// spacing of the heading arrows and the size of the day as they were, so it has nothing to pick again
		// (see applyHeadingState). The end of a zoom picks the arrows again (applyZoomState) together with
		// everything else that goes by the zoom.
		mapService.onZoomChanged = (zoom) => {
			this.applyZoomState(zoom);
			this.notifyCameraChanged(zoom);
		};

		// Optional: an engine that reports no frames leaves the collapse to the end of the zoom.
		mapService.onZoomFrame = (zoom) => this.applyCollapseFrame(zoom);

		// The end of a turn or a tilt picks the arrows again and does nothing else: the zoom is as it was, so
		// there are no points to collapse and nothing to report to the host, which regroups by the zoom. On a
		// tilted camera the pass picks them without the crossing rule, the stretch rule and the overlap of arrows,
		// which the engine answers nothing for while the map is tilted (see findPlaceableHeadings).
		mapService.onBearingOrPitchChanged = () => {
			this.applyHeadingState();
		};
		mapService.init(preparedProps);
		if (!this.introHold)
		{
			this.setPageBackground();
		}
		// INIT itself may carry the first markers of the new map. What the previous one had was let go of
		// before this one was built (see forgetPreviousMap).
		this.trackCollapsePoints(props?.markers);
	}

	setPageBackground()
	{
		const container = document.querySelector(MAP_CONTAINER_SELECTOR);
		if (!container)
		{
			return;
		}

		const backgroundColor = getComputedStyle(container).backgroundColor;
		// The full-page paint stays behind the map and its native intro cover.
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-style
		document.documentElement.style.backgroundColor = backgroundColor;
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-style
		document.body.style.backgroundColor = backgroundColor;
	}

	/**
	 * Lets go of everything the map just released left behind, so that what an INIT_MAP builds on is what
	 * the first INIT_MAP of the page builds on.
	 *
	 * The figures and the pins were the old map's, and so is every answer read off them: the camera the
	 * collapse was last judged at, the collapse itself and the classes it wrote on the container. Kept,
	 * they are handed straight to the new route - trackCollapsePoints judges it there and then, and the
	 * engine has not said where its camera stands yet (a MapLibre map reports its first zoom on the `load`
	 * that comes later). So a day would be taken off the map, or held on it, by the scale of a map that no
	 * longer exists; on a first INIT nothing is judged until the engine speaks, and that is what this
	 * restores.
	 *
	 * The clocks are the old map's too, and they are what outlives it by itself. The settle clock holds the
	 * arrows of the new route down for a quiet time counted from the old one's traffic, and then fires into
	 * the new map. The camera report is worse than late: the host regroups the route it is holding by the
	 * zoom it is given, and the zoom in that message belongs to the map that is gone.
	 */
	forgetPreviousMap()
	{
		this.collapsePointsById.clear();
		this.collapsePinIds.clear();
		this.collapseAvatarsById.clear();
		this.refreshCollapseThreshold();

		this.lastZoom = null;
		this.frameZoom = null;
		this.routePointsCollapsed = false;
		this.toggleContainerClass(ZOOM_FAR_CLASS, false);
		this.toggleContainerClass(ZOOM_COLLAPSED_CLASS, false);

		clearTimeout(this.cameraEventTimer);
		this.cameraEventTimer = null;

		clearTimeout(this.headingSettleTimer);
		this.headingSettleTimer = null;
		this.headingsSettling = false;

		// The turns of the shiver queue were divided between the pins of the old map. The new map's pins are
		// counted when its own delivery goes quiet; until then the stylesheet's fallback is the honest answer,
		// the way it is on a first INIT.
		this.clearTrembleSlots();

		// The route-appear hold belonged to a route that is no longer being delivered, so its MARKERS_DROP is
		// never coming: left standing it would keep the markers of THIS route hidden until the hold lets go by
		// its own fallback, twelve seconds on. Released the way a hold laid over another one is (MARKERS_HOLD).
		this.routeHold?.reveal();
		this.routeHold = null;

		// The intro cover is the page's and not the map's: it was started before the first INIT_MAP and holds
		// the markers of whatever map is underneath it until the host says the clip is over. So it stays.
	}

	createMapService()
	{
		const sourceParams = BX.message('LOCATION_MOBILE_SOURCE_PARAMS') || {};

		return Factory.create(
			BX.message('LOCATION_MOBILE_SOURCE_CODE'),
			BX.message('LOCATION_MOBILE_LANGUAGE_ID'),
			BX.message('LOCATION_MOBILE_SOURCE_LANGUAGE_ID'),
			{
				...sourceParams,
				mapEngine: BX.message('LOCATION_MOBILE_MAP_ENGINE') || 'leaflet',
			},
		).checkinMap;
	}

	getDefaultMapCenter()
	{
		// The whole page bootstrap is read this way here (see createMapService): main.core is not in the
		// extension's rel, and pulling it in for one more message would change what the bundle carries.
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx, @bitrix24/bitrix24-rules/no-bx-message
		const defaultPoint = BX.message('LOCATION_MOBILE_DEFAULT_LOCATION_POINT');
		if (!defaultPoint)
		{
			return null;
		}

		try
		{
			const { latitude, longitude } = JSON.parse(defaultPoint);

			return [latitude, longitude];
		}
		catch (error)
		{
			// A point that cannot be read is no point at all: answered as a page that carries none, so a
			// broken bootstrap value is not thrown out of the command the way a missing center used to be.
			console.error('Failed to read the default location point:', error);

			return null;
		}
	}

	isValidCenter(center)
	{
		return Array.isArray(center)
			&& center.length === 2
			&& center.every((coordinate) => Number.isFinite(coordinate))
		;
	}

	/**
	 * The camera is being put on coordinates the host actually has, so whatever the map was built on is
	 * no longer what it shows. Only a framing that carries coordinates gets here: a zoom changes the
	 * scale and leaves the camera where it is, and FIT_TO_LAYERS frames what is already drawn - which
	 * every path puts on the map together with the framing that carries its coordinates. So a day with
	 * nothing on it keeps the map hidden instead of showing the region point it was built on.
	 */
	revealMap()
	{
		this.setStandInCenter(false);
	}

	setStandInCenter(isOn)
	{
		this.standsOnStandInCenter = isOn;
		this.toggleContainerClass(STAND_IN_CENTER_CLASS, isOn);
	}

	/**
	 * Hands the shiver queue the width of one turn, measured from the pins that are actually standing.
	 *
	 * The queue divides ONE cycle, so a pin's turn cannot be worked out from its own place alone - it
	 * needs the total, and the total is not something the host can send: it draws the lanes one at a
	 * time and stamps each pin while the rest are still to come. The page is the only party that sees
	 * them all at once, so it counts them here and writes the slot width on the container for the
	 * stylesheet to multiply by each pin's place.
	 */
	applyTrembleSlots()
	{
		const container = document.querySelector(MAP_CONTAINER_SELECTOR);
		if (!container)
		{
			return;
		}

		const count = container.querySelectorAll(TREMBLE_MARKER_SELECTOR).length;
		if (count === 0)
		{
			this.clearTrembleSlots();

			return;
		}

		container.style.setProperty(TREMBLE_SLOT_PROPERTY, `${CI_TREMBLE_CYCLE_S / count}s`);
	}

	// Back to the width the stylesheet falls back to, for a queue with nobody left to divide it between.
	clearTrembleSlots()
	{
		document.querySelector(MAP_CONTAINER_SELECTOR)?.style.removeProperty(TREMBLE_SLOT_PROPERTY);
	}

	/**
	 * Tells the host where the camera ended up, once it stops moving. The host regroups the open
	 * route's stacks against this zoom - the page cannot, grouping is a render-time decision it does
	 * not own.
	 */
	notifyCameraChanged(zoom)
	{
		clearTimeout(this.cameraEventTimer);
		this.cameraEventTimer = setTimeout(() => {
			try
			{
				BXNativeBridge?.sendEvent(CAMERA_CHANGED_EVENT, { zoom });
			}
			catch
			{
				// a bridge that is gone has nobody left to regroup for
			}
		}, CAMERA_CHANGED_DEBOUNCE_MS);
	}

	/**
	 * Keeps the heading arrows down while the route is still being delivered (markers and layers
	 * arriving, the camera fitting): every burst of traffic restarts the quiet-time clock, and only
	 * when it runs out are the arrows judged and shown against the settled screen.
	 */
	holdHeadingsWhileSettling()
	{
		this.headingsSettling = true;
		this.applyHeadingState();
		this.restartSettleClock();
	}

	/**
	 * Markers alone do not take the arrows down. A delivery does - the layers of a route arriving - and the
	 * markers that land while it settles are a part of it and hold the arrows down with it. The markers of a
	 * screen that has settled are something else: the outline of a tapped point, the stacks regrouped for the
	 * camera that has just stopped, the "you are here" marker following a fix. Nothing is being delivered and
	 * the arrows were already judged against these markers when they arrived (trackCollapsePoints), so
	 * taking them down for the quiet time only blinked them - on every tap and every fix.
	 *
	 * The quiet time is counted all the same: the shiver queue and the cluster showcase wait for it.
	 */
	settleAfterMarkers()
	{
		if (this.headingsSettling)
		{
			this.holdHeadingsWhileSettling();

			return;
		}

		this.restartSettleClock();
	}

	restartSettleClock()
	{
		clearTimeout(this.headingSettleTimer);
		this.headingSettleTimer = setTimeout(() => {
			this.headingsSettling = false;
			this.applyHeadingState();
			// The same quiet is the moment the shiver queue is complete: every pin of this delivery is
			// on the map, so the turn each of them gets can finally be worked out.
			this.applyTrembleSlots();
			// The showcase watches the DOM for clusters on its own (see ClusterShowcase.observe); this is
			// a belt to that brace, for a delivery that lands clusters without a mutation the observer
			// happened to catch.
			this.clusterShowcase.attach(document.querySelector(MAP_CONTAINER_SELECTOR));
		}, HEADING_SETTLE_MS);
	}

	applyZoomState(zoom)
	{
		this.toggleContainerClass(ZOOM_FAR_CLASS, zoom < CI_XN_ZOOM_THRESHOLD);
		// Two thresholds, two jobs: `far` only hides the stack's xN, `collapsed` takes the route's points
		// off the map altogether and hands the day's count to the marker it is left standing on. Markers are
		// dom nodes, so the class is enough for them - nothing is added or removed from the map on a zoom.
		this.lastZoom = zoom;
		this.frameZoom = null;
		// Not a zoom threshold: the points come off when their own spacing stops being readable - when the
		// median figure of the day begins to TOUCH its nearest neighbour, each pair measured by the boxes
		// the two are drawn in. A packed day collapses close in, a spread-out day stays readable far out,
		// and a long day no longer vanishes at the very zoom that frames it (route-collapse has the
		// numbers).
		//
		// And only ever when the day has a marker to be handed to. Collapsing is a TRADE - the points for
		// "how many" on the marker that outlives them - and which marker that is depends on the day: an
		// open one ends on the employee's pin, a closed one on the green finish disc, which stays on the
		// map for exactly this reason and wears the count there (stafftrackmobile route-assets). Traded
		// against nothing, the collapse is not a collapse but an erasure: line, points and arrows all go
		// and the map is left blank where a day was. A crowded day still reads as a day; an empty map does
		// not.
		const isCollapsed = this.isCollapsedAt(zoom);
		this.toggleContainerClass(ZOOM_COLLAPSED_CLASS, isCollapsed);
		this.routePointsCollapsed = isCollapsed;
		// The route's lines are style layers and no stylesheet reaches them, so they are toggled through
		// the engine. Without this the line would be left alone on the map with none of its points, which
		// reads as a drawing bug rather than a day.
		this.mapService?.setRouteLinesCollapsed?.(isCollapsed);
		// The heading arrows go with the points, and they are a layer too - so the collapse has to reach
		// them through the engine as well. This is also where the arrows are picked again for a new zoom,
		// and for a change to the MARKERS, which re-judges the collapse with no camera move at all.
		this.applyHeadingState();
	}

	/**
	 * The collapse on a frame of a zoom still in progress, so the markers and the lines go and come back while
	 * the hand is on the glass. The arrows go with them - their layer is no collapsible line - but come back and
	 * are picked again only at the end of the zoom, as the far class, lastZoom and the report to the host are
	 * (applyZoomState). The frame's zoom is kept for the markers that change until then. A frame is compared
	 * against the cached threshold and does nothing unless the verdict turns.
	 * @param {number} zoom
	 */
	applyCollapseFrame(zoom)
	{
		this.frameZoom = zoom;
		const isCollapsed = this.isCollapsedAt(zoom);
		if (isCollapsed === this.routePointsCollapsed)
		{
			return;
		}

		this.toggleContainerClass(ZOOM_COLLAPSED_CLASS, isCollapsed);
		this.routePointsCollapsed = isCollapsed;
		this.mapService?.setRouteLinesCollapsed?.(isCollapsed);
		if (isCollapsed)
		{
			this.mapService?.setHeadingLayerVisible?.(false);
		}
	}

	/**
	 * The big arrow beside a route says which way the day ran, and it is only worth saying when the map
	 * cannot say it by itself: a day small enough to be seen whole is followed by eye from its start to its
	 * end, and the arrow is noise. A day bigger than the map gets its arrows at any zoom that still shows
	 * its points.
	 *
	 * Neither half of the answer moves with a pan, which is why a pan does not ask for it: the arrows are
	 * judged on a zoom, at the end of a turn or a tilt, when a delivery settles and when the markers change.
	 * Whether the day fits is a matter of its SIZE against the size of the map, not of where the camera has
	 * it (heading-visibility). Which candidates get an arrow is a spacing walked along the route from its
	 * start, and a pan carries every candidate the same way (heading-spacing) - walked over the candidates
	 * whose arrows no line of the map runs through (heading-clearance) and a line runs on abreast of from tail
	 * to tip (heading-stretch), which a pan cannot change either. So the arrows hold still while the map is
	 * dragged, instead of hopping to a neighbour every few pixels. The
	 * price: a day that fits by size but has been dragged partly past the edge stays without arrows until the
	 * camera is next zoomed, turned or tilted.
	 *
	 * A turn and a tilt are not pans: both leave the zoom as it was and still change the answer. Turned, the
	 * same day spans another box, since the box is taken along the edges of the screen and not of the day.
	 * Tilted, what lies far from the camera is drawn closer together than what lies near, and the spacing is
	 * walked in pixels of the screen. So the end of either gesture asks again. A tilt also takes the crossing
	 * rule, the stretch rule and the overlap of arrows away for as long as it lasts: an arrow and the lines are
	 * drawn on the map, and the map is the plane those rules are decided on only while the camera looks straight
	 * down (findPlaceableHeadings).
	 *
	 * The route's own markers are read off the DOM: they are elements the engine has already positioned,
	 * so the room the day takes is a union of rectangles and needs no projection of its own - and no second
	 * copy of the engine's idea of where a marker is. The arrows are not among them and are not read that
	 * way: they are a symbol layer of the engine, and their candidates are projected (see
	 * projectHeadingCandidates).
	 */
	applyHeadingState()
	{
		const container = document.querySelector(MAP_CONTAINER_SELECTOR);
		if (!container)
		{
			return;
		}

		const markers = [...container.querySelectorAll(ROUTE_MARKER_SELECTOR)];
		const routeFits = doesRouteFitView(
			container.getBoundingClientRect(),
			// Only the markers that are actually drawn. One taken off by a stylesheet measures 0x0 at the
			// page origin, and taken into the span it stretches the day up to the top-left corner: a day
			// that fits the frame would report that it does not, and get arrows it does not need. A day that
			// comes home carries such a marker by design - the finish disc held back for the collapse
			// (ci-marker--collapsed-only) - and it stands on a figure of the route anyway, so it says
			// nothing about the room the day takes that the group under it has not said already. `visibility: hidden` is a different matter and
			// keeps its box: the intro hold uses it, and a route held under the cover has the size it will
			// have when the cover lifts.
			markers
				.map((element) => element.getBoundingClientRect())
				.filter((rect) => rect.width > 0 || rect.height > 0),
		);

		// Three ways an arrow says nothing worth saying, and all three take the layer down whole instead
		// of picking through it: the day fits the frame, the zoom has taken the route's points off, or the
		// route is still being delivered and there is no settled screen to judge a candidate against.
		if (routeFits || this.routePointsCollapsed || this.headingsSettling)
		{
			this.mapService?.setHeadingLayerVisible?.(false);

			return;
		}

		this.mapService?.setHeadingLayerVisible?.(true);

		// The host puts up a candidate every few dozen metres along the route; how many of them are worth
		// drawing is a question about the scale, so it is answered here from where the engine projects them.
		// Nothing is carried over between passes: the set is worked out afresh from the projection, so a
		// candidate dropped at one zoom is picked again at another. The dom edition could not do that - a
		// hidden node measures 0x0 at the origin, and the arrows could only ever get fewer.
		//
		// A candidate whose arrow a line of the map runs through is not offered to the spacing at all
		// (heading-clearance), and neither is one whose arrow would reach past its stretch of line - its tail out
		// beyond the start of the day, its tip on past a bend or over a break (heading-stretch): the walk then
		// takes the next candidate that is placed well instead of leaving that stretch without an arrow, which is
		// what taking a drawn arrow away after the walk would do. The candidates go to the walk with the outlines
		// of their arrows, which it holds against the arrows it has already drawn (heading-spacing).
		const layerIds = this.mapService?.getHeadingLayerIds?.() ?? [];
		const candidates = layerIds.flatMap((layerId) => {
			const placeable = this.findPlaceableHeadings(layerId);

			return this.projectHeadingCandidates(layerId)
				.filter((candidate) => placeable === null || placeable.has(candidate.order))
				.map((candidate) => ({ ...candidate, outline: placeable?.get(candidate.order) }));
		});

		this.mapService?.setHeadingArrowsShown?.(selectHeadingArrows(candidates));
	}

	/**
	 * The outlines of one layer's arrows that no line of the map touches and one line runs on abreast of from the
	 * tail to the tip, by the orders of their candidates.
	 *
	 * Asked of the map plane the engine lays out, not of the screen: the arrow lies flat on the map and the
	 * lines are stroked on it, both in the pixels of the current zoom, so the answer holds wherever a pan or a
	 * turn of the camera takes them. Of the camera only a zoom changes it; the pass asks it again at the end of
	 * a turn or a tilt all the same, for the spacing and the size of the day, which are read off the screen.
	 * Null when the engine lays out no such scene, which leaves every candidate standing, the way a candidate
	 * that carries no measure of its stretch stays drawn. A tilted camera is that case: the engine draws both
	 * the arrow and the strokes at sizes the plane no longer holds them at, and rather than answer a question
	 * the tilt has made optimistic it answers nothing (projectHeadingScene). So while the map is tilted no
	 * candidate is dropped for lying across a line, for reaching past its stretch or for lying over an arrow already
	 * drawn, and the spacing alone picks the arrows - the price of rules that are stated only where they can be
	 * checked.
	 * @param {String|Number} layerId
	 * @returns {?Map<number, Array<number>>}
	 */
	findPlaceableHeadings(layerId)
	{
		const scene = this.mapService?.projectHeadingScene?.(layerId);
		if (!scene)
		{
			return null;
		}

		const clear = findClearHeadings(scene.arrows, scene.lines);
		const within = findHeadingsWithinStretch(scene.arrows, scene.lines);

		return new Map(scene.arrows
			.filter((arrow) => clear.has(arrow?.order) && within.has(arrow?.order))
			.map((arrow) => [arrow.order, arrow.outline]));
	}

	/**
	 * The heading candidates of one layer as degenerate rectangles at their screen positions.
	 *
	 * Degenerate on purpose: selectHeadingArrows reads only the centre of the box it is handed, so a point
	 * carries everything it can use - and a point is what a projection answers with, for a candidate being
	 * drawn and for one that is not alike. The order is the route's own (it rides in the layer's points),
	 * not the order the engine happened to add anything in.
	 * @param {String|Number} layerId
	 * @returns {Array<{order: number, rect: object}>}
	 */
	projectHeadingCandidates(layerId)
	{
		return (this.mapService?.projectLayerPoints?.(layerId) ?? []).map((point) => ({
			order: point.order,
			rect: {
				left: point.x, right: point.x, top: point.y, bottom: point.y,
			},
		}));
	}

	toggleContainerClass(className, isOn)
	{
		const container = document.querySelector(MAP_CONTAINER_SELECTOR);
		if (!container)
		{
			return;
		}

		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-classlist
		container.classList.toggle(className, isOn);
	}

	getPreparedProps(props = {})
	{
		const preparedProps = {
			...props,
			containerId: MAP_CONTAINER_SELECTOR,
		};

		if (Array.isArray(preparedProps.markers))
		{
			preparedProps.markers = this.prepareMarkers(preparedProps.markers);
		}

		return preparedProps;
	}

	subscribeToEvents()
	{
		BXNativeBridge?.onReceiveEvent(this.onReceiveEvent);
	}

	onReceiveEvent = (event) => {
		const { eventType, data = {} } = event;
		// The reveal is about the page's own classes, not the map service - it must land even if the
		// engine never came up, or the day would sit hidden behind the hold until its fallback.
		if (eventType === holdCommandName('INTRO_REVEAL'))
		{
			this.introHold?.reveal();

			return;
		}

		// The route-appear choreography: hold what is about to be added, drop it all at once. Handled
		// before the service guard for the same reason INTRO_REVEAL is - these are about the page's own
		// classes, not the engine.
		if (eventType === holdCommandName('MARKERS_HOLD'))
		{
			const container = document.querySelector(MAP_CONTAINER_SELECTOR);
			if (container)
			{
				// A hold on top of a hold: the previous one lets go first, or it would go on holding
				// the whole set back - a hold is counted against the container, and a stale one is
				// released by nothing but its own fallback, twelve seconds on (see startIntroHold).
				// DROP, not the intro's scatter: these points land on a line that grows through them.
				this.routeHold?.reveal();
				this.routeHold = startIntroHold({ container, mode: INTRO_REVEAL_MODE.DROP });
			}

			return;
		}

		if (eventType === holdCommandName('MARKERS_DROP'))
		{
			this.routeHold?.reveal();
			this.routeHold = null;

			return;
		}

		if (!this.mapService && eventType !== CheckinMapCommandType.INIT_MAP)
		{
			console.error('Map service is not initialized. Call INIT_MAP first.');

			return;
		}

		if (USER_CAMERA_COMMANDS.has(eventType))
		{
			this.#reportManualMove();
		}

		switch (eventType)
		{
			case CheckinMapCommandType.INIT_MAP:
				this.init(data);
				break;
			case CheckinMapCommandType.ADD_MARKERS:
			{
				const preparedData = this.getPreparedProps({ markers: data.markers });
				this.mapService.addMarkers(preparedData.markers);
				this.trackCollapsePoints(data.markers);
				this.settleAfterMarkers();

				break;
			}
			case CheckinMapCommandType.REMOVE_MARKERS:
				this.mapService.removeMarkers(data.ids);
				(Array.isArray(data.ids) ? data.ids : []).forEach((id) => {
					this.collapsePointsById.delete(String(id));
					this.collapsePinIds.delete(String(id));
					this.collapseAvatarsById.delete(String(id));
				});
				this.refreshCollapseThreshold();
				this.refreshZoomState();
				break;
			case CheckinMapCommandType.CLEAR_MARKERS:
				this.mapService.clearMarkers();
				this.collapsePointsById.clear();
				this.collapsePinIds.clear();
				this.collapseAvatarsById.clear();
				this.refreshCollapseThreshold();
				this.refreshZoomState();
				break;
			case CheckinMapCommandType.ADD_LAYERS:
				this.mapService.addLayers(data.layers);
				// A collapsible layer that arrives on a collapsed day is born hidden, with any engine.
				this.mapService?.setRouteLinesCollapsed?.(this.routePointsCollapsed);
				this.holdHeadingsWhileSettling();
				break;
			case CheckinMapCommandType.REMOVE_LAYERS:
				this.mapService.removeLayers(data.ids);
				break;
			case CheckinMapCommandType.CLEAR_LAYERS:
				this.mapService.clearLayers();
				break;
			case CheckinMapCommandType.FIT_BOUNDS:
			{
				// The map the user is about to see stands on the stand-in centre, so the framing that
				// brings it to the real coordinates would otherwise be flown as a trip from there.
				const options = this.standsOnStandInCenter ? { ...data.options, duration: 0 } : data.options;

				if (Array.isArray(data.bounds) && data.bounds.length > 0)
				{
					this.revealMap();
				}

				this.mapService.fitBounds(data.bounds, options);
				break;
			}
			case CheckinMapCommandType.SET_ZOOM:
				this.mapService.setZoom(data.zoom);
				break;
			case CheckinMapCommandType.ZOOM_IN:
				this.mapService.zoomIn();
				break;
			case CheckinMapCommandType.ZOOM_OUT:
				this.mapService.zoomOut();
				break;
			case CheckinMapCommandType.FIT_TO_LAYERS:
				this.mapService.fitToLayers(data.maxZoom);
				break;
			case CheckinMapCommandType.ENABLE_CLUSTERING:
			{
				const isRouteMode = data.options?.mode === 'route';
				this.mapService.enableClustering({
					...data.options,
					clusterIconFactory: isRouteMode
						? (markerConfigs, animated) => ClusterIconFactory.createRouteIcon(markerConfigs, animated)
						: (markerConfigs, animated) => ClusterIconFactory.createIcon(markerConfigs, animated),
				});
				break;
			}
			case CheckinMapCommandType.DISABLE_CLUSTERING:
				this.mapService.disableClustering();
				break;
			case CheckinMapCommandType.UPDATE_CLUSTER_ICON:
			{
				const markerConfigs = data.markerIds.map((id) => this.mapService.getMarkerConfig(id));
				let iconConfig = ClusterIconFactory.createIcon(markerConfigs, false);
				if (data.loading)
				{
					iconConfig = MarkerIconFactory.wrapWithLoader(iconConfig);
				}

				this.mapService.setClusterIcon(data.markerIds, iconConfig);
				break;
			}
			case CheckinMapCommandType.UPDATE_SETTINGS:
				this.mapService.updateSettings(data);
				break;
			case CheckinMapCommandType.SET_GRAYSCALE:
				this.mapService.setGrayscale(data.enabled);
				break;
			default:
				console.warn('Unknown command type:', eventType);
		}
	};

	/**
	 * Process marker config: convert type-based config to full icon config
	 */
	processMarkerConfig(config)
	{
		const markerIcon = this.prepareIconConfig(config?.markerIcon);
		const preparedConfig = {
			...config,
			markerIcon,
		};

		if (!markerIcon)
		{
			return preparedConfig;
		}

		const { type, data } = markerIcon;

		if (type)
		{
			const iconData = data || {};
			const iconConfig = MarkerIconFactory.createIconByType(type, iconData);
			if (iconConfig)
			{
				return {
					...preparedConfig,
					avatarUrl: preparedConfig.avatarUrl ?? data?.avatarUrl ?? null,
					name: preparedConfig.name ?? data?.name ?? null,
					id: preparedConfig.id ?? data?.id ?? null,
					markerType: type,
					// Key and icon come from the same data, so the two cannot drift apart.
					markerIcon: { ...iconConfig, iconKey: buildIconKey(type, iconData) },
				};
			}

			console.error('Failed to create icon config for type:', type);
		}

		return preparedConfig;
	}

	/**
	 * Process multiple markers
	 */
	processMarkers(markers)
	{
		if (!Array.isArray(markers))
		{
			return markers;
		}

		return markers.map((marker) => ({
			id: marker.id,
			config: this.processMarkerConfig(marker.config),
		}));
	}

	prepareMarkers(markers)
	{
		if (!Array.isArray(markers))
		{
			return markers;
		}

		return markers.map((marker) => ({
			...marker,
			config: this.processMarkerConfig(marker.config),
		}));
	}

	prepareIconConfig(markerIcon)
	{
		if (!markerIcon)
		{
			return markerIcon;
		}

		// iconKey is not part of the host contract: the engine reads it as "the same icon, leave the
		// node alone", and only this class knows what an icon was built from.
		const { iconKey, ...hostIcon } = markerIcon;

		// If icon has a type, we'll generate html via MarkerIconFactory
		// So we should remove the html property to avoid confusion
		if (hostIcon.type)
		{
			const { html, ...restIcon } = hostIcon;

			return restIcon;
		}

		// If no type specified, keep the icon as is (including html)
		return hostIcon;
	}
}

export {
	CheckInMap,
	MarkerType,
	MarkerIconFactory,
	OFFICE_PLATE_MAX_FACES,
	PLATE_MIN_ZOOM,
	selectHeadingArrows,
	findClearHeadings,
	findHeadingsWithinStretch,
	doesRouteFitView,
	ClusterIconFactory,
	buildIconKey,
	CI_OFFICE_PIN,
	CI_MARKER_SIZE,
	CI_TREMBLE_CYCLE_S,
	CLUSTER_MAX_SHOWCASE_MEMBERS,
};
