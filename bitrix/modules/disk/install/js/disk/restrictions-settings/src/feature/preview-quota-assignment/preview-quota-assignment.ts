import {
	MAX_PREVIEW_BATCH_SIZE,
	previewAssignment,
} from '../../infrastructure/service/quota/quota';
import { type AssignmentPreview } from '../../model/quota-list/types';

// The contract names two distinct existing limits at most: one already tells they are all the same.
const MAX_EXISTING_SIZES = 2;

/**
 * Tells what assigning the limit to the whole selection would do, writing nothing.
 *
 * The selection has no ceiling of its own, and the server counts a preview over a bounded batch,
 * so the selection is sent batch by batch, one after another, and the answers are added up into one.
 * A batch that fails fails the preview: an answer about a part of the selection would be read as an
 * answer about all of it.
 */
export async function previewQuotaAssignment(userIds: number[], quotaGb: number): Promise<AssignmentPreview>
{
	let preview: AssignmentPreview = {
		activeUserIds: [],
		excluded: [],
		existingCount: 0,
		existingSizes: [],
		belowUsageCount: 0,
		unknownUsageCount: 0,
	};

	for (const chunk of toChunks(userIds, MAX_PREVIEW_BATCH_SIZE))
	{
		// eslint-disable-next-line no-await-in-loop -- batches go one after another, not at once
		preview = merge(preview, await previewAssignment(chunk, quotaGb));
	}

	return preview;
}

function merge(total: AssignmentPreview, part: AssignmentPreview): AssignmentPreview
{
	const existingSizes = [...new Set([...total.existingSizes, ...part.existingSizes])]
		.sort((left: number, right: number): number => left - right)
		.slice(0, MAX_EXISTING_SIZES);

	return {
		activeUserIds: [...total.activeUserIds, ...part.activeUserIds],
		excluded: [...total.excluded, ...part.excluded],
		existingCount: total.existingCount + part.existingCount,
		existingSizes,
		belowUsageCount: total.belowUsageCount + part.belowUsageCount,
		unknownUsageCount: total.unknownUsageCount + part.unknownUsageCount,
	};
}

export function toChunks(userIds: number[], size: number): number[][]
{
	const chunks: number[][] = [];
	for (let start = 0; start < userIds.length; start += size)
	{
		chunks.push(userIds.slice(start, start + size));
	}

	return chunks;
}
