/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
this.BX.Messenger.v2.Component = this.BX.Messenger.v2.Component || {};
(function (exports, ui_vue3, im_v2_component_list_items_base, im_v2_component_list_items_elements_activeCallList, im_v2_component_list_items_elements_emptyState, im_v2_lib_draft, im_v2_lib_logger, im_v2_lib_recent, im_v2_lib_menu, im_v2_const, im_v2_provider_service_recent, ui_system_skeleton_vue, ui_vue3_components_button, im_v2_lib_analytics, im_v2_lib_vibecodeCatalog) {
	'use strict';

	class VibecodeAppRecentMenu extends im_v2_lib_menu.RecentMenu {
		getMenuItems() {
			return [this.getUnreadMessageItem(), this.getPinMessageItem(), this.getAddToFolderItem(), this.getMuteItem(), this.getHideItem(), this.getLeaveItem()];
		}
	}

	// Tail loader for the system "Applications" folder - of its regular list and of its unread filter alike.
	// The folder holds exactly one recent section, so the pages are written and read by the common path of the base class.
	class VibecodeAppRecentService extends im_v2_provider_service_recent.BaseRecentService {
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
		getRecentType() {
			return im_v2_const.RecentType.vibecodeApp;
		}
	}

	// @vue/component
	const VibecodeAppStartButton = {
		name: 'VibecodeAppStartButton',
		components: {
			BLine: ui_system_skeleton_vue.BLine,
			UiButton: ui_vue3_components_button.Button
		},
		data() {
			return {
				isLoading: true,
				isAvailable: false
			};
		},
		computed: {
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			ButtonSize: () => ui_vue3_components_button.ButtonSize
		},
		created() {
			void this.loadAppCreation();
		},
		methods: {
			async loadAppCreation() {
				try {
					const {
						isAvailable,
						functions
					} = await im_v2_lib_vibecodeCatalog.loadAppCreationFunctions(['isAppCreationAvailable', 'openAppCreation']);
					if (!isAvailable) {
						return;
					}
					this.openAppCreation = functions.openAppCreation;
					this.isAvailable = functions.isAppCreationAvailable();
				} catch (error) {
					im_v2_lib_logger.Logger.error('VibecodeAppStartButton: failed to check app creation availability', error);
				} finally {
					this.isLoading = false;
				}
			},
			handleStartClick() {
				im_v2_lib_analytics.Analytics.getInstance().vibecodeApp.onCreateFromEmptyState();
				try {
					// without the analytics option: click_create is already sent above
					this.openAppCreation();
				} catch (error) {
					im_v2_lib_logger.Logger.error('VibecodeAppStartButton: failed to open app creation', error);
				}
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		// The indicator has the size of the medium air button.
		template: `
		<BLine
			v-if="isLoading"
			:width="74"
			:height="34"
			:radius="10"
			aria-hidden="true"
			data-testid="im-list-vibecode-app-empty-state-start-indicator"
		/>
		<UiButton
			v-else-if="isAvailable"
			:size="ButtonSize.MEDIUM"
			:style="AirButtonStyle.FILLED"
			:text="loc('IM_LIST_VIBECODE_APP_EMPTY_STATE_PROMO_START')"
			:dataset="{ testid: 'im-list-vibecode-app-empty-state-start' }"
			@click="handleStartClick"
		/>
	`
	};

	// @vue/component
	const VibecodeAppUnreadList = {
		name: 'VibecodeAppUnreadList',
		components: {
			ActiveCallList: im_v2_component_list_items_elements_activeCallList.ActiveCallList,
			BaseRecentList: im_v2_component_list_items_base.BaseRecentList,
			RecentEmptyState: im_v2_component_list_items_elements_emptyState.RecentEmptyState
		},
		props: {
			folderId: {
				type: Number,
				required: true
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
			this.contextMenuManager = new VibecodeAppRecentMenu({
				emitter: this.getEmitter()
			});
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
				try {
					await this.getUnreadService().loadFirstPage();
					this.firstPageLoaded = true;
				} finally {
					this.isLoading = false;
				}
			},
			onListScroll(isScrolled) {
				this.listIsScrolled = isScrolled;
			},
			async onLoadNextPage() {
				if (this.isLoadingNextPage || !this.getUnreadService().hasMoreItemsToLoad()) {
					return;
				}
				this.isLoadingNextPage = true;
				try {
					await this.getUnreadService().loadNextPage();
				} finally {
					this.isLoadingNextPage = false;
				}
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
					this.service = new VibecodeAppRecentService({
						folderId: this.folderId,
						unreadMode: true,
						parentChatId: im_v2_const.ParentChatScope.all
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
	`
	};

	// Chat list of the system "Applications" folder. Personal folders keep their own list untouched:
	// their composition is stored in the folder definition, ours is a recent section, and the two
	// readings have nothing in common beyond the universal wiring of BaseRecentList.
	// @vue/component
	const VibecodeAppList = {
		name: 'VibecodeAppList',
		components: {
			ActiveCallList: im_v2_component_list_items_elements_activeCallList.ActiveCallList,
			BaseRecentList: im_v2_component_list_items_base.BaseRecentList,
			RecentEmptyState: im_v2_component_list_items_elements_emptyState.RecentEmptyState,
			VibecodeAppStartButton
		},
		props: {
			folderId: {
				type: Number,
				required: true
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
				return this.getRecentService().getCollection();
			},
			pinnedIds() {
				return im_v2_lib_recent.RecentManager.getPinnedIds(this.collection, this.folderId);
			}
		},
		async created() {
			this.contextMenuManager = ui_vue3.markRaw(new VibecodeAppRecentMenu({
				emitter: this.getEmitter()
			}));
			await this.loadInitialItems();
			void im_v2_lib_draft.DraftManager.getInstance().initDraftHistory();
		},
		activated() {
			if (!this.firstPageLoaded) {
				void this.loadInitialItems();
			}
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
				try {
					await this.getRecentService().loadFirstPage();
					this.firstPageLoaded = true;
				} catch (error) {
					im_v2_lib_logger.Logger.error('VibecodeAppList: loadFirstPage failed', error);
				} finally {
					this.isLoading = false;
				}
			},
			onListScroll(isScrolled) {
				this.listIsScrolled = isScrolled;
			},
			async onLoadNextPage() {
				if (this.isLoadingNextPage || !this.getRecentService().hasMoreItemsToLoad()) {
					return;
				}
				this.isLoadingNextPage = true;
				try {
					await this.getRecentService().loadNextPage();
				} finally {
					this.isLoadingNextPage = false;
				}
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
					this.service = new VibecodeAppRecentService({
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
	`
	};

	exports.VibecodeAppList = VibecodeAppList;
	exports.VibecodeAppUnreadList = VibecodeAppUnreadList;

})(this.BX.Messenger.v2.Component.List = this.BX.Messenger.v2.Component.List || {}, BX.Vue3, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Const, BX.Messenger.v2.Service, BX.UI.System.Skeleton.Vue, BX.Vue3.Components, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib);
//# sourceMappingURL=vibecode-app-list.bundle.js.map
