import { Event, Text, type JsonObject } from 'main.core';
import { computed } from 'ui.vue3';

import { FilterRow, FilterMode, type FilterModeItem } from 'im.v2.component.list.container.elements.filter-row';
import { HeaderMenu } from 'im.v2.component.list.container.elements.header-menu';
import { ReadAllButton } from 'im.v2.component.list.container.elements.read-all-button';
import { MeetingList, MeetingUnreadList } from 'im.v2.component.list.items.meeting';
import { ChatSearchInput, RecentSearch } from 'im.v2.component.search';
import { ParentChatScope, RecentType, SystemFolderCode, type LayoutType } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { FolderManager } from 'im.v2.lib.folder';
import { Logger } from 'im.v2.lib.logger';
import { type ImModelFolder, type ImModelLayout } from 'im.v2.model';

import './css/meeting-container.css';

// @vue/component
export const MeetingListContainer = {
	name: 'MeetingListContainer',
	components: {
		ChatSearchInput,
		FilterRow,
		HeaderMenu,
		MeetingList,
		MeetingUnreadList,
		ReadAllButton,
		RecentSearch,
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
		SystemFolderCode: () => SystemFolderCode,
		folder(): ?ImModelFolder
		{
			return this.$store.getters['recent/folders/getByCode'](SystemFolderCode.meeting);
		},
		folderId(): ?number
		{
			return this.folder ? this.folder.id : null;
		},
		layout(): ImModelLayout
		{
			return this.$store.getters['application/getLayout'];
		},
		layoutName(): LayoutType
		{
			return this.layout.name;
		},
		// A meeting chat opens inside the tab it was picked in, so the layout comes from the resolver
		// the folder strip opens the meetings folder with.
		meetingLayoutName(): ?LayoutType
		{
			return FolderManager.getLayoutByFolderCode(SystemFolderCode.meeting);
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
			return this.$store.getters['counters/getCounterByRecentType'](RecentType.calendar);
		},
	},
	created()
	{
		Logger.warn('List: Meeting container created');

		Event.bind(document, 'mousedown', this.onDocumentClick);
	},
	beforeUnmount()
	{
		Event.unbind(document, 'mousedown', this.onDocumentClick);
	},
	methods: {
		onSelectChat(dialogId: string): void
		{
			this.$emit('selectChat', { layoutName: this.meetingLayoutName, dialogId });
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
		onUpdateSearch(query: string)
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
			const clickOnMeetingContainer = event.composedPath().includes(this.$refs['meeting-container']);
			if (this.searchMode && !clickOnMeetingContainer)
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
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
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
	`,
};
