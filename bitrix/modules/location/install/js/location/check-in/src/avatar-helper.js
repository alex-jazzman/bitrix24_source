import { AvatarRound } from 'ui.avatar';
import { EMPTY_AVATAR_PALETTE } from './checkin-tokens';

// Palette indexing C - hash, no guard: id % len; NaN/negative gives undefined. Behavior kept as-is.
const getColor = (id) => EMPTY_AVATAR_PALETTE[id % EMPTY_AVATAR_PALETTE.length];

export function escapeAttr(value)
{
	return String(value ?? '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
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
const PLACEHOLDER_PATHS = Object.freeze([
	['ci-photo-figure', 'M35.556 43.1056C35.8321 43.1056 36.0567 42.8764 36.0489 42.6004C35.7773 32.9963 27.7347 30.5747 20.5001 30.5747C13.2655 30.5747 5.22292 32.9963 4.95131 42.6004'],
	['ci-photo-outline', 'M9.74899 32.3891C12.8558 30.4865 16.8246 29.8748 20.5001 29.8748C24.1756 29.8748 28.1444 30.4865 31.2512 32.3891C34.4054 34.3207 36.6062 37.5462 36.7486 42.5807C36.7677 43.2542 36.2231 43.8057 35.556 43.8057H5.44423C4.77706 43.8057 4.23254 43.2542 4.25158 42.5807C4.39396 37.5462 6.59483 34.3207 9.74899 32.3891ZM5.65848 42.4057H35.3417C35.1581 37.9631 33.2205 35.2368 30.5201 33.583C27.729 31.8738 24.0592 31.2748 20.5001 31.2748C16.941 31.2748 13.2712 31.8738 10.4801 33.583C7.77967 35.2368 5.84206 37.9631 5.65848 42.4057Z'],
	['ci-photo-figure', 'M20.4808 26.7782C11.111 26.7782 8.90934 12.9583 15.5433 8.07482C16.6449 7.26391 18.7623 6.5 20.4809 6.5C32.7012 6.5 31.73 26.7782 20.4808 26.7782Z'],
	['ci-photo-outline', 'M18.2213 8.3122C17.4344 8.57305 16.773 8.90805 16.3733 9.20228C13.6289 11.2225 12.5663 15.2592 13.3781 18.9577C14.1786 22.6047 16.6582 25.3782 20.4808 25.3782C22.8204 25.3782 24.5977 24.3437 25.8409 22.749C27.1093 21.1219 27.8276 18.8908 27.8823 16.6056C27.937 14.3192 27.3252 12.1154 26.1055 10.5181C24.9187 8.96385 23.0995 7.9 20.4809 7.9C19.8104 7.9 19.0036 8.05286 18.2213 8.3122ZM15.5433 8.07482C8.90934 12.9583 11.111 26.7782 20.4808 26.7782C31.73 26.7782 32.7012 6.5 20.4809 6.5C18.7623 6.5 16.6449 7.26391 15.5433 8.07482Z'],
]);

export const OFFICE_BUILDING_PATH = 'M15.0369 10.3196C15.0369 10.2708 15.0428 10.2221 15.0543 10.1747C15.1327 '
	+ '9.85457 15.4504 9.65992 15.7639 9.73996L18.4943 10.437C18.7548 10.5035 18.9376 10.7425 18.9376 11.0167V16.5253'
	+ 'H19.9127V18.517H4.31006V16.5253H5.28523V6.87877C5.28523 6.39044 5.63197 5.97415 6.10396 5.89582L12.9301 4.7629'
	+ 'C12.9819 4.75432 13.0341 4.75 13.0865 4.75C13.6251 4.75 14.0618 5.19586 14.0618 5.74585V16.5253H15.0369V10.3196Z'
	+ 'M9.35806 16.6811V13.4688H7.52246V16.6811H9.35806ZM12.1115 15.3044V13.4688H10.2759V15.3044H12.1115Z'
	+ 'M18.0771 13.0098H16.2415V14.8454H18.0771V13.0098ZM12.1115 7.50293H10.2759V9.33853H12.1115V7.50293Z'
	+ 'M9.35806 7.50293H7.52246V9.33853H9.35806V7.50293ZM12.1114 10.7157H10.2758V12.5513H12.1114V10.7157Z'
	+ 'M9.35796 10.7157H7.52236V12.5513H9.35796V10.7157Z';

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
export function getEmployeePhoto(avatarUrl, name, size, deferred = false)
{
	const photo = getPortalPhoto(avatarUrl, name, size, deferred);
	if (photo !== null)
	{
		return photo;
	}

	const paths = PLACEHOLDER_PATHS
		.map(([role, d]) => `<path class="${role}" d="${d}"/>`)
		.join('');

	return `<svg class="ci-photo ci-photo--empty" width="${size}" height="${size}" viewBox="${PLACEHOLDER_VIEW_BOX}">`
		+ `<rect class="ci-photo-card" width="41" height="41"/>${paths}</svg>`;
}

/**
 * @param {string|null} avatarUrl
 * @param {string} name
 * @param {number} size
 * @param {boolean} deferred
 * @returns {string}
 */
export function getOfficePhoto(avatarUrl, name, size, deferred = false)
{
	const photo = getPortalPhoto(avatarUrl, name, size, deferred, ' data-ci-photo="office" decoding="async"');
	if (photo !== null)
	{
		return photo;
	}

	return `<svg class="ci-photo ci-photo--empty ci-photo--office" width="${size}" height="${size}" viewBox="${PLACEHOLDER_VIEW_BOX}">`
		+ '<rect class="ci-photo-card" width="41" height="41"/>'
		+ `<path class="ci-photo-outline" transform="${OFFICE_PLACEHOLDER_TRANSFORM}" d="${OFFICE_BUILDING_PATH}" fill-rule="evenodd"/>`
		+ '</svg>';
}

function getPortalPhoto(avatarUrl, name, size, deferred, extraAttributes = '')
{
	const isPortalPhoto = typeof avatarUrl === 'string'
		&& avatarUrl !== ''
		&& !PHOTO_URL_BLANK_PATTERN.test(avatarUrl)
		&& PHOTO_URL_PATTERN.test(avatarUrl);

	if (!isPortalPhoto)
	{
		return null;
	}

	// `loading="lazy"` would not hold a deferred face back: it stands inside the disc, in view, merely
	// under another one - the browser fetches it all the same. Withholding the attribute does hold it.
	const source = deferred ? 'data-src' : 'src';

	return `<img class="ci-photo" ${source}="${escapeAttr(avatarUrl)}" alt="${escapeAttr(name)}"`
		+ ` width="${size}" height="${size}"${extraAttributes} />`;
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
export function getAvatar(avatarUrl, name, id, size)
{
	const avatar = new AvatarRound({
		picPath: avatarUrl || '',
		title: name || '',
		size,
		baseColor: getColor(id),
	});

	return avatar.getContainer().outerHTML;
}
