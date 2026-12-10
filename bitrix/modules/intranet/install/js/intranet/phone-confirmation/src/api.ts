import { ajax, Type } from 'main.core';
import { ConfirmationChannel, type CallAttempt, type NetworkSocketConfig } from './state';

export const ConfirmationScenario = Object.freeze({
	Setup: 'setup',
	Login: 'login',
});

export type ConfirmationScenario = (typeof ConfirmationScenario)[keyof typeof ConfirmationScenario];

export const CallStatus = Object.freeze({
	Pending: 'pending',
	Confirmed: 'confirmed',
	Expired: 'expired',
	Unavailable: 'unavailable',
});

export type CallStatus = (typeof CallStatus)[keyof typeof CallStatus];

export const CallErrorCode = Object.freeze({
	Unknown: 'unknown',
	Unavailable: 'unavailable',
	InvalidRequest: 'invalid_request',
	Forbidden: 'forbidden',
	Expired: 'expired',
	StaleAttempt: 'stale_attempt',
	CompletionFailed: 'completion_failed',
});

export type CallErrorCode = (typeof CallErrorCode)[keyof typeof CallErrorCode];

export type CallStatusResult = {
	status: CallStatus,
	reason: string | null,
};

export type CompletionRequest = {
	confirmationCallId: string,
	flowId?: string | null,
	rememberDevice?: boolean,
	captchaWord?: string,
	captchaSid?: string,
};

export type CallFailure = Error & { code: CallErrorCode, captchaSid: string | null };

export const createCallFailure = (
	code: CallErrorCode,
	captchaSid: string | null = null,
): CallFailure => Object.assign(
	new Error(`Phone confirmation call failed: ${code}`),
	{ code, captchaSid },
);

export const isCallFailure = (value: unknown): value is CallFailure => (
	Type.isObjectLike(value) && Object.values(CallErrorCode).includes(value.code as CallErrorCode)
);

/**
 * `Unknown` keeps the attempt alive on purpose: it stands for a rejection the client could not read,
 * which in practice is a request that never reached the server, and dropping the attempt there would
 * charge a new outgoing call for every network hiccup. A terminal verdict of a later contract lands
 * here too and is waited out until the deadline - this entry is the one place to change for it.
 */
const ATTEMPT_ENDING_STATUS: Record<CallErrorCode, CallStatus | null> = Object.freeze({
	[CallErrorCode.Unknown]: null,
	[CallErrorCode.Unavailable]: null,
	[CallErrorCode.InvalidRequest]: CallStatus.Unavailable,
	[CallErrorCode.Forbidden]: CallStatus.Unavailable,
	[CallErrorCode.Expired]: CallStatus.Expired,
	[CallErrorCode.StaleAttempt]: CallStatus.Unavailable,
	[CallErrorCode.CompletionFailed]: CallStatus.Unavailable,
});

/**
 * The status the attempt ends with, or null when the rejection carries no verdict of the server: an
 * undelivered request leaves the attempt alive, while a retry costs a new outgoing call.
 */
export const readAttemptEndingStatus = (rejection: unknown): CallStatus | null => (
	isCallFailure(rejection) ? ATTEMPT_ENDING_STATUS[rejection.code] : null
);

/**
 * The fresh sid of a captcha the server demands for the next completion, or null when it demands
 * none. The demand travels beside the business code of the same rejection and leaves the confirmed
 * attempt alive, so the answer to it costs a captcha instead of another outgoing call.
 */
export const readCaptchaDemand = (rejection: unknown): string | null => (
	isCallFailure(rejection) && Type.isStringFilled(rejection.captchaSid)
		? String(rejection.captchaSid)
		: null
);

type ActionKind = 'start' | 'status' | 'complete';

const ACTION: Record<ConfirmationScenario, Record<ActionKind, string>> = Object.freeze({
	[ConfirmationScenario.Setup]: Object.freeze({
		start: 'intranet.v2.Otp.startSetupConfirmationCall',
		status: 'intranet.v2.Otp.getSetupConfirmationCallStatus',
		complete: 'intranet.v2.Otp.completeSetupConfirmationCall',
	}),
	[ConfirmationScenario.Login]: Object.freeze({
		start: 'intranet.v2.Otp.startLoginConfirmationCall',
		status: 'intranet.v2.Otp.getLoginConfirmationCallStatus',
		complete: 'intranet.v2.Otp.completeLoginConfirmationCall',
	}),
});

const TERMINAL_STATUS: Record<string, ConfirmationChannel> = Object.freeze({
	confirmed_by_call: ConfirmationChannel.Call,
	confirmed_by_sms: ConfirmationChannel.Sms,
});

/**
 * Setup actions keep the parameter in their signature while the server derives the revision from the
 * confirmed phone itself, so the client never names the revision an attempt is bound to.
 */
const SIGNATURE_PHONE_REVISION = 0;

const isFilledObject = (value: unknown): value is Record<string, unknown> => (
	Type.isObjectLike(value) && Object.keys(value as Record<string, unknown>).length > 0
);

const isNetworkSocketConfig = (value: unknown): value is NetworkSocketConfig => (
	isFilledObject(value)
	&& Type.isStringFilled(value.url)
	&& typeof value.jsonRpc === 'boolean'
);

