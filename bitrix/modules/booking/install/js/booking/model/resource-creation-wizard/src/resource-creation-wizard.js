/* eslint-disable no-param-reassign,max-lines-per-function */
import { Loc, Type } from 'main.core';
import { BuilderModel } from 'ui.vue3.vuex';
import type { ActionTree, GetterTree, MutationTree } from 'ui.vue3.vuex';

import { Model, NotificationFieldsMap, ResourceEntityType, Communication } from 'booking.const';
import type { SlotRange } from 'booking.model.resources';
import type { IntegrationCalendarType, IntegrationCalendarDataType, Skus } from 'booking.model.resources';

import { getEmptyResource, getResource, getResourceCopy } from './lib/resource';
import { resolveDefaultSenderCode } from './lib/sender';
import { WizardMode } from './types';
import type {
	ResourceCreationWizardState,
	InitPayload,
	ResourceId,
	ResourceModel,
	AdvertisingResourceType,
	TemplateTypePreselectionContext,
} from './types';

function initMasterFromResource(commit: Function, resourceId: ResourceId, resource: ResourceModel): void
{
	commit('init', {
		resourceId,
		resource,
		step: 2,
	});
	commit('setCurrentResourceName', resource.name);
	commit('setSenderCode', resource.senderCode);

	commit(
		'setIsIntegrationCalendarEnabled',
		resource.entities?.find((ent) => ent.entityType === ResourceEntityType.Calendar)?.data?.userIds?.length > 0,
	);
}

export class ResourceCreationWizardModel extends BuilderModel
{
	getName(): string
	{
		return Model.ResourceCreationWizard;
	}

	getState(): ResourceCreationWizardState
	{
		return {
			mode: this.getVariable('mode', WizardMode.Create),
			resourceId: this.getVariable('resourceId', null),
			sourceResourceId: this.getVariable('sourceResourceId', null),
			resourceName: '',
			resourceAvatarFile: null,
			resource: getEmptyResource(),
			templateTypePreselectionContext: null,
			advertisingResourceTypes: [],
			companyScheduleSlots: [],
			isCompanySchedule: false,
			fetching: false,
			step: 1,
			isSaving: false,
			invalidResourceName: false,
			invalidResourceType: false,
			invalidIntegrationCalendarUser: false,
			invalidIntegrationCalendarRoom: false,
			isCompanyScheduleAccess: false,
			companyScheduleUrl: '',
			weekStart: 'Mon',
			checkedForAll: {},
			isChannelChoiceAvailable: true,
			isIntegrationCalendarEnabled: false,
		};
	}

