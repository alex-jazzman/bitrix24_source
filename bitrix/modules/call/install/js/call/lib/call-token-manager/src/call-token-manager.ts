import { Loc, Extension } from 'main.core';

import { CallTokenTimeoutError } from './call-token-timeout-error';

export { CALL_TOKEN_TIMEOUT_ERROR_CODE, CallTokenTimeoutError } from './call-token-timeout-error';

const callInstalled = Extension.getSettings('call.core').get('callInstalled');

// Waiting cap for ONE attempt to refresh the personal token: BX.rest has neither timeout nor
// abort, so a hung request would otherwise leave the caller pending forever. It guards
// `getUserToken` only; `getToken` waits without a cap unless its caller passes `timeoutMs`.
const USER_TOKEN_LOAD_TIMEOUT_MS = 5000;
// Attempts, each entitled to the cap above. A stream of invalidations can genuinely spend them
// all, so the worst case is a real delay of ATTEMPTS * TIMEOUT before the caller goes on with
// the token it already holds.
//
// That worst case is paid ON THE WAY INTO THE ROOM: `getCallConnectionData` awaits
// `getUserToken` while building the body of `/v2/join` (util.js), so a stream of renames during
// a network degradation delays the join itself. Accepted knowingly rather than capped per
// operation: a single deadline across generations would have a later generation inherit the
// budget an earlier one spent, and joining on a token a rename has already invalidated is the
// very defect this manager exists to prevent.
const USER_TOKEN_LOAD_ATTEMPTS = 5;
// Stands in for "this token is not dated". Epochs only ever grow from zero, so it can never be
// mistaken for a real one and `#isUserTokenFresh` always rejects a token marked with it.
const UNDATED_TOKEN_EPOCH = -1;

type TokenResponse = { data: () => { callToken?: string, userToken?: string } | null | undefined };
type RestClient = { callMethod: (method: string, params: Record<string, unknown>) => PromiseLike<TokenResponse> };
type PendingTokenLoad = { request: Promise<number>, startedAtEpoch: number };
type GetTokenOptions = { timeoutMs?: number };

class TokenManager
{
	#tokenList: Record<number, string>;
	#pendingTokenList: Partial<Record<number, PendingTokenLoad>>;
	#restClient: RestClient | null;
	#userToken: string | null | undefined;
	#userTokenEpoch: number;
	#userTokenAppliedEpoch: number;
	#userTokenWaitTimedOutEpoch: Partial<Record<number, number>>;
	#chatTokenWaitTimedOutLoads: WeakSet<Promise<number>>;

	constructor()
	{
		this.#tokenList = {};
		this.#pendingTokenList = {};
		this.#restClient = null;
		this.#userTokenEpoch = 0;
		this.#userTokenAppliedEpoch = 0;
		this.#userTokenWaitTimedOutEpoch = {};
		this.#chatTokenWaitTimedOutLoads = new WeakSet();

		if (callInstalled)
		{
			this.#userToken = Loc.getMessage('user_jwt');
		}
	}

	// A guest authenticates by query parameters of the request, not by `sessid`, so the global
	// `BX.rest` cannot load a token for one: it always sends `sessid`, and session auth rejects
	// external account types before the call module is asked. The owner of such a client hands
	// it over here, the same way it does to `Engine.setRestClient`.
	setRestClient(restClient: RestClient | null): void
	{
		this.#restClient = restClient;
	}

