import { Type } from 'main.core';

import { CallOutcome, type CallListRow, type CallOutcomeType } from 'call.component.view.sync-calls-page';

import { type CallLogRawItem } from './call-log-response';

// The only place where the differences between the source and the screen are settled. A pure
// function, so the phrase of the placeholder arrives as a parameter instead of being read here.

// Service values of the server, compared literally: both are English literals in PHP and do not
// depend on the language of the portal.
const SERVICE_CHAT_TITLE = 'Untitled Chat';
const SERVICE_DISPLAY_NAME = 'Unknown';

const OUTGOING = 'outgoing';

const BLANK_AVATAR_FILES: Set<string> = new Set(['blank.gif', 'blank.svg']);

// What the parser of addresses throws away before it reads the address, wherever it stands.
const AVATAR_CONTROL_CHARS = /[\t\n\r]/g;

// The allowed shapes and not a list of the forbidden ones. A path from the root of the portal whose
// second character is neither a slash nor a backslash: both open an address without a scheme -- the
// parser reads a backslash in that position as the second slash of "//host".
const AVATAR_PATH_PATTERN = /^\/(?![/\\])/;
// An https address: a cloud storage hands the file out by one of its own host.
const AVATAR_HTTPS_PATTERN = /^https:\/\//;

// Only completes a path from the root, so that both shapes are read by the same parser.
const AVATAR_PATH_BASE = 'https://portal.invalid';

// The color reaches the style of the row, so only the shape the server is known to send is let in.
const COLOR_PATTERN = /^#[\da-f]{6}$/i;

function rawDuration(item: CallLogRawItem): number
{
	// empty callData has no such field at all
	return 'duration' in item.callData ? item.callData.duration : 0;
}

// The outcome of a call that was talked through, and the side picks it out of the pair: the phrase
// names a direction in words. The status tells the last transition and the type tells the role, and
// a record carries any pair of the two.
function mapTalkedOutcome(isOutgoing: boolean): CallOutcomeType
{
	return isOutgoing ? CallOutcome.Completed : CallOutcome.Answered;
}

function mapOutcome(item: CallLogRawItem): CallOutcomeType
{
	const isOutgoing = item.type === OUTGOING;

	switch (item.status)
	{
		// Whoever joined a call already running carries initiated with the incoming role, so on that
		// side a call that went nowhere was answered all the same. On the outgoing side the duration
		// is the only thing that tells a call that went through from one nobody picked up.
		case 'initiated':
			if (!isOutgoing)
			{
				return CallOutcome.Answered;
			}

			return rawDuration(item) > 0 ? CallOutcome.Completed : CallOutcome.NoAnswer;
		// the phrases of these two name no side, so there is nothing for the type to pick
		case 'missed':
			return CallOutcome.Missed;
		case 'declined':
			return CallOutcome.Declined;
		default:
			return mapTalkedOutcome(isOutgoing);
	}
}

// No positive duration means no duration at all. The outcome is checked for the opposite case: on a
// missed or a declined call the server sends the duration of the talk that went on without the user.
function mapDuration(outcome: CallOutcomeType, duration: number): number | null
{
	const hasTakenPlace = outcome === CallOutcome.Answered || outcome === CallOutcome.Completed;

	return hasTakenPlace && duration > 0 ? duration : null;
}

function mapTitle(item: CallLogRawItem, untitledPhrase: string): string
{
	if (item.sourceType === 'voximplant')
	{
		const data = item.callData;

		if (!('phoneNumber' in data))
		{
			return untitledPhrase;
		}

		if (data.displayName && data.displayName !== SERVICE_DISPLAY_NAME)
		{
			return data.displayName;
		}

		// the number came from the server and is of more use than a placeholder
		return data.phoneNumber || untitledPhrase;
	}

	const data = item.callData;

	if (!('chatId' in data) || !data.title || data.title === SERVICE_CHAT_TITLE)
	{
		return untitledPhrase;
	}

	return data.title;
}

function parseAvatarAddress(address: string): URL | null
{
	// The parser reads a backslash of an https address as a slash, while the avatar component escapes
	// it first: escaped, it no longer ends the host, and the picture would come from another one.
	const isHttpsAddress = AVATAR_HTTPS_PATTERN.test(address) && !address.includes('\\');

	if (!isHttpsAddress && !AVATAR_PATH_PATTERN.test(address))
	{
		return null;
	}

	try
	{
		const url = new URL(address, AVATAR_PATH_BASE);
		const hasCredentials = url.username !== '' || url.password !== '';

		return hasCredentials ? null : url;
	}
	catch
	{
		return null;
	}
}

// The avatar component decodes the address and escapes it again, and both throw on a broken address.
function canBeRecoded(address: string): boolean
{
	try
	{
		encodeURI(decodeURI(address));

		return true;
	}
	catch
	{
		return false;
	}
}

// A path of the portal or an https address of the storage that keeps the file, and nothing else. The
// error is made towards strictness on purpose: it costs a picture, while the error the other way costs
// a request the page did not mean to make.
function mapAvatar(avatar: unknown): string | null
{
	if (!Type.isString(avatar))
	{
		return null;
	}

	// Cut out first, and the cleaned value is the one that goes on: a check over the raw string
	// would guard another address than the one the parser reads.
	const address = avatar.replaceAll(AVATAR_CONTROL_CHARS, '');
	const url = parseAvatarAddress(address);

	if (!url || !canBeRecoded(address))
	{
		return null;
	}

	const fileName = url.pathname.toLowerCase().split('/').pop();

	if (!fileName || BLANK_AVATAR_FILES.has(fileName))
	{
		return null;
	}

	return address;
}

// The format is checked and not a list of allowed values: the palette lives in another module and
// would go stale here without a word. An absent color comes as an empty string.
function mapColor(color: unknown): string | null
{
	if (!Type.isString(color))
	{
		return null;
	}

	return COLOR_PATTERN.test(color) ? color : null;
}

function mapStatusTime(statusTime: string): Date | null
{
	const parsed = new Date(statusTime);

	return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function mapCallLogRow(item: CallLogRawItem, untitledPhrase: string): CallListRow
{
	const outcome = mapOutcome(item);
	// An empty callData is a regular state and not a failure: the row becomes a placeholder and
	// stays in the list, so every field of the chat falls back here.
	const chatData = item.sourceType === 'call' && 'chatId' in item.callData ? item.callData : null;

	return {
		id: item.id,
		outcome,
		title: mapTitle(item, untitledPhrase),
		statusTime: mapStatusTime(item.statusTime),
		duration: mapDuration(outcome, rawDuration(item)),
		avatar: chatData ? mapAvatar(chatData.avatar) : null,
		color: chatData ? mapColor(chatData.color) : null,
		hasFollowUp: chatData?.hasFollowUp ?? false,
	};
}
