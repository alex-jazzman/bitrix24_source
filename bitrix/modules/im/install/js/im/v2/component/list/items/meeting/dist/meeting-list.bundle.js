/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
this.BX.Messenger.v2.Component = this.BX.Messenger.v2.Component || {};
(function (exports, ui_vue3, im_v2_component_list_items_base, im_v2_component_list_items_elements_activeCallList, im_v2_const, im_v2_lib_draft, im_v2_lib_recent, im_v2_provider_service_recent, im_v2_lib_menu, im_v2_component_list_items_elements_emptyState) {
	'use strict';

	class MeetingRecentMenu extends im_v2_lib_menu.RecentMenu {
		// No "leave": the membership of a meeting chat follows the calendar event, so leaving the chat
		// would diverge from the participants of the meeting itself.
		getMenuItems() {
			return [this.getUnreadMessageItem(), this.getPinMessageItem(), this.getAddToFolderItem(), this.getMuteItem(), this.getHideItem()];
		}
	}

	// Tail loader of the Meetings tab once its folder is resolved: pins are kept per folder, and the
	// folder set arrives with the folder tail only.
	class MeetingFolderRecentService extends im_v2_provider_service_recent.CalendarRecentService {
		getRestMethodName(firstPage) {
			return im_v2_const.RestMethod.imV2FolderRecentTail;
		}
		getQueryParams(firstPage = false) {
			return {
				folderId: this.getFolderId(),
				limit: this.getItemsPerPage(),
				filter: this.getRequestFilter(firstPage)
			};
		}
	}

	// @vue/component
	const EmptyState = {
		name: 'EmptyState',
		components: {
			RecentEmptyState: im_v2_component_list_items_elements_emptyState.RecentEmptyState
		},
		computed: {
			RecentType: () => im_v2_const.RecentType
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<RecentEmptyState
			:title="loc('IM_LIST_MEETING_EMPTY_STATE_TITLE')"
			:subtitle="loc('IM_LIST_MEETING_EMPTY_STATE_SUBTITLE')"
			:recentSection="RecentType.calendar"
		/>
	`
	};

	// @vue/component
	const MeetingUnreadList = {
		name: 'MeetingUnreadList',
		components: {
			ActiveCallList: im_v2_component_list_items_elements_activeCallList.ActiveCallList,
			BaseRecentList: im_v2_component_list_items_base.BaseRecentList,
			BaseRecentItem: im_v2_component_list_items_base.BaseRecentItem,
			RecentEmptyState: im_v2_component_list_items_elements_emptyState.RecentEmptyState
		},
		props: {
			// Resolved by the container; null while the folder is not in the registry, and then the list
			// works as before folders - the plain tail and the pinned flags of the rows.
			folderId: {
				type: Number,
				default: null
			}
		},
		emits: ['selectChat'],
		data() {
			return {
				isLoading: false,
				isLoadingNextPage: false,
				firstPageLoaded: false,
				listIsScrolled: false
			};
		},
		computed: {
			collection() {
				return this.getUnreadService().getCollection();
			},
			pinnedIds() {
				return im_v2_lib_recent.RecentManager.getPinnedIds(this.collection, this.folderId);
			}
		},
		async created() {
			this.contextMenuManager = ui_vue3.markRaw(new MeetingRecentMenu({
				emitter: this.getEmitter()
			}));
			await this.loadInitialItems();
			void im_v2_lib_draft.DraftManager.getInstance().initDraftHistory();
		},
		beforeUnmount() {
			this.contextMenuManager.destroy();
		},
		methods: {
			async loadInitialItems() {
				if (this.firstPageLoaded || this.isLoading) {
					return;
				}
				this.isLoading = true;
				await this.getUnreadService().loadFirstPage();
				this.firstPageLoaded = true;
				this.isLoading = false;
			},
			onListScroll(isScrolled) {
				this.listIsScrolled = isScrolled;
			},
			async onLoadNextPage() {
				if (this.isLoadingNextPage || !this.getUnreadService().hasMoreItemsToLoad()) {
					return;
				}
				this.isLoadingNextPage = true;
				await this.getUnreadService().loadNextPage();
				this.isLoadingNextPage = false;
			},
			onSelectChat(dialogId) {
				this.$emit('selectChat', dialogId);
			},
			onCallClick({
				item
			}) {
				this.onSelectChat(item.dialogId);
			},
			onItemRightClick(payload) {
				const {
					item,
					event
				} = payload;
				event.preventDefault();
				const context = {
					dialogId: item.dialogId,
					recentItem: item,
					folderId: this.folderId
				};
				this.contextMenuManager.openMenu(context, {
					left: event.pageX,
					top: event.pageY
				});
			},
			onCloseMenu() {
				this.contextMenuManager.close();
			},
			getUnreadService() {
				if (!this.service) {
					const params = {
						unreadMode: true,
						parentChatId: im_v2_const.ParentChatScope.all
					};
					this.service = this.folderId === null ? new im_v2_provider_service_recent.CalendarRecentService(params) : new MeetingFolderRecentService({
						...params,
						folderId: this.folderId
					});
				}
				return this.service;
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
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
			data-test-id="im_container-recent__unread-list"
		>
			<template #before-scroll>
				<ActiveCallList :listIsScrolled="listIsScrolled" @onCallClick="onCallClick" />
			</template>
			<template #empty-state>
				<RecentEmptyState
					:title="loc('IM_LIST_MEETING_UNREAD_EMPTY_STATE_TITLE')"
					:subtitle="loc('IM_LIST_MEETING_UNREAD_EMPTY_STATE_SUBTITLE')"
				/>
			</template>
		</BaseRecentList>
	`
	};

	// @vue/component
	const MeetingList = {
		name: 'MeetingList',
		components: {
			ActiveCallList: im_v2_component_list_items_elements_activeCallList.ActiveCallList,
			EmptyState,
			BaseRecentList: im_v2_component_list_items_base.BaseRecentList
		},
		props: {
			// Resolved by the container; null while the folder is not in the registry, and then the list
			// works as before folders - the plain tail and the pinned flags of the rows.
			folderId: {
				type: Number,
				default: null
			}
		},
		emits: ['selectChat'],
		data() {
			return {
				isLoading: false,
				isLoadingNextPage: false,
				firstPageLoaded: false,
				listIsScrolled: false
			};
		},
		computed: {
			collection() {
				return this.$store.getters['recent/getSortedCollection']({
					type: im_v2_const.RecentType.calendar
				});
			},
			pinnedIds() {
				return im_v2_lib_recent.RecentManager.getPinnedIds(this.collection, this.folderId);
			}
		},
		async created() {
			this.contextMenuManager = ui_vue3.markRaw(new MeetingRecentMenu({
				emitter: this.getEmitter()
			}));
			await this.loadInitialItems();
			void im_v2_lib_draft.DraftManager.getInstance().initDraftHistory();
		},
		beforeUnmount() {
			this.contextMenuManager.destroy();
		},
		methods: {
			async loadInitialItems() {
				if (this.firstPageLoaded || this.isLoading) {
					return;
				}
				this.isLoading = true;
				await this.getRecentService().loadFirstPage();
				this.firstPageLoaded = true;
				this.isLoading = false;
			},
			onListScroll(isScrolled) {
				this.listIsScrolled = isScrolled;
			},
			async onLoadNextPage() {
				if (this.isLoadingNextPage || !this.getRecentService().hasMoreItemsToLoad()) {
					return;
				}
				this.isLoadingNextPage = true;
				await this.getRecentService().loadNextPage();
				this.isLoadingNextPage = false;
			},
			onSelectChat(dialogId) {
				this.$emit('selectChat', dialogId);
			},
			onItemRightClick(payload) {
				const {
					item,
					event
				} = payload;
				event.preventDefault();
				const context = {
					dialogId: item.dialogId,
					recentItem: item,
					folderId: this.folderId
				};
				this.contextMenuManager.openMenu(context, {
					left: event.pageX,
					top: event.pageY
				});
			},
			onCloseMenu() {
				this.contextMenuManager.close();
			},
			onCallClick({
				item
			}) {
				this.onSelectChat(item.dialogId);
			},
			getRecentService() {
				if (!this.service) {
					// The "Meetings" folder flattens nested chats into the root list, so the meeting chat
					// of a project belongs here too - the request must not be limited to top-level chats.
					const params = {
						parentChatId: im_v2_const.ParentChatScope.all
					};
					this.service = this.folderId === null ? new im_v2_provider_service_recent.CalendarRecentService(params) : new MeetingFolderRecentService({
						...params,
						folderId: this.folderId
					});
				}
				return this.service;
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			}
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
	`
	};

	exports.MeetingList = MeetingList;
	exports.MeetingUnreadList = MeetingUnreadList;

})(this.BX.Messenger.v2.Component.List = this.BX.Messenger.v2.Component.List || {}, BX.Vue3, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.Messenger.v2.Lib, BX.Messenger.v2.Component.List);
//# sourceMappingURL=meeting-list.bundle.js.map
