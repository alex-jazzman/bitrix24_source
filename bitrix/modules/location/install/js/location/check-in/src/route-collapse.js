import { MarkerType } from './marker-type';
import { CI_MARKER_SIZE } from './checkin-tokens';

// When do a route's own points come off the map?
//
// The old answer was a zoom number, and a zoom number is secretly a route length: 13 is ~2.2 km across a
// phone screen, so any day longer than that vanished at the very moment it was framed. One number cannot
// follow the spread of every day - it is a compromise, not a measurement. This module is the measurement.
//
// Markers are DOM nodes and keep their pixel size at every zoom, so what changes as the camera pulls out
// is not their size but the ground between them. Whether two figures touch is therefore a fact about the
// route's own spacing, about the boxes the design draws it in and about the current camera, not about the
// zoom alone. A day packed into one district collapses close in; a day spread across a city stays
// readable far out; both by the same rule.

// Ground metres one CSS pixel spans at zoom 0 on the equator - on the 512 px world of MapLibre GL
// (Transform.tileSize = 512, worldSize = 512 * 2^zoom), not the classic 256 px tile pyramid. The zoom
// this is divided by is the engine's own getZoom(), handed over by onZoomChanged; only the MapLibre
// engine reports one, so no other world reaches this rule. The 256 px figure is twice this, and with it
// a pixel reads as twice the ground: the figures would come off a whole zoom step later than their boxes
// say. The same number as MERCATOR_METERS_PER_PIXEL_Z0 of location.osm.check-in-maplibre and the
// stafftrackmobile stack-zoom copy; checkin-token-mirrors.test.js of stafftrackmobile holds the three
// together.
const EQUATOR_METRES_PER_PIXEL = 78271.51696;

// How wide each figure of the route is drawn, read off the engine's own marker sizes rather than written
// out again: a change to CI_KANT or to any fill moves the thresholds with it, and route-collapse.test.js
// reads the same tokens back, so a geometry change that this list misses lands as a failure instead of
// as a silently wrong threshold. STACK is drawn by the dot-cluster disc (marker-icon-factory
// getStackIconConfig), which is why its box is looked up under that name and not under its own.
const MARKER_BOX_PX = Object.freeze({
	[MarkerType.NUM_PIN]: CI_MARKER_SIZE.NUM_PIN.iconSize[0],
	[MarkerType.AUTO_DOT]: CI_MARKER_SIZE.AUTO_DOT.iconSize[0],
	[MarkerType.STACK]: CI_MARKER_SIZE.DOT_CLUSTER.iconSize[0],
	[MarkerType.START_POINT]: CI_MARKER_SIZE.START_POINT.iconSize[0],
	[MarkerType.FINISH_POINT]: CI_MARKER_SIZE.FINISH_POINT.iconSize[0],
	[MarkerType.ROUTE_END]: CI_MARKER_SIZE.ROUTE_END.iconSize[0],
});

// The route figures the collapse is ABOUT: the things a person reads as "his day on the map". The heading
// ladder is deliberately not among them - its candidates stand every fifty metres by construction, and
// counting them would drag the measure down and collapse every route everywhere.
//
// The employee's pin is not among them either, for a different reason: the pin is what the day is
// handed TO and it stays on the map after the trade, so it is not one of the things whose running
// together the rule is asking about. On the stand all but one route has a figure within a metre of its
// pin - it stands where the route ends - so counted as a place it would add an edge of nearly zero to
// every day, and a day has no more say in its own collapse for having been measured against itself.
//
// The finish disc of a closed day is in the list although it, too, stays on the map after the trade: it
// is a figure of the route as drawn, standing on a coordinate of the day the same way the start disc
// does, and the question here is about the picture the reader is looking at while the day is open. This
// is also the list the stylesheet takes off on `ci-zoom-collapsed`, minus the disc - the one place the
// two part company.
const COLLAPSIBLE_TYPES = new Set(Object.keys(MARKER_BOX_PX));

