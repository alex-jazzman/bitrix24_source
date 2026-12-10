export type InsertUndoEntry = {
	id: string,
	step: 'import-md' | 'template',
	undo: () => Promise<void>,
	// What the entry holds is let go when it ends without being undone.
	dispose?: () => void,
};

/**
 * The last insertion of the page that is still offered to be taken back: the notification of a load and the
 * undo of the header reach it by the same way. One entry at a time: a new insertion takes the place of the last.
 */
export class InsertUndoSlot
{
	#entry: ?InsertUndoEntry = null;

	put(entry: InsertUndoEntry): void
	{
		this.drop();
		this.#entry = entry;
	}

	// The entry leaves the slot before it is undone: whatever closes on the way finds the slot empty.
	take(id: ?string = null): ?InsertUndoEntry
	{
		const entry = this.#entry;
		if (!entry || (id !== null && entry.id !== id))
		{
			return null;
		}

		this.#entry = null;

		return entry;
	}

	drop(id: ?string = null): void
	{
		const entry = this.take(id);
		entry?.dispose?.();
	}

	get alive(): boolean
	{
		return this.#entry !== null;
	}
}
