import { THROTTLE_WINDOW_MS, THROTTLED_EVENTS } from './const';
import { type MediaLogRecord } from './types';

type ThrottleWindow = {
	startedAt: number,
	suppressed: number,
};

export class Throttle
{
	#windowMs: number;
	#clock: () => number;
	#windows: Map<string, ThrottleWindow> = new Map();

	constructor(windowMs: number = THROTTLE_WINDOW_MS, clock: () => number = Date.now)
	{
		this.#windowMs = windowMs;
		this.#clock = clock;
	}

	admit(record: MediaLogRecord): MediaLogRecord | null
	{
		if (!this.#isThrottled(record))
		{
			return record;
		}

		const key = `${record.event}|${record.kind ?? ''}`;
		const now = this.#clock();
		const current = this.#windows.get(key);
		if (current && now - current.startedAt < this.#windowMs)
		{
			current.suppressed++;

			return null;
		}

		this.#windows.set(key, { startedAt: now, suppressed: 0 });

		return current && current.suppressed > 0 ? { ...record, suppressed: current.suppressed } : record;
	}

	#isThrottled(record: MediaLogRecord): boolean
	{
		return THROTTLED_EVENTS.some((rule) => {
			return rule.event === record.event && (rule.source === undefined || rule.source === record.source);
		});
	}
}
