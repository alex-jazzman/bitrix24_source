// The genesis of a copy runs after the copy already exists and is already in the tree, and it outlives
// the page it was started from: the user may leave the original, click the row of the copy or follow a
// link to it before the collaborative state is written. Whoever opens the copy then waits here, so the
// copy is never opened over a genesis still in flight. Held at module level for that reason - a feature
// instance is gone with its page, the record is not.
const pendingGenesis: Map<number, Promise<void>> = new Map();

function normalizeId(documentId: mixed): number
{
	const id = Number(documentId);

	return Number.isInteger(id) && id > 0 ? id : 0;
}

export const duplicateGenesisRegistry = {
	track(documentId: number, genesis: Promise<mixed>): void
	{
		const id = normalizeId(documentId);
		if (id === 0)
		{
			return;
		}

		const settled = Promise.resolve(genesis).then(() => {}, () => {});
		pendingGenesis.set(id, settled);
		void settled.then(() => {
			if (pendingGenesis.get(id) === settled)
			{
				pendingGenesis.delete(id);
			}
		});
	},

	// Never rejects: an opening waits for the genesis to end, not for it to succeed.
	wait(documentId: number): Promise<void>
	{
		return pendingGenesis.get(normalizeId(documentId)) ?? Promise.resolve();
	},

	has(documentId: number): boolean
	{
		return pendingGenesis.has(normalizeId(documentId));
	},
};
