import { Dom, Type } from 'main.core';

import { type AirCellViews } from './air-views';

const MOUNTED_ATTRIBUTE = 'data-bp-air-mounted';
const AUTHOR_SELECTOR = `[data-role="bp-air-author"]:not([${MOUNTED_ATTRIBUTE}])`;
const WIDGET_SELECTOR = `[data-role^="wt-progress-"][data-air="Y"]:not([${MOUNTED_ATTRIBUTE}])`;

const AUTHOR_AVATAR_SIZE = 24;

/**
 * What init() of the component does with the Air cells: nothing without the option of the view (contract C1),
 * so the legacy cells and their inline scripts stay as they are. The components are loaded first; the promise
 * settles once the cells are mounted.
 */
export function initAirCells(
	container: ?HTMLElement,
	options: { useAirDesign?: boolean },
	loadViews: () => Promise<AirCellViews>,
): Promise<void>
{
	if (options?.useAirDesign !== true)
	{
		return Promise.resolve();
	}

	return loadViews().then((views: AirCellViews) => mountAirCells(container, views));
}

/**
 * Mounts the components of ui into the Air cells the server draws (contract C3). init() runs again after every
 * update of the grid, so a cell already mounted is marked and passed by.
 */
export function mountAirCells(container: ?HTMLElement, views: AirCellViews): void
{
	if (!Type.isDomNode(container))
	{
		return;
	}

	container.querySelectorAll(AUTHOR_SELECTOR).forEach((node: HTMLElement) => mountAuthor(node, views));
	container.querySelectorAll(WIDGET_SELECTOR).forEach((node: HTMLElement) => mountWidget(node, views));

	views.initHints(container);
}

function mountAuthor(node: HTMLElement, views: AirCellViews): void
{
	Dom.attr(node, MOUNTED_ATTRIBUTE, 'Y');

	const avatarPath = readAvatarPath(node);
	if (avatarPath === null)
	{
		return;
	}

	// without a photo of the author ui.avatar draws its default picture, as the legacy cell did
	const avatar = new views.AvatarRound({
		size: AUTHOR_AVATAR_SIZE,
		userpicPath: avatarPath,
	}).getContainer();
	Dom.addClass(avatar, 'bp-user-processes-start__author-avatar');
	// the name beside it keeps the tooltip of the user and is what is read out
	Dom.attr(avatar, 'aria-hidden', 'true');

	Dom.prepend(avatar, node);
}

/** The photo of the author from `data-user` of the server: an empty string when there is none. */
function readAvatarPath(node: HTMLElement): ?string
{
	let author = null;
	try
	{
		author = JSON.parse(node.dataset.user ?? '');
	}
	catch
	{
		return null;
	}

	if (!Type.isPlainObject(author))
	{
		return null;
	}

	return Type.isString(author.avatar) ? author.avatar : '';
}

function mountWidget(node: HTMLElement, views: AirCellViews): void
{
	const parent = node.parentNode;
	if (!parent)
	{
		return;
	}

	// the widget puts its own node in place of this one, which is then found by its neighbour
	const next = node.nextSibling;
	Dom.attr(node, MOUNTED_ATTRIBUTE, 'Y');

	views.Widget.renderTo(node, { useAirDesign: true });

	const mounted = next ? next.previousSibling : parent.lastChild;
	if (Type.isElementNode(mounted) && mounted !== node)
	{
		Dom.attr(mounted, MOUNTED_ATTRIBUTE, 'Y');
	}
}
