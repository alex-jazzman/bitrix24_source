import { Event, Text, type JsonObject } from 'main.core';
import { computed } from 'ui.vue3';

import { TaskList, TaskUnreadList } from 'im.v2.component.list.items.task';
import { CreateChatButton } from 'im.v2.component.list.container.elements.create-chat-button';
import { ReadAllButton } from 'im.v2.component.list.container.elements.read-all-button';
import { FilterRow, FilterMode, type FilterModeItem } from 'im.v2.component.list.container.elements.filter-row';
import { ChatSearchInput, isSearchClosingClick } from 'im.v2.component.search';
import { SearchResults } from 'im.v2.component.search-results';
import { Layout, RecentType, SystemFolderCode, type LayoutType, ParentChatScope } from 'im.v2.const';
import { Analytics, AnalyticsSection } from 'im.v2.lib.analytics';
import { EntityCreator } from 'im.v2.lib.entity-creator';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { Logger } from 'im.v2.lib.logger';
import { type ImModelFolder, type ImModelLayout } from 'im.v2.model';
import { HeaderMenu } from 'im.v2.component.list.container.elements.header-menu';

import './css/task-container.css';

// @vue/component
export const TaskListContainer = {
	name: 'TaskListContainer',
	components: {
		TaskList,
		HeaderMenu,
		ChatSearchInput,
		FilterRow,
		ReadAllButton,
		SearchResults,
		TaskUnreadList,
		CreateChatButton,
	},
	provide(): { avatarsOnly: boolean }
	{
		return {
			avatarsOnly: computed(() => this.avatarsOnly),
		};
	},
	props: {
		avatarsOnly: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['selectChat'],
	data(): JsonObject
	{
		return {
			searchAreaId: Text.getRandom(),
			searchMode: false,
			unreadMode: false,
			searchQuery: '',
			isSearchLoading: false,
		};
	},
	computed: {
		RecentType: () => RecentType,
		ParentChatScope: () => ParentChatScope,
		layout(): ImModelLayout
		{
			return this.$store.getters['application/getLayout'];
		},
		layoutName(): LayoutType
		{
			return this.layout.name;
		},
		folder(): ?ImModelFolder
		{
			// This container serves exactly one system folder, so its identity comes from the folder
			// registry and not from the layout the user happens to be on.
			return this.$store.getters['recent/folders/getByCode'](SystemFolderCode.tasksTask);
		},
		// No folder in the registry - the gate is off or the layout is not built yet. Both modes of the
		// tab then work as they did before folders: this is the single place the branch lives.
		folderId(): ?number
		{
			return this.folder ? this.folder.id : null;
		},
		// The one layout this container opens a chat in - its own rows and both blocks of the results go here.
		searchOpenLayout(): ImModelLayout
		{
			return { name: Layout.taskComments };
		},
		isShellNavigationAvailable(): boolean
		{
			return FeatureManager.isFeatureAvailable(Feature.isChatShellNavigationWebAvailable);
		},
		filterMode(): FilterModeItem
		{
			return this.unreadMode ? FilterMode.unread : FilterMode.all;
		},
		unreadCounter(): number
		{
			return this.$store.getters['counters/getTotalTaskCounter'];
		},
		canCreateTask(): boolean
		{
			return EntityCreator.canCreateTask();
		},
	},
	created()
	{
		Logger.warn('List: Task container created');

		Event.bind(document, 'mousedown', this.onDocumentClick);
	},
	beforeUnmount()
	{
		Event.unbind(document, 'mousedown', this.onDocumentClick);
	},
	methods: {
		onSelectChat(dialogId: string): void
		{
			this.$emit('selectChat', { layoutName: this.searchOpenLayout.name, dialogId });
		},
		onCreateClick(): void
		{
			void (new EntityCreator()).openTaskCreationFormInTaskChats();
		},
		onOpenSearch()
		{
			if (!this.searchMode)
			{
				Analytics.getInstance().recentSearch.onOpen(this.layoutName);
			}

			this.searchMode = true;
		},
		onCloseSearch()
		{
			this.searchMode = false;
			this.searchQuery = '';
		},
		onCloseRecentSearch()
		{
			Analytics.getInstance().recentSearch.onClose(this.layoutName);

			this.onCloseSearch();
		},
		onUpdateSearch(query)
		{
			this.searchMode = true;
			this.searchQuery = query;
		},
		onLoading(value: boolean)
		{
			this.isSearchLoading = value;
		},
		onOpenSearchItem(event: { dialogId: string })
		{
			const { dialogId } = event;

			this.onSelectChat(dialogId);
		},
		onDocumentClick(event: MouseEvent)
		{
			if (this.searchMode && isSearchClosingClick(event, this.$refs['task-container']))
			{
				this.onCloseSearch();
				Analytics.getInstance().recentSearch.onClose(this.layoutName);
			}
		},
		onToggleUnreadMode()
		{
			this.unreadMode = !this.unreadMode;
		},
		onChangeFilterMode(mode: FilterModeItem)
		{
			this.unreadMode = mode === FilterMode.unread;
			if (this.unreadMode)
			{
				Analytics.getInstance().recentHeaderMenu.onOpenTasksUnreadMode(AnalyticsSection.filterRow);
			}
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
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
	`,
};
