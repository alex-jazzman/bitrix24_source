import { REFRESH_DELAY_JITTER_MS, REFRESH_DELAY_MIN_MS } from './constants';

// What a push can make stale, one key per read behind it.
export const RefreshKey = Object.freeze({
	SHARED: 'shared',
	FAVORITES: 'favorites',
	SUBSCRIPTIONS: 'subscriptions',
	FAVORITES_COUNT: 'favoritesCount',
	SUBSCRIPTIONS_COUNT: 'subscriptionsCount',
	// The list of bases: on screen in the panel and its rail, and the rights of the tree are read off it.
	COLLECTIONS: 'collections',
});

// The rights of one base: a key per base, so a burst about one of them is answered by one read of it.
export function collectionAccessKey(collectionId: number): string
{
	return `collectionAccess:${Number(collectionId)}`;
}

export type RefreshCoordinator = {
	mark: (key: string) => void,
	onSectionOpen: (key: string) => void,
	onPageVisible: () => void,
	isMarked: (key: string) => boolean,
	generationOf: (key: string) => number,
	settle: (key: string, generation: number) => void,
	destroy: () => void,
};

// Every re-read a push asks for goes through here. A push only marks what it touched; the read follows
// 1-3 s later if the reader can see it, and every push landing in that window is answered by the same
// read. Nothing is read for a closed section, a key that is not on screen (the other mode of the block)
// or a background tab: the mark waits for the section, the mode or the tab, and is answered then by one
// read.
//
// Each mark raises the generation of its key, and a read covers the generation it set out at: a mark
// landing while it is on the wire leaves the key marked, and one more read follows. A failed read leaves
// the mark as it was. A read of the same data made elsewhere (a list answer carrying the counters)
// settles the generation it covered, and the read of its own is not made.
export function createRefreshCoordinator({
	isOpen,
	isPageVisible,
	isKeyActive = () => true,
	read,
	random = Math.random,
}: {
	isOpen: (key: string) => boolean,
	isPageVisible: () => boolean,
	isKeyActive?: (key: string) => boolean,
	read: (key: string) => Promise<void>,
	random?: () => number,
}): RefreshCoordinator
{
	const generations: Map<string, number> = new Map();
	const settled: Map<string, number> = new Map();
	const timers: Map<string, number> = new Map();
	const reading: Set<string> = new Set();
	let destroyed = false;

	const generationOf = (key: string): number => generations.get(key) ?? 0;
	const isMarked = (key: string): boolean => generationOf(key) > (settled.get(key) ?? 0);
	const canRead = (key: string): boolean => isPageVisible() && isOpen(key) && isKeyActive(key);

	const settle = (key: string, generation: number): void => {
		settled.set(key, Math.max(generation, settled.get(key) ?? 0));
	};

	const cancel = (key: string): void => {
		clearTimeout(timers.get(key));
		timers.delete(key);
	};

	function schedule(key: string): void
	{
		// The window opens with the first push and is not moved by the next ones, so a burst is read
		// once and still within 1-3 s of its start.
		if (destroyed || timers.has(key) || !canRead(key))
		{
			return;
		}

		const delay = REFRESH_DELAY_MIN_MS + Math.floor(random() * REFRESH_DELAY_JITTER_MS);
		timers.set(key, setTimeout(() => {
			timers.delete(key);
			void flush(key);
		}, delay));
	}

	async function flush(key: string): Promise<void>
	{
		cancel(key);
		// A read on the wire is never joined by a second one: it is followed by one if it did not cover
		// the newest mark.
		if (destroyed || reading.has(key) || !isMarked(key) || !canRead(key))
		{
			return;
		}

		const generation = generationOf(key);
		reading.add(key);
		try
		{
			await read(key);
			settle(key, generation);
		}
		catch (error)
		{
			console.error('[NOTE PULL SIDEBAR] re-read failed', key, error);

			return;
		}
		finally
		{
			reading.delete(key);
		}

		if (isMarked(key))
		{
			schedule(key);
		}
	}

	return {
		mark: (key: string): void => {
			if (destroyed)
			{
				return;
			}

			generations.set(key, generationOf(key) + 1);
			schedule(key);
		},
		// The reader asked for it by opening the section or the mode, so there is nothing to wait for.
		onSectionOpen: (key: string): void => {
			void flush(key);
		},
		onPageVisible: (): void => {
			for (const key of generations.keys())
			{
				void flush(key);
			}
		},
		isMarked,
		generationOf,
		settle,
		destroy: (): void => {
			destroyed = true;
			for (const key of timers.keys())
			{
				cancel(key);
			}
		},
	};
}
