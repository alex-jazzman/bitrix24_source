// One ring around every marker that stands on the route: 4px wide and OUTSIDE the shape it rings.
// Measured off the designer's file, where the check-in dot, the dot cluster and the employee pin all
// carry the same one - so every box below is its own fill plus twice this. In the light theme the ring
// is white and in the dark one near-black (--ci-kant), which is what lets a blue dot read against a
// blue line.
export const CI_KANT = 4;

// The check-in dot - one check-in on the path, and the size of every kind of them. No ordinal number:
// what used to stand here instead - a numbered bubble on a tail - was never in the design file.
export const CI_DOT_FILL = 14;

// An AUTOMATIC check-in is the same dot with its middle punched out: the design tells it from a manual
// one by that hole and by nothing else - same box, same ring, same blue. The hole wears the marker kant
// colour, so it reads as a hole rather than as a second fill: near-black over a darkened map, white over
// a light one. That leaves the blue as a ring of (14 - 8) / 2 = 3.
export const CI_DOT_AUTO_HOLE = 8;

// The dot cluster - the check-ins a zoom cannot keep apart, drawn as one dot with their count inside.
// Same ring, a bigger fill, so the two read as one family at a glance.
export const CI_DOT_CLUSTER_FILL = 24;

// The two ENDS of the day. Bigger than a dot cluster, which used to be their size: they carry a glyph and
// they are what a reader looks for first. The ladder the map now reads as, smallest to largest - a
// check-in 22 across, a cluster of them 32, an endpoint 40, the employee 64. The glyph inside follows for
// free: ENDPOINT_VIEW_BOX maps its canvas onto the fill, whatever the fill happens to be.
export const CI_ENDPOINT_FILL = 32;

const DOT_BOX = CI_DOT_FILL + (CI_KANT * 2);
const DOT_CLUSTER_BOX = CI_DOT_CLUSTER_FILL + (CI_KANT * 2);
const ENDPOINT_BOX = CI_ENDPOINT_FILL + (CI_KANT * 2);

// Employee pin: a 56 disc, drawn out into a point 8px below it when the employee is selected, plus the
// 4px ring around it.
//
// Its height counts the ring ABOVE the shape and not the ring below, which looks like an oddity and is
// not: the anchor has to be the point's tip, because the check-in's own dot is drawn on that coordinate
// and the pin covers it. Keeping the tip on the box's bottom edge makes the anchor the plain "bottom"
// of the box, which is a case the engine recognises and positions itself; a tip 4px short of the edge
// falls through to a hand-rolled offset path instead, and that path put the pin a tail's length above
// its dot. The 4px of ring below the tip simply overflows the box - the marker keeps overflow visible.
const PIN_BOX = 56 + (CI_KANT * 2);
const PIN_SHAPE_HEIGHT = 64 + CI_KANT;

// How far a SELECTED pin stands off its coordinate. The check-in's own dot is drawn there, and the pin
// is not supposed to swallow it: it hovers over it instead, so both read - the dot is the place, the pin
// is who is there. One dot radius (7 of fill plus its 4 of ring) puts the point's tip exactly on the
// dot's outer edge: touching, not covering. Only the selected pin lifts - an unselected one has no dot
// under it and keeps standing on its own point.
export const PIN_LIFT = (CI_DOT_FILL / 2) + CI_KANT;

export const CI_OFFICE_PIN = Object.freeze({ DISC: 56, KANT: 4, PHOTO: 48, TAIL: 8, GLOW: 88 });

const OFFICE_PIN_BOX = CI_OFFICE_PIN.DISC + (CI_OFFICE_PIN.KANT * 2);
const OFFICE_PIN_HEIGHT = CI_OFFICE_PIN.DISC + CI_OFFICE_PIN.KANT;
const OFFICE_PIN_ACTIVE_HEIGHT = OFFICE_PIN_HEIGHT + CI_OFFICE_PIN.TAIL;

