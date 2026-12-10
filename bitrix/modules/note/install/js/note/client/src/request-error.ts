import { Type } from 'main.core';

// Wire values of the module's refusal codes. Their source of truth is the server dictionary
// Bitrix\Note\Infrastructure\Controller\ErrorCodeDictionary - keep both sides in step.
export const ACCESS_DENIED_CODE = 'NOTE_ACCESS_DENIED';
export const LICENSE_BLOCKED_CODE = 'NOTE_LICENSE_BLOCKED';

// The knowledge base behind a public link holds more documents than one tree may carry. Named here
// rather than in the public layer of note.app because the reader of the tree lives in this module
// and has to recognise the refusal it gets back.
export const EXTERNAL_ACCESS_TREE_TOO_LARGE_CODE = 'NOTE_EXTERNAL_ACCESS_TREE_TOO_LARGE';

// A request that never reached the controller: main.core reports it in the very same errors[] slot.
export const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
// A rejection that is not a server answer at all (broken shape, an exception on the way).
export const INVALID_RESPONSE_CODE = 'NOTE_INVALID_RESPONSE';
// A public action called with no scope of a link. Has no twin in the server dictionary on purpose:
// the request never leaves the browser, because a scope-less public call is a defect of ours and
// the server would answer it with a refusal that reads as "the link is dead".
export const PUBLIC_SCOPE_MISSING_CODE = 'NOTE_PUBLIC_SCOPE_MISSING';
// A combat action called from the public circuit. Has no twin in the server dictionary either, and
// for a stronger reason than the one above: such a request must not exist at all. The server would
// answer it with "log in", which reads as a portal problem instead of as the defect of ours it is.
export const COMBAT_ACTION_IN_PUBLIC_CODE = 'NOTE_COMBAT_ACTION_IN_PUBLIC';
// A public action asked for an address instead of a request. No twin in the server dictionary for
// the same reason as the two above: the address is never built, so the server never sees it.
export const PUBLIC_ACTION_IN_URL_CODE = 'NOTE_PUBLIC_ACTION_IN_URL';

const ACCESS_DENIED_CODES: Set<string> = new Set([ACCESS_DENIED_CODE, LICENSE_BLOCKED_CODE]);
const REQUEST_FAILURE_CODES: Set<string> = new Set([NETWORK_ERROR_CODE, INVALID_RESPONSE_CODE]);

type ServerAnswer = Record<string, unknown>;

function errorList(response: ServerAnswer): unknown[]
{
	return Array.isArray(response.errors) ? response.errors : [];
}

function extractCodes(response: ServerAnswer): string[]
{
	return errorList(response)
		.map((item: unknown): string => (Type.isPlainObject(item) ? String(item.code ?? '') : ''))
		// '0' is what an Error left without a code answers with - the absence of a code, not a code
		// named zero. Keeping it would hand callers a value that matches nothing.
		.filter((code: string): boolean => code !== '' && code !== '0')
	;
}

// The payload the server attaches to a typed refusal (how long a rate-limited action stays refused,
// for one): the code alone is not actionable. Taken from the entry that named the first code, so the
// payload always belongs to the refusal `code` reports; anything but an object is no payload.
function extractCustomData(response: ServerAnswer | null, code: string): Record<string, unknown> | null
{
	if (response === null || code === '')
	{
		return null;
	}

	const entry = errorList(response).find(
		(item: unknown): boolean => Type.isPlainObject(item) && String(item.code ?? '') === code,
	);
	const customData = Type.isPlainObject(entry) ? entry.customData : null;

	return Type.isPlainObject(customData) ? customData as Record<string, unknown> : null;
}

function extractMessage(response: ServerAnswer): string
{
	const described = errorList(response).find(
		(item: unknown): boolean => Type.isPlainObject(item) && Type.isStringFilled(item.message),
	);

	if (Type.isPlainObject(described) && Type.isStringFilled(described.message))
	{
		return described.message;
	}

	return Type.isStringFilled(response.message) ? response.message : '';
}

/**
 * The single failure type of note.client. Every caller reads the refusal from here instead
 * of digging into `errors[0]` itself: the whole list of codes is kept, because a refusal is not
 * guaranteed to come first and matching only the first code loses it silently.
 */
export class NoteRequestError extends Error
{
	codes: string[];
	code: string;
	response: ServerAnswer | null;
	customData: Record<string, unknown> | null;
	isAccessDenied: boolean;
	isRequestFailure: boolean;

	constructor(message: string, codes: string[] = [], response: ServerAnswer | null = null)
	{
		super(message);

		this.name = 'NoteRequestError';
		this.codes = codes;
		this.code = codes.length > 0 ? codes[0] : '';
		this.response = response;
		this.customData = extractCustomData(response, this.code);
		this.isAccessDenied = codes.some((code: string): boolean => ACCESS_DENIED_CODES.has(code));
		// Never both: a refusal by rights is an answer of the controller, not a failure of the request.
		this.isRequestFailure = !this.isAccessDenied
			&& codes.some((code: string): boolean => REQUEST_FAILURE_CODES.has(code));
	}

	static fromRejection(rejection: unknown): NoteRequestError
	{
		if (rejection instanceof NoteRequestError)
		{
			return rejection;
		}

		if (Type.isPlainObject(rejection))
		{
			return new NoteRequestError(extractMessage(rejection), extractCodes(rejection), rejection);
		}

		const message = rejection instanceof Error && Type.isStringFilled(rejection.message)
			? rejection.message
			: '';

		return new NoteRequestError(message, [INVALID_RESPONSE_CODE], null);
	}
}
