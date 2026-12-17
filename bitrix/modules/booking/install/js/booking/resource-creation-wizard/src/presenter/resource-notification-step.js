import { Event, Loc, Text, Type } from 'main.core';
import { Notifier } from 'ui.notification-manager';
import { ConditionChecker, Types as SenderTypes } from 'crm.messagesender';

import { Communication, ErrorCode, EventName, Model, NotificationFieldsMap } from 'booking.const';
import { resourceFeature } from 'booking.feature.resources';
import { resourceTypeFeature } from 'booking.feature.resource-type';
import { RcwAnalytics } from 'booking.lib.analytics';
import type { ResourceModel } from 'booking.model.resources';
import type { ResourceTypeModel } from 'booking.model.resource-types';

import { Step } from './step';

// main.core answers so for a request that never reached the server, and its message is not localized
const NETWORK_ERROR_CODE = 'NETWORK_ERROR';

export class ResourceNotificationStep extends Step
{
	#createdResourceId: number | null = null;

	constructor()
	{
		super();

		this.step = 3;
	}

	get #resource(): ResourceModel
	{
		return this.store.getters[`${Model.ResourceCreationWizard}/getResource`];
	}

	get #entityCalendar(): ResourceModel
	{
		return this.store.getters[`${Model.ResourceCreationWizard}/entityCalendar`];
	}

	get #isEditMode(): boolean
	{
		return this.store.getters[`${Model.ResourceCreationWizard}/isEditMode`];
	}

	get #isCopyMode(): boolean
	{
		return this.store.getters[`${Model.ResourceCreationWizard}/isCopyMode`];
	}

	get #sourceResourceId(): number | null
	{
		return this.store.getters[`${Model.ResourceCreationWizard}/sourceResourceId`];
	}

	get labelNext(): string
	{
		return this.#isEditMode
			? Loc.getMessage('BRCW_BUTTON_UPDATE_RESOURCE')
			: Loc.getMessage('BRCW_BUTTON_CREATE_RESOURCE');
	}

	get #resourceAvatarFile(): File | null
	{
		return this.store.getters[`${Model.ResourceCreationWizard}/getResourceAvatarFile`];
	}

