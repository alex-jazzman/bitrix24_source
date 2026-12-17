import { type NotificationsModel } from 'booking.model.notifications';
import { type AdvertisingResourceType } from 'booking.model.resource-creation-wizard';
import { type SlotRange } from 'booking.model.resources';

export type AdvertisingResourceTypeDto = {
	code: string,
	name: string,
	description: string,
	relatedResourceTypeId: number,
};

export type CompanyScheduleSlotDto = {
	id: number | string | null,
	from: number,
	to: number,
	weekDays: string[],
	slotSize: number,
	timezone: string,
	isCompanySchedule: boolean,
};

export type NotificationTemplateDto = {
	type: string,
	text: string,
	textSms: string,
};

export type NotificationDelayValueDto = {
	name: string,
	value: number,
};

export type NotificationDto = {
	type: string,
	templates: NotificationTemplateDto[],
	managerNotification: string,
	isExpanded: boolean,
	settings: {
		counter: {
			delayValues: NotificationDelayValueDto[],
		},
		notification: {
			delayValues: NotificationDelayValueDto[],
			repeatValues: NotificationDelayValueDto[],
			repeatIntervalValues: NotificationDelayValueDto[],
		},
	},
};

export type NotificationSenderDto = {
	code: string,
	canUse: boolean,
	notifications: Record<string, { name: string, value: string }>,
};

export type NotificationsSettingsDto = {
	notifications: NotificationDto[],
	senders: NotificationSenderDto[],
	showLicenseWarning: boolean | number,
};

export type ResourceWizardDto = {
	advertisingResourceTypes?: AdvertisingResourceTypeDto[],
	companyScheduleSlots: CompanyScheduleSlotDto[],
	isCompanyScheduleAccess: boolean | number,
	companyScheduleUrl: string,
	weekStart: string,
	isChannelChoiceAvailable: boolean | number,
	notificationsSettings: NotificationsSettingsDto,
};

export type ResourceWizardData = {
	advertisingTypes: AdvertisingResourceType[],
	companyScheduleSlots: SlotRange[],
	isCompanyScheduleAccess: boolean,
	showLicenseWarning: boolean,
	companyScheduleUrl: string,
	weekStart: string,
	isChannelChoiceAvailable: boolean | number,
	notifications: NotificationsModel[],
};
