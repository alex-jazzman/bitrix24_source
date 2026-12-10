import { type JsonObject } from 'main.core';

import { ScheduledMessagePicker } from 'im.v2.component.elements.scheduled-message-picker';
import { Notifier } from 'im.v2.lib.notifier';
import { Utils } from 'im.v2.lib.utils';
import { type ImModelChat } from 'im.v2.model';
import { ScheduledMessageService } from 'im.v2.provider.service.scheduled-message';

// @vue/component
export const ScheduledMessageFlow = {
	name: 'ScheduledMessageFlow',
	components: { ScheduledMessagePicker },
	props:
	{
		dialogId: {
			type: String,
			required: true,
		},
	},
	emits: ['created', 'close'],
	data(): JsonObject
	{
		return {
			isPickerShown: false,
			isSchedulingMessage: false,
		};
	},
	computed:
	{
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId, true);
		},
	},
	created(): void
	{
		this.service = null;
		this.uuid = '';
		this.text = '';
	},
	methods:
	{
		openPicker(text: string): void
		{
			this.text = text;
			this.uuid = this.uuid || Utils.text.getUuidV4();
			this.isPickerShown = true;
		},
		async handleSelect(sendAt: number): Promise<void>
		{
			if (this.isSchedulingMessage)
			{
				return;
			}

			this.isSchedulingMessage = true;
			try
			{
				await this.getService().create({
					chatId: this.dialog.chatId,
					uuid: this.uuid,
					message: this.text,
					sendAt,
				});

				this.uuid = '';
				this.isPickerShown = false;
				this.$emit('created');
				Notifier.scheduledMessage.onCreateComplete();
			}
			catch (error)
			{
				Notifier.scheduledMessage.onError(error.code);
			}
			finally
			{
				this.isSchedulingMessage = false;
			}
		},
		handleClose(): void
		{
			// the attempt ends with the dialog: a retry of a failed create keeps the picker open and so keeps
			// the id, while a reopened dialog is a new record - the old id would return the already created
			// one and clear a text that was never scheduled
			this.uuid = '';
			this.isPickerShown = false;
			this.$emit('close');
		},
		getService(): ScheduledMessageService
		{
			this.service = this.service ?? new ScheduledMessageService();

			return this.service;
		},
	},
	template: `
		<ScheduledMessagePicker
			v-if="isPickerShown"
			:dialogId="dialogId"
			:isSubmitting="isSchedulingMessage"
			@select="handleSelect"
			@close="handleClose"
		/>
	`,
};
