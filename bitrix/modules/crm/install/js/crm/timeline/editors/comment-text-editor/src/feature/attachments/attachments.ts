import { type CommentEditorConfig } from '../../infrastructure/service/comment-editor-config/types';

type AttachmentId = number | string;

export function resolveAttachmentIds(
	attachedIds: AttachmentId[],
	removedIds: AttachmentId[],
	addedIds: AttachmentId[],
): AttachmentId[]
{
	const removed: Set<string> = new Set(removedIds.map((id: AttachmentId) => String(id)));
	const seen: Set<string> = new Set();
	const result: AttachmentId[] = [];

	[...attachedIds, ...addedIds].forEach((id: AttachmentId) => {
		const key = String(id);
		if (removed.has(key) || seen.has(key))
		{
			return;
		}

		seen.add(key);
		result.push(id);
	});

	return result;
}

export function isEditBlocked(config: CommentEditorConfig): boolean
{
	return (
		config.missingAttachedIds.length > 0
		|| config.missingInlineReferences.length > 0
		|| config.sizedStubInlineReferences.length > 0
	);
}
