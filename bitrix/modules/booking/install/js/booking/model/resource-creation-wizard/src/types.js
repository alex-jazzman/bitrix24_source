import type { ResourceModel } from 'booking.model.resources';
import { Communication } from 'booking.const';
export type { ResourceModel };

export const WizardMode = Object.freeze({
	Create: 'create',
	Edit: 'edit',
	Copy: 'copy',
});

export type ResourceId = number | null;

export type WizardModeType = $Values<typeof WizardMode>;

export type ResourceCreationWizardState = {
	mode: WizardModeType;
	resourceId: ResourceId;
	sourceResourceId: ResourceId;
	resourceName: string;
	resourceAvatarFile: File | null;
	resource: ResourceModel;
	templateTypePreselectionContext: TemplateTypePreselectionContext | null;
	advertisingResourceTypes: AdvertisingResourceType[],
	isCompanySchedule: boolean;
	favorite: boolean;
	fetching: boolean,
	step: number;
	slotLengthId: SlotLengthId;
	isSaving: boolean;
	isCompanyScheduleAccess: boolean;
	companyScheduleUrl: string;
	invalidResourceName: boolean;
	invalidResourceType: boolean;
	invalidIntegrationCalendarUser: boolean;
	invalidIntegrationCalendarRoom: boolean;
	weekStart: string;
	isChannelChoiceAvailable: boolean;
	isIntegrationCalendarEnabled: boolean;
	checkedForAll: { [type: string]: boolean };
	showLicenseWarning: boolean;
	senderCode: $Values<typeof Communication>;
}

export type TemplateTypePreselectionContext = {
	resourceTypeId: number | null,
	slotLength: number,
};

export type InitPayload = {
	resourceId: ResourceId,
	resource?: ResourceModel,
	step: number;
	favorite?: boolean;
}

export type ResourceCreationType = {
	code: string;
	name: string;
	icon: string;
	description?: string;
	relatedResourceTypeId: number,
	value: number;
}

export type AdvertisingResourceType = {
	code: string;
	name: string;
	description: string;
	relatedResourceTypeId: number;
}

export type SlotLengthId = 0 | 60 | 120 | 1440 | 10080;
