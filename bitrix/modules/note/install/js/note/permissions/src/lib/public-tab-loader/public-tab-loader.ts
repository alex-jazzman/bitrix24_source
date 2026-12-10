import { Runtime, Type } from 'main.core';
import { type Component } from 'ui.vue3';

const EXTENSION = 'note.permissions.internal.public-tab';

// The public tab is reached by a moderator who switched to it, so its bundle is fetched on demand
// instead of riding along with every page of a knowledge base - the public page of a link mounts the
// same workspace and could never open the window. The promise lives in module scope on purpose: in
// component `data` Vue would wrap it in a reactive proxy.
let tabPromise: Promise<Component> | null = null;

export function ensurePublicTab(): Promise<Component>
{
	if (tabPromise === null)
	{
		tabPromise = Runtime.loadExtension(EXTENSION)
			// `loadExtension` hands back the merged namespace of the extensions it was asked for,
			// while `main.core` still declares an array of them.
			.then((exports: unknown) => {
				const component = (exports as { NotePublicTab?: Component })?.NotePublicTab;
				if (!Type.isObject(component))
				{
					throw new TypeError(`${EXTENSION} extension API is not available`);
				}

				return component as Component;
			})
			.catch((error: Error) => {
				// Drop a failed promise instead of caching it: a transient load failure must not
				// disable the tab for the rest of the session.
				tabPromise = null;

				throw error;
			});
	}

	return tabPromise;
}