	getGetters(): GetterTree<ResourceCreationWizardState, any>
	{
		return {
			/** @function resource-creation-wizard/isCreateMode */
			isCreateMode: (state): boolean => state.mode === WizardMode.Create,
			/** @function resource-creation-wizard/isEditMode */
			isEditMode: (state): boolean => state.mode === WizardMode.Edit,
			/** @function resource-creation-wizard/isCopyMode */
			isCopyMode: (state): boolean => state.mode === WizardMode.Copy,
			/** @function resource-creation-wizard/resourceId */
			resourceId: (state): ResourceModel => state.resourceId,
			/** @function resource-creation-wizard/sourceResourceId */
			sourceResourceId: (state): ResourceId => state.sourceResourceId,
			/** @function resource-creation-wizard/getResource */
			getResource: (state): ResourceModel => state.resource,
			/** @function resource-creation-wizard/getResourceAvatarFile */
			getResourceAvatarFile: (state): File | null => state.resourceAvatarFile,
			/** @function resource-creation-wizard/templateTypePreselectionContext */
			templateTypePreselectionContext: (state): ?TemplateTypePreselectionContext => {
				return state.templateTypePreselectionContext;
			},
			/** @function resource-creation-wizard/isSaving */
			isSaving: (state): boolean => state.isSaving,
			/** @function resource-creation-wizard/getCompanyScheduleSlots */
			getCompanyScheduleSlots: (state): SlotRange[] => state.companyScheduleSlots,
			/** @function resource-creation-wizard/isCompanySchedule */
			isCompanySchedule: (state): boolean => state.isCompanySchedule,
			startStep: (state): number => {
				return state.mode === WizardMode.Create ? 1 : 2;
			},
			finishStep: (): number => 3,
			invalidIntegrationCalendarUser: (state): boolean => {
				return state.isIntegrationCalendarEnabled && state.invalidIntegrationCalendarUser;
			},
			invalidIntegrationCalendarRoom: (state): boolean => {
				return state.isIntegrationCalendarEnabled && state.invalidIntegrationCalendarRoom;
			},
			invalidChooseTypeCard: (state): boolean => Type.isNull(state.resource.typeId),
			invalidSettingsCard: (state, getters): boolean => {
				return (
					state.invalidResourceName
					|| !state.resource.typeId
					|| getters.invalidIntegrationCalendarUser
				);
			},
			invalidCurrentCard: (state, getters): boolean => {
				if (state.step === 1)
				{
					return getters.invalidChooseTypeCard;
				}

				if (state.step === 2)
				{
					return getters.invalidSettingsCard;
				}

				return false;
			},
			/** @function resource-creation-wizard/isCompanyScheduleAccess */
			isCompanyScheduleAccess: (state): boolean => state.isCompanyScheduleAccess,
			/** @function resource-creation-wizard/showLicenseWarning */
			showLicenseWarning: (state): boolean => state.showLicenseWarning,
			/** @function resource-creation-wizard/companyScheduleUrl */
			companyScheduleUrl: (state): boolean => state.companyScheduleUrl,
			/** @function resource-creation-wizard/isAiCommunication */
			isAiCommunication: (state): boolean => state.resource.senderCode === Communication.AiCall,
			/** @function resource-creation-wizard/weekStart */
			weekStart: (state): boolean => state.weekStart,
			/** @function resource-creation-wizard/isChannelChoiceAvailable */
			isChannelChoiceAvailable: (state): boolean => state.isChannelChoiceAvailable,
			/** @function resource-creation-wizard/isCheckedForAll */
			isCheckedForAll: (state) => (type: string): boolean => {
				return state.checkedForAll[type] ?? state.mode !== WizardMode.Copy;
			},
			advertisingResourceType: (state): AdvertisingResourceType | undefined => {
				const typeId = state.resource.typeId;

				return state.advertisingResourceTypes.find(({ relatedResourceTypeId }) => {
					return relatedResourceTypeId === typeId;
				}) || null;
			},
			entityCalendar: (state): IntegrationCalendarType | null => {
				return state.resource?.entities?.find((ent) => ent.entityType === ResourceEntityType.Calendar) || null;
			},
			isIntegrationCalendarEnabled: (state): boolean => {
				return state.isIntegrationCalendarEnabled;
			},
			skus: (state): Skus | null => {
				return state.resource?.skus;
			},
		};
	}

