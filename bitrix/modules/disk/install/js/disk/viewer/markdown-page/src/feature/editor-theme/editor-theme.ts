import { Type } from 'main.core';

export type EditorTheme = 'light' | 'dark';

export type EditorThemePreferenceOptions = {
	win: Window,
	storageKey?: string,
};

export const EditorThemeStorageKey = 'disk.markdown-editor.theme';

const DarkSchemeQuery = '(prefers-color-scheme: dark)';

/**
 * The theme of the code editor only (ADR "Тема редактора"): the choice the user saved in the browser, else the
 * scheme of the system. The theme of the portal is not read. Until a choice is made, a change of the system scheme
 * is applied at once; a storage that throws keeps the choice for the life of the page.
 */
export class EditorThemePreference
{
	#storage: Storage | null;
	#storageKey: string;
	#media: MediaQueryList | null;
	#choice: EditorTheme | null;
	#listeners: Set<(theme: EditorTheme) => void> = new Set();

	constructor(options: EditorThemePreferenceOptions)
	{
		this.#storageKey = options.storageKey ?? EditorThemeStorageKey;
		this.#storage = readStorage(options.win);
		this.#media = Type.isFunction(options.win?.matchMedia) ? options.win.matchMedia(DarkSchemeQuery) : null;
		this.#choice = this.#readChoice();
		this.#media?.addEventListener?.('change', this.#onSchemeChange);
	}

	current(): EditorTheme
	{
		return this.#choice ?? this.#systemTheme();
	}

	hasChoice(): boolean
	{
		return this.#choice !== null;
	}

	choose(theme: EditorTheme): void
	{
		this.#choice = theme;
		try
		{
			this.#storage?.setItem(this.#storageKey, theme);
		}
		catch
		{
			// the choice lives in memory until the page is left
		}

		this.#notify();
	}

	subscribe(listener: (theme: EditorTheme) => void): () => void
	{
		this.#listeners.add(listener);

		return (): void => {
			this.#listeners.delete(listener);
		};
	}

	#onSchemeChange = (): void => {
		if (this.#choice === null)
		{
			this.#notify();
		}
	};

	#notify(): void
	{
		const theme = this.current();
		this.#listeners.forEach((listener: (theme: EditorTheme) => void): void => {
			listener(theme);
		});
	}

	#systemTheme(): EditorTheme
	{
		return this.#media?.matches === true ? 'dark' : 'light';
	}

	#readChoice(): EditorTheme | null
	{
		try
		{
			const value = this.#storage?.getItem(this.#storageKey) ?? null;

			return value === 'light' || value === 'dark' ? value : null;
		}
		catch
		{
			return null;
		}
	}
}

function readStorage(win: Window): Storage | null
{
	try
	{
		return win?.localStorage ?? null;
	}
	catch
	{
		return null;
	}
}
