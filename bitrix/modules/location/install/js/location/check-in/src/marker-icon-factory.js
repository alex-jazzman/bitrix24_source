import { MarkerType } from './marker-type';
import { escapeAttr, getAvatar, getEmployeePhoto, getOfficePhoto } from './avatar-helper';
import { createAvatarStackHtml } from './avatar-stack';
import { ClusterIconFactory } from './cluster-icon-factory';
import { CI_MARKER_SIZE, CI_OFFICE_PIN } from './checkin-tokens';

export const OFFICE_PLATE_MAX_FACES = 5;

function getOfficePlateFacesHtml(office)
{
	const assignedCount = Number.isFinite(office?.assignedCount) ? office.assignedCount : null;

	if (office?.isEmployeeListAvailable !== true)
	{
		const assignedLabel = String(office?.assignedLabel ?? '').trim();

		if (assignedLabel !== '')
		{
			return `<span class="ci-office-plate-count" data-testid="check-in-office-plate-count">${escapeAttr(assignedLabel)}</span>`;
		}

		return assignedCount === null
			? ''
			: `<span class="ci-office-plate-count" data-testid="check-in-office-plate-count">${escapeAttr(assignedCount)}</span>`;
	}

	const employees = Array.isArray(office?.employees) ? office.employees : [];

	return createAvatarStackHtml(employees, {
		maxFaces: OFFICE_PLATE_MAX_FACES,
		totalCount: assignedCount ?? employees.length,
	});
}

