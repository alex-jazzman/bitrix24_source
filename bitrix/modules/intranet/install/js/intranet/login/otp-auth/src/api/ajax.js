import { ajax } from 'main.core';
import { ConfirmationScenario, PhoneConfirmationApi } from 'intranet.phone-confirmation';

export class Ajax
{
	static sendAuthSms(): Promise
	{
		return ajax.runAction('intranet.v2.Otp.sendAuthSms', {});
	}

	static sendAuthEmail(): Promise
	{
		return ajax.runAction('intranet.v2.Otp.sendAuthEmail', {});
	}

	static sendMobilePush(channelTag: string): Promise
	{
		return ajax.runAction('intranet.v2.Otp.sendMobilePush', {
			data: {
				channelTag,
			},
		});
	}

	static sendRequestRecoverAccess(): Promise
	{
		return ajax.runAction('intranet.v2.Otp.sendRequestRecoverAccess', {});
	}

	static getRequestRecoverAccessStatus(): Promise
	{
		return ajax.runAction('intranet.v2.Otp.getRequestRecoverAccessStatus', {});
	}

	static resetOtpSession(): Promise
	{
		return ajax.runAction('intranet.v2.Otp.resetOtpSession', {});
	}

	static createConfirmationCallApi(): PhoneConfirmationApi
	{
		return new PhoneConfirmationApi(ConfirmationScenario.Login);
	}
}
