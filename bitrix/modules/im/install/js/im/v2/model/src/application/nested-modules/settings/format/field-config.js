import { Type, type JsonValue } from 'main.core';

import { Settings } from 'im.v2.const';

import { prepareNotificationSettings } from './format-functions';

import type { FieldsConfig } from '../../../../utils/validate';

export const MAX_SOUND_VOLUME = 100;

const MIN_SOUND_VOLUME = 0;
const NumericValue = /^\s*-?\d+(\.\d+)?\s*$/;

// The server sends volume levels as strings, the messenger itself sets them as numbers.
const isSoundVolume = (target: JsonValue): boolean => {
	if (Type.isNumber(target))
	{
		return Number.isFinite(target);
	}

	return Type.isString(target) && NumericValue.test(target);
};

const toSoundVolume = (target: JsonValue): number => {
	const level = Math.round(Number(target));

	return Math.min(Math.max(level, MIN_SOUND_VOLUME), MAX_SOUND_VOLUME);
};

const soundVolumeFieldConfig = (settingName: string) => {
	return {
		fieldName: settingName,
		targetFieldName: settingName,
		checkFunction: isSoundVolume,
		formatFunction: toSoundVolume,
	};
};

export const settingsFieldsConfig: FieldsConfig = [
	{
		fieldName: Settings.notification.enableSound,
		targetFieldName: Settings.notification.enableSound,
		checkFunction: Type.isBoolean,
	},
	{
		fieldName: Settings.notification.enableAutoRead,
		targetFieldName: Settings.notification.enableAutoRead,
		checkFunction: Type.isBoolean,
	},
	{
		fieldName: Settings.notification.mode,
		targetFieldName: Settings.notification.mode,
		checkFunction: Type.isString,
	},
	{
		fieldName: Settings.notification.enableWeb,
		targetFieldName: Settings.notification.enableWeb,
		checkFunction: Type.isBoolean,
	},
	{
		fieldName: Settings.notification.enableMail,
		targetFieldName: Settings.notification.enableMail,
		checkFunction: Type.isBoolean,
	},
	{
		fieldName: Settings.notification.enablePush,
		targetFieldName: Settings.notification.enablePush,
		checkFunction: Type.isBoolean,
	},
	{
		fieldName: 'notifications',
		targetFieldName: 'notifications',
		checkFunction: Type.isArray,
		formatFunction: prepareNotificationSettings,
	},
	soundVolumeFieldConfig(Settings.sound.general),
	soundVolumeFieldConfig(Settings.sound.messages),
	soundVolumeFieldConfig(Settings.sound.notifications),
	soundVolumeFieldConfig(Settings.sound.calls),
	soundVolumeFieldConfig(Settings.sound.service),
	{
		fieldName: Settings.sound.muted,
		targetFieldName: Settings.sound.muted,
		checkFunction: Type.isBoolean,
	},
	{
		fieldName: Settings.message.bigSmiles,
		targetFieldName: Settings.message.bigSmiles,
		checkFunction: Type.isBoolean,
	},
	{
		fieldName: Settings.appearance.background,
		targetFieldName: Settings.appearance.background,
		checkFunction: Type.isString,
	},
	{
		fieldName: Settings.appearance.alignment,
		targetFieldName: Settings.appearance.alignment,
		checkFunction: Type.isString,
	},
	{
		fieldName: Settings.recent.showBirthday,
		targetFieldName: Settings.recent.showBirthday,
		checkFunction: Type.isBoolean,
	},
	{
		fieldName: Settings.recent.showInvited,
		targetFieldName: Settings.recent.showInvited,
		checkFunction: Type.isBoolean,
	},
	{
		fieldName: Settings.recent.showLastMessage,
		targetFieldName: Settings.recent.showLastMessage,
		checkFunction: Type.isBoolean,
	},
	{
		fieldName: Settings.hotkey.sendByEnter,
		targetFieldName: Settings.hotkey.sendByEnter,
		checkFunction: Type.isString,
		formatFunction: (target) => {
			return target === '1';
		},
	},
	{
		fieldName: Settings.hotkey.sendByEnter,
		targetFieldName: Settings.hotkey.sendByEnter,
		checkFunction: Type.isBoolean,
	},
	{
		fieldName: Settings.desktop.enableRedirect,
		targetFieldName: Settings.desktop.enableRedirect,
		checkFunction: Type.isBoolean,
	},
	{
		fieldName: Settings.user.status,
		targetFieldName: Settings.user.status,
		checkFunction: Type.isString,
	},
	{
		fieldName: Settings.message.defaultReaction,
		targetFieldName: Settings.message.defaultReaction,
		checkFunction: Type.isString,
	},
];
