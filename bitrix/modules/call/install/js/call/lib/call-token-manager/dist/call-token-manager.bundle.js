/* eslint-disable */
this.BX = this.BX || {};
this.BX.Call = this.BX.Call || {};
(function (exports, main_core) {
	'use strict';

	const CALL_TOKEN_TIMEOUT_ERROR_CODE = 'CallTokenTimeout';
	class CallTokenTimeoutError extends Error {
		code;
		constructor(chatId, timeoutMs) {
			super(`Call token of chat ${chatId} was not loaded within ${timeoutMs} ms`);
			this.name = 'CallTokenTimeoutError';
			this.code = CALL_TOKEN_TIMEOUT_ERROR_CODE;
		}
	}

	const callInstalled = main_core.Extension.getSettings('call.core').get('callInstalled');
	const USER_TOKEN_LOAD_TIMEOUT_MS = 5000;
	const USER_TOKEN_LOAD_ATTEMPTS = 5;
	const UNDATED_TOKEN_EPOCH = -1;
	class TokenManager {
		#tokenList;
		#pendingTokenList;
		#restClient;
		#userToken;
		#userTokenEpoch;
		#userTokenAppliedEpoch;
		#userTokenWaitTimedOutEpoch;
		#chatTokenWaitTimedOutLoads;
		constructor() {
			this.#tokenList = {};
			this.#pendingTokenList = {};
			this.#restClient = null;
			this.#userTokenEpoch = 0;
			this.#userTokenAppliedEpoch = 0;
			this.#userTokenWaitTimedOutEpoch = {};
			this.#chatTokenWaitTimedOutLoads = new WeakSet();
			if (callInstalled) {
				this.#userToken = main_core.Loc.getMessage('user_jwt');
			}
		}
		setRestClient(restClient) {
			this.#restClient = restClient;
		}
		getRestClient() {
			if (this.#restClient) {
				return this.#restClient;
			}
			return BX.rest;
		}
		getTokenCached(chatId) {
			return this.#tokenList[chatId];
		}
		async getToken(chatId, options = {}) {
			const token = this.#tokenList[chatId];
			if (token) {
				return token;
			}
			const {
				request
			} = this.#ensureTokenLoaded(chatId);
			const timeoutMs = options.timeoutMs ?? 0;
			await (timeoutMs > 0 ? this.#awaitChatTokenLoad(request, chatId, timeoutMs) : request);
			return this.#tokenList[chatId];
		}
		setToken(chatId, token) {
			this.#tokenList[chatId] = token;
		}
		async getUserToken(chatId) {
			for (let attempt = 0; attempt < USER_TOKEN_LOAD_ATTEMPTS; attempt++) {
				if (this.#isUserTokenFresh()) {
					return this.#userToken;
				}
				if (this.#userTokenWaitTimedOutEpoch[chatId] === this.#userTokenEpoch) {
					this.#ensureTokenLoaded(chatId, true);
					break;
				}
				const waitedFromEpoch = this.#userTokenEpoch;
				const startedAtEpoch = await this.#awaitTokenLoad(chatId);
				if (this.#isUserTokenFresh()) {
					return this.#userToken;
				}
				if (startedAtEpoch === null) {
					if (waitedFromEpoch === this.#userTokenEpoch) {
						this.#userTokenWaitTimedOutEpoch[chatId] = waitedFromEpoch;
						break;
					}
					continue;
				}
				if (startedAtEpoch === this.#userTokenEpoch) {
					break;
				}
			}
			return this.#userToken;
		}
		invalidateUserToken() {
			this.#userTokenEpoch++;
		}
		getUserTokenEpoch() {
			return this.#userTokenEpoch;
		}
		setUserToken(token, mintedAtEpoch = null) {
			if (mintedAtEpoch !== null && mintedAtEpoch !== this.#userTokenEpoch) {
				return;
			}
			this.#userToken = token;
			this.#userTokenAppliedEpoch = mintedAtEpoch ?? UNDATED_TOKEN_EPOCH;
		}
		clearTokenList() {
			this.#tokenList = {};
			this.#pendingTokenList = {};
			this.#userToken = null;
			this.#userTokenAppliedEpoch = UNDATED_TOKEN_EPOCH;
			this.#userTokenWaitTimedOutEpoch = {};
			this.#userTokenEpoch++;
		}
		#isUserTokenFresh() {
			return Boolean(this.#userToken) && this.#userTokenAppliedEpoch === this.#userTokenEpoch;
		}
		#ensureTokenLoaded(chatId, requireCurrentEpoch = false) {
			const pending = this.#pendingTokenList[chatId];
			if (pending && (!requireCurrentEpoch || pending.startedAtEpoch === this.#userTokenEpoch)) {
				return pending;
			}
			const startedAtEpoch = this.#userTokenEpoch;
			const request = this.#loadToken(chatId, startedAtEpoch, () => this.#chatTokenWaitTimedOutLoads.has(request)).catch(() => {}).finally(() => {
				this.#releaseQueueEntry(chatId, request);
				if (!this.#pendingTokenList[chatId]) {
					delete this.#userTokenWaitTimedOutEpoch[chatId];
				}
			}).then(() => startedAtEpoch);
			const entry = {
				request,
				startedAtEpoch
			};
			this.#pendingTokenList[chatId] = entry;
			return entry;
		}
		#releaseQueueEntry(chatId, request) {
			if (this.#pendingTokenList[chatId]?.request === request) {
				delete this.#pendingTokenList[chatId];
			}
		}
		#awaitTokenLoad(chatId) {
			let timer = null;
			const {
				request
			} = this.#ensureTokenLoaded(chatId, true);
			return Promise.race([request, new Promise(resolve => {
				timer = setTimeout(() => resolve(null), USER_TOKEN_LOAD_TIMEOUT_MS);
			})]).then(result => {
				if (result === null) {
					this.#releaseQueueEntry(chatId, request);
				}
				return result;
			}).finally(() => clearTimeout(timer ?? undefined));
		}
		#awaitChatTokenLoad(request, chatId, timeoutMs) {
			let timer = null;
			return Promise.race([request, new Promise((_resolve, reject) => {
				timer = setTimeout(() => {
					this.#chatTokenWaitTimedOutLoads.add(request);
					this.#releaseQueueEntry(chatId, request);
					reject(new CallTokenTimeoutError(chatId, timeoutMs));
				}, timeoutMs);
			})]).finally(() => clearTimeout(timer ?? undefined));
		}
		async #loadToken(chatId, startedAtEpoch, isChatTokenWaitTimedOut) {
			try {
				const response = await this.getRestClient().callMethod('call.Call.getCallToken', {
					chatId
				});
				const callToken = response.data()?.callToken;
				const userToken = response.data()?.userToken;
				if (callToken && !(isChatTokenWaitTimedOut() && this.#tokenList[chatId])) {
					this.setToken(chatId, callToken);
				}
				if (userToken) {
					this.setUserToken(userToken, startedAtEpoch);
				}
			} catch (error) {
				console.error('Error during call token retrieving', error);
			}
		}
	}
	const CallTokenManager = new TokenManager();

	exports.CALL_TOKEN_TIMEOUT_ERROR_CODE = CALL_TOKEN_TIMEOUT_ERROR_CODE;
	exports.CallTokenManager = CallTokenManager;
	exports.CallTokenTimeoutError = CallTokenTimeoutError;

})(this.BX.Call.Lib = this.BX.Call.Lib || {}, BX);
//# sourceMappingURL=call-token-manager.bundle.js.map
