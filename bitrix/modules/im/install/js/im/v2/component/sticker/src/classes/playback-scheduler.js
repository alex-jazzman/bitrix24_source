import { type PlaybackSurfaceValue } from 'im.v2.const';

/**
 * What a sticker is told about its player: it may play once it holds one, and it draws its frame
 * once the player is taken away.
 */
export type PlaybackListener = {
	onPlaybackGranted: () => void,
	onPlaybackRevoked: () => void,
};

// a sticker waiting for a player or holding one, together with the surface it plays on
type PlaybackRequest = {
	listener: PlaybackListener,
	surface: PlaybackSurfaceValue,
};

/**
 * A browser gives out a limited number of media decoders, and WebKit stops playing past sixteen
 * elements at once: the sixteen are the ceiling of the page, whatever the browser, because a
 * refusal of a player on our surfaces is final and a sticker refused one draws its frame for good.
 * The budget is shared by every surface at once rather than split between them - a split would
 * keep players idle whenever a single surface is open. The surfaces compete for it instead, and
 * the surface a sticker plays on decides who gives a player up: see PlaybackSurface.
 */
export const MAX_PLAYING_STICKERS = 16;

/**
 * The ceiling is what the browser refuses past, not what the machine plays with ease: a sticker is
 * up to 512x512 at 30 frames a second, and sixteen of them ask a decoder for some 126 million pixels
 * a second on top of drawing the page. So the budget of the page is measured by its cores - two
 * players a core, since a core decodes a couple of such streams without the scrolling paying for
 * it - and only reaches the ceiling on machines with cores to spare. A page keeps a few players
 * whatever the machine: fewer would leave the picker itself mostly still.
 */
export const MIN_PLAYING_STICKERS = 4;
const PLAYERS_PER_CORE = 2;
// a browser that does not tell its cores is taken for the common four-core machine
const FALLBACK_CORES = 4;

export function getPlaybackBudget(cores: ?number = navigator.hardwareConcurrency): number
{
	const knownCores: number = Number.isInteger(cores) && cores > 0 ? cores : FALLBACK_CORES;

	return Math.min(MAX_PLAYING_STICKERS, Math.max(MIN_PLAYING_STICKERS, knownCores * PLAYERS_PER_CORE));
}

/**
 * Hands out the players of the page. The messenger may show far more animated stickers than the
 * browser can play at once - the feed, the picker over it, the tab strip of the picker and the form
 * over them all - so every animated sticker asks here before it plays, and the ones past the budget
 * draw their frame until a player is free.
 *
 * The surface says who gives a player up. Past the budget the player is taken from the surface
 * standing lowest, and a sticker of a surface below every player held is refused one outright, so
 * a sticker arriving in the feed leaves an open picker alone. Among stickers of one surface the
 * newest request wins over the oldest: a sticker that has just come into view is the one the user
 * is looking at, while the oldest playing one is most likely out of sight by now. A player let go
 * of goes to the highest surface waiting for one, and there to the sticker that lost its own last,
 * for the same reason.
 */
export class PlaybackScheduler
{
	#limit: number;
	// in the order the players were given out
	#playing: PlaybackRequest[] = [];
	// in the order the players were taken away
	#waiting: PlaybackRequest[] = [];

	constructor(limit: number = MAX_PLAYING_STICKERS)
	{
		this.#limit = limit;
	}

	/**
	 * Gives the sticker a player, taking it away from the oldest sticker of the lowest surface
	 * playing when none is free. Answers false when every player is held above the surface that
	 * asks: the sticker keeps its frame and is left waiting for a player to come back to it.
	 */
	acquire(listener: PlaybackListener, surface: PlaybackSurfaceValue): boolean
	{
		this.#drop(listener);
		const request: PlaybackRequest = { listener, surface };

		if (this.#playing.length < this.#limit)
		{
			this.#playing.push(request);

			return true;
		}

		const yielding: PlaybackRequest = this.#lowestPlaying();
		if (yielding.surface > surface)
		{
			this.#waiting.push(request);

			return false;
		}

		this.#playing = this.#playing.filter((item: PlaybackRequest) => item !== yielding);
		this.#waiting.push(yielding);
		yielding.listener.onPlaybackRevoked();
		this.#playing.push(request);

		return true;
	}

	/**
	 * Takes the player of the sticker back, whether it was playing or waiting, and hands a freed
	 * player to the highest surface waiting for one - there, to the sticker that lost its own last.
	 */
	release(listener: PlaybackListener): void
	{
		const wasPlaying: boolean = this.isPlaying(listener);
		this.#drop(listener);

		if (!wasPlaying || this.#waiting.length === 0)
		{
			return;
		}

		const next: PlaybackRequest = this.#takeNextWaiting();
		this.#playing.push(next);
		next.listener.onPlaybackGranted();
	}

	getLimit(): number
	{
		return this.#limit;
	}

	isPlaying(listener: PlaybackListener): boolean
	{
		return this.#playing.some((item: PlaybackRequest) => item.listener === listener);
	}

	getPlayingCount(): number
	{
		return this.#playing.length;
	}

	getWaitingCount(): number
	{
		return this.#waiting.length;
	}

	// the oldest sticker of the lowest surface: the one the user is least likely to be looking at
	#lowestPlaying(): PlaybackRequest
	{
		return this.#playing.reduce(
			(lowest: PlaybackRequest, item: PlaybackRequest) => (item.surface < lowest.surface ? item : lowest),
		);
	}

	// the last to have lost its player among the highest surface waiting
	#takeNextWaiting(): PlaybackRequest
	{
		const next: PlaybackRequest = this.#waiting.reduce(
			(highest: PlaybackRequest, item: PlaybackRequest) => (item.surface >= highest.surface ? item : highest),
		);
		this.#waiting = this.#waiting.filter((item: PlaybackRequest) => item !== next);

		return next;
	}

	#drop(listener: PlaybackListener): void
	{
		this.#playing = this.#playing.filter((item: PlaybackRequest) => item.listener !== listener);
		this.#waiting = this.#waiting.filter((item: PlaybackRequest) => item.listener !== listener);
	}
}

// one budget for the whole page: the surfaces share the decoders of one browser on one machine
export const playbackScheduler: PlaybackScheduler = new PlaybackScheduler(getPlaybackBudget());
