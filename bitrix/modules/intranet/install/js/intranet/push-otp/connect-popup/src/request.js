import { ajax as Ajax } from 'main.core';

export const resumeOtpRequest = (signedUserId: string) => {
	return BX.ajax.runAction(
		'intranet.v2.Otp.resumeOtp',
		{
			mode: 'ajax',
			method: 'POST',
			data: {
				signedUserId,
			},
		},
	);
};

export const pauseOtpRequest = (days: number, signedUserId: string) => {
	return BX.ajax.runAction(
		'intranet.v2.Otp.pauseOtp',
		{
			mode: 'ajax',
			method: 'POST',
			data: {
				signedUserId,
				days,
			},
		},
	);
};

export const changeAuthPhoneRequest = (signedUserId: ?string, phoneNumber: string, flowId: ?string = null) => {
	return BX.ajax.runAction(
		'intranet.v2.Otp.changeAuthPhone',
		{
			method: 'POST',
			data: {
				signedUserId,
				flowId,
				phoneNumber,
			},
		},
	);
};

export const sendConfirmationCodeRequest = (signedUserId: ?string, flowId: ?string = null) => {
	return BX.ajax.runAction(
		'intranet.v2.Otp.sendConfirmationCode',
		{
			method: 'POST',
			data: {
				signedUserId,
				flowId,
			},
		},
	);
};

export const removeChannelRequest = (signedUserId: ?string, channel: string) => {
	return Ajax.runAction('intranet.v2.Otp.removeChannel', {
		method: 'POST',
		data: {
			signedUserId,
			channel,
		},
	});
};

export const deeplinkRequest = (intent: string, ttl: number) => {
	return Ajax.runAction('mobile.deeplink.get', {
		data: {
			intent,
			ttl,
		},
	});
};
