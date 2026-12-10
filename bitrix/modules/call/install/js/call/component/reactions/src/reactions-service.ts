import { Type } from 'main.core';
import { Reaction } from 'ui.reaction.item';

import { isReducedMotion } from './motion';
import { cutAuthorName, hasConsistentAuthor, isVisibleReaction } from './reaction-catalog';
import { DEFAULT_FLOAT_DURATION_MS, ReactionsOverlay } from './reactions-overlay';

// names the tint a reacting tile wears; the cards of both paths place the layer themselves
import './css/tile.css';

/** A `UserModel` of call.view, typed locally so this extension does not depend on the view. */
export type ReactionTarget = {
	id: number,
	name: string,
	reactionState: ReactionBadgeState | null,
};

export type ReactionBadgeState = {
	reactionId: string,
	// when the reaction landed on the tile: the card counts its flash from here
	startedAt: number,
	expiresAt: number,
	// the card owns the size; without one BADGE_FALLBACK_ICON_SIZE applies
	renderIcon: (size?: number) => HTMLElement,
};

export type IncomingReaction = {
	senderId: number | string,
	reactionId: string,
	userId?: number | string,
	firstName?: string,
	lastName?: string,
};

// every value has a default: an empty bootstrap must not turn the ceiling into zero
export type ReactionsSettings = {
	sendThrottleMs?: number,
	floatDurationMs?: number,
	maxOnScreen?: number,
	maxQueue?: number,
};

export type ReactionsServiceOptions = {
	container: HTMLElement,
	settings?: ReactionsSettings,
	getCurrentUserId: () => number,
	// null for a guest, whose name only the event body carries
	getUserModel?: (userId: number | string | null | undefined) => ReactionTarget | null,
	sendToCall?: (reactionId: string) => void,
	// fire and forget: nothing waits for the answer
	countUse?: (reactionId: string, source: string) => void,
};

const DEFAULT_SEND_THROTTLE_MS = 600;

/** Used while the card is not laid out yet; same fallback as the mobile overlay. */
const BADGE_FALLBACK_ICON_SIZE = 48;

/** Long enough for a slow media server round trip, short enough not to eat the same reaction sent from another device. */
const SELF_ECHO_TTL_MS = 10000;

/**
 * Own echo is deduplicated by what this tab has shown, never by author id:
 * two tabs of one account are two participants and must see each other's reactions.
 */
export class ReactionsService
{
	#options: ReactionsServiceOptions;
	#settings: ReactionsSettings;
	#overlay: ReactionsOverlay;

	#lastSentAt: number = 0;
	#pendingSelfEchoes: Array<{ reactionId: string, ts: number }> = [];
	#badgeTimers: Set<number> = new Set();
	#badgeIconDrops: Set<() => void> = new Set();

