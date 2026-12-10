/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
this.BX.Messenger.v2.Component = this.BX.Messenger.v2.Component || {};
(function (exports, main_core, ui_vue3, im_v2_component_list_container_elements_filterRow, im_v2_component_list_container_elements_headerMenu, im_v2_component_list_container_elements_readAllButton, im_v2_component_list_items_meeting, im_v2_component_search, im_v2_const, im_v2_lib_analytics, im_v2_lib_feature, im_v2_lib_folder, im_v2_lib_logger) {
	'use strict';

	// @vue/component
	const MeetingListContainer = {
		name: 'MeetingListContainer',
		components: {
			ChatSearchInput: im_v2_component_search.ChatSearchInput,
			FilterRow: im_v2_component_list_container_elements_filterRow.FilterRow,
			HeaderMenu: im_v2_component_list_container_elements_headerMenu.HeaderMenu,
			MeetingList: im_v2_component_list_items_meeting.MeetingList,
			MeetingUnreadList: im_v2_component_list_items_meeting.MeetingUnreadList,
			ReadAllButton: im_v2_component_list_container_elements_readAllButton.ReadAllButton,
			RecentSearch: im_v2_component_search.RecentSearch
		},
		provide() {
			return {
				avatarsOnly: ui_vue3.computed(() => this.avatarsOnly)
			};
		},
		props: {
			avatarsOnly: {
				type: Boolean,
				default: false
			}
		},
		emits: ['selectChat'],
		data() {
			return {
				searchAreaId: main_core.Text.getRandom(),
				searchMode: false,
				unreadMode: false,
				searchQuery: '',
				isSearchLoading: false
			};
		},
		computed: {
			RecentType: () => im_v2_const.RecentType,
			ParentChatScope: () => im_v2_const.ParentChatScope,
			SystemFolderCode: () => im_v2_const.SystemFolderCode,
			folder() {
				return this.$store.getters['recent/folders/getByCode'](im_v2_const.SystemFolderCode.meeting);
			},
			folderId() {
				return this.folder ? this.folder.id : null;
			},
			layout() {
				return this.$store.getters['application/getLayout'];
			},
			layoutName() {
				return this.layout.name;
			},
			// A meeting chat opens inside the tab it was picked in, so the layout comes from the resolver
			// the folder strip opens the meetings folder with.
			meetingLayoutName() {
				return im_v2_lib_folder.FolderManager.getLayoutByFolderCode(im_v2_const.SystemFolderCode.meeting);
			},
			isShellNavigationAvailable() {
				return im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isChatShellNavigationWebAvailable);
			},
			filterMode() {
				return this.unreadMode ? im_v2_component_list_container_elements_filterRow.FilterMode.unread : im_v2_component_list_container_elements_filterRow.FilterMode.all;
			},
			unreadCounter() {
				return this.$store.getters['counters/getCounterByRecentType'](im_v2_const.RecentType.calendar);
			}
		},
		created() {
			im_v2_lib_logger.Logger.warn('List: Meeting container created');
			main_core.Event.bind(document, 'mousedown', this.onDocumentClick);
		},
		beforeUnmount() {
			main_core.Event.unbind(document, 'mousedown', this.onDocumentClick);
		},
		methods: {
			onSelectChat(dialogId) {
				this.$emit('selectChat', {
					layoutName: this.meetingLayoutName,
					dialogId
				});
			},
			onOpenSearch() {
				if (!this.searchMode) {
					im_v2_lib_analytics.Analytics.getInstance().recentSearch.onOpen(this.layoutName);
				}
				this.searchMode = true;
			},
			onCloseSearch() {
				this.searchMode = false;
				this.searchQuery = '';
			},
			onCloseRecentSearch() {
				im_v2_lib_analytics.Analytics.getInstance().recentSearch.onClose(this.layoutName);
				this.onCloseSearch();
			},
			onUpdateSearch(query) {
				this.searchMode = true;
				this.searchQuery = query;
			},
			onLoading(value) {
				this.isSearchLoading = value;
			},
			onOpenSearchItem(event) {
				const {
					dialogId
				} = event;
				this.onSelectChat(dialogId);
			},
			onDocumentClick(event) {
				const clickOnMeetingContainer = event.composedPath().includes(this.$refs['meeting-container']);
				if (this.searchMode && !clickOnMeetingContainer) {
					this.onCloseSearch();
					im_v2_lib_analytics.Analytics.getInstance().recentSearch.onClose(this.layoutName);
				}
			},
			onToggleUnreadMode() {
				this.unreadMode = !this.unreadMode;
			},
			onChangeFilterMode(mode) {
				this.unreadMode = mode === im_v2_component_list_container_elements_filterRow.FilterMode.unread;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-list-container-meeting__container" data-testid="im-list-meeting" ref="meeting-container">
			<!-- In the compact collab peek the header is occluded by the drawer; keep it out of the tab order (mouse there is moot). -->
			<div
				class="bx-im-list-container-meeting__header_container"
				:class="{ '--with-filter-row': isShellNavigationAvailable }"
				:inert="avatarsOnly || null"
			>
				<ReadAllButton :folderId="folderId" />
				<HeaderMenu
					v-if="!isShellNavigationAvailable"
					data-testid="im-list-meeting-header-menu-trigger"
					:unreadMode="unreadMode"
					:menuKey="SystemFolderCode.meeting"
					@toggleUnreadMode="onToggleUnreadMode"
				/>
				<div class="bx-im-list-container-meeting__search-input_container">
					<ChatSearchInput
						:searchMode="searchMode"
						:isLoading="searchMode && isSearchLoading"
						:placeholder="loc('IM_LIST_CONTAINER_MEETING_SEARCH_INPUT_PLACEHOLDER')"
						:activateOnEnter="true"
						:searchAreaId="searchAreaId"
						@openSearch="onOpenSearch"
						@closeSearch="onCloseRecentSearch"
						@updateSearch="onUpdateSearch"
					/>
				</div>
			</div>
			<FilterRow
				v-if="isShellNavigationAvailable"
				:mode="filterMode"
				:counter="unreadCounter"
				:folderId="folderId"
				:inert="avatarsOnly || null"
				:aria-hidden="avatarsOnly ? 'true' : null"
				@changeMode="onChangeFilterMode"
			/>
			<div class="bx-im-list-container-meeting__elements_container">
				<div class="bx-im-list-container-meeting__elements">
					<RecentSearch
						v-show="searchMode"
						:searchMode="searchMode"
						:query="searchQuery"
						:parentChatId="ParentChatScope.all"
						:showUsersCarousel="false"
						:recentSectionType="RecentType.calendar"
						:withKeyboardNavigation="true"
						:searchAreaId="searchAreaId"
						:folderId="folderId"
						@loading="onLoading"
						@openItem="onOpenSearchItem"
						@closeSearch="onCloseSearch"
					/>
					<MeetingList
						v-show="!searchMode && !unreadMode"
						:folderId="folderId"
						@selectChat="onSelectChat"
					/>
					<MeetingUnreadList v-if="unreadMode" :folderId="folderId" @selectChat="onSelectChat" />
				</div>
			</div>
		</div>
	`
	};

	exports.MeetingListContainer = MeetingListContainer;

})(this.BX.Messenger.v2.Component.List = this.BX.Messenger.v2.Component.List || {}, BX, BX.Vue3, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib);
//# sourceMappingURL=meeting-container.bundle.js.map
