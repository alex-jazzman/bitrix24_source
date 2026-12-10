import { CallRuntime, CallStatus } from 'intranet.phone-confirmation';
import { Ajax } from './api/ajax';
import { OtpCallAnalyticsEvent, sendOtpAnalytics } from './analytics';

/**
 * Confirmation call of the deferred login. The lifecycle of the attempt belongs to the shared
 * runtime, the login screen brings the api of its own scenario and the analytics of the auth form.
 */
export class ConfirmationCallRuntime extends CallRuntime
{
	constructor(options: Object = {})
	{
		super({
			...options,
			api: options.api ?? Ajax.createConfirmationCallApi(),
			analytics: {
				switchToSms: () => sendOtpAnalytics({ event: OtpCallAnalyticsEvent.SwitchToSms }),
				success: () => sendOtpAnalytics({ event: OtpCallAnalyticsEvent.Success }),
				failure: (status: string) => sendOtpAnalytics({
					event: status === CallStatus.Expired
						? OtpCallAnalyticsEvent.Expired
						: OtpCallAnalyticsEvent.Unavailable,
				}),
			},
		});
	}
}
