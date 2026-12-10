import { Type } from 'main.core';
import { markRaw, toRaw } from 'ui.vue3';

export function captureNodeIdentity(definitionId, blockId, node, definition = null)
{
	return markRaw({
		definitionId,
		blockId,
		node: toRaw(node),
		definition: toRaw(definition),
	});
}

export function resolveOriginalNode(identity, resolve)
{
	if (!identity)
	{
		return null;
	}

	const target = resolve(identity.definitionId);
	if (!target || toRaw(target.definition) !== identity.definition
		|| (target.definition?.id ?? null) !== identity.definitionId)
	{
		return null;
	}

	const node = target.blocks.find((block) => block.id === identity.blockId);
	if (!node)
	{
		return null;
	}

	// A node the canvas moved is still the captured one: the identity follows it, so the writes that
	// change its fields next keep finding it.
	followNodeMoves(identity);
	if (toRaw(node) !== identity.node && isMovedNode(identity.node, node))
	{
		const moved = toRaw(node);
		movedNodes.set(identity.node, moved);
		// The canvas may give back an object the node had before: what it was moved to then is not the next one.
		movedNodes.delete(moved);
		followNodeMoves(identity);
	}

	return toRaw(node) === identity.node ? node : null;
}

// The object the canvas gave a node when it moved it, kept by the object it replaced. A move confirmed
// for one identity holds for every other one on an earlier object of the node, even when a save has
// written its fields into the moved object since and it no longer looks like a move of theirs.
const movedNodes = new WeakMap();

function followNodeMoves(identity)
{
	let node = identity.node;
	while (movedNodes.has(node))
	{
		const next = movedNodes.get(node);
		carryAppliedSaves(node, next);
		node = next;
	}

	if (node !== identity.node)
	{
		Object.assign(identity, { node });
	}
}

const GEOMETRY_KEYS = new Set(['position', 'dimensions']);

// The engine reports a moved node as a new object holding the very fields of the old one, only where it
// stands differs. Anything else under the same id is another node.
export function isMovedNode(previous, next)
{
	const before = toRaw(previous);
	const after = toRaw(next);
	if (!before || !after || before === after || before.id !== after.id)
	{
		return false;
	}

	const keys = new Set([...Object.keys(before), ...Object.keys(after)]);

	return [...keys].every((key) => GEOMETRY_KEYS.has(key) || toRaw(before[key]) === toRaw(after[key]));
}

// Saves written into a node, kept by the node itself: the panel that made a save may be closed by the
// time an older save of the same node is answered, and that answer must not undo the newer one. Revisions
// come from one sequence: a save takes one when it begins and another when it is written into the node.
let lastSaveRevision = 0;
const appliedSaves = new WeakMap();

export function nextSaveRevision()
{
	lastSaveRevision += 1;

	return lastSaveRevision;
}

// When the last save was written into the node.
export function appliedSaveRevisionOf(identity)
{
	return appliedSaves.get(identity?.node)?.revision ?? 0;
}

// Whether a save that began later than the given one is already written into the node.
export function isSaveSuperseded(identity, saveRevision)
{
	return (appliedSaves.get(identity?.node)?.began ?? 0) > saveRevision;
}

export function markSaveApplied(identity, saveRevision)
{
	const revision = nextSaveRevision();
	if (identity?.node)
	{
		appliedSaves.set(identity.node, {
			revision,
			began: Math.max(saveRevision, appliedSaves.get(identity.node)?.began ?? 0),
		});
	}

	return revision;
}

// Several identities may hold the node object the canvas replaced: each one that follows the move brings
// what was written into it, and none takes back what the new object already has.
function carryAppliedSaves(previous, next)
{
	const before = appliedSaves.get(previous);
	if (!before)
	{
		return;
	}

	const after = appliedSaves.get(next);
	appliedSaves.set(next, {
		revision: Math.max(before.revision, after?.revision ?? 0),
		began: Math.max(before.began, after?.began ?? 0),
	});
}

export function advanceNodeIdentity(identity, node, blockId = node?.id)
{
	if (identity && toRaw(node) === identity.node && node.id === blockId)
	{
		Object.assign(identity, { blockId });
	}
}

export function createPanelSessionState()
{
	return {
		panelGeneration: 0,
		saveRequestId: 0,
		activeSaveRequestId: null,
		sourceNodeIdentity: null,
	};
}

export const panelSessionActions = {
	invalidatePanelSession()
	{
		this.panelGeneration += 1;
		this.activeSaveRequestId = null;
		this.isSaving = false;
		this.sourceNodeIdentity = null;
	},
	capturePanelSession()
	{
		return {
			generation: this.panelGeneration,
			definitionId: this.blockDefinitionId,
			blockId: this.block?.id ?? this.nodeSettings?.blockId,
			block: toRaw(this.block),
		};
	},
	isPanelCurrent(session)
	{
		return session?.generation === this.panelGeneration
			&& session.definitionId === this.blockDefinitionId
			&& session.blockId === (this.block?.id ?? this.nodeSettings?.blockId)
			&& session.block === toRaw(this.block);
	},
	beginSave(context)
	{
		const request = { requestId: ++this.saveRequestId, panelGeneration: this.panelGeneration, context };
		this.activeSaveRequestId = request.requestId;
		this.isSaving = true;

		return request;
	},
	isSaveOwner(request)
	{
		return request?.panelGeneration === this.panelGeneration
			&& request.requestId === this.activeSaveRequestId;
	},
	finishSave(request)
	{
		if (this.isSaveOwner(request))
		{
			this.isSaving = false;
			this.activeSaveRequestId = null;
		}
	},
};

export function copySaveInput(value)
{
	if (value instanceof Map)
	{
		return Object.fromEntries([...value].map(([key, item]) => [key, copySaveInput(item)]));
	}

	if (Type.isArray(value))
	{
		return value.map((item) => copySaveInput(item));
	}

	if (Type.isPlainObject(value))
	{
		return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, copySaveInput(item)]));
	}

	return value;
}

export function saveSettingsMaps(settings)
{
	return {
		...settings,
		rules: new Map(Object.entries(settings.rules ?? {})),
		relations: new Map(Object.entries(settings.relations ?? {})),
		actions: new Map(Object.entries(settings.actions ?? {})),
	};
}

export function isSaveContinuationCurrent(store, request)
{
	return store.isPanelCurrent(request.context.session)
		&& request.panelGeneration === store.panelGeneration
		&& request.requestId === store.saveRequestId;
}