	getActions(): ActionTree<ResourceCreationWizardState, any>
	{
		return {
			async initState({ state, dispatch }): Promise<void>
			{
				switch (state.mode)
				{
					case WizardMode.Edit:
						await dispatch('initEditMaster');
						break;
					case WizardMode.Copy:
						await dispatch('initCopyMaster');
						break;
					default:
						await dispatch('initCreateMaster');
				}
			},
			initCreateMaster({ state, commit }): void
			{
				commit('init', {
					resourceId: state.resourceId,
					step: 1,
				});
				commit('setCurrentResourceName', Loc.getMessage('BRCW_TITLE'));
			},
			initEditMaster({ state, commit }): void
			{
				initMasterFromResource(commit, state.resourceId, getResource(state.resourceId));
			},
			initCopyMaster({ state, commit, rootGetters }): void
			{
				const timezone = rootGetters[`${Model.Interface}/timezone`];

				initMasterFromResource(commit, null, getResourceCopy(state.sourceResourceId, timezone));
			},
			nextStep({ state, getters, commit }): void
			{
				if (getters.invalidCurrentCard)
				{
					return;
				}

				if (state.step < getters.finishStep)
				{
					commit('updateStep', state.step + 1);
				}
			},
			prevStep({ state, getters, commit }): void
			{
				if (state.step > getters.startStep)
				{
					commit('updateStep', state.step - 1);
				}
			},
			setAdvertisingTypes({ commit }, types: AdvertisingResourceType[]): void
			{
				const advertisingResourceType: AdvertisingResourceType[] = [
					...types,
					{
						code: 'none',
						name: Loc.getMessage('BRCW_CHOOSE_CATEGORY_YOUR_TYPE'),
						relatedResourceTypeId: 0,
					},
				];

				commit('setAdvertisingTypes', advertisingResourceType);
			},
			/** @function resource-creation-wizard/updateResource */
			updateResource({ commit, rootGetters }, patch: Partial<ResourceModel>): void
			{
				if (patch.typeId)
				{
					const resourceType = rootGetters[`${Model.ResourceTypes}/getById`](patch.typeId);
					const notificationsData = Object.fromEntries(
						[
							...Object.values(NotificationFieldsMap.NotificationOn),
							...Object.values(NotificationFieldsMap.TemplateType),
							...Object.values(NotificationFieldsMap.Settings).flat(),
							'senderCode',
						].map((field) => [field, resourceType[field]]),
					);

					if (!notificationsData.senderCode)
					{
						const senders = rootGetters[`${Model.Notifications}/getSenders`];
						notificationsData.senderCode = resolveDefaultSenderCode(senders);
					}

					Object.assign(patch, notificationsData);
				}

				commit('updateResource', patch);
			},
			/** @function resource-creation-wizard/setResourceAvatarFile */
			setResourceAvatarFile({ commit }, file: File | null): void
			{
				commit('setResourceAvatarFile', file);
			},
			/** @function resource-creation-wizard/createResourceEntityCalendar */
			createResourceEntityCalendar({ commit }): void
			{
				commit('createResourceEntityCalendar');
			},
			/** @function resource-creation-wizard/updateResourceEntityCalendar */
			updateResourceEntityCalendar({ commit }, calendarPath: Partial<IntegrationCalendarDataType>): void
			{
				commit('updateResourceEntityCalendar', calendarPath);
			},
			/** @function resource-creation-wizard/setCompanyScheduleSlots */
			setCompanyScheduleSlots({ commit }, slots: SlotRange[]): void
			{
				const defaultTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

				commit('setCompanyScheduleSlots', slots.map((slotRange) => ({
					...slotRange,
					weekDays: Object.values(slotRange.weekDays),
					timezone: slotRange.timezone || defaultTimeZone,
				})));
			},
			/** @function resource-creation-wizard/setCompanyScheduleAccess */
			setCompanyScheduleAccess({ commit }, isCompanyScheduleAccess: boolean): void
			{
				commit('setCompanyScheduleAccess', isCompanyScheduleAccess);
			},
			/** @function resource-creation-wizard/setLicenseWarning */
			setLicenseWarning({ commit }, showLicenseWarning: boolean): void
			{
				commit('setLicenseWarning', showLicenseWarning);
			},
			/** @function resource-creation-wizard/setCompanyScheduleUrl */
			setCompanyScheduleUrl({ commit }, companyScheduleUrl: string): void
			{
				commit('setCompanyScheduleUrl', companyScheduleUrl);
			},
			/** @function resource-creation-wizard/setInvalidResourceName */
			setInvalidResourceName({ commit, state }, invalid: boolean): void
			{
				if (state.invalidResourceName !== invalid)
				{
					commit('setInvalidResourceName', invalid);
				}
			},
			/** @function resource-creation-wizard/setInvalidResourceType */
			setInvalidResourceType({ commit, state }, invalid: boolean): void
			{
				if (state.invalidResourceType !== invalid)
				{
					commit('setInvalidResourceType', invalid);
				}
			},
			/** @function resource-creation-wizard/setWeekStart */
			setWeekStart({ commit }, weekStart: string): void
			{
				commit('setWeekStart', weekStart);
			},
			/** @function resource-creation-wizard/setCheckedForAll */
			setCheckedForAll({ commit }, { type, isChecked }: { type: string, isChecked: boolean }): void
			{
				commit('setCheckedForAll', { type, isChecked });
			},
			setSlotLengthId({ commit }, { slotLengthId }: { slotLengthId: number }): void
			{
				commit('setSlotLengthId', { slotLengthId });
			},
			/** @function resource-creation-wizard/setIsChannelChoiceAvailable */
			setIsChannelChoiceAvailable({ commit }, isChannelChoiceAvailable: boolean): void
			{
				commit('setIsChannelChoiceAvailable', isChannelChoiceAvailable);
			},
			/** @function resource-creation-wizard/setIsIntegrationCalendarEnabled */
			setIsIntegrationCalendarEnabled({ commit }, isIntegrationCalendarEnabled: boolean): void
			{
				commit('setIsIntegrationCalendarEnabled', isIntegrationCalendarEnabled);
			},
			/** @function resource-creation-wizard/setInvalidIntegrationCalendarUser */
			setInvalidIntegrationCalendarUser({ commit }, invalidIntegrationCalendarUser: boolean): void
			{
				commit('setInvalidIntegrationCalendarUser', invalidIntegrationCalendarUser);
			},
			/** @function resource-creation-wizard/setInvalidIntegrationCalendarRoom */
			setInvalidIntegrationCalendarRoom({ commit }, invalidIntegrationCalendarRoom: boolean): void
			{
				commit('setInvalidIntegrationCalendarRoom', invalidIntegrationCalendarRoom);
			},
			/** @function resource-creation-wizard/addSku */
			addSku({ commit }, skuId: number): void
			{
				commit('addSku', skuId);
			},
			/** @function resource-creation-wizard/deleteSku */
			deleteSku({ commit }, skuId: number): void
			{
				commit('deleteSku', skuId);
			},
		};
	}

