import { Fragment, Slice, type Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Type } from 'main.core';
import { createUploadToken } from '../services/web-upload-registry';

const FILE_NODE_TYPES = new Set(['imageAttachment', 'fileAttachment', 'video']);
const TRANSIENT_ATTRS = [
	'documentId',
	'showUrl',
	'downloadUrl',
	'viewerAttrs',
	'unavailable',
	'diffState',
	'uploadToken',
	'uploadStatus',
	'uploadError',
];

type NormalizeTransferredFileNodesOptions = {
	currentDocumentId?: number | null,
	preserveUnpersisted?: boolean,
	onDropUnpersisted?: () => void,
};

function isPositiveInteger(value: mixed): boolean
{
	return Number.isInteger(value) && value > 0;
}

function isInternalFileNode(node: ProseMirrorNode): boolean
{
	return FILE_NODE_TYPES.has(node.type.name);
}

function getDefaultAttributeValue(node: ProseMirrorNode, attributeName: string): mixed
{
	return node.type.defaultAttrs?.[attributeName]
		?? node.type.spec.attrs?.[attributeName]?.default
		?? null
	;
}

function hasPermanentId(node: ProseMirrorNode): boolean
{
	return isPositiveInteger(node.attrs.fileId) || isPositiveInteger(node.attrs.diskObjectId);
}

function isStandaloneVideo(node: ProseMirrorNode): boolean
{
	return node.type.name === 'video'
		&& !hasPermanentId(node)
		&& Type.isStringFilled(node.attrs.src)
		&& node.attrs.uploadToken === null
		&& (node.attrs.uploadStatus === null || node.attrs.uploadStatus === 'ready')
	;
}

function belongsToDocument(node: ProseMirrorNode, documentId: number | null): boolean
{
	return documentId !== null && Number(node.attrs.documentId) === documentId;
}

function normalizeNode(
	node: ProseMirrorNode,
	options: NormalizeTransferredFileNodesOptions,
): ProseMirrorNode | null
{
	// A pasted upload field is a field of its own: with the token of the copied one it would share its upload and
	// its BitrixGPT chat. A field moved by drag keeps its token, it is the same field.
	if (node.type.name === 'uploadAsset' && options.preserveUnpersisted !== true)
	{
		return node.type.create({ ...node.attrs, uploadToken: createUploadToken() }, node.content, node.marks);
	}

	if (isInternalFileNode(node) && !hasPermanentId(node) && !isStandaloneVideo(node))
	{
		if (options.preserveUnpersisted === true)
		{
			return node;
		}

		options.onDropUnpersisted?.();

		return null;
	}

	let content = node.content;
	let contentChanged = false;
	if (node.childCount > 0)
	{
		const children = [];
		node.forEach((child) => {
			const normalizedChild = normalizeNode(child, options);
			if (normalizedChild)
			{
				children.push(normalizedChild);
			}
			contentChanged = contentChanged || normalizedChild !== child;
		});

		if (contentChanged)
		{
			content = Fragment.fromArray(children);
		}
	}

	if (
		!isInternalFileNode(node)
		|| isStandaloneVideo(node)
		|| belongsToDocument(node, options.currentDocumentId ?? null)
	)
	{
		if (!contentChanged)
		{
			return node;
		}

		return node.type.createAndFill(node.attrs, content, node.marks) ?? node.copy(content);
	}

	const attrs = { ...node.attrs };
	for (const attributeName of TRANSIENT_ATTRS)
	{
		attrs[attributeName] = getDefaultAttributeValue(node, attributeName);
	}

	if (node.type.name === 'video')
	{
		attrs.src = getDefaultAttributeValue(node, 'src');
	}

	return node.type.create(attrs, content, node.marks);
}

function getOpenDepth(node: ProseMirrorNode | null, edge: 'start' | 'end'): number
{
	let depth = 0;
	let currentNode = node;
	while (currentNode && !currentNode.isLeaf)
	{
		depth++;
		currentNode = edge === 'start' ? currentNode.firstChild : currentNode.lastChild;
	}

	return depth;
}

export function normalizeTransferredFileNodes(
	slice: Slice,
	options: NormalizeTransferredFileNodesOptions = {},
): Slice
{
	let changed = false;
	const nodes = [];

	slice.content.forEach((node) => {
		const normalizedNode = normalizeNode(node, options);
		if (normalizedNode)
		{
			nodes.push(normalizedNode);
		}
		changed = changed || normalizedNode !== node;
	});
	if (!changed)
	{
		return slice;
	}

	const content = Fragment.fromArray(nodes);

	return new Slice(
		content,
		Math.min(slice.openStart, getOpenDepth(content.firstChild, 'start')),
		Math.min(slice.openEnd, getOpenDepth(content.lastChild, 'end')),
	)
	;
}
