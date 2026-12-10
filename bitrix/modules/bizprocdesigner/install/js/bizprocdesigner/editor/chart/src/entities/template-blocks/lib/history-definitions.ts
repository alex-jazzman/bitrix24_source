import { computed, markRaw } from 'ui.vue3';

import { useTemplateBlocksStore } from '../stores/template-blocks.ts';

// The copy rides on the snapshot under a symbol: JSON.stringify skips symbol keys, so the comparison
// of snapshots in the history serializes only the version, and an unchanged copy is never serialized
// again. The copy may be shared by many snapshots and must never be mutated.
const DEFINITIONS = Symbol('templateBlockDefinitions');

export function readHistoryDefinitions(snapshot)
{
	return snapshot?.[DEFINITIONS] ?? null;
}

/**
 * Copies of the template block definitions for the history snapshots, made only when the definitions
 * changed since the copy the current snapshot holds.
 */
export function useHistoryDefinitions()
{
	const store = useTemplateBlocksStore();
	// A lazy computed is re-evaluated only on a read after a change of anything it has read, so an
	// in-place mutation deep inside a definition is caught too, and a read without a change is free.
	const serialized = computed(() => JSON.stringify(store.definitions));
	let lastVersion = 0;
	let current = { version: 0, serialized: null, copy: null };

	return {
		capture: () => {
			const next = serialized.value;
			if (next !== current.serialized)
			{
				lastVersion += 1;
				current = { version: lastVersion, serialized: next, copy: markRaw(JSON.parse(next)) };
			}

			return { templateBlocksVersion: current.version, [DEFINITIONS]: current.copy };
		},
		restore: (snapshot, apply) => {
			const copy = readHistoryDefinitions(snapshot);
			apply(copy ?? {});
			if (copy !== null)
			{
				// The store holds the copy of this snapshot again, so the next snapshot without a change
				// shares it and keeps its version: the history then sees no new step.
				current = { version: snapshot.templateBlocksVersion, serialized: serialized.value, copy };
			}
		},
	};
}