function getOfficePlateHtml(office)
{
	const title = String(office?.title ?? '').trim();

	if (title === '')
	{
		return '';
	}

	const facesHtml = getOfficePlateFacesHtml(office);
	const facesRow = facesHtml === ''
		? ''
		: `<div class="ci-office-plate-faces" data-testid="check-in-office-plate-faces">${facesHtml}</div>`;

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

// The big heading arrow, redrawn off the designer's "direction example" frames: a solid head over a
// shaft of even 4px width, 136 long in all - not the tapered wedge that stood here before. Drawn
// pointing NORTH so the bearing can be applied as a plain rotation (0 = north, the same convention the
// candidate builder computes its headings in).
//
// NOT a marker any more, and that is why the numbers are here without a function around them. The arrow
// is drawn by the map itself - one symbol layer, its glyph rasterised from this very path
// (location.osm.check-in-maplibre check-in-map-service-maplibre, #createHeadingSdfImage) - because a
// ladder of up to a hundred and twenty dom nodes cost a transform rewrite apiece on every frame of
// every gesture. The two bundles cannot import each other, so the engine holds a copy by hand and this
// declaration is the side it is copied FROM; the guard test checkin-token-mirrors.test.js reads both
// out of the sources and holds them equal.
export const HEADING_VIEW_BOX = '0 0 26 136';
export const HEADING_HEAD = 22;
export const HEADING_PATH = `M13 0L26 ${HEADING_HEAD}H15V136H11V${HEADING_HEAD}H0Z`;
// How far the arrow stands off the line, measured in the same frames. Applied after the rotation, so
// it is always perpendicular to the arrow - i.e. beside the line whatever direction the walk took. The
// layer spends it as the x of icon-offset, which lives in the rotated icon frame and does the same.
export const HEADING_OFFSET = 20;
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
const PIN_TEARDROP_PATH = 'M28 0C43.464 0 56 12.4582 56 27.8261C56 36.9772 51.5546 45.0951 44.693 50.1657'
	+ 'C38.8593 54.4768 32.225 58.1207 28 64C23.7741 58.1206 17.1391 54.4766 11.3052 50.1647'
	+ 'C4.4446 45.0939 0 36.9764 0 27.8261C0 12.4582 12.536 0 28 0Z';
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
export class MarkerIconFactory
{
	static createLastCheckInIconHtml(avatarUrl, name, id, time, checkInCount = null, isDayClosed = false)
	{
		const countBadge = (checkInCount !== null && checkInCount !== undefined)
			? `<span class="employee-drop-badge">${checkInCount}</span>`
			: '';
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

	static createLastAutoCheckInIconHtml(avatarUrl, name, id, time, checkInCount = null, isDayClosed = false)
	{
		const countBadge = (checkInCount !== null && checkInCount !== undefined)
			? `<span class="employee-drop-badge">${checkInCount}</span>`
			: '';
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
	static createCurrentLocationIconHtml(avatarUrl, name, id)
	{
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

	static createCheckInIconHtml(time)
	{
		return `
			<div class="marker-container check-in-marker-container">
				<div class="marker-point-circle"></div>
				<div class="marker-drop-time">${time}</div>
			</div>
		`;
	}

	static createFirstCheckInIconHtml(time)
	{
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

	static createFirstAutoCheckInIconHtml(time)
	{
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

	static createAutoCheckInIconHtml(time)
	{
		return `
			<div class="marker-container auto-check-in-marker-container">
				<div class="marker-point-circle"></div>
				<div class="marker-drop-time">${time}</div>
			</div>
		`;
	}

	static createTransitAutoCheckInIconHtml()
	{
		return `
			<div class="marker-container transit-auto-check-in-marker-container">
				<div class="marker-point-circle"></div>
			</div>
		`;
	}

	static getCheckInIconConfig(time)
	{
		return {
			html: this.createCheckInIconHtml(time),
			className: 'check-in-marker',
			iconSize: [60, 46],
			iconAnchor: [30, 5],
		};
	}

	static getAutoCheckInIconConfig(time)
	{
		return {
			html: this.createAutoCheckInIconHtml(time),
			className: 'custom-auto-check-in-marker',
			iconSize: [60, 46],
			iconAnchor: [30, 5],
		};
	}

	static getTransitAutoCheckInIconConfig()
	{
		return {
			html: this.createTransitAutoCheckInIconHtml(),
			className: 'custom-transit-auto-check-in-marker',
			iconSize: [10, 10],
			iconAnchor: [5, 5],
		};
	}

	static getFirstCheckInIconConfig(time)
	{
		return {
			html: this.createFirstCheckInIconHtml(time),
			className: 'custom-first-check-in-marker',
			iconSize: [60, 70],
			iconAnchor: [30, 20],
		};
	}

	static getFirstAutoCheckInIconConfig(time)
	{
		return {
			html: this.createFirstAutoCheckInIconHtml(time),
			className: 'custom-first-auto-check-in-marker',
			iconSize: [60, 70],
			iconAnchor: [30, 20],
		};
	}

	static getLastCheckInIconConfig(avatarUrl, name, id, time, checkInCount = null, isDayClosed = false)
	{
		return {
			html: this.createLastCheckInIconHtml(avatarUrl, name, id, time, checkInCount, isDayClosed),
			className: 'custom-last-check-in-marker',
			iconSize: [60, 114],
			iconAnchor: [30, 73],
		};
	}

	static getLastAutoCheckInIconConfig(avatarUrl, name, id, time, checkInCount = null, isDayClosed = false)
	{
		return {
			html: this.createLastAutoCheckInIconHtml(avatarUrl, name, id, time, checkInCount, isDayClosed),
			className: 'custom-last-auto-check-in-marker',
			iconSize: [60, 114],
			iconAnchor: [30, 73],
		};
	}

	static getCurrentLocationIconConfig(avatarUrl, name, id)
	{
		return {
			html: this.createCurrentLocationIconHtml(avatarUrl, name, id),
			className: 'custom-current-location-marker',
			iconSize: [60, 78],
			iconAnchor: [30, 73],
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
	static createCountBadgeHtml(checkInCount, placement, testId)
	{
		if (!Number.isFinite(checkInCount) || checkInCount < 1)
		{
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
	static pathColorStyle(pathColor)
	{
		if (typeof pathColor !== 'string' || !PATH_COLOR_PATTERN.test(pathColor))
		{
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
	static createNumPinIconHtml(num, active = false, stale = false, pathColor = null)
	{
		return `<div class="ci-line-dot ci-line-dot--manual${active ? ' ci-line-dot--active' : ''}${stale ? ' ci-line-dot--stale' : ''}"${this.pathColorStyle(pathColor)} data-testid="check-in-marker-num"></div>`;
	}

	static getNumPinIconConfig(num, active = false, stale = false, pathColor = null)
	{
		return {
			html: this.createNumPinIconHtml(num, active, stale, pathColor),
			className: 'ci-num-pin-marker',
			...CI_MARKER_SIZE.NUM_PIN,
		};
	}

	static createAutoDotIconHtml(active = false, stale = false, pathColor = null)
	{
		return `<div class="ci-line-dot ci-line-dot--auto${active ? ' ci-line-dot--active' : ''}${stale ? ' ci-line-dot--stale' : ''}"${this.pathColorStyle(pathColor)} data-testid="check-in-marker-auto"></div>`;
	}

	static getAutoDotIconConfig(active = false, stale = false, pathColor = null)
	{
		return {
			html: this.createAutoDotIconHtml(active, stale, pathColor),
			className: 'ci-auto-dot-marker',
			...CI_MARKER_SIZE.AUTO_DOT,
		};
	}

	static createStartPointIconHtml(active = false)
	{
		return `
			<div class="ci-line-dot ci-line-dot--start${active ? ' ci-line-dot--active' : ''}" data-testid="check-in-marker-start">
				<svg class="ci-endpoint-glyph" viewBox="${ENDPOINT_VIEW_BOX}" fill="none">
					<path d="${START_GLYPH_PATH}" fill="currentColor"/>
				</svg>
			</div>
		`;
	}

	static getStartPointIconConfig(active = false)
	{
		return {
			html: this.createStartPointIconHtml(active),
			className: 'ci-start-dot-marker',
			...CI_MARKER_SIZE.START_POINT,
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
	static createFinishPointIconHtml(active = false, checkInCount = null)
	{
		return `
			<div class="ci-line-dot ci-line-dot--finish${active ? ' ci-line-dot--active' : ''}" data-testid="check-in-marker-finish">
				<svg class="ci-endpoint-glyph" viewBox="${ENDPOINT_VIEW_BOX}" fill="none">
					<path d="${FINISH_GLYPH_PATH}" fill="currentColor"/>
				</svg>
				${this.createCountBadgeHtml(checkInCount, 'ci-finish-badge', 'check-in-marker-finish-badge')}
			</div>
		`;
	}

	static getFinishPointIconConfig(active = false, checkInCount = null)
	{
		return {
			html: this.createFinishPointIconHtml(active, checkInCount),
			className: 'ci-finish-marker',
			...CI_MARKER_SIZE.FINISH_POINT,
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
	static createRouteEndIconHtml(active = false, pathColor = null)
	{
		return `<div class="ci-line-dot ci-line-dot--manual${active ? ' ci-line-dot--active' : ''}"${this.pathColorStyle(pathColor)} data-testid="check-in-marker-route-end"></div>`;
	}

	static getRouteEndIconConfig(active = false, pathColor = null)
	{
		return {
			html: this.createRouteEndIconHtml(active, pathColor),
			className: 'ci-route-end-marker',
			...CI_MARKER_SIZE.ROUTE_END,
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
	static createEmployeeAvatarIconHtml(avatarUrl, name, id, active = false, isAuto = false, checkInCount = null, live = false, tremble = null)
	{
		const height = active ? PIN_BOX + PIN_TAIL : PIN_BOX;
		// A `circle` for the plain state rather than a second path: same shape, and nothing to keep in
		// sync with the export. Both shapes are painted by css so they can follow the theme.
		//
		// Drawn TWICE: once stroked to lay down the ring, once filled on top of it. An svg stroke is
		// always centred on the outline, so a single pass at width 8 would put half the ring inside the
		// pin and eat 4px of its body. `paint-order: stroke fill` would do the same job in one pass, but
		// the css builder flags it as unsupported down to Chrome 123 and this WebView is not worth the
		// argument - two elements and document order need no feature at all.
		const silhouette = (className) => (active
			? `<path class="${className}" d="${PIN_TEARDROP_PATH}"/>`
			: `<circle class="${className}" cx="${PIN_BOX / 2}" cy="${PIN_BOX / 2}" r="${PIN_BOX / 2}"/>`);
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
		const sheenStyle = active
			? ` style="height: ${height}px; border-radius: 0; clip-path: path('${PIN_TEARDROP_PATH}');"`
			: '';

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

	static getEmployeeAvatarIconConfig(avatarUrl, name, id, active = false, isAuto = false, checkInCount = null, live = false, tremble = null)
	{
		return {
			html: this.createEmployeeAvatarIconHtml(avatarUrl, name, id, active, isAuto, checkInCount, live, tremble),
			className: `ci-avatar-marker${active ? ' ci-avatar-marker--active' : ''}`,
			// Two boxes, not one: an unselected disc stands on its point, a selected pin hovers a dot
			// radius above it so the check-in's own dot stays visible under the tip. Both anchor on the
			// plain bottom of their box, so the pin's lowest part is always the same distance from the
			// coordinate whatever the state, and the photo rises as the point grows - which is the lift
			// the design draws.
			...(active ? CI_MARKER_SIZE.EMPLOYEE_AVATAR_SELECTED : CI_MARKER_SIZE.EMPLOYEE_AVATAR),
		};
	}

	static createOfficeIconHtml(office)
	{
		const isActive = office?.active === true;
		const { DISC, PHOTO, TAIL } = CI_OFFICE_PIN;
		const height = isActive ? DISC + TAIL : DISC;
		const silhouette = (className) => (isActive
			? `<path class="${className}" d="${PIN_TEARDROP_PATH}"/>`
			: `<circle class="${className}" cx="${DISC / 2}" cy="${DISC / 2}" r="${DISC / 2}"/>`);
		const sheenStyle = isActive
			? ` style="height: ${height}px; border-radius: 0; clip-path: path('${PIN_TEARDROP_PATH}');"`
			: '';
		const photoName = office?.name ?? office?.title ?? '';
		const isLive = office?.live === true;
		const isTrembling = Number.isFinite(office?.tremble);
		const modifiers = [
			isActive ? ' ci-office--active' : '',
			isLive ? ' ci-office--live' : '',
			isTrembling ? ' ci-office--tremble' : '',
		].join('');
		const trembleStyle = isTrembling ? ` style="--ci-tremble-order: ${Number(office.tremble)};"` : '';
		const testId = `check-in-marker-office-${escapeAttr(office?.officeId)}`;
		const shape = `<svg class="ci-office-shape" width="${DISC}" height="${height}" viewBox="0 0 ${DISC} ${height}">`
			+ `${silhouette('ci-office-ring')}${silhouette('ci-office-fill')}</svg>`;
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

	static getOfficeIconConfig(office)
	{
		return {
			html: this.createOfficeIconHtml(office),
			className: 'ci-office-marker',
			...(office?.active === true ? CI_MARKER_SIZE.OFFICE_ACTIVE : CI_MARKER_SIZE.OFFICE),
		};
	}

	/**
	 * The dot cluster - the check-ins the current zoom cannot keep apart, drawn as one dot with their
	 * count inside. It replaces the fanned pile of little discs that used to stand here: the pile spelled
	 * out what was in the group (which manual, which automatic) at a size where none of it could be read,
	 * and the design answers the question with a number instead.
	 */
	static createStackIconHtml(data)
	{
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

	static getStackIconConfig(data)
	{
		return {
			html: this.createStackIconHtml(data),
			className: 'ci-stack-marker',
			...CI_MARKER_SIZE.DOT_CLUSTER,
		};
	}

	/**
	 * Several employees whose day ends land within 30 m of each other, in the team view: their pins are
	 * taken off and this stands in their place. It is the same thing the employee cluster is - more than
	 * one person in one spot - so it is drawn by the same disc rather than by a second layout of its own.
	 * The name is the one the bundle boundary already knows; nothing about a FINISH is drawn here, and
	 * nothing ever was - the markers it replaces are employee pins, not finish flags.
	 */
	static getFinishGroupIconConfig(members)
	{
		return ClusterIconFactory.createIcon(members, false);
	}

	/**
	 * Adds a bullet loader as an absolute overlay above the marker.
	 * The base icon geometry (iconSize/iconAnchor) is kept intact so the anchor dot stays in place.
	 * @param {Object} config
	 * @returns {Object}
	 */
	static wrapWithLoader(config)
	{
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
			html: `${config.html}${loaderHtml}`,
		};
	}

	/**
	 * `countCollapsedOnly` is a cross-bundle key the host puts on the "you are here" avatar, read for that
	 * marker type only: unselected, that pin keeps its disc and so falls outside the rule that hides a
	 * selected pin's count, while the route beside it is just as open. Its count is the summary of the
	 * collapse, shown by css only then.
	 */
	static #markCountCollapsedOnly(data, config)
	{
		if (data.countCollapsedOnly !== true)
		{
			return config;
		}

		return { ...config, className: `${config.className} ci-avatar-marker--count-collapsed-only` };
	}

	/**
	 * Create icon configuration based on marker type.
	 * Pass `data.loading = true` to overlay a bullet loader above the marker.
	 */
	static createIconByType(type, data)
	{
		let config;

		switch (type)
		{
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
				config = this.getLastCheckInIconConfig(
					data.avatarUrl,
					data.name,
					data.id,
					data.time,
					data.checkInCount,
					data.isDayClosed,
				);
				break;

			case MarkerType.LAST_AUTO_CHECK_IN:
				config = this.getLastAutoCheckInIconConfig(
					data.avatarUrl,
					data.name,
					data.id,
					data.time,
					data.checkInCount,
					data.isDayClosed,
				);
				break;

			case MarkerType.CURRENT_LOCATION:
				config = this.getCurrentLocationIconConfig(
					data.avatarUrl,
					data.name,
					data.id,
				);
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
				config = this.getFinishPointIconConfig(
					data.active,
					Number.isFinite(data.checkInCount) ? data.checkInCount : null,
				);
				break;

			case MarkerType.ROUTE_END:
				config = this.getRouteEndIconConfig(data.active, data.pathColor ?? null);
				break;

			case MarkerType.EMPLOYEE_AVATAR:

				// `checkInCount` is a cross-bundle contract key filled by the host (stafftrack check-in v3):
				// the badge on the pin says how many check-ins that employee has for the day being shown.
				// Absent leaves the pin bare, which is what every caller that does not track a count gets.
				config = this.#markCountCollapsedOnly(data, this.getEmployeeAvatarIconConfig(
					data.avatarUrl,
					data.name,
					data.id,
					data.active,
					data.isAuto === true,
					Number.isFinite(data.checkInCount) ? data.checkInCount : null,
					data.live === true,
					Number.isFinite(data.tremble) ? data.tremble : null,
				));
				break;

			case MarkerType.STACK:
				config = this.getStackIconConfig(data);
				break;

			case MarkerType.OFFICE:
				if (data.officeId === undefined || data.officeId === null)
				{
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
		if (data.collapsedOnly === true)
		{
			config = { ...config, className: `${config.className} ci-marker--collapsed-only` };
		}

		return data.loading ? this.wrapWithLoader(config) : config;
	}
}
