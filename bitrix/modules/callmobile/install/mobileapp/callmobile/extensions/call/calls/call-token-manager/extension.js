jn.define('call/calls/call-token-manager', (require, exports, module) => {
	// A dropped connection (a VPN that reconnects) loses the one request in flight, and the next
	// attempt usually goes through: a load that got no server response is repeated a few times,
	// and so is one whose answer came back broken on the way.
	const TOKEN_LOAD_NETWORK_RETRY_COUNT = 2;
	const TOKEN_LOAD_NETWORK_RETRY_DELAY_MS = 1000;
	// Everyone invited into a group call loads the token at once: the pause is spread so that their
	// retries do not reach a failing portal as one wave.
	const TOKEN_LOAD_NETWORK_RETRY_JITTER_MS = 300;
	// A load that has already been failing longer than this is not retried: the user is waiting.
	const TOKEN_LOAD_NETWORK_RETRY_WINDOW_MS = 8000;
	// Codes the REST transport puts into `answer.error` when the request got no response. Its status
	// does not tell: a 5xx or an unparseable body comes with status 0 too, as ERROR_UNEXPECTED_ANSWER.
	const NETWORK_ERROR_CODES = new Set(['ERROR_NETWORK', 'NO_INTERNET_CONNECTION']);
	// A broken answer is repeated too, but is not a network failure for the toast: something answered.
	// An error the portal itself returned (access denied, auth) is final and is not repeated.
	const RETRYABLE_ERROR_CODES = new Set([...NETWORK_ERROR_CODES, 'ERROR_UNEXPECTED_ANSWER']);

	/**
	 * True for a failed REST call worth repeating: no server response, or an answer broken on the way.
	 *
	 * @param {*} error the value BX.rest.callMethod rejected with
	 * @returns {boolean}
	 */
	const isRetryableFailure = (error) => RETRYABLE_ERROR_CODES.has(error?.answer?.error);

	// Why the last load of a chat left it without a token. The values are what analytics gets in `p3` of
	// an EMPTY_CALL_TOKEN failure, agreed with analytics: renaming one splits the dashboard series.
	const TokenLoadFailureReason = Object.freeze({
		network: 'network',
		offline: 'offline',
		unexpectedAnswer: 'unexpectedAnswer',
		accessDenied: 'accessDenied',
		portalError: 'portalError',
		clientError: 'clientError',
		emptyResponse: 'emptyResponse',
		noChatId: 'noChatId',
	});
	const NETWORK_FAILURE_REASONS = new Set([TokenLoadFailureReason.network, TokenLoadFailureReason.offline]);
	const EMPTY_CALL_TOKEN_MESSAGE = 'Empty callToken';

	/**
	 * @param {*} error the value BX.rest.callMethod rejected with
	 * @returns {string} one of TokenLoadFailureReason
	 */
	const getRequestFailureReason = (error) => {
		const code = error?.answer?.error;
		// A request the app itself canceled, or a rejection that carries no code at all, never reached
		// the portal: counting it among the errors of the portal would blame the server for the client.
		if (code === 'REQUEST_CANCELED' || typeof code !== 'string' || code === '')
		{
			return TokenLoadFailureReason.clientError;
		}

		switch (code)
		{
			case 'ERROR_NETWORK':
				return TokenLoadFailureReason.network;
			case 'NO_INTERNET_CONNECTION':
				return TokenLoadFailureReason.offline;
			case 'ERROR_UNEXPECTED_ANSWER':
				return TokenLoadFailureReason.unexpectedAnswer;
			default:
				return code.toLowerCase() === 'access_denied'
					? TokenLoadFailureReason.accessDenied
					: TokenLoadFailureReason.portalError;
		}
	};

	class TokenManager
	{
		#tokenList;
		#pendingTokenList;
		#userToken;
		#loadFailures;

		constructor()
		{
			this.#tokenList = {};
			this.#pendingTokenList = {};
			this.#userToken = BX.componentParameters.get('userJwt');
			this.#loadFailures = new Map();
		}

		getTokenCached(chatId)
		{
			return this.#tokenList[chatId];
		}

		async getToken(chatId)
		{
			const token = this.#tokenList[chatId];
			const pendingToken = this.#pendingTokenList[chatId];

			if (token)
			{
				return token;
			}
			else if (pendingToken)
			{
				return pendingToken;
			}

			this.#pendingTokenList[chatId] = new Promise((resolve) =>
			{
				this.#loadToken(chatId).then(() =>
				{
					delete this.#pendingTokenList[chatId];
					resolve(this.#tokenList[chatId]);
				});
			});

			return this.#pendingTokenList[chatId];
		}

		setToken(chatId, token)
		{
			this.#tokenList[chatId] = token;
			this.#loadFailures.delete(String(chatId));
		}

		/**
		 * Whether the last load of the call token of the chat got no server response even after
		 * the retries: an empty token from getToken() is then a network problem of the device.
		 *
		 * @param {number|string} chatId
		 * @returns {boolean}
		 */
		hasTokenLoadNetworkFailure(chatId)
		{
			return NETWORK_FAILURE_REASONS.has(this.#loadFailures.get(String(chatId))?.reason);
		}

		/**
		 * Text of the EMPTY_CALL_TOKEN failure of the chat: why its last load left it without a token and
		 * how many requests the load made. Starts as the web text of the same failure does.
		 *
		 * @param {number|string} chatId
		 * @returns {string}
		 */
		getEmptyTokenMessage(chatId)
		{
			const failure = this.#loadFailures.get(String(chatId));

			return failure
				? `${EMPTY_CALL_TOKEN_MESSAGE}: ${failure.reason}, attempts ${failure.attempts}`
				: EMPTY_CALL_TOKEN_MESSAGE;
		}

		async getUserToken(chatId)
		{
			const pendingToken = this.#pendingTokenList[chatId];

			if (this.#userToken)
			{
				return this.#userToken;
			}
			else if (pendingToken)
			{
				return pendingToken;
			}

			this.#pendingTokenList[chatId] = new Promise((resolve) =>
			{
				this.#loadToken(chatId).then(() =>
				{
					delete this.#pendingTokenList[chatId];
					resolve(this.#userToken);
				});
			});

			return this.#pendingTokenList[chatId];
		}

		setUserToken(token)
		{
			this.#userToken = token;
		}

		clearTokenList()
		{
			this.#tokenList = {};
			this.#pendingTokenList = {};
			this.#userToken = null;
			this.#loadFailures.clear();
		}

		async #loadToken(
			chatId,
			retriesLeft = TOKEN_LOAD_NETWORK_RETRY_COUNT,
			startedAt = Date.now(),
			attempts = 1,
		)
		{
			try
			{
				const response = await BX.rest.callMethod('call.Call.getCallToken', { chatId });
				const callToken = response.data()?.callToken;
				const userToken = response.data()?.userToken;

				if (callToken)
				{
					this.setToken(chatId, callToken);
				}
				else
				{
					// The server reads the chat id as an integer and answers one that is not a chat with
					// an empty token and no error.
					const reason = Number(chatId) > 0
						? TokenLoadFailureReason.emptyResponse
						: TokenLoadFailureReason.noChatId;
					this.#loadFailures.set(String(chatId), { reason, attempts });
				}

				if (userToken)
				{
					this.setUserToken(userToken);
				}
			}
			catch (error)
			{
				const canRetry = retriesLeft > 0 && Date.now() - startedAt < TOKEN_LOAD_NETWORK_RETRY_WINDOW_MS;
				if (isRetryableFailure(error) && canRetry)
				{
					console.error('Error during call token retrieving, retrying', error);
					await new Promise((resolve) => {
						const jitter = Math.round((Math.random() * 2 - 1) * TOKEN_LOAD_NETWORK_RETRY_JITTER_MS);
						setTimeout(resolve, TOKEN_LOAD_NETWORK_RETRY_DELAY_MS + jitter);
					});

					await this.#loadToken(chatId, retriesLeft - 1, startedAt, attempts + 1);

					return;
				}

				this.#loadFailures.set(String(chatId), { reason: getRequestFailureReason(error), attempts });

				console.error('Error during call token retrieving', error);
			}
		}
	}

	module.exports = {
		TokenManager,
	};
});
