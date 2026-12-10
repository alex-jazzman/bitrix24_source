/**
 * STORE-01: `sessionStorage['disk.markdownEditor.<fileId>']` = `{hash, leftAt}` of the editing session of
 * the tab. The page leaving by `pagehide` marks it; a load which finds the mark is a reload of the editing
 * tab (AC-061) and releases its own session, a record without the mark is a duplicated tab (AC-055) and
 * keeps the refusal. The hash never restores the editing.
 */

import { Event, Type } from 'main.core';

type ReloadRecord = {
	hash: string,
	leftAt: number | null,
};

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

const KeyPrefix = 'disk.markdownEditor.';

export class ReloadRecords
{
	#storage: StorageLike | null = null;
	#snapshot: Map<number, ReloadRecord> | null = null;

	/** Takes the records the previous page left and clears them; only the first call reads them. */
	capture(storage: StorageLike | null = getSessionStorage(), win: EventTarget | null = getWindow()): void
	{
		if (this.#snapshot !== null)
		{
			return;
		}

		this.#storage = storage;
		this.#snapshot = this.#readAndClear();
		if (win !== null)
		{
			Event.bind(win, 'pageshow', (event: PageTransitionEvent) => {
				if (event.persisted)
				{
					// restored from bfcache: the page did not leave after all
					this.#clearMarks();
				}
			});
		}
	}

	/** The hash of the own session of this tab to release on load; null - none or a duplicated tab. */
	takeReloadHash(fileId: number): string | null
	{
		this.capture();
		const record = this.#snapshot?.get(fileId) ?? null;
		this.#snapshot?.delete(fileId);

		return record !== null && record.leftAt !== null ? record.hash : null;
	}

	rememberSession(fileId: number, hash: string): void
	{
		this.#writeRecord(fileId, { hash, leftAt: null });
	}

	markLeaving(fileId: number, now: number = Date.now()): void
	{
		const record = this.#readRecord(keyOf(fileId));
		if (record !== null)
		{
			this.#writeRecord(fileId, { ...record, leftAt: now });
		}
	}

	forgetSession(fileId: number): void
	{
		try
		{
			this.#storage?.removeItem(keyOf(fileId));
		}
		catch
		{
			// the storage is unavailable: nothing to forget
		}
	}

	#readAndClear(): Map<number, ReloadRecord>
	{
		const records = new Map<number, ReloadRecord>();
		for (const key of this.#ownKeys())
		{
			const fileId = Number(key.slice(KeyPrefix.length));
			const record = this.#readRecord(key);
			if (Number.isInteger(fileId) && fileId > 0 && record !== null)
			{
				records.set(fileId, record);
			}

			try
			{
				this.#storage?.removeItem(key);
			}
			catch
			{
				// the storage is unavailable: the record is gone with it
			}
		}

		return records;
	}

	#clearMarks(): void
	{
		for (const key of this.#ownKeys())
		{
			const record = this.#readRecord(key);
			if (record !== null && record.leftAt !== null)
			{
				this.#writeKey(key, { ...record, leftAt: null });
			}
		}
	}

	#ownKeys(): string[]
	{
		const keys: string[] = [];
		const storage = this.#storage;
		if (storage === null)
		{
			return keys;
		}

		try
		{
			const count = storage.length;
			for (let index = 0; index < count; index++)
			{
				const key = storage.key(index);
				if (key !== null && key.startsWith(KeyPrefix))
				{
					keys.push(key);
				}
			}
		}
		catch
		{
			return [];
		}

		return keys;
	}

	#readRecord(key: string): ReloadRecord | null
	{
		try
		{
			const value: unknown = JSON.parse(this.#storage?.getItem(key) ?? 'null');
			if (!Type.isPlainObject(value))
			{
				return null;
			}

			const { hash, leftAt } = value as Record<string, unknown>;
			if (!Type.isStringFilled(hash))
			{
				return null;
			}

			return { hash, leftAt: Type.isNumber(leftAt) ? leftAt : null };
		}
		catch
		{
			return null;
		}
	}

	#writeRecord(fileId: number, record: ReloadRecord): void
	{
		this.#writeKey(keyOf(fileId), record);
	}

	#writeKey(key: string, record: ReloadRecord): void
	{
		try
		{
			this.#storage?.setItem(key, JSON.stringify(record));
		}
		catch
		{
			// the storage is unavailable or full: the tab behaves as one without the record
		}
	}
}

function keyOf(fileId: number): string
{
	return `${KeyPrefix}${fileId}`;
}

function getSessionStorage(): StorageLike | null
{
	try
	{
		return globalThis.sessionStorage ?? null;
	}
	catch
	{
		return null;
	}
}

function getWindow(): EventTarget | null
{
	return Type.isObject(globalThis.window) ? globalThis.window : null;
}

const pageRecords = new ReloadRecords();

/** Called once while the bundle is evaluated, before any `pageshow` handler of the page. */
export function captureReloadRecords(storage?: StorageLike | null, win?: EventTarget | null): void
{
	pageRecords.capture(storage, win);
}

export function takeReloadHash(fileId: number): string | null
{
	return pageRecords.takeReloadHash(fileId);
}

export function rememberSession(fileId: number, hash: string): void
{
	pageRecords.rememberSession(fileId, hash);
}

export function markLeaving(fileId: number): void
{
	pageRecords.markLeaving(fileId);
}

export function forgetSession(fileId: number): void
{
	pageRecords.forgetSession(fileId);
}
