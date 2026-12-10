/* eslint-disable */
type ReactionsPickerOptions = {
	bindElement: HTMLElement;
	targetContainer: HTMLElement;
	onSelect: (reactionId: string, source: string) => boolean | void;
	seed?: string[];
	loadQuickList?: () => Promise<string[]>;
	recentReactions?: string[];
	onOpen?: () => void;
	onClose?: () => void;
	getFallbackFocusElement?: () => HTMLElement | null;
};

type ReactionsServiceOptions = {
	container: HTMLElement;
	settings?: ReactionsSettings;
	getCurrentUserId: () => number;
	getUserModel?: (userId: number | string | null | undefined) => ReactionTarget | null;
	sendToCall?: (reactionId: string) => void;
	countUse?: (reactionId: string, source: string) => void;
};

type ReactionsSettings = {
	sendThrottleMs?: number;
	floatDurationMs?: number;
	maxOnScreen?: number;
	maxQueue?: number;
};

/** A `UserModel` of call.view, typed locally so this extension does not depend on the view. */
type ReactionTarget = {
	id: number;
	name: string;
	reactionState: ReactionBadgeState | null;
};

type ReactionBadgeState = {
	reactionId: string;
	startedAt: number;
	expiresAt: number;
	renderIcon: (size?: number) => HTMLElement;
};

type IncomingReaction = {
	senderId: number | string;
	reactionId: string;
	userId?: number | string;
	firstName?: string;
	lastName?: string;
};

declare namespace BX.Call.Component {
	function cutAuthorName(name: unknown): string;

	/** Order of the extended grid only; the quick row is ordered by the server. */
	function getVisibleReactions(): string[];

	/**
	 * The transport sender is the author: a reaction with no sender, or whose body names someone else, is spoofed.
	 * Senders stamp `senderId` themselves, so this rejects only an inconsistent spoof.
	 */
	function hasConsistentAuthor(reaction: {
		senderId?: unknown;
		userId?: unknown;
	} | null | undefined): boolean;

	function isVisibleReaction(reactionId: unknown): reactionId is string;

	const MAX_AUTHOR_NAME_LENGTH = 48;

	/** Optimistic and session-local: the server owns the order and delivers it on the next opening. */
	function promoteReaction(row: string[], reactionId: string): string[];

	/** c_element values of analytics: the server accepts only this closed set. */
	const ReactionSource: Readonly<{
		quickSet: "quick_set";
		extendedList: "extended_list";
	}>;

	/** Keeps the server order; padding only fills a row the server left short, so the picker shows no gap. */
	function resolveQuickList(items: unknown, fallback?: string[]): string[];

	const GRID_ROW_SIZE = 7;

	const QUICK_ROW_SIZE = 6;

	/** Quick row shown until the server answers with its own order. */
	const REACTION_SEED: string[];

	class ReactionsPicker {
		constructor(options: ReactionsPickerOptions);
		getQuickRow(): string[];
		getRecentReactions(): string[];
		toggle(): void;
		close(): void;
		isShown(): boolean;
		destroy(): void;
	}

	/**
	 * Own echo is deduplicated by what this tab has shown, never by author id:
	 * two tabs of one account are two participants and must see each other's reactions.
	 */
	class ReactionsService {
		constructor(options: ReactionsServiceOptions);
		/** The throttle boundary is inclusive; a throttled click is dropped silently. */
		send(reactionId: string, source: string): boolean;
		/**
		 * Everything from the wire passes here: unknown ids, empty payloads and reactions without a consistent author
		 * are dropped, the author check going first so a spoofed reaction cannot consume our own pending echo.
		 */
		receive(payload: IncomingReaction): boolean;
		destroy(): void;
	}
}
