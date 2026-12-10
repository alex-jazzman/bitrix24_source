import { Extension, Runtime, Type } from 'main.core';

export type TypeLoadState = 'idle' | 'loading' | 'loaded' | 'failed';

type LoadOutcome = 'loaded' | 'failed';

/** The settings of the page are read at the first lookup, not at import. */
let typeMapRead: boolean = false;
let typeMap: Record<string, string> | null = null;
const states: Map<string, TypeLoadState> = new Map();
const loads: Map<string, Promise<LoadOutcome>> = new Map();

/**
 * The extension that registers a field type, by the map config.php puts into the settings of
 * bizproc.fields. An empty map arrives from PHP as an array and counts as no map at all.
 */
export function getTypeExtension(type: string): string | null
{
	if (!typeMapRead)
	{
		const settingsMap = Extension.getSettings('bizproc.fields').get('typeMap');
		typeMap = Type.isPlainObject(settingsMap) ? settingsMap as Record<string, string> : null;
		typeMapRead = true;
	}

	if (Type.isNull(typeMap) || !Object.hasOwn(typeMap, type))
	{
		return null;
	}

	return typeMap[type];
}

export function getExtensionState(extension: string): TypeLoadState
{
	return states.get(extension) ?? 'idle';
}

/**
 * Loads an extension once per page: later calls get the same promise. The promise never rejects -
 * a refused load answers 'failed' and is not retried, so the field falls back to the server render.
 */
export function loadTypeExtension(extension: string): Promise<LoadOutcome>
{
	const known = loads.get(extension);
	if (!Type.isUndefined(known))
	{
		return known;
	}

	states.set(extension, 'loading');

	const load: Promise<LoadOutcome> = Runtime.loadExtension(extension).then(
		(): LoadOutcome => {
			states.set(extension, 'loaded');

			return 'loaded';
		},
		(error: unknown): LoadOutcome => {
			states.set(extension, 'failed');
			console.error(`[bizproc.fields] TypeLoader: extension "${extension}" failed to load`, error);

			return 'failed';
		},
	);
	loads.set(extension, load);

	return load;
}

/** Forgets the map and every load - for tests, which change the settings of the page. */
export function resetTypeLoader(): void
{
	typeMapRead = false;
	typeMap = null;
	states.clear();
	loads.clear();
}