const CAPTCHA_REQUIRED_CODE = 'captcha_required';

/**
 * The demand comes as an error of its own beside the one that names the business failure, so the sid
 * is taken from the error carrying the demand and not from the first error of the answer.
 */
const readCaptchaSid = (rejection: unknown): string | null => {
	const errors = isFilledObject(rejection) ? rejection.errors : null;

	if (!Type.isArrayFilled(errors))
	{
		return null;
	}

	const demand = (errors as Array<{ code?: string, customData?: { captchaSid?: unknown } }>)
		.find((error) => error?.code === CAPTCHA_REQUIRED_CODE);
	const captchaSid = demand?.customData?.captchaSid;

	return Type.isStringFilled(captchaSid) ? String(captchaSid) : null;
};

/**
 * An error the client cannot name gets `Unknown`. The `unavailable` code of the server is a bin for
 * every rejection of the network it could not name either, so the error form of it is read as
 * temporary, while the status form of the same word is a verdict and ends the attempt.
 */
const readErrorCode = (rejection: unknown): CallErrorCode => {
	const errors = isFilledObject(rejection) ? rejection.errors : null;
	const code = Type.isArrayFilled(errors) ? (errors as Array<{ code?: string }>)[0]?.code : null;

	return Object.values(CallErrorCode).includes(code as CallErrorCode)
		? (code as CallErrorCode)
		: CallErrorCode.Unknown;
};

export type PhoneConfirmationApiOptions = {
	signedUserId?: string,
};

export class PhoneConfirmationApi
{
	#scenario: ConfirmationScenario;
	#signedUserId: string;

	constructor(scenario: ConfirmationScenario, options: PhoneConfirmationApiOptions = {})
	{
		this.#scenario = scenario;
		this.#signedUserId = options.signedUserId ?? '';
	}

	async startCall(phoneNumber: string = ''): Promise<CallAttempt>
	{
		const data = this.#isSetup() ? this.#toSetupData({ phoneNumber }) : {};

		return this.#toAttempt(await this.#run('start', data));
	}

	async readCallStatus(confirmationCallId: string): Promise<CallStatusResult>
	{
		const data = this.#isSetup()
			? this.#toSetupData({ confirmationCallId })
			: { confirmationCallId };

		return this.#toStatus(await this.#run('status', data));
	}

	async completeCall(request: CompletionRequest): Promise<ConfirmationChannel>
	{
		const data = this.#isSetup()
			? this.#toSetupData({
				confirmationCallId: request.confirmationCallId,
				// A started skip of the device connect is finished by the server along with the call.
				...(Type.isStringFilled(request.flowId) ? { flowId: request.flowId } : {}),
			})
			: {
				confirmationCallId: request.confirmationCallId,
				rememberDevice: request.rememberDevice === true ? 'Y' : 'N',
				captchaWord: request.captchaWord ?? '',
				captchaSid: request.captchaSid ?? '',
			};

		return this.#toTerminalChannel(await this.#run('complete', data));
	}

	#isSetup(): boolean
	{
		return this.#scenario === ConfirmationScenario.Setup;
	}

	/**
	 * Setup actions resolve the user whose phone is confirmed from the signed id, not from the session.
	 */
	#toSetupData(data: Record<string, unknown>): Record<string, unknown>
	{
		return {
			...data,
			signedUserId: this.#signedUserId,
			phoneRevision: SIGNATURE_PHONE_REVISION,
		};
	}

	async #run(kind: ActionKind, data: Record<string, unknown>): Promise<Record<string, unknown>>
	{
		try
		{
			const response = await ajax.runAction(ACTION[this.#scenario][kind], { data });

			return isFilledObject(response?.data) ? response.data : {};
		}
		catch (rejection)
		{
			throw createCallFailure(readErrorCode(rejection), readCaptchaSid(rejection));
		}
	}

	#toAttempt(data: Record<string, unknown>): CallAttempt
	{
		const confirmationCallId = String(data.confirmationCallId ?? '');
		const providerPhoneNumber = String(data.providerPhoneNumber ?? '');
		const expiresAt = Number(data.expiresAt ?? 0);
		const socketConfig = data.pullConfig;

		if (
			confirmationCallId === ''
			|| providerPhoneNumber === ''
			|| !Number.isInteger(expiresAt)
			|| expiresAt <= 0
			|| !isNetworkSocketConfig(socketConfig)
		)
		{
			throw createCallFailure(CallErrorCode.Unknown);
		}

		return {
			confirmationCallId,
			providerPhoneNumber,
			expiresAt,
			socketConfig,
		};
	}

	#toStatus(data: Record<string, unknown>): CallStatusResult
	{
		const status = String(data.status ?? '');
		if (!Object.values(CallStatus).includes(status as CallStatus))
		{
			throw createCallFailure(CallErrorCode.Unknown);
		}

		return {
			status: status as CallStatus,
			reason: Type.isStringFilled(data.reason) ? String(data.reason) : null,
		};
	}

	#toTerminalChannel(data: Record<string, unknown>): ConfirmationChannel
	{
		const channel = TERMINAL_STATUS[String(data.terminalStatus ?? '')];
		if (channel === undefined)
		{
			throw createCallFailure(CallErrorCode.Unknown);
		}

		return channel;
	}
}
