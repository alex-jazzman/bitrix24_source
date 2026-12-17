import { type FormatPolicySnapshot, type FormatPreset } from './types';

/**
 * State of the "forbidden formats" section: the snapshot the server keeps and the edits made on
 * top of it. The fields are what the interface reads; every change goes through a method, because
 * the rules of the layout live there.
 *
 * Fields are plain on purpose - the section holds the instance in the data of its Vue component,
 * and a native private field is unreadable once Vue wraps the instance in a reactive proxy.
 */
export class FormatPolicy
{
	snapshot: FormatPolicySnapshot | null = null;
	extensions: string[] = [];
	presets: string[] = [];
	blockNoExtension: boolean = false;
	presetMap: FormatPreset[] = [];

	/**
	 * Extensions typed in by hand. Read in one place only - when a preset is unchecked: its
	 * composition leaves the list, but a hand-typed extension stays.
	 */
	manualExtensions: string[] = [];

	setPresetMap(presetMap: FormatPreset[]): void
	{
		this.presetMap = presetMap;
	}

	/**
	 * Takes the saved snapshot as the new ground under the section: local edits are gone and
	 * nothing is left unsaved. Serves both the first read and the answer of a save.
	 *
	 * The snapshot carries no origin of an extension, and it needs none: the origin is read only
	 * when a preset is unchecked, and there only within the composition of that very preset. An
	 * extension of the snapshot that belongs to no chosen preset is never touched by that step.
	 *
	 * A preset the map no longer knows is dropped, ground and all: the menu offers no item to
	 * uncheck it with, while the save sends the whole list and the server refuses a list with an id
	 * it never offered - the section would stop saving at all, extensions included. Dropping it from
	 * the ground as well is what keeps the freshly read section unedited: the id is gone from the
	 * portal on the next save the administrator makes for a reason of their own.
	 *
	 * A preset left without a single extension of its composition goes the same way: a policy saved
	 * before the rule was tightened would otherwise bring the mark back on the next read.
	 */
	applySnapshot(snapshot: FormatPolicySnapshot): void
	{
		const known = snapshot.presets.filter((presetId) => findPreset(this.presetMap, presetId) !== null);
		const presets = keepPresetsStillInList(this.presetMap, known, snapshot.extensions);

		this.snapshot = { ...snapshot, presets };
		this.extensions = [...snapshot.extensions];
		this.presets = [...presets];
		this.blockNoExtension = snapshot.blockNoExtension;
		this.manualExtensions = [];
	}

	setBlockNoExtension(value: boolean): void
	{
		this.blockNoExtension = value;
	}

	addExtensions(rawExtensions: string[]): void
	{
		const extensions = rawExtensions
			.map((rawExtension) => normalizeExtension(rawExtension))
			.filter((extension) => extension !== '')
		;

		if (extensions.length === 0)
		{
			return;
		}

		this.extensions = mergeUnique(this.extensions, extensions);
		this.manualExtensions = mergeUnique(this.manualExtensions, extensions);
	}

	/**
	 * The cross on a chip takes away the extension and leaves the preset that brought it checked,
	 * so checking it off and on again brings the extension back - until nothing of the composition
	 * is left, and the mark has nothing to stand on.
	 */
	removeExtension(rawExtension: string): void
	{
		const extension = normalizeExtension(rawExtension);

		this.extensions = this.extensions.filter((item) => item !== extension);
		this.manualExtensions = this.manualExtensions.filter((item) => item !== extension);
		this.presets = keepPresetsStillInList(this.presetMap, this.presets, this.extensions);
	}

	/**
	 * A preset the map does not know has no composition to add, so it is not chosen either: the
	 * server would refuse to save an id it never offered.
	 */
	selectPreset(presetId: string): void
	{
		if (this.presets.includes(presetId) || findPreset(this.presetMap, presetId) === null)
		{
			return;
		}

		this.presets = [...this.presets, presetId];
		this.extensions = mergeUnique(this.extensions, getPresetExtensions(this.presetMap, presetId));
	}

	/**
	 * Unchecking a preset takes away its composition, except what was typed by hand and what
	 * another still chosen preset holds too.
	 */
	deselectPreset(presetId: string): void
	{
		if (!this.presets.includes(presetId))
		{
			return;
		}

		this.presets = this.presets.filter((item) => item !== presetId);

		const kept = new Set(this.manualExtensions);
		this.presets.forEach((id) => {
			getPresetExtensions(this.presetMap, id).forEach((extension) => kept.add(extension));
		});

		const removed = new Set(
			getPresetExtensions(this.presetMap, presetId).filter((extension) => !kept.has(extension)),
		);

		this.extensions = this.extensions.filter((extension) => !removed.has(extension));
	}

	clearExtensions(): void
	{
		this.extensions = [];
		this.presets = [];
		this.manualExtensions = [];
	}

	isDirty(): boolean
	{
		if (this.snapshot === null)
		{
			return false;
		}

		return !holdsSameItems(this.extensions, this.snapshot.extensions)
			|| !holdsSameItems(this.presets, this.snapshot.presets)
			|| this.blockNoExtension !== this.snapshot.blockNoExtension;
	}

	// An empty global policy restricts nothing and is still saved: it is how the restrictions end.
	isEmpty(): boolean
	{
		return this.extensions.length === 0 && !this.blockNoExtension;
	}
}

/**
 * Reflects the normalization of the server: case, spaces and leading dots are the only things
 * repaired here. Whether what is left is an extension at all is decided by the server.
 */
export function normalizeExtension(rawExtension: string): string
{
	return rawExtension.trim().toLowerCase().replace(/^\.+/, '');
}

function findPreset(presetMap: FormatPreset[], presetId: string): FormatPreset | null
{
	return presetMap.find((preset) => preset.id === presetId) ?? null;
}

function getPresetExtensions(presetMap: FormatPreset[], presetId: string): string[]
{
	return (findPreset(presetMap, presetId)?.extensions ?? [])
		.map((extension) => normalizeExtension(extension))
	;
}

// A preset is marked while the resulting list holds at least one extension of its composition.
function keepPresetsStillInList(presetMap: FormatPreset[], presets: string[], extensions: string[]): string[]
{
	const list = new Set(extensions);
	const kept = presets.filter(
		(presetId) => getPresetExtensions(presetMap, presetId).some((extension) => list.has(extension)),
	);

	// The marks are what the menu reads, and a list written anew redraws its items.
	return kept.length === presets.length ? presets : kept;
}

function mergeUnique(list: string[], added: string[]): string[]
{
	const merged = [...list];
	added.forEach((item) => {
		if (!merged.includes(item))
		{
			merged.push(item);
		}
	});

	// The lists are what the interface reads, and a list written anew redraws every chip of it:
	// nothing joined means nothing to write.
	return merged.length === list.length ? list : merged;
}

// The policy is a set: the order the items were typed in carries no meaning and leaves nothing unsaved.
export function holdsSameItems(left: string[], right: string[]): boolean
{
	if (left.length !== right.length)
	{
		return false;
	}

	const known = new Set(right);

	return left.every((item) => known.has(item));
}