// The markers a day can be left standing on once its figures have gone, and the reason the collapse is
// allowed to take them off at all. An open day ends on the employee's pin; a closed day draws no pin and
// ends on the finish disc, which the design gives the day's count to. A day that puts up neither is not
// collapsed (check-in-map.js applyZoomState): traded against nothing, a collapse is an erasure.
const COLLAPSE_PIN_TYPES = new Set([MarkerType.EMPLOYEE_AVATAR, MarkerType.FINISH_POINT]);

// The avatar is measured but never becomes a place: it is not in MARKER_BOX_PX, so a live position
// cannot add a join to the day, it can only hold the day open until it touches the day's figures.
//
// Nor is it centred on its point the way the figures are: it is a pin standing ON the point (its anchor is
// the bottom of the box), and what it draws there is a disc as wide as the box - the 56 shape and its ring -
// with its centre this far above the point.
const AVATAR_DISC_RADIUS_PX = CI_MARKER_SIZE.EMPLOYEE_AVATAR.iconSize[0] / 2;
const AVATAR_DISC_RISE_PX = CI_MARKER_SIZE.EMPLOYEE_AVATAR.iconAnchor[1] - AVATAR_DISC_RADIUS_PX;

const isFinitePair = (point) => Array.isArray(point)
	&& Number.isFinite(point[0])
	&& Number.isFinite(point[1]);

const isUsablePlace = (place) => isFinitePair(place?.coords) && MARKER_BOX_PX[place?.type] > 0;

export function metresPerPixel(zoom, latitude)
{
	if (!Number.isFinite(zoom) || !Number.isFinite(latitude))
	{
		return EQUATOR_METRES_PER_PIXEL;
	}

	return (EQUATOR_METRES_PER_PIXEL * Math.cos((latitude * Math.PI) / 180)) / (2 ** zoom);
}

const EARTH_RADIUS_METRES = 6_371_000;

