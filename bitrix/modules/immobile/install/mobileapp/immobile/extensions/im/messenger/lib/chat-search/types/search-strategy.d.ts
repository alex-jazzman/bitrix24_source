import { DialogId } from '../../../types/common';
import { RecentSearchResult } from './server-search-service';

/** Runtime class of `debug/prism`; the extension ships no typings. */
interface PerfPoint
{
	start(): PerfPoint;
	startPoint(key: string, label?: string): void;
	endPoint(key: string, extra?: object): void;
	end(): void;
}

declare global
{
	interface LocalSearchStrategy
	{
		search(opts: Partial<SearchOptions>): Promise<Array<string>>;
		/** Optional, used for pre-warming sub-flows like mention membership. */
		preload?(payload: object): Promise<Array<string>>;
	}

	interface ServerSearchStrategy
	{
		search(words: Array<string>, query: string): Promise<RecentSearchResult>;
		loadRecent(): Promise<Array<string>>;
		saveItemToRecent(dialogId: DialogId): Promise<unknown>;
	}

	/** Owns the whole state of the messages section: it never renders and only hands out a snapshot. */
	interface MessageSearchStrategy
	{
		search(words: Array<string>, query: string, point?: PerfPoint): Promise<void>;
		loadNext(point?: PerfPoint): Promise<void>;
		setSort(sort: MessageSearchSort): Promise<void>;
		retry(): Promise<void>;
		abort(): void;
		reset(): void;
		removeItem(messageId: number): void;
		getState(): MessageSearchState;
	}
}

export {};
