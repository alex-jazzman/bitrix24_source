import { type JsonObject } from 'main.core';
import { type EventEmitter } from 'main.core.events';

import { BaseRecentList } from 'im.v2.component.list.items.base';
import { ActiveCallList } from 'im.v2.component.list.items.elements.active-call-list';
import { RecentEmptyState } from 'im.v2.component.list.items.elements.empty-state';
import { ParentChatScope } from 'im.v2.const';
import { DraftManager } from 'im.v2.lib.draft';
import { RecentManager } from 'im.v2.lib.recent';
import { type ImModelCallItem, type ImModelRecentItem } from 'im.v2.model';

import { VibecodeAppRecentMenu } from '../../classes/context-menu';
import { VibecodeAppRecentService } from '../../classes/vibecode-app-recent-service';

// @vue/component
export const VibecodeAppUnreadList = {
	name: 'VibecodeAppUnreadList',
	components: { ActiveCallList, BaseRecentList, RecentEmptyState },
	props: {
		folderId: {
			type: Number,
			required: true,
		},
	},
	emits: ['selectChat'],
	data(): JsonObject
	{
		return {
			isLoading: false,
			isLoadingNextPage: false,
			firstPageLoaded: false,
			listIsScrolled: false,
		};
	},
	computed: {
		collection(): ImModelRecentItem[]
		{
			return this.getUnreadService().getCollection();
		},
		pinnedIds(): Set<string>
		{
			return RecentManager.getPinnedIds(this.collection, this.folderId);
		},
	},
	async created()
	{
		this.contextMenuManager = new VibecodeAppRecentMenu({ emitter: this.getEmitter() });

		await this.loadInitialItems();
		void DraftManager.getInstance().initDraftHistory();
	},
	beforeUnmount()
	{
		this.contextMenuManager.destroy();
	},
	methods: {
		async loadInitialItems()
		{
			if (this.firstPageLoaded || this.isLoading)
			{
				return;
			}

			this.isLoading = true;
			try
			{
				await this.getUnreadService().loadFirstPage();
				this.firstPageLoaded = true;
			}
			finally
			{
				this.isLoading = false;
			}
		},
		onListScroll(isScrolled: boolean)
		{
			this.listIsScrolled = isScrolled;
		},
		async onLoadNextPage()
		{
			if (this.isLoadingNextPage || !this.getUnreadService().hasMoreItemsToLoad())
			{
				return;
			}

			this.isLoadingNextPage = true;
			try
			{
				await this.getUnreadService().loadNextPage();
			}
			finally
			{
				this.isLoadingNextPage = false;
			}
		},
		onSelectChat(dialogId: string)
		{
			this.$emit('selectChat', dialogId);
		},
		onCallClick({ item }: { item: ImModelCallItem })
		{
			this.onSelectChat(item.dialogId);
		},
		onItemRightClick(payload: { item: ImModelRecentItem, event: PointerEvent })
		{
			const { item, event } = payload;
			event.preventDefault();

			const context = {
				dialogId: item.dialogId,
				recentItem: item,
				folderId: this.folderId,
			};

			this.contextMenuManager.openMenu(context, {
				left: event.pageX,
				top: event.pageY,
			});
		},
		onCloseMenu()
		{
			this.contextMenuManager.close();
		},
		getUnreadService(): VibecodeAppRecentService
		{
			if (!this.service)
			{
				this.service = new VibecodeAppRecentService({
					folderId: this.folderId,
					unreadMode: true,
					parentChatId: ParentChatScope.all,
				});
			}

			return this.service;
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
		<BaseRecentList
			:collection="collection"
			:pinnedIds="pinnedIds"
			:folderId="folderId"
			:showMainLoader="isLoading && !firstPageLoaded"
			:showBottomLoader="isLoadingNextPage"
			:contextMenuManager="contextMenuManager"
			data-testid="vibecode-app-unread-chat-list"
			@listScroll="onListScroll"
			@selectChat="onSelectChat"
			@itemRightClick="onItemRightClick"
			@closeMenu="onCloseMenu"
			@loadNextPage="onLoadNextPage"
		>
			<template #before-scroll>
				<ActiveCallList :listIsScrolled="listIsScrolled" @onCallClick="onCallClick" />
			</template>
			<template #empty-state>
				<RecentEmptyState
					:title="loc('IM_LIST_VIBECODE_APP_UNREAD_EMPTY_STATE_TITLE')"
					:subtitle="loc('IM_LIST_VIBECODE_APP_UNREAD_EMPTY_STATE_SUBTITLE')"
				/>
			</template>
		</BaseRecentList>
	`,
};