function haversineMeters(a, b)
{
	const toRad = (deg) => (deg * Math.PI) / 180;
	const dLat = toRad(b[0] - a[0]);
	const dLng = toRad(b[1] - a[1]);
	const h = (Math.sin(dLat / 2) ** 2)
		+ (Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * (Math.sin(dLng / 2) ** 2));

	return EARTH_RADIUS_METRES * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Two figures touch when the ground between their centres is less than half the sum of their boxes.
 * Every figure of the route is centre-anchored, so its box is the whole clearance it needs - the same
 * arithmetic STACK_SPLIT_PX / ENDPOINT_SPLIT_PX of stafftrackmobile do the other way round, from one box
 * to the zoom that opens a group. Each pair is counted by its OWN boxes rather than by one figure for
 * all of them: an endpoint disc is nearly twice a check-in dot, and a single number for both either
 * hides a pair of discs that already overlap or holds apart a pair of dots with room to spare.
 *
 * @param {string} a marker type
 * @param {string} b marker type
 * @returns {number} px between two centres at which that pair exactly touches
 */
function touchingDistancePx(a, b)
{
	return (MARKER_BOX_PX[a] + MARKER_BOX_PX[b]) / 2;
}

/**
 * The PLACES a day draws: one per coordinate, each in the widest box standing on it.
 *
 * Several figures on one coordinate are drawn over each other by construction and not by the camera -
 * the route's line ends on the stop it ends on, and a stack stands where its members stand. Left as two
 * places they are a join of zero, and a day made of nothing else would answer "already one blob" at
 * every camera there is: a day whose stack and dot share a coordinate had its points gone even at the
 * camera that frames it. Folded, such a day has one place and nothing to measure, which is the honest
 * answer - there is no room between its figures for a camera to use up.
 *
 * @param {Array<{coords: [number, number], type: string}>} places
 * @returns {Array<{coords: [number, number], type: string}>}
 */
function distinctPlaces(places)
{
	const byCoordinate = new Map();
	(Array.isArray(places) ? places : []).filter(isUsablePlace).forEach((place) => {
		const key = `${place.coords[0]},${place.coords[1]}`;
		const kept = byCoordinate.get(key);
		if (!kept || MARKER_BOX_PX[place.type] > MARKER_BOX_PX[kept.type])
		{
			byCoordinate.set(key, place);
		}
	});

	return [...byCoordinate.values()];
}

/**
 * The three-quarter mark of a list of numbers, interpolated between the two values it falls between -
 * the "type 7" quantile, the one R and NumPy answer with unless told otherwise.
 *
 * Interpolating is not a nicety here. A day makes one to eight joins, and on lists that short the
 * nearest-RANK quartile lands on the largest value itself for 39 of the stand's 64 multi-place days: the
 * statistic would be the maximum wearing a different name, and the change would do nothing on more than
 * half the days it is for. Read between the two neighbours it is a real three-quarter mark on every list
 * of three or more.
 *
 * @param {Array<number>} values at least one
 * @returns {number}
 */
function upperQuartile(values)
{
	const sorted = [...values].sort((a, b) => a - b);
	const position = (sorted.length - 1) * 0.75;
	const below = Math.floor(position);
	const above = Math.min(below + 1, sorted.length - 1);

	return sorted[below] + ((position - below) * (sorted[above] - sorted[below]));
}

/**
 * The camera at which the day stops being more than one thing, in ground metres per screen pixel: pull
 * further out than this and the whole route is a single blob.
 *
 * What the collapse TRADES is a day for one avatar wearing a count, so the question it has to answer is
 * not "does some pair touch" but "is there still more than one thing to see". A day of a start disc, a
 * stack across the city and a stop beside that stack has three places at a camera that shows two of them
 * as one lump: the lump is worse than it could be, and the day is still a day - a line running from one
 * end of the screen to the other. Traded away, it is an avatar and a number, and the line, the second
 * place and the direction are all gone. So the figures come off only once the day has substantially run
 * together, and never at the first pair to touch.
 *
 * Pairwise touching is still the whole vocabulary: places are joined into one blob by the same
 * touchingDistancePx as before, and the day is characterised by the THREE-QUARTER mark of those joins -
 * the tree that links every place to every other through its nearest reachable neighbour, its edges laid
 * out in order and read three quarters of the way up.
 *
 * Not the WIDEST edge, though the widest edge is what "they have all run together" literally means. The
 * widest edge is a single join, and a single join is often a single errand: a day of three stops in one
 * courtyard and one trip across town is held open by that trip while the courtyard has been an
 * unreadable smudge for a zoom step and a half. Three quarters lets the body of the day answer and keeps
 * the one outlying join from deciding for it - on the one-to-eight-join lists a real day has, that is
 * what the quartile amounts to. It costs nothing where cost would matter: over the 75 seeded days
 * neither statistic takes a single day off the map at the camera that frames it, and on the 11 days of
 * two places the two agree exactly, because two places make one join and there is nothing to choose
 * between. What it buys is all 64 multi-place days collapsing sooner, by a fifth of a zoom step at the
 * median.
 *
 * This replaces the MEDIAN of each place's nearest-neighbour clearance, which was chosen so that "one
 * tight pair must not collapse a spread-out day" and could not keep that promise: both members of a
 * tight pair name each other as nearest, so one pair casts TWO of the day's votes, and real routes have
 * three to nine places. On the 75 seeded days of the stand the median took 10 days off the map at the
 * very camera that frames them - among them a day of three places decided outright by two stops 175 m
 * apart while the rest of it was 250 px wide. The three-quarter mark takes none of the 75 off at its
 * framing camera, and on every day of two places it is the same number the median gave, because with two
 * places there is only one join to make: route-collapse.test.js holds both ends on stand coordinates.
 *
 * @param {Array<{coords: [number, number], type: string}>} places
 * @returns {number|null} null for fewer than two usable places
 */
export function touchingScaleMetresPerPixel(places)
{
	const distinct = distinctPlaces(places);
	if (distinct.length < 2)
	{
		return null;
	}

	// Prim's tree, grown from an arbitrary place: which place it starts at cannot change the ANSWER,
	// because every spanning tree of least total weight carries the same multiset of edge weights - so
	// the sorted list below, and every quantile of it, is a fact about the day rather than about where
	// the walk happened to begin.
	const joined = [distinct[0]];
	const waiting = distinct.slice(1);
	const joins = [];

	while (waiting.length > 0)
	{
		let nearestIndex = 0;
		let nearestGap = Infinity;
		waiting.forEach((place, index) => {
			joined.forEach((other) => {
				const gap = haversineMeters(place.coords, other.coords)
					/ touchingDistancePx(place.type, other.type);
				if (gap < nearestGap)
				{
					nearestGap = gap;
					nearestIndex = index;
				}
			});
		});

		joins.push(nearestGap);
		joined.push(waiting[nearestIndex]);
		waiting.splice(nearestIndex, 1);
	}

	return upperQuartile(joins);
}

/**
 * The route figures in a marker batch, each with the type its box is read from, keyed by marker id and
 * ready for the tracker the map keeps across ADD/REMOVE/CLEAR.
 *
 * A marker the host holds back for the collapse (`collapsedOnly`) is left out: it is drawn on no camera
 * the day is open at, so it is not one of the figures whose running together is being measured. It also
 * stands on a figure that IS measured - the group that swallowed the day's end - and being the wider box
 * of the two it would answer for that place instead of it.
 *
 * @param {Array<{id: string, config?: {coords?: [number, number], markerIcon?: {type?: string, data?: object}}}>} markers
 * @returns {Map<string, {coords: [number, number], type: string}>}
 */
export function collectCollapsePoints(markers)
{
	const collected = new Map();
	(Array.isArray(markers) ? markers : []).forEach((marker) => {
		const type = marker?.config?.markerIcon?.type;
		const coords = marker?.config?.coords;
		const isHeldBack = marker?.config?.markerIcon?.data?.collapsedOnly === true;
		if (COLLAPSIBLE_TYPES.has(type) && isFinitePair(coords) && !isHeldBack)
		{
			collected.set(String(marker.id), { coords, type });
		}
	});

	return collected;
}

/**
 * Ids of the markers the collapse hands the day over to - the employee's pin, or the finish disc a closed
 * day ends on instead (COLLAPSE_PIN_TYPES). Kept by id, like the places, so the map can follow them
 * across ADD/REMOVE/CLEAR.
 *
 * A disc the host holds back for the collapse counts as readily as one the day already draws: held back
 * or not, it is what the day is traded for.
 *
 * @param {Array<{id: string, config?: {markerIcon?: {type?: string}}}>} markers
 * @returns {Set<string>}
 */
export function collectCollapsePins(markers)
{
	const collected = new Set();
	(Array.isArray(markers) ? markers : []).forEach((marker) => {
		if (COLLAPSE_PIN_TYPES.has(marker?.config?.markerIcon?.type))
		{
			collected.add(String(marker.id));
		}
	});

	return collected;
}

/**
 * The employee avatars in a marker batch, keyed by marker id: the "you are here" position a live day is
 * left standing on. Only an avatar the map can place is kept - one without coordinates has no gap to
 * measure.
 *
 * @param {Array<{id: string, config?: {coords?: [number, number], markerIcon?: {type?: string}}}>} markers
 * @returns {Map<string, [number, number]>}
 */
export function collectCollapseAvatars(markers)
{
	const collected = new Map();
	(Array.isArray(markers) ? markers : []).forEach((marker) => {
		const coords = marker?.config?.coords;
		if (marker?.config?.markerIcon?.type === MarkerType.EMPLOYEE_AVATAR && isFinitePair(coords))
		{
			collected.set(String(marker.id), coords);
		}
	});

	return collected;
}

/**
 * The scale at which an avatar's disc touches the nearest figure of the day, on a north-up screen.
 *
 * A figure L metres from the avatar's point, n of them north, stands (e, -n) / s from the point at s metres a
 * pixel, while the centre of the disc stands RISE px above it. The two touch once the centres are the disc's
 * radius plus the figure's half-box apart (the reach): (L / s)^2 - 2 * RISE * n / s + RISE^2 = reach^2, whose
 * root for s is the expression below. Due north that is L / (reach + RISE): the disc runs into the figure
 * further out than the two half-boxes would say. Due south it is L / (reach - RISE): the figure has to come up
 * under the point. The reach is past RISE for every figure, so the scale is positive for a figure off the
 * point and 0 for one standing on it. A turned map carries the figure round the point while the pin stays
 * upright; the rule keeps north up.
 *
 * @param {[number, number]} avatar
 * @param {Array<{coords: [number, number], type: string}>} distinct
 * @returns {number}
 */
function avatarTouchingScale(avatar, distinct)
{
	return Math.min(...distinct.map((place) => {
		const ground = haversineMeters(avatar, place.coords);
		const northward = EARTH_RADIUS_METRES * (((place.coords[0] - avatar[0]) * Math.PI) / 180);
		const reach = AVATAR_DISC_RADIUS_PX + (MARKER_BOX_PX[place.type] / 2);
		const span = (reach ** 2) - (AVATAR_DISC_RISE_PX ** 2);
		const rise = AVATAR_DISC_RISE_PX * northward;

		return (Math.sqrt((rise ** 2) + ((ground ** 2) * span)) - rise) / span;
	}));
}

/**
 * The camera at which the day may be traded for the marker it is left standing on, in ground metres per
 * screen pixel: its figures have run together (touchingScaleMetresPerPixel) AND every avatar has touched
 * the nearest of them, so the farthest avatar decides. An avatar standing on a figure has a gap of zero
 * and changes nothing; a finish disc is a place, not an avatar.
 *
 * @param {Array<{coords: [number, number], type: string}>} places the tracked route figures
 * @param {Array<[number, number]>} avatars the tracked avatar positions
 * @returns {?{metresPerPixel: number, latitude: number}} null for fewer than two usable places
 */
export function collapseThreshold(places, avatars = [])
{
	const touchingScale = touchingScaleMetresPerPixel(places);
	if (touchingScale === null)
	{
		// One place, so there is no room between figures to run out and nothing that can read as a pile.
		// Such a route is never taken off the map: the team view draws one avatar per person and no route
		// figures at all. The line, the start and the arrows come off with the figures, so a rule for them
		// here would hide a whole day for a crowding that cannot happen.
		//
		// A day of one STOP is no longer one of these. Its end is a place as much as its start is - drawn
		// as the route-end dot under the employee's pin on an open day, and as the finish disc on a closed
		// one - and leaving that dot out of the count is what kept a day of two fixes 6.7 m apart on the
		// map as a start disc glued to a pin, at every zoom, for ever.
		return null;
	}

	const distinct = distinctPlaces(places);
	const avatarScale = (Array.isArray(avatars) ? avatars : [])
		.filter((avatar) => isFinitePair(avatar))
		.reduce((farthest, avatar) => Math.max(farthest, avatarTouchingScale(avatar, distinct)), 0)
	;

	return {
		metresPerPixel: Math.max(touchingScale, avatarScale),
		latitude: distinct[0].coords[0],
	};
}

/**
 * @param {number} zoom
 * @param {?{metresPerPixel: number, latitude: number}} threshold see collapseThreshold
 * @returns {boolean}
 */
export function shouldCollapseAt(zoom, threshold)
{
	return threshold !== null && metresPerPixel(zoom, threshold.latitude) > threshold.metresPerPixel;
}

/**
 * Whether the route's figures should come off the map at this camera.
 *
 * @param {number} zoom
 * @param {Array<{coords: [number, number], type: string}>} places the tracked route figures
 * @param {Array<[number, number]>} avatars the tracked avatar positions
 * @returns {boolean}
 */
export function shouldCollapseRoute(zoom, places, avatars = [])
{
	return shouldCollapseAt(zoom, collapseThreshold(places, avatars));
}
