import { Runtime, Type } from 'main.core';
import { lowlight } from 'lowlight/lib/core';

const GRAMMARS_EXTENSION = 'note.editor.internal.lib.code-highlight';

export const DEFAULT_LANGUAGE = 'plaintext';
export const MERMAID_LANGUAGE = 'mermaid';

// Mermaid is diagram source, not a highlighted language: in read mode the block renders as a
// diagram instead (see code-block/mermaid-diagram.js). It still needs a registered grammar:
// the lowlight plugin falls back to highlightAuto() for anything unregistered, which would
// colorize diagram source as whatever language it guessed. A no-op grammar keeps edit mode
// showing the raw text.
const mermaidSource = () => ({ name: 'Mermaid', disableAutodetect: true, contains: [] });

// The grammars of these languages, all but mermaid, come from GRAMMARS_EXTENSION when a code block is first shown.
const LANGUAGES = {
	plaintext: { label: 'Plain text' },
	bash: { label: 'Bash' },
	c: { label: 'C' },
	cpp: { label: 'C++' },
	csharp: { label: 'C#' },
	css: { label: 'CSS' },
	diff: { label: 'Diff' },
	go: { label: 'Go' },
	ini: { label: 'INI' },
	java: { label: 'Java' },
	javascript: { label: 'JavaScript' },
	json: { label: 'JSON' },
	kotlin: { label: 'Kotlin' },
	less: { label: 'Less' },
	lua: { label: 'Lua' },
	makefile: { label: 'Makefile' },
	markdown: { label: 'Markdown' },
	[MERMAID_LANGUAGE]: { label: 'Mermaid' },
	perl: { label: 'Perl' },
	php: { label: 'PHP' },
	python: { label: 'Python' },
	ruby: { label: 'Ruby' },
	rust: { label: 'Rust' },
	scss: { label: 'SCSS' },
	shell: { label: 'Shell' },
	sql: { label: 'SQL' },
	swift: { label: 'Swift' },
	xml: { label: 'XML' },
	yaml: { label: 'YAML' },
};

lowlight.registerLanguage(MERMAID_LANGUAGE, mermaidSource);

let grammarsLoaded = false;
let grammarsPromise: Promise<void> | null = null;
const grammarsLoadedListeners: Set<() => void> = new Set();

function notifyGrammarsLoaded(): void
{
	const listeners = [...grammarsLoadedListeners];
	grammarsLoadedListeners.clear();
	listeners.forEach((listener) => {
		try
		{
			listener();
		}
		catch (error)
		{
			console.error('note.editor: a grammars listener failed', error);
		}
	});
}

function loadGrammars(): Promise<void>
{
	// `loadExtension` hands back the merged namespace of the extensions it was asked for.
	return Runtime.loadExtension(GRAMMARS_EXTENSION).then((exports: Object) => {
		if (!Type.isFunction(exports?.registerGrammars))
		{
			throw new TypeError(`${GRAMMARS_EXTENSION} extension API is not available`);
		}

		exports.registerGrammars(lowlight);
		grammarsLoaded = true;
		notifyGrammarsLoaded();
	});
}

/**
 * The grammars of the code languages, loaded once for every code block that asks for them.
 * A failed load is dropped instead of kept: the next block asks again.
 */
export function ensureGrammars(): Promise<void>
{
	if (grammarsPromise === null)
	{
		grammarsPromise = loadGrammars().catch((error: Error) => {
			grammarsPromise = null;

			throw error;
		});
	}

	return grammarsPromise;
}

export function areGrammarsLoaded(): boolean
{
	return grammarsLoaded;
}

// Called once the grammars are registered, whichever load brought them. A page that never shows code never
// loads them, so a listener that is not unsubscribed would hold its editor for the life of the page.
export function onGrammarsLoaded(listener: () => void): () => void
{
	if (grammarsLoaded)
	{
		return () => {};
	}

	grammarsLoadedListeners.add(listener);

	return () => {
		grammarsLoadedListeners.delete(listener);
	};
}

function plainTree(value: string): Object
{
	return { type: 'root', children: [{ type: 'text', value }] };
}

// What the code block plugin highlights with. Until the grammars are there a block is plain text: the plugin
// would send a language it does not know yet to highlightAuto(), which guesses among whatever is registered.
export const codeHighlighter = Object.freeze({
	highlight: (language: string, value: string): Object => {
		return grammarsLoaded ? lowlight.highlight(language, value) : plainTree(value);
	},
	highlightAuto: (value: string): Object => {
		return grammarsLoaded ? lowlight.highlightAuto(value) : plainTree(value);
	},
	listLanguages: (): string[] => lowlight.listLanguages(),
});

// Default language goes first; the rest is alphabetical by label.
export const SUPPORTED_LANGUAGES = [
	{ id: DEFAULT_LANGUAGE, label: LANGUAGES[DEFAULT_LANGUAGE].label },
	...Object.entries(LANGUAGES)
		.filter(([id]) => id !== DEFAULT_LANGUAGE)
		.map(([id, { label }]) => ({ id, label }))
		.sort((a, b) => a.label.localeCompare(b.label)),
];

// Broken markdown (e.g. a fence inside a GFM table cell) can put arbitrary text into the
// info string, and that text reaches us as the `language` attribute. Everything downstream
// treats it as a CSS class token, so only known ids may pass through.
export function normalizeLanguage(id: ?string): string
{
	if (typeof id !== 'string')
	{
		return DEFAULT_LANGUAGE;
	}

	const normalized = id.trim().toLowerCase();

	return LANGUAGES[normalized] ? normalized : DEFAULT_LANGUAGE;
}

export function getLanguageLabel(id: ?string): string
{
	if (typeof id === 'string' && LANGUAGES[id])
	{
		return LANGUAGES[id].label;
	}

	return LANGUAGES[DEFAULT_LANGUAGE].label;
}

export { lowlight };
