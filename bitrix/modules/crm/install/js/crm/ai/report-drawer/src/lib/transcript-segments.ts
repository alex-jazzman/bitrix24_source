import { Type } from 'main.core';

import { type TranscriptTurn } from '../types';

export function parseTranscriptTime(value: unknown): number | null
{
	if (!Type.isString(value))
	{
		return null;
	}

	const match = /^(\d+):([0-5]\d)(?::([0-5]\d))?$/.exec(value);
	if (match === null || match[0] !== value)
	{
		return null;
	}

	const seconds = match[3] === undefined
		? Number(match[1]) * 60 + Number(match[2])
		: Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])
	;

	return Number.isSafeInteger(seconds) ? seconds : null;
}

export function formatTranscriptTime(seconds: number): string
{
	const minutes = Math.floor(seconds / 60);
	const remainder = String(seconds % 60).padStart(2, '0');
	if (seconds < 3600)
	{
		return `${String(minutes).padStart(2, '0')}:${remainder}`;
	}

	return `${Math.floor(seconds / 3600)}:${String(minutes % 60).padStart(2, '0')}:${remainder}`;
}

export function normalizeTranscriptTime(value: unknown): string | null
{
	const seconds = parseTranscriptTime(value);

	return seconds === null ? null : formatTranscriptTime(seconds);
}

export function prepareTranscriptSegments(segments: unknown): TranscriptTurn[] | null
{
	if (!Type.isArrayFilled(segments))
	{
		return null;
	}

	const turns: TranscriptTurn[] = [];
	for (const segment of segments)
	{
		if (!Type.isObjectLike(segment) || Type.isArray(segment))
		{
			return null;
		}

		const { text, startTime, endTime } = segment;
		if (!Type.isString(text) || text.trim() === '')
		{
			return null;
		}

		const startSeconds = parseTranscriptTime(startTime);
		const endSeconds = parseTranscriptTime(endTime);
		if (startSeconds === null || endSeconds === null)
		{
			return null;
		}

		turns.push({ startSeconds, endSeconds, text });
	}

	return turns;
}