	constructor(options: ReactionsServiceOptions)
	{
		this.#options = options;
		this.#settings = options.settings ?? {};
		this.#overlay = new ReactionsOverlay({
			container: options.container,
			floatDurationMs: this.#settings.floatDurationMs,
			maxOnScreen: this.#settings.maxOnScreen,
			maxQueue: this.#settings.maxQueue,
		});
	}

	/** The throttle boundary is inclusive; a throttled click is dropped silently. */
	send(reactionId: string, source: string): boolean
	{
		if (!isVisibleReaction(reactionId))
		{
			return false;
		}

		const throttleMs = Type.isNumber(this.#settings.sendThrottleMs)
			? this.#settings.sendThrottleMs
			: DEFAULT_SEND_THROTTLE_MS;

		const now = Date.now();
		if (throttleMs > 0 && (now - this.#lastSentAt) < throttleMs)
		{
			return false;
		}
		this.#lastSentAt = now;

		this.#pendingSelfEchoes.push({ reactionId, ts: now });
		this.#showLocalReaction(reactionId);

		this.#options.sendToCall?.(reactionId);
		this.#options.countUse?.(reactionId, source);

		return true;
	}

	/**
	 * Everything from the wire passes here: unknown ids, empty payloads and reactions without a consistent author
	 * are dropped, the author check going first so a spoofed reaction cannot consume our own pending echo.
	 */
	receive(payload: IncomingReaction): boolean
	{
		if (!payload || !isVisibleReaction(payload.reactionId))
		{
			return false;
		}

		if (!hasConsistentAuthor(payload))
		{
			return false;
		}

		if (this.#isCurrentUser(payload.senderId) && this.#takeSelfEcho(payload.reactionId))
		{
			return false;
		}

		const target = this.#resolveTarget(payload);

		return this.#show(payload.reactionId, target.id, target.name, target.model);
	}

	destroy(): void
	{
		this.#badgeTimers.forEach((timer) => clearTimeout(timer));
		this.#badgeTimers.clear();
		[...this.#badgeIconDrops].forEach((drop) => drop());
		this.#badgeIconDrops.clear();
		this.#pendingSelfEchoes = [];
		this.#overlay.destroy();
	}

	#showLocalReaction(reactionId: string): void
	{
		const currentUserId = this.#options.getCurrentUserId();
		const model = this.#options.getUserModel?.(currentUserId) ?? null;

		this.#show(reactionId, currentUserId, cutAuthorName(model?.name), model);
	}

	/** A reaction the feed has dropped gets no badge either: the badge is not bounded by the feed ceiling otherwise. */
	#show(reactionId: string, authorId: number | string, authorName: string, model: ReactionTarget | null): boolean
	{
		if (!this.#overlay.show({ reactionId, authorId, authorName }))
		{
			return false;
		}

		this.#setBadge(model, reactionId);

		return true;
	}

	/** Degradable: speaker layouts and webinars have no tile for most participants, and the feed already shows it. */
	#setBadge(model: ReactionTarget | null, reactionId: string): void
	{
		if (!model)
		{
			return;
		}

		// a rebuilt grid asks for the icon again, so one reaction may own several players; all go down together
		const icons: Reaction[] = [];
		const dropIcons = (): void => {
			icons.splice(0).forEach((icon) => icon.destroy());
		};

		const startedAt = Date.now();
		const state: ReactionBadgeState = {
			reactionId,
			startedAt,
			expiresAt: startedAt + this.#getBadgeDurationMs(),
			renderIcon: (size?: number): HTMLElement => {
				const icon = new Reaction({
					name: reactionId,
					size: Type.isNumber(size) && size > 0 ? size : BADGE_FALLBACK_ICON_SIZE,
					animation: { animate: !isReducedMotion(), infinite: false },
				});
				icons.push(icon);

				return icon.render();
			},
		};

		model.reactionState = state;

		const timer = setTimeout(() => {
			this.#badgeTimers.delete(timer);
			this.#badgeIconDrops.delete(dropIcons);
			dropIcons();
			// a newer reaction of the same participant owns the tile now and keeps it
			if (model.reactionState === state)
			{
				model.reactionState = null;
			}
		}, this.#getBadgeDurationMs());

		this.#badgeTimers.add(timer);
		this.#badgeIconDrops.add(dropIcons);
	}

	#getBadgeDurationMs(): number
	{
		return Type.isNumber(this.#settings.floatDurationMs) && this.#settings.floatDurationMs > 0
			? this.#settings.floatDurationMs
			: DEFAULT_FLOAT_DURATION_MS;
	}

	/** No pending echo means the reaction came from another device of the same account. */
	#takeSelfEcho(reactionId: string): boolean
	{
		const now = Date.now();
		this.#pendingSelfEchoes = this.#pendingSelfEchoes.filter((echo) => (now - echo.ts) <= SELF_ECHO_TTL_MS);

		const index = this.#pendingSelfEchoes.findIndex((echo) => echo.reactionId === reactionId);
		if (index === -1)
		{
			return false;
		}

		this.#pendingSelfEchoes.splice(index, 1);

		return true;
	}

	#isCurrentUser(senderId: number | string): boolean
	{
		// ids come as numbers from the engine and as strings from server payloads
		return String(senderId) === String(this.#options.getCurrentUserId());
	}

	/** The author is the sender only; the roster names a portal participant, the body names a guest. */
	#resolveTarget(payload: IncomingReaction): { id: number | string, name: string, model: ReactionTarget | null }
	{
		const model = this.#options.getUserModel?.(payload.senderId) || null;

		if (model && Type.isStringFilled(model.name))
		{
			return { id: model.id, name: cutAuthorName(model.name), model };
		}

		const fromBody = [payload.firstName, payload.lastName]
			.filter((part) => Type.isStringFilled(part))
			.join(' ');

		return {
			id: model?.id ?? payload.senderId,
			name: cutAuthorName(fromBody),
			model,
		};
	}
}
