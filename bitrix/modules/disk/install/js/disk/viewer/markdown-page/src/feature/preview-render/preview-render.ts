import {
	NetworkErrorCode,
	type PreviewData,
	type ServiceResult,
} from '../../infrastructure/service/markdown-editor/types';
import { type Scheduler } from '../../lib/scheduler/scheduler';
import { encodeSource } from '../../lib/source-codec/source-codec';

/** What the preview column shows for the text it was asked about. */
export type PreviewOutcome = {
	kind: 'rendered',
	html: string,
	diagrams: string[],
	// the text the render was made of
	text: string,
} | {
	kind: 'too-large',
	// `render` - over the limit of the render; `preview` - over the threshold of the preview only
	reason: 'preview' | 'render',
} | {
	kind: 'failed',
	code: string,
};

export type PreviewRenderOptions = {
	scheduler: Scheduler,
	getText: () => string,
	// the file starts with a BOM: it is sent and counted in the size as the file would be written
	hasBom: boolean,
	// the limit of the render in bytes of UTF-8, the BOM included
	maxBytes: number,
	// the threshold of the preview in the same bytes; absent or above `maxBytes` - `maxBytes` is the threshold
	previewMaxBytes?: number,
	delayMs?: number,
	send: (contentBase64: string) => Promise<ServiceResult<PreviewData>>,
	onOutcome: (outcome: PreviewOutcome) => void,
};

const DefaultDelayMs = 400;
const BomBytes = 3;

/** The size of the text as the file would be written: UTF-8, the BOM included. */
export function sourceBytes(text: string, hasBom: boolean): number
{
	return new TextEncoder().encode(text).length + (hasBom ? BomBytes : 0);
}

/**
 * Renders the text of the editor for the preview column (AC-002, AC-007, AC-008, AC-012): not more often than
 * once per the delay, the delay after a change at the latest; one request in flight, the changes made during it
 * go with the next one. The same text is not sent twice in a row; a text over the threshold is not sent at all.
 * After `stop()` no request is sent and no answer reaches `onOutcome`.
 */
export class PreviewRender
{
	#scheduler: Scheduler;
	#getText: () => string;
	#hasBom: boolean;
	#maxBytes: number;
	#previewMaxBytes: number;
	#delayMs: number;
	#send: (contentBase64: string) => Promise<ServiceResult<PreviewData>>;
	#onOutcome: (outcome: PreviewOutcome) => void;

	#isRunning: boolean = false;
	// grows with each start and stop: an answer of an older run is dropped
	#run: number = 0;
	#timerId: number | null = null;
	#isInFlight: boolean = false;
	// a render fell due while a request was in flight
	#isDue: boolean = false;
	// the text the column shows or is about to show; null - nothing of the current run
	#lastSentText: string | null = null;
	#lastSentAt: number = 0;

	constructor(options: PreviewRenderOptions)
	{
		this.#scheduler = options.scheduler;
		this.#getText = options.getText;
		this.#hasBom = options.hasBom;
		this.#maxBytes = options.maxBytes;
		this.#previewMaxBytes = Math.min(options.previewMaxBytes ?? options.maxBytes, options.maxBytes);
		this.#delayMs = options.delayMs ?? DefaultDelayMs;
		this.#send = options.send;
		this.#onOutcome = options.onOutcome;
	}

	/** Renders the current text right away, even the one sent before a stop. */
	start(): void
	{
		this.#cancelTimer();
		this.#run++;
		this.#isRunning = true;
		this.#isInFlight = false;
		this.#isDue = false;
		this.#lastSentText = null;
		this.#render();
	}

	/** The text may have changed: it is rendered the delay later, the changes until then go with it. */
	notifyChange(): void
	{
		if (!this.#isRunning || this.#timerId !== null)
		{
			return;
		}

		if (this.#isInFlight)
		{
			this.#isDue = true;

			return;
		}

		this.#schedule(this.#delayMs);
	}

	stop(): void
	{
		this.#cancelTimer();
		this.#run++;
		this.#isRunning = false;
		this.#isInFlight = false;
		this.#isDue = false;
	}

	#schedule(delayMs: number): void
	{
		this.#timerId = this.#scheduler.setTimeout(() => {
			this.#timerId = null;
			this.#render();
		}, delayMs);
	}

	#render(): void
	{
		if (!this.#isRunning)
		{
			return;
		}

		if (this.#isInFlight)
		{
			this.#isDue = true;

			return;
		}

		const text = this.#getText();
		if (text === this.#lastSentText)
		{
			return;
		}

		const size = sourceBytes(text, this.#hasBom);
		if (size > this.#previewMaxBytes)
		{
			// the column shows the message, not a render: the same text back under the limit is rendered again
			this.#lastSentText = null;
			this.#onOutcome({ kind: 'too-large', reason: size > this.#maxBytes ? 'render' : 'preview' });

			return;
		}

		this.#lastSentText = text;
		this.#lastSentAt = this.#scheduler.now();
		this.#isInFlight = true;
		void this.#request(text, this.#run);
	}

	async #request(text: string, run: number): Promise<void>
	{
		let result: ServiceResult<PreviewData> | null = null;
		try
		{
			result = await this.#send(encodeSource(text, this.#hasBom));
		}
		catch
		{
			// the service never rejects; a sender that does is a failure of the network
			result = null;
		}

		if (run !== this.#run)
		{
			return;
		}

		this.#isInFlight = false;
		if (result?.success === true)
		{
			this.#onOutcome({ kind: 'rendered', html: result.data.html, diagrams: result.data.diagrams, text });
		}
		else
		{
			// the next change tries again, even back to this very text
			this.#lastSentText = null;
			this.#onOutcome({ kind: 'failed', code: result?.error.code ?? NetworkErrorCode });
		}

		if (run !== this.#run || !this.#isDue)
		{
			return;
		}

		this.#isDue = false;
		const wait = this.#lastSentAt + this.#delayMs - this.#scheduler.now();
		if (wait > 0)
		{
			this.#schedule(wait);
		}
		else
		{
			this.#render();
		}
	}

	#cancelTimer(): void
	{
		if (this.#timerId !== null)
		{
			this.#scheduler.clearTimeout(this.#timerId);
			this.#timerId = null;
		}
	}
}
