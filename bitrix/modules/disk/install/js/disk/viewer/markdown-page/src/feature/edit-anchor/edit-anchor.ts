import {
	buildSyncMap,
	type LinePosition,
	type Measurement,
	type TopLevelBlocks,
} from '../../lib/block-map/block-map';

/** A place in the measured document: the block of the measurement and the share of its height (0..1). */
export type DocumentAnchor = {
	index: number,
	fraction: number,
};

/** The first block not above the top of the view; a top in the gap before a block is the start of that block. */
export function readDocumentAnchor(measurement: Measurement, scrollTop: number): DocumentAnchor | null
{
	const { blocks } = measurement;
	if (blocks.length === 0)
	{
		return null;
	}

	let index = blocks.findIndex((block) => block.bottom > scrollTop);
	if (index === -1)
	{
		index = blocks.length - 1;
	}

	const block = blocks[index];
	const height = block.bottom - block.top;
	const fraction = height > 0 ? (scrollTop - block.top) / height : 0;

	return { index, fraction: Math.min(1, Math.max(0, fraction)) };
}

/** The same block and share at another measurement, of another width say. */
export function anchorToScrollTop(measurement: Measurement, anchor: DocumentAnchor): number
{
	const { blocks } = measurement;
	if (blocks.length === 0)
	{
		return 0;
	}

	const block = blocks[Math.min(Math.max(0, anchor.index), blocks.length - 1)];

	return block.top + anchor.fraction * (block.bottom - block.top);
}

/**
 * The line of the editor at the anchor, by the map of the scroll sync; while the tree of the editor is not complete
 * the tail maps proportionally, so the line there is approximate.
 */
export function editorLineForAnchor(
	blocks: TopLevelBlocks,
	measurement: Measurement,
	anchor: DocumentAnchor,
): LinePosition
{
	return buildSyncMap(blocks, measurement).toEditorLine(anchorToScrollTop(measurement, anchor));
}

export function anchorForEditorLine(
	blocks: TopLevelBlocks,
	measurement: Measurement,
	line: LinePosition,
): DocumentAnchor
{
	const y = buildSyncMap(blocks, measurement).toDocY(line);

	return readDocumentAnchor(measurement, y) ?? { index: 0, fraction: 0 };
}
