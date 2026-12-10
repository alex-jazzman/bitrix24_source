import { BUFFER_LIMIT } from './const';
import { type MediaLogRecord } from './types';

export class RecordBuffer
{
	#limit: number;
	#records: MediaLogRecord[] = [];
	#dropped: number = 0;

	constructor(limit: number = BUFFER_LIMIT)
	{
		this.#limit = limit;
	}

	push(record: MediaLogRecord): void
	{
		this.#records.push(record);
		this.#trim();
	}

	unshiftAll(records: MediaLogRecord[]): void
	{
		this.#records.unshift(...records);
		this.#trim();
	}

	drain(): MediaLogRecord[]
	{
		const records = this.#records;
		this.#records = [];

		if (this.#dropped > 0 && records.length > 0)
		{
			records[0] = { ...records[0], dropped: this.#dropped };
			this.#dropped = 0;
		}

		return records;
	}

	clear(): void
	{
		this.#records = [];
		this.#dropped = 0;
	}

	#trim(): void
	{
		const excess = this.#records.length - this.#limit;
		if (excess > 0)
		{
			this.#records.splice(0, excess);
			this.#dropped += excess;
		}
	}
}
