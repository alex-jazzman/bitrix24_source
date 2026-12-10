import {
	CallRuntime,
	CallStatus,
	ConfirmationScenario,
	PhoneConfirmationApi,
} from 'intranet.phone-confirmation';
import { Analytics } from './analytics';

/**
 * Confirmation call of the phone setup scenario. The lifecycle of the attempt belongs to the shared
 * runtime, the popup brings the api of its own scenario, the analytics of the settings and the
 * restart every newly accepted number needs.
 */
export class ConfirmationCallRuntime extends CallRuntime
{
	constructor(options: Object = {})
	{
		const { signedUserId, ...runtimeOptions } = options;

		super({
			...runtimeOptions,
			api: runtimeOptions.api ?? new PhoneConfirmationApi(ConfirmationScenario.Setup, { signedUserId }),
			analytics: {
				switchToSms: () => Analytics.sendEvent(Analytics.SWITCH_CALL_TO_SMS),
				success: () => Analytics.sendEvent(Analytics.CALL_CONFIRMATION_SUCCESS),
				failure: (status: string) => Analytics.sendEvent(status === CallStatus.Expired
					? Analytics.CALL_CONFIRMATION_EXPIRED
					: Analytics.CALL_CONFIRMATION_UNAVAILABLE),
			},
		});
	}

	/**
	 * Invalidate the previous phone before the server can save its replacement.
	 */
	invalidateForPhoneNumber(phoneNumber: string): void
	{
		this.release();
		this.state.dropCallAttempt();
		this.state.setPhoneNumber(phoneNumber);
		this.chooseCall();
	}

	restartForPhoneNumber(phoneNumber: string): Promise
	{
		this.state.setPhoneNumber(phoneNumber);

		return this.start();
	}
}
