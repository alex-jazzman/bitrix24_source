import { Loc, Runtime, Text, Type } from 'main.core';
import { AirButtonStyle } from 'ui.buttons';
import { type MessageBox } from 'ui.dialogs.messagebox';

import { removeChannelRequest } from './request';

export const EMAIL_CHANNEL = 'email';
const PHONE_CHANNEL = 'phone';

const PHRASES = {
	[PHONE_CHANNEL]: {
		title: 'INTRANET_PUSH_OTP_CONNECT_POPUP_REMOVE_CHANNEL_PHONE_TITLE',
		description: 'INTRANET_PUSH_OTP_CONNECT_POPUP_REMOVE_CHANNEL_PHONE_DESCRIPTION',
		descriptionNoValue: 'INTRANET_PUSH_OTP_CONNECT_POPUP_REMOVE_CHANNEL_PHONE_DESCRIPTION_NO_VALUE',
	},
	[EMAIL_CHANNEL]: {
		title: 'INTRANET_PUSH_OTP_CONNECT_POPUP_REMOVE_CHANNEL_EMAIL_TITLE',
		description: 'INTRANET_PUSH_OTP_CONNECT_POPUP_REMOVE_CHANNEL_EMAIL_DESCRIPTION',
		descriptionNoValue: 'INTRANET_PUSH_OTP_CONNECT_POPUP_REMOVE_CHANNEL_EMAIL_DESCRIPTION_NO_VALUE',
	},
};

type RemoveChannelDialogOptions = {
	channel: string,
	channelValue: string,
	signedUserId: ?string,
	onRemoved: () => void,
	onClose: () => void,
};

const normalizeChannel = (channel: string): string => {
	return channel === EMAIL_CHANNEL ? EMAIL_CHANNEL : PHONE_CHANNEL;
};

const renderMessage = (channel: string, channelValue: string): string => {
	if (!Type.isStringFilled(channelValue))
	{
		return Loc.getMessage(PHRASES[channel].descriptionNoValue);
	}

	return Loc.getMessage(PHRASES[channel].description, { '#CHANNEL#': Text.encode(channelValue) });
};

const showError = (UI, response: { errors?: Array<{ message?: string }> }): void => {
	const messages = (response?.errors ?? [])
		.map((error) => error?.message)
		.filter((message) => Type.isStringFilled(message))
	;

	UI.Notification.Center.notify({
		content: Text.encode(
			messages.length > 0
				? messages.join(' ')
				: Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_REMOVE_CHANNEL_FAILED_ERROR'),
		),
		autoHide: true,
		useAirDesign: true,
	});
};

export const showRemoveChannelDialog = async (options: RemoveChannelDialogOptions): Promise<MessageBox> => {
	const ui = await Runtime.loadExtension('ui.dialogs.messagebox', 'ui.notification');
	const channel = normalizeChannel(options.channel);
	const dialog = new ui.MessageBox({
		title: Loc.getMessage(PHRASES[channel].title),
		message: renderMessage(channel, options.channelValue),
		buttons: ui.MessageBoxButtons.OK_CANCEL,
		okCaption: Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_REMOVE_CHANNEL_SUBMIT_BTN'),
		cancelCaption: Loc.getMessage('INTRANET_PUSH_OTP_CONNECT_POPUP_REMOVE_CHANNEL_CANCEL_BTN'),
		useAirDesign: true,
		popupOptions: {
			closeByEsc: true,
			events: {
				onClose: options.onClose,
			},
		},
		onOk: () => {
			return Promise.resolve(removeChannelRequest(options.signedUserId, channel))
				.then(options.onRemoved, (response) => showError(ui.UI, response))
			;
		},
	});

	dialog.getOkButton().setStyle(AirButtonStyle.FILLED_ALERT);
	dialog.getOkButton().setDataSet({ testid: 'bx-intranet-push-otp-connect-popup-remove-channel-submit' });
	dialog.getCancelButton().setDataSet({ testid: 'bx-intranet-push-otp-connect-popup-remove-channel-cancel' });
	dialog.show();

	return dialog;
};
