import { type JsonObject } from 'main.core';
import { type EventEmitter } from 'main.core.events';
import { markRaw } from 'ui.vue3';

import { BaseRecentList } from 'im.v2.component.list.items.base';
import { ActiveCallList } from 'im.v2.component.list.items.elements.active-call-list';
import { RecentEmptyState } from 'im.v2.component.list.items.elements.empty-state';
import { DraftManager } from 'im.v2.lib.draft';
import { Logger } from 'im.v2.lib.logger';
import { RecentManager } from 'im.v2.lib.recent';
import { type ImModelRecentItem } from 'im.v2.model';

import { VibecodeAppRecentMenu } from './classes/context-menu';
import { VibecodeAppRecentService } from './classes/vibecode-app-recent-service';
import { VibecodeAppStartButton } from './components/start-button/start-button';

export { VibecodeAppUnreadList } from './components/modes/unread-list';

// Chat list of the system "Applications" folder. Personal folders keep their own list untouched:
// their composition is stored in the folder definition, ours is a recent section, and the two
// readings have nothing in common beyond the universal wiring of BaseRecentList.
// @vue/component
export const VibecodeAppList = {
	name: 'VibecodeAppList',
	components: { ActiveCallList, BaseRecentList, RecentEmptyState, VibecodeAppStartButton },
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
			return this.getRecentService().getCollection();
		},
		pinnedIds(): Set<string>
		{
			return RecentManager.getPinnedIds(this.collection, this.folderId);
		},
	},
	async created()
	{
		this.contextMenuManager = markRaw(new VibecodeAppRecentMenu({ emitter: this.getEmitter() }));

		await this.loadInitialItems();

		void DraftManager.getInstance().initDraftHistory();
	},
	activated()
	{
		if (!this.firstPageLoaded)
		{
			void this.loadInitialItems();
		}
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
				await this.getRecentService().loadFirstPage();
				this.firstPageLoaded = true;
			}
			catch (error)
			{
				Logger.error('VibecodeAppList: loadFirstPage failed', error);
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
			if (this.isLoadingNextPage || !this.getRecentService().hasMoreItemsToLoad())
			{
				return;
			}

			this.isLoadingNextPage = true;
			try
			{
				await this.getRecentService().loadNextPage();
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
		getRecentService(): VibecodeAppRecentService
		{
			if (!this.service)
			{
				this.service = new VibecodeAppRecentService({ folderId: this.folderId });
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
	// The empty state carries no "add chats" button on purpose: the composition of the system folder
	// is not filled by hand, it follows the application chats the user has access to.
	// "Start" leads to Vibecode app creation and does not fill the folder either.
	template: `
		<BaseRecentList
			:collection="collection"
			:pinnedIds="pinnedIds"
			:folderId="folderId"
			:showMainLoader="isLoading && !firstPageLoaded"
			:showBottomLoader="isLoadingNextPage"
			:contextMenuManager="contextMenuManager"
			data-testid="vibecode-app-chat-list"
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
					v-if="firstPageLoaded"
					:title="loc('IM_LIST_VIBECODE_APP_EMPTY_STATE_PROMO_TITLE')"
					:subtitle="loc('IM_LIST_VIBECODE_APP_EMPTY_STATE_PROMO_DESCRIPTION')"
					imageModifier="vibecodeApp"
					data-testid="im-list-vibecode-app-empty-state"
				>
					<VibecodeAppStartButton />
				</RecentEmptyState>
			</template>
		</BaseRecentList>
	`,
};
