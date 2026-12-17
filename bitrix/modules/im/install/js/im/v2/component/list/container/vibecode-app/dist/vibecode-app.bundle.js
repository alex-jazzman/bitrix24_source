/* eslint-disable */
this.BX = this.BX || {};
this.BX.IM = this.BX.IM || {};
this.BX.IM.V2 = this.BX.IM.V2 || {};
this.BX.IM.V2.Component = this.BX.IM.V2.Component || {};
this.BX.IM.V2.Component.List = this.BX.IM.V2.Component.List || {};
(function (exports, main_core, main_core_events, ui_vue3, im_v2_component_list_container_elements_filterRow, im_v2_component_list_container_elements_readAllButton, im_v2_component_list_container_elements_vibeCodeCatalogButton, im_v2_component_list_items_vibecodeApp, im_v2_component_search, im_v2_const, im_v2_lib_analytics, im_v2_lib_feature, im_v2_lib_logger, ui_iconSet_api_vue, ui_system_skeleton_vue, im_v2_lib_vibecodeCatalog) {
	'use strict';

	// @vue/component
	const VibecodeCreateSlot = {
		name: 'VibecodeCreateSlot',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BLine: ui_system_skeleton_vue.BLine
		},
		data() {
			return {
				isLoading: true,
				isAvailable: false
			};
		},
		computed: {
			OutlineIcons: () => ui_iconSet_api_vue.Outline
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
					im_v2_lib_logger.Logger.error('VibecodeCreateSlot: failed to check app creation availability', error);
				} finally {
					this.isLoading = false;
				}
			},
			handleCreateClick() {
				im_v2_lib_analytics.Analytics.getInstance().vibecodeApp.onCreateFromChatList();
				try {
					// without the analytics option: click_create is already sent above
					this.openAppCreation();
				} catch (error) {
					im_v2_lib_logger.Logger.error('VibecodeCreateSlot: failed to open app creation', error);
				}
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		// The button must not carry the catalog icon marker: the Vibecode binder would take it for the catalog icon.
		template: `
		<BLine
			v-if="isLoading"
			:width="44"
			:height="34"
			:radius="80"
			aria-hidden="true"
			data-testid="im-list-vibecode-app-create-slot-indicator"
		/>
		<button
			v-else-if="isAvailable"
			type="button"
			class="bx-im-list-container-vibecode-app-create-slot__button --ui-hoverable --focus-visible"
			:aria-label="loc('IM_LIST_CONTAINER_VIBECODE_APP_CREATE_BUTTON')"
			:title="loc('IM_LIST_CONTAINER_VIBECODE_APP_CREATE_BUTTON')"
			data-testid="im-list-vibecode-app-create-button"
			@click="handleCreateClick"
		>
			<BIcon :name="OutlineIcons.PLUS_L" :size="24" aria-hidden="true" />
		</button>
	`
	};

	// The layout resolver only carries the folder code, while the list works with the folder id,
	// so the container is the place where the code is turned into the identifier.
	//
	// The surrounding chrome — own root element, header with the search input, positioned element
	// box — is not decoration: the list column is laid out by these three elements, and a bare list
	// leaves a gap beside the column and an empty strip where the header belongs.
	// @vue/component
	const VibecodeAppListContainer = {
		name: 'VibecodeAppListContainer',
		components: {
			VibecodeAppList: im_v2_component_list_items_vibecodeApp.VibecodeAppList,
			VibecodeAppUnreadList: im_v2_component_list_items_vibecodeApp.VibecodeAppUnreadList,
			ChatSearchInput: im_v2_component_search.ChatSearchInput,
			FilterRow: im_v2_component_list_container_elements_filterRow.FilterRow,
			ReadAllButton: im_v2_component_list_container_elements_readAllButton.ReadAllButton,
			RecentSearch: im_v2_component_search.RecentSearch,
			VibeCodeCatalogButton: im_v2_component_list_container_elements_vibeCodeCatalogButton.VibeCodeCatalogButton,
			VibecodeCreateSlot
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
			folder() {
				return this.$store.getters['recent/folders/getByCode'](im_v2_const.SystemFolderCode.vibecodeApp);
			},
			layout() {
				return this.$store.getters['application/getLayout'];
			},
			layoutName() {
				return this.layout.name;
			},
			isShellNavigationAvailable() {
				return im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isChatShellNavigationWebAvailable);
			},
			filterMode() {
				return this.unreadMode ? im_v2_component_list_container_elements_filterRow.FilterMode.unread : im_v2_component_list_container_elements_filterRow.FilterMode.all;
			},
			unreadCounter() {
				return this.$store.getters['counters/getCounterByRecentType'](im_v2_const.RecentType.vibecodeApp);
			}
		},
		created() {
			im_v2_lib_logger.Logger.warn('List: Vibecode app container created');
			main_core_events.EventEmitter.subscribe(im_v2_const.EventType.recent.openSearch, this.onOpenSearch);
			main_core.Event.bind(document, 'mousedown', this.onDocumentClick);
		},
		beforeUnmount() {
			main_core_events.EventEmitter.unsubscribe(im_v2_const.EventType.recent.openSearch, this.onOpenSearch);
			main_core.Event.unbind(document, 'mousedown', this.onDocumentClick);
		},
		methods: {
			onSelectChat(dialogId) {
				this.$emit('selectChat', {
					layoutName: im_v2_const.Layout.vibecodeApp,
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
			onSearchLoading(value) {
				this.isSearchLoading = value;
			},
			onOpenSearchItem(event) {
				this.onSelectChat(event.dialogId);
			},
			onChangeFilterMode(mode) {
				this.unreadMode = mode === im_v2_component_list_container_elements_filterRow.FilterMode.unread;
				if (this.unreadMode) {
					im_v2_lib_analytics.Analytics.getInstance().recentHeaderMenu.onOpenVibecodeAppUnreadMode(im_v2_lib_analytics.AnalyticsSection.filterRow);
				}
			},
			onDocumentClick(event) {
				const clickOnContainer = event.composedPath().includes(this.$refs['vibecode-app-container']);
				if (this.searchMode && !clickOnContainer) {
					this.onCloseSearch();
					im_v2_lib_analytics.Analytics.getInstance().recentSearch.onClose(this.layoutName);
				}
			}
		},
		// No folder means the gate is off or the code did not pass validation: nothing to render.
		// The create button leads to Vibecode and adds nothing to this folder: the composition of the system
		// folder is not filled by hand, it follows the application chats the user has access to.
		template: `
		<div v-if="folder" class="bx-im-list-container-vibecode-app__container" data-testid="im-list-vibecode-app" ref="vibecode-app-container">
			<div
				class="bx-im-list-container-vibecode-app__header_container"
				:class="{ '--with-filter-row': isShellNavigationAvailable }"
			>
				<VibeCodeCatalogButton />
				<ReadAllButton :folderId="folder.id" />
				<div class="bx-im-list-container-vibecode-app__search-input_container">
					<ChatSearchInput
						data-testid="im-list-vibecode-app-search-input"
						:searchMode="searchMode"
						:isLoading="searchMode && isSearchLoading"
						:activateOnEnter="true"
						:searchAreaId="searchAreaId"
						@openSearch="onOpenSearch"
						@closeSearch="onCloseRecentSearch"
						@updateSearch="onUpdateSearch"
					/>
				</div>
				<VibecodeCreateSlot class="bx-im-list-container-vibecode-app__create-slot" />
			</div>
			<FilterRow
				v-if="isShellNavigationAvailable"
				:mode="filterMode"
				:counter="unreadCounter"
				:folderId="folder.id"
				@changeMode="onChangeFilterMode"
			/>
			<div class="bx-im-list-container-vibecode-app__elements_container">
				<div class="bx-im-list-container-vibecode-app__elements">
					<RecentSearch
						v-show="searchMode"
						:searchMode="searchMode"
						:query="searchQuery"
						:showUsersCarousel="false"
						:recentSectionType="RecentType.vibecodeApp"
						:withKeyboardNavigation="true"
						:searchAreaId="searchAreaId"
						:folderId="folder.id"
						@loading="onSearchLoading"
						@openItem="onOpenSearchItem"
						@closeSearch="onCloseSearch"
					/>
					<VibecodeAppList
						v-show="!searchMode && !unreadMode"
						:folderId="folder.id"
						:key="folder.id"
						@selectChat="onSelectChat"
					/>
					<VibecodeAppUnreadList
						v-if="unreadMode"
						v-show="!searchMode"
						:folderId="folder.id"
						@selectChat="onSelectChat"
					/>
				</div>
			</div>
		</div>
	`
	};

	exports.VibecodeAppListContainer = VibecodeAppListContainer;

})(this.BX.IM.V2.Component.List.Container = this.BX.IM.V2.Component.List.Container || {}, BX, BX.Event, BX.Vue3, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.UI.IconSet, BX.UI.System.Skeleton.Vue, BX.Messenger.v2.Lib);
//# sourceMappingURL=vibecode-app.bundle.js.map
