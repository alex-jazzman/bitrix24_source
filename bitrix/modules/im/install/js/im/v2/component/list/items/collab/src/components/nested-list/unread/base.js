import { type JsonObject } from 'main.core';
import { type EventEmitter } from 'main.core.events';
import { markRaw } from 'ui.vue3';

import { BaseRecentList } from 'im.v2.component.list.items.base';
import { ActiveCallList } from 'im.v2.component.list.items.elements.active-call-list';
import { RecentEmptyState } from 'im.v2.component.list.items.elements.empty-state';
import { type ImModelCallItem, type ImModelRecentItem } from 'im.v2.model';
import { DraftManager } from 'im.v2.lib.draft';
import { Notifier } from 'im.v2.lib.notifier';
import { RecentManager } from 'im.v2.lib.recent';
import { type BaseRecentService } from 'im.v2.provider.service.recent';

import { ServiceByRecentType } from '../base';
import { CollabNestedRecentMenu } from '../classes/context-menu';

// @vue/component
export const BaseCollabNestedUnreadList = {
	name: 'BaseCollabNestedUnreadList',
	components: { ActiveCallList, BaseRecentList, RecentEmptyState },
	props: {
		parentChatId: {
			type: Number,
			required: true,
		},
		type: {
			type: String,
			required: true,
		},
		withEmptyState: {
			type: Boolean,
			default: true,
		},
	},
	emits: ['selectChat', 'loadError'],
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
			return this.getUnreadRecentService().getCollection();
		},
		pinnedIds(): Set<string>
		{
			return RecentManager.getPinnedIds(this.collection);
		},
	},
	async created()
	{
		this.contextMenuManager = markRaw(new CollabNestedRecentMenu({ emitter: this.getEmitter() }));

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
			await this.getUnreadRecentService().loadFirstPage()
				.catch((error) => {
					Notifier.chat.handleLoadError(error);
					this.$emit('loadError');
				});
			this.firstPageLoaded = true;
			this.isLoading = false;
		},
		onListScroll(isScrolled: boolean)
		{
			this.listIsScrolled = isScrolled;
		},
		async onLoadNextPage()
		{
			if (this.isLoadingNextPage || !this.getUnreadRecentService().hasMoreItemsToLoad())
			{
				return;
			}

			this.isLoadingNextPage = true;
			await this.getUnreadRecentService().loadNextPage();
			this.isLoadingNextPage = false;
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
		getUnreadRecentService(): BaseRecentService
		{
			if (!this.service)
			{
				const ServiceClass = ServiceByRecentType[this.type];
				this.service = new ServiceClass({ unreadMode: true, parentChatId: this.parentChatId });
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
			:showMainLoader="isLoading && !firstPageLoaded"
			:showBottomLoader="isLoadingNextPage"
			:contextMenuManager="contextMenuManager"
			@listScroll="onListScroll"
			@selectChat="onSelectChat"
			@itemRightClick="onItemRightClick"
			@closeMenu="onCloseMenu"
			@loadNextPage="onLoadNextPage"
			data-test-id="im_container-recent__unread-list"
		>
			<template #before-scroll>
				<ActiveCallList
					:listIsScrolled="listIsScrolled"
					:parentChatId="parentChatId"
					@onCallClick="onCallClick"
				/>
			</template>
			<template #before-list>
				<slot name="fixed-chats"></slot>
			</template>
			<template #empty-state>
				<RecentEmptyState 
					v-if="withEmptyState" 
					:title="loc('IM_LIST_COLLAB_UNREAD_EMPTY_STATE_TITLE')"
					:subtitle="loc('IM_LIST_COLLAB_UNREAD_EMPTY_STATE_SUBTITLE')"
				/>
			</template>
		</BaseRecentList>
	`,
};