	getRestClient(): RestClient
	{
		if (this.#restClient)
		{
			return this.#restClient;
		}

		// @ts-expect-error [call-ts] wait BX.rest to ts
		return BX.rest;
	}

	getTokenCached(chatId: number): string | undefined
	{
		return this.#tokenList[chatId];
	}

	async getToken(chatId: number, options: GetTokenOptions = {}): Promise<string | null | undefined>
	{
		const token = this.#tokenList[chatId];

		if (token)
		{
			return token;
		}

		const { request } = this.#ensureTokenLoaded(chatId);
		const timeoutMs = options.timeoutMs ?? 0;

		await (timeoutMs > 0 ? this.#awaitChatTokenLoad(request, chatId, timeoutMs) : request);

		return this.#tokenList[chatId];
	}

	setToken(chatId: number, token: string): void
	{
		this.#tokenList[chatId] = token;
	}

	async getUserToken(chatId: number): Promise<string | null | undefined>
	{
		for (let attempt = 0; attempt < USER_TOKEN_LOAD_ATTEMPTS; attempt++)
		{
			if (this.#isUserTokenFresh())
			{
				return this.#userToken;
			}

			// This chat has already spent the wait of this generation on a load that never came back.
			// A second one would most likely be spent the same way, so the refresh is left running in
			// the background and the caller goes on with what it has. The flag is dropped once a round
			// trip completes and nothing is left in flight for the chat (`#ensureTokenLoaded`), so a chat
			// whose network recovered earns its wait back without having to wait for a new generation.
			// Keyed by chat because the loads are: another chat starts a load of its own and has
			// not spent a wait yet, so it must not inherit this one's timeout.
			if (this.#userTokenWaitTimedOutEpoch[chatId] === this.#userTokenEpoch)
			{
				this.#ensureTokenLoaded(chatId, true);

				break;
			}

			const waitedFromEpoch = this.#userTokenEpoch;

			// Sequential on purpose: every round must observe the epoch left by the previous one.
			// eslint-disable-next-line no-await-in-loop
			const startedAtEpoch = await this.#awaitTokenLoad(chatId);

			if (this.#isUserTokenFresh())
			{
				return this.#userToken;
			}

			// Network did not answer in time: joining with the previous name beats not joining
			// at all. The epochs stay apart, so the next call still refreshes the token — but
			// this generation has spent its wait, and only a new one earns another.
			if (startedAtEpoch === null)
			{
				// Only the generation that spent the wait is out of turns, and only it is marked.
				// If the epoch moved while we waited, the invalidation that moved it has had no
				// load of its own yet — leaving now would join with the token the rename just
				// invalidated, and a mark left on the generation behind us is never read again.
				if (waitedFromEpoch === this.#userTokenEpoch)
				{
					this.#userTokenWaitTimedOutEpoch[chatId] = waitedFromEpoch;

					break;
				}

				continue;
			}

			// The load started in the current epoch and brought no token: the request failed
			// and there is nothing to retry.
			if (startedAtEpoch === this.#userTokenEpoch)
			{
				break;
			}

			// Otherwise the epoch moved while we were waiting: the next round starts its own
			// load in the current epoch.
		}

		return this.#userToken;
	}

	// Marks the token stale without dropping it: a failed refresh must not turn an outdated
	// name into a call that never starts.
	invalidateUserToken(): void
	{
		this.#userTokenEpoch++;
	}

	getUserTokenEpoch(): number
	{
		return this.#userTokenEpoch;
	}

	setUserToken(token: string, mintedAtEpoch: number | null = null): void
	{
		// The epoch is given and does not match: the token was minted before an invalidation
		// or a key rotation, so it is knowingly unusable.
		if (mintedAtEpoch !== null && mintedAtEpoch !== this.#userTokenEpoch)
		{
			return;
		}

		this.#userToken = token;
		// The confirmation describes the token being stored, not the manager. A caller that cannot
		// date its token gets none: keeping the previous confirmation would let it vouch for a value
		// it never saw, and a late answer overwriting a newer JWT would then be joined with as fresh.
		// The cost of an undated token is one refresh before the next join, never a stale name.
		this.#userTokenAppliedEpoch = mintedAtEpoch ?? UNDATED_TOKEN_EPOCH;
	}

	clearTokenList(): void
	{
		this.#tokenList = {};
		this.#pendingTokenList = {};
		this.#userToken = null;
		this.#userTokenAppliedEpoch = UNDATED_TOKEN_EPOCH;
		// The waits belong to the user who spent them; this is the point where the user changes.
		this.#userTokenWaitTimedOutEpoch = {};
		// Responses of requests started before the portal key rotation are no longer applied.
		this.#userTokenEpoch++;
	}

	#isUserTokenFresh(): boolean
	{
		return Boolean(this.#userToken) && this.#userTokenAppliedEpoch === this.#userTokenEpoch;
	}

	// A user token load must not join a request of an older generation: that one was sent under
	// the previous name, so its token is dropped on arrival and the caller waits for nothing.
	// The chat token does not depend on the epoch, so `getToken` keeps sharing whatever is in
	// flight. The older request is left running — `BX.rest` cannot abort it — and its `callToken`
	// is still applied, while its `userToken` is discarded by the epoch check in `setUserToken`.
	#ensureTokenLoaded(chatId: number, requireCurrentEpoch: boolean = false): PendingTokenLoad
	{
		const pending = this.#pendingTokenList[chatId];

		if (pending && (!requireCurrentEpoch || pending.startedAtEpoch === this.#userTokenEpoch))
		{
			return pending;
		}

		const startedAtEpoch = this.#userTokenEpoch;
		// The rejection is swallowed here on purpose: a failed load must never break the join,
		// freshness is driven by the epoch alone. The queue entry is released in `finally`,
		// before the returned promise settles, so an awaiting caller starts a new load instead
		// of picking up the finished one.
		// `#loadToken` swallows its own failures and never rejects; the `catch` below is kept as a
		// guard for a future edit that would let one escape, not because one does today.
		const request: Promise<number> = this.#loadToken(
			chatId,
			startedAtEpoch,
			() => this.#chatTokenWaitTimedOutLoads.has(request),
		)
			.catch(() => {})
			.finally(() => {
				this.#releaseQueueEntry(chatId, request);

				// A round trip that came back is proof the wait would no longer be spent on a hung
				// request: this chat earns its wait again, in this generation too. Only while nothing
				// is left in flight for it, though: a load started after our own timeout owns the chat
				// now, and it may be hanging exactly the way this one did.
				if (!this.#pendingTokenList[chatId])
				{
					delete this.#userTokenWaitTimedOutEpoch[chatId];
				}
			})
			.then(() => startedAtEpoch);
		const entry: PendingTokenLoad = { request, startedAtEpoch };

		this.#pendingTokenList[chatId] = entry;

		return entry;
	}

	// Releases only its own entry: `clearTokenList` replaces the whole map and a load of a newer
	// generation overwrites the entry, so a late load may find a foreign one there, and deleting
	// it by key would kill the deduplication.
	#releaseQueueEntry(chatId: number, request: Promise<number>): void
	{
		if (this.#pendingTokenList[chatId]?.request === request)
		{
			delete this.#pendingTokenList[chatId];
		}
	}

	// Resolves to null when the load was not awaited in time. The load itself is not aborted —
	// BX.rest cannot abort — and its response, if it arrives, is applied by epoch as usual.
	#awaitTokenLoad(chatId: number): Promise<number | null>
	{
		let timer: ReturnType<typeof setTimeout> | null = null;
		const { request } = this.#ensureTokenLoaded(chatId, true);

		return Promise.race<number | null>([
			request,
			new Promise<number | null>((resolve) => {
				timer = setTimeout(() => resolve(null), USER_TOKEN_LOAD_TIMEOUT_MS);
			}),
		])
			.then((result: number | null) => {
				// Not awaited: release our own entry so the next attempt starts a fresh load
				// instead of queueing behind the same hung one.
				if (result === null)
				{
					this.#releaseQueueEntry(chatId, request);
				}

				return result;
			})
			.finally(() => clearTimeout(timer ?? undefined));
	}

	// Like `#awaitTokenLoad`, the queue entry is released on timeout, so the next `getToken` of the
	// chat starts a fresh load instead of joining the hung one. The hung load is not aborted: callers
	// already waiting for it without a limit keep waiting, and its late token is cached only while
	// nothing newer is.
	#awaitChatTokenLoad(request: Promise<number>, chatId: number, timeoutMs: number): Promise<number>
	{
		let timer: ReturnType<typeof setTimeout> | null = null;

		return Promise.race<number>([
			request,
			new Promise<never>((_resolve, reject) => {
				timer = setTimeout(() => {
					this.#chatTokenWaitTimedOutLoads.add(request);
					this.#releaseQueueEntry(chatId, request);
					reject(new CallTokenTimeoutError(chatId, timeoutMs));
				}, timeoutMs);
			}),
		])
			.finally(() => clearTimeout(timer ?? undefined));
	}

	async #loadToken(chatId: number, startedAtEpoch: number, isChatTokenWaitTimedOut: () => boolean): Promise<void>
	{
		try
		{
			const response = await this.getRestClient().callMethod('call.Call.getCallToken', { chatId });
			const callToken = response.data()?.callToken;
			const userToken = response.data()?.userToken;

			// A load given up on by a timed-out wait may answer after a newer load or `setToken`
			// has already cached a token; its older one must not replace it.
			if (callToken && !(isChatTokenWaitTimedOut() && this.#tokenList[chatId]))
			{
				this.setToken(chatId, callToken);
			}

			if (userToken)
			{
				this.setUserToken(userToken, startedAtEpoch);
			}
		}
		catch (error)
		{
			console.error('Error during call token retrieving', error);
		}
	}
}

export const CallTokenManager = new TokenManager();
