import { Extension, Type } from 'main.core';

import { AnalyticsElement, AnalyticsTool, type AnalyticsElementValue } from './const';

const PRESET_TOOL_MAP: Record<string, string> = {
	sync: AnalyticsTool.sync,
};

const ERROR_STATUS_PREFIX = 'error_';
const UNKNOWN_ERROR_CODE = 'UNKNOWN_ERROR';

// the boundary of the accident log, which keeps the code itself - so the limit is applied
// before the prefix, not to the resulting status
const ERROR_CODE_MAX_LENGTH = 90;

export type ToggleMicrophoneCommand = {
	source?: AnalyticsElementValue;
	muted: boolean;
	applied: boolean;
};

export function getCallTool(): string
{
	const presetCode = Extension.getSettings('call.core').get('activePresetCode', '');

	return PRESET_TOOL_MAP[presetCode] ?? AnalyticsTool.im;
}

/**
 * A command that did not reach the device library is not reported at all. The microphone push-to-talk
 * closes is not reported either - only the one it opens is.
 */
export function shouldSendToggleMicrophone(command: ToggleMicrophoneCommand): boolean
{
	if (!command.applied)
	{
		return false;
	}

	return !(command.source === AnalyticsElement.pushToTalk && command.muted);
}

/**
 * Names a failure code for the status field. There is no dictionary of codes: the recording service
 * is external and sends whatever it has.
 */
export function toAnalyticsErrorStatus(errorCode?: unknown): string
{
	if (!Type.isStringFilled(errorCode))
	{
		return `${ERROR_STATUS_PREFIX}${UNKNOWN_ERROR_CODE}`;
	}

	// A camelCase code carries its word boundaries in the case alone, and upper-casing destroys them:
	// NotAllowedError would come out NOTALLOWEDERROR. Making the boundaries explicit first keeps them.
	// The second rule separates an acronym from the word after it, so HTTPError becomes HTTP_ERROR.
	// Both rules stay linear on purpose: the code is free text of any length from an external service,
	// and a rule matching the whole run of capitals (`[A-Z]+`) backtracks once per starting position,
	// so a long run of capitals would hold the main thread for seconds. Matching the single letter
	// before the word gives the same insertion point. The head is cut before rewriting for the same
	// reason - a separator only lengthens the string, so twice the limit already decides the result.
	const normalized = errorCode
		.slice(0, ERROR_CODE_MAX_LENGTH * 2)
		.replaceAll(/([\da-z])([A-Z])/g, '$1_$2')
		.replaceAll(/([A-Z])([A-Z][a-z])/g, '$1_$2')
		.toUpperCase()
		.replaceAll(/[^\dA-Z]/g, '_')
		.slice(0, ERROR_CODE_MAX_LENGTH);

	return `${ERROR_STATUS_PREFIX}${normalized}`;
}

export function safeDecode(value: string): string
{
	if (!value || !Type.isString(value))
	{
		return value;
	}

	if (!value.includes('%'))
	{
		return value;
	}

	try
	{
		const decoded = decodeURIComponent(value);

		if (decoded.includes('%25') || (decoded !== value && decoded.includes('%')))
		{
			return decodeURIComponent(decoded);
		}

		return decoded;
	}
	catch
	{
		return value;
	}
}

// The whitespace of a server code is normalized at the source (Util.getCallConnectionErrorCode), but a
// code that arrives percent-encoded ('internal%20error') passes that step untouched and safeDecode turns
// it back into a space. Normalizing here, after decoding, keeps one code to one status on the dashboard.
export function buildErrorStatus(errorCode: string): string
{
	return safeDecode(`error_${errorCode}`).replaceAll(/\s+/g, '_');
}

export function normalizeChatId(chatId: string | undefined): string | number
{
	if (!chatId)
	{
		return 0;
	}

	return chatId.includes('chat') ? chatId.replace('chat', '') : chatId;
}

/**
 * A half of a surrogate pair left alone is a valid string everywhere but in
 * `encodeURIComponent`, which throws on it - and ui.analytics encodes the payload inside the
 * handler of the caller, so the throw aborts that handler: the one of a failed call before it
 * releases the local stream. The free text of a failure or of a reconnect comes from the media
 * server and the browser, and JSON may spell an unpaired half (`"\uD800"`) that survives parsing,
 * so the halves go before the cut: the cut itself can only split a pair at the boundary, never in
 * the middle.
 */
export function dropUnpairedSurrogates(value: string): string
{
	// Spreading walks code points: a whole pair arrives as one two-unit string, a lone half as one.
	return [...value]
		.filter((character) => character.length > 1 || !/[\uD800-\uDFFF]/.test(character))
		.join('');
}

/**
 * `slice` cuts by UTF-16 code units, so the limit can fall between the halves of a surrogate
 * pair - an emoji on the boundary - and leave a lone surrogate in the value. `encodeURIComponent`
 * throws on such a string, and ui.analytics encodes the payload inside the handler of the caller:
 * the throw would abort that handler instead of merely losing the event. The orphaned half is
 * dropped, so a cut through a pair yields one character less than the limit. Halves the value
 * carried on its own are already gone by here - `dropUnpairedSurrogates`.
 */
export function cutKeepingSurrogatePairWhole(value: string, maxLength: number): string
{
	// A trailing high surrogate is the opening half of a pair whose closing half was just cut off.
	return value.slice(0, maxLength).replace(/[\uD800-\uDBFF]$/, '');
}
