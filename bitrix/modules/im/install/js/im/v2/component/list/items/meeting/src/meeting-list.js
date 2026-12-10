import { type JsonObject } from 'main.core';
import { type EventEmitter } from 'main.core.events';
import { markRaw } from 'ui.vue3';

import { BaseRecentList } from 'im.v2.component.list.items.base';
import { ActiveCallList } from 'im.v2.component.list.items.elements.active-call-list';
import { RecentType, ParentChatScope } from 'im.v2.const';
import { DraftManager } from 'im.v2.lib.draft';
import { RecentManager } from 'im.v2.lib.recent';
import { type ImModelRecentItem } from 'im.v2.model';
import { CalendarRecentService } from 'im.v2.provider.service.recent';

import { MeetingRecentMenu } from './classes/context-menu-manager';
import { MeetingFolderRecentService } from './classes/meeting-folder-recent-service';
import { EmptyState } from './components/empty-state';

export { MeetingUnreadList } from './components/modes/unread-list';

// @vue/component
export const MeetingList = {
	name: 'MeetingList',
	components: { ActiveCallList, EmptyState, BaseRecentList },
	props: {
		// Resolved by the container; null while the folder is not in the registry, and then the list
		// works as before folders - the plain tail and the pinned flags of the rows.
		folderId: {
			type: Number,
			default: null,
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
			return this.$store.getters['recent/getSortedCollection']({ type: RecentType.calendar });
		},
		pinnedIds(): Set<string>
		{
			return RecentManager.getPinnedIds(this.collection, this.folderId);
		},
	},
	async created()
	{
		this.contextMenuManager = markRaw(new MeetingRecentMenu({ emitter: this.getEmitter() }));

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
			await this.getRecentService().loadFirstPage();
			this.firstPageLoaded = true;
			this.isLoading = false;
		},
		onListScroll(isScrolled: boolean)
		{
			this.listIsScrolled = isScrolled;
		},
		async onLoadNextPage()
		{
			if (this.isLoadingNextPage || !this.getRecentService().hasMoreItemsToLoad())
			{
				return;
			}

			this.isLoadingNextPage = true;
			await this.getRecentService().loadNextPage();
			this.isLoadingNextPage = false;
		},
		onSelectChat(dialogId: string)
		{
			this.$emit('selectChat', dialogId);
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
		onCallClick({ item })
		{
			this.onSelectChat(item.dialogId);
		},
		getRecentService(): CalendarRecentService
		{
			if (!this.service)
			{
				// The "Meetings" folder flattens nested chats into the root list, so the meeting chat
				// of a project belongs here too - the request must not be limited to top-level chats.
				const params = { parentChatId: ParentChatScope.all };

				this.service = this.folderId === null
					? new CalendarRecentService(params)
					: new MeetingFolderRecentService({ ...params, folderId: this.folderId });
			}

			return this.service;
		},
		getEmitter(): EventEmitter
		{
			return this.$Bitrix.eventEmitter;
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
				<EmptyState />
			</template>
		</BaseRecentList>
	`,
};
