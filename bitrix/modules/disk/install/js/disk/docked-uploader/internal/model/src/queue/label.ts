import { Loc, Type } from 'main.core';

import type { QueueView } from './types';

/**
 * Destination of the queue, "Storage · Folder" (the folder half is dropped at the ROOT of a
 * storage, which carries no name of its own). Names travel as a pair, so an unknown storage
 * means the queue names nothing and falls back to the caption the caller offers.
 *
 * Two places name the same queue - the header of its section and its block in the stack of
 * attention blocks - and a queue called differently in the two would break the only tie the
 * block has to a section.
 */
export function queueCaption(queue: QueueView | null, fallbackLabel: string): string
{
	if (queue === null || !Type.isStringFilled(queue.storageName))
	{
		return fallbackLabel;
	}

	if (!Type.isStringFilled(queue.targetFolderName))
	{
		return queue.storageName;
	}

	return Loc.getMessage('DISK_DOCKED_UPLOADER_QUEUE_TARGET', {
		'#STORAGE#': queue.storageName,
		'#FOLDER#': queue.targetFolderName,
	}) ?? queue.storageName;
}

/** Caption of a queue whose destination is unknown: its place in the list. */
export function queuePositionLabel(position: number): string
{
	return Loc.getMessage('DISK_DOCKED_UPLOADER_QUEUE_LABEL', { '#NUMBER#': String(position + 1) }) ?? '';
}

/**
 * Caption of the queue at `position` in `queues`, told apart from the queues before it that
 * go to the same place: several picks into the root of one storage would otherwise stand as
 * identical sections. The first keeps the plain caption, the next ones carry their number
 * among the namesakes - "My Drive", "My Drive (2)". The section header and the block of the
 * queue in the stack both read it from here, over the same list, so they stay alike.
 */
export function queueCaptionAt(queues: QueueView[], position: number): string
{
	const caption = queueCaption(queues[position] ?? null, queuePositionLabel(position));
	let number = 1;
	for (let index = 0; index < position; index++)
	{
		if (queueCaption(queues[index], queuePositionLabel(index)) === caption)
		{
			number++;
		}
	}

	if (number === 1)
	{
		return caption;
	}

	return Loc.getMessage('DISK_DOCKED_UPLOADER_QUEUE_CAPTION_REPEAT', {
		'#CAPTION#': caption,
		'#NUMBER#': String(number),
	}) ?? caption;
}
