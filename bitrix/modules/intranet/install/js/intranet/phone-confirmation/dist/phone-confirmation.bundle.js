/* eslint-disable */
this.BX = this.BX || {};
this.BX.Intranet = this.BX.Intranet || {};
(function (exports, main_core) {
	'use strict';

	const getRemainingSeconds = (expiresAt, currentTimeInSeconds) => {
		return Math.max(0, Math.ceil(expiresAt - currentTimeInSeconds));
	};
	const getRemainingSecondsFromNow = expiresAt => {
		return getRemainingSeconds(expiresAt, Date.now() / 1000);
	};
	const formatRemainingTime = seconds => {
		const totalSeconds = Math.max(0, Math.floor(seconds));
		const restSeconds = totalSeconds % 60;
		return `${Math.floor(totalSeconds / 60)}:${String(restSeconds).padStart(2, '0')}`;
	};
	const resolveResendAt = (resendAt, legacyIntervalInSeconds) => {
		if (main_core.Type.isNumber(resendAt)) {
			return resendAt;
		}
		return main_core.Type.isNumber(legacyIntervalInSeconds) ? Math.ceil(Date.now() / 1000) + legacyIntervalInSeconds : null;
	};

	const buildCallLink = providerPhoneNumber => `tel:${providerPhoneNumber}`;

	const ConfirmationChannel = Object.freeze({
		Call: 'call',
		Sms: 'sms'
	});
	class PhoneConfirmationState {
		#phoneNumber = '';
		#phoneRevision = 0;
		#channel = ConfirmationChannel.Sms;
		#callAttempt = null;
		#smsResendAt = null;
		#smsWasSent = false;
		#smsSendError = null;
		#terminalStatus = null;
		#requestEpoch = 0;
		#channelRevision = 0;
		getPhoneNumber() {
			return this.#phoneNumber;
		}
		getPhoneRevision() {
			return this.#phoneRevision;
		}
		getChannel() {
			return this.#channel;
		}
		getCallAttempt() {
			return this.#callAttempt;
		}
		getSmsResendAt() {
			return this.#smsResendAt;
		}
		getSmsSendError() {
			return this.#smsSendError;
		}
		wasSmsSent() {
			return this.#smsWasSent;
		}
		getTerminalStatus() {
			return this.#terminalStatus;
		}
		isCompleted() {
			return this.#terminalStatus !== null;
		}
		setPhoneNumber(phoneNumber) {
			if (this.isCompleted() || phoneNumber === this.#phoneNumber) {
				return;
			}
			this.#phoneNumber = phoneNumber;
			this.#phoneRevision += 1;
			this.#callAttempt = null;
			this.#channelRevision += 1;
			this.#channel = ConfirmationChannel.Sms;
			this.#smsWasSent = false;
			this.#smsSendError = null;
			this.#smsResendAt = null;
		}
		openRequest() {
			this.#requestEpoch += 1;
			return {
				epoch: this.#requestEpoch,
				phoneRevision: this.#phoneRevision,
				channelRevision: this.#channelRevision
			};
		}
		isCurrentRequest(token) {
			return token.epoch === this.#requestEpoch && token.phoneRevision === this.#phoneRevision;
		}
		applyCallAttempt(attempt, token) {
			if (this.isCompleted() || !this.isCurrentRequest(token)) {
				return false;
			}
			this.#callAttempt = attempt;
			if (token.channelRevision === this.#channelRevision) {
				this.#channel = ConfirmationChannel.Call;
			}
			return true;
		}
		dropCallAttempt() {
			if (this.isCompleted()) {
				return;
			}
			this.#callAttempt = null;
			this.#channelRevision += 1;
			this.#channel = ConfirmationChannel.Sms;
		}
		switchToSms() {
			if (this.isCompleted()) {
				return;
			}
			this.#channel = ConfirmationChannel.Sms;
			this.#channelRevision += 1;
		}
		selectCall() {
			if (this.isCompleted()) {
				return;
			}
			this.#channel = ConfirmationChannel.Call;
			this.#channelRevision += 1;
		}
		switchToCall() {
			if (this.isCompleted() || this.#callAttempt === null) {
				return false;
			}
			this.#channel = ConfirmationChannel.Call;
			this.#channelRevision += 1;
			return true;
		}
		markSmsSent(smsResendAt = null) {
			if (this.isCompleted()) {
				return;
			}
			this.#smsWasSent = true;
			this.#smsSendError = null;
			this.#smsResendAt = smsResendAt;
		}
		markSmsSendFailed(message) {
			if (this.isCompleted()) {
				return;
			}
			this.#smsWasSent = false;
			this.#smsSendError = message;
		}
		setSmsResendAt(smsResendAt) {
			if (!this.isCompleted()) {
				this.#smsResendAt = smsResendAt;
			}
		}
		confirm(channel) {
			if (this.isCompleted()) {
				return false;
			}
			this.#terminalStatus = channel;
			return true;
		}
	}

	const ConfirmationScenario = Object.freeze({
		Setup: 'setup',
		Login: 'login'
	});
	const CallStatus = Object.freeze({
		Pending: 'pending',
		Confirmed: 'confirmed',
		Expired: 'expired',
		Unavailable: 'unavailable'
	});
	const CallErrorCode = Object.freeze({
		Unknown: 'unknown',
		Unavailable: 'unavailable',
		InvalidRequest: 'invalid_request',
		Forbidden: 'forbidden',
		Expired: 'expired',
		StaleAttempt: 'stale_attempt',
		CompletionFailed: 'completion_failed'
	});
	const createCallFailure = (code, captchaSid = null) => Object.assign(new Error(`Phone confirmation call failed: ${code}`), {
		code,
		captchaSid
	});
	const isCallFailure = value => main_core.Type.isObjectLike(value) && Object.values(CallErrorCode).includes(value.code);
	const ATTEMPT_ENDING_STATUS = Object.freeze({
		[CallErrorCode.Unknown]: null,
		[CallErrorCode.Unavailable]: null,
		[CallErrorCode.InvalidRequest]: CallStatus.Unavailable,
		[CallErrorCode.Forbidden]: CallStatus.Unavailable,
		[CallErrorCode.Expired]: CallStatus.Expired,
		[CallErrorCode.StaleAttempt]: CallStatus.Unavailable,
		[CallErrorCode.CompletionFailed]: CallStatus.Unavailable
	});
	const readAttemptEndingStatus = rejection => isCallFailure(rejection) ? ATTEMPT_ENDING_STATUS[rejection.code] : null;
	const readCaptchaDemand = rejection => isCallFailure(rejection) && main_core.Type.isStringFilled(rejection.captchaSid) ? String(rejection.captchaSid) : null;
	const ACTION = Object.freeze({
		[ConfirmationScenario.Setup]: Object.freeze({
			start: 'intranet.v2.Otp.startSetupConfirmationCall',
			status: 'intranet.v2.Otp.getSetupConfirmationCallStatus',
			complete: 'intranet.v2.Otp.completeSetupConfirmationCall'
		}),
		[ConfirmationScenario.Login]: Object.freeze({
			start: 'intranet.v2.Otp.startLoginConfirmationCall',
			status: 'intranet.v2.Otp.getLoginConfirmationCallStatus',
			complete: 'intranet.v2.Otp.completeLoginConfirmationCall'
		})
	});
	const TERMINAL_STATUS = Object.freeze({
		confirmed_by_call: ConfirmationChannel.Call,
		confirmed_by_sms: ConfirmationChannel.Sms
	});
	const SIGNATURE_PHONE_REVISION = 0;
	const isFilledObject = value => main_core.Type.isObjectLike(value) && Object.keys(value).length > 0;
	const isNetworkSocketConfig = value => isFilledObject(value) && main_core.Type.isStringFilled(value.url) && main_core.Type.isBoolean(value.jsonRpc);
	const CAPTCHA_REQUIRED_CODE = 'captcha_required';
	const readCaptchaSid = rejection => {
		const errors = isFilledObject(rejection) ? rejection.errors : null;
		if (!main_core.Type.isArrayFilled(errors)) {
			return null;
		}
		const demand = errors.find(error => error?.code === CAPTCHA_REQUIRED_CODE);
		const captchaSid = demand?.customData?.captchaSid;
		return main_core.Type.isStringFilled(captchaSid) ? String(captchaSid) : null;
	};
	const readErrorCode = rejection => {
		const errors = isFilledObject(rejection) ? rejection.errors : null;
		const code = main_core.Type.isArrayFilled(errors) ? errors[0]?.code : null;
		return Object.values(CallErrorCode).includes(code) ? code : CallErrorCode.Unknown;
	};
	class PhoneConfirmationApi {
		#scenario;
		#signedUserId;
		constructor(scenario, options = {}) {
			this.#scenario = scenario;
			this.#signedUserId = options.signedUserId ?? '';
		}
		async startCall(phoneNumber = '') {
			const data = this.#isSetup() ? this.#toSetupData({
				phoneNumber
			}) : {};
			return this.#toAttempt(await this.#run('start', data));
		}
		async readCallStatus(confirmationCallId) {
			const data = this.#isSetup() ? this.#toSetupData({
				confirmationCallId
			}) : {
				confirmationCallId
			};
			return this.#toStatus(await this.#run('status', data));
		}
		async completeCall(request) {
			const data = this.#isSetup() ? this.#toSetupData({
				confirmationCallId: request.confirmationCallId,
				...(main_core.Type.isStringFilled(request.flowId) ? {
					flowId: request.flowId
				} : {})
			}) : {
				confirmationCallId: request.confirmationCallId,
				rememberDevice: request.rememberDevice === true ? 'Y' : 'N',
				captchaWord: request.captchaWord ?? '',
				captchaSid: request.captchaSid ?? ''
			};
			return this.#toTerminalChannel(await this.#run('complete', data));
		}
		#isSetup() {
			return this.#scenario === ConfirmationScenario.Setup;
		}
		#toSetupData(data) {
			return {
				...data,
				signedUserId: this.#signedUserId,
				phoneRevision: SIGNATURE_PHONE_REVISION
			};
		}
		async #run(kind, data) {
			try {
				const response = await main_core.ajax.runAction(ACTION[this.#scenario][kind], {
					data
				});
				return isFilledObject(response?.data) ? response.data : {};
			} catch (rejection) {
				throw createCallFailure(readErrorCode(rejection), readCaptchaSid(rejection));
			}
		}
		#toAttempt(data) {
			const confirmationCallId = String(data.confirmationCallId ?? '');
			const providerPhoneNumber = String(data.providerPhoneNumber ?? '');
			const expiresAt = Number(data.expiresAt ?? 0);
			const socketConfig = data.pullConfig;
			if (confirmationCallId === '' || providerPhoneNumber === '' || !Number.isInteger(expiresAt) || expiresAt <= 0 || !isNetworkSocketConfig(socketConfig)) {
				throw createCallFailure(CallErrorCode.Unknown);
			}
			return {
				confirmationCallId,
				providerPhoneNumber,
				expiresAt,
				socketConfig
			};
		}
		#toStatus(data) {
			const status = String(data.status ?? '');
			if (!Object.values(CallStatus).includes(status)) {
				throw createCallFailure(CallErrorCode.Unknown);
			}
			return {
				status: status,
				reason: main_core.Type.isStringFilled(data.reason) ? String(data.reason) : null
			};
		}
		#toTerminalChannel(data) {
			const channel = TERMINAL_STATUS[String(data.terminalStatus ?? '')];
			if (channel === undefined) {
				throw createCallFailure(CallErrorCode.Unknown);
			}
			return channel;
		}
	}

	const MIN_STATUS_CHECK_INTERVAL = 5000;
	const STATUS_POLL_INTERVAL = 5000;
	const StatusCheckReason = Object.freeze({
		StatusPoll: 'statusPoll',
		VisibilityChange: 'visibilityChange',
		ExpiryBoundary: 'expiryBoundary'
	});
	class StatusCoordinator {
		#onStatusCheck;
		#getCurrentTime;
		#isStarted = false;
		#expiryTimeoutId = null;
		#statusPollTimeoutId = null;
		#lastVisibilityCheckAt = null;
		constructor(options) {
			this.#onStatusCheck = options.onStatusCheck;
			this.#getCurrentTime = options.getCurrentTime ?? (() => Date.now());
		}
		isActive() {
			return this.#isStarted;
		}
		start(attempt) {
			if (this.isActive()) {
				return false;
			}
			this.#isStarted = true;
			main_core.Event.bind(document, 'visibilitychange', this.#handleVisibilityChange);
			this.#scheduleStatusPoll();
			this.#scheduleExpiryCheck(attempt.expiresAt);
			return true;
		}
		stop() {
			this.#isStarted = false;
			main_core.Event.unbind(document, 'visibilitychange', this.#handleVisibilityChange);
			if (this.#expiryTimeoutId !== null) {
				clearTimeout(this.#expiryTimeoutId);
				this.#expiryTimeoutId = null;
			}
			if (this.#statusPollTimeoutId !== null) {
				clearTimeout(this.#statusPollTimeoutId);
				this.#statusPollTimeoutId = null;
			}
			this.#lastVisibilityCheckAt = null;
		}
		#handleVisibilityChange = () => {
			if (document.visibilityState !== 'visible') {
				return;
			}
			const now = this.#getCurrentTime();
			if (this.#lastVisibilityCheckAt !== null && now - this.#lastVisibilityCheckAt < MIN_STATUS_CHECK_INTERVAL) {
				return;
			}
			this.#lastVisibilityCheckAt = now;
			this.#onStatusCheck(StatusCheckReason.VisibilityChange);
		};
		#scheduleExpiryCheck(expiresAtInSeconds) {
			const delay = Math.max(0, expiresAtInSeconds * 1000 - this.#getCurrentTime());
			this.#expiryTimeoutId = setTimeout(() => {
				this.#expiryTimeoutId = null;
				this.#onStatusCheck(StatusCheckReason.ExpiryBoundary);
			}, delay);
		}
		#scheduleStatusPoll() {
			this.#statusPollTimeoutId = setTimeout(() => {
				this.#statusPollTimeoutId = null;
				if (!this.#isStarted) {
					return;
				}
				if (document.visibilityState === 'visible') {
					this.#onStatusCheck(StatusCheckReason.StatusPoll);
				}
				if (this.#isStarted) {
					this.#scheduleStatusPoll();
				}
			}, STATUS_POLL_INTERVAL);
		}
	}

	const MAX_CAPTCHA_DEMANDS = 5;
	const MAX_AUTO_RENEWALS = 2;
	const MAX_COMPLETION_RECHECKS = 1;
	class CallRuntime {
		state;
		api;
		createCoordinator;
		analytics;
		resolveCompletion;
		coordinator = null;
		events = {};
		statusRead = null;
		statusReadAttempt = null;
		completingAttempt = null;
		isReleased = false;
		awaitedAttempt = null;
		captchaDemands = 0;
		hasEndedAttempt = false;
		autoRenewals = 0;
		completionRechecks = 0;
		startToken = null;
		deadlineAttempt = null;
		constructor(options) {
			this.state = options.state ?? new PhoneConfirmationState();
			this.api = options.api;
			this.createCoordinator = main_core.Type.isFunction(options.createCoordinator) ? options.createCoordinator : coordinatorOptions => new StatusCoordinator(coordinatorOptions);
			this.analytics = main_core.Type.isObjectLike(options.analytics) ? options.analytics : {};
			this.resolveCompletion = main_core.Type.isFunction(options.resolveCompletion) ? options.resolveCompletion : () => ({});
		}
		setEvents(events) {
			this.events = main_core.Type.isObjectLike(events) ? events : {};
		}
		getState() {
			return this.state;
		}
		ensureStarted() {
			if (this.state.isCompleted()) {
				return Promise.resolve(false);
			}
			if (this.isStarting()) {
				return Promise.resolve(false);
			}
			this.isReleased = false;
			const attempt = this.state.getCallAttempt();
			if (attempt !== null) {
				return Promise.resolve(this.resumeAttempt(attempt));
			}
			if (this.hasEndedAttempt) {
				return Promise.resolve(false);
			}
			return this.start();
		}
		start() {
			this.autoRenewals = 0;
			return this.launchAttempt();
		}
		chooseCall() {
			this.hasEndedAttempt = false;
			this.autoRenewals = 0;
			const resumed = this.state.switchToCall();
			if (!resumed) {
				this.state.selectCall();
			}
			return resumed;
		}
		reachDeadline() {
			if (this.isStarting()) {
				return true;
			}
			const attempt = this.state.getCallAttempt();
			if (attempt === null || attempt === this.deadlineAttempt || !this.canRenew()) {
				return false;
			}
			this.deadlineAttempt = attempt;
			this.readDeadlineVerdict(attempt);
			return true;
		}
		switchToSms() {
			this.autoRenewals = 0;
			this.state.switchToSms();
			this.analytics.switchToSms?.();
		}
		switchToCall() {
			return this.state.switchToCall();
		}
		confirmBySms() {
			if (this.state.confirm(ConfirmationChannel.Sms)) {
				this.release();
			}
		}
		resumeCompletion() {
			const attempt = this.awaitedAttempt;
			return attempt === null ? Promise.resolve() : this.complete(attempt);
		}
		release() {
			this.isReleased = true;
			this.awaitedAttempt = null;
			this.stopCoordinator();
			this.state.openRequest();
		}
		resumeAttempt(attempt) {
			if (this.coordinator !== null) {
				return false;
			}
			if (this.startCoordinator(attempt) === false) {
				this.state.dropCallAttempt();
				this.reportFailure(CallStatus.Unavailable);
				return false;
			}
			this.readStatus();
			return true;
		}
		launchAttempt() {
			if (this.state.isCompleted()) {
				return Promise.resolve(false);
			}
			this.isReleased = false;
			this.stopCoordinator();
			this.awaitedAttempt = null;
			this.deadlineAttempt = null;
			this.captchaDemands = 0;
			this.completionRechecks = 0;
			this.hasEndedAttempt = false;
			this.state.dropCallAttempt();
			const token = this.state.openRequest();
			this.startToken = token;
			return this.api.startCall(this.state.getPhoneNumber()).then(attempt => this.applyStartedAttempt(attempt, token), () => this.failStartedAttempt(token));
		}
		readDeadlineVerdict(attempt) {
			return this.readStatus().then(() => {
				if (this.state.getCallAttempt() === attempt && !this.state.isCompleted() && !this.isReleased) {
					this.events.onAttempt?.(attempt);
				}
			});
		}
		settleStart(token) {
			if (this.startToken === token) {
				this.startToken = null;
			}
		}
		isStarting() {
			return this.startToken !== null && this.state.isCurrentRequest(this.startToken);
		}
		canRenew() {
			return !this.isReleased && !this.state.isCompleted() && this.state.getChannel() === ConfirmationChannel.Call && this.autoRenewals < MAX_AUTO_RENEWALS && document.visibilityState === 'visible';
		}
		renew() {
			this.autoRenewals += 1;
			this.events.onRenewal?.();
			this.launchAttempt();
		}
		applyStartedAttempt(attempt, token) {
			this.settleStart(token);
			if (!this.state.applyCallAttempt(attempt, token)) {
				return false;
			}
			if (this.startCoordinator(attempt) === false) {
				this.state.dropCallAttempt();
				this.reportFailure(CallStatus.Unavailable);
				return false;
			}
			this.events.onAttempt?.(attempt);
			return true;
		}
		failStartedAttempt(token) {
			this.settleStart(token);
			if (this.state.isCurrentRequest(token)) {
				this.reportFailure(CallStatus.Unavailable);
			}
			return false;
		}
		startCoordinator(attempt) {
			this.stopCoordinator();
			this.coordinator = this.createCoordinator({
				onStatusCheck: () => this.readStatus()
			});
			if (this.coordinator.start(attempt) === true) {
				return true;
			}
			this.stopCoordinator();
			return false;
		}
		stopCoordinator() {
			this.coordinator?.stop();
			this.coordinator = null;
		}
		readStatus() {
			const attempt = this.state.getCallAttempt();
			if (attempt === null || this.state.isCompleted()) {
				return Promise.resolve();
			}
			if (this.statusRead !== null && this.statusReadAttempt === attempt) {
				return this.statusRead;
			}
			const statusRead = this.api.readCallStatus(attempt.confirmationCallId).then(result => this.applyStatus(result.status, attempt), rejection => this.applyReadFailure(rejection, attempt)).then(() => {
				if (this.statusRead === statusRead) {
					this.statusRead = null;
					this.statusReadAttempt = null;
				}
			});
			this.statusRead = statusRead;
			this.statusReadAttempt = attempt;
			return statusRead;
		}
		applyReadFailure(rejection, attempt) {
			if (this.state.getCallAttempt() !== attempt || this.state.isCompleted() || this.isReleased) {
				return;
			}
			const status = readAttemptEndingStatus(rejection);
			if (status !== null) {
				this.reportFailure(status);
			}
		}
		applyStatus(status, attempt) {
			if (this.state.getCallAttempt() !== attempt || this.state.isCompleted()) {
				return Promise.resolve();
			}
			if (status === CallStatus.Confirmed) {
				return this.complete(attempt);
			}
			if (status !== CallStatus.Pending && !this.isReleased) {
				this.reportFailure(status);
			}
			return Promise.resolve();
		}
		complete(attempt) {
			if (this.state.getCallAttempt() !== attempt || this.completingAttempt === attempt || this.state.isCompleted()) {
				return Promise.resolve();
			}
			const completion = this.resolveCompletion();
			if (completion === null) {
				this.awaitedAttempt = attempt;
				this.stopCoordinator();
				if (!this.isReleased) {
					this.events.onCompletionPending?.();
				}
				return Promise.resolve();
			}
			this.awaitedAttempt = null;
			this.completingAttempt = attempt;
			return this.api.completeCall({
				...completion,
				confirmationCallId: attempt.confirmationCallId
			}).then(channel => {
				this.settleCompletion(attempt);
				if (this.state.getCallAttempt() !== attempt) {
					return;
				}
				if (!this.state.confirm(channel)) {
					return;
				}
				this.release();
				this.analytics.success?.();
				this.events.onConfirmed?.(channel);
			}, rejection => {
				this.settleCompletion(attempt);
				this.applyCompletionFailure(rejection, attempt);
			});
		}
		settleCompletion(attempt) {
			if (this.completingAttempt === attempt) {
				this.completingAttempt = null;
			}
		}
		applyCompletionFailure(rejection, attempt) {
			if (this.state.getCallAttempt() !== attempt || this.state.isCompleted() || this.isReleased) {
				return;
			}
			const captchaSid = readCaptchaDemand(rejection);
			if (captchaSid !== null && main_core.Type.isFunction(this.events.onCaptchaDemand)) {
				if (this.captchaDemands >= MAX_CAPTCHA_DEMANDS) {
					this.reportFailure(CallStatus.Unavailable);
					return;
				}
				this.captchaDemands += 1;
				this.awaitedAttempt = attempt;
				this.stopCoordinator();
				this.events.onCaptchaDemand?.(captchaSid);
				return;
			}
			const status = readAttemptEndingStatus(rejection);
			if (status !== null) {
				this.reportFailure(status);
				return;
			}
			this.retainAttempt(attempt);
		}
		async retainAttempt(attempt) {
			this.awaitedAttempt = attempt;
			if (this.coordinator === null && this.startCoordinator(attempt) === false) {
				this.reportFailure(CallStatus.Unavailable);
				return;
			}
			if (this.completionRechecks >= MAX_COMPLETION_RECHECKS) {
				return;
			}
			this.completionRechecks += 1;
			await this.statusRead;
			if (this.state.getCallAttempt() === attempt && !this.state.isCompleted() && !this.isReleased) {
				await this.readStatus();
			}
		}
		reportFailure(status) {
			this.hasEndedAttempt = true;
			this.analytics.failure?.(status);
			if (status === CallStatus.Expired && this.canRenew()) {
				this.renew();
				return;
			}
			this.state.dropCallAttempt();
			this.release();
			this.events.onFailure?.(status);
		}
	}

	exports.CallErrorCode = CallErrorCode;
	exports.CallRuntime = CallRuntime;
	exports.CallStatus = CallStatus;
	exports.ConfirmationChannel = ConfirmationChannel;
	exports.ConfirmationScenario = ConfirmationScenario;
	exports.PhoneConfirmationApi = PhoneConfirmationApi;
	exports.PhoneConfirmationState = PhoneConfirmationState;
	exports.StatusCheckReason = StatusCheckReason;
	exports.StatusCoordinator = StatusCoordinator;
	exports.buildCallLink = buildCallLink;
	exports.createCallFailure = createCallFailure;
	exports.formatRemainingTime = formatRemainingTime;
	exports.getRemainingSecondsFromNow = getRemainingSecondsFromNow;
	exports.resolveResendAt = resolveResendAt;

})(this.BX.Intranet.PhoneConfirmation = this.BX.Intranet.PhoneConfirmation || {}, BX);
//# sourceMappingURL=phone-confirmation.bundle.js.map
