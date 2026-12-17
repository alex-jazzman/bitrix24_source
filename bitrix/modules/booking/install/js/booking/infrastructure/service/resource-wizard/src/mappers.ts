import { type NotificationsModel } from 'booking.model.notifications';
import { type AdvertisingResourceType } from 'booking.model.resource-creation-wizard';
import { type SlotRange } from 'booking.model.resources';

import { type ResourceWizardData, type ResourceWizardDto } from './types';

export function mapDtoToData(dto: ResourceWizardDto): ResourceWizardData
{
	return {
		advertisingTypes: mapAdvertisingTypes(dto),
		companyScheduleSlots: mapCompanyScheduleSlots(dto),
		isCompanyScheduleAccess: mapCompanyScheduleAccess(dto),
		showLicenseWarning: mapShowLicenseWarning(dto),
		companyScheduleUrl: mapCompanyScheduleUrl(dto),
		weekStart: mapWeekStart(dto),
		isChannelChoiceAvailable: mapIsChannelChoiceAvailable(dto),
		notifications: mapNotifications(dto),
	};
}

function mapAdvertisingTypes(dto: ResourceWizardDto): AdvertisingResourceType[]
{
	return dto.advertisingResourceTypes ?? [];
}

function mapCompanyScheduleSlots(dto: ResourceWizardDto): SlotRange[]
{
	return dto.companyScheduleSlots;
}

function mapCompanyScheduleAccess(dto: ResourceWizardDto): boolean
{
	return Boolean(dto.isCompanyScheduleAccess);
}

function mapShowLicenseWarning(dto: ResourceWizardDto): boolean
{
	return Boolean(dto.notificationsSettings.showLicenseWarning);
}

function mapCompanyScheduleUrl(dto: ResourceWizardDto): string
{
	return dto.companyScheduleUrl;
}

function mapWeekStart(dto: ResourceWizardDto): string
{
	return dto.weekStart;
}

function mapIsChannelChoiceAvailable(dto: ResourceWizardDto): boolean | number
{
	return dto.isChannelChoiceAvailable;
}

function mapNotifications(dto: ResourceWizardDto): NotificationsModel[]
{
	return dto.notificationsSettings.notifications;
}
