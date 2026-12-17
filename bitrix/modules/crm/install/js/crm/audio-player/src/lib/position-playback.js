import { bind, unbind } from 'main.core';

type PlaybackRequest = {
	source: HTMLAudioElement,
	seconds: number,
	phase: 'metadata' | 'seek' | 'play',
	resolve: (played: boolean) => void,
	cleanup: Array<() => void>,
};

type PlaybackOptions = {
	onPosition?: (source: HTMLAudioElement) => void,
	onFinish?: (played: boolean) => void,
};

export class PositionPlayback
{
	#request: PlaybackRequest | null = null;
	#options: PlaybackOptions;

	constructor(options: PlaybackOptions = {})
	{
		this.#options = options;
	}

	playFrom(source: HTMLAudioElement | null | void, seconds: number): Promise<boolean>
	{
		this.cancel();
		if (!source || !Number.isSafeInteger(seconds) || seconds < 0)
		{
			this.#options.onFinish?.(false);

			return Promise.resolve(false);
		}

		return new Promise((resolve) => {
			const request: PlaybackRequest = { source, seconds, phase: 'metadata', resolve, cleanup: [] };
			this.#request = request;
			this.#listen(request, 'error', () => this.#finish(request, false));
			this.#listen(request, 'abort', () => this.#finish(request, false));
			for (const name of ['loadedmetadata', 'durationchange', 'canplay'])
			{
				this.#listen(request, name, () => this.#seek(request));
			}
			this.#listen(request, 'seeked', () => {
				if (request.phase === 'seek' && !source.seeking)
				{
					void this.#play(request);
				}
			});
			this.#seek(request);
		});
	}

	cancel(): void
	{
		if (this.#request)
		{
			this.#finish(this.#request, false);
		}
	}

	#listen(request: PlaybackRequest, name: string, handler: () => void): void
	{
		bind(request.source, name, handler);
		request.cleanup.push(() => unbind(request.source, name, handler));
	}

	#seek(request: PlaybackRequest): void
	{
		const { source, seconds, phase } = request;
		if (
			this.#request !== request
			|| phase !== 'metadata'
			|| source.readyState < 1
			|| Number.isNaN(source.duration)
		)
		{
			return;
		}

		if (Number.isFinite(source.duration) && seconds > source.duration)
		{
			this.#finish(request, false);

			return;
		}

		try
		{
			request.phase = 'seek';
			source.currentTime = seconds;
			this.#options.onPosition?.(source);
			if (!source.seeking)
			{
				void this.#play(request);
			}
		}
		catch
		{
			this.#finish(request, false);
		}
	}

	async #play(request: PlaybackRequest): Promise<void>
	{
		const { source, seconds, phase } = request;
		if (this.#request !== request || phase !== 'seek')
		{
			return;
		}

		if (Math.abs(source.currentTime - seconds) > 0.01)
		{
			this.#finish(request, false);

			return;
		}

		request.phase = 'play';
		try
		{
			await source.play();
			this.#finish(request, true);
		}
		catch
		{
			this.#finish(request, false);
		}
	}

	#finish(request: PlaybackRequest, played: boolean): void
	{
		if (this.#request !== request)
		{
			return;
		}

		this.#request = null;
		request.cleanup.forEach((cleanup) => cleanup());
		if (!played)
		{
			request.source.pause();
		}
		this.#options.onFinish?.(played);
		request.resolve(played);
	}
}
