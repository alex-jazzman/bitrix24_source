import { Type } from 'main.core';
import { ref, toValue } from 'ui.vue3';
import { useBlockDiagram, useHistory } from 'bizprocdesigner.block-diagram';

import { diagramStore as useDiagramStore, COMMENT_COLOR_NAMES, COMMENT_TEXT_LIMIT } from '../../../entities/blocks';
import { type BlockId } from '../../../shared/types';

export type CommentPatch = {
	commentText?: string,
	commentColorName?: string,
};

export type UseEditComment = {
	canEditComment: () => boolean,
	isEditing: (blockId: BlockId) => boolean,
	enter: (blockId: BlockId) => void,
	exit: (blockId: BlockId) => void,
	commit: (blockId: BlockId, patch: CommentPatch) => void,
};

// Only one comment is edited at a time: the click outside of the one in editing ends it.
const editingBlockId = ref(null);

const BMP_MAX = 0xFFFF;

function truncateText(text: string): string
{
	if (text.length <= COMMENT_TEXT_LIMIT)
	{
		return text;
	}

	// A code point above the BMP starting at the last kept unit would be cut in half.
	const isCut = text.codePointAt(COMMENT_TEXT_LIMIT - 1) > BMP_MAX;

	return text.slice(0, isCut ? COMMENT_TEXT_LIMIT - 1 : COMMENT_TEXT_LIMIT);
}

// The single way into editing a comment node. The rights are checked here and not by the widget: the
// body of the node is rendered always, the panel is only hidden under the write lock, and a gesture
// on the body must not inherit the way in.
export const useEditComment = (): UseEditComment => {
	const { getBlockById, updateBlock, isDisabledBlockDiagram } = useBlockDiagram();
	const { makeSnapshot } = useHistory();
	const diagram = useDiagramStore();

	// The write lock keeps the editor from opening over a version the user is merely viewing, the
	// disabled diagram covers the layout animation that rewrites the very model the node is written to.
	const canEditComment = (): boolean => !diagram.isWriteLocked && !toValue(isDisabledBlockDiagram);

	const isEditing = (blockId: BlockId): boolean => editingBlockId.value === blockId;

	const enter = (blockId: BlockId): void => {
		if (!canEditComment())
		{
			return;
		}

		editingBlockId.value = blockId;
	};

	const exit = (blockId: BlockId): void => {
		if (editingBlockId.value === blockId)
		{
			editingBlockId.value = null;
		}
	};

	// One call is one step of the history: the widget writes the text once, when the session ends,
	// and a colour on its own.
	const commit = (blockId: BlockId, patch: CommentPatch): void => {
		if (!canEditComment())
		{
			return;
		}

		const block = getBlockById(blockId);
		if (!block)
		{
			return;
		}

		const node = { ...block.node };
		if (Type.isString(patch.commentText))
		{
			node.commentText = truncateText(patch.commentText);
		}

		if (COMMENT_COLOR_NAMES.includes(patch.commentColorName))
		{
			node.commentColorName = patch.commentColorName;
		}

		if (node.commentText === block.node?.commentText && node.commentColorName === block.node?.commentColorName)
		{
			return;
		}

		updateBlock({ ...block, node });
		// The change of the node is a change of the block: it is marked as unpublished like any other.
		diagram.updateBlockTimestamp(block);
		void makeSnapshot();
		void diagram.saveDraftWithStatus();
	};

	return {
		canEditComment,
		isEditing,
		enter,
		exit,
		commit,
	};
};
