/**
 * What `checkCompactChatCreationAvailability` found out: `available` - the right to create a group chat is
 * confirmed, `unavailable` - its absence is confirmed, `unknown` - it could not be checked.
 */
export const CompactChatCreationAvailability = {
	available: 'available',
	unavailable: 'unavailable',
	unknown: 'unknown',
} as const;

export type CompactChatCreationAvailabilityValue = typeof CompactChatCreationAvailability[
	keyof typeof CompactChatCreationAvailability
];

/**
 * Why the compact dialog was not opened: `unavailable` - the public API of the messenger is not available,
 * `busy` - another compact dialog is open or being opened.
 */
export const CompactChatCreationErrorCode = {
	unavailable: 'unavailable',
	busy: 'busy',
} as const;

export type CompactChatCreationErrorCodeValue = typeof CompactChatCreationErrorCode[
	keyof typeof CompactChatCreationErrorCode
];

/**
 * The rejection of `openCompactChatCreation`; `code` is one of `CompactChatCreationErrorCode`.
 */
export class CompactChatCreationError extends Error
{
	readonly code: CompactChatCreationErrorCodeValue;

	constructor(code: CompactChatCreationErrorCodeValue)
	{
		super(`Compact chat creation is ${code}`);
		this.name = 'CompactChatCreationError';
		this.code = code;
	}
}
