import { Builder, Dictionary } from 'crm.integration.analytics';
import type { WhatsAppDeleteEvent as WhatsAppDeleteEventStructure } from 'crm.integration.types';
import { confirm } from 'crm.timeline.dialog';
import { ajax, Loc, Tag, Text, Type } from 'main.core';

import ConfigurableItem from '../configurable-item';
import { type ActionAnimationCallbacks, type ActionParams, Base } from './base';
import { tryToResendWithMessage } from './message/resend';

type WhatsAppParams = {
	senderCode: string,
	senderId: string,
	from: string,
	client: Object,
	activityId: number,
	ownerTypeId: number,
	ownerId: number,
}

export class WhatsApp extends Base
{
	#isResendInProgress: boolean = false;

	getDeleteActionMethod(): string
	{
		return 'crm.timeline.activity.delete';
	}

	getDeleteActionCfg(recordId: Number, ownerTypeId: Number, ownerId: Number): Object
	{
		return {
			data: {
				activityId: recordId,
				ownerTypeId,
				ownerId,
				analytics: this.#buildAnalyticsData(),
			},
		};
	}

	onItemAction(item: ConfigurableItem, actionParams: ActionParams): void
	{
		const { action, actionType, actionData, animationCallbacks } = actionParams;

		if (actionType !== 'jsEvent')
		{
			return;
		}

		if (action === 'Activity:Whatsapp:Resend' && Type.isPlainObject(actionData.params))
		{
			void this.#resendWhatsApp(actionData.params, animationCallbacks);
		}
	}

	async #resendWhatsApp(params: WhatsAppParams, animationCallbacks: ?ActionAnimationCallbacks): Promise<void>
	{
		if (this.#isResendInProgress)
		{
			return;
		}

		this.#isResendInProgress = true;
		try
		{
			const messageItem = BX.Crm?.Timeline?.MenuBar?.getDefault()?.getItemById('message');
			const template = messageItem ? await this.#loadResendTemplate(params, animationCallbacks) : undefined;

			const messageParams = {
				backend: {
					senderCode: params.senderCode,
					id: params.senderId,
				},
				fromId: params.from,
				client: params.client,
				template,
			};

			if (await tryToResendWithMessage(messageParams))
			{
				return;
			}

			const menuBar = BX.Crm?.Timeline?.MenuBar?.getDefault();
			if (!menuBar)
			{
				throw new Error('"BX.Crm?.Timeline.MenuBar" component not found');
			}

			const whatsAppItem = menuBar.getItemById('whatsapp');
			if (!whatsAppItem)
			{
				throw new Error('"BX.Crm.Timeline.MenuBar.WhatsApp" component not found');
			}

			const goToEditor = (): void => {
				menuBar.scrollIntoView();
				menuBar.setActiveItemById('whatsapp');
				whatsAppItem.tryToResend(template, params.from, params.client);
			};

			const templateId = template?.ORIGINAL_ID;
			const filledPlaceholders = template?.FILLED_PLACEHOLDERS ?? [];

			const currentTemplateId = whatsAppItem.getTemplate()?.ORIGINAL_ID;
			const currentFilledPlaceholders = whatsAppItem.getTemplate()?.FILLED_PLACEHOLDERS ?? [];

			if (
				Type.isNumber(templateId) && templateId > 0
				&& Type.isNumber(currentTemplateId) && currentTemplateId > 0
				&& (
					templateId !== currentTemplateId
					|| JSON.stringify(filledPlaceholders) !== JSON.stringify(currentFilledPlaceholders)
				)
			)
			{
				// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dialogs
				confirm({
					title: Loc.getMessage('CRM_TIMELINE_ITEM_ACTIVITY_WHATSAPP_RESEND_CONFIRM_DIALOG_TITLE'),
					content: Tag.render`<div>${Text.encode(Loc.getMessage('CRM_TIMELINE_ITEM_ACTIVITY_WHATSAPP_RESEND_CONFIRM_DIALOG_MESSAGE'))}</div>`,
					preset: 'OK_CANCEL',
					confirmText: Loc.getMessage('CRM_TIMELINE_ITEM_ACTIVITY_SMS_RESEND_CONFIRM_DIALOG_OK_BTN'),
					onConfirm: () => goToEditor(),
				});
			}
			else
			{
				goToEditor();
			}
		}
		finally
		{
			this.#isResendInProgress = false;
		}
	}

	async #loadResendTemplate(params: WhatsAppParams, animationCallbacks: ?ActionAnimationCallbacks): Promise<?Object>
	{
		try
		{
			animationCallbacks?.onStart?.();
			const { activityId, ownerTypeId, ownerId } = params;
			const response = await ajax.runAction('crm.activity.sms.getResendTemplate', {
				data: { activityId, ownerTypeId, ownerId },
			});
			if (response?.status === 'error' || response?.errors?.length > 0)
			{
				return undefined;
			}

			const template = response?.data?.template;

			return Type.isPlainObject(template) ? template : undefined;
		}
		catch
		{
			return undefined;
		}
		finally
		{
			animationCallbacks?.onStop?.();
		}
	}

	static isItemSupported(item: ConfigurableItem): boolean
	{
		return (item.getType() === 'Activity:Whatsapp');
	}

	#buildAnalyticsData(ownerTypeId: number): ?WhatsAppDeleteEventStructure
	{
		return Builder.Communication.DeleteEvent.createDefault(ownerTypeId)
			.setElement(Dictionary.ELEMENT_WA_MESSAGE_DELETE)
			.buildData();
	}
}
