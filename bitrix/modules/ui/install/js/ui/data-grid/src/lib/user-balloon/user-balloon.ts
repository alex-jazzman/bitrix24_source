import { Browser, Dom, Event, Reflection, Runtime } from 'main.core';

import { createPendingTracker, PENDING_DELAY } from '../pending/pending';

const USER_SELECTOR = '[bx-tooltip-user-id]';
const PENDING_CLASS = '--balloon-pending';

/** The extension of the profile balloons, loaded once for the page. */
export type BalloonLoader = {
	isLoaded: () => boolean,
	load: () => Promise<unknown>,
};

export function createBalloonLoader(load: () => Promise<unknown>, isLoaded: () => boolean): BalloonLoader
{
	let loading: Promise<unknown> | null = null;
	let isDone = false;

	return {
		// Loaded, or switched off on the portal: then the extension gives nothing and is not asked for again.
		isLoaded: (): boolean => isDone || isLoaded(),
		load: (): Promise<unknown> => {
			loading ??= load().then(
				(): void => {
					isDone = true;
				},
				(error: unknown): never => {
					loading = null;

					throw error;
				},
			);

			return loading;
		},
	};
}

/**
 * ui.tooltip, which pulls the mini profile of intranet with it on a portal, is used only while a person is
 * hovered: the grid loads it then, not with its rows. On some pages it is there already.
 */
const PAGE_LOADER = createBalloonLoader(
	(): Promise<unknown> => Runtime.loadExtension('ui.tooltip') as unknown as Promise<unknown>,
	(): boolean => Reflection.getClass('BX.UI.TooltipBalloon') !== null,
);

/**
 * Opens the profile balloon on the first hover of a person in the grid, before ui.tooltip is loaded: the
 * hover loads it, and once it is there the person still hovered gets the hover again, which the balloon
 * takes as its own. A load that lasts shows the pointer of a wait over the people, as a click that waits
 * shows its wait; a load that failed leaves the hover as it is, and the next hover tries again.
 * Gives the function that stops it.
 */
export function watchUserBalloons(
	root: HTMLElement,
	loader: BalloonLoader = PAGE_LOADER,
	delay: number = PENDING_DELAY,
): () => void
{
	if (Browser.isAndroid() || Browser.isIOS() || loader.isLoaded())
	{
		return (): void => {};
	}

	let hovered: HTMLElement | null = null;
	let pointer = { clientX: 0, clientY: 0 };
	const tracker = createPendingTracker((key: string, isShown: boolean): void => {
		Dom.toggleClass(root, PENDING_CLASS, isShown);
	}, delay);

	const replay = (): void => {
		const node = hovered;
		if (!node || !node.isConnected)
		{
			return;
		}

		// The balloon is made on the hover, waits for the pointer to come to rest over the person and shows then.
		const init = { ...pointer, view: window };
		node.dispatchEvent(new MouseEvent('mouseover', { ...init, bubbles: true }));
		node.dispatchEvent(new MouseEvent('mouseenter', init));
		node.dispatchEvent(new MouseEvent('mousemove', { ...init, bubbles: true }));
	};

	const handleOver = (event: MouseEvent): void => {
		if (loader.isLoaded())
		{
			return;
		}

		hovered = (event.target as HTMLElement).closest?.(USER_SELECTOR) ?? null;
		pointer = { clientX: event.clientX, clientY: event.clientY };
		if (hovered)
		{
			tracker.run('balloon', (): Promise<unknown> => loader.load())?.then(replay, (): void => {});
		}
	};

	const handleMove = (event: MouseEvent): void => {
		if (hovered)
		{
			pointer = { clientX: event.clientX, clientY: event.clientY };
		}
	};

	const handleOut = (event: MouseEvent): void => {
		if (hovered && !hovered.contains(event.relatedTarget as Node | null))
		{
			hovered = null;
		}
	};

	Event.bind(root, 'mouseover', handleOver, { passive: true });
	Event.bind(root, 'mousemove', handleMove, { passive: true });
	Event.bind(root, 'mouseout', handleOut, { passive: true });

	return (): void => {
		hovered = null;
		tracker.stop();
		Dom.removeClass(root, PENDING_CLASS);
		Event.unbind(root, 'mouseover', handleOver, { passive: true });
		Event.unbind(root, 'mousemove', handleMove, { passive: true });
		Event.unbind(root, 'mouseout', handleOut, { passive: true });
	};
}
