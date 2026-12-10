import { type Block, type BlockId, type Port } from '../../../shared/types';

// The part of the node settings store the live view of a complex node reads.
export type ComplexSettingsSource = {
	block: ?Block,
	ports: ?Array<Port>,
	isCurrentBlock: (blockId: BlockId) => boolean,
};

// Whether the settings store holds the LOADED settings of this block, so its rules may answer for the
// node. Deliberately not the current-block check alone: fetchNodeSettings() marks the node as the
// current one before the request and commits the block only after it, so in between the rules are an
// empty map that would report every output of the node as unbound. The committed block tells the two
// states apart.
export const areComplexSettingsLoadedForBlock = (blockId: BlockId, store: ComplexSettingsSource): boolean => {
	return store.block?.id === blockId
		&& store.isCurrentBlock(blockId);
};

// The ports a complex node is drawn by: the ones of the settings panel while it holds the loaded
// settings of this node, the unsaved ones included, and the own ports of the block otherwise. The
// loaded-settings predicate, not the current-block check: while the panel loads the settings of this
// node the store still holds the ports of the one opened before it, and the column of the node would
// be drawn by them until the answer arrives.
export const getLiveComplexPorts = (block: Block, store: ComplexSettingsSource): Array<Port> => {
	const { id, ports } = block;

	return areComplexSettingsLoadedForBlock(id, store)
		? (store.ports ?? ports)
		: ports;
};
