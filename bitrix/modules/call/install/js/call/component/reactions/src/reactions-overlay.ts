import { Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { Reaction } from 'ui.reaction.item';

import { isReducedMotion } from './motion';
import { ANNOUNCE_INTERVAL_MS, getReactionTitle } from './reaction-catalog';

import './css/overlay.css';

export type OverlayReaction = {
	reactionId: string,
	authorId: number | string,
	authorName: string,
};

export type ReactionsOverlayOptions = {
	// fullscreen container of the call: a feed in document.body is not rendered in native fullscreen
	container: HTMLElement,
	floatDurationMs?: number,
	maxOnScreen?: number,
	maxQueue?: number,
};

export const DEFAULT_FLOAT_DURATION_MS = 4000;
const DEFAULT_MAX_ON_SCREEN = 20;
const DEFAULT_MAX_QUEUE = 100;

/** The fallback timer covers what animationend misses: reduced motion and a hidden tab. */
const REMOVE_FALLBACK_EXTRA_MS = 1500;

// keep in sync with --bx-call-reactions-overlay-emoji-size (css/overlay.css)
const FEED_ICON_SIZE = 48;
const TEST_ID = 'call-reactions-overlay';

// Box of the emoji; the group around it carries the horizontal place of the reaction (css/overlay.css).
const EMOJI_CLASS = 'bx-call-reactions-overlay__emoji';

/** Matched by name because animationend bubbles from the emoji and the name too; keep in sync with css/overlay.css. */
const FLOAT_ANIMATION_NAME = 'bx-call-reactions-overlay-float';

/** The ceiling is global, not per participant: a large webinar must not flood the screen. */
export class ReactionsOverlay
{
	#container: HTMLElement;
	#root: HTMLElement | null = null;
	#floatDurationMs: number;
	#maxOnScreen: number;
	#maxQueue: number;

	#onScreen: number = 0;
	#lastAnnouncedAt: number = Number.NEGATIVE_INFINITY;
	#queue: OverlayReaction[] = [];
	#timers: Set<number> = new Set();
	// one per reaction on the screen: takes its node, its timer and its player down
	#teardowns: Set<() => void> = new Set();

	constructor(options: ReactionsOverlayOptions)
	{
		this.#container = options.container;
		this.#floatDurationMs = Type.isNumber(options.floatDurationMs) && options.floatDurationMs > 0
			? options.floatDurationMs
			: DEFAULT_FLOAT_DURATION_MS;
		this.#maxOnScreen = Type.isNumber(options.maxOnScreen) && options.maxOnScreen > 0
			? options.maxOnScreen
			: DEFAULT_MAX_ON_SCREEN;
		this.#maxQueue = Type.isNumber(options.maxQueue) && options.maxQueue >= 0
			? options.maxQueue
			: DEFAULT_MAX_QUEUE;
	}

	/** @returns whether the reaction reached the screen or the queue. */
	show(reaction: OverlayReaction): boolean
	{
		if (this.#onScreen >= this.#maxOnScreen)
		{
			if (this.#queue.length >= this.#maxQueue)
			{
				return false;
			}

			this.#queue.push(reaction);

			return true;
		}

		this.#onScreen++;
		this.#render(reaction);

		return true;
	}

	destroy(): void
	{
		// the queue goes first: a teardown must not let a waiting reaction onto a screen being taken down
		this.#queue = [];
		[...this.#teardowns].forEach((teardown) => teardown());
		this.#timers.forEach((timer) => clearTimeout(timer));
		this.#timers.clear();
		this.#onScreen = 0;
		Dom.remove(this.#root);
		this.#root = null;
	}

	#getRoot(): HTMLElement
	{
		if (this.#root?.parentElement)
		{
			return this.#root;
		}

		const root: HTMLElement = Tag.render`<div class="bx-call-reactions-overlay" role="log" aria-live="polite"></div>`;
		Dom.attr(root, {
			'aria-label': Loc.getMessage('CALL_REACTIONS_OVERLAY_ARIA_LABEL'),
			'data-testid': TEST_ID,
		});
		Dom.append(root, this.#container);
		this.#root = root;

		return root;
	}

	#render(reaction: OverlayReaction): void
	{
		const item: HTMLElement = Tag.render`
			<div class="bx-call-reactions-overlay__item">
				<div class="bx-call-reactions-overlay__group">
					<span class="${EMOJI_CLASS}"></span>
					<span class="bx-call-reactions-overlay__author" aria-hidden="true">${Text.encode(reaction.authorName)}</span>
				</div>
			</div>
		`;
		this.#applyAnnouncement(item, reaction);
		Dom.attr(item, {
			'data-testid': `${TEST_ID}-item`,
			'data-reaction-id': reaction.reactionId,
			'data-author-id': String(reaction.authorId),
		});
		Dom.style(item, '--bx-call-reaction-duration', `${this.#floatDurationMs}ms`);
		// a place per reaction, drawn once: a shared column would read as a list
		Dom.style(item, '--bx-call-reactions-overlay-offset', Math.random().toFixed(3));

		const icon = new Reaction({
			name: reaction.reactionId,
			size: FEED_ICON_SIZE,
			animation: { animate: !isReducedMotion(), infinite: false },
		});
		const iconNode = icon.render();
		Dom.attr(iconNode, 'aria-hidden', 'true');
		Dom.append(iconNode, item.querySelector<HTMLElement>(`.${EMOJI_CLASS}`));

		this.#arm(item, icon);
		Dom.append(item, this.#getRoot());
	}

	/** The emoji is a picture and the pill a bare name: the log reads a sentence, and skips what would flood it. */
	#applyAnnouncement(item: HTMLElement, reaction: OverlayReaction): void
	{
		const now = Date.now();
		if (now - this.#lastAnnouncedAt < ANNOUNCE_INTERVAL_MS)
		{
			Dom.attr(item, 'aria-hidden', 'true');

			return;
		}

		this.#lastAnnouncedAt = now;

		const text: HTMLElement = Tag.render`<span class="bx-call-reactions-overlay__text"></span>`;
		text.textContent = Loc.getMessage('CALL_REACTIONS_OVERLAY_ITEM', {
			'#AUTHOR#': reaction.authorName,
			'#REACTION#': getReactionTitle(reaction.reactionId),
		}) ?? '';
		Dom.append(text, item);
	}

	/**
	 * Only the first way out counts: freeing a slot twice would run the feed over its ceiling.
	 * The player goes down too, or a Lottie loop would keep running in a detached node.
	 */
	#arm(item: HTMLElement, icon: Reaction): void
	{
		const teardown = (): void => {
			clearTimeout(timer);
			this.#timers.delete(timer);
			this.#teardowns.delete(teardown);
			Event.unbind(item, 'animationend', onAnimationEnd);
			icon.destroy();
			Dom.remove(item);
		};

		let released = false;
		const release = (): void => {
			if (released)
			{
				return;
			}
			released = true;

			teardown();
			this.#release();
		};

		const onAnimationEnd = (event: AnimationEvent): void => {
			if (event.target === item && event.animationName === FLOAT_ANIMATION_NAME)
			{
				release();
			}
		};

		const timer = setTimeout(release, this.#floatDurationMs + REMOVE_FALLBACK_EXTRA_MS);
		this.#timers.add(timer);
		this.#teardowns.add(teardown);

		Event.bind(item, 'animationend', onAnimationEnd);
	}

	#release(): void
	{
		this.#onScreen = Math.max(this.#onScreen - 1, 0);

		const next = this.#queue.shift();
		if (next)
		{
			this.show(next);
		}
	}
}
