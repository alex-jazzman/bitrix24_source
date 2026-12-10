import { Type } from 'main.core';

export type MarkupSelection = {
	pageId: number,
	path: string,
	selectors: string[],
	quote: string,
	note: string,
};

export type TurnRecordData = {
	turnId: string,
	landingId: number,
	dialogId: string,
	cycleId: string | null,
	questionId: number | null,
	temporaryId: string | null,
	deadline: number,
	stalled: boolean,
	selection: MarkupSelection | null,
};

const KEY_PREFIX = 'landing.markupEditor.aiTurn.';

// Shared by all instances of the window, so a record outlives the instance even without a working storage.
const memory: Map<string, string> = new Map();

const isNullOr = (value: unknown, check: (value: unknown) => boolean): boolean => {
	return value === null || check(value);
};

const isSelection = (value: unknown): boolean => {
	if (!Type.isPlainObject(value))
	{
		return false;
	}

	const selection = value as Record<string, unknown>;

	return Type.isNumber(selection.pageId)
		&& Type.isString(selection.path)
		&& Type.isArray(selection.selectors)
		&& (selection.selectors as unknown[]).every((selector) => Type.isString(selector))
		&& Type.isString(selection.quote)
		&& Type.isString(selection.note)
	;
};

const getDefaultStorage = (): Storage | null => {
	try
	{
		return globalThis.sessionStorage ?? null;
	}
	catch
	{
		return null;
	}
};

/**
 * Keeps the record of the Marta turn of one landing in the session storage of the window.
 *
 * Any failure of the storage switches the instance to the memory of the window. A record of another landing
 * or a record that cannot be parsed counts as absent and is removed.
 */
export class TurnRecord
{
	#landingId: number;
	#key: string;
	#storage: Storage | null;

	constructor(landingId: number, storage?: Storage | null)
	{
		this.#landingId = landingId;
		this.#key = `${KEY_PREFIX}${landingId}`;
		this.#storage = storage === undefined ? getDefaultStorage() : storage;
	}

	read(): TurnRecordData | null
	{
		const raw = this.#getRaw();
		if (raw === null)
		{
			return null;
		}

		const data = this.#parse(raw);
		if (data === null)
		{
			this.clear();
		}

		return data;
	}

	write(data: TurnRecordData): void
	{
		this.#setRaw(JSON.stringify({ ...data, landingId: this.#landingId }));
	}

	update(patch: Partial<TurnRecordData>): TurnRecordData | null
	{
		const current = this.read();
		if (current === null)
		{
			return null;
		}

		const next = { ...current, ...patch, landingId: this.#landingId };
		this.write(next);

		return next;
	}

	clear(): void
	{
		memory.delete(this.#key);
		if (this.#storage === null)
		{
			return;
		}

		try
		{
			this.#storage.removeItem(this.#key);
		}
		catch
		{
			this.#storage = null;
		}
	}

	#getRaw(): string | null
	{
		if (this.#storage !== null)
		{
			try
			{
				return this.#storage.getItem(this.#key);
			}
			catch
			{
				this.#storage = null;
			}
		}

		return memory.get(this.#key) ?? null;
	}

	#setRaw(raw: string): void
	{
		if (this.#storage !== null)
		{
			try
			{
				this.#storage.setItem(this.#key, raw);

				return;
			}
			catch
			{
				this.#dropStorage();
			}
		}

		memory.set(this.#key, raw);
	}

	#dropStorage(): void
	{
		const storage = this.#storage;
		this.#storage = null;
		try
		{
			// A stale record must not come back if the storage recovers in another instance.
			storage?.removeItem(this.#key);
		}
		catch
		{
			// The storage is not available at all: nothing stale can be read from it either.
		}
	}

	#parse(raw: string): TurnRecordData | null
	{
		let value: unknown = null;
		try
		{
			value = JSON.parse(raw);
		}
		catch
		{
			return null;
		}

		if (!Type.isPlainObject(value))
		{
			return null;
		}

		const data = value as Record<string, unknown>;
		const isValid = Type.isStringFilled(data.turnId)
			&& data.landingId === this.#landingId
			&& Type.isString(data.dialogId)
			&& isNullOr(data.cycleId, Type.isString)
			&& isNullOr(data.questionId, Type.isNumber)
			&& isNullOr(data.temporaryId, Type.isString)
			&& Type.isNumber(data.deadline)
			&& Type.isBoolean(data.stalled)
			&& isNullOr(data.selection, isSelection)
		;

		return isValid ? (data as TurnRecordData) : null;
	}
}
