import { ajax, Type } from 'main.core';

export class ProvisioningService
{
	async load(): Promise<string>
	{
		try
		{
			const response = await ajax.runAction('intranet.v2.Otp.getCurrentProvisioningUri', {
				method: 'POST',
				data: {},
			});
			const uri = response?.data?.provisioningUri;
			if (response?.status !== 'success' || !Type.isStringFilled(uri))
			{
				throw new Error('Invalid OTP provisioning response.');
			}

			const parsed = new URL(uri);
			if (
				parsed.protocol !== 'otpauth:'
				|| !['totp', 'hotp'].includes(parsed.host)
				|| decodeURIComponent(parsed.pathname).length <= 1
				|| !parsed.searchParams.get('secret')
				|| parsed.username !== ''
				|| parsed.password !== ''
				|| parsed.hash !== ''
			)
			{
				throw new Error('Invalid OTP provisioning URI.');
			}

			return uri;
		}
		catch
		{
			throw new Error('Unable to load current OTP provisioning.');
		}
	}
}
