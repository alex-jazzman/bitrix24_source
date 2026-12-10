import { type EventEmitter } from 'main.core.events';
import { Outline as OutlineIcons } from 'ui.icon-set.api.vue';

import { IconButton } from 'im.v2.component.elements.icon-button';
import { Color, EventType, SidebarDetailBlock } from 'im.v2.const';
import { type ImModelChat } from 'im.v2.model';
import { ScheduledMessageService } from 'im.v2.provider.service.scheduled-message';

const ICON_SIZE = 24;

// @vue/component
export const ScheduledMessagesIcon = {
	name: 'ScheduledMessagesIcon',
	components: { IconButton },
	props:
	{
		dialogId: {
			type: String,
			required: true,
		},
	},
	computed:
	{
		OutlineIcons: () => OutlineIcons,
		ICON_SIZE: () => ICON_SIZE,
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId, true);
		},
		chatId(): number
		{
			return this.dialog.chatId;
		},
		isScheduledSectionOpened(): boolean
		{
			return this.$store.getters['scheduledMessages/isSectionOpened']
				&& this.$store.getters['scheduledMessages/getOpenedChatId'] === this.chatId;
		},
		hasScheduled(): boolean
		{
			return this.$store.getters['scheduledMessages/hasScheduled'](this.chatId);
		},
		iconColor(): string
		{
			return this.hasScheduled ? Color.accentBlue : Color.gray40;
		},
	},
	watch:
	{
		chatId()
		{
			this.refreshPresence();
		},
	},
	created()
	{
		this.scheduledMessageService = new ScheduledMessageService();
		this.refreshPresence();
	},
	methods:
	{
		refreshPresence(): void
		{
			if (this.chatId <= 0)
			{
				return;
			}

			void this.scheduledMessageService.refreshPresence(this.chatId);
		},
		handleClick(): void
		{
			if (this.isScheduledSectionOpened)
			{
				this.getEmitter().emit(EventType.sidebar.close, { panel: SidebarDetailBlock.scheduled });

				return;
			}

			this.getEmitter().emit(EventType.sidebar.open, {
				panel: SidebarDetailBlock.scheduled,
				dialogId: this.dialogId,
			});
		},
		getEmitter(): EventEmitter
		{
			return this.$Bitrix.eventEmitter;
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<IconButton
			:iconName="OutlineIcons.PLANNING_2"
			:label="loc('IM_TEXTAREA_ICON_SCHEDULED_MESSAGES')"
			:iconSize="ICON_SIZE"
			:iconColor="iconColor"
			:expanded="isScheduledSectionOpened"
			class="bx-im-textarea__icon"
			data-testid="im-textarea-scheduled-messages-btn"
			@click="handleClick"
		/>
	`,
};
