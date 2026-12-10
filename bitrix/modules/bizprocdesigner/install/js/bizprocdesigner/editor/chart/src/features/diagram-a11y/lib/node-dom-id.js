/**
 * The only owner of the DOM ids of the diagram accessibility: the root of a node, the hidden
 * description of its relations and the diagram summary. Nobody else builds these strings - a reader
 * of a node element asks `findNodeElement` for it and never assembles the id on its own.
 *
 * The block id is encoded before it becomes part of an id: every character outside
 * `[A-Za-z0-9_-]` is replaced with `.<hex of its code point>.`. The dot is outside the kept set
 * itself, so the encoding is one-to-one, and the result holds no whitespace whatever the block id
 * is. The prefixes differ right after `bizprocdesigner-`, so a node id never equals a relations id.
 */

const NODE_DOM_ID_PREFIX = 'bizprocdesigner-node-';
const RELATIONS_DOM_ID_PREFIX = 'bizprocdesigner-relations-';

export const DIAGRAM_SUMMARY_DOM_ID: string = 'bizprocdesigner-diagram-summary';

const KEPT_CHARACTER = /^[\w-]$/;

function encodeBlockId(blockId: string): string
{
	let encoded = '';

	for (const character of String(blockId))
	{
		encoded += KEPT_CHARACTER.test(character)
			? character
			: `.${character.codePointAt(0).toString(16)}.`
		;
	}

	return encoded;
}

export function getNodeDomId(blockId: string): string
{
	return NODE_DOM_ID_PREFIX + encodeBlockId(blockId);
}

export function getNodeRelationsDomId(blockId: string): string
{
	return RELATIONS_DOM_ID_PREFIX + encodeBlockId(blockId);
}

/**
 * The element is looked up by the current block id each time: after `updateBlockId` the node is
 * mounted under a new id, and a reference kept from before points to an element that is gone.
 */
export function findNodeElement(blockId: string, doc: Document = document): ?HTMLElement
{
	return doc.getElementById(getNodeDomId(blockId)) ?? null;
}
