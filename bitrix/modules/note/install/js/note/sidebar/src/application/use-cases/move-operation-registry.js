import { Loc, Type } from 'main.core';

const OPERATION_TTL_MS = 60 * 1000;
const OPERATION_LIMIT = 50;

function randomHex(bytes: number): string
{
	const values = new Uint8Array(bytes);
	if (Type.isFunction(globalThis.crypto?.getRandomValues))
	{
		globalThis.crypto.getRandomValues(values);
	}
	else
	{
		for (let i = 0; i < bytes; i++)
		{
			values[i] = Math.floor(Math.random() * 256);
		}
	}

	return [...values].map((value) => value.toString(16).padStart(2, '0')).join('');
}

// The moves this page asked for. The push describing a move reaches the tab that made it too, and
// sometimes before the answer to the request: an id known here, pushed back with this user as the
// initiator, is a move already applied locally. An id is kept while its request waits for the answer
// and for the lifetime after the answer - the push may come later than the answer.
export class MoveOperationRegistry
{
	// Issue or answer time by id; null while the request is still waiting for its answer.
	#issued: Map<string, number | null> = new Map();
	#ttlMs: number;
	#limit: number;
	#now: () => number;
	#currentUserId: number | null;

	constructor({ ttlMs = OPERATION_TTL_MS, limit = OPERATION_LIMIT, now = () => Date.now(), currentUserId = null }: {
		ttlMs?: number,
		limit?: number,
		now?: () => number,
		currentUserId?: number | null,
	} = {})
	{
		this.#ttlMs = ttlMs;
		this.#limit = limit;
		this.#now = now;
		this.#currentUserId = currentUserId;
	}

	issue(): string
	{
		this.#forgetExpired();
		const id = randomHex(16);
		this.#issued.set(id, null);
		while (this.#issued.size > this.#limit)
		{
			this.#issued.delete(this.#issued.keys().next().value);
		}

		return id;
	}

	// The request of the move is answered, either way: the lifetime of the id runs from here.
	settle(id: mixed): void
	{
		if (Type.isStringFilled(id) && this.#issued.has(id))
		{
			this.#issued.set(id, this.#now());
		}
	}

	// The request of the move failed: whatever the server did, a push of it is not taken as already applied.
	forget(id: mixed): void
	{
		if (Type.isStringFilled(id))
		{
			this.#issued.delete(id);
		}
	}

	has(id: mixed): boolean
	{
		if (!Type.isStringFilled(id))
		{
			return false;
		}

		this.#forgetExpired();

		return this.#issued.has(id);
	}

	// A push of a move of this page: its id and this user as the initiator. Anyone who can read the
	// push of a base sees the id, so the id alone does not make the move ours; a push that does not
	// name its initiator is applied.
	isOwn(id: mixed, initiatorUserId: mixed): boolean
	{
		const initiator = Number(initiatorUserId);
		const currentUserId = this.#resolveCurrentUserId();

		return Number.isInteger(initiator) && initiator > 0 && initiator === currentUserId && this.has(id);
	}

	#resolveCurrentUserId(): number
	{
		const id = Number(this.#currentUserId ?? Loc.getMessage('USER_ID'));

		return Number.isInteger(id) && id > 0 ? id : 0;
	}

	#forgetExpired(): void
	{
		const now = this.#now();
		for (const [id, settledAt] of this.#issued)
		{
			if (settledAt !== null && now - settledAt > this.#ttlMs)
			{
				this.#issued.delete(id);
			}
		}
	}
}
