import { type JsonObject } from 'main.core';
import { type EventEmitter } from 'main.core.events';

import { EventType, SidebarDetailBlock } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { Logger } from 'im.v2.lib.logger';
import { type ImModelChat } from 'im.v2.model';
import { ScheduledMessageService } from 'im.v2.provider.service.scheduled-message';

import { DetailHeader } from '../../elements/detail-header/detail-header';
import { ScheduledList } from './scheduled-list';

import './css/scheduled-panel.css';

// @vue/component
export const ScheduledPanel = {
	name: 'ScheduledPanel',
	components: { DetailHeader, ScheduledList },
	props:
	{
		dialogId: {
			type: String,
			required: true,
		},
		secondLevel: {
			type: Boolean,
			default: false,
		},
	},
	data(): JsonObject
	{
		return {
			isLoading: false,
			hasError: false,
		};
	},
	computed:
	{
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId, true);
		},
		chatId(): number
		{
			return this.dialog.chatId;
		},
	},
	watch:
	{
		dialogId()
		{
			if (this.isPanelShown)
			{
				this.close();
			}
		},
	},
	created()
	{
		this.isPanelShown = false;
		this.scheduledMessageService = new ScheduledMessageService();
	},
	activated()
	{
		this.isPanelShown = true;
		this.openSection();
		Analytics.getInstance().scheduledMessages.onOpenSection(this.dialogId);
		void this.loadFirstPage();
	},
	deactivated()
	{
		this.isPanelShown = false;
		this.closeSection();
	},
	beforeUnmount()
	{
		this.isPanelShown = false;
		this.closeSection();
	},
	methods:
	{
		openSection()
		{
			void this.$store.dispatch('scheduledMessages/openSection', { chatId: this.chatId });
		},
		closeSection()
		{
			void this.$store.dispatch('scheduledMessages/closeSection');
		},
		async loadFirstPage(): Promise<void>
		{
			this.isLoading = true;
			this.hasError = false;

			try
			{
				await this.getScheduledMessageService().loadFirstPage(this.chatId);
			}
			catch (error)
			{
				Logger.error('ScheduledPanel: loading the scheduled messages failed', error);
				this.hasError = true;
			}

			this.isLoading = false;
		},
		onBackClick()
		{
			this.close();
		},
		close()
		{
			this.getEmitter().emit(EventType.sidebar.close, { panel: SidebarDetailBlock.scheduled });
		},
		getScheduledMessageService(): ScheduledMessageService
		{
			return this.scheduledMessageService;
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
		<div class="bx-im-sidebar-scheduled-detail__scope" data-testid="im-sidebar-scheduled-panel">
			<DetailHeader
				:dialogId="dialogId"
				:title="loc('IM_SIDEBAR_SCHEDULED_DETAIL_TITLE')"
				:secondLevel="secondLevel"
				@back="onBackClick"
			/>
			<ScheduledList
				:chatId="chatId"
				:scheduledMessageService="getScheduledMessageService()"
				:isLoading="isLoading"
				:hasError="hasError"
				@retry="loadFirstPage"
			/>
		</div>
	`,
};
