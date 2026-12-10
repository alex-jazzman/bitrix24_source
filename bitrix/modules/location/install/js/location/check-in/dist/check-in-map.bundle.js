/* eslint-disable */
this.BX = this.BX || {};
this.BX.Location = this.BX.Location || {};
(function (exports, location_source, location_core, ui_avatar) {
	'use strict';

	// The big arrow beside a route says which way the day ran. It is worth saying only while the map cannot
	// say it by itself: a day small enough to be seen whole is followed by eye from its start to its end and
	// needs no arrow. A day bigger than the map is never all on screen at once, the stretch in view is just a
	// blue line, and which way along it the person walked is unanswerable.
	//
	// So the question is asked of the SIZE of the route against the size of the map, never of where the
	// camera has put it. The page picks the arrows again when a zoom, a turn or a tilt of the camera ends, and
	// not on a pan, so the rule has to give the same answer wherever a pan leaves the route - and a size is what
	// a pan cannot change. A turn can change it, since the box is taken along the edges of the screen and not of
	// the day, and so can a tilt; that is why the end of either asks again. The price is taken knowingly: a day
	// that fits by size but has been dragged partly past the edge stays without arrows until the camera is next
	// zoomed, turned or tilted.

	// A route that merely touches the edge is not comfortably "all there": the eye cannot tell a line that
	// ends at the border from one that continues past it. A route counts as fitting only if it would leave
	// this much room on every side.
	const ROUTE_FULLY_VISIBLE_MARGIN_PX = 24;
	const isFiniteRect$1 = rect => Boolean(rect) && Number.isFinite(rect.left) && Number.isFinite(rect.right) && Number.isFinite(rect.top) && Number.isFinite(rect.bottom);

	/**
	 * Whether the route is small enough to be seen whole in the map, with room to spare - wherever the camera
	 * has it right now.
	 *
	 * @param {{left: number, right: number, top: number, bottom: number}} view the map's own box; only its size
	 *   is read
	 * @param {Array<{left: number, right: number, top: number, bottom: number}>} routeRects boxes of the
	 *   route's markers, which stand at its extremes as well as along it - the box they span together is the
	 *   room the route takes
	 * @param {number} [margin] the room required on every side
	 * @returns {boolean} false for an empty route - there is nothing to fit
	 */
	function doesRouteFitView(view, routeRects, margin = ROUTE_FULLY_VISIBLE_MARGIN_PX) {
		if (!isFiniteRect$1(view) || !Array.isArray(routeRects) || routeRects.length === 0 || !routeRects.every(rect => isFiniteRect$1(rect))) {
			return false;
		}
		const extent = routeRects.reduce((span, rect) => ({
			left: Math.min(span.left, rect.left),
			right: Math.max(span.right, rect.right),
			top: Math.min(span.top, rect.top),
			bottom: Math.max(span.bottom, rect.bottom)
		}));
		return extent.right - extent.left <= view.right - view.left - 2 * margin && extent.bottom - extent.top <= view.bottom - view.top - 2 * margin;
	}

	// Which of the route's direction arrows can be drawn without lying across the route.
	//
	// The arrow stands BESIDE the line - the engine steps it to the left of the way travelled - and the design
	// leaves it a couple of pixels clear of the stroke it marks. Nothing keeps every other stroke of the same day
	// out of it: the way back down the same street, drawn a few metres over; a courier's second pass along the
	// same avenue; a bend turning towards the arrow's side before the arrow ends; the dashed bridge over a gap.
	// An arrow drawn across a line says the day ran across it, which is the one thing a direction mark must not
	// say. So a candidate whose arrow a line runs into - its centreline, or its paint deeper than the kant every
	// route line is drawn over (TOLERATED_OVERLAP_PX) - is not offered to the spacing at all, and the walk steps
	// on to the next clear candidate instead of leaving that stretch without an arrow.
	//
	// The question is asked of the map plane the engine lays out (projectHeadingScene), not of the screen: the
	// glyph lies flat on the map and the lines are stroked on it, both in the pixels of the current zoom, so a pan
	// or a turn of the camera changes nothing in the answer and only a zoom does - which is when the page asks.
	// And it is asked of the arrow's drawn OUTLINE, not of its box: a line running through the room between the
	// shaft and the arrow's own stroke touches no paint of the arrow, and a box would take the arrow away for it.
	//
	// The walk of the spacing asks the same of the arrows it has already drawn (trackDrawnHeadings): an arrow is not
	// drawn over another one either, outline against outline for the same reason - the arrows of the two ways along one
	// line stand closer to each other's boxes than to each other's paint.

	// How many segments of a line share one bounding box. A route is a path, so consecutive segments stay close
	// together and a run of them spans a small box: an arrow looks into the segments of only the runs whose boxes
	// it overlaps. A long day then costs an arrow a few hundred box checks rather than a segment test per vertex.
	const SEGMENTS_PER_RUN$1 = 16;

	// How deep the paint of a line may reach into an arrow before the arrow counts as drawn across it: the width
	// of the kant, the casing every route line is stroked over, which shows this much on either side of its colour
	// (a 6 px line over a 10 px kant - ROUTE_LINE_WEIGHT and ROUTE_LINE_KANT of the stafftrackmobile check-in
	// content; a kant of another width wants this changed with it). A line whose centreline stays out of an arrow
	// may then lay its kant over the arrow's edge, and never its colour.
	//
	// Without the allowance an arrow is taken away by the very line it stands beside. The design leaves the
	// nearest corner of the head only 2 px clear of that kant, while the host turns a candidate to the bearing of
	// the one edge it stands on (route-heading), and a dense track wanders: a vertex a metre off a straight street
	// leans the 15-20 m edge into it by some 3-4 degrees, which carries the head - 46 px ahead of the candidate -
	// a pixel or two into the kant of the street beyond at zoom 15-16. That is the line brushing its own arrow,
	// not running across it. Nearer such a vertex, at a zoom further in or on a track that wanders more, the head
	// reaches the colour and the arrow still goes: that wants a bearing read over more than one edge, not a wider
	// allowance, which would let the colour of every other line onto the arrows as well.
	//
	// A centreline is never allowed for: a line that crosses into an arrow takes it away however thin it is - the
	// way back through the shaft, another part of the day across it, the street itself bending into the head.
	const TOLERATED_OVERLAP_PX = 2;

	// How far apart the paint of two drawn arrows has to stay. Two arrows come together where a day comes back along a
	// street it has already walked the same way (heading-spacing), and an arrow lying over another reads as one blot
	// rather than two marks of a direction. A few pixels keep two apart for the eye and leave standing the arrows of the
	// two ways along one line, which face each other across it 14 px apart, head to head.
	const HEADING_GAP_PX = 4;

	// The side of a cell of the grid the drawn arrows are filed by: about the length of an arrow, so that an arrow lies
	// in a few cells and a cell holds only the arrows that could come near it.
	const DRAWN_CELL_PX = 128;
	const isFlatPath$1 = (values, minPairs) => Array.isArray(values) && values.length >= minPairs * 2 && values.length % 2 === 0 && values.every(value => Number.isFinite(value));

	// Twice the signed area of the triangle p-q-r: which side of the line p-q the point r is on.
	const orientation = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
	function pointToSegmentDistanceSquared$1(px, py, ax, ay, bx, by) {
		const dx = bx - ax;
		const dy = by - ay;
		const lengthSquared = dx * dx + dy * dy;
		const along = lengthSquared > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared)) : 0;
		const offsetX = ax + along * dx - px;
		const offsetY = ay + along * dy - py;
		return offsetX * offsetX + offsetY * offsetY;
	}

	// Zero for segments that cross. Segments that only touch - an end on the other one - are caught by the
	// distances from the ends, which are zero then as well.
	function segmentsDistanceSquared(ax, ay, bx, by, cx, cy, dx, dy) {
		const crossesCd = orientation(cx, cy, dx, dy, ax, ay) > 0 !== orientation(cx, cy, dx, dy, bx, by) > 0;
		const crossesAb = orientation(ax, ay, bx, by, cx, cy) > 0 !== orientation(ax, ay, bx, by, dx, dy) > 0;
		if (crossesCd && crossesAb) {
			return 0;
		}
		return Math.min(pointToSegmentDistanceSquared$1(ax, ay, cx, cy, dx, dy), pointToSegmentDistanceSquared$1(bx, by, cx, cy, dx, dy), pointToSegmentDistanceSquared$1(cx, cy, ax, ay, bx, by), pointToSegmentDistanceSquared$1(dx, dy, ax, ay, bx, by));
	}

	// Even-odd rule: the arrow's outline is not convex (the head is wider than the shaft), so a point is inside
	// when a ray from it crosses the outline an odd number of times.
	function isInsideOutline(px, py, outline) {
		const count = outline.length / 2;
		let inside = false;
		for (let i = 0; i < count; i++) {
			const j = (i + count - 1) % count;
			const xi = outline[2 * i];
			const yi = outline[2 * i + 1];
			const xj = outline[2 * j];
			const yj = outline[2 * j + 1];
			if (yi > py !== yj > py && px < (xj - xi) * (py - yi) / (yj - yi) + xi) {
				inside = !inside;
			}
		}
		return inside;
	}
	function boundsOf(path, fromVertex, toVertex, margin) {
		const bounds = {
			minX: Infinity,
			minY: Infinity,
			maxX: -Infinity,
			maxY: -Infinity
		};
		for (let vertex = fromVertex; vertex <= toVertex; vertex++) {
			bounds.minX = Math.min(bounds.minX, path[2 * vertex]);
			bounds.maxX = Math.max(bounds.maxX, path[2 * vertex]);
			bounds.minY = Math.min(bounds.minY, path[2 * vertex + 1]);
			bounds.maxY = Math.max(bounds.maxY, path[2 * vertex + 1]);
		}
		return {
			minX: bounds.minX - margin,
			minY: bounds.minY - margin,
			maxX: bounds.maxX + margin,
			maxY: bounds.maxY + margin
		};
	}
	const boundsApart = (a, b) => a.maxX < b.minX || a.minX > b.maxX || a.maxY < b.minY || a.minY > b.maxY;

	/**
	 * A line made ready to be tested against many arrows: its reach and the boxes of its runs, each already widened
	 * by it. The reach is how far past its centreline the paint of the stroke counts against an arrow - its radius
	 * less the overlap an arrow tolerates (TOLERATED_OVERLAP_PX), and never less than the centreline itself.
	 * @returns {?{path: Array<number>, reach: number, runs: Array<object>}} null for a line that draws nothing
	 */
	function prepareStroke(line) {
		if (!isFlatPath$1(line?.path, 2)) {
			return null;
		}
		const {
			path,
			width
		} = line;
		// A line of no known width is still a line: its centreline is held against the arrow.
		const radius = Number.isFinite(width) && width > 0 ? width / 2 : 0;
		const reach = Math.max(0, radius - TOLERATED_OVERLAP_PX);
		const segmentCount = path.length / 2 - 1;
		const runs = [];
		for (let first = 0; first < segmentCount; first += SEGMENTS_PER_RUN$1) {
			const end = Math.min(first + SEGMENTS_PER_RUN$1, segmentCount);
			// A run of segments [first, end) spans the vertices first..end.
			runs.push({
				first,
				end,
				...boundsOf(path, first, end, reach)
			});
		}
		return {
			path,
			reach,
			runs
		};
	}
	function segmentTouchesOutline(ax, ay, bx, by, reach, outline) {
		const reachSquared = reach * reach;
		const count = outline.length / 2;
		for (let i = 0; i < count; i++) {
			const j = (i + count - 1) % count;
			const distanceSquared = segmentsDistanceSquared(ax, ay, bx, by, outline[2 * j], outline[2 * j + 1], outline[2 * i], outline[2 * i + 1]);
			if (distanceSquared <= reachSquared) {
				return true;
			}
		}

		// A stretch of line lying wholly inside the arrow crosses none of its edges.
		return isInsideOutline(ax, ay, outline);
	}
	function strokeTouchesArrow(stroke, arrow) {
		const {
			path,
			reach,
			runs
		} = stroke;
		return runs.some(run => {
			if (boundsApart(run, arrow.bounds)) {
				return false;
			}
			for (let segment = run.first; segment < run.end; segment++) {
				const ax = path[2 * segment];
				const ay = path[2 * segment + 1];
				const bx = path[2 * segment + 2];
				const by = path[2 * segment + 3];
				const segmentBounds = {
					minX: Math.min(ax, bx) - reach,
					minY: Math.min(ay, by) - reach,
					maxX: Math.max(ax, bx) + reach,
					maxY: Math.max(ay, by) + reach
				};
				if (boundsApart(segmentBounds, arrow.bounds)) {
					continue;
				}
				if (segmentTouchesOutline(ax, ay, bx, by, reach, arrow.outline)) {
					return true;
				}
			}
			return false;
		});
	}

	/**
	 * @param {Array<{order: number, outline: Array<number>}>} arrows the candidates of one heading layer, each
	 *   with the outline its arrow is drawn with, as flat x, y pairs on the map plane
	 * @param {Array<{width: number, path: Array<number>}>} lines every line on the map, as flat x, y pairs on the
	 *   same plane, with the width it is stroked at
	 * @returns {Set<number>} the `order`s of the arrows no line runs into - by its centreline, or by paint deeper
	 *   than TOLERATED_OVERLAP_PX; an arrow whose outline cannot be read is not vouched for and is left out
	 */
	function findClearHeadings(arrows, lines) {
		const clear = new Set();
		if (!Array.isArray(arrows)) {
			return clear;
		}
		const strokes = (Array.isArray(lines) ? lines : []).map(line => prepareStroke(line)).filter(Boolean);
		arrows.forEach(candidate => {
			if (!Number.isFinite(candidate?.order) || !isFlatPath$1(candidate?.outline, 3)) {
				return;
			}
			const arrow = {
				outline: candidate.outline,
				bounds: boundsOf(candidate.outline, 0, candidate.outline.length / 2 - 1, 0)
			};
			if (!strokes.some(stroke => strokeTouchesArrow(stroke, arrow))) {
				clear.add(candidate.order);
			}
		});
		return clear;
	}

	// Whether two arrows come within `gap` of each other: an edge of the one within the gap of the other's outline -
	// which finds a vertex of the one lying inside the other as well - or the other lying wholly inside the one.
	function arrowsWithin(one, other, gap) {
		const {
			outline
		} = one;
		const count = outline.length / 2;
		for (let i = 0; i < count; i++) {
			const j = (i + count - 1) % count;
			const [ax, ay, bx, by] = [outline[2 * j], outline[2 * j + 1], outline[2 * i], outline[2 * i + 1]];
			if (segmentTouchesOutline(ax, ay, bx, by, gap, other.outline)) {
				return true;
			}
		}
		return isInsideOutline(other.outline[0], other.outline[1], outline);
	}

	/**
	 * The arrows drawn so far, filed by the cells of a grid over the map plane, for the question whether one more would
	 * come near any of them. An arrow is asked only of the arrows filed in the cells its own outline, widened by the gap,
	 * lies in - a handful of them - so a day of a hundred candidates costs a hundred small lookups rather than every
	 * candidate held against every arrow drawn.
	 * @param {{gapPx?: number}} [options]
	 * @returns {{crowds: function(Array<number>): boolean, add: function(Array<number>): void}} `crowds` answers whether
	 *   an outline - flat x, y pairs on the map plane - comes within the gap of an arrow added so far, and holds an
	 *   outline it cannot read to nothing; `add` files an outline as drawn, and leaves out one it cannot read
	 */
	function trackDrawnHeadings({
		gapPx = HEADING_GAP_PX
	} = {}) {
		const cells = new Map();
		const read = outline => isFlatPath$1(outline, 3) ? {
			outline,
			bounds: boundsOf(outline, 0, outline.length / 2 - 1, 0)
		} : null;
		const keysOf = bounds => {
			const keys = [];
			const [lastColumn, lastRow] = [Math.floor(bounds.maxX / DRAWN_CELL_PX), Math.floor(bounds.maxY / DRAWN_CELL_PX)];
			for (let column = Math.floor(bounds.minX / DRAWN_CELL_PX); column <= lastColumn; column++) {
				for (let row = Math.floor(bounds.minY / DRAWN_CELL_PX); row <= lastRow; row++) {
					keys.push(`${column}:${row}`);
				}
			}
			return keys;
		};
		return {
			crowds: outline => {
				const arrow = read(outline);
				if (arrow === null) {
					return false;
				}
				const reach = boundsOf(outline, 0, outline.length / 2 - 1, gapPx);
				const asked = new Set();
				return keysOf(reach).some(key => (cells.get(key) ?? []).some(drawn => {
					if (asked.has(drawn)) {
						return false;
					}
					asked.add(drawn);
					return !boundsApart(reach, drawn.bounds) && arrowsWithin(arrow, drawn, gapPx);
				}));
			},
			add: outline => {
				const arrow = read(outline);
				if (arrow === null) {
					return;
				}
				keysOf(arrow.bounds).forEach(key => {
					if (!cells.has(key)) {
						cells.set(key, []);
					}
					cells.get(key).push(arrow);
				});
			}
		};
	}

	// Which of the route's direction arrows are worth drawing at the zoom the map stands at.
	//
	// The host sends a dense ladder of candidates along the whole route, because how many arrows a day needs
	// is not a property of the day - it is a property of the scale it is drawn at. Zoomed out to a couple of
	// streets one arrow is plenty; zoomed into a single block the eye needs one every so often or the line
	// goes back to being an unlabelled stroke.
	//
	// So the rule is a spacing in PIXELS, walked along the route: take the route's first candidate, then skip
	// candidates until enough screen distance has passed, and repeat. The walk never asks where the frame is.
	// A pan carries every candidate the same way and leaves the distances between them as they were, so the
	// set does not follow the camera around: an arrow does not hop to its neighbour because the map was dragged
	// a few pixels, and a candidate past the edge of the canvas is walked like any other. That is also why there
	// is no margin at the edge - an arrow standing across it is cut by the canvas the way its line is.
	//
	// What the distances do change with is the scale the route is drawn at: the zoom, and the tilt of the camera,
	// which draws what lies far from it closer together than what lies near - and a turn of a tilted camera
	// changes which part of the day that is. So the page walks the candidates again when a zoom, a turn or a
	// tilt ends (check-in-map applyHeadingState), and never on a pan.
	//
	// Measured from the last arrow drawn and from nothing else, the walk stands the arrows of a day that comes back
	// along a street it has already walked the same way wherever its own steps land them: on the same side of the same
	// line as the arrows of the earlier pass, a few dozen pixels on from them. So a candidate whose arrow would come near
	// one already drawn is not drawn either (heading-clearance trackDrawnHeadings), and the walk goes on to the next
	// candidate, still measuring from the last arrow drawn. The earlier part of the day keeps its arrow - the walk goes
	// in route order, so the answer is the same on every pass at a zoom, whatever order anything arrived in - and the
	// arrows of the way back, standing on the other side of the line, stay. It is asked of the outlines the engine lays
	// out on the map plane, which a pan does not move either; a candidate that brings no outline, as on a tilted camera,
	// is left to the spacing alone.

	// Roughly one arrow per this much screen. Wide enough that two are never in the eye at once, short enough
	// that scrolling along a line always brings the next one into view.
	const HEADING_SPACING_PX = 280;
	const isFiniteRect = rect => Boolean(rect) && Number.isFinite(rect.left) && Number.isFinite(rect.right) && Number.isFinite(rect.top) && Number.isFinite(rect.bottom);
	const centreOf = rect => ({
		x: (rect.left + rect.right) / 2,
		y: (rect.top + rect.bottom) / 2
	});
	const pixelsBetween = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

	/**
	 * @param {Array<{order: number, rect: object, outline?: Array<number>}>} candidates every arrow the host put up, in
	 *   any order; the rects may stand in any one screen frame, since only the distances between their centres are
	 *   read, and the outlines - the arrows as the engine lays them out, flat x, y pairs - in one frame of the map plane
	 * @param {{ spacingPx?: number }} [options]
	 * @returns {Set<number>} the `order`s to show; everything else stays hidden
	 */
	function selectHeadingArrows(candidates, {
		spacingPx = HEADING_SPACING_PX
	} = {}) {
		const shown = new Set();
		if (!Array.isArray(candidates)) {
			return shown;
		}

		// Route order, not arrival order: the walk below only means anything along the path the person took.
		const ordered = candidates.filter(candidate => Number.isFinite(candidate?.order) && isFiniteRect(candidate?.rect)).sort((a, b) => a.order - b.order);
		let lastShown = null;
		const drawn = trackDrawnHeadings();
		ordered.forEach(candidate => {
			const centre = centreOf(candidate.rect);
			// Distance from the last arrow ACTUALLY drawn, not from the last candidate considered: the ladder is
			// far denser than the spacing, so every candidate is close to the one before it, and a walk measured
			// that way would never let a second arrow in.
			if (lastShown !== null && pixelsBetween(centre, lastShown) < spacingPx) {
				return;
			}

			// Nor over an arrow drawn for an earlier part of the day - and a candidate dropped for it starts no spacing
			// of its own: the next one is still measured from the last arrow drawn.
			if (drawn.crowds(candidate.outline)) {
				return;
			}
			shown.add(candidate.order);
			lastShown = centre;
			drawn.add(candidate.outline);
		});
		return shown;
	}

	// Which of the route's direction arrows lie along their line whole, from the tail to the tip.
	//
	// The arrow is anchored on its middle and reaches half its length either way along the bearing (the engine's
	// icon-anchor center), while the host puts a candidate up every so often along the whole route, wherever its
	// stretch of line happens to begin and end. So a candidate a few pixels past the start of the day hangs the tail of
	// its arrow out beyond the start, a candidate short of a bend carries the tip on past the bend, and a candidate at
	// the end of a stroke reaches over the break the tracker lost the day at. The rule the engine holds an arrow to -
	// its stretch no shorter than the glyph (buildHeadingOpacityExpression) - takes the length of the whole stretch and
	// not where on it the candidate stands, so it lets all three through.
	//
	// So a candidate is offered to the spacing only when one line runs on abreast of its arrow for half the glyph
	// behind the candidate and for half ahead of it, neither turning off the bearing by more than the host allows a
	// straight stretch nor ending. Any line the middle of the arrow stands on and that runs its way will do: its own
	// stroke, or another pass along the same street in the same direction, drawn over it - the paint the arrow lies
	// along is the same. A stroke is still a line of its own, so an arrow does not reach over a break into the dashed
	// bridge after it. Otherwise the walk steps on to the next candidate that fits, the way it steps past an arrow a
	// line runs through (heading-clearance): that is how an arrow moves along its stretch, a candidate at a time.
	// Drawing it anywhere else than on its candidate would take a layout write of the layer on every pass, and a layout
	// write sends the whole source back to be tiled again.
	//
	// Asked, like the crossing rule, of the map plane the engine lays out (projectHeadingScene): the axis of the arrow
	// and the lines in the pixels of the current zoom, which a pan or a turn of the camera does not change.

	// How far an edge may turn off the bearing of the arrow and still carry its stretch. The host measures the room it
	// sends with a candidate by the same angle (route-heading STRAIGHT_TOLERANCE_DEG), and this bundle cannot import it
	// from there, so a change of one wants the other changed with it. Measured against the ARROW's bearing and not the
	// edge before: a run of edges each a few degrees off the last is an arc, and the arrow is laid along its first edge.
	const STRAIGHT_TOLERANCE_DEG = 20;
	const STRAIGHT_TOLERANCE_COS = Math.cos(STRAIGHT_TOLERANCE_DEG * Math.PI / 180);

	// How many segments of a line share one bounding box, for the reason heading-clearance gives.
	const SEGMENTS_PER_RUN = 16;

	// How far off the centreline of a line of no known width the middle of an arrow's axis may stand and still stand on
	// that line. A candidate is put up on the very coordinates its line is drawn with, so it lies on the centreline to
	// within the arithmetic of the projection.
	const ON_UNSTROKED_LINE_PX = 1;
	const isFlatPath = (values, minPairs) => Array.isArray(values) && values.length >= minPairs * 2 && values.length % 2 === 0 && values.every(value => Number.isFinite(value));
	function pointToSegmentDistanceSquared(px, py, ax, ay, bx, by) {
		const dx = bx - ax;
		const dy = by - ay;
		const lengthSquared = dx * dx + dy * dy;
		const along = lengthSquared > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared)) : 0;
		const offsetX = ax + along * dx - px;
		const offsetY = ay + along * dy - py;
		return offsetX * offsetX + offsetY * offsetY;
	}

	/**
	 * The axis of an arrow as its middle, the way it points and how far it reaches either way from the middle.
	 * @param {Array<number>} axis - `[tailX, tailY, tipX, tipY]`
	 * @returns {?{x: number, y: number, ux: number, uy: number, half: number}} null for an axis that cannot be read
	 */
	function readAxis(axis) {
		if (!isFlatPath(axis, 2) || axis.length !== 4) {
			return null;
		}
		const [tailX, tailY, tipX, tipY] = axis;
		const length = Math.hypot(tipX - tailX, tipY - tailY);
		if (length === 0) {
			return null;
		}
		return {
			x: (tailX + tipX) / 2,
			y: (tailY + tipY) / 2,
			ux: (tipX - tailX) / length,
			uy: (tipY - tailY) / length,
			half: length / 2
		};
	}

	/**
	 * A line made ready to be asked about many arrows: the boxes of its runs, each widened by how far off the centreline
	 * an arrow may stand on the line. That is the radius of its stroke - the arrow's axis is to stand on the paint of the
	 * line - and the same radius is how far an arrow may reach past the end of its stretch: the paint of a route line
	 * goes on half its width past its last vertex under the round cap, and round a bend under the round join, so an axis
	 * ending within it ends on the drawn line.
	 * @returns {?{path: Array<number>, radius: number, reach: number, runs: Array<object>}} null for a line that draws
	 *   nothing
	 */
	function prepareLine(line) {
		if (!isFlatPath(line?.path, 2)) {
			return null;
		}
		const {
			path,
			width
		} = line;
		const radius = Number.isFinite(width) && width > 0 ? width / 2 : 0;
		const reach = Math.max(radius, ON_UNSTROKED_LINE_PX);
		const segmentCount = path.length / 2 - 1;
		const runs = [];
		for (let first = 0; first < segmentCount; first += SEGMENTS_PER_RUN) {
			const end = Math.min(first + SEGMENTS_PER_RUN, segmentCount);
			const bounds = {
				minX: Infinity,
				minY: Infinity,
				maxX: -Infinity,
				maxY: -Infinity
			};
			// A run of segments [first, end) spans the vertices first..end.
			for (let vertex = first; vertex <= end; vertex++) {
				bounds.minX = Math.min(bounds.minX, path[2 * vertex] - reach);
				bounds.maxX = Math.max(bounds.maxX, path[2 * vertex] + reach);
				bounds.minY = Math.min(bounds.minY, path[2 * vertex + 1] - reach);
				bounds.maxY = Math.max(bounds.maxY, path[2 * vertex + 1] + reach);
			}
			runs.push({
				first,
				end,
				...bounds
			});
		}
		return {
			path,
			radius,
			reach,
			runs
		};
	}

	/**
	 * How far along the arrow's bearing a line goes on from one of its segments, one segment after another in one
	 * direction, before it turns off the bearing by more than a straight stretch allows or ends. An edge of no length is
	 * stepped over rather than ending the stretch: the smoothing of the host can leave two vertices on one point, and
	 * such an edge has no direction to disagree with.
	 * @param {Array<number>} path
	 * @param {number} segment the segment the arrow stands on
	 * @param {number} step 1 to go on ahead of the arrow, -1 to go back behind it
	 * @param {object} axis see readAxis
	 * @param {number} run how far the line already goes on that way along the segment the arrow stands on
	 * @param {number} enough the length past which there is no need to look any further
	 * @returns {number}
	 */
	function runAlong(path, segment, step, axis, run, enough) {
		const segmentCount = path.length / 2 - 1;
		let reached = run;
		for (let next = segment + step; reached < enough && next >= 0 && next < segmentCount; next += step) {
			const dx = path[2 * next + 2] - path[2 * next];
			const dy = path[2 * next + 3] - path[2 * next + 1];
			const length = Math.hypot(dx, dy);
			if (length === 0) {
				continue;
			}
			const along = dx * axis.ux + dy * axis.uy;
			if (along < STRAIGHT_TOLERANCE_COS * length) {
				break;
			}
			reached += along;
		}
		return reached;
	}
	function lineCarriesArrow(line, axis) {
		const {
			path,
			radius,
			reach,
			runs
		} = line;
		const enough = axis.half - radius;
		return runs.some(run => {
			if (axis.x < run.minX || axis.x > run.maxX || axis.y < run.minY || axis.y > run.maxY) {
				return false;
			}
			for (let segment = run.first; segment < run.end; segment++) {
				const ax = path[2 * segment];
				const ay = path[2 * segment + 1];
				const bx = path[2 * segment + 2];
				const by = path[2 * segment + 3];
				const length = Math.hypot(bx - ax, by - ay);
				// The segment the arrow stands on runs its way, and under the middle of its axis.
				if (length > 0 && (bx - ax) * axis.ux + (by - ay) * axis.uy >= STRAIGHT_TOLERANCE_COS * length && pointToSegmentDistanceSquared(axis.x, axis.y, ax, ay, bx, by) <= reach * reach) {
					const ahead = runAlong(path, segment, 1, axis, (bx - axis.x) * axis.ux + (by - axis.y) * axis.uy, enough);
					const behind = runAlong(path, segment, -1, axis, (axis.x - ax) * axis.ux + (axis.y - ay) * axis.uy, enough);
					if (ahead >= enough && behind >= enough) {
						return true;
					}
				}
			}
			return false;
		});
	}

	/**
	 * @param {Array<{order: number, axis: Array<number>}>} arrows the candidates of one heading layer, each with the
	 *   stretch of line its arrow stands beside, `[tailX, tailY, tipX, tipY]` on the map plane
	 * @param {Array<{width: number, path: Array<number>}>} lines every line on the map, as flat x, y pairs on the same
	 *   plane, with the width it is stroked at
	 * @returns {Set<number>} the `order`s of the arrows a line runs on abreast of from the tail to the tip; an arrow whose
	 *   axis cannot be read is not vouched for and is left out
	 */
	function findHeadingsWithinStretch(arrows, lines) {
		const within = new Set();
		if (!Array.isArray(arrows)) {
			return within;
		}
		const prepared = (Array.isArray(lines) ? lines : []).map(line => prepareLine(line)).filter(Boolean);
		arrows.forEach(candidate => {
			const axis = readAxis(candidate?.axis);
			if (!Number.isFinite(candidate?.order) || axis === null) {
				return;
			}
			if (prepared.some(line => lineCarriesArrow(line, axis))) {
				within.add(candidate.order);
			}
		});
		return within;
	}

	// The section can open with an intro cover - the host plays a short clip natively OVER the map
	// (its own WebView forbids script-started <video> playback, and a native cover also hides the
	// WebView's white pre-paint and the host's own floating controls). While the cover runs, the routes
	// load and draw underneath; the page's part of the choreography is to hold its markers hidden and
	// drop them into place when the host says the cover is gone (the INTRO_REVEAL command).
	const INTRO_HOLD_PARAM = 'introHold';

	// Two ways for held markers to arrive, and which one is right depends on what the marker means.
	//   SCATTER - the section opening. Everything on the map bursts out of the middle of the screen and
	//             flies to its place, nearest first. Used for the intro cover's hand-over, where the map
	//             is being introduced and there is nothing on it yet for the motion to contradict.
	//   DROP    - a route opening under the user's tap. The points fall a short way onto the line that is
	//             about to grow through them, so they have to land ON that line: sending them out from
	//             the centre of the screen would cross the path they belong to.
	const INTRO_REVEAL_MODE = {
		SCATTER: 'scatter',
		DROP: 'drop'
	};
	const INTRO_SCATTER_STAGGER_MS = 260;

	// Custom properties the reveal writes onto each marker: where its flight starts (a vector back to the
	// middle of the map) and when it starts. The animation itself is in the stylesheet and reads them.
	const SCATTER_X_PROPERTY = '--ci-scatter-x';
	const SCATTER_Y_PROPERTY = '--ci-scatter-y';
	const SCATTER_DELAY_PROPERTY = '--ci-scatter-delay';
	const MARKER_SELECTOR = '.maplibregl-marker';

	// How long the drop-in stays armed after the reveal: markers whose data lands a beat late still fall
	// into place instead of popping in. Long enough for a slow route load, short enough that a pan around
	// the map minutes later does not rain markers.
	const INTRO_REVEAL_WINDOW_MS = 6000;

	// The reveal command comes from the host when its cover finishes. If it never comes - the host died
	// mid-intro, the bridge dropped the message - the day must not stay hidden forever: the hold lets go
	// on its own after this long. Comfortably past any clip the design would ship (~5s) plus its fade.
	const INTRO_HOLD_FALLBACK_MS = 12000;

	// While the cover runs the markers are on the map but not yet "delivered" - they hide under this
	// class and fall in when it is swapped for the reveal class (see check-in-map.css).
	const INTRO_HOLD_CLASS = 'ci-intro-hold';
	const INTRO_REVEAL_CLASS = 'ci-intro-reveal';
	const INTRO_SCATTER_CLASS = 'ci-intro-scatter';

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
	function applyScatterVectors(container) {
		const box = container.getBoundingClientRect();
		const centerX = box.left + box.width / 2;
		const centerY = box.top + box.height / 2;
		const flights = [];
		container.querySelectorAll(MARKER_SELECTOR).forEach(marker => {
			const rect = marker.getBoundingClientRect();
			if (rect.width === 0 && rect.height === 0) {
				return;
			}
			const dx = rect.left + rect.width / 2 - centerX;
			const dy = rect.top + rect.height / 2 - centerY;
			flights.push({
				marker,
				dx,
				dy,
				distance: Math.hypot(dx, dy)
			});
		});
		const farthest = flights.reduce((max, flight) => Math.max(max, flight.distance), 0);
		flights.forEach(({
			marker,
			dx,
			dy,
			distance
		}) => {
			const share = farthest > 0 ? distance / farthest : 0;
			marker.style.setProperty(SCATTER_X_PROPERTY, `${-dx}px`);
			marker.style.setProperty(SCATTER_Y_PROPERTY, `${-dy}px`);
			marker.style.setProperty(SCATTER_DELAY_PROPERTY, `${Math.round(share * INTRO_SCATTER_STAGGER_MS)}ms`);
		});
	}
	function clearScatterVectors(container) {
		container.querySelectorAll(MARKER_SELECTOR).forEach(marker => {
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
	function isIntroHoldRequested(search) {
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
	function closeArrival(container) {
		const arrival = arrivalsByContainer.get(container);
		if (!arrival) {
			return;
		}
		arrivalsByContainer.delete(container);
		clearTimeout(arrival.timer);
		container.classList.remove(arrival.revealClass);
		if (arrival.revealClass === INTRO_SCATTER_CLASS) {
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
	function deliverMarkers(container, mode) {
		const isScatter = mode === INTRO_REVEAL_MODE.SCATTER;

		// The vectors are measured while the hold still owns the markers, i.e. against the places they
		// are standing in. Held markers are hidden by visibility rather than display for exactly this:
		// their boxes are real and measurable before anything of them is shown.
		if (isScatter) {
			applyScatterVectors(container);
		}
		const revealClass = isScatter ? INTRO_SCATTER_CLASS : INTRO_REVEAL_CLASS;
		container.classList.remove(INTRO_HOLD_CLASS);
		container.classList.add(revealClass);
		arrivalsByContainer.set(container, {
			revealClass,
			timer: setTimeout(() => closeArrival(container), INTRO_REVEAL_WINDOW_MS)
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
	function startIntroHold({
		container,
		mode = INTRO_REVEAL_MODE.DROP,
		onReveal
	}) {
		const held = holdsByContainer.get(container) ?? {
			holders: new Set(),
			mode
		};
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
			if (isReleased) {
				return;
			}
			isReleased = true;
			held.holders.delete(holder);
			if (held.holders.size === 0) {
				holdsByContainer.delete(container);
				deliverMarkers(container, held.mode);
			}
			onReveal?.();
		};
		setTimeout(reveal, INTRO_HOLD_FALLBACK_MS);
		return {
			reveal
		};
	}

	/**
	 * Marker types for checkin map
	 * @module location/checkin
	 */
	const MarkerType = Object.freeze({
		CHECK_IN: 'checkin',
		AUTO_CHECK_IN: 'autocheckin',
		FIRST_CHECK_IN: 'firstcheckin',
		FIRST_AUTO_CHECK_IN: 'firstautocheckin',
		LAST_CHECK_IN: 'lastcheckin',
		LAST_AUTO_CHECK_IN: 'lastautocheckin',
		TRANSIT_AUTO_CHECK_IN: 'transitautocheckin',
		CURRENT_LOCATION: 'currentlocation',
		// Significant events (new map prototype). Values match the orchestrator
		// (stafftrackmobile .../content/src/marker-type.js).
		NUM_PIN: 'numpin',
		AUTO_DOT: 'autodot',
		START_POINT: 'startpoint',
		FINISH_POINT: 'finishpoint',
		EMPLOYEE_AVATAR: 'employeeavatar',
		STACK: 'stack',
		FINISH_GROUP: 'finishgroup',
		OFFICE: 'office',
		ROUTE_END: 'routeend'
	});

	/**
	 * Identity of an icon built by MarkerIconFactory: the same type and the same data mean the same icon.
	 *
	 * The map engine compares icons to decide whether a re-sent marker needs its DOM rewritten, and the
	 * generated html cannot answer that question. An avatar gets a fresh
	 * `ui-avatar-{timestamp}-{random}` mask id on every build (ui.avatar, AvatarBase.getUnicId), so two
	 * identical avatars never produce equal html - while the source they are built from stays equal.
	 *
	 * @param {String} type - MarkerType value
	 * @param {Object} data - payload createIconByType was called with
	 * @returns {String}
	 */
	function buildIconKey(type, data) {
		return `${type}:${stableStringify(data)}`;
	}

	// JSON with object keys in a fixed order, so that two equal payloads assembled with their keys in a
	// different order still serialize the same. Array order carries meaning and is kept as is.
	function stableStringify(value) {
		const sorted = JSON.stringify(value, (key, item) => isPlainObject(item) ? Object.fromEntries(Object.keys(item).sort().map(name => [name, item[name]])) : item);
		return sorted ?? 'null';
	}
	function isPlainObject(value) {
		return Boolean(value) && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;
	}

	// One ring around every marker that stands on the route: 4px wide and OUTSIDE the shape it rings.
	// Measured off the designer's file, where the check-in dot, the dot cluster and the employee pin all
	// carry the same one - so every box below is its own fill plus twice this. In the light theme the ring
	// is white and in the dark one near-black (--ci-kant), which is what lets a blue dot read against a
	// blue line.
	const CI_KANT = 4;

	// The check-in dot - one check-in on the path, and the size of every kind of them. No ordinal number:
	// what used to stand here instead - a numbered bubble on a tail - was never in the design file.
	const CI_DOT_FILL = 14;

	// The dot cluster - the check-ins a zoom cannot keep apart, drawn as one dot with their count inside.
	// Same ring, a bigger fill, so the two read as one family at a glance.
	const CI_DOT_CLUSTER_FILL = 24;

	// The two ENDS of the day. Bigger than a dot cluster, which used to be their size: they carry a glyph and
	// they are what a reader looks for first. The ladder the map now reads as, smallest to largest - a
	// check-in 22 across, a cluster of them 32, an endpoint 40, the employee 64. The glyph inside follows for
	// free: ENDPOINT_VIEW_BOX maps its canvas onto the fill, whatever the fill happens to be.
	const CI_ENDPOINT_FILL = 32;
	const DOT_BOX = CI_DOT_FILL + CI_KANT * 2;
	const DOT_CLUSTER_BOX = CI_DOT_CLUSTER_FILL + CI_KANT * 2;
	const ENDPOINT_BOX = CI_ENDPOINT_FILL + CI_KANT * 2;

	// Employee pin: a 56 disc, drawn out into a point 8px below it when the employee is selected, plus the
	// 4px ring around it.
	//
	// Its height counts the ring ABOVE the shape and not the ring below, which looks like an oddity and is
	// not: the anchor has to be the point's tip, because the check-in's own dot is drawn on that coordinate
	// and the pin covers it. Keeping the tip on the box's bottom edge makes the anchor the plain "bottom"
	// of the box, which is a case the engine recognises and positions itself; a tip 4px short of the edge
	// falls through to a hand-rolled offset path instead, and that path put the pin a tail's length above
	// its dot. The 4px of ring below the tip simply overflows the box - the marker keeps overflow visible.
	const PIN_BOX$1 = 56 + CI_KANT * 2;
	const PIN_SHAPE_HEIGHT = 64 + CI_KANT;

	// How far a SELECTED pin stands off its coordinate. The check-in's own dot is drawn there, and the pin
	// is not supposed to swallow it: it hovers over it instead, so both read - the dot is the place, the pin
	// is who is there. One dot radius (7 of fill plus its 4 of ring) puts the point's tip exactly on the
	// dot's outer edge: touching, not covering. Only the selected pin lifts - an unselected one has no dot
	// under it and keeps standing on its own point.
	const PIN_LIFT = CI_DOT_FILL / 2 + CI_KANT;
	const CI_OFFICE_PIN = Object.freeze({
		DISC: 56,
		KANT: 4,
		PHOTO: 48,
		TAIL: 8,
		GLOW: 88
	});
	const OFFICE_PIN_BOX = CI_OFFICE_PIN.DISC + CI_OFFICE_PIN.KANT * 2;
	const OFFICE_PIN_HEIGHT = CI_OFFICE_PIN.DISC + CI_OFFICE_PIN.KANT;
	const OFFICE_PIN_ACTIVE_HEIGHT = OFFICE_PIN_HEIGHT + CI_OFFICE_PIN.TAIL;
	const CI_MARKER_SIZE = Object.freeze({
		// One box for both, and one ring: a manual check-in and an automatic one differ only by the hole
		// punched in the automatic one (CI_DOT_AUTO_HOLE), which costs no room.
		NUM_PIN: {
			iconSize: [DOT_BOX, DOT_BOX],
			iconAnchor: [DOT_BOX / 2, DOT_BOX / 2]
		},
		AUTO_DOT: {
			iconSize: [DOT_BOX, DOT_BOX],
			iconAnchor: [DOT_BOX / 2, DOT_BOX / 2]
		},
		DOT_CLUSTER: {
			iconSize: [DOT_CLUSTER_BOX, DOT_CLUSTER_BOX],
			iconAnchor: [DOT_CLUSTER_BOX / 2, DOT_CLUSTER_BOX / 2]
		},
		// Route endpoints carry a glyph and are what a reader looks for first, so they are the biggest of the
		// dot family - see CI_ENDPOINT_FILL, and the same 4px ring as everything else on the route. They were
		// the last markers still carrying a 2px ring drawn INSIDE their disc.
		START_POINT: {
			iconSize: [ENDPOINT_BOX, ENDPOINT_BOX],
			iconAnchor: [ENDPOINT_BOX / 2, ENDPOINT_BOX / 2]
		},
		FINISH_POINT: {
			iconSize: [ENDPOINT_BOX, ENDPOINT_BOX],
			iconAnchor: [ENDPOINT_BOX / 2, ENDPOINT_BOX / 2]
		},
		// Unselected: the disc stands on its point, so the box ends where the disc does.
		EMPLOYEE_AVATAR: {
			iconSize: [PIN_BOX$1, 56 + CI_KANT],
			iconAnchor: [PIN_BOX$1 / 2, 56 + CI_KANT]
		},
		// Selected: the same pin plus its 8px point, lifted clear of the dot underneath. The anchor stays the
		// plain bottom of the box - a case the engine positions itself - and the lift is spent on box height
		// rather than on an offset, which is what keeps it there. See PIN_LIFT.
		EMPLOYEE_AVATAR_SELECTED: {
			iconSize: [PIN_BOX$1, PIN_SHAPE_HEIGHT + PIN_LIFT],
			iconAnchor: [PIN_BOX$1 / 2, PIN_SHAPE_HEIGHT + PIN_LIFT]
		},
		// The heading arrow has no entry: it is no marker. The map draws it itself, as one symbol layer
		// turned by the bearing of each candidate (marker-icon-factory HEADING_PATH is the drawing, the
		// maplibre service rasterises it), so there is no dom box for the engine to be told the size of.
		// The dot the route's line ends on is the same dot as every other check-in on the path: it is
		// one, and the pin standing over it does not change what it is.
		ROUTE_END: {
			iconSize: [DOT_BOX, DOT_BOX],
			iconAnchor: [DOT_BOX / 2, DOT_BOX / 2]
		},
		OFFICE: {
			iconSize: [OFFICE_PIN_BOX, OFFICE_PIN_HEIGHT],
			iconAnchor: [OFFICE_PIN_BOX / 2, OFFICE_PIN_HEIGHT]
		},
		OFFICE_ACTIVE: {
			iconSize: [OFFICE_PIN_BOX, OFFICE_PIN_ACTIVE_HEIGHT],
			iconAnchor: [OFFICE_PIN_BOX / 2, OFFICE_PIN_ACTIVE_HEIGHT]
		}
		// FINISH_GROUP has no entry: several people in one spot are drawn by the employee cluster's own disc
		// (cluster-icon-factory), which states its size itself because it is shared with markers the design
		// has not redrawn. It used to reserve 85 for a second layout of the same idea.
	});

	// xN stack counter appears from this zoom in; below it check-in-map.js hangs the `ci-zoom-far` class and the
	// counter is hidden by CSS. It used to be mirrored across the bundle boundary as the minzoom of the maplibre
	// direction-arrow layer, so that the arrows and the counter revealed together; the heading arrow that draws
	// direction now has no zoom floor at all - it is wanted precisely at the overview scale - so this number is
	// this bundle's alone again.
	const CI_XN_ZOOM_THRESHOLD = 15;
	const PLATE_MIN_ZOOM = 13;
	const CI_AVATAR_STACK = Object.freeze({
		FACE_SIZE: 22,
		OUTLINE: 2,
		OVERLAP: 9
	});

	// Background colours of empty avatars drawn on the map. Mirror of the app-wide palette
	// (mobile layout/ui/user/empty-avatar COLORS): the same employee keeps one colour on the map and in
	// every list of the app, so the copies must stay identical - guarded by the stafftrackmobile test
	// employee-palette-sync.test.js. This is not the team route palette of check-in v3 (stafftrackmobile
	// employee-palette.js): that one colours route lines and their discs, and its first slots differ on purpose.
	const EMPTY_AVATAR_PALETTE = Object.freeze(['#df532d', '#64a513', '#4ba984', '#4ba5c3', '#3e99ce', '#8474c8', '#1eb4aa', '#f76187', '#58cc47', '#ab7761', '#29619b', '#728f7a', '#ba9c7b', '#e8a441', '#556574', '#909090', '#5e5f5e']);

	// The command view's shiver cycle, in seconds, mirrored from .ci-avatar--tremble in check-in-map.css
	// (a stylesheet cannot read exports, so the two are kept in step by hand). The page needs it because
	// it is what the per-pin delays are carved out of: the pins divide ONE cycle between them, so the
	// delay of a pin depends on how many pins are sharing the cycle, which only the page sees
	// (check-in-map applyTrembleSlots). Fixing the interval at 2s instead - the shape this replaced -
	// silently breaks the round-robin past three pins: at four the delay reaches the length of the cycle
	// and wraps onto zero, and the fourth pin shakes together with the first.
	const CI_TREMBLE_CYCLE_S = 6;

	// Palette indexing C - hash, no guard: id % len; NaN/negative gives undefined. Behavior kept as-is.
	const getColor = id => EMPTY_AVATAR_PALETTE[id % EMPTY_AVATAR_PALETTE.length];
	function escapeAttr(value) {
		return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
	}

	// The employee placeholder, redrawn from the app's own asset (mobile
	// assets/empty-avatar/{light,dark}/person.svg). It is inlined rather than linked because that file
	// lives in the native app bundle, which a WebView cannot reach.
	//
	// The export ships one file per theme, and their geometry differs by a fraction of a pixel - the same
	// drawing exported twice. Only the light geometry is kept here, because every colour in it is a design
	// token that already reaches this page: card = accentSoftBlue2, figure = accentSoftBlue1, outline =
	// accentMainPrimary. So one drawing follows the theme instead of two being kept in sync.
	const PLACEHOLDER_VIEW_BOX = '0 0 41 41';
	const PLACEHOLDER_PATHS = Object.freeze([['ci-photo-figure', 'M35.556 43.1056C35.8321 43.1056 36.0567 42.8764 36.0489 42.6004C35.7773 32.9963 27.7347 30.5747 20.5001 30.5747C13.2655 30.5747 5.22292 32.9963 4.95131 42.6004'], ['ci-photo-outline', 'M9.74899 32.3891C12.8558 30.4865 16.8246 29.8748 20.5001 29.8748C24.1756 29.8748 28.1444 30.4865 31.2512 32.3891C34.4054 34.3207 36.6062 37.5462 36.7486 42.5807C36.7677 43.2542 36.2231 43.8057 35.556 43.8057H5.44423C4.77706 43.8057 4.23254 43.2542 4.25158 42.5807C4.39396 37.5462 6.59483 34.3207 9.74899 32.3891ZM5.65848 42.4057H35.3417C35.1581 37.9631 33.2205 35.2368 30.5201 33.583C27.729 31.8738 24.0592 31.2748 20.5001 31.2748C16.941 31.2748 13.2712 31.8738 10.4801 33.583C7.77967 35.2368 5.84206 37.9631 5.65848 42.4057Z'], ['ci-photo-figure', 'M20.4808 26.7782C11.111 26.7782 8.90934 12.9583 15.5433 8.07482C16.6449 7.26391 18.7623 6.5 20.4809 6.5C32.7012 6.5 31.73 26.7782 20.4808 26.7782Z'], ['ci-photo-outline', 'M18.2213 8.3122C17.4344 8.57305 16.773 8.90805 16.3733 9.20228C13.6289 11.2225 12.5663 15.2592 13.3781 18.9577C14.1786 22.6047 16.6582 25.3782 20.4808 25.3782C22.8204 25.3782 24.5977 24.3437 25.8409 22.749C27.1093 21.1219 27.8276 18.8908 27.8823 16.6056C27.937 14.3192 27.3252 12.1154 26.1055 10.5181C24.9187 8.96385 23.0995 7.9 20.4809 7.9C19.8104 7.9 19.0036 8.05286 18.2213 8.3122ZM15.5433 8.07482C8.90934 12.9583 11.111 26.7782 20.4808 26.7782C31.73 26.7782 32.7012 6.5 20.4809 6.5C18.7623 6.5 16.6449 7.26391 15.5433 8.07482Z']]);
	const OFFICE_BUILDING_PATH = 'M15.0369 10.3196C15.0369 10.2708 15.0428 10.2221 15.0543 10.1747C15.1327 ' + '9.85457 15.4504 9.65992 15.7639 9.73996L18.4943 10.437C18.7548 10.5035 18.9376 10.7425 18.9376 11.0167V16.5253' + 'H19.9127V18.517H4.31006V16.5253H5.28523V6.87877C5.28523 6.39044 5.63197 5.97415 6.10396 5.89582L12.9301 4.7629' + 'C12.9819 4.75432 13.0341 4.75 13.0865 4.75C13.6251 4.75 14.0618 5.19586 14.0618 5.74585V16.5253H15.0369V10.3196Z' + 'M9.35806 16.6811V13.4688H7.52246V16.6811H9.35806ZM12.1115 15.3044V13.4688H10.2759V15.3044H12.1115Z' + 'M18.0771 13.0098H16.2415V14.8454H18.0771V13.0098ZM12.1115 7.50293H10.2759V9.33853H12.1115V7.50293Z' + 'M9.35806 7.50293H7.52246V9.33853H9.35806V7.50293ZM12.1114 10.7157H10.2758V12.5513H12.1114V10.7157Z' + 'M9.35796 10.7157H7.52236V12.5513H9.35796V10.7157Z';
	const OFFICE_PLACEHOLDER_TRANSFORM = 'translate(4 4) scale(1.375)';

	// The shapes a photo's address arrives in, and the only ones let into `src`: a path of the portal - the
	// app makes the user's avatar absolute against the current domain (utils/url withCurrentDomain), the dev
	// fixtures hand one over root-relative - or that address written out over http(s). A colon in the first
	// segment names a scheme, and a scheme of any other kind is not a picture the portal serves. Two leading
	// slashes name a host rather than a path, and a browser reads a backslash as a slash, so those are turned
	// down as well: withCurrentDomain either puts the portal in front of a path or leaves an address alone,
	// and neither way arrives at someone else's host. Whatever is turned down draws the placeholder, exactly
	// as an employee with no photo does - escaping keeps a value inside the attribute but says nothing about
	// what the attribute then fetches, and every face of v3 (the pin, the cluster, the finish group) is now
	// drawn through this one builder.
	//
	// What the rule does NOT hold is the host of an address written out in full: `https://elsewhere/x.png`
	// is let through, because withCurrentDomain hands an absolute address over untouched and the portal is
	// not the only one it may name. The guarantee is narrower and worth stating so nobody reads more into it
	// than it gives: no scheme but http(s), and no way to change origin WITHOUT saying so - which is the one
	// a value slipped into this field would use.
	//
	// A blank anywhere turns the address down before its shape is read, and that is not belt and braces: a
	// browser trims the ends of an attribute's value and throws tab, LF and CR out of the middle, so
	// ` //host` and `/<LF>/host` reach the network as `//host` while the shape below still sees a leading
	// space or a lone slash. It is turned down rather than cleaned up because the original string is what
	// goes into `src`: checking a tidied copy would hold one text and hand over another. Neither promised
	// form carries a blank - the portal percent-encodes anything that would, so the class is drawn wide:
	// every space and every control character, not just the three a browser throws away.
	const PHOTO_URL_BLANK_PATTERN = /[\s\p{Cc}]/u;
	const PHOTO_URL_PATTERN = /^(?:https?:\/\/|(?![/\\]{2})[^#/:?\\]*(?:[#/?]|$))/i;

	/**
	 * The app's rule for an employee's picture, applied to the markers of check-in v3: a photo when there
	 * is one, the placeholder when there is not. No initials - letters are a chat and mail pattern, and
	 * the app does not use them for people. That is also why this takes no user id: nothing here is
	 * coloured per employee any more.
	 *
	 * The older v2 drops keep `getAvatar` below, which still draws letters on a palette colour.
	 *
	 * @param {string|null} avatarUrl
	 * @param {string} name - for the image's alt text only
	 * @param {number} size - pixel size of the round aperture the result fills
	 * @param {boolean} deferred - name the photo in `data-src` rather than `src`, for a face that is built
	 *   into the page before anyone can look at it. The picture is then fetched by whoever brings the face
	 *   out (cluster-showcase.js), and never if nobody does. The placeholder is drawn either way: it is the
	 *   page's own drawing and costs nothing to put there.
	 * @returns {string}
	 */
	function getEmployeePhoto(avatarUrl, name, size, deferred = false) {
		const photo = getPortalPhoto(avatarUrl, name, size, deferred);
		if (photo !== null) {
			return photo;
		}
		const paths = PLACEHOLDER_PATHS.map(([role, d]) => `<path class="${role}" d="${d}"/>`).join('');
		return `<svg class="ci-photo ci-photo--empty" width="${size}" height="${size}" viewBox="${PLACEHOLDER_VIEW_BOX}">` + `<rect class="ci-photo-card" width="41" height="41"/>${paths}</svg>`;
	}

	/**
	 * @param {string|null} avatarUrl
	 * @param {string} name
	 * @param {number} size
	 * @param {boolean} deferred
	 * @returns {string}
	 */
	function getOfficePhoto(avatarUrl, name, size, deferred = false) {
		const photo = getPortalPhoto(avatarUrl, name, size, deferred, ' data-ci-photo="office" decoding="async"');
		if (photo !== null) {
			return photo;
		}
		return `<svg class="ci-photo ci-photo--empty ci-photo--office" width="${size}" height="${size}" viewBox="${PLACEHOLDER_VIEW_BOX}">` + '<rect class="ci-photo-card" width="41" height="41"/>' + `<path class="ci-photo-outline" transform="${OFFICE_PLACEHOLDER_TRANSFORM}" d="${OFFICE_BUILDING_PATH}" fill-rule="evenodd"/>` + '</svg>';
	}
	function getPortalPhoto(avatarUrl, name, size, deferred, extraAttributes = '') {
		const isPortalPhoto = typeof avatarUrl === 'string' && avatarUrl !== '' && !PHOTO_URL_BLANK_PATTERN.test(avatarUrl) && PHOTO_URL_PATTERN.test(avatarUrl);
		if (!isPortalPhoto) {
			return null;
		}

		// `loading="lazy"` would not hold a deferred face back: it stands inside the disc, in view, merely
		// under another one - the browser fetches it all the same. Withholding the attribute does hold it.
		const source = deferred ? 'data-src' : 'src';
		return `<img class="ci-photo" ${source}="${escapeAttr(avatarUrl)}" alt="${escapeAttr(name)}"` + ` width="${size}" height="${size}"${extraAttributes} />`;
	}

	/**
	 * Returns the outerHTML of an AvatarRound component.
	 * Shows the avatar image when avatarUrl is provided; otherwise shows initials
	 * extracted from `name` on a background color derived from the numeric user `id`.
	 *
	 * Only the v2 markers are left on this: the v3 pin, cluster and finish group draw a photo or the
	 * placeholder instead (getEmployeePhoto above).
	 *
	 * @param {string|null} avatarUrl
	 * @param {string} name - used to extract initials (first letters of first two words)
	 * @param {number} id - numeric user id, determines the background color
	 * @param {number} size - desired pixel size of the avatar element
	 * @returns {string}
	 */
	function getAvatar(avatarUrl, name, id, size) {
		const avatar = new ui_avatar.AvatarRound({
			picPath: avatarUrl || '',
			title: name || '',
			size,
			baseColor: getColor(id)
		});
		return avatar.getContainer().outerHTML;
	}

	const MAX_REST_LABEL = 99;

	/**
	 * @typedef {{id: ?number, name: ?string, avatarUrl: ?string}} AvatarStackFace
	 */

	/**
	 * @param {AvatarStackFace} face
	 * @returns {string}
	 */
	function createFaceHtml(face) {
		const avatar = getAvatar(face?.avatarUrl, face?.name, face?.id, CI_AVATAR_STACK.FACE_SIZE);
		return `<span class="ci-avatar-stack-face" data-testid="check-in-avatar-stack-face">${avatar}</span>`;
	}

	/**
	 * @param {number} restCount
	 * @returns {string}
	 */
	function createRestFaceHtml(restCount) {
		const label = restCount > MAX_REST_LABEL ? `${MAX_REST_LABEL}+` : `+${restCount}`;
		return `<span class="ci-avatar-stack-face ci-avatar-stack-face--rest" data-testid="check-in-avatar-stack-rest">${label}</span>`;
	}

	/**
	 * @param {Array<AvatarStackFace>} faces
	 * @param {{maxFaces: ?number, totalCount: ?number}} [options]
	 * @returns {string}
	 */
	function createAvatarStackHtml(faces, options = {}) {
		const list = Array.isArray(faces) ? faces : [];
		const maxFaces = Number.isFinite(options?.maxFaces) ? Math.max(0, Math.trunc(options.maxFaces)) : list.length;
		const shown = list.slice(0, maxFaces);
		if (shown.length === 0) {
			return '';
		}
		const total = Number.isFinite(options?.totalCount) ? Math.trunc(options.totalCount) : list.length;
		const restCount = Math.max(0, total - shown.length);
		const restHtml = restCount > 0 ? createRestFaceHtml(restCount) : '';
		const facesHtml = shown.map(face => createFaceHtml(face)).join('');
		return `<div class="ci-avatar-stack" data-testid="check-in-avatar-stack">${facesHtml}${restHtml}</div>`;
	}

	// Check-in cluster geometry, read off the designer's exports (cluster-2 ... cluster-8, cluster-10+).
	//
	// `aperture` is the round hole the member's photo fills; `slots` are the top-left corners of those
	// holes inside the CLUSTER_DISC, in the order the export paints them. The order is part of the
	// drawing, not a detail: from six members up the avatars overlap by a third, so which one covers the
	// seam is a decision the design already made - so slot index becomes z-index untouched.
	//
	// The numbers are the export's own, with one liberty taken. Figma had snapped some corners to whole
	// pixels, which left a few rings up to half a pixel off the disc centre (the disc is 81, so a
	// centred even-sized avatar simply cannot land on an integer). The halves below are those corners
	// un-snapped, so every ring is centred on the disc. The 12.59 / 44.41 of the eight-slot ring are not
	// snapping and must not be rounded: they are 40.5 +- 22.5/sqrt(2) - 12, the exact diagonal corners of
	// a ring of eight.
	const CLUSTER_DISC = 81;

	// Ring drawn around each avatar in the disc's own colour, so the disc appears to show through
	// between overlapping photos. Sits outside the aperture, which is why every slot grows by it.
	const AVATAR_RING = 2;
	const CLUSTER_LAYOUTS = [null,
	// 0 - a cluster of nothing is never built
	// 1 - no export: the design draws a lone employee as a person pin, not as a disc. Kept so a
	// single-member cluster (a transient state while the engine regroups) still renders something.
	{
		aperture: 36,
		slots: [{
			left: 22.5,
			top: 22.5
		}]
	}, {
		// 2 - SW then NE, so the NE photo covers the seam
		aperture: 36,
		slots: [{
			left: 12,
			top: 33
		}, {
			left: 33,
			top: 12
		}]
	}, {
		// 3 - triangle: apex painted between the two feet
		aperture: 30,
		slots: [{
			left: 12,
			top: 36
		}, {
			left: 25.5,
			top: 12
		}, {
			left: 39,
			top: 36
		}]
	}, {
		// 4 - diamond, clockwise from the left point, bottom last
		aperture: 30,
		slots: [{
			left: 10,
			top: 25.5
		}, {
			left: 25.5,
			top: 10
		}, {
			left: 41,
			top: 25.5
		}, {
			left: 25.5,
			top: 41
		}]
	}, {
		// 5 - pentagon, bottom last
		aperture: 28,
		slots: [{
			left: 10,
			top: 30
		}, {
			left: 17,
			top: 10
		}, {
			left: 36,
			top: 10
		}, {
			left: 43,
			top: 30
		}, {
			left: 26.5,
			top: 43
		}]
	}, {
		// 6 - hexagon standing on a point, bottom point last
		aperture: 24,
		slots: [{
			left: 8,
			top: 39.5
		}, {
			left: 8,
			top: 17.5
		}, {
			left: 28.5,
			top: 6.5
		}, {
			left: 49,
			top: 17.5
		}, {
			left: 49,
			top: 39.5
		}, {
			left: 28.5,
			top: 50.5
		}]
	}, {
		// 7 - heptagon, bottom centre last
		aperture: 24,
		slots: [{
			left: 11,
			top: 43
		}, {
			left: 6,
			top: 23.5
		}, {
			left: 18.5,
			top: 6
		}, {
			left: 38.5,
			top: 6
		}, {
			left: 51,
			top: 23.5
		}, {
			left: 46,
			top: 43
		}, {
			left: 28.5,
			top: 51
		}]
	}, {
		// 8 - octagon, bottom centre last; that last slot is where the overflow count lands
		aperture: 24,
		slots: [{
			left: 12.59,
			top: 44.41
		}, {
			left: 6,
			top: 28.5
		}, {
			left: 12.59,
			top: 12.59
		}, {
			left: 28.5,
			top: 6
		}, {
			left: 44.41,
			top: 12.59
		}, {
			left: 51,
			top: 28.5
		}, {
			left: 44.41,
			top: 44.41
		}, {
			left: 28.5,
			top: 51
		}]
	}];

	// Above this the disc keeps the eight-slot ring and spends its last slot on the count instead of a
	// face: the scrim goes OVER that photo rather than replacing it, so the ring of eight stays whole.
	// The design names its export cluster-10+ but stops giving layouts at eight, so nine is the first
	// count with nowhere else to go.
	const CLUSTER_MAX_SLOTS = CLUSTER_LAYOUTS.length - 1;

	// How many members the disc draws a face for at all - the slots and the stowed together, which is to
	// say how many the showcase will be asked to give a turn to (cluster-showcase.js).
	//
	// The cycle spends SHOWCASE_SWAP_MS + SHOWCASE_FEATURE_MS on each of them, 850ms, one after another,
	// so the length of a pass is the member count in disguise: sixteen faces come to 13.6 seconds, which
	// is about as long as a loop on a map may run before it stops reading as a loop. Nothing bounds the
	// count on the other side - a shift ending at one office puts hundreds of people on one spot, and
	// three hundred of them would be a pass of over four minutes, each turn of it moving nodes nobody
	// will still be watching by the time their turn comes. So the faces are bounded here, where they are
	// drawn, and the crowd past this many is carried by the count alone.
	//
	// The count is not bounded with them. +N answers a different question - how many people are standing
	// here that you cannot see - and the answer does not become smaller because the disc has stopped
	// offering to show them one at a time.
	const CLUSTER_MAX_SHOWCASE_MEMBERS = 16;
	function getMemberPhoto(config, aperture, deferred = false) {
		const getPhoto = config?.markerType === MarkerType.OFFICE ? getOfficePhoto : getEmployeePhoto;
		return getPhoto(config?.avatarUrl ?? null, config?.name ?? '', aperture, deferred);
	}
	class ClusterIconFactory {
		/**
		 * @param {Array<object|null>} markerConfigs - marker config objects passed from CheckInMapService
		 * @param {boolean} animated
		 * @returns {{ html: string, className: string, iconSize: number[], iconAnchor: number[] }}
		 */
		static createRouteIcon(markerConfigs, animated = true) {
			const count = markerConfigs.length;
			const label = count > 99 ? '99+' : String(count);
			const animateClass = animated ? ' map-route-cluster-animate' : '';
			return {
				html: `<div class="map-route-cluster-icon${animateClass}"><span class="map-route-cluster-count">${label}</span></div>`,
				className: 'map-route-cluster-marker',
				iconSize: [40, 40],
				iconAnchor: [20, 20]
			};
		}
		static createIcon(markerConfigs, animated = true) {
			const count = markerConfigs.length;
			const {
				aperture,
				slots
			} = CLUSTER_LAYOUTS[Math.min(Math.max(count, 1), CLUSTER_MAX_SLOTS)];
			// Slots are spent on faces until the last one has to carry the count of everyone left out.
			const hidden = Math.max(count - slots.length, 0);
			const animateClass = animated ? ' map-cluster-animate' : '';

			// A cluster of two or more opens up on a cycle (see cluster-showcase.js); the class is what the
			// page's controller looks for. A lone marker never clusters, so the guard is only against a
			// caller handing in one config.
			const showcaseClass = count >= 2 ? ' map-cluster-icon--showcase' : '';
			const avatars = slots.map((slot, index) => {
				const config = markerConfigs[index];
				const isOverflow = hidden > 0 && index === slots.length - 1;
				// The scrim is only 60% opaque on purpose - a darkened photo still reads as a person, which is
				// what the design draws. The modifier is left as a css hook on that slot.
				const overflow = isOverflow ? `<span class="map-cluster-overflow">+${hidden}</span>` : '';
				const overflowClass = isOverflow ? ' map-cluster-avatar--overflow' : '';
				return `<div class="map-cluster-avatar${overflowClass}" style="left:${slot.left - AVATAR_RING}px;top:${slot.top - AVATAR_RING}px;width:${aperture + AVATAR_RING * 2}px;height:${aperture + AVATAR_RING * 2}px;z-index:${index + 1};">` + `${getMemberPhoto(config, aperture)}${overflow}</div>`;
			}).join('');

			// The members the disc has no slot for are still on it, stowed behind the +N scrim: same box as
			// the slot they hide under, invisible until the showcase reaches them, and they grow out of that
			// slot when it does. Not avatars - the slot count is the layout's, and this must not change it.
			// And only as many of them as CLUSTER_MAX_SHOWCASE_MEMBERS leaves room for: everyone past that
			// is a person the scrim counts and the disc draws nothing for, so a spot with three hundred
			// people standing on it is the same sixteen nodes as a spot with sixteen. The turn order is cut
			// short, not thinned - the indices below still run one after another from the first member
			// without a slot - because the showcase walks its faces in the order they stand in the disc.
			//
			// Their photographs are named rather than fetched. A full disc still holds eight faces nobody
			// has seen yet, and fetching those with the eight on show would double what a marker that draws
			// eight costs to put up - so the address waits in data-src, and the showcase asks for the
			// picture when it brings the face out (cluster-showcase.js). Most of these faces never get that
			// far: the zoom regroups the disc long before a cycle reaches its sixteenth member.
			const lastSlot = slots[slots.length - 1];
			const stowed = markerConfigs.slice(slots.length, CLUSTER_MAX_SHOWCASE_MEMBERS).map((config, offset) => {
				return `<div class="map-cluster-stowed" data-showcase-index="${slots.length + offset}" style="left:${lastSlot.left - AVATAR_RING}px;top:${lastSlot.top - AVATAR_RING}px;width:${aperture + AVATAR_RING * 2}px;height:${aperture + AVATAR_RING * 2}px;z-index:0;">` + `${getMemberPhoto(config, aperture, true)}</div>`;
			}).join('');
			return {
				// The disc size is inline because .map-cluster-icon is shared with a marker the design has
				// not redrawn yet (the engines' count-only fallback), which still stands on the class default.
				html: `<div class="map-cluster-icon${animateClass}${showcaseClass}" style="width:${CLUSTER_DISC}px;height:${CLUSTER_DISC}px;">${avatars}${stowed}</div>`,
				className: 'map-cluster-marker',
				iconSize: [CLUSTER_DISC, CLUSTER_DISC],
				iconAnchor: [CLUSTER_DISC / 2, CLUSTER_DISC / 2]
			};
		}
	}

	const OFFICE_PLATE_MAX_FACES = 5;
	function getOfficePlateFacesHtml(office) {
		const assignedCount = Number.isFinite(office?.assignedCount) ? office.assignedCount : null;
		if (office?.isEmployeeListAvailable !== true) {
			const assignedLabel = String(office?.assignedLabel ?? '').trim();
			if (assignedLabel !== '') {
				return `<span class="ci-office-plate-count" data-testid="check-in-office-plate-count">${escapeAttr(assignedLabel)}</span>`;
			}
			return assignedCount === null ? '' : `<span class="ci-office-plate-count" data-testid="check-in-office-plate-count">${escapeAttr(assignedCount)}</span>`;
		}
		const employees = Array.isArray(office?.employees) ? office.employees : [];
		return createAvatarStackHtml(employees, {
			maxFaces: OFFICE_PLATE_MAX_FACES,
			totalCount: assignedCount ?? employees.length
		});
	}
	function getOfficePlateHtml(office) {
		const title = String(office?.title ?? '').trim();
		if (title === '') {
			return '';
		}
		const facesHtml = getOfficePlateFacesHtml(office);
		const facesRow = facesHtml === '' ? '' : `<div class="ci-office-plate-faces" data-testid="check-in-office-plate-faces">${facesHtml}</div>`;
		return `
		<div class="ci-office-plate" data-testid="check-in-office-plate">
			<div class="ci-office-plate-title" data-testid="check-in-office-plate-title">${escapeAttr(title)}</div>
			${facesRow}
		</div>
	`;
	}
	const PLAY_TRIANGLE_PATH = 'M12.5777 6.85421C13.4377 7.3726 13.4377 8.61966 12.5777 9.13806L6.15773 13.0079C5.22469 13.57 4.03534 12.898 4.03534 11.8086L4.03534 4.18298C4.03551 3.09365 5.22472 2.42206 6.15773 2.98442L12.5777 6.85421Z';

	// Glyphs of the route endpoints, copied verbatim from the design exports (24x24 viewBox), so the
	// shapes are the designed ones rather than a redraw. The finish used to be a chequered flag; the
	// design replaced it with a tick, leaving the two endpoints identical apart from the glyph.
	// The whole 24 canvas maps onto the disc's content box, because the disc's fill IS 24 and its ring is
	// drawn outside it (content-box + border, see css). This used to be `2 2 20 20`: back then the ring was
	// an inside stroke, the content box was 24 minus 2 on each side, and the outer 2 of the export were
	// that ring - so the window had to be the middle 20 or the glyph came out a sixth too small. Measured
	// against the design file, the glyph is 1:1 with its canvas again.
	const ENDPOINT_VIEW_BOX = '0 0 24 24';
	// Employee pin, from the designer's exports (`person pin- ...`). Two silhouettes on one 56-wide box:
	// unselected is a plain 56 disc, selected is the same disc drawn out into a point 8px below it. Both
	// keep the photo in the same place, so selecting a pin grows the tail downwards while the marker's
	// anchor stays on the map point - the photo appears to lift off the ground rather than jump.
	// Coordinates are the export's, moved to a box origin (its canvas carried margins for the shadow).
	const PIN_BOX = 56;
	const PIN_TAIL = 8;
	// The photo is inset by the ring the design leaves around it; that ring is the pin body showing
	// through, which is why it has no colour of its own.
	const PIN_PHOTO = 48;
	const PIN_TEARDROP_PATH = 'M28 0C43.464 0 56 12.4582 56 27.8261C56 36.9772 51.5546 45.0951 44.693 50.1657' + 'C38.8593 54.4768 32.225 58.1207 28 64C23.7741 58.1206 17.1391 54.4766 11.3052 50.1647' + 'C4.4446 45.0939 0 36.9764 0 27.8261C0 12.4582 12.536 0 28 0Z';
	const START_GLYPH_PATH = 'M16.579 10.8542C17.439 11.3726 17.439 12.6197 16.579 13.1381L10.159 17.0079C9.22599 17.57 8.03664 16.898 8.03664 15.8086L8.03664 8.18298C8.03681 7.09365 9.22603 6.42206 10.159 6.98442L16.579 10.8542Z';
	// The timeline of check-in v3 draws this very tick on the finish row of a closed day. It cannot import this
	// bundle, so stafftrackmobile layout/check-in-v3/ui/marker holds a copy by hand and this declaration is the
	// side it is copied FROM; checkin-token-mirrors.test.js reads both out of the sources and holds them equal.
	const FINISH_GLYPH_PATH = 'M16.0786 8.31637C16.3405 8.10258 16.727 8.11778 16.9712 8.36194C17.2151 8.60599 17.2302 8.99206 17.0168 9.25387L16.9712 9.30465L11.1652 15.11C10.9212 15.354 10.5351 15.3697 10.2733 15.1562L10.2225 15.11L7.58383 12.4713L7.53826 12.4205C7.32469 12.1587 7.33975 11.7727 7.58383 11.5286C7.82791 11.2845 8.21391 11.2695 8.47576 11.483L8.52654 11.5286L10.6939 13.6959L16.0285 8.36194L16.0786 8.31637Z';

	// The shapes a path colour arrives in, and the only ones let into a style: the host samples it off a
	// design token (#rgb / #rrggbb, the forms its route colours are declared in) or off the day gradient
	// between two of them (route-line-freshness mixHexColors: rgb() with whole channels). Escaping keeps a
	// value inside the attribute but not inside the declaration - a `;` in it would start one of its own.
	const PATH_COLOR_PATTERN = /^(?:#(?:[\da-f]{3}|[\da-f]{6})|rgb\((?: *\d{1,3} *,){2} *\d{1,3} *\))$/i;

	/**
	 * Factory for creating marker icons
	 * @module location/checkin
	 */
	class MarkerIconFactory {
		static createLastCheckInIconHtml(avatarUrl, name, id, time, checkInCount = null, isDayClosed = false) {
			const countBadge = checkInCount !== null && checkInCount !== undefined ? `<span class="employee-drop-badge">${checkInCount}</span>` : '';
			const dayClosedClass = isDayClosed ? ' day-closed' : '';
			return `
			<div class="marker-container last-check-in-marker-container${dayClosedClass}">
				<div class="employee-drop">
					<div class="employee-drop-content">
						${getAvatar(avatarUrl, name, id, 48)}
						${countBadge}
					</div>
				</div>
				<div class="marker-point-circle">
				</div>
				<div class="marker-drop-time">${time}</div>
			</div>
		`;
		}
		static createLastAutoCheckInIconHtml(avatarUrl, name, id, time, checkInCount = null, isDayClosed = false) {
			const countBadge = checkInCount !== null && checkInCount !== undefined ? `<span class="employee-drop-badge">${checkInCount}</span>` : '';
			const dayClosedClass = isDayClosed ? ' day-closed' : '';
			return `
			<div class="marker-container last-auto-check-in-marker-container${dayClosedClass}">
				<div class="employee-drop">
					<div class="employee-drop-content">
						${getAvatar(avatarUrl, name, id, 48)}
						${countBadge}
					</div>
				</div>
				<div class="marker-point-circle">
				</div>
				<div class="marker-drop-time">${time}</div>
			</div>
		`;
		}

		// `id` is kept in the signature because createIconByType passes it positionally; the picture no
		// longer needs it, since nothing about an employee's photo is coloured per employee.
		static createCurrentLocationIconHtml(avatarUrl, name, id) {
			return `
			<div class="marker-container current-location-marker-container" data-testid="check-in-marker-current-location">
				<div class="employee-drop">
					<div class="employee-drop-content">
						${getEmployeePhoto(avatarUrl, name, 48)}
					</div>
				</div>
				<div class="marker-point-circle">
				</div>
			</div>
		`;
		}
		static createCheckInIconHtml(time) {
			return `
			<div class="marker-container check-in-marker-container">
				<div class="marker-point-circle"></div>
				<div class="marker-drop-time">${time}</div>
			</div>
		`;
		}
		static createFirstCheckInIconHtml(time) {
			return `
			<div class="marker-container first-check-in-marker-container">
				<div class="first-check-in-marker-icon">
					<svg class="first-check-in-marker-icon-svg" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none">
						<path d="${PLAY_TRIANGLE_PATH}" fill="currentColor"/>
					</svg>
				</div>
				<div class="marker-drop-time">${time}</div>
			</div>
		`;
		}
		static createFirstAutoCheckInIconHtml(time) {
			return `
			<div class="marker-container first-auto-check-in-marker-container">
				<div class="first-check-in-marker-icon">
					<svg class="first-check-in-marker-icon-svg" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none">
						<path d="${PLAY_TRIANGLE_PATH}" fill="currentColor"/>
					</svg>
				</div>
				<div class="marker-drop-time">${time}</div>
			</div>
		`;
		}
		static createAutoCheckInIconHtml(time) {
			return `
			<div class="marker-container auto-check-in-marker-container">
				<div class="marker-point-circle"></div>
				<div class="marker-drop-time">${time}</div>
			</div>
		`;
		}
		static createTransitAutoCheckInIconHtml() {
			return `
			<div class="marker-container transit-auto-check-in-marker-container">
				<div class="marker-point-circle"></div>
			</div>
		`;
		}
		static getCheckInIconConfig(time) {
			return {
				html: this.createCheckInIconHtml(time),
				className: 'check-in-marker',
				iconSize: [60, 46],
				iconAnchor: [30, 5]
			};
		}
		static getAutoCheckInIconConfig(time) {
			return {
				html: this.createAutoCheckInIconHtml(time),
				className: 'custom-auto-check-in-marker',
				iconSize: [60, 46],
				iconAnchor: [30, 5]
			};
		}
		static getTransitAutoCheckInIconConfig() {
			return {
				html: this.createTransitAutoCheckInIconHtml(),
				className: 'custom-transit-auto-check-in-marker',
				iconSize: [10, 10],
				iconAnchor: [5, 5]
			};
		}
		static getFirstCheckInIconConfig(time) {
			return {
				html: this.createFirstCheckInIconHtml(time),
				className: 'custom-first-check-in-marker',
				iconSize: [60, 70],
				iconAnchor: [30, 20]
			};
		}
		static getFirstAutoCheckInIconConfig(time) {
			return {
				html: this.createFirstAutoCheckInIconHtml(time),
				className: 'custom-first-auto-check-in-marker',
				iconSize: [60, 70],
				iconAnchor: [30, 20]
			};
		}
		static getLastCheckInIconConfig(avatarUrl, name, id, time, checkInCount = null, isDayClosed = false) {
			return {
				html: this.createLastCheckInIconHtml(avatarUrl, name, id, time, checkInCount, isDayClosed),
				className: 'custom-last-check-in-marker',
				iconSize: [60, 114],
				iconAnchor: [30, 73]
			};
		}
		static getLastAutoCheckInIconConfig(avatarUrl, name, id, time, checkInCount = null, isDayClosed = false) {
			return {
				html: this.createLastAutoCheckInIconHtml(avatarUrl, name, id, time, checkInCount, isDayClosed),
				className: 'custom-last-auto-check-in-marker',
				iconSize: [60, 114],
				iconAnchor: [30, 73]
			};
		}
		static getCurrentLocationIconConfig(avatarUrl, name, id) {
			return {
				html: this.createCurrentLocationIconHtml(avatarUrl, name, id),
				className: 'custom-current-location-marker',
				iconSize: [60, 78],
				iconAnchor: [30, 73]
			};
		}

		/**
		 * How many check-ins the employee has for the day being shown, worn by the marker that day is left
		 * standing on: the employee's pin while the day is open, the finish disc once it is closed. One badge
		 * for both, because it is one number said in one place - only WHERE it hangs is the marker's own
		 * business, and that is the second class.
		 *
		 * It is written into the markup whenever there is a count; whether it SHOWS is a question of what else
		 * is on screen, and that is answered in css. Beside the day's own points the number would only repeat
		 * them, so it is hidden until those points come off - and keeping the two states in one stylesheet
		 * rule is what lets a zoom flip it without the marker being rebuilt.
		 *
		 * @param {number|null} checkInCount no badge below 1, and none for a value that is not a number: the
		 *   host sends one payload and this is read out of it by key, so a flag must never land in the badge
		 * @param {string} placement the marker's own badge class
		 * @param {string} testId
		 * @returns {string}
		 */
		static createCountBadgeHtml(checkInCount, placement, testId) {
			if (!Number.isFinite(checkInCount) || checkInCount < 1) {
				return '';
			}
			return `<span class="ci-count-badge ${placement}" data-testid="${testId}">${checkInCount}</span>`;
		}

		// The inline tint of a dot standing on the day-gradient line: the host samples the line's colour
		// under the dot (`pathColor`) and the stylesheet reads it through --ci-dot-color, falling back to
		// the plain accent blue. A stale dot ignores it - the grey rule wins in the cascade. A value of any
		// shape but a colour's (PATH_COLOR_PATTERN) sets no variable at all, which leaves the dot on that
		// fallback; the markup goes to innerHTML, so what passes is escaped as well, like every other value
		// written into an attribute here.
		static pathColorStyle(pathColor) {
			if (typeof pathColor !== 'string' || !PATH_COLOR_PATTERN.test(pathColor)) {
				return '';
			}
			return ` style="--ci-dot-color: ${escapeAttr(pathColor)};"`;
		}

		/**
		 * A manual (or merged) check-in on the path: the filled dot. `num` - its place in the day - is
		 * accepted and NOT drawn: the design carries no numbered bubble at all. The parameter stays because
		 * the host counts events and would have to be re-threaded if the number ever comes back somewhere
		 * else (the day's list already carries it). An automatic check-in is the same dot with a hole in it,
		 * see AUTO_DOT below.
		 */
		static createNumPinIconHtml(num, active = false, stale = false, pathColor = null) {
			return `<div class="ci-line-dot ci-line-dot--manual${active ? ' ci-line-dot--active' : ''}${stale ? ' ci-line-dot--stale' : ''}"${this.pathColorStyle(pathColor)} data-testid="check-in-marker-num"></div>`;
		}
		static getNumPinIconConfig(num, active = false, stale = false, pathColor = null) {
			return {
				html: this.createNumPinIconHtml(num, active, stale, pathColor),
				className: 'ci-num-pin-marker',
				...CI_MARKER_SIZE.NUM_PIN
			};
		}
		static createAutoDotIconHtml(active = false, stale = false, pathColor = null) {
			return `<div class="ci-line-dot ci-line-dot--auto${active ? ' ci-line-dot--active' : ''}${stale ? ' ci-line-dot--stale' : ''}"${this.pathColorStyle(pathColor)} data-testid="check-in-marker-auto"></div>`;
		}
		static getAutoDotIconConfig(active = false, stale = false, pathColor = null) {
			return {
				html: this.createAutoDotIconHtml(active, stale, pathColor),
				className: 'ci-auto-dot-marker',
				...CI_MARKER_SIZE.AUTO_DOT
			};
		}
		static createStartPointIconHtml(active = false) {
			return `
			<div class="ci-line-dot ci-line-dot--start${active ? ' ci-line-dot--active' : ''}" data-testid="check-in-marker-start">
				<svg class="ci-endpoint-glyph" viewBox="${ENDPOINT_VIEW_BOX}" fill="none">
					<path d="${START_GLYPH_PATH}" fill="currentColor"/>
				</svg>
			</div>
		`;
		}
		static getStartPointIconConfig(active = false) {
			return {
				html: this.createStartPointIconHtml(active),
				className: 'ci-start-dot-marker',
				...CI_MARKER_SIZE.START_POINT
			};
		}

		/**
		 * The end of a day that is over, and - since the design gave it the count - the whole of that day once
		 * the camera has taken the route's points off. An open day is traded for the employee's pin, and a
		 * closed one draws no pin at all: it ends here, so this disc is what the collapse leaves standing (see
		 * check-in-map.css, the hide list of ci-zoom-collapsed) and what the count is hung on.
		 *
		 * @param {boolean} active
		 * @param {number|null} checkInCount the employee's check-ins for the day being shown, not for this
		 *   point; the badge is out of the flex flow, so the glyph stays centred with or without it
		 */
		static createFinishPointIconHtml(active = false, checkInCount = null) {
			return `
			<div class="ci-line-dot ci-line-dot--finish${active ? ' ci-line-dot--active' : ''}" data-testid="check-in-marker-finish">
				<svg class="ci-endpoint-glyph" viewBox="${ENDPOINT_VIEW_BOX}" fill="none">
					<path d="${FINISH_GLYPH_PATH}" fill="currentColor"/>
				</svg>
				${this.createCountBadgeHtml(checkInCount, 'ci-finish-badge', 'check-in-marker-finish-badge')}
			</div>
		`;
		}
		static getFinishPointIconConfig(active = false, checkInCount = null) {
			return {
				html: this.createFinishPointIconHtml(active, checkInCount),
				className: 'ci-finish-marker',
				...CI_MARKER_SIZE.FINISH_POINT
			};
		}

		/**
		 * The dot the route line ends on, under the employee's pin. It takes `active` like every other
		 * check-in dot, and it is the only place the end of the day can show that it is the point being
		 * looked at: the pin above it is drawn selected for as long as the route is open at all (an open
		 * route IS that employee's selected state - see the host's route-assets), so the pin's own shape
		 * cannot say it. That leaves the outline on this dot, which is the same outline every other point
		 * of the day answers a tap with.
		 */
		static createRouteEndIconHtml(active = false, pathColor = null) {
			return `<div class="ci-line-dot ci-line-dot--manual${active ? ' ci-line-dot--active' : ''}"${this.pathColorStyle(pathColor)} data-testid="check-in-marker-route-end"></div>`;
		}
		static getRouteEndIconConfig(active = false, pathColor = null) {
			return {
				html: this.createRouteEndIconHtml(active, pathColor),
				className: 'ci-route-end-marker',
				...CI_MARKER_SIZE.ROUTE_END
			};
		}

		/**
		 * @param {string|null} avatarUrl
		 * @param {string} name
		 * @param {number} id
		 * @param {boolean} active - selected: the disc grows a point towards the map coordinate
		 * @param {boolean} isAuto - NOT DRAWN any more. The dot that used to sit under the avatar carried
		 *   the manual/auto type of the check-in the pin stands for; the design retired that dot and gave
		 *   the slot to the count badge. The key stays in the signature because the host still fills it and
		 *   the distinction may come back somewhere else - dropping it would mean re-threading it through
		 *   every call site later.
		 * @param {number|null} checkInCount - how many check-ins this employee has today; no badge below 1
		 * @param {boolean} live - the employee's position is being reported right now: the pin breathes a
		 *   halo. Selection is a state of its own (`active`), so a selected pin and a live one stay
		 *   distinguishable; one key for both would merge them.
		 * @param {number|null} tremble - the pin's slot in the shiver round-robin of the command view;
		 *   null keeps it still.
		 */
		static createEmployeeAvatarIconHtml(avatarUrl, name, id, active = false, isAuto = false, checkInCount = null, live = false, tremble = null) {
			const height = active ? PIN_BOX + PIN_TAIL : PIN_BOX;
			// A `circle` for the plain state rather than a second path: same shape, and nothing to keep in
			// sync with the export. Both shapes are painted by css so they can follow the theme.
			//
			// Drawn TWICE: once stroked to lay down the ring, once filled on top of it. An svg stroke is
			// always centred on the outline, so a single pass at width 8 would put half the ring inside the
			// pin and eat 4px of its body. `paint-order: stroke fill` would do the same job in one pass, but
			// the css builder flags it as unsupported down to Chrome 123 and this WebView is not worth the
			// argument - two elements and document order need no feature at all.
			const silhouette = className => active ? `<path class="${className}" d="${PIN_TEARDROP_PATH}"/>` : `<circle class="${className}" cx="${PIN_BOX / 2}" cy="${PIN_BOX / 2}" r="${PIN_BOX / 2}"/>`;
			const shape = `${silhouette('ci-avatar-ring')}${silhouette('ci-avatar-fill')}`;
			// On a selected pin the badge is hidden, because the route's own points are drawn right next to it
			// and the number would only repeat them - but once the map zooms out far enough for those points to
			// collapse into an unreadable pile they are taken off, and the badge comes back as the summary of
			// the day. That rule lives in css, and the badge itself is the one the finish disc of a closed day
			// wears (createCountBadgeHtml): the same number, said in whichever place the day is left standing.
			const badge = this.createCountBadgeHtml(checkInCount, 'ci-avatar-badge', 'check-in-marker-avatar-badge');

			// A live day's pin breathes a soft blue halo behind its disc - the person is out there. It is a
			// separate first child rather than a shadow on the pin: it has its own pulse animation, and the
			// pin's silhouette (svg + photo) paints over it untouched.
			// The light has to run over the WHOLE silhouette, tail included, or the pin stops being one
			// object: the sheen below is a 56 circle, which serves the unselected disc exactly and leaves a
			// selected pin's tail flat white under a shaded disc - a paper triangle glued to a moulded body.
			// So a selected pin clips its sheen to the same teardrop the silhouette uses, and the shading
			// carries down the tail as the far side of one surface. Written here rather than in the
			// stylesheet on purpose: css would need its own copy of the path, and the two would drift the
			// first time the shape is redrawn. This way PIN_TEARDROP_PATH stays the single place it lives.
			const sheenStyle = active ? ` style="height: ${height}px; border-radius: 0; clip-path: path('${PIN_TEARDROP_PATH}');"` : '';
			const glow = live ? '<div class="ci-avatar-glow"></div>' : '';
			// The command view's shiver round-robin: the pin's order stamps its slot in the cycle - each
			// pin shakes in its own turn (see .ci-avatar--tremble in check-in-map.css).
			const isTrembling = Number.isFinite(tremble);
			const trembleClass = isTrembling ? ' ci-avatar--tremble' : '';
			const trembleStyle = isTrembling ? ` style="--ci-tremble-order: ${Number(tremble)};"` : '';
			return `
			<div class="ci-avatar${active ? ' ci-avatar--active' : ''}${trembleClass}"${trembleStyle} data-testid="check-in-marker-avatar">
				${glow}
				<div class="ci-avatar-ground"></div>
				<div class="ci-avatar-body" style="height: ${height}px;">
					<svg class="ci-avatar-shape" width="${PIN_BOX}" height="${height}" viewBox="0 0 ${PIN_BOX} ${height}">${shape}</svg>
					<div class="ci-avatar-sheen"${sheenStyle}></div>
					<div class="ci-avatar-circle">${getEmployeePhoto(avatarUrl, name, PIN_PHOTO)}</div>
					${badge}
				</div>
			</div>
		`;
		}
		static getEmployeeAvatarIconConfig(avatarUrl, name, id, active = false, isAuto = false, checkInCount = null, live = false, tremble = null) {
			return {
				html: this.createEmployeeAvatarIconHtml(avatarUrl, name, id, active, isAuto, checkInCount, live, tremble),
				className: `ci-avatar-marker${active ? ' ci-avatar-marker--active' : ''}`,
				// Two boxes, not one: an unselected disc stands on its point, a selected pin hovers a dot
				// radius above it so the check-in's own dot stays visible under the tip. Both anchor on the
				// plain bottom of their box, so the pin's lowest part is always the same distance from the
				// coordinate whatever the state, and the photo rises as the point grows - which is the lift
				// the design draws.
				...(active ? CI_MARKER_SIZE.EMPLOYEE_AVATAR_SELECTED : CI_MARKER_SIZE.EMPLOYEE_AVATAR)
			};
		}
		static createOfficeIconHtml(office) {
			const isActive = office?.active === true;
			const {
				DISC,
				PHOTO,
				TAIL
			} = CI_OFFICE_PIN;
			const height = isActive ? DISC + TAIL : DISC;
			const silhouette = className => isActive ? `<path class="${className}" d="${PIN_TEARDROP_PATH}"/>` : `<circle class="${className}" cx="${DISC / 2}" cy="${DISC / 2}" r="${DISC / 2}"/>`;
			const sheenStyle = isActive ? ` style="height: ${height}px; border-radius: 0; clip-path: path('${PIN_TEARDROP_PATH}');"` : '';
			const photoName = office?.name ?? office?.title ?? '';
			const isLive = office?.live === true;
			const isTrembling = Number.isFinite(office?.tremble);
			const modifiers = [isActive ? ' ci-office--active' : '', isLive ? ' ci-office--live' : '', isTrembling ? ' ci-office--tremble' : ''].join('');
			const trembleStyle = isTrembling ? ` style="--ci-tremble-order: ${Number(office.tremble)};"` : '';
			const testId = `check-in-marker-office-${escapeAttr(office?.officeId)}`;
			const shape = `<svg class="ci-office-shape" width="${DISC}" height="${height}" viewBox="0 0 ${DISC} ${height}">` + `${silhouette('ci-office-ring')}${silhouette('ci-office-fill')}</svg>`;
			const photo = getOfficePhoto(office?.avatarUrl ?? null, photoName, PHOTO);
			return `
			<div class="ci-office${modifiers}"${trembleStyle} data-testid="${testId}">
				${isLive ? '<div class="ci-office-glow"></div>' : ''}
				<div class="ci-office-ground"></div>
				<div class="ci-office-body" style="height: ${height}px;">
					${shape}
					<div class="ci-office-sheen"${sheenStyle}></div>
					<div class="ci-office-socket">${photo}</div>
				</div>
				${getOfficePlateHtml(office)}
			</div>
		`;
		}
		static getOfficeIconConfig(office) {
			return {
				html: this.createOfficeIconHtml(office),
				className: 'ci-office-marker',
				...(office?.active === true ? CI_MARKER_SIZE.OFFICE_ACTIVE : CI_MARKER_SIZE.OFFICE)
			};
		}

		/**
		 * The dot cluster - the check-ins the current zoom cannot keep apart, drawn as one dot with their
		 * count inside. It replaces the fanned pile of little discs that used to stand here: the pile spelled
		 * out what was in the group (which manual, which automatic) at a size where none of it could be read,
		 * and the design answers the question with a number instead.
		 */
		static createStackIconHtml(data) {
			const discs = Array.isArray(data?.discs) ? data.discs : [];
			const count = Number.isFinite(data?.count) ? data.count : discs.length;
			const active = data?.active === true;
			const stale = data?.stale === true;
			// A cluster of one is not a cluster; the engines can hand one over mid-regroup, so it is drawn as
			// the plain dot it stands for rather than as a disc saying "1".
			const label = count >= 2 ? String(count) : '';

			// The wrapper carries the path colour and the halo; the disc clips its own glance sweep. A
			// stale cluster gets neither - grey is not an invitation.
			const glow = stale ? '' : '<div class="ci-dot-cluster-glow"></div>';
			const glance = stale ? '' : '<div class="ci-dot-cluster-glance"></div>';
			return `<div class="ci-dot-cluster-wrap"${this.pathColorStyle(data?.pathColor)}>${glow}<div class="ci-dot-cluster${active ? ' ci-dot-cluster--active' : ''}${stale ? ' ci-dot-cluster--stale' : ''}" data-testid="check-in-marker-stack">${label}${glance}</div></div>`;
		}
		static getStackIconConfig(data) {
			return {
				html: this.createStackIconHtml(data),
				className: 'ci-stack-marker',
				...CI_MARKER_SIZE.DOT_CLUSTER
			};
		}

		/**
		 * Several employees whose day ends land within 30 m of each other, in the team view: their pins are
		 * taken off and this stands in their place. It is the same thing the employee cluster is - more than
		 * one person in one spot - so it is drawn by the same disc rather than by a second layout of its own.
		 * The name is the one the bundle boundary already knows; nothing about a FINISH is drawn here, and
		 * nothing ever was - the markers it replaces are employee pins, not finish flags.
		 */
		static getFinishGroupIconConfig(members) {
			return ClusterIconFactory.createIcon(members, false);
		}

		/**
		 * Adds a bullet loader as an absolute overlay above the marker.
		 * The base icon geometry (iconSize/iconAnchor) is kept intact so the anchor dot stays in place.
		 * @param {Object} config
		 * @returns {Object}
		 */
		static wrapWithLoader(config) {
			const loaderHtml = `
			<div class="marker-bullet-loader" data-testid="check-in-marker-loader">
				<div class="ui-loader__bullet">
					<div class="ui-loader__bullet_item"></div>
					<div class="ui-loader__bullet_item"></div>
					<div class="ui-loader__bullet_item"></div>
					<div class="ui-loader__bullet_item"></div>
					<div class="ui-loader__bullet_item"></div>
				</div>
			</div>
		`;
			return {
				...config,
				html: `${config.html}${loaderHtml}`
			};
		}

		/**
		 * `countCollapsedOnly` is a cross-bundle key the host puts on the "you are here" avatar, read for that
		 * marker type only: unselected, that pin keeps its disc and so falls outside the rule that hides a
		 * selected pin's count, while the route beside it is just as open. Its count is the summary of the
		 * collapse, shown by css only then.
		 */
		static #markCountCollapsedOnly(data, config) {
			if (data.countCollapsedOnly !== true) {
				return config;
			}
			return {
				...config,
				className: `${config.className} ci-avatar-marker--count-collapsed-only`
			};
		}

		/**
		 * Create icon configuration based on marker type.
		 * Pass `data.loading = true` to overlay a bullet loader above the marker.
		 */
		static createIconByType(type, data) {
			let config;
			switch (type) {
				case MarkerType.CHECK_IN:
					config = this.getCheckInIconConfig(data.time);
					break;
				case MarkerType.AUTO_CHECK_IN:
					config = this.getAutoCheckInIconConfig(data.time);
					break;
				case MarkerType.TRANSIT_AUTO_CHECK_IN:
					config = this.getTransitAutoCheckInIconConfig();
					break;
				case MarkerType.FIRST_CHECK_IN:
					config = this.getFirstCheckInIconConfig(data.time);
					break;
				case MarkerType.FIRST_AUTO_CHECK_IN:
					config = this.getFirstAutoCheckInIconConfig(data.time);
					break;
				case MarkerType.LAST_CHECK_IN:
					config = this.getLastCheckInIconConfig(data.avatarUrl, data.name, data.id, data.time, data.checkInCount, data.isDayClosed);
					break;
				case MarkerType.LAST_AUTO_CHECK_IN:
					config = this.getLastAutoCheckInIconConfig(data.avatarUrl, data.name, data.id, data.time, data.checkInCount, data.isDayClosed);
					break;
				case MarkerType.CURRENT_LOCATION:
					config = this.getCurrentLocationIconConfig(data.avatarUrl, data.name, data.id);
					break;
				case MarkerType.NUM_PIN:
					config = this.getNumPinIconConfig(data.num, data.active, data.stale, data.pathColor ?? null);
					break;
				case MarkerType.AUTO_DOT:
					config = this.getAutoDotIconConfig(data.active, data.stale, data.pathColor ?? null);
					break;
				case MarkerType.START_POINT:
					config = this.getStartPointIconConfig(data.active);
					break;
				case MarkerType.FINISH_POINT:
					// `checkInCount` is the same cross-bundle key the employee's pin reads, and for the same
					// reason: a closed day is left standing on this disc once its points come off, so it is the
					// disc that has to say how many check-ins the day held. Absent leaves it bare, which is what
					// every caller that does not track a count gets.
					config = this.getFinishPointIconConfig(data.active, Number.isFinite(data.checkInCount) ? data.checkInCount : null);
					break;
				case MarkerType.ROUTE_END:
					config = this.getRouteEndIconConfig(data.active, data.pathColor ?? null);
					break;
				case MarkerType.EMPLOYEE_AVATAR:
					// `checkInCount` is a cross-bundle contract key filled by the host (stafftrack check-in v3):
					// the badge on the pin says how many check-ins that employee has for the day being shown.
					// Absent leaves the pin bare, which is what every caller that does not track a count gets.
					config = this.#markCountCollapsedOnly(data, this.getEmployeeAvatarIconConfig(data.avatarUrl, data.name, data.id, data.active, data.isAuto === true, Number.isFinite(data.checkInCount) ? data.checkInCount : null, data.live === true, Number.isFinite(data.tremble) ? data.tremble : null));
					break;
				case MarkerType.STACK:
					config = this.getStackIconConfig(data);
					break;
				case MarkerType.OFFICE:
					if (data.officeId === undefined || data.officeId === null) {
						console.error('Office marker has no officeId:', data);
					}
					config = this.getOfficeIconConfig(data);
					break;
				case MarkerType.FINISH_GROUP:
					config = this.getFinishGroupIconConfig(data.members);
					break;
				default:
					console.error('Unknown marker type:', type);
					return null;
			}

			// `collapsedOnly` is a cross-bundle key about WHEN a marker is drawn and nothing about what it is,
			// so it is read here rather than inside one of the branches. A collapse is a TRADE - the route's
			// points for the one marker that carries their count - and for one shape of day there is nothing on
			// the map to trade with: a day that comes home has its end folded into a group, and the group's disc
			// comes off with the points like every other figure. So the host sends a finish disc of its own on
			// that coordinate, held out of sight while the day is drawn - expanded, the day is the design's -
			// and shown the moment the points come off. The two are never on screen together. Whether it shows
			// is settled in css (ci-marker--collapsed-only), so a zoom flips it without rebuilding the marker.
			if (data.collapsedOnly === true) {
				config = {
					...config,
					className: `${config.className} ci-marker--collapsed-only`
				};
			}
			return data.loading ? this.wrapWithLoader(config) : config;
		}
	}

	// The employee cluster does not just sit there. Every so often it opens up: one face grows to fill the
	// disc, holds a beat, gives way to the next, and when everyone has had their moment the faces fly back
	// to their places, the disc gives the little shiver the pins give, and it rests. Then again.
	//
	// The cycle, as the design has it:
	//
	//     cluster, as drawn ............ HOLD
	//     face 1 grows, holds, leaves .. SWAP + FEATURE      \
	//     face 2 grows, holds, leaves .. SWAP + FEATURE       |  one turn per member, hidden ones included
	//     ...                                                 /
	//     everyone back to their slot .. RETURN
	//     quiet ........................ BEFORE_TREMBLE
	//     the disc shivers ............. TREMBLE
	//     rest ......................... REST
	//
	// Hidden members - the ones behind the +N scrim of a crowded disc - take their turn too. That is the
	// point of showing them: the scrim says how many are missing, the showcase says who. Not every one of
	// them past a point: the scrim counts the whole overflow, and the showcase is handed as many faces as
	// a pass somebody watches to the end has room for (CLUSTER_MAX_SHOWCASE_MEMBERS, over in
	// cluster-icon-factory.js). While the faces are cycling the scrim fades, or it would be blown up along
	// with the face it sits on.
	//
	// This is a controller on the page, not a stylesheet animation, for one reason: the keyframes depend
	// on how many members there are, and CSS cannot take a count. It runs on setTimeout and inline styles
	// with the transitions declared in check-in-map.css - the same mechanism the prototype used, measured
	// there frame by frame. Cheap, and it has to stay cheap on the worst disc the map can draw, so both
	// of its dimensions are bounded. How many faces: the disc hands the cycle a fixed maximum of them
	// however large the crowd standing in that spot, so a hundred colleagues clocking off at one office
	// is still a pass of seconds rather than of minutes. How much work per turn: the opening turn is the
	// one full pass - it finds the disc at rest and has to send everyone out to the right before the first
	// face can grow into the space - and every turn after it writes to exactly two faces, the one leaving
	// and the one arriving. Everybody else is already parked on the side their index puts them on, and
	// writing their seven properties again would only restate boxes that have not moved.
	//
	// Clusters come and go with the zoom. The engine keeps a stable cluster's element across regroups (so a
	// running cycle survives a pan), rebuilds it when its membership changes (the new element starts a
	// fresh cycle), and swaps its inner html for the loading wrap (same). The controller therefore never
	// assumes an element lives: every step re-checks it is still in the document and lets go if not.
	//
	// And it finds clusters by watching the map's DOM, not by being told. The page has no command for
	// "clusters changed": the engine regroups on its own as the camera moves, and the only page-side
	// moment that used to know about it - the quiet after a marker delivery - never comes for a plain
	// zoom. Measured: a cluster formed by zooming out sat still for a full recording. A MutationObserver
	// on the container catches every way a cluster can appear - first render, regroup, icon swap.
	//
	// JavaScript, like the rest of this extension: chef builds location.check-in as a JS extension and
	// does not resolve a .ts module from its JS entry (CF1012). Moving the extension to TypeScript is a
	// structural change of its own, not a side effect of adding one file.

	const SHOWCASE_HOLD_MS = 2000;
	const SHOWCASE_FEATURE_MS = 500;
	const SHOWCASE_SWAP_MS = 350;
	const SHOWCASE_RETURN_MS = 600;
	const SHOWCASE_BEFORE_TREMBLE_MS = 1000;
	const SHOWCASE_TREMBLE_MS = 500;
	const SHOWCASE_REST_MS = 4000;

	// Several clusters on one map must not open up in step - the eye would be pulled in every direction
	// at once. Each cluster the controller finds starts this much later than the one before it.
	const SHOWCASE_STAGGER_MS = 700;

	// How far the featured face stays from the edge of the disc. It nearly fills it - that is the design -
	// but a hair of disc left around it keeps it a face on the cluster rather than a replacement for it.
	const SHOWCASE_FEATURE_INSET_PX = 4;

	// The hand-over is sideways: while one face is featured the others wait outside the disc, the ones
	// whose turn has passed to the left of it, the ones still to come to the right. So each next face
	// slides in from the right as the one before it leaves to the left - the design chose this over
	// growing out of the middle. The disc clips its overflow, so "outside" only has to clear its edge: a
	// slot box is 32 at most and the disc 81, and this distance puts the box wholly past the rim.
	const SHOWCASE_SLIDE_PX = 90;
	const SHOWCASE_CLASS = 'map-cluster-icon--showcase';
	const SHOWCASING_CLASS = 'map-cluster-icon--showcasing';
	const TREMBLE_CLASS = 'map-cluster-icon--tremble';
	const STOWED_CLASS = 'map-cluster-stowed';
	const SPEED_PROPERTY = '--ci-showcase-t';
	const px = value => `${value}px`;
	class ClusterShowcase {
		#started = new WeakSet();
		#startedCount = 0;
		#observer = null;
		#attachQueued = false;
		// What dispose() stops the running cycles by: the timers they wait on (a cycle is a chain of awaits,
		// so one timer each at any moment) and a count of disposals that a cycle holds against the one it
		// was started under.
		#timers = new Set();
		#generation = 0;

		/**
		 * Watches the container and starts the cycle on every showcase cluster that turns up in it, until
		 * dispose(). Idempotent: a second call while watching is ignored.
		 *
		 */
		observe(container) {
			if (!container || this.#observer || typeof MutationObserver === 'undefined') {
				return;
			}
			const observer = new MutationObserver(() => {
				// A regroup inserts several clusters in one go and the loading wrap rewrites one's html
				// twice; one attach per batch is enough, and it must run after the batch is complete.
				if (this.#attachQueued) {
					return;
				}
				this.#attachQueued = true;
				queueMicrotask(() => {
					this.#attachQueued = false;
					// A batch that was already on its way when the watch was dropped starts nothing.
					if (this.#observer === observer) {
						this.attach(container);
					}
				});
			});
			this.#observer = observer;
			observer.observe(container, {
				childList: true,
				subtree: true
			});
			this.attach(container);
		}

		/**
		 * Lets go of everything: stops watching the container and stops every running cycle where it stands.
		 * Left alone, a cycle learns its cluster is gone only at its next step - up to a rest period later -
		 * and holds the detached nodes all that time; here the timer it waits on is cancelled and no step of
		 * it runs again. The clusters are left as they are: the map that drew them is on its way out. An
		 * element this showcase has run is never started again, and observe() may be called afterwards to
		 * watch for new ones.
		 */
		dispose() {
			this.#observer?.disconnect();
			this.#observer = null;
			this.#attachQueued = false;
			this.#generation++;
			this.#timers.forEach(timer => clearTimeout(timer));
			this.#timers.clear();
		}

		/**
		 * Starts the cycle on every showcase cluster in the container that is not running one yet. Safe to
		 * call as often as the map settles: an element already started is left alone, and one that has
		 * gone from the document stops itself.
		 *
		 */
		attach(container) {
			if (!container) {
				return;
			}
			container.querySelectorAll(`.${SHOWCASE_CLASS}`).forEach(icon => {
				if (this.#started.has(icon)) {
					return;
				}
				this.#started.add(icon);
				// The stagger counts every cluster ever started, not the ones in this call: the observer
				// hands clusters over one at a time, and a per-call count would give them all the same start.
				this.#run(icon, this.#startedCount % 5 * SHOWCASE_STAGGER_MS);
				this.#startedCount++;
			});
		}
		#run(icon, initialDelay) {
			// Everyone who takes a turn, in the order they take it: the visible slots in DOM order (which is
			// the layout order), then the stowed members, who stand behind the +N scrim and grow out of it.
			const members = [...icon.querySelectorAll('.map-cluster-avatar'), ...icon.querySelectorAll(`.${STOWED_CLASS}`)];
			if (members.length < 2) {
				return;
			}
			const disc = parseFloat(icon.style.width) || icon.offsetWidth;
			// Where each face rests: read off the element before anything moves it, so the return needs no
			// knowledge of the layout table.
			const rest = members.map(el => ({
				left: el.style.left,
				top: el.style.top,
				width: el.style.width,
				height: el.style.height,
				zIndex: el.style.zIndex,
				stowed: el.classList.contains(STOWED_CLASS)
			}));
			const generation = this.#generation;
			const alive = () => generation === this.#generation && icon.isConnected;
			const setSpeed = ms => icon.style.setProperty(SPEED_PROPERTY, `${ms}ms`);
			const toRest = () => {
				members.forEach((el, i) => {
					const r = rest[i];
					Object.assign(el.style, {
						left: r.left,
						top: r.top,
						width: r.width,
						height: r.height,
						zIndex: r.zIndex,
						opacity: r.stowed ? '0' : '1',
						transform: r.stowed ? 'scale(0.3)' : 'none'
					});
				});
			};

			// A stowed face arrives with its photograph named but not fetched (cluster-icon-factory.js), so
			// that a crowded disc does not spend a request on every stowed face to show eight. Here is the
			// moment the picture is wanted, so here is where it is asked for - and one turn ahead of that
			// too, so the face slides in with the photograph on it instead of filling in under the eye.
			const fetchPhoto = el => {
				el?.querySelectorAll('img[data-src]').forEach(img => {
					img.src = img.dataset.src;
					img.removeAttribute('data-src');
				});
			};

			// Where a face waits out somebody else's turn: outside the disc at its own height, shrunk and
			// invisible. `side` says which way out. The hand-over is sideways - the faces whose turn has
			// passed wait to the left of the disc, the ones still to come to the right - so the face that
			// has just been featured leaves leftwards in the same motion that brings the next one in from
			// the right, two faces crossing, which is what reads as a hand-over rather than a cut.
			const park = (i, side) => {
				Object.assign(members[i].style, {
					left: px((parseFloat(rest[i].left) || 0) + side * SHOWCASE_SLIDE_PX),
					top: rest[i].top,
					width: rest[i].width,
					height: rest[i].height,
					opacity: '0',
					transform: 'scale(0.6)',
					zIndex: rest[i].zIndex
				});
			};

			// The face having its turn: the disc less the inset, over everyone else.
			const grow = k => {
				const inset = SHOWCASE_FEATURE_INSET_PX;
				const big = disc - inset * 2;
				Object.assign(members[k].style, {
					left: px(inset),
					top: px(inset),
					width: px(big),
					height: px(big),
					opacity: '1',
					transform: 'none',
					zIndex: '50'
				});
			};

			// One turn - and only what the turn changes is written, which is less than what the turn shows.
			// Where a face belongs while the kth is featured depends on nothing but whether its index is
			// below k, so the turn after moves only the two faces that cross that line: the one whose turn
			// has just ended, which joins the group waiting on the left, and the one arriving, which grows.
			// The faces on either side of them are already standing where this turn would put them.
			//
			// The opening turn is the exception and the only full pass: it finds the disc at rest, with
			// everyone in their slot rather than outside the rim, and has to send them all out to the right
			// before the first face can have the disc to itself. That is a pass over the members once per
			// cycle instead of once per turn - on a full disc, seven inline properties on sixteen nodes
			// once, rather than sixteen times over, most of them restating a box that has not moved.
			const feature = k => {
				fetchPhoto(members[k]);
				fetchPhoto(members[k + 1]);
				if (k === 0) {
					grow(0);
					for (let i = 1; i < members.length; i++) {
						park(i, 1);
					}
					return;
				}
				park(k - 1, -1);
				grow(k);
			};
			const wait = ms => this.#wait(ms);
			const cycle = async () => {
				await wait(initialDelay);
				while (alive()) {
					setSpeed(SHOWCASE_SWAP_MS);
					toRest();
					await wait(SHOWCASE_HOLD_MS);
					if (!alive()) {
						return;
					}
					icon.classList.add(SHOWCASING_CLASS);
					for (let k = 0; k < members.length; k++) {
						feature(k);
						await wait(SHOWCASE_SWAP_MS + SHOWCASE_FEATURE_MS);
						if (!alive()) {
							return;
						}
					}
					setSpeed(SHOWCASE_RETURN_MS);
					toRest();
					await wait(SHOWCASE_RETURN_MS);
					if (!alive()) {
						return;
					}
					icon.classList.remove(SHOWCASING_CLASS);
					await wait(SHOWCASE_BEFORE_TREMBLE_MS);
					if (!alive()) {
						return;
					}
					icon.classList.add(TREMBLE_CLASS);
					await wait(SHOWCASE_TREMBLE_MS);
					icon.classList.remove(TREMBLE_CLASS);
					if (!alive()) {
						return;
					}
					await wait(SHOWCASE_REST_MS);
				}
			};
			cycle();
		}

		// A pause of the cycle, kept where dispose() can cancel it. A cancelled one never resolves, so the
		// cycle waiting on it goes no further.
		#wait(ms) {
			return new Promise(resolve => {
				const timer = setTimeout(() => {
					this.#timers.delete(timer);
					resolve();
				}, ms);
				this.#timers.add(timer);
			});
		}
	}

	const OFFICE_PHOTO_SELECTOR = 'img[data-ci-photo="office"]';
	const FAILED_CANDIDATE_SELECTOR = `${OFFICE_PHOTO_SELECTOR}[src]:not([data-src])`;

	/**
	 * @param {HTMLImageElement} image
	 */
	function replaceWithPlaceholder(image) {
		if (!image.parentNode || image.hasAttribute('data-src')) {
			return;
		}
		const size = Number(image.getAttribute('width')) || image.width;
		const template = document.createElement('template');
		template.innerHTML = getOfficePhoto(null, image.getAttribute('alt') ?? '', size);
		image.replaceWith(template.content);
	}

	/**
	 * @param {Node} node
	 * @param {Set<HTMLImageElement>} candidates
	 */
	function collectCandidates(node, candidates) {
		if (node.nodeType !== Node.ELEMENT_NODE) {
			return;
		}
		if (node.matches(FAILED_CANDIDATE_SELECTOR)) {
			candidates.add(node);
		}
		node.querySelectorAll(FAILED_CANDIDATE_SELECTOR).forEach(image => candidates.add(image));
	}

	/**
	 * @param {MutationRecord[]} records
	 */
	function replaceFailedPhotos(records) {
		const candidates = new Set();
		records.forEach(record => {
			if (record.type === 'attributes') {
				collectCandidates(record.target, candidates);
				return;
			}
			record.addedNodes.forEach(node => collectCandidates(node, candidates));
		});
		candidates.forEach(image => {
			if (image.complete && image.naturalWidth === 0) {
				replaceWithPlaceholder(image);
			}
		});
	}

	/**
	 * @param {HTMLElement|Document} container
	 * @returns {function(): void}
	 */
	function attachPhotoFallback(container) {
		if (!container) {
			return () => {};
		}
		const onError = event => {
			const image = event.target;
			if (image instanceof HTMLImageElement && image.matches(FAILED_CANDIDATE_SELECTOR)) {
				replaceWithPlaceholder(image);
			}
		};
		const observer = new MutationObserver(replaceFailedPhotos);

		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
		container.addEventListener('error', onError, true);
		observer.observe(container, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ['src']
		});
		return () => {
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
			container.removeEventListener('error', onError, true);
			observer.disconnect();
		};
	}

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
		[MarkerType.ROUTE_END]: CI_MARKER_SIZE.ROUTE_END.iconSize[0]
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
	const isFinitePair = point => Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1]);
	const isUsablePlace = place => isFinitePair(place?.coords) && MARKER_BOX_PX[place?.type] > 0;
	function metresPerPixel(zoom, latitude) {
		if (!Number.isFinite(zoom) || !Number.isFinite(latitude)) {
			return EQUATOR_METRES_PER_PIXEL;
		}
		return EQUATOR_METRES_PER_PIXEL * Math.cos(latitude * Math.PI / 180) / 2 ** zoom;
	}
	const EARTH_RADIUS_METRES = 6_371_000;
	function haversineMeters(a, b) {
		const toRad = deg => deg * Math.PI / 180;
		const dLat = toRad(b[0] - a[0]);
		const dLng = toRad(b[1] - a[1]);
		const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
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
	function touchingDistancePx(a, b) {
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
	function distinctPlaces(places) {
		const byCoordinate = new Map();
		(Array.isArray(places) ? places : []).filter(isUsablePlace).forEach(place => {
			const key = `${place.coords[0]},${place.coords[1]}`;
			const kept = byCoordinate.get(key);
			if (!kept || MARKER_BOX_PX[place.type] > MARKER_BOX_PX[kept.type]) {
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
	function upperQuartile(values) {
		const sorted = [...values].sort((a, b) => a - b);
		const position = (sorted.length - 1) * 0.75;
		const below = Math.floor(position);
		const above = Math.min(below + 1, sorted.length - 1);
		return sorted[below] + (position - below) * (sorted[above] - sorted[below]);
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
	function touchingScaleMetresPerPixel(places) {
		const distinct = distinctPlaces(places);
		if (distinct.length < 2) {
			return null;
		}

		// Prim's tree, grown from an arbitrary place: which place it starts at cannot change the ANSWER,
		// because every spanning tree of least total weight carries the same multiset of edge weights - so
		// the sorted list below, and every quantile of it, is a fact about the day rather than about where
		// the walk happened to begin.
		const joined = [distinct[0]];
		const waiting = distinct.slice(1);
		const joins = [];
		while (waiting.length > 0) {
			let nearestIndex = 0;
			let nearestGap = Infinity;
			waiting.forEach((place, index) => {
				joined.forEach(other => {
					const gap = haversineMeters(place.coords, other.coords) / touchingDistancePx(place.type, other.type);
					if (gap < nearestGap) {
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
	function collectCollapsePoints(markers) {
		const collected = new Map();
		(Array.isArray(markers) ? markers : []).forEach(marker => {
			const type = marker?.config?.markerIcon?.type;
			const coords = marker?.config?.coords;
			const isHeldBack = marker?.config?.markerIcon?.data?.collapsedOnly === true;
			if (COLLAPSIBLE_TYPES.has(type) && isFinitePair(coords) && !isHeldBack) {
				collected.set(String(marker.id), {
					coords,
					type
				});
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
	function collectCollapsePins(markers) {
		const collected = new Set();
		(Array.isArray(markers) ? markers : []).forEach(marker => {
			if (COLLAPSE_PIN_TYPES.has(marker?.config?.markerIcon?.type)) {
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
	function collectCollapseAvatars(markers) {
		const collected = new Map();
		(Array.isArray(markers) ? markers : []).forEach(marker => {
			const coords = marker?.config?.coords;
			if (marker?.config?.markerIcon?.type === MarkerType.EMPLOYEE_AVATAR && isFinitePair(coords)) {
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
	function avatarTouchingScale(avatar, distinct) {
		return Math.min(...distinct.map(place => {
			const ground = haversineMeters(avatar, place.coords);
			const northward = EARTH_RADIUS_METRES * ((place.coords[0] - avatar[0]) * Math.PI / 180);
			const reach = AVATAR_DISC_RADIUS_PX + MARKER_BOX_PX[place.type] / 2;
			const span = reach ** 2 - AVATAR_DISC_RISE_PX ** 2;
			const rise = AVATAR_DISC_RISE_PX * northward;
			return (Math.sqrt(rise ** 2 + ground ** 2 * span) - rise) / span;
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
	function collapseThreshold(places, avatars = []) {
		const touchingScale = touchingScaleMetresPerPixel(places);
		if (touchingScale === null) {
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
		const avatarScale = (Array.isArray(avatars) ? avatars : []).filter(avatar => isFinitePair(avatar)).reduce((farthest, avatar) => Math.max(farthest, avatarTouchingScale(avatar, distinct)), 0);
		return {
			metresPerPixel: Math.max(touchingScale, avatarScale),
			latitude: distinct[0].coords[0]
		};
	}

	/**
	 * @param {number} zoom
	 * @param {?{metresPerPixel: number, latitude: number}} threshold see collapseThreshold
	 * @returns {boolean}
	 */
	function shouldCollapseAt(zoom, threshold) {
		return threshold !== null && metresPerPixel(zoom, threshold.latitude) > threshold.metresPerPixel;
	}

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
	const USER_CAMERA_COMMANDS = new Set([location_core.CheckinMapCommandType.ZOOM_IN, location_core.CheckinMapCommandType.ZOOM_OUT, location_core.CheckinMapCommandType.FIT_TO_LAYERS]);

	// The hold choreography by the names the host sends it over the bridge (CommandType of layout/ui/map in
	// mobile). The page ships apart from location.core and may run with a core that predates these commands:
	// its enum has no keys for them then, and a missed MARKERS_DROP would leave the day hidden until the
	// hold's own fallback. The core's name is followed whenever it has one.
	const HOLD_COMMAND_WIRE_NAMES = {
		INTRO_REVEAL: 'introReveal',
		MARKERS_HOLD: 'markersHold',
		MARKERS_DROP: 'markersDrop'
	};
	const holdCommandName = key => location_core.CheckinMapCommandType[key] ?? HOLD_COMMAND_WIRE_NAMES[key];

	/**
	 * Where the touches sit and how widely they are spread. A drag moves the centre; a pinch changes the
	 * spread while the centre may not move at all. Together they cover every gesture that moves the camera,
	 * and a single still finger answers neither. The count comes along because both readings are averages
	 * over the touches that are down: comparing two of them taken over a different number of fingers
	 * measures the change of the hand and not a move of the map.
	 * @returns {?{x: Number, y: Number, spread: Number, count: Number}}
	 */
	const getTouchGeometry = touches => {
		const points = Array.from(touches ?? []);
		if (points.length === 0) {
			return null;
		}
		const x = points.reduce((sum, point) => sum + point.clientX, 0) / points.length;
		const y = points.reduce((sum, point) => sum + point.clientY, 0) / points.length;
		const spread = points.reduce((sum, point) => sum + Math.hypot(point.clientX - x, point.clientY - y), 0) / points.length;
		return {
			x,
			y,
			spread,
			count: points.length
		};
	};

	// Every marker the route puts on the map. They stand at its two extremes and all along it, so the box
	// they span together is a good enough stand-in for how much of the screen the route takes. The heading
	// arrows cannot be among them however the list grows: they are a symbol layer of the engine and not dom
	// nodes at all, so they can no longer end up deciding their own visibility.
	const ROUTE_MARKER_SELECTOR = ['.ci-start-dot-marker', '.ci-finish-marker', '.ci-avatar-marker', '.ci-route-end-marker', '.ci-num-pin-marker', '.ci-auto-dot-marker', '.ci-stack-marker'].join(', ');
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
	class CheckInMap {
		#touchAnchor = null;
		#lastGestureReportAt = 0;
		constructor() {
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
		#subscribeToManualMove() {
			const container = document.querySelector(MAP_CONTAINER_SELECTOR);
			if (!container) {
				return;
			}
			const options = {
				capture: true,
				passive: true
			};
			container.addEventListener('touchstart', this.#onTouchStart, options);
			container.addEventListener('touchmove', this.#onTouchMove, options);
			container.addEventListener('wheel', this.#onWheel, options);
		}

		// Every gesture starts here, a second finger landing mid-drag included: the anchor is rebuilt from
		// the touches that are down now, so a pinch is measured from where it began rather than from where
		// the first finger landed.
		#onTouchStart = event => {
			this.#touchAnchor = getTouchGeometry(event.touches);
		};
		#onTouchMove = event => {
			const anchor = this.#touchAnchor;
			const current = getTouchGeometry(event.touches);
			if (!anchor || !current) {
				return;
			}

			// A finger lifted out of a pinch takes the centre halfway to the finger that stays and drops the
			// spread to zero - a jump well past the slop, with the map never touched. touchstart covers the
			// opposite direction; this covers the lift, and the gesture goes on being measured from where the
			// hand now is.
			if (current.count !== anchor.count) {
				this.#touchAnchor = current;
				return;
			}
			const hasMoved = Math.hypot(current.x - anchor.x, current.y - anchor.y) > MANUAL_MOVE_SLOP_PX || Math.abs(current.spread - anchor.spread) > MANUAL_MOVE_SLOP_PX;
			if (hasMoved) {
				this.#reportGesture();
			}
		};
		#onWheel = () => {
			this.#reportGesture();
		};

		// A gesture goes on raising events for as long as the hand is on the glass, and the host learns nothing
		// from the frames that follow the first one.
		#reportGesture() {
			const now = Date.now();
			if (now - this.#lastGestureReportAt < GESTURE_REPORT_WINDOW_MS) {
				return;
			}
			this.#lastGestureReportAt = now;
			this.#reportManualMove();
		}
		#reportManualMove() {
			// eslint-disable-next-line no-undef
			BXNativeBridge?.sendEvent(location_core.CheckInMapEventType.MAP_MOVED_BY_USER, {});
		}

		/**
		 * The host may open the page under an intro cover it plays natively over the map (see
		 * intro-overlay). The hold starts here, before INIT_MAP arrives, so no marker of the first render
		 * is ever seen standing - they all arrive with the drop.
		 */
		startIntroHoldWhenRequested() {
			const container = document.querySelector(MAP_CONTAINER_SELECTOR);
			// Clusters are the engine's to create and recreate; the showcase learns of them from the DOM.
			this.clusterShowcase.observe(container);
			if (!container || !isIntroHoldRequested(window.location.search)) {
				return;
			}
			this.introHold = startIntroHold({
				container,
				mode: INTRO_REVEAL_MODE.SCATTER,
				onReveal: () => {
					this.introHold = null;
					if (this.mapService) {
						this.setPageBackground();
					}
				}
			});
		}
		trackCollapsePoints(markers) {
			collectCollapsePoints(markers).forEach((place, id) => this.collapsePointsById.set(id, place));
			collectCollapsePins(markers).forEach(id => this.collapsePinIds.add(id));
			// An id re-sent as another marker is no avatar any more.
			const avatars = collectCollapseAvatars(markers);
			(Array.isArray(markers) ? markers : []).forEach(marker => {
				const id = String(marker?.id);
				if (!avatars.has(id)) {
					this.collapseAvatarsById.delete(id);
				}
			});
			avatars.forEach((coords, id) => this.collapseAvatarsById.set(id, coords));
			this.refreshCollapseThreshold();
			this.refreshZoomState();
		}
		refreshCollapseThreshold() {
			this.collapseThreshold = collapseThreshold([...this.collapsePointsById.values()], [...this.collapseAvatarsById.values()]);
		}

		/**
		 * Collapsing is a trade, so a day with no marker to be handed to is never collapsed (see
		 * applyZoomState).
		 * @param {number} zoom
		 * @returns {boolean}
		 */
		isCollapsedAt(zoom) {
			return this.collapsePinIds.size > 0 && shouldCollapseAt(zoom, this.collapseThreshold);
		}

		// In the course of a zoom only the collapse is judged, at its latest frame: the rest waits for the end.
		refreshZoomState() {
			if (Number.isFinite(this.frameZoom)) {
				this.applyCollapseFrame(this.frameZoom);
				return;
			}
			if (Number.isFinite(this.lastZoom)) {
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
		init(props) {
			const hasHostCenter = this.isValidCenter(props?.mapCenter);
			const mapCenter = hasHostCenter ? props.mapCenter : this.getDefaultMapCenter();
			if (!this.isValidCenter(mapCenter)) {
				console.error('INIT_MAP carries no map center and the page has no default point');
				return;
			}
			const preparedProps = {
				...this.getPreparedProps(props),
				mapCenter
			};

			// A previous map would otherwise stay alive in the same container, and the MapLibre engine keeps
			// its tile protocol in a global registry - it has to release it before the new map registers one.
			// The reference goes whatever the engine does on the way out, so a destroy that throws leaves the
			// next INIT_MAP a clean slate instead of a service half torn down.
			try {
				this.mapService?.destroy();
			} finally {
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
			mapService.onZoomChanged = zoom => {
				this.applyZoomState(zoom);
				this.notifyCameraChanged(zoom);
			};

			// Optional: an engine that reports no frames leaves the collapse to the end of the zoom.
			mapService.onZoomFrame = zoom => this.applyCollapseFrame(zoom);

			// The end of a turn or a tilt picks the arrows again and does nothing else: the zoom is as it was, so
			// there are no points to collapse and nothing to report to the host, which regroups by the zoom. On a
			// tilted camera the pass picks them without the crossing rule, the stretch rule and the overlap of arrows,
			// which the engine answers nothing for while the map is tilted (see findPlaceableHeadings).
			mapService.onBearingOrPitchChanged = () => {
				this.applyHeadingState();
			};
			mapService.init(preparedProps);
			if (!this.introHold) {
				this.setPageBackground();
			}
			// INIT itself may carry the first markers of the new map. What the previous one had was let go of
			// before this one was built (see forgetPreviousMap).
			this.trackCollapsePoints(props?.markers);
		}
		setPageBackground() {
			const container = document.querySelector(MAP_CONTAINER_SELECTOR);
			if (!container) {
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
		forgetPreviousMap() {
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
		createMapService() {
			const sourceParams = BX.message('LOCATION_MOBILE_SOURCE_PARAMS') || {};
			return location_source.Factory.create(BX.message('LOCATION_MOBILE_SOURCE_CODE'), BX.message('LOCATION_MOBILE_LANGUAGE_ID'), BX.message('LOCATION_MOBILE_SOURCE_LANGUAGE_ID'), {
				...sourceParams,
				mapEngine: BX.message('LOCATION_MOBILE_MAP_ENGINE') || 'leaflet'
			}).checkinMap;
		}
		getDefaultMapCenter() {
			// The whole page bootstrap is read this way here (see createMapService): main.core is not in the
			// extension's rel, and pulling it in for one more message would change what the bundle carries.
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx, @bitrix24/bitrix24-rules/no-bx-message
			const defaultPoint = BX.message('LOCATION_MOBILE_DEFAULT_LOCATION_POINT');
			if (!defaultPoint) {
				return null;
			}
			try {
				const {
					latitude,
					longitude
				} = JSON.parse(defaultPoint);
				return [latitude, longitude];
			} catch (error) {
				// A point that cannot be read is no point at all: answered as a page that carries none, so a
				// broken bootstrap value is not thrown out of the command the way a missing center used to be.
				console.error('Failed to read the default location point:', error);
				return null;
			}
		}
		isValidCenter(center) {
			return Array.isArray(center) && center.length === 2 && center.every(coordinate => Number.isFinite(coordinate));
		}

		/**
		 * The camera is being put on coordinates the host actually has, so whatever the map was built on is
		 * no longer what it shows. Only a framing that carries coordinates gets here: a zoom changes the
		 * scale and leaves the camera where it is, and FIT_TO_LAYERS frames what is already drawn - which
		 * every path puts on the map together with the framing that carries its coordinates. So a day with
		 * nothing on it keeps the map hidden instead of showing the region point it was built on.
		 */
		revealMap() {
			this.setStandInCenter(false);
		}
		setStandInCenter(isOn) {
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
		applyTrembleSlots() {
			const container = document.querySelector(MAP_CONTAINER_SELECTOR);
			if (!container) {
				return;
			}
			const count = container.querySelectorAll(TREMBLE_MARKER_SELECTOR).length;
			if (count === 0) {
				this.clearTrembleSlots();
				return;
			}
			container.style.setProperty(TREMBLE_SLOT_PROPERTY, `${CI_TREMBLE_CYCLE_S / count}s`);
		}

		// Back to the width the stylesheet falls back to, for a queue with nobody left to divide it between.
		clearTrembleSlots() {
			document.querySelector(MAP_CONTAINER_SELECTOR)?.style.removeProperty(TREMBLE_SLOT_PROPERTY);
		}

		/**
		 * Tells the host where the camera ended up, once it stops moving. The host regroups the open
		 * route's stacks against this zoom - the page cannot, grouping is a render-time decision it does
		 * not own.
		 */
		notifyCameraChanged(zoom) {
			clearTimeout(this.cameraEventTimer);
			this.cameraEventTimer = setTimeout(() => {
				try {
					BXNativeBridge?.sendEvent(CAMERA_CHANGED_EVENT, {
						zoom
					});
				} catch {
					// a bridge that is gone has nobody left to regroup for
				}
			}, CAMERA_CHANGED_DEBOUNCE_MS);
		}

		/**
		 * Keeps the heading arrows down while the route is still being delivered (markers and layers
		 * arriving, the camera fitting): every burst of traffic restarts the quiet-time clock, and only
		 * when it runs out are the arrows judged and shown against the settled screen.
		 */
		holdHeadingsWhileSettling() {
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
		settleAfterMarkers() {
			if (this.headingsSettling) {
				this.holdHeadingsWhileSettling();
				return;
			}
			this.restartSettleClock();
		}
		restartSettleClock() {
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
		applyZoomState(zoom) {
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
		applyCollapseFrame(zoom) {
			this.frameZoom = zoom;
			const isCollapsed = this.isCollapsedAt(zoom);
			if (isCollapsed === this.routePointsCollapsed) {
				return;
			}
			this.toggleContainerClass(ZOOM_COLLAPSED_CLASS, isCollapsed);
			this.routePointsCollapsed = isCollapsed;
			this.mapService?.setRouteLinesCollapsed?.(isCollapsed);
			if (isCollapsed) {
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
		applyHeadingState() {
			const container = document.querySelector(MAP_CONTAINER_SELECTOR);
			if (!container) {
				return;
			}
			const markers = [...container.querySelectorAll(ROUTE_MARKER_SELECTOR)];
			const routeFits = doesRouteFitView(container.getBoundingClientRect(),
			// Only the markers that are actually drawn. One taken off by a stylesheet measures 0x0 at the
			// page origin, and taken into the span it stretches the day up to the top-left corner: a day
			// that fits the frame would report that it does not, and get arrows it does not need. A day that
			// comes home carries such a marker by design - the finish disc held back for the collapse
			// (ci-marker--collapsed-only) - and it stands on a figure of the route anyway, so it says
			// nothing about the room the day takes that the group under it has not said already. `visibility: hidden` is a different matter and
			// keeps its box: the intro hold uses it, and a route held under the cover has the size it will
			// have when the cover lifts.
			markers.map(element => element.getBoundingClientRect()).filter(rect => rect.width > 0 || rect.height > 0));

			// Three ways an arrow says nothing worth saying, and all three take the layer down whole instead
			// of picking through it: the day fits the frame, the zoom has taken the route's points off, or the
			// route is still being delivered and there is no settled screen to judge a candidate against.
			if (routeFits || this.routePointsCollapsed || this.headingsSettling) {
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
			const candidates = layerIds.flatMap(layerId => {
				const placeable = this.findPlaceableHeadings(layerId);
				return this.projectHeadingCandidates(layerId).filter(candidate => placeable === null || placeable.has(candidate.order)).map(candidate => ({
					...candidate,
					outline: placeable?.get(candidate.order)
				}));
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
		findPlaceableHeadings(layerId) {
			const scene = this.mapService?.projectHeadingScene?.(layerId);
			if (!scene) {
				return null;
			}
			const clear = findClearHeadings(scene.arrows, scene.lines);
			const within = findHeadingsWithinStretch(scene.arrows, scene.lines);
			return new Map(scene.arrows.filter(arrow => clear.has(arrow?.order) && within.has(arrow?.order)).map(arrow => [arrow.order, arrow.outline]));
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
		projectHeadingCandidates(layerId) {
			return (this.mapService?.projectLayerPoints?.(layerId) ?? []).map(point => ({
				order: point.order,
				rect: {
					left: point.x,
					right: point.x,
					top: point.y,
					bottom: point.y
				}
			}));
		}
		toggleContainerClass(className, isOn) {
			const container = document.querySelector(MAP_CONTAINER_SELECTOR);
			if (!container) {
				return;
			}

			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-classlist
			container.classList.toggle(className, isOn);
		}
		getPreparedProps(props = {}) {
			const preparedProps = {
				...props,
				containerId: MAP_CONTAINER_SELECTOR
			};
			if (Array.isArray(preparedProps.markers)) {
				preparedProps.markers = this.prepareMarkers(preparedProps.markers);
			}
			return preparedProps;
		}
		subscribeToEvents() {
			BXNativeBridge?.onReceiveEvent(this.onReceiveEvent);
		}
		onReceiveEvent = event => {
			const {
				eventType,
				data = {}
			} = event;
			// The reveal is about the page's own classes, not the map service - it must land even if the
			// engine never came up, or the day would sit hidden behind the hold until its fallback.
			if (eventType === holdCommandName('INTRO_REVEAL')) {
				this.introHold?.reveal();
				return;
			}

			// The route-appear choreography: hold what is about to be added, drop it all at once. Handled
			// before the service guard for the same reason INTRO_REVEAL is - these are about the page's own
			// classes, not the engine.
			if (eventType === holdCommandName('MARKERS_HOLD')) {
				const container = document.querySelector(MAP_CONTAINER_SELECTOR);
				if (container) {
					// A hold on top of a hold: the previous one lets go first, or it would go on holding
					// the whole set back - a hold is counted against the container, and a stale one is
					// released by nothing but its own fallback, twelve seconds on (see startIntroHold).
					// DROP, not the intro's scatter: these points land on a line that grows through them.
					this.routeHold?.reveal();
					this.routeHold = startIntroHold({
						container,
						mode: INTRO_REVEAL_MODE.DROP
					});
				}
				return;
			}
			if (eventType === holdCommandName('MARKERS_DROP')) {
				this.routeHold?.reveal();
				this.routeHold = null;
				return;
			}
			if (!this.mapService && eventType !== location_core.CheckinMapCommandType.INIT_MAP) {
				console.error('Map service is not initialized. Call INIT_MAP first.');
				return;
			}
			if (USER_CAMERA_COMMANDS.has(eventType)) {
				this.#reportManualMove();
			}
			switch (eventType) {
				case location_core.CheckinMapCommandType.INIT_MAP:
					this.init(data);
					break;
				case location_core.CheckinMapCommandType.ADD_MARKERS:
					{
						const preparedData = this.getPreparedProps({
							markers: data.markers
						});
						this.mapService.addMarkers(preparedData.markers);
						this.trackCollapsePoints(data.markers);
						this.settleAfterMarkers();
						break;
					}
				case location_core.CheckinMapCommandType.REMOVE_MARKERS:
					this.mapService.removeMarkers(data.ids);
					(Array.isArray(data.ids) ? data.ids : []).forEach(id => {
						this.collapsePointsById.delete(String(id));
						this.collapsePinIds.delete(String(id));
						this.collapseAvatarsById.delete(String(id));
					});
					this.refreshCollapseThreshold();
					this.refreshZoomState();
					break;
				case location_core.CheckinMapCommandType.CLEAR_MARKERS:
					this.mapService.clearMarkers();
					this.collapsePointsById.clear();
					this.collapsePinIds.clear();
					this.collapseAvatarsById.clear();
					this.refreshCollapseThreshold();
					this.refreshZoomState();
					break;
				case location_core.CheckinMapCommandType.ADD_LAYERS:
					this.mapService.addLayers(data.layers);
					// A collapsible layer that arrives on a collapsed day is born hidden, with any engine.
					this.mapService?.setRouteLinesCollapsed?.(this.routePointsCollapsed);
					this.holdHeadingsWhileSettling();
					break;
				case location_core.CheckinMapCommandType.REMOVE_LAYERS:
					this.mapService.removeLayers(data.ids);
					break;
				case location_core.CheckinMapCommandType.CLEAR_LAYERS:
					this.mapService.clearLayers();
					break;
				case location_core.CheckinMapCommandType.FIT_BOUNDS:
					{
						// The map the user is about to see stands on the stand-in centre, so the framing that
						// brings it to the real coordinates would otherwise be flown as a trip from there.
						const options = this.standsOnStandInCenter ? {
							...data.options,
							duration: 0
						} : data.options;
						if (Array.isArray(data.bounds) && data.bounds.length > 0) {
							this.revealMap();
						}
						this.mapService.fitBounds(data.bounds, options);
						break;
					}
				case location_core.CheckinMapCommandType.SET_ZOOM:
					this.mapService.setZoom(data.zoom);
					break;
				case location_core.CheckinMapCommandType.ZOOM_IN:
					this.mapService.zoomIn();
					break;
				case location_core.CheckinMapCommandType.ZOOM_OUT:
					this.mapService.zoomOut();
					break;
				case location_core.CheckinMapCommandType.FIT_TO_LAYERS:
					this.mapService.fitToLayers(data.maxZoom);
					break;
				case location_core.CheckinMapCommandType.ENABLE_CLUSTERING:
					{
						const isRouteMode = data.options?.mode === 'route';
						this.mapService.enableClustering({
							...data.options,
							clusterIconFactory: isRouteMode ? (markerConfigs, animated) => ClusterIconFactory.createRouteIcon(markerConfigs, animated) : (markerConfigs, animated) => ClusterIconFactory.createIcon(markerConfigs, animated)
						});
						break;
					}
				case location_core.CheckinMapCommandType.DISABLE_CLUSTERING:
					this.mapService.disableClustering();
					break;
				case location_core.CheckinMapCommandType.UPDATE_CLUSTER_ICON:
					{
						const markerConfigs = data.markerIds.map(id => this.mapService.getMarkerConfig(id));
						let iconConfig = ClusterIconFactory.createIcon(markerConfigs, false);
						if (data.loading) {
							iconConfig = MarkerIconFactory.wrapWithLoader(iconConfig);
						}
						this.mapService.setClusterIcon(data.markerIds, iconConfig);
						break;
					}
				case location_core.CheckinMapCommandType.UPDATE_SETTINGS:
					this.mapService.updateSettings(data);
					break;
				case location_core.CheckinMapCommandType.SET_GRAYSCALE:
					this.mapService.setGrayscale(data.enabled);
					break;
				default:
					console.warn('Unknown command type:', eventType);
			}
		};

		/**
		 * Process marker config: convert type-based config to full icon config
		 */
		processMarkerConfig(config) {
			const markerIcon = this.prepareIconConfig(config?.markerIcon);
			const preparedConfig = {
				...config,
				markerIcon
			};
			if (!markerIcon) {
				return preparedConfig;
			}
			const {
				type,
				data
			} = markerIcon;
			if (type) {
				const iconData = data || {};
				const iconConfig = MarkerIconFactory.createIconByType(type, iconData);
				if (iconConfig) {
					return {
						...preparedConfig,
						avatarUrl: preparedConfig.avatarUrl ?? data?.avatarUrl ?? null,
						name: preparedConfig.name ?? data?.name ?? null,
						id: preparedConfig.id ?? data?.id ?? null,
						markerType: type,
						// Key and icon come from the same data, so the two cannot drift apart.
						markerIcon: {
							...iconConfig,
							iconKey: buildIconKey(type, iconData)
						}
					};
				}
				console.error('Failed to create icon config for type:', type);
			}
			return preparedConfig;
		}

		/**
		 * Process multiple markers
		 */
		processMarkers(markers) {
			if (!Array.isArray(markers)) {
				return markers;
			}
			return markers.map(marker => ({
				id: marker.id,
				config: this.processMarkerConfig(marker.config)
			}));
		}
		prepareMarkers(markers) {
			if (!Array.isArray(markers)) {
				return markers;
			}
			return markers.map(marker => ({
				...marker,
				config: this.processMarkerConfig(marker.config)
			}));
		}
		prepareIconConfig(markerIcon) {
			if (!markerIcon) {
				return markerIcon;
			}

			// iconKey is not part of the host contract: the engine reads it as "the same icon, leave the
			// node alone", and only this class knows what an icon was built from.
			const {
				iconKey,
				...hostIcon
			} = markerIcon;

			// If icon has a type, we'll generate html via MarkerIconFactory
			// So we should remove the html property to avoid confusion
			if (hostIcon.type) {
				const {
					html,
					...restIcon
				} = hostIcon;
				return restIcon;
			}

			// If no type specified, keep the icon as is (including html)
			return hostIcon;
		}
	}

	exports.CI_MARKER_SIZE = CI_MARKER_SIZE;
	exports.CI_OFFICE_PIN = CI_OFFICE_PIN;
	exports.CI_TREMBLE_CYCLE_S = CI_TREMBLE_CYCLE_S;
	exports.CLUSTER_MAX_SHOWCASE_MEMBERS = CLUSTER_MAX_SHOWCASE_MEMBERS;
	exports.CheckInMap = CheckInMap;
	exports.ClusterIconFactory = ClusterIconFactory;
	exports.MarkerIconFactory = MarkerIconFactory;
	exports.MarkerType = MarkerType;
	exports.OFFICE_PLATE_MAX_FACES = OFFICE_PLATE_MAX_FACES;
	exports.PLATE_MIN_ZOOM = PLATE_MIN_ZOOM;
	exports.buildIconKey = buildIconKey;
	exports.doesRouteFitView = doesRouteFitView;
	exports.findClearHeadings = findClearHeadings;
	exports.findHeadingsWithinStretch = findHeadingsWithinStretch;
	exports.selectHeadingArrows = selectHeadingArrows;

})(this.BX.Location.CheckIn = this.BX.Location.CheckIn || {}, BX.Location.Source, BX.Location.Core, BX.UI);
//# sourceMappingURL=check-in-map.bundle.js.map
