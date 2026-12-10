import { Type } from 'main.core';

// Where the public circuit keeps what the combat circuit keeps in CUserOptions: the theme and the
// state of the side panel. A visitor has no portal account to store anything against, and the actions
// that write CUserOptions require an authorized session, so in the public circuit that path is not
// called at all - employee settings are never touched by a visitor under any condition.
//
// Every read and write is guarded the way PatchPersistence guards its own storage access: a browser
// with storage switched off (private mode, quota spent, third-party restrictions) must give the
// defaults, not break the shell.
const THEME_STORAGE_KEY = 'note.public.theme';
const SIDEBAR_STORAGE_KEY = 'note.public.sidebar';
const DOCUMENT_WIDTH_STORAGE_KEY = 'note.public.documentWidth';

function readJson(key: string): Object | null
{
	try
	{
		const raw = localStorage.getItem(key);
		if (!Type.isStringFilled(raw))
		{
			return null;
		}

		const parsed = JSON.parse(raw);

		return Type.isPlainObject(parsed) ? parsed : null;
	}
	catch
	{
		// Storage unavailable or the value is not ours anymore - fall back to defaults.
		return null;
	}
}

function writeJson(key: string, value: Object): void
{
	try
	{
		localStorage.setItem(key, JSON.stringify(value));
	}
	catch
	{
		// Silent degrade: the preference stays in this tab's memory and is lost on reload.
	}
}

export const LocalPreferences = {
	loadTheme(): string | null
	{
		try
		{
			const value = localStorage.getItem(THEME_STORAGE_KEY);

			return value === 'dark' || value === 'light' ? value : null;
		}
		catch
		{
			return null;
		}
	},

	saveTheme(theme: string): void
	{
		try
		{
			localStorage.setItem(THEME_STORAGE_KEY, theme === 'dark' ? 'dark' : 'light');
		}
		catch
		{
			// Silent degrade, same as above.
		}
	},

	// A missing value is not "narrow": it is "never chosen", and the caller answers it with the
	// default of the circuit.
	loadDocumentFullWidth(): boolean | null
	{
		try
		{
			const value = localStorage.getItem(DOCUMENT_WIDTH_STORAGE_KEY);

			return value === 'Y' || value === 'N' ? value === 'Y' : null;
		}
		catch
		{
			return null;
		}
	},

	saveDocumentFullWidth(fullWidth: boolean): void
	{
		try
		{
			localStorage.setItem(DOCUMENT_WIDTH_STORAGE_KEY, fullWidth ? 'Y' : 'N');
		}
		catch
		{
			// Silent degrade, same as above.
		}
	},

	// The whole record is written on every save and read back as a whole: the shape mirrors the value
	// of the `note`/`sidebar` user option, so the panel gets its state from one place in both circuits.
	// Keys the record does not carry stay absent - the sidebar answers a missing key with an open block,
	// so turning it into `false` here would silently close the blocks.
	loadSidebarState(): Object | null
	{
		const stored = readJson(SIDEBAR_STORAGE_KEY);
		if (stored === null)
		{
			return null;
		}

		const width = Number(stored.width);
		if (!Number.isFinite(width))
		{
			return null;
		}

		const state = {
			width: Math.trunc(width),
			collapsed: stored.collapsed === 'Y',
		};

		if (stored.favoritesOpen === 'Y' || stored.favoritesOpen === 'N')
		{
			state.favoritesOpen = stored.favoritesOpen;
		}

		if (stored.collectionsOpen === 'Y' || stored.collectionsOpen === 'N')
		{
			state.collectionsOpen = stored.collectionsOpen;
		}

		return state;
	},

	saveSidebarState({ width, collapsed, favoritesOpen, collectionsOpen }: Object): void
	{
		writeJson(SIDEBAR_STORAGE_KEY, {
			width: Number(width) || 0,
			collapsed: collapsed ? 'Y' : 'N',
			favoritesOpen: favoritesOpen ? 'Y' : 'N',
			collectionsOpen: collectionsOpen ? 'Y' : 'N',
		});
	},
};
