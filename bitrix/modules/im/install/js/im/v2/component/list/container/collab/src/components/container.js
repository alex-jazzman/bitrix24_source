import { type JsonObject, Event, Runtime, Text } from 'main.core';
import { computed } from 'ui.vue3';

import { CreateChatButton } from 'im.v2.component.list.container.elements.create-chat-button';
import { CreateChatPromo } from 'im.v2.component.list.container.elements.create-chat-promo';
import { FilterRow, FilterMode, type FilterModeItem } from 'im.v2.component.list.container.elements.filter-row';
import { HeaderMenu } from 'im.v2.component.list.container.elements.header-menu';
import { ReadAllButton } from 'im.v2.component.list.container.elements.read-all-button';
import { CollabList, CollabUnreadList } from 'im.v2.component.list.items.collab';
import { ChatSearchInput, isSearchClosingClick } from 'im.v2.component.search';
import { SearchResults } from 'im.v2.component.search-results';
import { Layout, ChatType, ActionByUserType, RecentType, PromoId, SystemFolderCode } from 'im.v2.const';
import { Analytics, AnalyticsSection } from 'im.v2.lib.analytics';
import { CollabManager } from 'im.v2.lib.collab';
import { CreateChatManager } from 'im.v2.lib.create-chat';
import { Feature, FeatureManager, TariffManager } from 'im.v2.lib.feature';
import { Logger } from 'im.v2.lib.logger';
import { PermissionManager } from 'im.v2.lib.permission';
import { PromoManager } from 'im.v2.lib.promo';
import { type ImModelFolder, type ImModelLayout } from 'im.v2.model';

import '../css/container.css';

// @vue/component
export const CollabListContainer = {
	name: 'CollabListContainer',
	components: {
		CollabList,
		CreateChatPromo,
		CreateChatButton,
		FilterRow,
		HeaderMenu,
		ReadAllButton,
		CollabUnreadList,
		ChatSearchInput,
		SearchResults,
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
			searchQuery: '',
			isSearchLoading: false,
			unreadMode: false,
		};
	},
	computed:
	{
		ChatType: () => ChatType,
		RecentType: () => RecentType,
		// The one layout this container opens a chat in - its own rows and both blocks of the results go here.
		searchOpenLayout(): ImModelLayout
		{
			return { name: Layout.collab };
		},
		canCreate(): boolean
		{
			const creationAvailable = FeatureManager.isFeatureAvailable(Feature.collabCreationAvailable);
			const hasAccess = PermissionManager.getInstance().canPerformActionByUserType(ActionByUserType.createCollab);

			return creationAvailable && hasAccess;
		},
		isCollabV2Available(): boolean
		{
			return FeatureManager.isFeatureAvailable(Feature.isCollabV2Available);
		},
		createIconClass(): { [key: string]: boolean }
		{
			return { 'bx-im-list-container-collab__header_create-collab': !this.isCollabV2Available };
		},
		searchInputText(): string
		{
			return CollabManager.getSearchInputText();
		},
		folder(): ?ImModelFolder
		{
			// This container serves exactly one system folder, so its identity comes from the folder
			// registry and not from the layout the user happens to be on.
			return this.$store.getters['recent/folders/getByCode'](SystemFolderCode.collab);
		},
		// No folder in the registry - the gate is off or the layout is not built yet. Both modes of the
		// tab then work as they did before folders: this is the single place the branch lives.
		folderId(): ?number
		{
			return this.folder ? this.folder.id : null;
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
			return this.$store.getters['counters/getTotalCollabCounter'];
		},
	},
	created()
	{
		Logger.warn('List: Collab container created');

		Event.bind(document, 'mousedown', this.onDocumentClick);
		void this.showCollabAiPromo();
	},
	beforeUnmount()
	{
		Event.unbind(document, 'mousedown', this.onDocumentClick);
	},
	methods:
	{
		onDocumentClick(event: MouseEvent)
		{
			if (isSearchClosingClick(event, this.$refs['collab-container']))
			{
				this.onCloseSearch();
			}
		},
		onOpenSearch()
		{
			this.searchMode = true;
		},
		onCloseSearch()
		{
			this.searchMode = false;
			this.searchQuery = '';
		},
		onUpdateSearch(query)
		{
			this.searchMode = true;
			this.searchQuery = query;
		},
		onSearchLoading(value: boolean)
		{
			this.isSearchLoading = value;
		},
		onOpenSearchItem(event: { dialogId: string })
		{
			const { dialogId } = event;

			this.onSelectChat(dialogId);
		},
		onSelectChat(dialogId: string): void
		{
			this.$emit('selectChat', { layoutName: this.searchOpenLayout.name, dialogId });
		},
		onCreateClick(): void
		{
			if (!TariffManager.collabV2.isAvailable() && this.isCollabV2Available)
			{
				TariffManager.collabV2.openFeatureSlider();

				return;
			}

			Analytics.getInstance().chatCreate.onStartClick(ChatType.collab);
			this.startCollabCreation();
		},
		startCollabCreation()
		{
			void CreateChatManager.getInstance().startChatCreation(ChatType.collab);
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
				Analytics.getInstance().recentHeaderMenu.onOpenProjectTabUnreadMode(AnalyticsSection.filterRow);
			}
		},
		async showCollabAiPromo()
		{
			if (!PromoManager.getInstance().needToShow(PromoId.collabAi))
			{
				return;
			}

			await Runtime.loadExtension('socialnetwork.v2.components.popup.new-projects-popup');
			void PromoManager.getInstance().markAsWatched(PromoId.collabAi);
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div class="bx-im-list-container-collab__container" data-testid="im-list-collab" ref="collab-container">
			<!-- In the compact collab peek the header is occluded by the drawer; keep it out of the tab order (mouse there is moot). -->
			<div
				class="bx-im-list-container-collab__header_container"
				:class="{ '--with-filter-row': isShellNavigationAvailable }"
				:inert="avatarsOnly || null"
			>
				<ReadAllButton :folderId="folderId" />
				<HeaderMenu
					v-if="!isShellNavigationAvailable"
					:unreadMode="unreadMode"
					:recentSection="RecentType.collab"
					@toggleUnreadMode="onToggleUnreadMode"
				/>
				<div class="bx-im-list-container-collab__search-input_container">
					<ChatSearchInput
						:searchMode="searchMode"
						:isLoading="searchMode && isSearchLoading"
						:placeholder="searchInputText"
						:activateOnEnter="true"
						:searchAreaId="searchAreaId"
						@openSearch="onOpenSearch"
						@closeSearch="onCloseSearch"
						@updateSearch="onUpdateSearch"
					/>
				</div>
				<CreateChatButton
					v-if="canCreate"
					@click="onCreateClick"
					:class="createIconClass"
				/>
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
			<div class="bx-im-list-container-collab__elements_container">
				<div class="bx-im-list-container-collab__elements">
					<SearchResults
						v-show="searchMode"
						:searchMode="searchMode"
						:query="searchQuery"
						:showUsersCarousel="false"
						:recentSectionType="RecentType.collab"
						:withKeyboardNavigation="true"
						:searchAreaId="searchAreaId"
						:folderId="folderId"
						:openLayout="searchOpenLayout"
						@loading="onSearchLoading"
						@openItem="onOpenSearchItem"
						@closeSearch="onCloseSearch"
					/>
					<CollabList
						v-show="!searchMode && !unreadMode"
						:folderId="folderId"
						@selectChat="onSelectChat"
					/>
					<CollabUnreadList v-if="unreadMode" v-show="!searchMode" :folderId="folderId" @selectChat="onSelectChat"/>
				</div>
			</div>
		</div>
	`,
};
