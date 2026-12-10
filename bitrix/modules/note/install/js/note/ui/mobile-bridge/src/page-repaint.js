// After a native sheet the web view of the app may keep the frame it drew before the sheet: the page is
// changed, the screen shows the old one until the next touch. A change of the opacity of the root for one
// frame makes the web view draw the page again; nothing moves, the focus and the scroll stay.
const NUDGED_OPACITY = '0.999';

// What a sheet was answered for usually lands later, with the answer of the server: a rename changes the row
// once it is saved. So the page is drawn again on every change of it for a while after the sheet.
const WATCH_MS = 10_000;

let stopWatching: ?() => void = null;

// A nudge that has not put the opacity back yet: one more in the same frame would keep the nudged value as the
// own one of the root and leave it there.
let nudging = false;

function nudge(win: Window): void
{
	if (nudging)
	{
		return;
	}

	nudging = true;
	const root = win.document.documentElement;
	const opacity = root.style.opacity;
	root.style.opacity = NUDGED_OPACITY;
	win.requestAnimationFrame(() => {
		root.style.opacity = opacity;
		nudging = false;
	});
}

function watchChanges(win: Window, isWanted: () => boolean): void
{
	const Observer = win.MutationObserver;
	const body = win.document.body;
	if (typeof Observer !== 'function' || !body)
	{
		return;
	}

	let frameAsked = false;
	let timer = null;
	let observer = null;
	const stop = () => {
		observer.disconnect();
		win.clearTimeout(timer);
		if (stopWatching === stop)
		{
			stopWatching = null;
		}
	};
	observer = new Observer(() => {
		if (!isWanted())
		{
			stop();

			return;
		}

		if (frameAsked)
		{
			return;
		}

		frameAsked = true;
		win.requestAnimationFrame(() => {
			frameAsked = false;
			if (isWanted())
			{
				nudge(win);
			}
		});
	});

	// The nudge changes the root only, so the body watched does not see it.
	observer.observe(body, { subtree: true, childList: true, characterData: true, attributes: true });
	timer = win.setTimeout(stop, WATCH_MS);
	stopWatching = stop;
}

export function repaintPage(win: Window = window, isWanted: () => boolean = () => true): void
{
	stopWatching?.();
	win.requestAnimationFrame(() => {
		if (!isWanted())
		{
			return;
		}

		nudge(win);
		watchChanges(win, isWanted);
	});
}
