import { focusProgrammatically } from './focus';

const WINDOW_SELECTOR = '.popup-window, .menu-popup';
const SETTINGS_SELECTOR = '.editor-chart-app-layout__settings';
let activeSession = null;
const menuEvents = new WeakMap();

export function getCanvasFocusReturn(): ?Object
{
	return activeSession;
}

export function markCanvasMenuEvent(event: MouseEvent, session: ?Object): void
{
	if (session)
	{
		menuEvents.set(event, session);
	}
}

export function canvasFocusReturnForEvent(event: MouseEvent): ?Object
{
	return menuEvents.get(event) ?? null;
}

export function beginCanvasFocusReturn({ root, source }: Object): Object
{
	activeSession?.cancel();
	let state = 'menu';
	let finished = false;
	const startedOnCanvas = root instanceof HTMLElement
		&& (source === 'mouse-action' || root.contains(document.activeElement));

	const session = {
		handoff(kind: 'inline' | 'window'): void
		{
			if (!finished)
			{
				state = kind;
			}
		},
		complete({ departed = false } = {}): boolean
		{
			if (finished)
			{
				return false;
			}

			finished = true;
			if (activeSession === session)
			{
				activeSession = null;
			}
			const active = document.activeElement;
			const lost = !active || active === document.body || !active.isConnected;
			const onCanvas = root instanceof HTMLElement && root.contains(active);
			const inMenu = active?.closest?.('.menu-popup');
			const inWindow = state === 'window' && active?.closest?.(`${WINDOW_SELECTOR}, ${SETTINGS_SELECTOR}`);
			if (departed || !startedOnCanvas || (!lost && !onCanvas && !inWindow && !inMenu))
			{
				return false;
			}

			return focusProgrammatically(root);
		},
		cancel(): void
		{
			finished = true;
			if (activeSession === session)
			{
				activeSession = null;
			}
		},
		finishMenu(): void
		{
			if (state === 'menu')
			{
				session.complete();
			}
		},
	};
	activeSession = session;

	return session;
}
