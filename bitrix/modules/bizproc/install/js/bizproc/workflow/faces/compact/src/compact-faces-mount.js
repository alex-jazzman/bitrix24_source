import { Dom, Event, Type } from 'main.core';

import { CompactFacesView, type CompactFacesData } from './compact-faces-view';

const CONTAINER_SELECTOR = '[data-role="bp-air-faces"]';
const MOUNTED_ATTRIBUTE = 'data-bp-air-mounted';

// the mark is kept on the page, not in the module: a second copy of the extension on the page (a script the page
// runs once more, or the installed bundle beside its sources) must not subscribe once again
const SUBSCRIBED = Symbol.for('bizproc.workflow.faces.compact-mount');

/**
 * Draws the compact queue in every container the server left for it on «Задания бизнес-процессов» and
 * «Мои процессы». A container is drawn once, so the queue mounts again at every update of a grid.
 */
export function mountCompactFaces(root: Document | HTMLElement = document): void
{
	const containers = root.querySelectorAll(`${CONTAINER_SELECTOR}:not([${MOUNTED_ATTRIBUTE}])`);
	for (const container of containers)
	{
		Dom.attr(container, MOUNTED_ATTRIBUTE, 'Y');

		const data = readData(container);
		if (data)
		{
			Dom.append(new CompactFacesView(data).render(), container);
		}
	}
}

export function subscribeCompactFacesMount(): boolean
{
	if (globalThis[SUBSCRIBED] === true)
	{
		return false;
	}

	globalThis[SUBSCRIBED] = true;
	Event.ready(() => mountCompactFaces());
	// both screens draw their rows anew on an update of the grid, and the module lists does not mount them itself
	Event.EventEmitter.subscribe('Grid::updated', () => mountCompactFaces());

	return true;
}

function readData(container: HTMLElement): ?CompactFacesData
{
	try
	{
		const data = JSON.parse(container.dataset.faces ?? '');

		return Type.isPlainObject(data) ? data : null;
	}
	catch
	{
		return null;
	}
}