	async next(): Promise<void>
	{
		this.store.commit(`${Model.ResourceCreationWizard}/setSaving`, true);

		let isSaved = false;

		try
		{
			isSaved = await this.#save();
		}
		catch (error)
		{
			console.error('ResourceNotificationStep: save error', error);
		}

		if (isSaved)
		{
			Event.EventEmitter.emit(EventName.CloseWizard, { createdResourceId: this.#createdResourceId });
		}
		else
		{
			this.store.commit(`${Model.ResourceCreationWizard}/setSaving`, false);
		}
	}

	async #save(): Promise<boolean>
	{
		RcwAnalytics.sendAddResourceFinish();

		const isApproved = await this.#isBitrix24Approved();
		if (!isApproved)
		{
			return false;
		}

		this.#checkEntityCalendar();

		const isSuccess = await this.#upsertResource(this.#resource);
		if (!isSuccess)
		{
			return false;
		}

		if (this.#shouldSyncResourceTypeNotifications())
		{
			await resourceTypeFeature.update({
				id: this.#resource.typeId,
				...this.#prepareResourceTypeNotifications(this.#resource),
			});
		}

		return true;
	}

	#isBitrix24Approved(): Promise<boolean>
	{
		if (this.#resource.senderCode !== Communication.Bitrix24)
		{
			return Promise.resolve(true);
		}

		if (!this.#isBitrix24SenderAvailable())
		{
			return Promise.resolve(true);
		}

		return ConditionChecker.checkIsApproved({
			senderType: SenderTypes.bitrix24,
		});
	}

	#isBitrix24SenderAvailable(): boolean
	{
		const bitrix24Sender = this.store.getters[`${Model.Notifications}/getSenders`]
			.find((sender) => sender.code === SenderTypes.bitrix24)
		;

		if (!bitrix24Sender)
		{
			return false;
		}

		return bitrix24Sender.canUse;
	}

	get #notificationTypes(): string[]
	{
		return Object.values(this.store.getters[`${Model.Dictionary}/getNotifications`])
			.map(({ value }) => value)
			.filter((type: string) => Type.isArray(NotificationFieldsMap.Settings[type]))
		;
	}

	#isCheckedForAll(type: string): boolean
	{
		return this.store.getters[`${Model.ResourceCreationWizard}/isCheckedForAll`](type);
	}

	#shouldSyncResourceTypeNotifications(): boolean
	{
		return !this.#isCopyMode || this.#notificationTypes.some((type) => this.#isCheckedForAll(type));
	}

	#prepareResourceTypeNotifications(resource: ResourceModel): Partial<ResourceTypeModel>
	{
		const resourceType = this.store.getters[`${Model.ResourceTypes}/getById`](resource.typeId);

		const notifications = this.#notificationTypes.reduce((acc: Object, type: string) => {
			const isCheckedForAll = this.#isCheckedForAll(type);

			return [
				NotificationFieldsMap.NotificationOn[type],
				NotificationFieldsMap.TemplateType[type],
				...NotificationFieldsMap.Settings[type],
			]
				.filter((field: ?string) => Type.isStringFilled(field))
				.reduce((fields, field: string) => ({
					...fields,
					[field]: isCheckedForAll ? resource[field] : resourceType[field],
				}), acc)
			;
		}, {});

		if (this.#isCopyMode)
		{
			return notifications;
		}

		return {
			...notifications,
			senderCode: resource.senderCode,
		};
	}

	async #upsertResource(resource: ResourceModel): Promise<boolean>
	{
		const isUpdate = this.#isEditMode;
		const resourceToProcess = this.#prepareResourceToProcess(resource);

		const result = await (isUpdate
			? resourceFeature.update(resourceToProcess)
			: resourceFeature.add(resourceToProcess, resourceToProcess.avatar ? this.#sourceResourceId : null)
		);

		const failure = this.#failureOf(result);
		const text = failure === null
			? Loc.getMessage(isUpdate ? 'BRCW_UPDATE_SUCCESS_MESSAGE' : 'BRCW_CREATE_SUCCESS_MESSAGE')
			: failure.message
		;

		Notifier.notify(this.#prepareNotificationOptions(text));

		this.#createdResourceId = failure === null && !isUpdate ? result.id : null;

		if (failure === null)
		{
			return true;
		}

		await this.#handleRemovedResourceType(failure, resource.typeId);
		await this.#handleRefusedRoom(failure);

		return false;
	}

	#failureOf(result: Object): SaveError | null
	{
		const error = Type.isArrayFilled(result?.errors) ? result.errors[0] : null;
		if (error?.code === NETWORK_ERROR_CODE)
		{
			return { message: Loc.getMessage('BRCW_SAVE_ERROR_MESSAGE') };
		}

		return error;
	}

	// The type could have been removed while the wizard was open and the push about it has not
	// reached this tab yet. The answer of the server goes into the store the same way the push
	// would put it there, and the settings step, shown again, clears the "Type" field and marks it
	// as removed — the rest of the data of the wizard is left alone (AC-082, ERR-003).
	async #handleRemovedResourceType(failure: Object, typeId: number | null): Promise<void>
	{
		if (failure?.code !== ErrorCode.ResourceTypeNotFound || !typeId)
		{
			return;
		}

		await this.store.dispatch(`${Model.ResourceTypes}/remove`, { id: Number(typeId) });
		await this.store.dispatch(`${Model.ResourceCreationWizard}/prevStep`);
	}

	async #handleRefusedRoom(failure: SaveError): Promise<void>
	{
		if (Number(failure.code) !== ErrorCode.ResourceCalendarAccessDenied)
		{
			return;
		}

		await this.store.dispatch(`${Model.ResourceCreationWizard}/setInvalidIntegrationCalendarRoom`, true);
		await this.store.dispatch(`${Model.ResourceCreationWizard}/prevStep`);
	}

	#prepareResourceToProcess(resource: ResourceModel): ResourceModel
	{
		const uploadedAvatar = this.#resourceAvatarFile;
		if (!uploadedAvatar)
		{
			return { ...resource };
		}

		return {
			...resource,
			avatar: {
				id: null,
				url: null,
				file: uploadedAvatar,
			},
		};
	}

	#prepareNotificationOptions(text: string): NotificationOptions
	{
		return {
			id: Text.getRandom(),
			text,
		};
	}

	async #checkEntityCalendar(): void
	{
		if (
			!this.store.getters[`${Model.ResourceCreationWizard}/isIntegrationCalendarEnabled`]
			|| this.#entityCalendar.data?.userIds?.length === 0
		)
		{
			await this.#disabledCalendarIntegration();
		}
	}

	async #disabledCalendarIntegration(): Promise<void>
	{
		if (this.#entityCalendar === null)
		{
			return;
		}

		await this.store.dispatch(`${Model.ResourceCreationWizard}/updateResourceEntityCalendar`, {
			userIds: [],
			locationId: null,
			checkAvailability: false,
			reminders: [],
		});
	}
}

type SaveError = {
	message: string;
	code: number | string;
	customData: Object;
};
