/* eslint-disable */
this.BX = this.BX || {};
this.BX.Intranet = this.BX.Intranet || {};
this.BX.Intranet.Login = this.BX.Intranet.Login || {};
(function (exports, main_core, pull_client) {
	'use strict';

	const MessengerConfirmStatus = Object.freeze({
		Pending: 'pending',
		Confirmed: 'confirmed',
		Declined: 'declined',
		Expired: 'expired',
		Cancelled: 'cancelled'
	});
	const MessengerConfirmErrorCode = Object.freeze({
		RateLimited: 'rate_limited',
		Unavailable: 'unavailable',
		Forbidden: 'forbidden',
		NotFound: 'not_found',
		DeliveryFailed: 'delivery_failed',
		Unknown: 'unknown'
	});
	const getClientSeconds = () => Math.floor(Date.now() / 1000);
	class ScenarioState {
		#epoch = 0;
		#creation = 0;
		#appliedCreation = 0;
		#attempt = null;
		#terminalOutcome = null;
		#resendAvailableAt = 0;
		#clockOffset = 0;
		beginCreation() {
			this.#creation += 1;
			return {
				creation: this.#creation
			};
		}
		isCurrentCreation(token) {
			return token.creation === this.#creation;
		}
		leave() {
			this.#epoch += 1;
			this.#attempt = null;
			this.#terminalOutcome = null;
			return this.beginCreation();
		}
		getRequestToken() {
			return {
				epoch: this.#epoch
			};
		}
		isCurrentRequest(token) {
			return token.epoch === this.#epoch;
		}
		applyAttempt(request, token) {
			if (!this.isCurrentCreation(token) || token.creation === this.#appliedCreation || this.#terminalOutcome === MessengerConfirmStatus.Confirmed) {
				return null;
			}
			this.#appliedCreation = token.creation;
			this.#epoch += 1;
			this.#terminalOutcome = null;
			if (request.ttl !== null) {
				this.#clockOffset = request.expiresAt - request.ttl - getClientSeconds();
			}
			this.#resendAvailableAt = this.#toClientSeconds(request.resendAvailableAt);
			this.#attempt = {
				requestId: request.requestId,
				expiresAt: this.#toClientSeconds(request.expiresAt),
				resendAvailableAt: this.#resendAvailableAt
			};
			return this.#attempt;
		}
		applyResendAvailableAt(serverSeconds, token) {
			if (this.isCurrentCreation(token)) {
				this.#resendAvailableAt = this.#toClientSeconds(serverSeconds);
			}
		}
		freeze(outcome) {
			if (this.isFrozen()) {
				return false;
			}
			this.#terminalOutcome = outcome;
			return true;
		}
		isFrozen() {
			return this.#terminalOutcome !== null;
		}
		getTerminalOutcome() {
			return this.#terminalOutcome;
		}
		getAttempt() {
			return this.#attempt;
		}
		getResendAvailableAt() {
			return this.#resendAvailableAt;
		}
		#toClientSeconds(serverSeconds) {
			return serverSeconds - this.#clockOffset;
		}
	}

	const Action = Object.freeze({
		Send: 'intranet.v2.Otp.sendMessengerConfirmationRequest',
		ReadStatus: 'intranet.v2.Otp.getMessengerConfirmationRequestStatus',
		Cancel: 'intranet.v2.Otp.cancelMessengerConfirmationRequest'
	});
	const codesWithServerMessage = new Set([MessengerConfirmErrorCode.RateLimited, MessengerConfirmErrorCode.DeliveryFailed]);
	const knownStatuses = new Set(Object.values(MessengerConfirmStatus));
	const knownErrorCodes = new Set(Object.values(MessengerConfirmErrorCode));
	const createFailure = (code, serverMessage = null, resendAvailableAt = null) => Object.assign(new Error(`Messenger confirmation request failed: ${code}`), {
		code,
		serverMessage,
		resendAvailableAt
	});
	const isFailure = value => main_core.Type.isObjectLike(value) && knownErrorCodes.has(value.code);
	const readInteger = (value, min) => main_core.Type.isInteger(value) && value >= min ? value : null;
	const readStatus = value => knownStatuses.has(value) ? value : null;
	const readAjaxFailure = rejection => {
		const errors = main_core.Type.isPlainObject(rejection) && main_core.Type.isArrayFilled(rejection.errors) ? rejection.errors : [];
		const error = errors.find(item => main_core.Type.isPlainObject(item) && knownErrorCodes.has(item.code));
		if (!main_core.Type.isPlainObject(error)) {
			return createFailure(MessengerConfirmErrorCode.Unknown);
		}
		const code = error.code;
		const serverMessage = codesWithServerMessage.has(code) && main_core.Type.isStringFilled(error.message) ? error.message : null;
		const resendAvailableAt = code === MessengerConfirmErrorCode.RateLimited && main_core.Type.isPlainObject(error.customData) ? readInteger(error.customData.resendAvailableAt, 0) : null;
		return createFailure(code, serverMessage, resendAvailableAt);
	};
	class MessengerConfirmApi {
		async sendRequest() {
			const data = await this.#run(Action.Send, {});
			const requestId = data.requestId;
			const expiresAt = readInteger(data.expiresAt, 1);
			const resendAvailableAt = readInteger(data.resendAvailableAt, 0);
			const pollAfter = readInteger(data.pollAfter, 1);
			if (!main_core.Type.isStringFilled(requestId) || data.status !== MessengerConfirmStatus.Pending || expiresAt === null || resendAvailableAt === null || pollAfter === null) {
				throw createFailure(MessengerConfirmErrorCode.Unknown);
			}
			const pullConfig = main_core.Type.isPlainObject(data.pullConfig) && Object.keys(data.pullConfig).length > 0 ? data.pullConfig : null;
			return {
				requestId,
				expiresAt,
				resendAvailableAt,
				pollAfter,
				ttl: readInteger(data.ttl, 0),
				pullConfig
			};
		}
		async readStatus(requestId) {
			const data = await this.#run(Action.ReadStatus, {
				requestId
			});
			const status = readStatus(data.status);
			if (data.requestId !== requestId || status === null) {
				throw createFailure(MessengerConfirmErrorCode.Unknown);
			}
			return {
				status,
				pollAfter: readInteger(data.pollAfter, 1),
				code: main_core.Type.isStringFilled(data.code) ? data.code : null
			};
		}
		async cancelRequest(requestId) {
			const data = await this.#run(Action.Cancel, {
				requestId
			});
			const status = readStatus(data.status);
			if (data.requestId !== requestId || status === null) {
				throw createFailure(MessengerConfirmErrorCode.Unknown);
			}
			return status;
		}
		async #run(action, data) {
			let response = null;
			try {
				response = await main_core.ajax.runAction(action, {
					data
				});
			} catch (rejection) {
				throw readAjaxFailure(rejection);
			}
			return main_core.Type.isPlainObject(response) && main_core.Type.isPlainObject(response.data) ? response.data : {};
		}
	}

	const PULL_MODULE_ID = 'security';
	const PULL_COMMAND = 'messengerConfirmationStatus';
	const POLL_EXPIRY_GRACE_SECONDS = 30;
	const StatusCheckReason = Object.freeze({
		PullSignal: 'pullSignal',
		PullRestored: 'pullRestored',
		VisibilityChange: 'visibilityChange',
		ExpiryBoundary: 'expiryBoundary',
		Poll: 'poll'
	});
	class MessengerConfirmCoordinator {
		#onStatusCheck;
		#isActive = false;
		#requestId = '';
		#pollAfter = 0;
		#pollDeadline = 0;
		#pollTimeoutId = null;
		#expiryTimeoutId = null;
		#client = null;
		#isClientRunning = false;
		#pendingClientStart = null;
		#unsubscribers = [];
		#isConnectionLost = false;
		constructor(options) {
			this.#onStatusCheck = options.onStatusCheck;
		}
		start(target) {
			this.stop();
			this.#isActive = true;
			this.#requestId = target.requestId;
			this.#pollAfter = target.pollAfter;
			this.#pollDeadline = (target.expiresAt + POLL_EXPIRY_GRACE_SECONDS) * 1000;
			main_core.Event.bind(document, 'visibilitychange', this.#handleVisibilityChange);
			this.#scheduleExpiryCheck(target.expiresAt);
			this.#schedulePoll();
			if (target.pullConfig !== null) {
				this.#startPull(target.pullConfig);
			}
		}
		updatePollAfter(pollAfter) {
			if (!this.#isActive) {
				return;
			}
			this.#pollAfter = pollAfter;
			this.#schedulePoll();
		}
		stop() {
			this.#isActive = false;
			main_core.Event.unbind(document, 'visibilitychange', this.#handleVisibilityChange);
			clearTimeout(this.#pollTimeoutId ?? undefined);
			this.#pollTimeoutId = null;
			clearTimeout(this.#expiryTimeoutId ?? undefined);
			this.#expiryTimeoutId = null;
			this.#unsubscribers.forEach(unsubscribe => unsubscribe());
			this.#unsubscribers = [];
			this.#isConnectionLost = false;
			this.#stopClient();
		}
		#startPull(pullConfig) {
			try {
				this.#client ??= new pull_client.PullClient();
				const client = this.#client;
				this.#unsubscribers = [client.subscribe({
					moduleId: PULL_MODULE_ID,
					command: PULL_COMMAND,
					callback: params => this.#handlePullSignal(params)
				}), client.subscribe({
					type: pull_client.PullClient.SubscriptionType.Status,
					callback: params => this.#handleConnectionStatus(params.status)
				})];
				this.#isClientRunning = true;
				const clientStart = {};
				this.#pendingClientStart = clientStart;
				Promise.resolve(client.start(pullConfig)).catch(() => {}).finally(() => {
					if (this.#pendingClientStart === clientStart) {
						this.#pendingClientStart = null;
					}
				});
			} catch {
			}
		}
		#stopClient() {
			const client = this.#client;
			if (client === null || !this.#isClientRunning) {
				return;
			}
			this.#isClientRunning = false;
			if (this.#pendingClientStart !== null) {
				this.#client = null;
				this.#pendingClientStart = null;
			}
			try {
				client.stop();
			} catch {
			}
		}
		#handlePullSignal(params) {
			if (main_core.Type.isStringFilled(params?.requestId) && params.requestId !== this.#requestId) {
				return;
			}
			this.#requestStatusCheck(StatusCheckReason.PullSignal);
		}
		#handleConnectionStatus(status) {
			if (status === pull_client.PullClient.PullStatus.Offline) {
				this.#isConnectionLost = true;
				return;
			}
			if (status === pull_client.PullClient.PullStatus.Online && this.#isConnectionLost) {
				this.#isConnectionLost = false;
				this.#requestStatusCheck(StatusCheckReason.PullRestored);
			}
		}
		#handleVisibilityChange = () => {
			if (document.visibilityState === 'visible') {
				this.#requestStatusCheck(StatusCheckReason.VisibilityChange);
			}
		};
		#scheduleExpiryCheck(expiresAt) {
			const delay = Math.max(0, expiresAt * 1000 - Date.now());
			this.#expiryTimeoutId = setTimeout(() => {
				this.#expiryTimeoutId = null;
				this.#requestStatusCheck(StatusCheckReason.ExpiryBoundary);
			}, delay);
		}
		#schedulePoll() {
			clearTimeout(this.#pollTimeoutId ?? undefined);
			this.#pollTimeoutId = null;
			const delay = this.#pollAfter * 1000;
			if (Date.now() + delay > this.#pollDeadline) {
				return;
			}
			this.#pollTimeoutId = setTimeout(() => {
				this.#schedulePoll();
				this.#requestStatusCheck(StatusCheckReason.Poll);
			}, this.#pollAfter * 1000);
		}
		#requestStatusCheck(reason) {
			if (this.#isActive) {
				this.#onStatusCheck(reason);
			}
		}
	}

	const MAX_UNKNOWN_READ_POLL_AFTER_SECONDS = 20;
	const toFailure = rejection => isFailure(rejection) ? rejection : createFailure(MessengerConfirmErrorCode.Unknown);
	class MessengerConfirmRuntime {
		#events;
		#api;
		#state;
		#coordinator;
		#pendingCreation = null;
		#pollAfter = 0;
		#unknownReadCount = 0;
		#pendingRead = null;
		#hasDeferredRead = false;
		#isCompleting = false;
		constructor(options = {}) {
			this.#events = options.events ?? {};
			this.#api = new MessengerConfirmApi();
			this.#state = new ScenarioState();
			this.#coordinator = new MessengerConfirmCoordinator({
				onStatusCheck: () => this.#readStatus()
			});
		}
		start() {
			if (this.#isCompleting) {
				return Promise.resolve();
			}
			const token = this.#state.beginCreation();
			this.#pendingCreation = token;
			return this.#api.sendRequest().then(request => this.#applyCreatedRequest(request, token), rejection => this.#applyCreationFailure(toFailure(rejection), token));
		}
		async cancel() {
			const attempt = this.#state.isFrozen() ? null : this.#state.getAttempt();
			this.#pendingCreation = null;
			this.#pendingRead = null;
			this.#hasDeferredRead = false;
			this.#coordinator.stop();
			const token = this.#state.leave();
			if (attempt === null) {
				return;
			}
			const code = await this.#cancelAndReadCode(attempt.requestId).catch(() => null);
			if (code !== null && this.#state.isCurrentCreation(token)) {
				this.#complete(code);
			}
		}
		#applyCreatedRequest(request, token) {
			const isCurrentCreation = this.#settleCreation(token);
			const attempt = isCurrentCreation && !this.#isCompleting ? this.#state.applyAttempt(request, token) : null;
			if (attempt === null) {
				this.#api.cancelRequest(request.requestId).catch(() => {});
				return;
			}
			this.#hasDeferredRead = false;
			this.#pendingRead = null;
			this.#pollAfter = request.pollAfter;
			this.#unknownReadCount = 0;
			this.#coordinator.start({
				requestId: attempt.requestId,
				expiresAt: attempt.expiresAt,
				pollAfter: request.pollAfter,
				pullConfig: request.pullConfig
			});
			this.#events.onAttempt?.({
				status: MessengerConfirmStatus.Pending,
				expiresAt: attempt.expiresAt,
				resendAvailableAt: attempt.resendAvailableAt
			});
		}
		#applyCreationFailure(failure, token) {
			if (!this.#settleCreation(token)) {
				return;
			}
			if (failure.resendAvailableAt !== null) {
				this.#state.applyResendAvailableAt(failure.resendAvailableAt, token);
			}
			const attempt = this.#state.getAttempt();
			const isAttemptKept = attempt !== null && !this.#state.isFrozen() && attempt.expiresAt > Math.floor(Date.now() / 1000);
			this.#emitError(failure, isAttemptKept);
			if (this.#hasDeferredRead && this.#pendingRead === null) {
				this.#hasDeferredRead = false;
				this.#readStatus();
			}
		}
		#settleCreation(token) {
			if (!this.#state.isCurrentCreation(token)) {
				return false;
			}
			this.#pendingCreation = null;
			return true;
		}
		async #readStatus() {
			const attempt = this.#state.getAttempt();
			const token = this.#state.getRequestToken();
			if (attempt === null || this.#state.isFrozen()) {
				return;
			}
			if (this.#pendingRead !== null || this.#pendingCreation !== null) {
				this.#hasDeferredRead = true;
				return;
			}
			this.#pendingRead = token;
			try {
				this.#applyStatus(await this.#api.readStatus(attempt.requestId), token);
			} catch (rejection) {
				this.#applyReadFailure(toFailure(rejection), token);
			} finally {
				if (this.#pendingRead === token) {
					this.#pendingRead = null;
					if (this.#hasDeferredRead) {
						this.#hasDeferredRead = false;
						this.#readStatus();
					}
				}
			}
		}
		#applyStatus(result, token) {
			if (!this.#state.isCurrentRequest(token) || this.#state.isFrozen()) {
				return;
			}
			this.#applyPace(result.pollAfter);
			if (result.status === MessengerConfirmStatus.Pending) {
				return;
			}
			if (result.status !== MessengerConfirmStatus.Confirmed) {
				this.#finish(result.status);
				this.#events.onFailure?.(result.status);
				return;
			}
			if (result.code === null) {
				this.#finish(MessengerConfirmStatus.Expired);
				this.#events.onFailure?.(MessengerConfirmStatus.Expired);
				return;
			}
			this.#finish(MessengerConfirmStatus.Confirmed);
			this.#complete(result.code);
		}
		#applyReadFailure(failure, token) {
			if (!this.#state.isCurrentRequest(token) || this.#state.isFrozen()) {
				return;
			}
			if (failure.code === MessengerConfirmErrorCode.Unknown) {
				this.#slowDownPace();
				return;
			}
			this.#finish(failure.code);
			this.#emitError(failure);
		}
		#applyPace(serverPollAfter) {
			const isSlowedDown = this.#unknownReadCount > 0;
			this.#unknownReadCount = 0;
			if (serverPollAfter !== null) {
				this.#pollAfter = serverPollAfter;
			}
			if (serverPollAfter !== null || isSlowedDown) {
				this.#coordinator.updatePollAfter(this.#pollAfter);
			}
		}
		#slowDownPace() {
			this.#unknownReadCount += 1;
			const pollAfter = Math.min(this.#pollAfter * 2 ** this.#unknownReadCount, MAX_UNKNOWN_READ_POLL_AFTER_SECONDS);
			this.#coordinator.updatePollAfter(Math.max(this.#pollAfter, pollAfter));
		}
		async #cancelAndReadCode(requestId) {
			if ((await this.#api.cancelRequest(requestId)) !== MessengerConfirmStatus.Confirmed) {
				return null;
			}
			const result = await this.#api.readStatus(requestId);
			return result.status === MessengerConfirmStatus.Confirmed ? result.code : null;
		}
		#finish(outcome) {
			this.#state.freeze(outcome);
			this.#coordinator.stop();
		}
		#complete(code) {
			if (this.#isCompleting) {
				return;
			}
			this.#isCompleting = true;
			this.#events.onConfirmed?.(code);
		}
		#emitError(failure, isAttemptKept = false) {
			this.#events.onError?.({
				code: failure.code,
				message: failure.serverMessage,
				resendAvailableAt: failure.resendAvailableAt === null ? null : this.#state.getResendAvailableAt(),
				isAttemptKept
			});
		}
	}

	exports.MessengerConfirmRuntime = MessengerConfirmRuntime;

})(this.BX.Intranet.Login.MessengerConfirm = this.BX.Intranet.Login.MessengerConfirm || {}, BX, BX);
//# sourceMappingURL=messenger-confirm.bundle.js.map
