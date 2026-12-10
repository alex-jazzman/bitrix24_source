/**
 * A history snapshot handed to the model as its own copy of the graph.
 *
 * The store edits some objects in place (a new id of a block renames the block and its lane record
 * where they are), so a model built of the objects of a snapshot would rewrite the history it was
 * restored from. The blocks and the connections are copied, every other field is passed as it is.
 */

/**
 * @param {mixed} value
 * @returns {mixed}
 */
function copyOf(value)
{
	return Array.isArray(value) ? JSON.parse(JSON.stringify(value)) : value;
}

/**
 * @param {Snapshot} snapshot
 * @returns {Snapshot}
 */
export function detachHistorySnapshot(snapshot)
{
	return {
		...snapshot,
		blocks: copyOf(snapshot.blocks),
		connections: copyOf(snapshot.connections),
	};
}
