import { type JsonObject } from 'main.core';

import { Loader } from 'im.v2.component.elements.loader';
import { Logger } from 'im.v2.lib.logger';
import { type ImModelScheduledMessage } from 'im.v2.model';

import { ScheduledEmptyState } from './scheduled-empty-state';
import { ScheduledErrorState } from './scheduled-error-state';
import { ScheduledItem } from './scheduled-item';

// @vue/component
export const ScheduledList = {
	name: 'ScheduledList',
	components: { Loader, ScheduledEmptyState, ScheduledErrorState, ScheduledItem },
	props:
	{
		chatId: {
			type: Number,
			required: true,
		},
		scheduledMessageService: {
			type: Object,
			required: true,
		},
		isLoading: {
			type: Boolean,
			default: false,
		},
		hasError: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['retry'],
	data(): JsonObject
	{
		return {
			isLoadingNextPage: false,
		};
	},
	computed:
	{
		scheduledMessages(): ImModelScheduledMessage[]
		{
			return this.$store.getters['scheduledMessages/get'](this.chatId);
		},
		isEmptyState(): boolean
		{
			return !this.isLoading && this.scheduledMessages.length === 0;
		},
	},
	methods:
	{
		needToLoadNextPage(event: Event): boolean
		{
			const { scrollTop, clientHeight, scrollHeight } = event.target;
			const isAtThreshold = scrollTop + clientHeight >= scrollHeight - clientHeight;

			return isAtThreshold && this.scheduledMessageService.hasNextPage(this.chatId);
		},
		async onScroll(event: Event): Promise<void>
		{
			if (this.isLoadingNextPage || !this.needToLoadNextPage(event))
			{
				return;
			}

			this.isLoadingNextPage = true;
			try
			{
				await this.scheduledMessageService.loadNextPage(this.chatId);
			}
			catch (error)
			{
				Logger.error('ScheduledList: loading the next page failed', error);
			}

			this.isLoadingNextPage = false;
		},
	},
	template: `
		<div
			class="bx-im-sidebar-scheduled-detail__container bx-im-sidebar-detail__container"
			tabindex="-1"
			data-testid="im-sidebar-scheduled-list"
			@scroll="onScroll"
		>
			<ScheduledItem
				v-for="scheduledMessage in scheduledMessages"
				:key="scheduledMessage.id"
				:scheduledMessage="scheduledMessage"
				:scheduledMessageService="scheduledMessageService"
			/>
			<ScheduledErrorState v-if="hasError" @retry="$emit('retry')" />
			<ScheduledEmptyState v-else-if="isEmptyState" />
			<Loader
				v-if="isLoading || isLoadingNextPage"
				class="bx-im-sidebar-detail__loader-container"
				data-testid="im-sidebar-scheduled-loader"
			/>
		</div>
	`,
};
