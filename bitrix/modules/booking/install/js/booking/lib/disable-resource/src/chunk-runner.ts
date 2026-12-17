import { type BookingsChunkResult } from 'booking.feature.resources';

import { type ChunkProgress } from './chunk-progress';

export enum ChunkOutcome {
	Done = 'done',
	Stopped = 'stopped',
	Stalled = 'stalled',
	Failed = 'failed',
}

export type ChunkRunResult = {
	outcome: ChunkOutcome,
	processed: number,
	applied: number,
};

export type ChunkRunnerOptions = {
	total: number,
	/** beginning of the window the walk runs over, as the counter of the period answered with it */
	fromTs: number,
	progress: ChunkProgress,
	runChunk: (cursor: number | null, fromTs: number) => Promise<BookingsChunkResult | null>,
};

export class ChunkRunner
{
	#options: ChunkRunnerOptions;
	#cursor: number | null = null;
	#fromTs: number;
	#processed: number = 0;
	#applied: number = 0;
	#isStopped: boolean = false;

	constructor(options: ChunkRunnerOptions)
	{
		this.#options = options;
		this.#fromTs = options.fromTs;
	}

	async run(): Promise<ChunkRunResult>
	{
		this.#options.progress.start(this.#options.total, this.#stop);

		try
		{
			return this.#finish(await this.#walk());
		}
		finally
		{
			this.#options.progress.close();
		}
	}

	async #walk(): Promise<ChunkOutcome>
	{
		// The stop is read between requests only: a chunk already on its way is waited out.
		while (!this.#isStopped)
		{
			const chunk = await this.#options.runChunk(this.#cursor, this.#fromTs);
			if (chunk === null)
			{
				return ChunkOutcome.Failed;
			}

			this.#take(chunk);

			if (chunk.isDone)
			{
				// Chunks follow booking ids, not time: only a whole walk that changed nothing means a replacement with no room.
				return this.#applied === 0 && this.#processed > 0 ? ChunkOutcome.Stalled : ChunkOutcome.Done;
			}
		}

		return ChunkOutcome.Stopped;
	}

	#take(chunk: BookingsChunkResult): void
	{
		this.#cursor = chunk.cursor;
		this.#fromTs = chunk.fromTs;
		this.#processed += chunk.processed;
		this.#applied += chunk.applied;

		// The total was counted before the walk and the period could have grown since, so the counter is capped.
		this.#options.progress.update(Math.min(this.#processed, this.#options.total));
	}

	#finish(outcome: ChunkOutcome): ChunkRunResult
	{
		return {
			outcome,
			processed: this.#processed,
			applied: this.#applied,
		};
	}

	#stop = (): void => {
		this.#isStopped = true;
	};
}
