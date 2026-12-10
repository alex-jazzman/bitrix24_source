/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
this.BX.Messenger.v2.Component = this.BX.Messenger.v2.Component || {};
(function (exports, main_core, ui_vue3, im_v2_component_list_items_task, im_v2_component_list_container_elements_createChatButton, im_v2_component_list_container_elements_readAllButton, im_v2_component_list_container_elements_filterRow, im_v2_component_search, im_v2_component_searchResults, im_v2_const, im_v2_lib_analytics, im_v2_lib_entityCreator, im_v2_lib_feature, im_v2_lib_logger, im_v2_component_list_container_elements_headerMenu) {
	'use strict';

	// @vue/component
	const TaskListContainer = {
		name: 'TaskListContainer',
		components: {
			TaskList: im_v2_component_list_items_task.TaskList,
			HeaderMenu: im_v2_component_list_container_elements_headerMenu.HeaderMenu,
			ChatSearchInput: im_v2_component_search.ChatSearchInput,
			FilterRow: im_v2_component_list_container_elements_filterRow.FilterRow,
			ReadAllButton: im_v2_component_list_container_elements_readAllButton.ReadAllButton,
			SearchResults: im_v2_component_searchResults.SearchResults,
			TaskUnreadList: im_v2_component_list_items_task.TaskUnreadList,
			CreateChatButton: im_v2_component_list_container_elements_createChatButton.CreateChatButton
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
			layout() {
				return this.$store.getters['application/getLayout'];
			},
			layoutName() {
				return this.layout.name;
			},
			folder() {
				// This container serves exactly one system folder, so its identity comes from the folder
				// registry and not from the layout the user happens to be on.
				return this.$store.getters['recent/folders/getByCode'](im_v2_const.SystemFolderCode.tasksTask);
			},
			// No folder in the registry - the gate is off or the layout is not built yet. Both modes of the
			// tab then work as they did before folders: this is the single place the branch lives.
			folderId() {
				return this.folder ? this.folder.id : null;
			},
			// The one layout this container opens a chat in - its own rows and both blocks of the results go here.
			searchOpenLayout() {
				return {
					name: im_v2_const.Layout.taskComments
				};
			},
			isShellNavigationAvailable() {
				return im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isChatShellNavigationWebAvailable);
			},
			filterMode() {
				return this.unreadMode ? im_v2_component_list_container_elements_filterRow.FilterMode.unread : im_v2_component_list_container_elements_filterRow.FilterMode.all;
			},
			unreadCounter() {
				return this.$store.getters['counters/getTotalTaskCounter'];
			},
			canCreateTask() {
				return im_v2_lib_entityCreator.EntityCreator.canCreateTask();
			}
		},
		created() {
			im_v2_lib_logger.Logger.warn('List: Task container created');
			main_core.Event.bind(document, 'mousedown', this.onDocumentClick);
		},
		beforeUnmount() {
			main_core.Event.unbind(document, 'mousedown', this.onDocumentClick);
		},
		methods: {
			onSelectChat(dialogId) {
				this.$emit('selectChat', {
					layoutName: this.searchOpenLayout.name,
					dialogId
				});
			},
			onCreateClick() {
				void new im_v2_lib_entityCreator.EntityCreator().openTaskCreationFormInTaskChats();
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
				if (this.searchMode && im_v2_component_search.isSearchClosingClick(event, this.$refs['task-container'])) {
					this.onCloseSearch();
					im_v2_lib_analytics.Analytics.getInstance().recentSearch.onClose(this.layoutName);
				}
			},
			onToggleUnreadMode() {
				this.unreadMode = !this.unreadMode;
			},
			onChangeFilterMode(mode) {
				this.unreadMode = mode === im_v2_component_list_container_elements_filterRow.FilterMode.unread;
				if (this.unreadMode) {
					im_v2_lib_analytics.Analytics.getInstance().recentHeaderMenu.onOpenTasksUnreadMode(im_v2_lib_analytics.AnalyticsSection.filterRow);
				}
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-list-container-task__container" data-testid="im-list-task" ref="task-container">
			<div class="bx-im-list-container-task__header_container" :class="{ '--with-filter-row': isShellNavigationAvailable }">
				<ReadAllButton :folderId="folderId" />
				<HeaderMenu
					v-if="!isShellNavigationAvailable"
					:unreadMode="unreadMode"
					:recentSection="RecentType.taskComments"
					@toggleUnreadMode="onToggleUnreadMode"
				/>
				<div class="bx-im-list-container-task__search-input_container">
					<ChatSearchInput
						:searchMode="searchMode"
						:isLoading="searchMode && isSearchLoading"
						:placeholder="loc('IM_LIST_CONTAINER_TASK_SEARCH_INPUT_PLACEHOLDER')"
						:activateOnEnter="true"
						:searchAreaId="searchAreaId"
						@openSearch="onOpenSearch"
						@closeSearch="onCloseRecentSearch"
						@updateSearch="onUpdateSearch"
					/>
				</div>
				<CreateChatButton v-if="canCreateTask" @click="onCreateClick" />
			</div>
			<FilterRow
				v-if="isShellNavigationAvailable"
				:mode="filterMode"
				:counter="unreadCounter"
				:folderId="folderId"
				@changeMode="onChangeFilterMode"
			/>
			<div class="bx-im-list-container-task__elements_container">
				<div class="bx-im-list-container-task__elements">
					<SearchResults
						v-show="searchMode"
						:searchMode="searchMode"
						:query="searchQuery"
						:parentChatId="ParentChatScope.all"
						:showUsersCarousel="false"
						:recentSectionType="RecentType.taskComments"
						:withKeyboardNavigation="true"
						:searchAreaId="searchAreaId"
						:folderId="folderId"
						:openLayout="searchOpenLayout"
						@loading="onLoading"
						@openItem="onOpenSearchItem"
						@closeSearch="onCloseSearch"
					/>
					<TaskList
						v-show="!searchMode && !unreadMode"
						:folderId="folderId"
						@selectChat="onSelectChat"
					/>
					<TaskUnreadList v-if="unreadMode" v-show="!searchMode" :folderId="folderId" @selectChat="onSelectChat" />
				</div>
			</div>
		</div>
	`
	};

	exports.TaskListContainer = TaskListContainer;

})(this.BX.Messenger.v2.Component.List = this.BX.Messenger.v2.Component.List || {}, BX, BX.Vue3, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component, BX.Messenger.v2.Component, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Component.List);
//# sourceMappingURL=task-container.bundle.js.map