	getMutations(): MutationTree<ResourceCreationWizardState>
	{
		return {
			init(state: ResourceCreationWizardState, { step, resourceId, resource = null }: InitPayload): void
			{
				state.step = step;
				state.resourceId = resourceId;
				state.resource = resource ?? getEmptyResource();
				state.isCompanySchedule = Type.isNull(resource)
					|| resource.slotRanges?.[0]?.isCompanySchedule === true
				;
			},
			setCurrentResourceName(state: ResourceCreationWizardState, name: string): void
			{
				state.resourceName = name;
			},
			setSenderCode(state: ResourceCreationWizardState, senderCode: $Values<typeof Communication>): void
			{
				state.senderCode = senderCode;
			},
			setResourceAvatarFile(state: ResourceCreationWizardState, file: File | null): void
			{
				state.resourceAvatarFile = file;
			},
			setTemplateTypePreselectionContext(
				state: ResourceCreationWizardState,
				context: TemplateTypePreselectionContext,
			): void
			{
				state.templateTypePreselectionContext = context;
			},
			setAdvertisingTypes(state: ResourceCreationWizardState, types: AdvertisingResourceType[]): void
			{
				state.advertisingResourceTypes = types;
			},
			setCompanyScheduleSlots(state: ResourceCreationWizardState, slots: SlotRange[]): void
			{
				state.companyScheduleSlots = slots;
			},
			setIsCompanySchedule(state: ResourceCreationWizardState, isCompanySchedule: boolean): void
			{
				state.isCompanySchedule = isCompanySchedule;
			},
			updateStep(state: ResourceCreationWizardState, step): void
			{
				state.step = step;
			},
			updateResource(state: ResourceCreationWizardState, patch: Partial<ResourceModel>): void
			{
				state.resource = {
					...state.resource,
					...patch,
				};
			},
			createResourceEntityCalendar(state): void
			{
				const hasCalendarEntity = state.resource?.entities?.some(
					(entity) => entity.entityType === ResourceEntityType.Calendar,
				);

				if (!hasCalendarEntity)
				{
					state.resource?.entities?.push({
						entityType: ResourceEntityType.Calendar,
						entityId: 0,
						data: {
							userIds: [],
							locationId: null,
							checkAvailability: false,
							reminders: [],
						},
					});
				}
			},
			updateResourceEntityCalendar(state, calendarPath: Partial<IntegrationCalendarDataType>): void
			{
				const index = state.resource?.entities.findIndex((ent) => ent.entityType === ResourceEntityType.Calendar);

				if (index >= 0)
				{
					const entityCalendar = state.resource.entities[index];
					entityCalendar.data = {
						...entityCalendar.data,
						...calendarPath,
					};
				}
			},
			updateFetching(state: ResourceCreationWizardState, fetching: boolean): void
			{
				state.fetching = fetching;
			},
			setSaving(state: ResourceCreationWizardState, isSaving: boolean): void
			{
				state.isSaving = isSaving;
			},
			setCompanyScheduleAccess(state: ResourceCreationWizardState, isCompanyScheduleAccess: boolean): void
			{
				state.isCompanyScheduleAccess = isCompanyScheduleAccess;
			},
			setLicenseWarning(state: ResourceCreationWizardState, showLicenseWarning: boolean): void
			{
				state.showLicenseWarning = showLicenseWarning;
			},
			setCompanyScheduleUrl(state: ResourceCreationWizardState, companyScheduleUrl: string): void
			{
				state.companyScheduleUrl = companyScheduleUrl;
			},
			setInvalidResourceName(state, invalid: boolean): void
			{
				state.invalidResourceName = invalid;
			},
			setInvalidResourceType(state, invalid: boolean): void
			{
				state.invalidResourceType = invalid;
			},
			setWeekStart(state, weekStart: string): void
			{
				state.weekStart = weekStart;
			},
			setCheckedForAll(state, { type, isChecked }: { type: string, isChecked: boolean }): void
			{
				state.checkedForAll[type] = isChecked;
			},
			setSlotLengthId(state, { slotLengthId }: { slotLengthId: number }): void
			{
				state.slotLengthId = slotLengthId;
			},
			setIsChannelChoiceAvailable(state, isChannelChoiceAvailable: boolean): void
			{
				state.isChannelChoiceAvailable = isChannelChoiceAvailable;
			},
			setIsIntegrationCalendarEnabled(state, isIntegrationCalendarEnabled: boolean): void
			{
				state.isIntegrationCalendarEnabled = isIntegrationCalendarEnabled;
			},
			setInvalidIntegrationCalendarUser(state, invalidIntegrationCalendarUser = false): void
			{
				state.invalidIntegrationCalendarUser = invalidIntegrationCalendarUser;
			},
			setInvalidIntegrationCalendarRoom(state, invalidIntegrationCalendarRoom = false): void
			{
				state.invalidIntegrationCalendarRoom = invalidIntegrationCalendarRoom;
			},
			addSku(state, skuId: number): void
			{
				const existingSku = state.resource?.skus.some(
					(sku) => sku.id === skuId,
				);

				if (!existingSku)
				{
					state.resource?.skus.push({
						id: skuId,
					});
				}
			},
			deleteSku(state, skuId: number): void
			{
				const index = state.resource?.skus.findIndex((sku) => sku.id === skuId);

				if (index !== -1)
				{
					state.resource?.skus.splice(index, 1);
				}
			},
		};
	}
}
