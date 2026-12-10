import { Loc } from 'main.core';
import { BitrixVue } from 'ui.vue3';
import { createPinia, disposePinia, getActivePinia, setActivePinia } from 'ui.vue3.pinia';

import { type SessionStartOptions } from '../const/types';
import { resetLevelPendingTimers } from '../feature/expand-folder/expand-folder';
import { resetPrefetchState } from '../feature/prefetch-level/prefetch-level';
import { useSessionStore } from '../model/session/session';

import { App } from './app';

export type DestinationPickerAppHandle = {
	start: (options: SessionStartOptions) => void,
	notifyClosing: () => void,
	unmount: () => void,
};

// Minimal loc mixin backed by main.core so components get `this.loc()` without
// pulling an extra extension into the dependency surface.
const locMixin = {
	methods: {
		loc(name: string, replacements?: { [key: string]: string }): string
		{
			return Loc.getMessage(name, replacements) ?? '';
		},
	},
};

// Pinia makes a store's own instance the active one for the duration of an
// action, so every call the facade makes on the handle puts back whatever the
// host page had active before it.
function keepHostPinia(run: () => void): void
{
	const hostPinia = getActivePinia();
	try
	{
		run();
	}
	finally
	{
		if (getActivePinia() !== hostPinia)
		{
			setActivePinia(hostPinia);
		}
	}
}

/**
 * Mounts the popup application into the node the facade owns.
 *
 * `props` seeds the initial session state; the facade opens on the loading state
 * and leaves it at its default.
 */
export function mountDestinationPickerApp(
	container: HTMLElement,
	props: { initialized?: boolean } = {},
): DestinationPickerAppHandle
{
	// Taken before anything of ours becomes active and given back on unmount. The
	// popup cannot give it back any earlier: its own reads of a store outside a
	// component - every feature run from a handler of the interface - have no
	// injection context to take the instance from and fall back to this very global.
	const hostPinia = getActivePinia();

	const app = BitrixVue.createApp(App);
	// A dedicated Pinia keeps the popup state out of the host page.
	const pinia = createPinia();
	app.use(pinia);
	setActivePinia(pinia);
	app.mixin(locMixin);

	// Bound to this Pinia explicitly, so the handle keeps working after the host
	// page has made another instance active.
	const session = useSessionStore(pinia);
	if (props.initialized === true)
	{
		session.markInitialized();
	}

	app.mount(container);

	return {
		start(options: SessionStartOptions): void
		{
			keepHostPinia(() => session.start(options));
		},
		// The facade calls this before it tears the popup down. Dropping the callbacks
		// makes the still-mounted application inert instead of racing the teardown.
		notifyClosing(): void
		{
			keepHostPinia(() => session.clearCallbacks());
		},
		unmount(): void
		{
			keepHostPinia(() => session.clearCallbacks());
			// The timers and the prefetch slots of the level scenarios live above the popup
			// and would outlive it: a timer armed a moment before the close would send a
			// request for a popup that is gone and write into the store disposed below, and a
			// request that never answers would hold its slot for the life of the page.
			resetLevelPendingTimers();
			resetPrefetchState();
			app.unmount();
			disposePinia(pinia);
			// A newer instance active by now belongs to whoever made it active after us
			// and is left alone; ours gives way to the one the page came with, and not
			// to nothing at all - the host reads its own stores through this global too.
			if (getActivePinia() === pinia)
			{
				setActivePinia(hostPinia);
			}
		},
	};
}