export const CI_MARKER_SIZE = Object.freeze({
	// One box for both, and one ring: a manual check-in and an automatic one differ only by the hole
	// punched in the automatic one (CI_DOT_AUTO_HOLE), which costs no room.
	NUM_PIN: { iconSize: [DOT_BOX, DOT_BOX], iconAnchor: [DOT_BOX / 2, DOT_BOX / 2] },
	AUTO_DOT: { iconSize: [DOT_BOX, DOT_BOX], iconAnchor: [DOT_BOX / 2, DOT_BOX / 2] },
	DOT_CLUSTER: {
		iconSize: [DOT_CLUSTER_BOX, DOT_CLUSTER_BOX],
		iconAnchor: [DOT_CLUSTER_BOX / 2, DOT_CLUSTER_BOX / 2],
	},
	// Route endpoints carry a glyph and are what a reader looks for first, so they are the biggest of the
	// dot family - see CI_ENDPOINT_FILL, and the same 4px ring as everything else on the route. They were
	// the last markers still carrying a 2px ring drawn INSIDE their disc.
	START_POINT: { iconSize: [ENDPOINT_BOX, ENDPOINT_BOX], iconAnchor: [ENDPOINT_BOX / 2, ENDPOINT_BOX / 2] },
	FINISH_POINT: { iconSize: [ENDPOINT_BOX, ENDPOINT_BOX], iconAnchor: [ENDPOINT_BOX / 2, ENDPOINT_BOX / 2] },
	// Unselected: the disc stands on its point, so the box ends where the disc does.
	EMPLOYEE_AVATAR: { iconSize: [PIN_BOX, 56 + CI_KANT], iconAnchor: [PIN_BOX / 2, 56 + CI_KANT] },
	// Selected: the same pin plus its 8px point, lifted clear of the dot underneath. The anchor stays the
	// plain bottom of the box - a case the engine positions itself - and the lift is spent on box height
	// rather than on an offset, which is what keeps it there. See PIN_LIFT.
	EMPLOYEE_AVATAR_SELECTED: {
		iconSize: [PIN_BOX, PIN_SHAPE_HEIGHT + PIN_LIFT],
		iconAnchor: [PIN_BOX / 2, PIN_SHAPE_HEIGHT + PIN_LIFT],
	},
	// The heading arrow has no entry: it is no marker. The map draws it itself, as one symbol layer
	// turned by the bearing of each candidate (marker-icon-factory HEADING_PATH is the drawing, the
	// maplibre service rasterises it), so there is no dom box for the engine to be told the size of.
	// The dot the route's line ends on is the same dot as every other check-in on the path: it is
	// one, and the pin standing over it does not change what it is.
	ROUTE_END: { iconSize: [DOT_BOX, DOT_BOX], iconAnchor: [DOT_BOX / 2, DOT_BOX / 2] },
	OFFICE: {
		iconSize: [OFFICE_PIN_BOX, OFFICE_PIN_HEIGHT],
		iconAnchor: [OFFICE_PIN_BOX / 2, OFFICE_PIN_HEIGHT],
	},
	OFFICE_ACTIVE: {
		iconSize: [OFFICE_PIN_BOX, OFFICE_PIN_ACTIVE_HEIGHT],
		iconAnchor: [OFFICE_PIN_BOX / 2, OFFICE_PIN_ACTIVE_HEIGHT],
	},
	// FINISH_GROUP has no entry: several people in one spot are drawn by the employee cluster's own disc
	// (cluster-icon-factory), which states its size itself because it is shared with markers the design
	// has not redrawn. It used to reserve 85 for a second layout of the same idea.
});

// xN stack counter appears from this zoom in; below it check-in-map.js hangs the `ci-zoom-far` class and the
// counter is hidden by CSS. It used to be mirrored across the bundle boundary as the minzoom of the maplibre
// direction-arrow layer, so that the arrows and the counter revealed together; the heading arrow that draws
// direction now has no zoom floor at all - it is wanted precisely at the overview scale - so this number is
// this bundle's alone again.
export const CI_XN_ZOOM_THRESHOLD = 15;

export const PLATE_MIN_ZOOM = 13;

export const CI_OFFICE_PLATE = Object.freeze({
	DROP_GAP: 6,
	TITLE_LINE_HEIGHT: 16,
	FACES_LINE_HEIGHT: 26,
});

export const CI_AVATAR_STACK = Object.freeze({
	FACE_SIZE: 22,
	OUTLINE: 2,
	OVERLAP: 9,
});

// Staleness grey for this bundle: the light-theme value of the `base3` token. The CSS mirror
// `--ci-grey` in css/check-in-map.css is overwritten at init with the token resolved for the current
// theme (the host sends it - see the map service's applyThemeColors), so this const is only the
// light fallback; in the dark theme the CSS grey is a shade lighter than this literal. Making the JS
// copies theme-aware needs the same channel and has not been done yet. The osm bundle used to hold a third
// copy for the colour of a stale direction arrow; it went with the arrow, so the pair here is all of it.
// Team-view route lines are not grey: they fade via alpha (stafftrackmobile route-line-freshness).
export const CI_GREY = '#909090';

// Background colours of empty avatars drawn on the map. Mirror of the app-wide palette
// (mobile layout/ui/user/empty-avatar COLORS): the same employee keeps one colour on the map and in
// every list of the app, so the copies must stay identical - guarded by the stafftrackmobile test
// employee-palette-sync.test.js. This is not the team route palette of check-in v3 (stafftrackmobile
// employee-palette.js): that one colours route lines and their discs, and its first slots differ on purpose.
export const EMPTY_AVATAR_PALETTE = Object.freeze([
	'#df532d',
	'#64a513',
	'#4ba984',
	'#4ba5c3',
	'#3e99ce',
	'#8474c8',
	'#1eb4aa',
	'#f76187',
	'#58cc47',
	'#ab7761',
	'#29619b',
	'#728f7a',
	'#ba9c7b',
	'#e8a441',
	'#556574',
	'#909090',
	'#5e5f5e',
]);

// The command view's shiver cycle, in seconds, mirrored from .ci-avatar--tremble in check-in-map.css
// (a stylesheet cannot read exports, so the two are kept in step by hand). The page needs it because
// it is what the per-pin delays are carved out of: the pins divide ONE cycle between them, so the
// delay of a pin depends on how many pins are sharing the cycle, which only the page sees
// (check-in-map applyTrembleSlots). Fixing the interval at 2s instead - the shape this replaced -
// silently breaks the round-robin past three pins: at four the delay reaches the length of the cycle
// and wraps onto zero, and the fourth pin shakes together with the first.
export const CI_TREMBLE_CYCLE_S = 6;
