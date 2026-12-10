import {
	CheckInMapServiceBase,
	CheckInMapEventType,
} from 'location.core';
import { RouteLayerTestRegistry } from 'location.osm';
import { maplibregl } from 'location.osm.maplibre';

import OsmAuthProtocol from './maplibre/tile-transform-request';
import { ClusteringManagerMapLibre } from './maplibre/clustering-manager-maplibre';
import { ANIMATION_CONFIG } from './maplibre/animation-config';
import { toLngLat, normalizePaddingPx } from './maplibre/coords';
import { buildLineGradientExpression } from './maplibre/route-gradient';

const OSM_SOURCE_ID = 'osm-tiles';
const MARKER_APPEAR_KEYFRAMES = [
	{ transform: 'translateY(-32px)', opacity: 0 },
	{ transform: 'translateY(0)', opacity: 1 },
];
const MARKER_APPEAR_TIMING = { duration: 450, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' };
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const OSM_LAYER_ID = 'osm-tiles';
// Second draw of the very same tiles, above the first one. Dark scheme only - see DARK_INK_PAINT.
const OSM_INK_LAYER_ID = 'osm-tiles-ink';

// Raster paint of the light basemap: the MapLibre defaults, i.e. the tiles as served.
const LIGHT_TILE_PAINT = {
	'raster-brightness-min': 0,
	'raster-brightness-max': 1,
	'raster-contrast': 0,
	'raster-hue-rotate': 0,
};

// There is no dark tileset - the dark basemap is the same light tiles, inverted. MapLibre has no
// invert step: it applies hue rotation, then saturation, then contrast, then remaps [0, 1] onto
// [brightness-min, brightness-max], so an inversion is the reversed brightness pair (min above max)
// and every paint below is one straight line out = a - b * in, clamped on write.
//
// A single such line cannot draw a good dark map, and that is a property of inversion rather than of
// the coefficients: area fills (water, parks, built-up land) are *darker* than paper in the served
// tiles, so inverting makes them *lighter* than the ground, and the same line that clips labels to
// white also stretches those fills into bright patches. Compressing them needs a second slope, i.e. a
// piecewise curve, which one raster layer has no way to express.
//
// So the dark basemap is two draws of the same source, alpha-blended, and the piecewise curve comes
// from each draw clamping before the blend:
//   ground - a shallow ramp, out = 1.07 - 1.00 * in, which carries the fills and keeps them close
//            together (land 0.11, park 0.21, water 0.28 before the blend weight);
//   ink    - a steep ramp, out = 2.05 - 2.80 * in, which clamps to 0 across every fill and to 1
//            across labels, road casings and building outlines, so it contributes the drawn ink only.
// Blended at DARK_INK_OPACITY the fills land at 0.07-0.19 while labels stay above 0.9: a ground that
// is genuinely dark, with the crisp white lettering the grey basemap was legible by.
//
// The ground ramp is deliberately the shallow one. A steeper version was tried on a device (slope
// 1.20, saturation -0.34), and it is the better *map*: the fills separate instead of sitting in one
// band, so the basemap stops reading as blotches of a single muddy value. It was turned down anyway,
// because this basemap is not the subject. The route line is, and every step that lifts the ground
// (that pass measured 0.200 -> 0.256 mean luma) spends some of the contrast the route stands out by.
// So the fills stay close together and slightly murky on purpose - it is the cost of a quiet ground.
//
// The hue rotation is what hands the colour back. It runs *before* the inversion, and inversion sends
// a hue to its complement, so a rotation of 180 degrees returns roughly the hue the tile was served
// with, and anything above that shifts the whole palette by the difference. It cannot be tuned per
// feature, because these tiles pack the road fills (hues 20-40 as served), the paper of the ground
// (40-60, and 45% of every coloured pixel on a city tile) and the vegetation (60-80) into one 60
// degree span - measured, not assumed. So the rotation is chosen by where it puts the *road fills*,
// which is what reads as the map's drawing: the 12 above 180 lands them on amber-terracotta while the
// paper follows into a warm near-neutral that a dark ground reads as charcoal, and the vegetation into
// olive-green. Rotating much further takes the roads through yellow into green - and then the roads,
// the ground and the parks are all one colour, which is the state this value exists to avoid.
//
// Greys are untouched by the rotation (the spin weights sum to 1), so lettering stays neutral.
//
// Paint of the basemap only: route, point and arrow layers share the WebGL canvas but keep their own
// colours, and both draws sit below them.
const DARK_HUE_ROTATE = 192;

const DARK_GROUND_PAINT = {
	'raster-brightness-min': 0.82,
	'raster-brightness-max': 0.32,
	'raster-contrast': 0.5,
	'raster-hue-rotate': DARK_HUE_ROTATE,
};

const DARK_INK_OPACITY = 0.35;

const DARK_INK_PAINT = {
	'raster-brightness-min': 1,
	'raster-brightness-max': 0.3,
	'raster-contrast': 0.75,
	'raster-hue-rotate': DARK_HUE_ROTATE,
	'raster-opacity': DARK_INK_OPACITY,
};

const TILE_SATURATION_GRAY = -1;
const TILE_SATURATION_COLOR = 0;
// How much colour the dark ground keeps. Not the light theme's 0: the ink draw dilutes the ground by
// 1 - DARK_INK_OPACITY, so the fills need more saturation here to arrive at the same muted look.
const DARK_TILE_SATURATION = -0.45;
// The ink draw is the only place the basemap can be coloured feature by feature, and that is what
// this value is for. Everything the steep ramp keeps is drawn ink: the lettering, which is neutral in
// the served tiles and stays neutral whatever the saturation, and the casings that frame every road,
// which are a warm tan. Leaving the ink saturation at -1 would drain both; keeping part of it tints
// the road web amber while the labels stay white. So the road network reads as its own colour against
// the ground - the one feature-level accent available without a vector tileset, since nothing here
// can select a feature: the separation is between neutral and coloured pixels, and it happens to fall
// exactly between the lettering and the roads.
const DARK_INK_SATURATION = -0.5;

const HEADING_ICON_ID = 'route-heading-arrow';

// The heading glyph, mirrored BY HAND from location.check-in marker-icon-factory (HEADING_VIEW_BOX,
// HEADING_PATH, HEADING_OFFSET). The page bundle owns the drawing - it is where the designer's frames
// were read off - and this bundle only rasterises it for the symbol layer; osm has no dependency on the
// check-in bundle, so keep the two copies in sync (guarded by the stafftrackmobile test
// checkin-token-mirrors.test.js). A 4 px shaft under a solid head, drawn pointing NORTH so that
// `icon-rotate` alone aims it.
const HEADING_ICON_WIDTH_PX = 26;
const HEADING_ICON_HEIGHT_PX = 136;
const HEADING_ICON_PATH = 'M13 0L26 22H15V136H11V22H0Z';

// How far beside the line the arrow stands, in CSS px. Spent as the x of `icon-offset`, which lives in
// the icon frame ROTATED by icon-rotate - so it is a shift across the bearing whichever way the day ran,
// which is exactly what `rotate(bearing) translateX(-20px)` did while the glyph was a dom node. The
// arrow marks a direction rather than a place, so it stands beside the line instead of on it.
const HEADING_OFFSET_PX = 20;

// That step as the layer spends it: the x of `icon-offset`, negative because the design puts the arrow on the
// left of the way travelled. Held once, because the outline handed to the page (projectHeadingScene) has to
// stand where the layer draws the arrow - a side flipped in one of the two places would keep the page's arrows
// clear of a line the drawn ones lie across.
const HEADING_ICON_OFFSET = Object.freeze([-HEADING_OFFSET_PX, 0]);

/**
 * The vertex one command of a straight path moves to: an absolute M to start, then L, H or V.
 * @param {string} letter
 * @param {Array<number>} values the numbers the command carries
 * @param {?Array<number>} last the vertex the path stands on, null before it has started
 * @returns {?Array<number>} null for a command that is not traced
 */
function straightPathVertex(letter, values, last)
{
	if (last === null)
	{
		return letter === 'M' && values.length === 2 ? values : null;
	}

	switch (letter)
	{
		case 'L':
			return values.length === 2 ? values : null;
		case 'H':
			return values.length === 1 ? [values[0], last[1]] : null;
		case 'V':
			return values.length === 1 ? [last[0], values[0]] : null;
		default:
			return null;
	}
}

/**
 * The polygon a path of straight edges outlines, as the vertices it visits in order.
 *
 * Absolute M, L, H, V and a closing Z only - all the heading glyph is drawn with. A path using anything else (a
 * curve, a relative step, a second subpath) is not traced: its whole box stands in for it. An outline larger
 * than the drawing can only keep an arrow away from a line it would have cleared, never let one onto a line.
 * @param {string} path
 * @param {number} width of the box the path is drawn in
 * @param {number} height
 * @returns {Array<[number, number]>}
 */
function traceStraightPath(path, width, height)
{
	const box = [[0, 0], [width, 0], [width, height], [0, height]];
	const commands = String(path).match(/[A-Za-z][^A-Za-z]*/g) ?? [];
	// Three vertices at the least, and the Z that closes them last: a Z anywhere else starts a second subpath.
	if (commands.length < 4 || commands[commands.length - 1].trim() !== 'Z')
	{
		return box;
	}

	const outline = [];
	const traced = commands.slice(0, -1).every((command) => {
		const values = command
			.slice(1)
			.trim()
			.split(/[\s,]+/)
			.filter(Boolean)
			.map(Number);
		const vertex = straightPathVertex(command[0], values, outline.length > 0 ? outline[outline.length - 1] : null);
		if (vertex === null || !vertex.every((value) => Number.isFinite(value)))
		{
			return false;
		}

		outline.push(vertex);

		return true;
	});

	return traced ? outline : box;
}

// The outline of the glyph in its own box, traced off the very path the raster is filled from rather than
// written down a second time: it is what the page tests a line against, so it must not drift from the drawing.
const HEADING_ICON_OUTLINE = traceStraightPath(HEADING_ICON_PATH, HEADING_ICON_WIDTH_PX, HEADING_ICON_HEIGHT_PX);

// The glyph is rasterised at this many device pixels per CSS pixel and registered with a matching
// `pixelRatio`, so MapLibre draws it at its nominal size instead of stretching the raster. Read off the
// screen rather than fixed: 136 px of glyph shows an under-sampled raster far plainer than the 24 px
// chevron this layer used to draw did. Capped at 3 - past that the atlas grows for nothing - and 2 is
// what an unknown density is taken to be.
const HEADING_ICON_MAX_PIXEL_RATIO = 3;
const HEADING_ICON_DEFAULT_PIXEL_RATIO = 2;

// The light-theme grey of a heading arrow, for a host that sent no palette. The colour an arrow is
// actually drawn in comes from the theme (colors.checkInHeading, base2) - see #headingColor.
const HEADING_FALLBACK_COLOR = '#555';

// Ground metres one CSS pixel spans at zoom 0 on the equator - on the 512 px world of MapLibre GL
// (Transform.tileSize = 512, worldSize = 512 * 2^zoom), not the classic 256 px tile pyramid: the wrong
// half doubles every threshold and hides arrows that fit whole. At zoom z and latitude f a pixel spans
// this * cos(f) / 2^z of them - the cosine is why the candidates carry their stretch already divided by
// it (route-heading straightMercatorMeters), which leaves one threshold per zoom instead of one per zoom
// and parallel.
const MERCATOR_METERS_PER_PIXEL_Z0 = 78_271.51696;

// The camera stops here (the map is created with this maxZoom), so its step answers for everything past it.
const HEADING_FIT_TOP_ZOOM = 18;
// ...and starts at the camera's own floor: the map is created with no minZoom, so MapLibre's 0 stands.
// The chevron edition of this layer began its step at its own minzoom of 15; the heading arrow has no
// minzoom (it is wanted at the overview scale, which is where the day stops fitting the frame), so the
// step has to answer for every zoom the camera can reach.
const HEADING_FIT_BOTTOM_ZOOM = 0;

// What a candidate that carries no measure is taken to have: a route drawn by an older host bundle
// carries none, and such an arrow keeps being drawn. The rule only ever hides one that provably does
// not fit.
const HEADING_FIT_UNKNOWN_STRETCH_METERS = Number.MAX_SAFE_INTEGER;

// The shortest straight stretch a heading arrow lies on whole at this zoom, in the units the candidates
// carry. The whole glyph, not a tail of it: the arrow is anchored on its middle and turns about that
// point, so it reaches half its length either way along the stretch it stands beside.
function headingFitStretchMeters(zoom)
{
	return (HEADING_ICON_HEIGHT_PX * MERCATOR_METERS_PER_PIXEL_Z0) / (2 ** zoom);
}

/**
 * Opacity of the heading arrows: the one paint property both rules of the layer are spent on.
 *
 * FIT. An arrow is a fixed pixel length while the straight stretch it stands beside is a fixed ground
 * length, so which of the two is longer is a question about the current zoom and nothing else - at the
 * zoom a whole tracked day opens on, the glyph covers kilometres of ground and no stretch of a walked
 * day is straight for that long. The renderer is the one that knows the zoom and changes it on every
 * pinch, which is why the answer is an expression and not a threshold applied upstream: no zoom
 * listener, no layer rebuilt, arrows simply appearing as the map is zoomed in.
 *
 * SPACING. Which of the candidates are worth drawing at all is a question about the screen, answered on
 * the page (heading-spacing) and delivered here as the set of `order`s to show. It rides in the same
 * expression because a paint property holds one value: an arrow is drawn when it was picked AND when it
 * fits. `shownOrders` null is the state before the first pass - every candidate that fits is drawn.
 *
 * `["zoom"]` is only allowed as the input of a TOP-LEVEL step or interpolate (the style spec rejects it
 * anywhere else), so the zoom cannot be compared against a property directly, and the selection cannot
 * wrap the step from outside either. Hence a step over whole zooms whose every branch carries both
 * tests. Inside a step the scale is finer than its lower bound, so each threshold is slightly stricter
 * than the zoom it covers actually needs: an arrow can be held back until the next whole zoom, but one
 * that does not fit is never drawn.
 * @param {number} opacity
 * @param {?Array<number>} [shownOrders] the candidates the page picked, or null for "every one that fits"
 * @returns {Array} a maplibre step expression over zoom
 */
function buildHeadingOpacityExpression(opacity, shownOrders = null)
{
	const stretchMeters = ['number', ['get', 'straightMercatorMeters'], HEADING_FIT_UNKNOWN_STRETCH_METERS];
	const fitsAt = (zoom) => ['>=', stretchMeters, headingFitStretchMeters(zoom)];
	const isPicked = Array.isArray(shownOrders)
		? ['in', ['get', 'order'], ['literal', shownOrders]]
		: null;
	const atZoom = (zoom) => [
		'case',
		isPicked === null ? fitsAt(zoom) : ['all', isPicked, fitsAt(zoom)],
		opacity,
		0,
	];

	const expression = ['step', ['zoom'], atZoom(HEADING_FIT_BOTTOM_ZOOM)];
	for (let zoom = HEADING_FIT_BOTTOM_ZOOM + 1; zoom <= HEADING_FIT_TOP_ZOOM; zoom++)
	{
		expression.push(zoom, atZoom(zoom));
	}

	return expression;
}

// The radius of the sphere Web Mercator (EPSG:3857) is drawn on. MERCATOR_METERS_PER_PIXEL_Z0 is its equator
// spread over the 512 px world, so the two together turn a coordinate into pixels of the map plane at a zoom.
const WEB_MERCATOR_RADIUS_METERS = 6_378_137;

/**
 * Where a coordinate lies on the map plane: in the CSS pixels the layers are drawn in at this zoom, north up,
 * as if the camera looked straight down without a turn. The origin is where the equator meets the prime
 * meridian - only distances and directions are read off the plane, and a pan or a turn moves the camera over
 * it without moving anything on it.
 * @param {number[]} coords - `[lat, lng]`
 * @param {number} zoom
 * @returns {number[]} `[x, y]`, y growing southwards as on the screen
 */
function toMapPlane(coords, zoom)
{
	const pixelsPerMeter = (2 ** zoom) / MERCATOR_METERS_PER_PIXEL_Z0;
	const latitude = (coords[0] * Math.PI) / 180;
	const longitude = (coords[1] * Math.PI) / 180;

	return [
		WEB_MERCATOR_RADIUS_METERS * longitude * pixelsPerMeter,
		-WEB_MERCATOR_RADIUS_METERS * Math.log(Math.tan((Math.PI / 4) + (latitude / 2))) * pixelsPerMeter,
	];
}

/**
 * The outline of the arrow the heading layer draws for a candidate, placed on the map plane the way the
 * vendored MapLibre builds the quad of an icon: the glyph's box centred on the candidate (icon-anchor center),
 * stepped aside by icon-offset in the glyph's own frame, and the two turned together by the bearing
 * (icon-rotate) - clockwise with y down, so the step goes round with the arrow. icon-size is 1: nothing scales.
 * @param {number[]} anchor - `[x, y]` on the map plane
 * @param {number} bearing - degrees clockwise from north
 * @returns {number[]} flat x, y pairs
 */
function placeHeadingOutline(anchor, bearing)
{
	const angle = (bearing * Math.PI) / 180;
	const cos = Math.cos(angle);
	const sin = Math.sin(angle);

	return HEADING_ICON_OUTLINE.flatMap(([glyphX, glyphY]) => {
		const x = glyphX - (HEADING_ICON_WIDTH_PX / 2) + HEADING_ICON_OFFSET[0];
		const y = glyphY - (HEADING_ICON_HEIGHT_PX / 2) + HEADING_ICON_OFFSET[1];

		return [anchor[0] + (cos * x) - (sin * y), anchor[1] + (sin * x) + (cos * y)];
	});
}

/**
 * The stretch of line the arrow of a candidate stands beside, on the map plane: from abreast of its tail to abreast
 * of its tip. It is the middle of the shaft run from the bottom edge of the glyph's box to the top one, turned and
 * stepped along the bearing the way placeHeadingOutline places the glyph - but not stepped aside: the arrow stands
 * beside the line, and this is the line it stands beside.
 * @param {number[]} anchor - `[x, y]` on the map plane
 * @param {number} bearing - degrees clockwise from north
 * @returns {number[]} `[tailX, tailY, tipX, tipY]`
 */
function placeHeadingAxis(anchor, bearing)
{
	const angle = (bearing * Math.PI) / 180;
	const cos = Math.cos(angle);
	const sin = Math.sin(angle);

	return [HEADING_ICON_HEIGHT_PX, 0].flatMap((glyphY) => {
		const y = glyphY - (HEADING_ICON_HEIGHT_PX / 2) + HEADING_ICON_OFFSET[1];

		return [anchor[0] - (sin * y), anchor[1] + (cos * y)];
	});
}

// Minimum gap (ms) between two source writes of a growing route line, i.e. a ~30 fps cap on setData.
// A grow frame replaces the whole drawn geometry: MapLibre serializes that payload and ships it to the
// worker for a re-parse and tile regeneration, so on a long day track the write, not the interpolation,
// is the expensive part. The RAF loop still ticks every frame - only the source write is skipped - so the
// grow keeps its duration, its easing and its exact final geometry. The value sits just under the 33.3 ms
// period of 30 Hz so that a 60 Hz display lands on every second frame rather than every third.
// The Leaflet engine keeps a copy of this number under FOLLOWER_UPDATE_INTERVAL_MS (it cannot import
// from here) - exported so the guard in test/engine-mirrored-constants.test.js holds the two together.
export const GROW_SOURCE_UPDATE_INTERVAL_MS = 30;

// A followed line is written whole on every frame, so a frame costs what the line is long: a tracked shift
// ends on ~1350 vertices against the 300 the rate above was chosen for. Past this many the gap between
// writes grows with the line, the tip lagging the marker by under a pixel. Mirrored in the Leaflet engine.
const FOLLOWER_CHEAP_LINE_VERTICES = 300;
const FOLLOWER_MAX_UPDATE_INTERVAL_MS = 120;

/**
 * Minimum gap (ms) between two source writes of a followed line of this many vertices. Mirror of
 * followerUpdateIntervalMs in the Leaflet engine, held to it by test/engine-mirrored-constants.test.js.
 *
 * @param {number} vertexCount
 * @returns {number}
 */
export const followerUpdateIntervalMs = (vertexCount) => Math.min(
	FOLLOWER_MAX_UPDATE_INTERVAL_MS,
	GROW_SOURCE_UPDATE_INTERVAL_MS * Math.max(1, Math.ceil(vertexCount / FOLLOWER_CHEAP_LINE_VERTICES)),
);

// Finger buffer (px) around a canvas tap when hit-testing route lines. A route stroke is only a few
// pixels wide, so a bare point query would almost never land on it under a finger; the tap is widened
// into a square of this half-size and the nearest line inside it wins. Chosen for a comfortable touch
// target without swallowing taps meant for empty map; tune on a live device if needed.
const LAYER_CLICK_TOLERANCE_PX = 10;

/**
 * MapLibre GL implementation of the check-in map engine.
 *
 * Behavioural parity port of CheckInMapService (Leaflet, check-in-map-service.js).
 * Same public method signatures (those of CheckInMapServiceBase), same data
 * contract - `[lat, lng]` everywhere on the boundary - converted to MapLibre's
 * `[lng, lat]` order only through {@link toLngLat}.
 *
 * Unlike the Leaflet engine, the constructor receives `tokenContainer` and
 * `hostName` directly (the OSMFactory will pass them for the MapLibre branch),
 * because tile authorization is handled by an OsmAuthProtocol bound to the
 * MapLibre `addProtocol` API instead of a tileLayerFactoryMethod.
 */
export default class CheckInMapServiceMapLibre extends CheckInMapServiceBase
{
	#authProtocol = null;
	#fitToLayersInFlight = false;

	// MapLibre requires the style to be loaded before addSource/addLayer/setPaintProperty,
	// whereas Leaflet adds layers any time. To keep behavioural parity, layer/paint ops are
	// queued until the 'load' event (markers are DOM overlays and don't need this).
	#styleReady = false;
	#pendingStyleOps = [];

	// Workday grayscale mode. Kept as state and never written to the layer on its own: the look of
	// the basemap is derived from it together with the colour scheme in #tilePaint().
	#grayscaleEnabled = false;

	// Whether the page has taken the day's own figures off the map (setRouteLinesCollapsed). Kept as
	// state because a marker tap has to carry it: the collapse is decided on this side and the host
	// learns of it from the tap alone.
	#routeCollapsed = false;

	// Running smooth marker moves, keyed by marker id. At most one per marker: a newer update supersedes
	// the unfinished move and starts from wherever the marker currently is, so an early fix never makes it
	// jump. Each record: { rafId, position } - position is the frame a line with `followMarker` ends on.
	#markerAnimations = new Map();

	// Active grow-segment animations, keyed by host layerId. At most one per layer (a new setLayerPath
	// for a layer supersedes its unfinished grow). Each record: { rafId, coveredLength } - coveredLength
	// is the arc length (in degrees, the #pathLength metric) of the geometry currently drawn, so a
	// superseding grow can resume from the drawn head without re-measuring the frame's points.
	#layerAnimations = new Map();

	// base2 as the host resolved it for the current theme, kept from the init props. The heading arrows
	// are a symbol layer and no stylesheet reaches them, so unlike the rest of the palette this colour is
	// not written as a css variable - it has to be a value the layer spec can carry. Null until a host
	// sends a palette; there is no live theme switch (#applyThemeColors runs from processInitProps alone).
	#headingColor = null;

	constructor(props)
	{
		super(props);
		const {
			languageId,
			sourceLanguageId,
			serviceUrl,
			mapServiceUrl,
			tokenContainer,
			hostName,
		} = props;

		this.languageId = languageId;
		this.sourceLanguageId = sourceLanguageId;
		this.serviceUrl = serviceUrl;
		this.mapServiceUrl = mapServiceUrl;
		this.tokenContainer = tokenContainer;
		this.hostName = hostName;

		this.mapInstance = null;
		this.markers = new Map();
		this.layers = new Map();
		this.routeLayerTestRegistry = null;
		this.onZoomChanged = null;
		this.onZoomFrame = null;
		this.onBearingOrPitchChanged = null;

		// Accessed by ClusteringManagerMapLibre (convention-private: not part of the public API)
		this.markerOriginalLatLngs = new Map();
		this.markerConfigs = new Map();

		this.clustering = new ClusteringManagerMapLibre(this);
	}

	processInitProps(props)
	{
		this.containerId = props?.containerId;
		this.mapCenter = props?.mapCenter;
		this.mapZoom = props?.mapZoom || 13;
		this.zoomControlPosition = props?.zoomControlPosition || 'topright';
		this.fitBoundsPadding = props?.fitBoundsPadding || [20, 20];
		this.fitBoundsMaxZoom = props?.fitBoundsMaxZoom || 18;
		this.colorScheme = (props?.colorScheme ?? '').includes('dark') ? 'dark' : 'light';
		this.#grayscaleEnabled = props?.grayscale === true;

		if (props?.colors)
		{
			this.#applyThemeColors(props.colors);
		}
	}

	/**
	 * Mirror of the Leaflet engine's own #applyThemeColors: the host's resolved design tokens become
	 * CSS custom properties, because a WebView has no AppTheme and the literals in check-in-map.css
	 * are only light-theme fallbacks. Keep the two copies in step.
	 */
	#applyThemeColors(colors)
	{
		const root = document.documentElement;
		// Kept as a value rather than written as a variable: see #headingColor.
		this.#headingColor = colors.checkInHeading ?? this.#headingColor;

		const cssVariablesByColorKey = {
			primaryBg: '--primary-bg-color',
			accent: '--accent-color',
			accentBg: '--accent-bg-color',
			base3: '--base3-color',
			base7: '--base7-color',
			success: '--success-color',
			checkInBlue: '--ci-blue',
			checkInGreen: '--ci-green',
			checkInGrey: '--ci-grey',
			checkInAmber: '--ci-amber',
			checkInWhite: '--ci-white',
			checkInKant: '--ci-kant',
			checkInGlyph: '--ci-glyph',
			checkInSurface: '--ci-surface',
			checkInSoftBlue1: '--ci-soft-blue-1',
			checkInSoftBlue2: '--ci-soft-blue-2',
		};

		Object.entries(cssVariablesByColorKey).forEach(([colorKey, cssVariable]) => {
			const value = colors[colorKey];
			if (value)
			{
				root.style.setProperty(cssVariable, value);
			}
		});
	}

	/**
	 * Leaflet/host convention is [lat, lng]; MapLibre expects [lng, lat].
	 * Single inversion point - see ./maplibre/coords.
	 */
	toLngLat(coords)
	{
		return toLngLat(coords);
	}

	init(props = {})
	{
		this.processInitProps(props);
		const container = document.querySelector(this.containerId);

		if (!container)
		{
			console.error('Map container not found:', this.containerId);

			return;
		}

		if (this.colorScheme === 'dark')
		{
			container.classList.add('theme-dark');
		}

		this.routeLayerTestRegistry = new RouteLayerTestRegistry(container);

		this.#authProtocol = new OsmAuthProtocol({
			tokenContainer: this.tokenContainer,
			hostName: this.hostName,
			mapServiceUrl: this.mapServiceUrl,
		});
		this.#authProtocol.register(maplibregl);

		this.mapInstance = new maplibregl.Map({
			container,
			center: this.toLngLat(this.mapCenter),
			zoom: this.mapZoom,
			attributionControl: false,
			maxZoom: 18,
			style: {
				version: 8,
				sources: {
					[OSM_SOURCE_ID]: {
						type: 'raster',
						tiles: [this.#authProtocol.buildTileUrlTemplate()],
						tileSize: 256,
						maxzoom: 18,
						attribution: 'Map data © OpenStreetMap contributors',
					},
				},
				layers: this.#tileLayers(),
			},
		});

		// The OSM data credit the raster source above carries: without a control on the map it is drawn
		// nowhere. `compact: false` keeps it standing as plain text in the corner, the way the Leaflet
		// check-in engine shows it; left unset it would follow the width of the map, and on a phone that
		// folds the credit into an "i" icon which then disappears on the first pan. The options given
		// replace MapLibre's defaults whole rather than merging into them, which is what keeps its own
		// customAttribution linking to maplibre.org out of the credit - in a WebView with no navigation
		// interception that tap leads out of the map with no way back.
		this.mapInstance.addControl(new maplibregl.AttributionControl({ compact: false }), 'bottom-right');

		this.mapInstance.on('load', () => {
			this.#styleReady = true;
			const pending = this.#pendingStyleOps.splice(0);
			pending.forEach((op) => {
				if (this.mapInstance)
				{
					op();
				}
			});

			if (this.onZoomChanged)
			{
				this.onZoomChanged(this.mapInstance.getZoom());
			}

			this.sendEvent(CheckInMapEventType.MAP_LOADED, {});
		});

		this.mapInstance.on('zoomend', () => {
			this.#handleZoomChanged();
		});

		// Held to the map the way the end of a zoom is; nothing of a frame goes to the host.
		this.mapInstance.on('zoom', () => {
			if (this.mapInstance)
			{
				this.onZoomFrame?.(this.mapInstance.getZoom());
			}
		});

		// A turn or a tilt leaves the zoom as it was and still changes what the page picks the heading arrows by,
		// which is read off the screen: a turn changes the box the route's markers span on it, a tilt the
		// distances between the candidates. So the page is told when either ends - apart from the end of a zoom,
		// which the route's points collapse by and the host is told of, and neither of those goes with a turn or
		// a tilt. A pan changes none of it and is still nothing the service listens for.
		//
		// A tilt also takes an answer away rather than only changing it: while the camera is tilted the engine
		// lays out no scene at all (projectHeadingScene), so the pass this raises spaces the arrows and drops
		// none of them for running across a line.
		this.mapInstance.on('rotateend', () => {
			this.#handleBearingOrPitchChanged();
		});

		this.mapInstance.on('pitchend', () => {
			this.#handleBearingOrPitchChanged();
		});

		this.mapInstance.on('click', (event) => {
			this.#handleMapClick(event);
		});
	}

	// Canvas tap hit-test for route lines (microcommands). Markers are DOM overlays whose click
	// listener calls domEvent.stopPropagation(), so a tap on a marker never reaches the canvas and this
	// handler does not fire for it - marker taps keep their MARKER_CLICKED path and take priority over
	// the line underneath. Only route polylines are probed (the layer registry filters to type
	// 'polyline'); arrows and other layers are excluded. The engine is transport only: it emits the host
	// layer id and the tap coordinate and leaves the employee/team resolution to the orchestrator.
	#handleMapClick(event)
	{
		if (!this.mapInstance || !event?.point)
		{
			return;
		}

		const hostIdByLayerId = new Map();
		const routeLayerIds = [];
		this.layers.forEach((descriptor, hostId) => {
			if (descriptor.type === 'polyline' && this.mapInstance.getLayer(descriptor.layerId))
			{
				routeLayerIds.push(descriptor.layerId);
				hostIdByLayerId.set(descriptor.layerId, hostId);
			}
		});

		if (routeLayerIds.length === 0)
		{
			return;
		}

		const { x, y } = event.point;
		const box = [
			[x - LAYER_CLICK_TOLERANCE_PX, y - LAYER_CLICK_TOLERANCE_PX],
			[x + LAYER_CLICK_TOLERANCE_PX, y + LAYER_CLICK_TOLERANCE_PX],
		];

		const features = this.mapInstance.queryRenderedFeatures(box, { layers: routeLayerIds });
		if (!Array.isArray(features) || features.length === 0)
		{
			return;
		}

		const nearest = this.#nearestFeatureByPixels(features, event.point);
		const hostId = nearest ? hostIdByLayerId.get(nearest.layer?.id) : undefined;
		if (hostId === undefined)
		{
			return;
		}

		const { lat, lng } = event.lngLat;
		this.sendEvent(CheckInMapEventType.LAYER_CLICKED, {
			layerId: hostId,
			coords: [lat, lng],
		});
	}

	// Picks the feature whose rendered line runs closest to the tap point, so overlapping route lines
	// inside the finger buffer resolve to the nearest one rather than the arbitrary top-most hit.
	#nearestFeatureByPixels(features, point)
	{
		let best = null;
		let bestDistance = Infinity;
		features.forEach((feature) => {
			const distance = this.#featurePixelDistance(feature, point);
			if (distance < bestDistance)
			{
				bestDistance = distance;
				best = feature;
			}
		});

		return best;
	}

	// Minimum pixel distance from the tap point to a feature's (multi)line geometry, projecting each
	// vertex to screen space so the comparison is in the same units as the finger buffer.
	#featurePixelDistance(feature, point)
	{
		const geometry = feature?.geometry;
		if (!geometry)
		{
			return Infinity;
		}

		const lines = geometry.type === 'MultiLineString'
			? geometry.coordinates
			: [geometry.coordinates];

		let minDistance = Infinity;
		lines.forEach((line) => {
			if (!Array.isArray(line) || line.length === 0)
			{
				return;
			}

			const projected = line.map((coord) => this.mapInstance.project(coord));
			if (projected.length === 1)
			{
				minDistance = Math.min(minDistance, Math.hypot(projected[0].x - point.x, projected[0].y - point.y));

				return;
			}

			for (let i = 1; i < projected.length; i++)
			{
				const distance = this.#pointToSegmentPixelDistance(point, projected[i - 1], projected[i]);
				if (distance < minDistance)
				{
					minDistance = distance;
				}
			}
		});

		return minDistance;
	}

	#pointToSegmentPixelDistance(p, a, b)
	{
		const dx = b.x - a.x;
		const dy = b.y - a.y;
		const lengthSq = (dx * dx) + (dy * dy);
		if (lengthSq === 0)
		{
			return Math.hypot(p.x - a.x, p.y - a.y);
		}

		let t = (((p.x - a.x) * dx) + ((p.y - a.y) * dy)) / lengthSq;
		t = Math.max(0, Math.min(1, t));

		return Math.hypot(p.x - (a.x + (t * dx)), p.y - (a.y + (t * dy)));
	}

	#handleZoomChanged()
	{
		if (!this.mapInstance)
		{
			return;
		}

		const zoom = this.mapInstance.getZoom();
		this.sendEvent(CheckInMapEventType.ZOOM_CHANGED, { zoom });

		if (this.onZoomChanged)
		{
			this.onZoomChanged(zoom);
		}
	}

	// Unlike the end of a zoom, nothing goes to the host from here: what the service tells the host of the camera
	// is its zoom, and a turn or a tilt leaves the zoom as it was.
	//
	// Held to the map the way the end of a zoom above is: MapLibre raises camera events of its own while a map
	// is being taken down, and what the page does with this one is read the layers and the scene back off this
	// service (applyHeadingState). With the map gone there is nothing to read them from, so a camera that no
	// longer exists wakes nobody.
	#handleBearingOrPitchChanged()
	{
		if (!this.mapInstance)
		{
			return;
		}

		if (this.onBearingOrPitchChanged)
		{
			this.onBearingOrPitchChanged();
		}
	}

	destroy()
	{
		// Dispose removes event listeners and cancels timeouts without touching the map.
		// clearMarkers() then removes all markers (individual and cluster) from the map.
		this.clustering.dispose();
		this.#cancelAllLayerAnimations();
		this.#cancelAllMarkerAnimations();
		this.clearMarkers();
		this.clearLayers();
		this.routeLayerTestRegistry?.destroy();
		this.routeLayerTestRegistry = null;

		if (this.mapInstance)
		{
			this.mapInstance.remove();
			this.mapInstance = null;
		}

		if (this.#authProtocol)
		{
			this.#authProtocol.unregister(maplibregl);
			this.#authProtocol = null;
		}

		this.#pendingStyleOps = [];
		this.#styleReady = false;

		// The basemap look is derived from this together with the colour scheme, and nothing writes it
		// back on its own: an instance initialized again would derive the tiles of the workday state of
		// a session already over and open the map colourless with nobody having asked for it.
		this.#grayscaleEnabled = false;
	}

	addMarkers(markers)
	{
		if (!Array.isArray(markers))
		{
			console.error('addMarkers expects an array of marker objects');

			return;
		}

		if (markers.length === 0)
		{
			return;
		}

		const appearingIds = [];

		markers.forEach((markerData) => {
			if (!markerData.id || !markerData.config)
			{
				console.error('Each marker must have id and config properties', markerData);

				return;
			}

			const { id, config } = markerData;
			const { coords, markerIcon, appear } = config;

			if (!markerIcon || !markerIcon.html)
			{
				console.error('Invalid icon config for marker:', id, 'Icon must have html property');

				return;
			}

			if (this.#moveMarkerSmoothly(id, config))
			{
				return;
			}

			const isUpdatedInPlace = this.#canUpdateMarkerInPlace(id, markerIcon);
			const marker = isUpdatedInPlace
				? this.#updateMarker(id, config)
				: this.#createMarker(id, config);

			if (appear === true && !isUpdatedInPlace)
			{
				appearingIds.push(id);
			}

			// z-index dominates over MapLibre's default per-marker stacking so that
			// time order takes priority (parity with Leaflet zIndexOffset).
			marker.getElement().style.zIndex = config.zIndex == null ? '' : String(config.zIndex * 10000);

			this.markerConfigs.set(id, config);
			this.markerOriginalLatLngs.set(id, coords); // store [lat, lng] for fitToLayers parity
		});

		if (this.clustering.isEnabled)
		{
			this.clustering.updateClusters();
		}

		appearingIds.forEach((id) => this.#playMarkerAppear(id));
	}

	#playMarkerAppear(id)
	{
		const icon = this.markers.get(id)?.getElement()?.firstElementChild;
		const isMotionReduced = window.matchMedia?.(REDUCED_MOTION_QUERY).matches === true;

		if (!icon || isMotionReduced)
		{
			return;
		}

		icon.animate?.(MARKER_APPEAR_KEYFRAMES, MARKER_APPEAR_TIMING);
	}

	addLayers(layers)
	{
		if (!Array.isArray(layers))
		{
			console.error('addLayers expects an array of layer objects');

			return;
		}

		if (layers.length === 0)
		{
			return;
		}

		if (!this.mapInstance)
		{
			console.error('Map instance is not initialized');

			return;
		}

		if (!this.#styleReady)
		{
			this.#pendingStyleOps.push(() => this.addLayers(layers));

			return;
		}

		layers.forEach((layerData) => {
			if (!layerData.id || !layerData.config)
			{
				console.error('Each layer must have id and config properties', layerData);

				return;
			}

			const { id, config } = layerData;
			const { type, options = {} } = config;

			// `appendPoints` carries the vertices a line has GROWN by instead of the whole line: pushing the whole
			// day of a tracked shift across the native bridge on every fix is what rationed the tail to one send
			// per ten seconds. A growth is never a layer of its own: what is not on the map has nothing to grow.
			const growth = type === 'polyline' && Array.isArray(config.appendPoints)
				? config.appendPoints
				: null;
			const grown = growth ? this.layers.get(id)?.points : null;
			if (growth && !Array.isArray(grown))
			{
				console.error('appendPoints has no layer of that id to grow', id);

				return;
			}

			const points = growth ? [...grown, ...growth] : config.points;

			// `followMarker` binds the final vertex of the line to the live position of that marker, so a
			// tail can never be drawn ahead of the marker it belongs to. The geometry stored here stays the
			// one the caller sent - the tip is substituted only while a walk is running.
			const followMarker = type === 'polyline' ? (config.followMarker ?? null) : null;
			const drawnPoints = followMarker
				? this.#pathWithFollowedTip(points, this.#markerPosition(followMarker))
				: points;

			const geojson = this.#buildLayerGeoJson(type, drawnPoints);
			if (!geojson)
			{
				console.error('Unknown layer type:', type);

				return;
			}

			const sourceId = this.#sourceId(id);
			const layerId = this.#layerId(id);

			// Update existing source data without recreating layer/source. options.animated grows
			// the geometry in place (grow-segment) instead of snapping; without it the update is instant
			// (byte-for-byte the previous behaviour). This is how a consumer threads the grow options to
			// setLayerPath through the existing ADD_LAYERS transport, without touching the command contract.
			if (this.layers.has(id) && this.mapInstance.getSource(sourceId))
			{
				const existing = this.layers.get(id);
				existing.followMarker = followMarker;

				if (options.animated)
				{
					this.setLayerPath(id, points, { animated: true, duration: options.duration });
				}
				else
				{
					// An instant update supersedes an unfinished grow of the same layer (as setLayerPath
					// does); otherwise the next grow frame would overwrite the geometry just written.
					this.#cancelLayerAnimation(id);
					this.mapInstance.getSource(sourceId).setData(geojson);
					existing.points = this.#normalizeLayerPoints(type, points);
					this.routeLayerTestRegistry?.upsert(id, type, drawnPoints);
				}

				return;
			}

			const sourceSpec = { type: 'geojson', data: geojson };
			if (type === 'polyline' && this.#hasGradientStops(options))
			{
				sourceSpec.lineMetrics = true;
			}

			if (type === 'headings')
			{
				this.#ensureHeadingImage();
			}

			this.mapInstance.addSource(sourceId, sourceSpec);
			const layerSpec = this.#buildLayerSpec(type, layerId, sourceId, options, points);
			this.mapInstance.addLayer(layerSpec);
			// `points` (original [lat,lng]) is kept for fitToLayers parity and for
			// route-polyline path updates from the clustering manager.
			const descriptor = {
				sourceId,
				layerId,
				type,
				points: this.#normalizeLayerPoints(type, points),
				followMarker,
				// The route's own lines carry this. Zoomed far enough out the route's points are taken off
				// the map (css `ci-zoom-collapsed`), and a line left behind with nothing on it reads as a
				// drawing bug rather than a day - so the line goes with them. A polyline is a style layer and
				// not a dom node, which is why this cannot be done in the stylesheet with everything else.
				collapsible: options.collapsible === true,
				// The width a line is stroked at, as the layer was built with it: the paint of a line reaches
				// half of it past the centreline, and that is how near an arrow may come before it lies across
				// the line (projectHeadingScene).
				lineWidth: type === 'polyline' ? layerSpec.paint['line-width'] : undefined,
				// What the layer's own opacity rule drops to zero FROM. Kept so that setHeadingArrowsShown
				// can rebuild the whole expression - fit and selection together - without the host
				// re-sending the layer.
				headingOpacity: type === 'headings' ? (options.opacity ?? 1) : undefined,
			};
			this.layers.set(id, descriptor);
			this.routeLayerTestRegistry?.upsert(id, type, drawnPoints);
		});
	}

	clearMarkers()
	{
		this.#cancelAllMarkerAnimations();
		this.clustering.cancelPendingAnimations();
		this.clustering.clearClusterMarkers();
		this.markers.forEach((marker) => {
			marker.remove();
		});
		this.markers.clear();
		this.markerOriginalLatLngs.clear();
		this.markerConfigs.clear();
		this.clustering.clearPrevMarkerKeys();
		this.#fitToLayersInFlight = false;
	}

	removeMarkers(ids)
	{
		if (!Array.isArray(ids))
		{
			console.error('removeMarkers expects an array of marker identifiers');

			return;
		}

		ids.forEach((id) => {
			this.cancelMarkerAnimation(id);

			const marker = this.markers.get(id);
			if (marker)
			{
				marker.remove();
			}
			this.markers.delete(id);
			this.markerOriginalLatLngs.delete(id);
			this.markerConfigs.delete(id);
			this.clustering.deletePrevMarkerKey(id);
		});
		this.#fitToLayersInFlight = false;

		if (this.clustering.isEnabled)
		{
			this.clustering.updateClusters();
		}
	}

	removeLayers(ids)
	{
		if (!Array.isArray(ids))
		{
			console.error('removeLayers expects an array of layer identifiers');

			return;
		}

		if (this.mapInstance && !this.#styleReady)
		{
			this.#pendingStyleOps.push(() => this.removeLayers(ids));

			return;
		}

		ids.forEach((id) => {
			this.#removeLayerById(id);
			this.layers.delete(id);
			this.routeLayerTestRegistry?.remove(id);
		});
	}

	clearLayers()
	{
		if (this.mapInstance && !this.#styleReady)
		{
			this.#pendingStyleOps.push(() => this.clearLayers());

			return;
		}

		this.layers.forEach((descriptor, id) => {
			this.#removeLayerById(id);
		});
		this.layers.clear();
		this.routeLayerTestRegistry?.clear();
	}

	fitBounds(bounds, options = {})
	{
		if (!this.mapInstance)
		{
			console.error('Map instance is not initialized');

			return;
		}

		if (!Array.isArray(bounds) || bounds.length === 0)
		{
			console.error('Invalid bounds: empty or not an array');

			return;
		}

		this.#settleMarkerAnimations();

		const padding = this.normalizePadding(options.padding || this.fitBoundsPadding);
		const maxZoom = options.maxZoom === undefined ? this.fitBoundsMaxZoom : options.maxZoom;
		const duration = options.duration ?? ANIMATION_CONFIG.fitBounds.duration;
		// One-off pixel center shift (not persisted in the map state, unlike padding).
		const offset = Array.isArray(options.offset) ? options.offset : null;
		// Some fits (e.g. centering on a single point) should not run the cluster merge/split
		// transition, which hides markers for the duration of the flight and reads as a flicker.
		// Parity with fitToLayers: suppress the animation and let clustering re-render on zoomend.
		const skipClusterTransition = options.skipClusterTransition === true;

		if (bounds.length === 1
			&& this.#isCameraSettled(this.toLngLat(bounds[0]), Math.min(maxZoom, this.mapInstance.getMaxZoom())))
		{
			return;
		}

		this.clustering.suppressNextAnimation();

		if (this.clustering.isEnabled && !skipClusterTransition)
		{
			this.clustering.beginTransition();
		}

		if (bounds.length === 1)
		{
			// Single-point centering uses `offset` for any shift, NOT `padding`: easeTo writes its
			// `padding` into the map's persistent camera padding, which then STACKS onto the next
			// fitBounds' padding option (measured: 80+80->160, 125+125->250 = cramped). Forcing zero
			// here keeps the persistent padding clean so every fit frames identically.
			this.mapInstance.easeTo({
				center: this.toLngLat(bounds[0]),
				zoom: Math.min(maxZoom, this.mapInstance.getMaxZoom()),
				padding: { top: 0, right: 0, bottom: 0, left: 0 },
				duration,
				...(offset ? { offset } : {}),
			});

			return;
		}

		const llb = new maplibregl.LngLatBounds();
		bounds.forEach((c) => llb.extend(this.toLngLat(c)));

		if (llb.isEmpty())
		{
			this.clustering.cancelTransition();
			console.error('Invalid bounds');

			return;
		}

		this.mapInstance.fitBounds(llb, {
			padding,
			maxZoom,
			animate: true,
			duration,
			...(offset ? { offset } : {}),
		});
	}

	setZoom(zoom)
	{
		if (!this.mapInstance)
		{
			console.error('Map instance is not initialized');

			return;
		}

		this.mapInstance.easeTo({
			zoom,
			duration: ANIMATION_CONFIG.easeTo.duration,
			easing: ANIMATION_CONFIG.easeTo.easing,
		});
	}

	zoomIn()
	{
		if (!this.mapInstance)
		{
			console.error('Map instance is not initialized');

			return;
		}

		this.mapInstance.zoomIn();
	}

	zoomOut()
	{
		if (!this.mapInstance)
		{
			console.error('Map instance is not initialized');

			return;
		}

		this.mapInstance.zoomOut();
	}

	fitToLayers(maxZoom = null)
	{
		if (!this.mapInstance)
		{
			console.error('Map instance is not initialized');

			return;
		}

		this.#settleMarkerAnimations();

		// Compute bounds from stable data sources - not from what is currently
		// rendered on the map, since clustering and animations alter that.
		const bounds = [];

		this.markerOriginalLatLngs.forEach((latLng) => {
			bounds.push(latLng);
		});

		this.layers.forEach((descriptor) => {
			this.#collectLayerBoundPoints(descriptor).forEach((ll) => bounds.push(ll));
		});

		if (bounds.length === 0)
		{
			return;
		}

		// Skip if a fitToLayers-triggered animation is already in progress.
		// This prevents redundant calls (e.g. periodic polling) from restarting
		// the pan/zoom while it is still running.
		if (this.#fitToLayersInFlight)
		{
			return;
		}

		const targetMaxZoom = maxZoom === null ? this.fitBoundsMaxZoom : maxZoom;
		const padding = this.normalizePadding(this.fitBoundsPadding);
		const duration = ANIMATION_CONFIG.fitBounds.duration;

		if (bounds.length === 1
			&& this.#isCameraSettled(this.toLngLat(bounds[0]), Math.min(targetMaxZoom, this.mapInstance.getMaxZoom())))
		{
			return;
		}

		this.#fitToLayersInFlight = true;

		const clearInFlight = () => {
			this.#fitToLayersInFlight = false;
		};

		// Clear the flag once the animation completes so the next call can perform
		// a fresh check (e.g. after the user pans the map).
		this.mapInstance.once('moveend', clearInFlight);

		// Fallback: guarantee the flag clears even when the camera does not move (bounds
		// already fitted -> no 'moveend'), otherwise the flag would stay stuck and the manual
		// "fit to layers" button would stop working until markers change.
		setTimeout(clearInFlight, duration + 300);

		// Drive the camera directly (parity with Leaflet, which calls
		// mapInstance.fitBounds here rather than its own fitBounds, so the
		// clustering transition machinery is not engaged - the cluster manager
		// re-renders off its own zoomend listener).
		this.clustering.suppressNextAnimation();

		if (bounds.length === 1)
		{
			this.mapInstance.easeTo({
				center: this.toLngLat(bounds[0]),
				zoom: Math.min(targetMaxZoom, this.mapInstance.getMaxZoom()),
				// Zero padding: keep the persistent camera padding clean (see fitBounds single-point).
				padding: { top: 0, right: 0, bottom: 0, left: 0 },
				duration,
			});

			return;
		}

		const llb = new maplibregl.LngLatBounds();
		bounds.forEach((c) => llb.extend(this.toLngLat(c)));

		if (llb.isEmpty())
		{
			this.#fitToLayersInFlight = false;

			return;
		}

		this.mapInstance.fitBounds(llb, {
			padding,
			maxZoom: targetMaxZoom,
			animate: true,
			duration,
		});
	}

	enableClustering(options = {})
	{
		// From here on the clustering manager owns marker positions, and it cannot stop the walks itself:
		// enable() takes every marker off the map first. A marker folded into a cluster would otherwise
		// keep walking off-map, writing the lines bound to it.
		this.#cancelAllMarkerAnimations();
		this.clustering.enable(options);
	}

	disableClustering()
	{
		this.clustering.disable();
	}

	updateSettings(props = {})
	{
		if (props.fitBoundsPadding !== undefined)
		{
			this.fitBoundsPadding = props.fitBoundsPadding;
		}

		if (props.fitBoundsMaxZoom !== undefined)
		{
			this.fitBoundsMaxZoom = props.fitBoundsMaxZoom;
		}
	}

	getMarkerConfig(id)
	{
		return this.markerConfigs.get(id) ?? null;
	}

	setClusterIcon(markerIds, iconConfig)
	{
		this.clustering.setClusterIcon(markerIds, iconConfig);
	}

	setGrayscale(enabled)
	{
		this.#grayscaleEnabled = enabled === true;
		this.#applyTilePaint();
	}

	// Shared helpers exposed to ClusteringManagerMapLibre

	/**
	 * MapLibre analogue of Leaflet's L.divIcon: returns a DOM node built from
	 * { html, className, iconSize, iconAnchor }. Used by both addMarkers and the
	 * clustering manager.
	 */
	createDivIcon(html, className, iconSize, iconAnchor)
	{
		return this.#buildMarkerElement({
			html, className, iconSize, iconAnchor,
		});
	}

	/**
	 * Applies an icon config to an existing marker element in place (no node swap),
	 * so MapLibre's positioning transform is preserved. Used by the clustering
	 * manager's setClusterIcon (MapLibre has no Marker.setIcon()).
	 */
	applyIconToElement(el, markerIcon)
	{
		el.innerHTML = markerIcon.html ?? '';
		// MapLibre marks the element it positions with classes of its own (maplibregl-marker carries
		// the absolute positioning, maplibregl-marker-anchor-* the anchor), and on an element already
		// held by a Marker they have to survive the icon swap - the icon owns the rest of className.
		const markerClasses = [...el.classList].filter((name) => name.startsWith('maplibregl-'));
		el.className = [markerIcon.className ?? '', ...markerClasses].join(' ').trim();

		// Written unconditionally: applied in place, the element would otherwise keep the size of the
		// icon it had before.
		const [width, height] = Array.isArray(markerIcon.iconSize) ? markerIcon.iconSize : [];
		el.style.width = width === undefined ? '' : `${width}px`;
		el.style.height = height === undefined ? '' : `${height}px`;

		this.#applyAnchorOffset(el, markerIcon);
	}

	/**
	 * Normalizes fitBoundsPadding into a MapLibre padding object.
	 * @param {number[]|object} padding
	 * @returns {{top: number, left: number, bottom: number, right: number}}
	 */
	normalizePadding(padding)
	{
		return normalizePaddingPx(padding);
	}

	/**
	 * Maps an icon's iconAnchor/iconSize to a MapLibre Marker anchor keyword.
	 *
	 * MapLibre positions the marker so the chosen anchor keyword of the element
	 * sits on the coordinate. The host icons place the coordinate at iconAnchor
	 * (pixels from the element's top-left). When iconAnchor is exactly the
	 * horizontal center and vertical bottom, the 'bottom' keyword matches Leaflet
	 * exactly; the common "centered" case maps to 'center'. Any other anchor falls
	 * back to 'top-left' so #applyAnchorOffset can pin the exact pixel via offset.
	 */
	anchorFromIcon(markerIcon)
	{
		const size = markerIcon?.iconSize;
		const anchor = markerIcon?.iconAnchor;

		if (!Array.isArray(size) || !Array.isArray(anchor))
		{
			return 'center';
		}

		const [w, h] = size;
		const [ax, ay] = anchor;

		if (ax === w / 2 && ay === h)
		{
			return 'bottom';
		}

		if (ax === w / 2 && ay === h / 2)
		{
			return 'center';
		}

		if (ax === w / 2 && ay === 0)
		{
			return 'top';
		}

		// Non-standard anchor: pin top-left and offset so the iconAnchor pixel
		// lands on the coordinate (mirrors Leaflet's exact anchoring).
		return 'top-left';
	}

	/**
	 * Updates the GeoJSON path of a previously added line/polygon layer.
	 *
	 * Without options (or animated:false) the path is applied instantly - in-place setData + gradient
	 * refresh, byte-for-byte the previous behaviour (used by the clustering manager to redraw a
	 * simplified route polyline). With animated:true the geometry grows smoothly from the currently
	 * drawn geometry (descriptor.points) up to `path` over `duration` ms via a RAF loop of intermediate
	 * setData calls; the final frame is identical to the instant apply of the same path.
	 *
	 * Invariants: at most one active grow per layerId - a new call supersedes an unfinished one and
	 * starts from the currently drawn geometry; the final state (descriptor.points, gradient) matches
	 * the instant path exactly. Freshness gradientStops are progress-based (0..1 along the line), so they
	 * follow the changing geometry without recomputation. Source writes are capped at ~30 fps
	 * (GROW_SOURCE_UPDATE_INTERVAL_MS) while the RAF loop keeps its own cadence.
	 * @param {String|Number} layerId - host layer id
	 * @param {Array<Array>} path - array of [lat, lng]
	 * @param {{ animated?: Boolean, duration?: Number }} [options]
	 */
	setLayerPath(layerId, path, options = {})
	{
		const descriptor = this.layers.get(layerId);
		if (!descriptor || !this.mapInstance)
		{
			return;
		}

		const source = this.mapInstance.getSource(descriptor.sourceId);
		if (!source)
		{
			return;
		}

		// A new path for this layer always supersedes an unfinished grow of the same layer.
		const cancelled = this.#cancelLayerAnimation(layerId);

		if (!options.animated)
		{
			this.#applyLayerPath(layerId, descriptor, source, path);

			return;
		}

		// Supersede grows from where the previous frame stopped, not from the stored target.
		const fromLength = cancelled ? cancelled.coveredLength : this.#pathLength(descriptor.points);
		const duration = Number.isFinite(options.duration)
			? options.duration
			: ANIMATION_CONFIG.growSegment.duration;

		this.#animateLayerPath(layerId, descriptor, source, fromLength, path, duration);
	}

	/**
	 * Hides or shows every layer the host marked `collapsible` - the route's lines. Visibility rather
	 * than removal: the geometry stays, so coming back is a repaint and not a rebuild, and an in-flight
	 * grow is not disturbed. The page asks at the end of every zoom, and a line is written only when the
	 * answer changes it (#setLayerVisibility).
	 * @param {Boolean} isCollapsed
	 */
	setRouteLinesCollapsed(isCollapsed)
	{
		// Kept before anything is drawn or not drawn: this is the page's verdict on the day, and a marker
		// tap answers with it (#createMarker) whether or not there were lines on the map to take down.
		this.#routeCollapsed = isCollapsed === true;

		if (!this.mapInstance)
		{
			return;
		}

		this.layers.forEach((descriptor) => {
			if (!descriptor.collapsible || !this.mapInstance.getLayer(descriptor.layerId))
			{
				return;
			}

			this.#setLayerVisibility(descriptor.layerId, !isCollapsed);
		});
	}

	/**
	 * The host ids of the direction-arrow layers on the map - at most one, since the layer is not built
	 * for the command view. The page asks rather than knows: the id carries the host's own route prefix.
	 * @returns {Array<String|Number>}
	 */
	getHeadingLayerIds()
	{
		const ids = [];
		this.layers.forEach((descriptor, id) => {
			if (descriptor.type === 'headings')
			{
				ids.push(id);
			}
		});

		return ids;
	}

	/**
	 * Screen positions of a layer's points, in the coordinate frame of the map canvas.
	 *
	 * This is what replaced measuring a dom node per candidate: the page decides how the arrows are
	 * spaced by where they land on screen, and a projection answers that with arithmetic instead of a
	 * layout read - and answers it for a candidate that is not being drawn just as readily as for one
	 * that is, which a hidden node cannot do.
	 * @param {String|Number} layerId - host layer id
	 * @returns {Array<{order: number, x: number, y: number}>} in the order the layer holds its points
	 */
	projectLayerPoints(layerId)
	{
		const descriptor = this.layers.get(layerId);
		if (!descriptor || !this.mapInstance || typeof this.mapInstance.project !== 'function')
		{
			return [];
		}

		const points = Array.isArray(descriptor.points) ? descriptor.points : [];

		return points.map((point, index) => {
			const coords = Array.isArray(point) ? point : [point.lat, point.lng];
			const projected = this.mapInstance.project(this.toLngLat(coords)) ?? {};

			return {
				order: Number.isFinite(point?.order) ? point.order : index,
				x: projected.x,
				y: projected.y,
			};
		});
	}

	/**
	 * The arrows of one heading layer and every line of the map, laid out together on the map plane at the
	 * current zoom - what the page decides by whether an arrow would be drawn across the route.
	 *
	 * The plane and not the screen, because that is where both are drawn: the arrow lies flat on the map
	 * (icon-rotation-alignment map, which icon-pitch-alignment follows) and a line is stroked on it, each in the
	 * pixels of the current zoom, so how the two stand against each other is a matter of the zoom alone. A pan or
	 * a turn moves the camera over the plane and nothing on it, so of the camera only a zoom changes the scene -
	 * when the page asks again at the end of a turn or a tilt, it is for what it reads off the screen, and the
	 * scene comes out the same.
	 *
	 * A TILT is the one move of the camera the plane cannot answer for, and then nothing is answered: null.
	 * Tilted, the engine draws neither of the two at the size the plane holds it. A line keeps the width it is
	 * stroked at in pixels of the SCREEN, so the further up a tilted view it runs the more ground its stroke lies
	 * over - several times what the same stroke covers at the centre of the view. And a symbol is scaled by the
	 * perspective ratio of the vendored shader itself, `clamp(0.5 + 0.5 * distance_ratio, 0.0, 4.0)` with the
	 * ratio taken as the camera's distance to the arrow over its distance to the centre of the view, so the
	 * arrow's own footprint runs from half of what the plane holds to four times it. Both stretches go the same
	 * way: the page would be told an arrow stands clear of a line it is in fact drawn across. An answer that
	 * optimistic is worse than none, since nothing about it tells the page it was not checked - so it is not
	 * given. Null and not an empty scene, which the page reads as "no candidate is clear" and which would take
	 * every arrow off a tilted map; null leaves the candidates standing and spaced, the way they were before the
	 * crossing rule existed. Modelling the tilt instead would mean rebuilding that shader and the camera's
	 * projection here, off internals of the engine nothing else in this service reaches into.
	 *
	 * An arrow comes as the outline the layer draws it with rather than as a point: whether a line runs through
	 * it depends on where its head and its shaft are, and that is the layer's to know (placeHeadingOutline).
	 * Every line on the map comes, not only the lines of that route: a map that draws heading arrows draws one
	 * route, and an arrow across any line on it reads as lying across that route.
	 *
	 * An arrow comes with its axis as well - the stretch of line it stands beside, from abreast of its tail to
	 * abreast of its tip (placeHeadingAxis). The glyph is anchored on its middle, so whether the arrow lies along
	 * its line whole or hangs its tail out past the start of the day, its tip on past a bend, is a question about
	 * where that stretch runs against the line, and only the layer knows how long the glyph is.
	 * @param {String|Number} layerId - host id of a heading layer
	 * @returns {?{
	 *   arrows: Array<{order: number, outline: Array<number>, axis: Array<number>}>,
	 *   lines: Array<{width: number, path: Array<number>}>,
	 * }} outlines, axes and paths as flat x, y pairs; both lists empty for a layer that draws no arrows, and the
	 *   whole scene null while the camera is tilted, the plane standing for nothing then
	 */
	projectHeadingScene(layerId)
	{
		const descriptor = this.layers.get(layerId);
		if (!descriptor || descriptor.type !== 'headings' || !this.mapInstance)
		{
			return { arrows: [], lines: [] };
		}

		// Straight down or nothing, for the reason above. Exactly zero rather than nearly: a tilt dragged back
		// flat stops at the map's minimum pitch, which is zero, so a camera the user has levelled reads as
		// levelled - while how far a tilt has to go before it matters is a question about the drawn screen,
		// which is the very thing the plane cannot see.
		if (this.mapInstance.getPitch() !== 0)
		{
			return null;
		}

		const zoom = this.mapInstance.getZoom();
		const arrows = descriptor.points.map((point, index) => {
			const anchor = toMapPlane([point.lat, point.lng], zoom);

			return {
				order: Number.isFinite(point.order) ? point.order : index,
				outline: placeHeadingOutline(anchor, point.bearing),
				axis: placeHeadingAxis(anchor, point.bearing),
			};
		});

		const lines = [];
		this.layers.forEach((line) => {
			if (line.type !== 'polyline' || !Array.isArray(line.points))
			{
				return;
			}

			lines.push({
				width: line.lineWidth,
				path: line.points.flatMap((coords) => toMapPlane(coords, zoom)),
			});
		});

		return { arrows, lines };
	}

	/**
	 * Draws exactly the heading arrows the page picked, in ONE write per layer: the selection goes into
	 * the layer's own opacity expression next to the fit rule, rather than being applied feature by
	 * feature. Nothing is remembered between calls - the set is stated whole every time, so an arrow that
	 * was dropped comes back the moment it is picked again.
	 * @param {Iterable<number>} orders - the `order`s to show; empty draws none and hides no layer
	 */
	setHeadingArrowsShown(orders)
	{
		if (!this.mapInstance)
		{
			return;
		}

		const shown = [...(orders ?? [])].filter((order) => Number.isFinite(order));

		this.layers.forEach((descriptor) => {
			if (descriptor.type !== 'headings' || !this.mapInstance.getLayer(descriptor.layerId))
			{
				return;
			}

			this.mapInstance.setPaintProperty(
				descriptor.layerId,
				'icon-opacity',
				buildHeadingOpacityExpression(descriptor.headingOpacity ?? 1, shown),
			);
		});
	}

	/**
	 * Hides or shows the direction-arrow layers whole - the three cases where the arrows say nothing
	 * worth saying (the day fits the frame, its points have collapsed, the delivery has not settled).
	 * Visibility rather than removal, for the reason setRouteLinesCollapsed uses it: the geometry stays,
	 * so coming back is a repaint.
	 * @param {Boolean} isVisible
	 */
	setHeadingLayerVisible(isVisible)
	{
		if (!this.mapInstance)
		{
			return;
		}

		this.layers.forEach((descriptor) => {
			if (descriptor.type !== 'headings' || !this.mapInstance.getLayer(descriptor.layerId))
			{
				return;
			}

			this.#setLayerVisibility(descriptor.layerId, isVisible);
		});
	}

	/**
	 * Writes the visibility of a layer only when it changes. A change of layout is a relayout in MapLibre:
	 * the source of the layer goes back to its worker and every tile of it is built again. MapLibre skips a
	 * write equal to the value the layer holds, but a layer built without a visibility holds none at all, so
	 * the first 'visible' it was told counted as a change - and the page tells the route's lines their
	 * visibility at the end of every zoom, so the first zoom after a line was put up rebuilt it whole. A
	 * layer that holds no visibility is drawn, and is read here as the visible one it is.
	 * @param {String} layerId - MapLibre layer id
	 * @param {Boolean} isVisible
	 */
	#setLayerVisibility(layerId, isVisible)
	{
		const visibility = isVisible ? 'visible' : 'none';
		if ((this.mapInstance.getLayoutProperty(layerId, 'visibility') ?? 'visible') === visibility)
		{
			return;
		}

		this.mapInstance.setLayoutProperty(layerId, 'visibility', visibility);
	}

	/**
	 * @param {String|Number} layerId - host layer id
	 * @returns {Boolean} whether an animated grow is currently running for the layer
	 */
	isLayerAnimating(layerId)
	{
		return this.#layerAnimations.has(layerId);
	}

	/**
	 * @param {String|Number} id - marker id
	 * @returns {Boolean} whether the marker is currently gliding towards a new position
	 */
	isMarkerAnimating(id)
	{
		return this.#markerAnimations.has(id);
	}

	sendEvent(type, data = {})
	{
		// eslint-disable-next-line no-undef
		BXNativeBridge?.sendEvent(type, data);
	}

	// Private helpers

	/**
	 * The single point where the look of the basemap is derived, and it reads both of its inputs
	 * at once - the colour scheme and the workday grayscale mode. Neither input writes paint on
	 * its own, so a scheme change cannot leak a property the other scheme never sets.
	 * The result is the complete raster paint of the ground layer, never a subset of it.
	 * @returns {Object}
	 */
	#tilePaint()
	{
		const isDark = this.colorScheme === 'dark';

		if (!isDark)
		{
			return {
				...LIGHT_TILE_PAINT,
				'raster-saturation': this.#grayscaleEnabled
					? TILE_SATURATION_GRAY
					: TILE_SATURATION_COLOR,
			};
		}

		// The workday grayscale mode is a real state in the dark scheme too, now that the basemap
		// has colour to give up: an unstarted, paused or closed day drops the whole ground to grey.
		return {
			...DARK_GROUND_PAINT,
			'raster-saturation': this.#grayscaleEnabled
				? TILE_SATURATION_GRAY
				: DARK_TILE_SATURATION,
		};
	}

	/**
	 * Companion of #tilePaint for the ink draw. Reads the workday grayscale mode too, and for the same
	 * reason the ground does: with DARK_INK_SATURATION the road web carries a colour of its own, so an
	 * unstarted or closed day has something to take away here as well. Left coloured, the roads would
	 * stay amber on an otherwise grey map and the state would read as a drawing bug.
	 * @returns {Object}
	 */
	#inkPaint()
	{
		return {
			...DARK_INK_PAINT,
			'raster-saturation': this.#grayscaleEnabled ? TILE_SATURATION_GRAY : DARK_INK_SATURATION,
		};
	}

	#applyTilePaint()
	{
		if (!this.mapInstance)
		{
			return;
		}

		if (!this.#styleReady)
		{
			this.#pendingStyleOps.push(() => this.#applyTilePaint());

			return;
		}

		if (!this.mapInstance.getLayer(OSM_LAYER_ID))
		{
			return;
		}

		const write = (layerId, paint) => {
			Object.keys(paint).forEach((property) => {
				this.mapInstance.setPaintProperty(layerId, property, paint[property]);
			});
		};

		write(OSM_LAYER_ID, this.#tilePaint());

		if (this.mapInstance.getLayer(OSM_INK_LAYER_ID))
		{
			write(OSM_INK_LAYER_ID, this.#inkPaint());
		}
	}

	/**
	 * The tile layers of the initial style. Their paint is part of the style rather than a write
	 * after 'load', so a dark map never shows a light first frame.
	 * @returns {Array<Object>}
	 */
	#tileLayers()
	{
		const layer = (id, paint) => ({
			id,
			type: 'raster',
			source: OSM_SOURCE_ID,
			// Show tiles instantly without the default ~300ms fade-in. The fade
			// (not a network re-download - tiles are served from MapLibre's cache
			// on re-zoom, verified) is what reads as "tiles reloading on zoom";
			// Leaflet displayed tiles instantly, so match that.
			paint: { 'raster-fade-duration': 0, ...paint },
		});

		const layers = [layer(OSM_LAYER_ID, this.#tilePaint())];

		if (this.colorScheme === 'dark')
		{
			layers.push(layer(OSM_INK_LAYER_ID, this.#inkPaint()));
		}

		return layers;
	}

	/**
	 * @param {Array<Number>} targetLngLat
	 * @param {Number} targetZoom
	 * @returns {Boolean}
	 */
	#isCameraSettled(targetLngLat, targetZoom)
	{
		const map = this.mapInstance;

		if (Math.abs(map.getZoom() - targetZoom) > 1e-3)
		{
			return false;
		}

		const target = map.project(targetLngLat);
		const center = map.project(map.getCenter());

		return Math.hypot(target.x - center.x, target.y - center.y) < 1;
	}

	/**
	 * Whether the marker already registered under `id` can take a new config without being rebuilt.
	 *
	 * MapLibre fixes the anchor keyword at construction (Marker has no anchor setter), so a config
	 * that moves the anchor is the one case the existing marker cannot absorb.
	 */
	#canUpdateMarkerInPlace(id, markerIcon)
	{
		const previousIcon = this.markerConfigs.get(id)?.markerIcon;
		if (!this.markers.has(id) || previousIcon === undefined)
		{
			return false;
		}

		return this.anchorFromIcon(previousIcon) === this.anchorFromIcon(markerIcon);
	}

	#createMarker(id, config)
	{
		const { coords, markerIcon } = config;
		const el = this.#buildMarkerElement(markerIcon, id);

		el.addEventListener('click', (domEvent) => {
			domEvent.stopPropagation();
			this.sendEvent(CheckInMapEventType.MARKER_CLICKED, {
				markerId: id,
				// Read on click rather than captured: this element outlives the config it was built
				// from, because a later addMarkers moves the marker instead of rebuilding it.
				coords: this.getMarkerConfig(id)?.coords,
				// The collapse is read on click for the same reason, and it is the whole of what the host
				// has to go by: the verdict is the page's (check-in-map, applyZoomState) and never leaves
				// this side otherwise. Collapsed, the day's own figures are off the map and the only marker
				// a finger can reach is the pin the day was traded for - so the tap means the day, not a
				// point of it. Said only when true, so every other tap is the message it always was.
				...(this.#routeCollapsed ? { collapsed: true } : {}),
			});
		});

		// Remove old marker if exists (parity with Leaflet replace-by-id).
		const previousMarker = this.markers.get(id);
		if (previousMarker)
		{
			// A walk outlives the marker it moves: its frames hold the instance and keep writing the
			// lines bound to it, so it has to end before the instance leaves the map.
			this.cancelMarkerAnimation(id);
			previousMarker.remove();
			this.clustering.markRemoved(id);
		}

		const marker = new maplibregl.Marker({
			element: el,
			anchor: this.anchorFromIcon(markerIcon),
			...(Array.isArray(config.offset) ? { offset: config.offset } : {}),
		}).setLngLat(this.toLngLat(coords));

		this.markers.set(id, marker);

		if (!this.clustering.isEnabled)
		{
			marker.addTo(this.mapInstance);
			// Tell the manager this marker is on the map so a later enableClustering()
			// can hide it (Leaflet derived this from mapInstance.hasLayer()).
			this.clustering.markAdded(id);
		}

		return marker;
	}

	/**
	 * Applies a config to the marker already registered under `id`, keeping its DOM node.
	 *
	 * An unchanged icon leaves the node untouched: a re-inserted avatar <img> is not guaranteed to be
	 * painted in the frame it was inserted in, which on Android shows as a blink of the marker once
	 * per geolocation fix. The marker is not re-added to the map for the same reason - MapLibre's
	 * Marker.addTo starts with a remove() that detaches the element.
	 */
	#updateMarker(id, config)
	{
		const marker = this.markers.get(id);
		const previousConfig = this.markerConfigs.get(id);

		// An update places the marker at once, so a walk still running would take it away again on
		// the next frame.
		this.cancelMarkerAnimation(id);

		if (!this.#sameIconConfig(previousConfig.markerIcon, config.markerIcon))
		{
			this.applyIconToElement(marker.getElement(), config.markerIcon);
		}

		if (!this.#samePixelPair(previousConfig.offset, config.offset))
		{
			marker.setOffset(Array.isArray(config.offset) ? config.offset : [0, 0]);
		}

		marker.setLngLat(this.toLngLat(config.coords));

		return marker;
	}

	/**
	 * Whether two icon configs would paint an element the same way.
	 *
	 * `iconKey` (location.check-in, icon-key.js) identifies the source an icon was built from and
	 * wins over the markup: generated html is not comparable. A key on one side only means the icon
	 * changed its nature; ready-made html carries no key and is its own identity.
	 */
	#sameIconConfig(a, b)
	{
		if (a.iconKey !== undefined || b.iconKey !== undefined)
		{
			return a.iconKey === b.iconKey;
		}

		return a.html === b.html
			&& (a.className ?? '') === (b.className ?? '')
			&& this.#samePixelPair(a.iconSize, b.iconSize)
			&& this.#samePixelPair(a.iconAnchor, b.iconAnchor);
	}

	// Compares the [x, y] pixel pairs of a marker config (iconSize, iconAnchor, offset). Two
	// non-arrays count as equal: every reader of these fields guards them with Array.isArray,
	// so an absent pair and a malformed one have the same effect.
	#samePixelPair(a, b)
	{
		if (Array.isArray(a) && Array.isArray(b))
		{
			return a[0] === b[0] && a[1] === b[1];
		}

		return !Array.isArray(a) && !Array.isArray(b);
	}

	#buildMarkerElement(markerIcon, id)
	{
		const el = document.createElement('div');
		this.applyIconToElement(el, markerIcon);

		if (id !== undefined && id !== null)
		{
			el.setAttribute('testId', id);
			el.setAttribute('data-testid', id);
		}

		return el;
	}

	// When anchorFromIcon falls back to 'top-left', apply a CSS offset so the
	// element's iconAnchor pixel still lands on the coordinate. For the recognized
	// keyword anchors MapLibre already positions correctly, so no offset is needed.
	#applyAnchorOffset(el, markerIcon)
	{
		if (this.anchorFromIcon(markerIcon) !== 'top-left')
		{
			return;
		}

		const [ax, ay] = markerIcon.iconAnchor;
		// Store the offset on the element; MapLibre's Marker applies element
		// position via transform, and a negative margin shifts the anchor pixel
		// onto the coordinate without fighting MapLibre's transform.
		el.style.marginLeft = `${-ax}px`;
		el.style.marginTop = `${-ay}px`;
	}

	#sourceId(id)
	{
		return `layer-src-${id}`;
	}

	#layerId(id)
	{
		return `layer-${id}`;
	}

	// Density the glyph is rasterised at. Registered alongside the image, so MapLibre divides the raster
	// back down to its nominal 26x136 whatever the screen: a device that shows more pixels gets a sharper
	// arrow, not a bigger one.
	#headingIconPixelRatio()
	{
		const density = Math.ceil(globalThis.devicePixelRatio || HEADING_ICON_DEFAULT_PIXEL_RATIO);

		return Math.min(HEADING_ICON_MAX_PIXEL_RATIO, Math.max(1, density));
	}

	#ensureHeadingImage()
	{
		if (!this.mapInstance || this.mapInstance.hasImage(HEADING_ICON_ID))
		{
			return;
		}

		const ratio = this.#headingIconPixelRatio();
		const image = this.#createHeadingSdfImage(ratio);
		if (image)
		{
			this.mapInstance.addImage(HEADING_ICON_ID, image, { sdf: true, pixelRatio: ratio });
		}
	}

	#createHeadingSdfImage(ratio)
	{
		const width = HEADING_ICON_WIDTH_PX * ratio;
		const height = HEADING_ICON_HEIGHT_PX * ratio;
		const canvas = document.createElement('canvas');
		canvas.width = width;
		canvas.height = height;

		const ctx = canvas.getContext('2d');
		if (!ctx || typeof Path2D !== 'function')
		{
			return null;
		}

		// An SDF image is a mask: only the alpha channel is read, and the colour comes from icon-color at
		// draw time. The path is the design's own, filled at the icon's nominal scale and drawn pointing
		// north - `icon-rotate` turns it to the bearing.
		ctx.scale(ratio, ratio);
		ctx.fillStyle = '#ffffff';
		ctx.fill(new Path2D(HEADING_ICON_PATH));

		return { width, height, data: ctx.getImageData(0, 0, width, height).data };
	}

	#removeLayerById(id)
	{
		// Stop any grow in flight before the source is gone, so a queued frame cannot setData on it.
		this.#cancelLayerAnimation(id);

		const descriptor = this.layers.get(id);
		if (!descriptor || !this.mapInstance)
		{
			return;
		}

		if (this.mapInstance.getLayer(descriptor.layerId))
		{
			this.mapInstance.removeLayer(descriptor.layerId);
		}

		if (this.mapInstance.getSource(descriptor.sourceId))
		{
			this.mapInstance.removeSource(descriptor.sourceId);
		}
	}

	#buildLayerGeoJson(type, points)
	{
		if (!Array.isArray(points))
		{
			return null;
		}

		switch (type)
		{
			case 'polyline':
				return {
					type: 'Feature',
					properties: {},
					geometry: {
						type: 'LineString',
						coordinates: points.map((p) => this.toLngLat(p)),
					},
				};
			case 'polygon':
				return {
					type: 'Feature',
					properties: {},
					geometry: {
						type: 'Polygon',
						coordinates: [points.map((p) => this.toLngLat(p))],
					},
				};
			case 'circle':
				// Leaflet L.circle(points, options) takes a single [lat,lng] center;
				// represent it as a Point and render with a circle layer.
				return {
					type: 'Feature',
					properties: {},
					geometry: {
						type: 'Point',
						coordinates: this.toLngLat(Array.isArray(points[0]) ? points[0] : points),
					},
				};
			case 'headings':
				return {
					type: 'FeatureCollection',
					features: points.map((point, index) => ({
						type: 'Feature',
						properties: {
							bearing: point.bearing,
							// Route order, and the key the page picks a subset by. Falls back to the
							// delivery order, which the host builds in route order anyway.
							order: Number.isFinite(point.order) ? point.order : index,
							// Room the arrow has on the straight stretch it stands beside; see
							// buildHeadingOpacityExpression.
							straightMercatorMeters: point.straightMercatorMeters,
						},
						geometry: {
							type: 'Point',
							coordinates: this.toLngLat([point.lat, point.lng]),
						},
					})),
				};
			default:
				return null;
		}
	}

	#buildLayerSpec(type, layerId, sourceId, options, points)
	{
		switch (type)
		{
			case 'polyline':
			{
				const paint = {
					'line-color': options.color ?? '#3388ff',
					'line-width': options.weight ?? 3,
					'line-opacity': options.opacity ?? 1,
				};

				if (options.dashArray)
				{
					// Array form (e.g. [2, 2]) is a MapLibre line-dasharray in
					// line-width units - pass it through. String form ("16, 8") is the
					// legacy Leaflet CSS-pixel notation - convert it.
					paint['line-dasharray'] = Array.isArray(options.dashArray)
						? options.dashArray
						: this.#parseDashArray(options.dashArray, paint['line-width']);
				}

				if (this.#hasGradientStops(options))
				{
					// Freshness stops are progress-based (0..1 along the line), so they follow an
					// in-place setData without recomputation.
					paint['line-gradient'] = buildLineGradientExpression(options.gradientStops);
				}

				return {
					id: layerId,
					type: 'line',
					source: sourceId,
					layout: {
						'line-cap': options.lineCap ?? 'round',
						'line-join': options.lineJoin ?? 'round',
					},
					paint,
				};
			}
			case 'polygon':
				return {
					id: layerId,
					type: 'fill',
					source: sourceId,
					paint: {
						'fill-color': options.fillColor ?? options.color ?? '#3388ff',
						'fill-opacity': options.fillOpacity ?? options.opacity ?? 0.2,
					},
				};
			case 'circle':
				return {
					id: layerId,
					type: 'circle',
					source: sourceId,
					paint: {
						'circle-radius': options.radius ?? 10,
						'circle-color': options.fillColor ?? options.color ?? '#3388ff',
						'circle-opacity': options.fillOpacity ?? options.opacity ?? 0.2,
						'circle-stroke-color': options.color ?? '#3388ff',
						'circle-stroke-width': options.weight ?? 3,
					},
				};
			case 'headings':
				return {
					id: layerId,
					type: 'symbol',
					source: sourceId,
					// No minzoom, unlike the chevron edition this spec was reconfigured from: the heading
					// arrow is wanted exactly at the overview scale, where the day stops fitting the frame
					// and the line alone no longer says which way it ran. Whether it is drawn at all is
					// answered by icon-opacity below and, layer-wide, by setHeadingLayerVisible.
					layout: {
						'symbol-placement': 'point',
						'icon-image': HEADING_ICON_ID,
						// Constant icon-size keeps the lateral offset (below) zoom-independent: icon-offset
						// is multiplied by icon-size, so a variable size would slide the arrow off the line.
						'icon-size': 1,
						'icon-rotate': ['get', 'bearing'],
						'icon-rotation-alignment': 'map',
						'icon-allow-overlap': true,
						'icon-ignore-placement': true,
						// Anchored on its middle, because that is the point it turns about, and pushed
						// sideways from there. icon-offset is applied in the icon frame ROTATED by
						// icon-rotate, so the x component is a shift ACROSS the bearing - the same lateral
						// step the dom glyph took with translateX, and it follows the arrow round on a day
						// that ran south or west. Negative: the design puts the arrow on the left of the
						// way travelled.
						'icon-anchor': 'center',
						'icon-offset': [...HEADING_ICON_OFFSET],
					},
					paint: {
						// One colour, whatever the day: by the design the heading arrow is base2 and marks
						// neither a stale stretch nor a closed day.
						'icon-color': this.#headingColor ?? HEADING_FALLBACK_COLOR,
						'icon-opacity': buildHeadingOpacityExpression(options.opacity ?? 1),
					},
				};
			default:
				return null;
		}
	}

	// Leaflet dashArray is a CSS string ("8 8" or "8,8") in pixels; MapLibre
	// line-dasharray is an array of dash/gap lengths expressed in line widths.
	#parseDashArray(dashArray, lineWidth)
	{
		const width = lineWidth || 1;
		const parts = String(dashArray)
			.split(/[\s,]+/)
			.map((n) => parseFloat(n))
			.filter((n) => !Number.isNaN(n))
			.map((n) => n / width);

		return parts.length > 0 ? parts : [2, 2];
	}

	// Returns the layer's geographic extent as an array of [lat, lng] points.
	// Uses the points stored in the descriptor (original host coordinates) so no
	// private MapLibre source internals are touched - parity with Leaflet's
	// fitToLayers, which extends bounds by each layer's getLatLng/getBounds.
	#collectLayerBoundPoints(descriptor)
	{
		const points = Array.isArray(descriptor.points) ? descriptor.points : [];

		// Heading candidates are kept whole (see #normalizeLayerPoints); they stand ON the drawn route, so
		// the day's frame is the same with them as without - but the coordinates still have to come out in
		// the [lat, lng] shape every other layer stores.
		return descriptor.type === 'headings'
			? points.map((point) => [point.lat, point.lng])
			: points;
	}

	// Normalizes raw layer points into an array of [lat, lng] for bounds/path use.
	// `circle` accepts a single center; polyline/polygon accept a list of points.
	#normalizeLayerPoints(type, points)
	{
		if (!Array.isArray(points))
		{
			return [];
		}

		if (type === 'circle')
		{
			return Array.isArray(points[0]) ? [points[0]] : [points];
		}

		// Heading candidates keep their whole descriptor: `order` is what the page picks a subset by and
		// `bearing` is what the layer turns the glyph with, and projectLayerPoints has to hand the page
		// back the order along with the screen position. #collectLayerBoundPoints takes the coordinates
		// out of them for fitToLayers.
		if (type === 'headings')
		{
			return points.filter((point) => point && Number.isFinite(point.lat) && Number.isFinite(point.lng));
		}

		return points;
	}

	#hasGradientStops(options)
	{
		return Array.isArray(options?.gradientStops) && options.gradientStops.length > 0;
	}

	// Instant in-place path update: setData + stored geometry. The final state of an animated grow is
	// identical to this, so the two paths converge (setLayerPath invariant).
	#applyLayerPath(layerId, descriptor, source, path)
	{
		const geojson = this.#buildLayerGeoJson(descriptor.type, path);
		if (geojson)
		{
			source.setData(geojson);
			descriptor.points = this.#normalizeLayerPoints(descriptor.type, path);
			this.routeLayerTestRegistry?.upsert(layerId, descriptor.type, path);
		}
	}

	// Grows the layer geometry from arc length `fromLength` up to `targetPoints` over `duration` ms.
	// descriptor.points is set to the final target up front so bounds/fitToLayers frame the whole route
	// while the visual grows; only the drawn geometry is interpolated per frame. A non-line layer, an
	// empty/degenerate target, unchanged geometry or a missing RAF fall back to an instant apply. Progress
	// is driven by wall-clock time, so a slow device degrades to fewer, larger steps rather than
	// stretching in time.
	//
	// Per-frame cost is kept off the whole track: the target is converted to [lng, lat] once, the cut
	// vertex is found by a cursor that only moves forward (`covered` is monotonic), and the source write
	// is capped at ~30 fps. The final frame applies the exact target once.
	#animateLayerPath(layerId, descriptor, source, fromLength, targetPoints, duration)
	{
		const target = Array.isArray(targetPoints) ? targetPoints : [];
		descriptor.points = this.#normalizeLayerPoints(descriptor.type, target);

		const canAnimate = descriptor.type === 'polyline'
			&& target.length >= 2
			&& duration > 0
			&& typeof requestAnimationFrame === 'function';

		if (!canAnimate)
		{
			this.#applyLayerPath(layerId, descriptor, source, target);

			return;
		}

		const cumulative = this.#cumulativeLengths(target);
		const total = cumulative[cumulative.length - 1];
		const startLength = Math.min(fromLength, total);

		// Nothing to grow (unchanged geometry, or the drawn line already covers the target): apply the
		// final path instantly so unchanged segments of a multi-segment route do not spin a RAF loop.
		if (total <= 0 || startLength >= total)
		{
			this.#applyLayerPath(layerId, descriptor, source, target);

			return;
		}

		const targetLngLat = target.map((point) => this.toLngLat(point));
		const easing = ANIMATION_CONFIG.easeTo.easing;
		const startedAt = this.#now();
		const record = { rafId: 0, coveredLength: fromLength };
		this.#layerAnimations.set(layerId, record);

		let cutIndex = 0;
		let lastWriteAt = -Infinity;

		const step = () => {
			// Bail if the map is gone or a newer call for this layer superseded this animation.
			if (!this.mapInstance || this.#layerAnimations.get(layerId) !== record)
			{
				return;
			}

			const now = this.#now();
			const progress = Math.min(1, (now - startedAt) / duration);

			if (progress >= 1)
			{
				this.#layerAnimations.delete(layerId);
				this.#applyLayerPath(layerId, descriptor, source, target);

				return;
			}

			if (now - lastWriteAt >= GROW_SOURCE_UPDATE_INTERVAL_MS)
			{
				const covered = startLength + (total - startLength) * easing(progress);
				while (cutIndex + 1 < target.length && cumulative[cutIndex + 1] <= covered)
				{
					cutIndex++;
				}

				const frame = this.#growFrameGeoJson(targetLngLat, cumulative, cutIndex, covered);
				source.setData(frame);
				this.routeLayerTestRegistry?.upsert(
					layerId,
					descriptor.type,
					frame.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
				);
				record.coveredLength = covered;
				lastWriteAt = now;
			}

			record.rafId = requestAnimationFrame(step);
		};

		record.rafId = requestAnimationFrame(step);
	}

	// One grow frame: the already converted target prefix up to `cutIndex`, plus the interpolated head at
	// arc length `covered`. The prefix is a slice of shared (never mutated) [lng, lat] pairs, and both the
	// array and the feature are fresh objects - MapLibre serializes a setData payload asynchronously, so
	// nothing handed to the source may be reused or mutated afterwards.
	#growFrameGeoJson(targetLngLat, cumulative, cutIndex, covered)
	{
		const coordinates = targetLngLat.slice(0, cutIndex + 1);

		if (cutIndex + 1 < targetLngLat.length)
		{
			const segmentLength = cumulative[cutIndex + 1] - cumulative[cutIndex];
			const t = segmentLength > 0 ? (covered - cumulative[cutIndex]) / segmentLength : 0;
			const from = targetLngLat[cutIndex];
			const to = targetLngLat[cutIndex + 1];
			coordinates.push([
				from[0] + (to[0] - from[0]) * t,
				from[1] + (to[1] - from[1]) * t,
			]);
		}

		return {
			type: 'Feature',
			properties: {},
			geometry: { type: 'LineString', coordinates },
		};
	}

	/**
	 * Moves a placed marker to new coordinates instead of replacing it by id (`animate: true`). The instance is
	 * reused, so an infinite CSS animation in the icon (the pulse of an active employee) keeps running. Only while
	 * the marker stands on the map on its own (isMarkerOnMap); in a cluster the caller falls back to replace-by-id.
	 *
	 * @returns {Boolean} true when the update has been handled here.
	 */
	#moveMarkerSmoothly(id, config)
	{
		const marker = this.markers.get(id);
		const previousConfig = this.markerConfigs.get(id);

		if (config.animate !== true || !marker || !this.mapInstance || !this.clustering.isMarkerOnMap(id))
		{
			return false;
		}

		// A reused marker keeps the anchor it was constructed with, so a change there has to go through
		// the replace-by-id path. The offset is rewritable on the marker itself and does not stop a walk.
		if (this.anchorFromIcon(previousConfig?.markerIcon) !== this.anchorFromIcon(config.markerIcon))
		{
			return false;
		}

		const { lng, lat } = marker.getLngLat();
		const from = [lat, lng];
		const to = config.coords;

		this.#refreshMarkerIcon(marker, config.markerIcon, previousConfig?.markerIcon);

		if (!this.#samePixelPair(previousConfig?.offset, config.offset))
		{
			marker.setOffset(Array.isArray(config.offset) ? config.offset : [0, 0]);
		}

		const zIndex = config.zIndex ?? null;
		marker.getElement().style.zIndex = zIndex === null ? '' : String(zIndex * 10000);

		this.markerConfigs.set(id, config);
		this.markerOriginalLatLngs.set(id, to);

		this.#animateMarkerMove(id, marker, from, to, config.animateDuration ?? ANIMATION_CONFIG.easeTo.duration);

		return true;
	}

	// Rewrites the icon of a reused marker only when the new config actually draws something else -
	// an innerHTML swap would restart any CSS animation the icon runs.
	#refreshMarkerIcon(marker, markerIcon, previous)
	{
		if (previous && this.#sameIconConfig(previous, markerIcon))
		{
			return;
		}

		this.applyIconToElement(marker.getElement(), markerIcon);
	}

	// Glides the marker from `from` to `to` ([lat, lng] both) by interpolating its coordinate, not by a CSS
	// transform: MapLibre rewrites that transform on every map `move` frame, so a transition on it would drag
	// the marker behind the map during any camera move (the map follows the live position).
	#animateMarkerMove(id, marker, from, to, duration)
	{
		this.cancelMarkerAnimation(id);

		const canAnimate = duration > 0
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-typeof
			&& typeof requestAnimationFrame === 'function'
			&& (from[0] !== to[0] || from[1] !== to[1]);

		if (!canAnimate)
		{
			marker.setLngLat(this.toLngLat(to));
			this.#drawFollowerLayers(id, to);

			return;
		}

		const startedAt = this.#now();
		const easing = ANIMATION_CONFIG.easeTo.easing;
		const record = { rafId: 0, position: from };
		this.#markerAnimations.set(id, record);

		const followerInterval = this.#followerUpdateInterval(id);
		let lastFollowerWriteAt = -Infinity;

		const step = () => {
			// Bail if the map is gone or a newer update for this marker superseded this move.
			if (!this.mapInstance || this.#markerAnimations.get(id) !== record)
			{
				return;
			}

			const now = this.#now();
			const progress = Math.min(1, (now - startedAt) / duration);

			if (progress >= 1)
			{
				this.#markerAnimations.delete(id);
				marker.setLngLat(this.toLngLat(to));
				// The last write is never skipped: the followed line has to end on the exact geometry
				// the caller sent, whatever the throttle did to the frames before it.
				this.#drawFollowerLayers(id, to);

				return;
			}

			const t = easing(progress);
			const position = [
				from[0] + (to[0] - from[0]) * t,
				from[1] + (to[1] - from[1]) * t,
			];
			record.position = position;
			marker.setLngLat(this.toLngLat(position));

			if (now - lastFollowerWriteAt >= followerInterval)
			{
				this.#drawFollowerLayers(id, position);
				lastFollowerWriteAt = now;
			}

			record.rafId = requestAnimationFrame(step);
		};

		record.rafId = requestAnimationFrame(step);
	}

	// How often the lines bound to this marker are written while it walks. The longest one decides: they
	// are all written from the same frame, so the frame costs what the longest costs. Read once per walk -
	// the answer must not cost a pass over the layers on every frame.
	#followerUpdateInterval(markerId)
	{
		let longest = 0;

		this.layers.forEach((descriptor) => {
			if (descriptor.followMarker === markerId
				&& descriptor.type === 'polyline'
				&& Array.isArray(descriptor.points))
			{
				longest = Math.max(longest, descriptor.points.length);
			}
		});

		return followerUpdateIntervalMs(longest);
	}

	/**
	 * Where the marker is drawn right now: the frame of a running move, its settled coordinate
	 * otherwise. This is what a line bound with `followMarker` ends at.
	 * @returns {Array<Number>|null} [lat, lng]
	 */
	#markerPosition(markerId)
	{
		const running = this.#markerAnimations.get(markerId);
		if (running)
		{
			return running.position;
		}

		const marker = this.markers.get(markerId);
		if (!marker)
		{
			return null;
		}

		const { lat, lng } = marker.getLngLat();

		return [lat, lng];
	}

	// The path a followed line is drawn with: the geometry as sent, its final vertex moved onto the
	// marker. Never mutates the stored points - they stay the target the move ends on.
	#pathWithFollowedTip(points, position)
	{
		if (!Array.isArray(points) || points.length === 0 || !position)
		{
			return points;
		}

		const drawn = points.slice(0, -1);
		drawn.push(position);

		return drawn;
	}

	// Writes every line bound to this marker with its tip on the given position, from the frames of the move
	// itself - tip and marker are the same coordinate of the same frame. A grow running on the same layer is
	// left alone: it ends on the exact path the caller sent, and the next frame of the move puts the tip back.
	#drawFollowerLayers(markerId, position)
	{
		if (!this.mapInstance || !this.#styleReady)
		{
			return;
		}

		this.layers.forEach((descriptor, layerId) => {
			if (descriptor.followMarker !== markerId
				|| descriptor.type !== 'polyline'
				|| this.#layerAnimations.has(layerId))
			{
				return;
			}

			const source = this.mapInstance.getSource(descriptor.sourceId);
			if (!source)
			{
				return;
			}

			const drawnPoints = this.#pathWithFollowedTip(descriptor.points, position);
			source.setData(this.#buildLayerGeoJson(descriptor.type, drawnPoints));
			this.routeLayerTestRegistry?.upsert(layerId, descriptor.type, drawnPoints);
		});
	}

	/**
	 * Stops a running move, leaving the marker on the frame it had reached. Public because the
	 * clustering manager calls it whenever it places that marker itself: the position has one owner
	 * at a time, and this is where the move hands it back.
	 * @param {String|Number} id - marker id
	 */
	cancelMarkerAnimation(id)
	{
		const record = this.#markerAnimations.get(id);
		if (!record)
		{
			return;
		}

		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-typeof
		if (typeof cancelAnimationFrame === 'function')
		{
			cancelAnimationFrame(record.rafId);
		}
		this.#markerAnimations.delete(id);
	}

	/**
	 * Ends every running walk on its destination. A camera fit frames the scene by the coordinates the
	 * markers are walking TO (it is built from markerOriginalLatLngs), so a marker still on its way would
	 * stand off the frame built for it - at the closest zoom, near the screen edge instead of the centre.
	 */
	#settleMarkerAnimations()
	{
		[...this.#markerAnimations.keys()].forEach((id) => {
			this.cancelMarkerAnimation(id);

			const marker = this.markers.get(id);
			const target = this.markerOriginalLatLngs.get(id);
			if (marker && target)
			{
				marker.setLngLat(this.toLngLat(target));
				this.#drawFollowerLayers(id, target);
			}
		});
	}

	#cancelAllMarkerAnimations()
	{
		this.#markerAnimations.forEach((record) => {
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-typeof
			if (typeof cancelAnimationFrame === 'function')
			{
				cancelAnimationFrame(record.rafId);
			}
		});
		this.#markerAnimations.clear();
	}

	#cancelLayerAnimation(layerId)
	{
		const record = this.#layerAnimations.get(layerId);
		if (!record)
		{
			return null;
		}

		if (typeof cancelAnimationFrame === 'function')
		{
			cancelAnimationFrame(record.rafId);
		}
		this.#layerAnimations.delete(layerId);

		return record;
	}

	#cancelAllLayerAnimations()
	{
		this.#layerAnimations.forEach((record) => {
			if (typeof cancelAnimationFrame === 'function')
			{
				cancelAnimationFrame(record.rafId);
			}
		});
		this.#layerAnimations.clear();
	}

	#now()
	{
		return (typeof performance !== 'undefined' && typeof performance.now === 'function')
			? performance.now()
			: Date.now();
	}

	// Euclidean length of a segment in lat/lng degrees. Only relative distances (progress ratios) matter
	// for the grow, so a planar metric over the short route is sufficient and metric-consistent.
	#pointDistance(a, b)
	{
		return Math.hypot(a[0] - b[0], a[1] - b[1]);
	}

	#pathLength(points)
	{
		if (!Array.isArray(points) || points.length < 2)
		{
			return 0;
		}

		let length = 0;
		for (let i = 1; i < points.length; i++)
		{
			length += this.#pointDistance(points[i - 1], points[i]);
		}

		return length;
	}

	#cumulativeLengths(points)
	{
		const cumulative = [0];
		for (let i = 1; i < points.length; i++)
		{
			cumulative.push(cumulative[i - 1] + this.#pointDistance(points[i - 1], points[i]));
		}

		return cumulative;
	}
}
