import { type JsonObject } from 'main.core';
import { type EventEmitter } from 'main.core.events';
import { markRaw } from 'ui.vue3';

import { BaseRecentList } from 'im.v2.component.list.items.base';
import { ActiveCallList } from 'im.v2.component.list.items.elements.active-call-list';
import { RecentType } from 'im.v2.const';
import { DraftManager } from 'im.v2.lib.draft';
import { RecentManager } from 'im.v2.lib.recent';
import { type ImModelRecentItem } from 'im.v2.model';
import { CopilotRecentV2Service } from 'im.v2.provider.service.recent';

import { CopilotRecentMenu } from './classes/context-menu-manager';
import { CopilotFolderRecentService } from './classes/copilot-folder-recent-service';
import { EmptyState } from './components/empty-state.js';

// @vue/component
export const CopilotList = {
	name: 'CopilotList',
	components: { ActiveCallList, BaseRecentList, EmptyState },
	props: {
		// The folder of the tab, resolved by the container. Optional here, unlike in the lists that
		// serve a folder and nothing else: the container renders this tab with no folder as well, and
		// then the list keeps the behaviour it had before folders - the plain tail and the row flags.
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
			return this.$store.getters['recent/getSortedCollection']({ type: RecentType.copilot });
		},
		pinnedIds(): Set<string>
		{
			return RecentManager.getPinnedIds(this.collection, this.folderId);
		},
	},
	async created()
	{
		this.contextMenuManager = markRaw(new CopilotRecentMenu({ emitter: this.getEmitter() }));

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
		getRecentService(): CopilotRecentV2Service
		{
			if (!this.service)
			{
				this.service = this.folderId === null
					? new CopilotRecentV2Service()
					: new CopilotFolderRecentService({ folderId: this.folderId });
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
