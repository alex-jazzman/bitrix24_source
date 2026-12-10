import { getEmployeePhoto, getOfficePhoto } from './avatar-helper';
import { MarkerType } from './marker-type';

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

const CLUSTER_LAYOUTS = [
	null, // 0 - a cluster of nothing is never built
	// 1 - no export: the design draws a lone employee as a person pin, not as a disc. Kept so a
	// single-member cluster (a transient state while the engine regroups) still renders something.
	{ aperture: 36, slots: [{ left: 22.5, top: 22.5 }] },
	{ // 2 - SW then NE, so the NE photo covers the seam
		aperture: 36,
		slots: [
			{ left: 12, top: 33 },
			{ left: 33, top: 12 },
		],
	},
	{ // 3 - triangle: apex painted between the two feet
		aperture: 30,
		slots: [
			{ left: 12, top: 36 },
			{ left: 25.5, top: 12 },
			{ left: 39, top: 36 },
		],
	},
	{ // 4 - diamond, clockwise from the left point, bottom last
		aperture: 30,
		slots: [
			{ left: 10, top: 25.5 },
			{ left: 25.5, top: 10 },
			{ left: 41, top: 25.5 },
			{ left: 25.5, top: 41 },
		],
	},
	{ // 5 - pentagon, bottom last
		aperture: 28,
		slots: [
			{ left: 10, top: 30 },
			{ left: 17, top: 10 },
			{ left: 36, top: 10 },
			{ left: 43, top: 30 },
			{ left: 26.5, top: 43 },
		],
	},
	{ // 6 - hexagon standing on a point, bottom point last
		aperture: 24,
		slots: [
			{ left: 8, top: 39.5 },
			{ left: 8, top: 17.5 },
			{ left: 28.5, top: 6.5 },
			{ left: 49, top: 17.5 },
			{ left: 49, top: 39.5 },
			{ left: 28.5, top: 50.5 },
		],
	},
	{ // 7 - heptagon, bottom centre last
		aperture: 24,
		slots: [
			{ left: 11, top: 43 },
			{ left: 6, top: 23.5 },
			{ left: 18.5, top: 6 },
			{ left: 38.5, top: 6 },
			{ left: 51, top: 23.5 },
			{ left: 46, top: 43 },
			{ left: 28.5, top: 51 },
		],
	},
	{ // 8 - octagon, bottom centre last; that last slot is where the overflow count lands
		aperture: 24,
		slots: [
			{ left: 12.59, top: 44.41 },
			{ left: 6, top: 28.5 },
			{ left: 12.59, top: 12.59 },
			{ left: 28.5, top: 6 },
			{ left: 44.41, top: 12.59 },
			{ left: 51, top: 28.5 },
			{ left: 44.41, top: 44.41 },
			{ left: 28.5, top: 51 },
		],
	},
];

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
export const CLUSTER_MAX_SHOWCASE_MEMBERS = 16;

function getMemberPhoto(config, aperture, deferred = false)
{
	const getPhoto = config?.markerType === MarkerType.OFFICE ? getOfficePhoto : getEmployeePhoto;

	return getPhoto(config?.avatarUrl ?? null, config?.name ?? '', aperture, deferred);
}

export class ClusterIconFactory
{
	/**
	 * @param {Array<object|null>} markerConfigs - marker config objects passed from CheckInMapService
	 * @param {boolean} animated
	 * @returns {{ html: string, className: string, iconSize: number[], iconAnchor: number[] }}
	 */
	static createRouteIcon(markerConfigs, animated = true)
	{
		const count = markerConfigs.length;
		const label = count > 99 ? '99+' : String(count);
		const animateClass = animated ? ' map-route-cluster-animate' : '';

		return {
			html: `<div class="map-route-cluster-icon${animateClass}"><span class="map-route-cluster-count">${label}</span></div>`,
			className: 'map-route-cluster-marker',
			iconSize: [40, 40],
			iconAnchor: [20, 20],
		};
	}

	static createIcon(markerConfigs, animated = true)
	{
		const count = markerConfigs.length;
		const { aperture, slots } = CLUSTER_LAYOUTS[Math.min(Math.max(count, 1), CLUSTER_MAX_SLOTS)];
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
			const overflow = isOverflow
				? `<span class="map-cluster-overflow">+${hidden}</span>`
				: '';
			const overflowClass = isOverflow ? ' map-cluster-avatar--overflow' : '';

			return `<div class="map-cluster-avatar${overflowClass}" style="left:${slot.left - AVATAR_RING}px;top:${slot.top - AVATAR_RING}px;width:${aperture + (AVATAR_RING * 2)}px;height:${aperture + (AVATAR_RING * 2)}px;z-index:${index + 1};">`
				+ `${getMemberPhoto(config, aperture)}${overflow}</div>`;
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
			return `<div class="map-cluster-stowed" data-showcase-index="${slots.length + offset}" style="left:${lastSlot.left - AVATAR_RING}px;top:${lastSlot.top - AVATAR_RING}px;width:${aperture + (AVATAR_RING * 2)}px;height:${aperture + (AVATAR_RING * 2)}px;z-index:0;">`
				+ `${getMemberPhoto(config, aperture, true)}</div>`;
		}).join('');

		return {
			// The disc size is inline because .map-cluster-icon is shared with a marker the design has
			// not redrawn yet (the engines' count-only fallback), which still stands on the class default.
			html: `<div class="map-cluster-icon${animateClass}${showcaseClass}" style="width:${CLUSTER_DISC}px;height:${CLUSTER_DISC}px;">${avatars}${stowed}</div>`,
			className: 'map-cluster-marker',
			iconSize: [CLUSTER_DISC, CLUSTER_DISC],
			iconAnchor: [CLUSTER_DISC / 2, CLUSTER_DISC / 2],
		};
	}
}
