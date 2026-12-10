import { Type } from 'main.core';

import type { TranscriptTurn } from '../types';

export function normalizeTranscriptTime(value: unknown): string | null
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

	const firstPart = Number(match[1]);
	const hasHours = match[3] !== undefined;
	const minutes = hasHours ? firstPart * 60 + Number(match[2]) : firstPart;
	if (!Number.isSafeInteger(minutes))
	{
		return null;
	}

	const seconds = hasHours ? match[3] : match[2];

	return `${String(minutes).padStart(2, '0')}:${seconds}`;
}

export function prepareTranscriptSegments(segments: unknown): TranscriptTurn[] | null
{
	if (!Type.isArrayFilled(segments))
	{
		return null;
	}

	const participants = new Map<string | null, Map<string, number>>();
	const turns: TranscriptTurn[] = [];
	let participantCount = 0;

	for (const segment of segments)
	{
		if (!Type.isObjectLike(segment) || Type.isArray(segment))
		{
			return null;
		}

		const { speaker, text, startTime, trackId = null } = segment;
		if (!Type.isString(speaker) || speaker.trim() === ''
			|| !Type.isString(text) || text.trim() === ''
			|| (trackId !== null && !Type.isString(trackId)))
		{
			return null;
		}

		const normalizedTime = normalizeTranscriptTime(startTime);
		if (normalizedTime === null)
		{
			return null;
		}

		let trackParticipants = participants.get(trackId);
		if (trackParticipants === undefined)
		{
			trackParticipants = new Map();
			participants.set(trackId, trackParticipants);
		}

		let participantNumber = trackParticipants.get(speaker);
		if (participantNumber === undefined)
		{
			participantCount++;
			participantNumber = participantCount;
			trackParticipants.set(speaker, participantNumber);
		}

		const previousTurn = turns[turns.length - 1];
		if (previousTurn?.participantNumber === participantNumber)
		{
			previousTurn.text += ` ${text}`;
		}
		else
		{
			turns.push({ participantNumber, startTime: normalizedTime, text });
		}
	}

	return turns;
}
