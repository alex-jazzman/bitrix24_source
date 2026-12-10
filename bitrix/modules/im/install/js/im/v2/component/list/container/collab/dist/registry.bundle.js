/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
this.BX.Messenger.v2.Component = this.BX.Messenger.v2.Component || {};
(function (exports, main_core, ui_vue3, im_v2_component_list_container_elements_createChatButton, im_v2_component_list_container_elements_createChatPromo, im_v2_component_list_container_elements_filterRow, im_v2_component_list_container_elements_headerMenu, im_v2_component_list_container_elements_readAllButton, im_v2_component_list_items_collab, im_v2_component_search, im_v2_component_searchResults, im_v2_const, im_v2_lib_analytics, im_v2_lib_collab, im_v2_lib_createChat, im_v2_lib_feature, im_v2_lib_logger, im_v2_lib_permission, im_v2_lib_promo, im_v2_component_list_container_elements_listSlider, im_v2_lib_a11y, im_v2_lib_utils, main_core_events, ui_system_highlighter, im_v2_component_elements_avatar, im_v2_lib_chat, im_v2_application_core, im_v2_lib_layout, ui_iconSet_api_vue, im_v2_css_classes, main_loader, im_v2_component_elements_popup, im_v2_lib_menu, im_v2_component_entitySelector, ui_iconSet_api_core, ui_system_menu, im_v2_lib_entityCreator, im_v2_lib_copilot, im_v2_provider_service_copilot, im_public, ui_infoHelper, im_v2_component_elements_scrollWithGradient, im_v2_component_list_container_elements_navigationSection, im_v2_component_elements_listLoadingState) {
	'use strict';

	// @vue/component
	const CollabListContainer = {
		name: 'CollabListContainer',
		components: {
			CollabList: im_v2_component_list_items_collab.CollabList,
			CreateChatPromo: im_v2_component_list_container_elements_createChatPromo.CreateChatPromo,
			CreateChatButton: im_v2_component_list_container_elements_createChatButton.CreateChatButton,
			FilterRow: im_v2_component_list_container_elements_filterRow.FilterRow,
			HeaderMenu: im_v2_component_list_container_elements_headerMenu.HeaderMenu,
			ReadAllButton: im_v2_component_list_container_elements_readAllButton.ReadAllButton,
			CollabUnreadList: im_v2_component_list_items_collab.CollabUnreadList,
			ChatSearchInput: im_v2_component_search.ChatSearchInput,
			SearchResults: im_v2_component_searchResults.SearchResults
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
				searchQuery: '',
				isSearchLoading: false,
				unreadMode: false
			};
		},
		computed: {
			ChatType: () => im_v2_const.ChatType,
			RecentType: () => im_v2_const.RecentType,
			// The one layout this container opens a chat in - its own rows and both blocks of the results go here.
			searchOpenLayout() {
				return {
					name: im_v2_const.Layout.collab
				};
			},
			canCreate() {
				const creationAvailable = im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.collabCreationAvailable);
				const hasAccess = im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByUserType(im_v2_const.ActionByUserType.createCollab);
				return creationAvailable && hasAccess;
			},
			isCollabV2Available() {
				return im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isCollabV2Available);
			},
			createIconClass() {
				return {
					'bx-im-list-container-collab__header_create-collab': !this.isCollabV2Available
				};
			},
			searchInputText() {
				return im_v2_lib_collab.CollabManager.getSearchInputText();
			},
			folder() {
				// This container serves exactly one system folder, so its identity comes from the folder
				// registry and not from the layout the user happens to be on.
				return this.$store.getters['recent/folders/getByCode'](im_v2_const.SystemFolderCode.collab);
			},
			// No folder in the registry - the gate is off or the layout is not built yet. Both modes of the
			// tab then work as they did before folders: this is the single place the branch lives.
			folderId() {
				return this.folder ? this.folder.id : null;
			},
			isShellNavigationAvailable() {
				return im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isChatShellNavigationWebAvailable);
			},
			filterMode() {
				return this.unreadMode ? im_v2_component_list_container_elements_filterRow.FilterMode.unread : im_v2_component_list_container_elements_filterRow.FilterMode.all;
			},
			unreadCounter() {
				return this.$store.getters['counters/getTotalCollabCounter'];
			}
		},
		created() {
			im_v2_lib_logger.Logger.warn('List: Collab container created');
			main_core.Event.bind(document, 'mousedown', this.onDocumentClick);
			void this.showCollabAiPromo();
		},
		beforeUnmount() {
			main_core.Event.unbind(document, 'mousedown', this.onDocumentClick);
		},
		methods: {
			onDocumentClick(event) {
				if (im_v2_component_search.isSearchClosingClick(event, this.$refs['collab-container'])) {
					this.onCloseSearch();
				}
			},
			onOpenSearch() {
				this.searchMode = true;
			},
			onCloseSearch() {
				this.searchMode = false;
				this.searchQuery = '';
			},
			onUpdateSearch(query) {
				this.searchMode = true;
				this.searchQuery = query;
			},
			onSearchLoading(value) {
				this.isSearchLoading = value;
			},
			onOpenSearchItem(event) {
				const {
					dialogId
				} = event;
				this.onSelectChat(dialogId);
			},
			onSelectChat(dialogId) {
				this.$emit('selectChat', {
					layoutName: this.searchOpenLayout.name,
					dialogId
				});
			},
			onCreateClick() {
				if (!im_v2_lib_feature.TariffManager.collabV2.isAvailable() && this.isCollabV2Available) {
					im_v2_lib_feature.TariffManager.collabV2.openFeatureSlider();
					return;
				}
				im_v2_lib_analytics.Analytics.getInstance().chatCreate.onStartClick(im_v2_const.ChatType.collab);
				this.startCollabCreation();
			},
			startCollabCreation() {
				void im_v2_lib_createChat.CreateChatManager.getInstance().startChatCreation(im_v2_const.ChatType.collab);
			},
			onToggleUnreadMode() {
				this.unreadMode = !this.unreadMode;
			},
			onChangeFilterMode(mode) {
				this.unreadMode = mode === im_v2_component_list_container_elements_filterRow.FilterMode.unread;
				if (this.unreadMode) {
					im_v2_lib_analytics.Analytics.getInstance().recentHeaderMenu.onOpenProjectTabUnreadMode(im_v2_lib_analytics.AnalyticsSection.filterRow);
				}
			},
			async showCollabAiPromo() {
				if (!im_v2_lib_promo.PromoManager.getInstance().needToShow(im_v2_const.PromoId.collabAi)) {
					return;
				}
				await main_core.Runtime.loadExtension('socialnetwork.v2.components.popup.new-projects-popup');
				void im_v2_lib_promo.PromoManager.getInstance().markAsWatched(im_v2_const.PromoId.collabAi);
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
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
	`
	};

	const EVENT_NAMESPACE = 'BX.Messenger.v2.List.Collab.Promo';
	const INITIAL_DELAY = 1000;
	const BETWEEN_DELAY = 600;
	class CollabPromoManager extends main_core_events.EventEmitter {
		static events = {
			showCardPromo: 'showCardPromo',
			showCreateChatPromo: 'showCreateChatPromo'
		};
		#dialogId;
		#timer;
		constructor(parentChatId) {
			super();
			this.setEventNamespace(EVENT_NAMESPACE);
			this.#dialogId = im_v2_lib_utils.Utils.dialog.buildChatDialogId(parentChatId);
		}
		init() {
			this.#timer = setTimeout(() => {
				if (this.#shouldShowCardPromo()) {
					this.emit(CollabPromoManager.events.showCardPromo, true);
					return;
				}
				if (this.#shouldShowCreateChatPromo()) {
					this.emit(CollabPromoManager.events.showCreateChatPromo, true);
				}
			}, INITIAL_DELAY);
		}
		onCloseCardPromo() {
			void im_v2_lib_promo.PromoManager.getInstance().markAsWatched(im_v2_const.PromoId.collabCardNavigation);
			this.emit(CollabPromoManager.events.showCardPromo, false);
			this.#timer = setTimeout(() => {
				if (this.#shouldShowCreateChatPromo()) {
					this.emit(CollabPromoManager.events.showCreateChatPromo, true);
				}
			}, BETWEEN_DELAY);
		}
		onCloseCreateChatPromo() {
			void im_v2_lib_promo.PromoManager.getInstance().markAsWatched(im_v2_const.PromoId.collabCreateChat);
			this.emit(CollabPromoManager.events.showCreateChatPromo, false);
		}
		stop() {
			this.unsubscribeAll(CollabPromoManager.events.showCreateChatPromo);
			this.unsubscribeAll(CollabPromoManager.events.showCardPromo);
			clearTimeout(this.#timer);
		}
		#shouldShowCardPromo() {
			return im_v2_lib_promo.PromoManager.getInstance().needToShow(im_v2_const.PromoId.collabCardNavigation);
		}
		#shouldShowCreateChatPromo() {
			const isPromoActive = im_v2_lib_promo.PromoManager.getInstance().needToShow(im_v2_const.PromoId.collabCreateChat);
			return isPromoActive && this.#canCreateChat();
		}
		#canCreateChat() {
			const manager = im_v2_lib_permission.PermissionManager.getInstance();
			const canCreateByRole = manager.canPerformActionByRole(im_v2_const.ActionByRole.createChildChat, this.#dialogId);
			const canCreateByUserType = manager.canPerformActionByUserType(im_v2_const.ActionByUserType.createChat);
			return canCreateByRole && canCreateByUserType;
		}
	}

	async function createFeatureMenu(bindElement, parentChatId) {
		const {
			FeatureMenu
		} = await main_core.Runtime.loadExtension('socialnetwork.feature-menu');
		const {
			entityLink,
			dialogId
		} = im_v2_application_core.Core.getStore().getters['chats/getByChatId'](parentChatId, true);
		const onOpenStartupToolSettings = async () => {
			const {
				ProjectWizard
			} = await main_core.Runtime.loadExtension('socialnetwork.v2.application.project-wizard');
			if (main_core.Type.isFunction(ProjectWizard?.requestStartupToolScroll)) {
				ProjectWizard.requestStartupToolScroll();
			}
			void im_v2_lib_layout.LayoutManager.getInstance().setLayout({
				name: im_v2_const.Layout.updateChat,
				entityId: dialogId
			});
		};
		return new FeatureMenu({
			projectId: entityLink.id,
			bindElement,
			onOpenStartupToolSettings
		});
	}

	// @vue/component
	const CardButtonLoader = {
		name: 'CardButtonLoader',
		mounted() {
			this.loader = new main_loader.Loader({
				target: this.$refs['loader-container'],
				size: 18,
				color: '#525c69'
			});
			void this.loader.show();
		},
		beforeUnmount() {
			this.loader.destroy();
		},
		template: `
		<div class="bx-im-nested-list-collab-card__button_loader" ref="loader-container"></div>
	`
	};

	// @vue/component
	const CollabCardButton = {
		name: 'CollabCardButton',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			CardButtonLoader
		},
		props: {
			title: {
				type: String,
				required: true
			},
			counter: {
				type: Number,
				default: 0
			},
			withIcon: {
				type: Boolean,
				default: false
			},
			isLoading: {
				type: Boolean,
				default: false
			}
		},
		computed: {
			OutlineIcons: () => ui_iconSet_api_vue.Outline
		},
		methods: {
			handleActivationKeydown(event) {
				// Only the button itself reacts; keydowns bubbling up from nested controls stay with them.
				if (event.target !== event.currentTarget) {
					return;
				}
				if (event.key === 'Enter' || event.key === ' ') {
					// Synthesize the native click the mouse path uses: the parent binds @click, which falls
					// through to this root element, so keyboard and mouse share one handler.
					event.preventDefault();
					this.$el.click();
				}
			}
		},
		template: `
		<div
			class="bx-im-nested-list-collab-card__button --ui-context-content-light --focus-visible"
			:class="{'--with-icon': withIcon}"
			role="button"
			tabindex="0"
			:aria-label="title"
			@keydown="handleActivationKeydown"
		>
			<div v-if="withIcon" class="bx-im-nested-list-collab-card__button_more">
				<CardButtonLoader v-if="isLoading" />
				<BIcon
					v-else
					:name="OutlineIcons.MORE_M"
					:title="title"
				/>
			</div>
			<div v-else class="bx-im-nested-list-collab-card__button_text --ellipsis" :title="title">
				{{ title }}
			</div>
			<div v-if="counter" class="bx-im-nested-list-collab-card__button_counter">
				{{ counter }}
			</div>
		</div>
	`
	};

	// @vue/component
	const CollabCardButtonPanel = {
		name: 'CollabCardButtonPanel',
		components: {
			CollabCardButton
		},
		props: {
			parentChatId: {
				type: Number,
				required: true
			}
		},
		data() {
			return {
				isFeatureMenuLoading: false
			};
		},
		computed: {
			buttonConfig() {
				const {
					entities
				} = this.$store.getters['chats/collabs/getByChatId'](this.parentChatId);
				return {
					[im_v2_const.CollabEntityType.tasks]: {
						title: this.loc('IM_LIST_CONTAINER_COLLAB_CARD_BUTTON_TASKS'),
						url: entities.tasks.url,
						counter: entities.tasks.counter
					},
					[im_v2_const.CollabEntityType.files]: {
						title: this.loc('IM_LIST_CONTAINER_COLLAB_CARD_BUTTON_FILES'),
						url: entities.files.url,
						counter: entities.files.counter
					},
					[im_v2_const.CollabEntityType.calendar]: {
						title: this.loc('IM_LIST_CONTAINER_COLLAB_CARD_BUTTON_CALENDAR'),
						url: entities.calendar.url,
						counter: entities.calendar.counter
					}
				};
			}
		},
		methods: {
			async onMoreClick() {
				this.isFeatureMenuLoading = true;
				try {
					const menu = await createFeatureMenu(this.$refs['button-more-container'], this.parentChatId);
					await menu.showFeatures();
				} finally {
					this.isFeatureMenuLoading = false;
				}
			},
			openEntitySlider(url) {
				BX.SidePanel.Instance.open(url, {
					cacheable: false,
					customLeftBoundary: 0
				});
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-nested-list-collab-card__buttons">
			<CollabCardButton
				v-for="({title, counter, url}, type) in buttonConfig"
				:key="type"
				:data-testid="'im-collab-card-button-' + type"
				:title="title"
				:counter="counter"
				@click="openEntitySlider(url)"
			/>
			<div ref="button-more-container">
				<CollabCardButton
					:isLoading="isFeatureMenuLoading"
					:title="loc('IM_LIST_CONTAINER_COLLAB_CARD_BUTTON_MORE')"
					:withIcon="true"
					data-testid="im-collab-card-button-more"
					@click="onMoreClick"
				/>
			</div>
		</div>
	`
	};

	// @vue/component
	const CollabCardBackground = {
		name: 'CollabCardBackground',
		props: {
			parentChatId: {
				type: Number,
				required: true
			}
		},
		computed: {
			parentChat() {
				return this.$store.getters['chats/getByChatId'](this.parentChatId, true);
			},
			backgroundClass() {
				return {
					'--no-avatar': !this.parentChat.avatar
				};
			},
			backgroundStyle() {
				if (!this.parentChat.avatar) {
					return null;
				}
				return {
					backgroundImage: `url(${this.parentChat.avatar})`
				};
			},
			overlayStyle() {
				if (this.parentChat.avatar) {
					return null;
				}
				return {
					backgroundColor: this.parentChat.color,
					opacity: 0.5
				};
			}
		},
		template: `
		<div class="bx-im-nested-list-collab-card__background" :class="backgroundClass" :style="backgroundStyle">
			<div class="bx-im-nested-list-collab-card__background-overlay" :style="overlayStyle"></div>
		</div>
	`
	};

	const POPUP_CLASSNAME$1 = 'bx-im-collab-card-promo-popup__container --line-clamp-3 --ui-context-content-dark';

	// @vue/component
	const CardPromo = {
		name: 'CardPromo',
		components: {
			MessengerPopup: im_v2_component_elements_popup.MessengerPopup
		},
		props: {
			bindElement: {
				type: Object,
				required: true
			}
		},
		emits: ['close'],
		computed: {
			PopupType: () => im_v2_const.PopupType,
			popupConfig() {
				return {
					bindElement: this.bindElement,
					targetContainer: document.body,
					className: POPUP_CLASSNAME$1,
					width: 400,
					height: 121,
					padding: 0,
					overlay: false,
					offsetLeft: this.bindElement.offsetWidth + 15,
					offsetTop: -129,
					autoHide: true,
					bindOptions: {
						position: 'bottom'
					},
					closeIcon: true,
					angle: {
						offset: 45,
						position: 'left'
					},
					animation: 'fading'
				};
			},
			title() {
				return this.loc('IM_LIST_CONTAINER_COLLAB_CARD_PROMO_TITLE', {
					'#BR#': '\n'
				});
			}
		},
		methods: {
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			}
		},
		template: `
		<MessengerPopup
			:config="popupConfig"
			:id="PopupType.collabCardPromo"
			@close="$emit('close')"
		>
			<div class="bx-im-collab-card-promo-popup__cover"></div>
			<div class="bx-im-collab-card-promo-popup__info">
				<div class="bx-im-collab-card-promo-popup__title">
					{{ title }}
				</div>
			</div>
		</MessengerPopup>
	`
	};

	// @vue/component
	const NewTabButton = {
		name: 'NewTabButton',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		computed: {
			OutlineIcons: () => ui_iconSet_api_vue.Outline
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			},
			handleActivationKeydown(event) {
				// Only the button itself reacts; keydowns bubbling up from nested controls stay with them.
				if (event.target !== event.currentTarget) {
					return;
				}
				if (event.key === 'Enter' || event.key === ' ') {
					// Synthesize the native click the mouse path uses: the parent binds @click, which falls
					// through to this root element, so keyboard and mouse share one handler.
					event.preventDefault();
					this.$el.click();
				}
			}
		},
		template: `
		<div
			class="bx-im-collab-card-new-tab__container --ui-context-content-light --focus-visible"
			data-testid="im-collab-card-new-tab-button"
			role="button"
			tabindex="0"
			:aria-label="loc('IM_LIST_CONTAINER_COLLAB_CARD_BUTTON_NEW_TAB_TITLE')"
			:title="loc('IM_LIST_CONTAINER_COLLAB_CARD_BUTTON_NEW_TAB_TITLE')"
			@keydown="handleActivationKeydown"
		>
			<BIcon :name="OutlineIcons.OPEN_NEW" :hoverable="true" class="bx-im-collab-card-new-tab__icon" />
		</div>
	`
	};

	// @vue/component
	const CollabCard = {
		name: 'CollabCard',
		components: {
			CollabCardBackground,
			ChatAvatar: im_v2_component_elements_avatar.ChatAvatar,
			CollabCardButtonPanel,
			CardPromo,
			NewTabButton
		},
		inject: ['promoManager'],
		props: {
			parentChatId: {
				type: Number,
				required: true
			},
			withNewTabButton: {
				type: Boolean,
				required: true
			}
		},
		data() {
			return {
				showPromo: false
			};
		},
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			parentChat() {
				return this.$store.getters['chats/getByChatId'](this.parentChatId);
			},
			parentChatTitle() {
				return this.parentChat.name;
			},
			containerClass() {
				return {
					'ui-highlighter': this.showPromo
				};
			}
		},
		created() {
			this.bindPromoEvent();
		},
		methods: {
			bindPromoEvent() {
				this.promoManager.subscribe(CollabPromoManager.events.showCardPromo, event => {
					this.showPromo = event.getData();
				});
			},
			onClosePromo() {
				this.promoManager.onCloseCardPromo();
			},
			onOpenInNewTab() {
				const collabLink = im_v2_lib_chat.ChatManager.buildChatLink(this.parentChat.dialogId);
				im_v2_lib_utils.Utils.browser.openLink(collabLink);
			}
		},
		template: `
		<div :class="containerClass" class="bx-im-nested-list-collab-card__container --ui-context-content-dark" ref="card-container">
			<CollabCardBackground :parentChatId="parentChatId" />
			<div class="bx-im-nested-list-collab-card__header">
				<ChatAvatar
					:avatarDialogId="parentChat.dialogId"
					:contextDialogId="parentChat.dialogId"
					:size="AvatarSize.XXL"
					class="bx-im-nested-list-collab-card__avatar"
				/>
				<div :title="parentChatTitle" class="bx-im-nested-list-collab-card__title --line-clamp-2">
					{{ parentChatTitle }}
				</div>
			</div>
			<CollabCardButtonPanel :parentChatId="parentChatId" />
			<NewTabButton v-if="withNewTabButton" @click="onOpenInNewTab" />
		</div>
		<CardPromo v-if="showPromo" :bindElement="$refs['card-container']" @close="onClosePromo" />
	`
	};

	// @vue/component
	const CardLoader = {
		name: 'CardLoader',
		template: `
		<div class="bx-im-nested-list-collab-card__loader"></div>
	`
	};

	class CreateMenu extends im_v2_lib_menu.BaseMenu {
		static events = {
			onAttachToCollabV2Show: 'onAttachToCollabV2Show'
		};
		getMenuOptions() {
			return {
				...super.getMenuOptions(),
				angle: false
			};
		}
		getMenuItems() {
			return [this.getTaskItem(), this.getChatItem(), this.getAttachToCollabV2Item(), this.getCopilotItem(), this.getMeetingItem(), this.getFlowItem()];
		}
		getAttachToCollabV2Item() {
			const isAttachToCollabV2Available = im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isAttachToCollabV2Available);
			if (!isAttachToCollabV2Available) {
				return null;
			}
			const {
				dialogId
			} = im_v2_application_core.Core.getStore().getters['chats/getByChatId'](this.context.parentChatId);
			const permissionManager = im_v2_lib_permission.PermissionManager.getInstance();
			const canCreateChildChat = permissionManager.canPerformActionByRole(im_v2_const.ActionByRole.createChildChat, dialogId);
			if (!permissionManager.canManageUsersAdd(dialogId) || !canCreateChildChat) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIST_CONTAINER_COLLAB_ATTACH_TO_COLLAB_V2'),
				icon: ui_iconSet_api_core.Outline.GO_TO_MESSAGE,
				onClick: () => {
					this.emit(CreateMenu.events.onAttachToCollabV2Show);
				}
			};
		}
		getTaskItem() {
			if (!im_v2_lib_entityCreator.EntityCreator.canCreateTask()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIST_CONTAINER_COLLAB_CREATE_TASK_MSGVER_1'),
				icon: ui_iconSet_api_core.Outline.TASK,
				dataset: {
					testid: 'im-collab-create-menu-item-task'
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().projectTab.onCreateTaskClick();
					new im_v2_lib_entityCreator.EntityCreator().openCollabTaskCreationForm(this.context.collabId);
				}
			};
		}
		getMeetingItem() {
			if (!im_v2_lib_entityCreator.EntityCreator.canCreateMeeting()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('IM_LIST_CONTAINER_COLLAB_CREATE_MEETING_MSGVER_1'),
				icon: ui_iconSet_api_core.Outline.CALENDAR_WITH_SLOTS,
				dataset: {
					testid: 'im-collab-create-menu-item-meeting'
				},
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().projectTab.onCreateEventClick();
					void new im_v2_lib_entityCreator.EntityCreator().openCollabMeetingCreationSlider(this.context.collabId);
				}
			};
		}
		getChatItem() {
			return {
				title: main_core.Loc.getMessage('IM_LIST_CONTAINER_COLLAB_CREATE_CHAT_MSGVER_1'),
				icon: ui_iconSet_api_core.Outline.CHATS,
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().projectTab.onCreateChatClick();
					if (im_v2_lib_createChat.CreateChatManager.getInstance().isCreationLayoutActive(im_v2_lib_createChat.CreatableChatType.collabChat)) {
						return;
					}
					void im_v2_lib_createChat.CreateChatManager.getInstance().startChatCreation(im_v2_lib_createChat.CreatableChatType.collabChat, {
						parentChatId: this.context.parentChatId
					});
				}
			};
		}
		getCopilotItem() {
			if (!this.#isCopilotAvailableAndCreatable()) {
				return null;
			}
			const title = main_core.Loc.getMessage('IM_LIST_CONTAINER_COLLAB_CREATE_COPILOT', {
				'#COPILOT_NAME#': new im_v2_lib_copilot.CopilotManager().getName()
			});
			return {
				title,
				icon: ui_iconSet_api_core.Outline.BITRIX_GPT,
				design: ui_system_menu.MenuItemDesign.BitrixGPT,
				onClick: async () => {
					im_v2_lib_analytics.Analytics.getInstance().projectTab.onCreateChatClick(im_v2_const.ChatType.copilot);
					const newDialogId = await new im_v2_provider_service_copilot.CopilotChatService().createDefaultChat(this.context.parentChatId);
					void im_public.Messenger.openChat(newDialogId);
				}
			};
		}
		getFlowItem() {
			return {
				title: main_core.Loc.getMessage('IM_LIST_CONTAINER_COLLAB_CREATE_FLOW_MSGVER_1'),
				icon: ui_iconSet_api_core.Outline.BOTTLENECK,
				onClick: () => {
					const entityCreator = new im_v2_lib_entityCreator.EntityCreator(this.context.parentChatId);
					void entityCreator.createFlowForChat();
				}
			};
		}
		#isCopilotAvailableAndCreatable() {
			const isAvailable = im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.copilotAvailable);
			const isActive = im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.copilotActive);
			const canCreate = im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByUserType(im_v2_const.ActionByUserType.createCopilot);
			return isAvailable && isActive && canCreate;
		}
	}

	const POPUP_CLASSNAME = 'bx-im-collab-create-chat-promo-popup__container --line-clamp-3 --ui-context-content-dark';

	// @vue/component
	const CreateChatPromo = {
		name: 'CreateChatPromo',
		components: {
			MessengerPopup: im_v2_component_elements_popup.MessengerPopup
		},
		props: {
			bindElement: {
				type: Object,
				required: true
			}
		},
		emits: ['close'],
		computed: {
			PopupType: () => im_v2_const.PopupType,
			popupConfig() {
				return {
					bindElement: this.bindElement,
					targetContainer: document.body,
					className: POPUP_CLASSNAME,
					width: 400,
					height: 121,
					padding: 0,
					overlay: false,
					offsetLeft: 58,
					offsetTop: -77,
					autoHide: true,
					bindOptions: {
						position: 'bottom'
					},
					closeIcon: true,
					angle: {
						offset: 45,
						position: 'left'
					},
					animation: 'fading'
				};
			}
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<MessengerPopup
			:config="popupConfig"
			:id="PopupType.collabCreateChatPromo"
			@close="$emit('close')"
		>
			<div class="bx-im-collab-create-chat-promo-popup__cover"></div>
			<div class="bx-im-collab-create-chat-promo-popup__info">
				<div class="bx-im-collab-create-chat-promo-popup__title">
					{{ loc('IM_LIST_CONTAINER_COLLAB_CREATE_CHAT_PROMO_TITLE') }}
				</div>
			</div>
		</MessengerPopup>
	`
	};

	// @vue/component
	const CollabHeader = {
		name: 'CollabHeader',
		components: {
			CreateChatButton: im_v2_component_list_container_elements_createChatButton.CreateChatButton,
			ChatSearchInput: im_v2_component_search.ChatSearchInput,
			CreateChatPromo,
			HeaderMenu: im_v2_component_list_container_elements_headerMenu.HeaderMenu,
			AttachToCollabV2: im_v2_component_entitySelector.AttachToCollabV2
		},
		inject: ['promoManager'],
		props: {
			parentChatId: {
				type: Number,
				required: true
			},
			currentSection: {
				type: String,
				required: true
			},
			unreadMode: {
				type: Boolean,
				required: true
			},
			searchMode: {
				type: Boolean,
				required: true
			},
			isSearchLoading: {
				type: Boolean,
				required: true
			},
			searchAreaId: {
				type: String,
				default: null
			}
		},
		emits: ['openSearch', 'closeSearch', 'updateSearch', 'toggleUnreadMode'],
		data() {
			return {
				showCreateChatPromo: false,
				showAttachToCollabV2Popup: false,
				isCreateMenuOpen: false
			};
		},
		computed: {
			RecentType: () => im_v2_const.RecentType,
			parentDialogId() {
				return im_v2_lib_utils.Utils.dialog.buildChatDialogId(this.parentChatId);
			},
			canCreateEntities() {
				const manager = im_v2_lib_permission.PermissionManager.getInstance();
				const canCreateByRole = manager.canPerformActionByRole(im_v2_const.ActionByRole.createChildChat, this.parentDialogId);
				const canCreateByUserType = manager.canPerformActionByUserType(im_v2_const.ActionByUserType.createChat);
				return canCreateByRole && canCreateByUserType;
			},
			collabId() {
				const {
					collabId
				} = this.$store.getters['chats/collabs/getByChatId'](this.parentChatId);
				return collabId;
			},
			createChatClasses() {
				return {
					'ui-highlighter': this.showCreateChatPromo
				};
			}
		},
		created() {
			this.bindPromoEvent();
		},
		mounted() {
			this.contextMenuManager = new CreateMenu();
			this.contextMenuManager.subscribe(CreateMenu.events.onAttachToCollabV2Show, this.onAttachToCollabV2Show);
			this.contextMenuManager.subscribe(im_v2_lib_menu.BaseMenu.events.close, this.onCreateMenuClose);
		},
		beforeUnmount() {
			this.contextMenuManager.unsubscribe(CreateMenu.events.onAttachToCollabV2Show, this.onAttachToCollabV2Show);
			this.contextMenuManager.unsubscribe(im_v2_lib_menu.BaseMenu.events.close, this.onCreateMenuClose);
			this.contextMenuManager.destroy();
		},
		methods: {
			onAttachToCollabV2Show() {
				this.showAttachToCollabV2Popup = true;
			},
			bindPromoEvent() {
				this.promoManager.subscribe(CollabPromoManager.events.showCreateChatPromo, event => {
					this.showCreateChatPromo = event.getData();
				});
			},
			onCreateClick(event) {
				const context = {
					parentChatId: this.parentChatId,
					collabId: this.collabId
				};
				this.isCreateMenuOpen = true;
				this.contextMenuManager.openMenu(context, event.currentTarget);
			},
			onCreateMenuClose() {
				this.isCreateMenuOpen = false;
			},
			onCloseCreateChatPromo() {
				this.promoManager.onCloseCreateChatPromo();
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-nested-list-collab__header">
			<div class="bx-im-nested-list-collab__search">
				<ChatSearchInput
					:searchMode="searchMode"
					:isLoading="searchMode && isSearchLoading"
					:placeholder="loc('IM_LIST_CONTAINER_COLLAB_NESTED_SEARCH_INPUT_PLACEHOLDER')"
					:activateOnEnter="true"
					:searchAreaId="searchAreaId"
					@openSearch="$emit('openSearch')"
					@closeSearch="$emit('closeSearch')"
					@updateSearch="$emit('updateSearch', $event)"
				/>
			</div>
			<HeaderMenu
				:key="currentSection"
				:unreadMode="unreadMode"
				:recentSection="currentSection"
				:parentChatId="parentChatId"
				@toggleUnreadMode="$emit('toggleUnreadMode')"
			/>
			<div :class="createChatClasses" class="bx-im-nested-list-collab__subheader_create-button" ref="create-chat-button">
				<CreateChatButton
					v-if="canCreateEntities"
					aria-haspopup="menu"
					:aria-expanded="isCreateMenuOpen"
					@click="onCreateClick"
				/>
			</div>
			<CreateChatPromo v-if="showCreateChatPromo" :bindElement="$refs['create-chat-button']" @close="onCloseCreateChatPromo" />
			<AttachToCollabV2
				v-if="showAttachToCollabV2Popup"
				:popupTitle="loc('IM_LIST_CONTAINER_COLLAB_ATTACH_TO_COLLAB_V2_POPUP_TITLE')"
				:searchParams="{ onlyWithOwnerRight: true, searchChatTypes: ['C'], onlyWithNullEntityType: true }"
				:dialogId="parentDialogId"
				@close="showAttachToCollabV2Popup = false"
			/>
		</div>
	`
	};

	// @vue/component
	const CollabNavigation = {
		name: 'CollabNavigation',
		components: {
			ScrollWithGradient: im_v2_component_elements_scrollWithGradient.ScrollWithGradient,
			NavigationSection: im_v2_component_list_container_elements_navigationSection.NavigationSection
		},
		props: {
			parentChatId: {
				type: Number,
				required: true
			},
			sections: {
				type: Array,
				required: true
			},
			currentSection: {
				type: String,
				required: true
			}
		},
		emits: ['selectSection'],
		computed: {
			ScrollDirection: () => im_v2_component_elements_scrollWithGradient.ScrollDirection,
			items() {
				return this.sections;
			},
			isCopilotActive() {
				return im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.copilotActive);
			}
		},
		methods: {
			onSelectSection(type) {
				if (type === im_v2_const.RecentType.copilot && !this.isCopilotActive) {
					this.showCopilotFeatureSlider();
					return;
				}
				this.$emit('selectSection', type);
			},
			getSectionCounter(type) {
				const childrenCounter = this.$store.getters['counters/getChildrenTotalCounter'](this.parentChatId, type);
				if (type === im_v2_const.RecentType.collabDefault) {
					const parentCounter = this.$store.getters['counters/getTotalCounterByIds']([this.parentChatId]);
					return parentCounter + childrenCounter;
				}
				return childrenCounter;
			},
			showCopilotFeatureSlider() {
				const promoter = new ui_infoHelper.FeaturePromoter({
					code: im_v2_const.SliderCode.copilotDisabled
				});
				promoter.show();
			}
		},
		template: `
		<ScrollWithGradient :direction="ScrollDirection.horizontal">
			<div class="bx-im-nested-list-collab__section_container">
				<div v-for="{ type, getTitle } in items" :key="type" class="bx-im-nested-list-collab__section">
					<NavigationSection
						:text="getTitle()"
						:isSelected="currentSection === type"
						:counter="getSectionCounter(type)"
						:data-testid="'im-navigation-section-' + type"
						@activate="onSelectSection(type)"
					/>
				</div>
			</div>
		</ScrollWithGradient>
	`
	};

	const getCopilotTitle = () => main_core.Loc.getMessage('IM_LIST_CONTAINER_COLLAB_SECTION_COPILOT', {
		'#COPILOT_NAME#': new im_v2_lib_copilot.CopilotManager().getName()
	});
	const CollabSectionConfig = {
		[im_v2_const.RecentType.collabDefault]: {
			type: im_v2_const.RecentType.collabDefault,
			component: im_v2_component_list_items_collab.CollabNestedDefaultList,
			unreadComponent: im_v2_component_list_items_collab.CollabNestedDefaultUnreadList,
			getTitle: () => main_core.Loc.getMessage('IM_LIST_CONTAINER_COLLAB_SECTION_DEFAULT'),
			isAvailable: () => true
		},
		[im_v2_const.RecentType.taskComments]: {
			type: im_v2_const.RecentType.taskComments,
			component: im_v2_component_list_items_collab.CollabNestedTaskList,
			unreadComponent: im_v2_component_list_items_collab.CollabNestedTaskUnreadList,
			getTitle: () => main_core.Loc.getMessage('IM_LIST_CONTAINER_COLLAB_SECTION_TASK_COMMENTS'),
			isAvailable: () => true
		},
		[im_v2_const.RecentType.collabChat]: {
			type: im_v2_const.RecentType.collabChat,
			component: im_v2_component_list_items_collab.CollabNestedChatList,
			unreadComponent: im_v2_component_list_items_collab.CollabNestedChatUnreadList,
			getTitle: () => main_core.Loc.getMessage('IM_LIST_CONTAINER_COLLAB_SECTION_CHATS_MSGVER_2'),
			isAvailable: () => true
		},
		[im_v2_const.RecentType.copilot]: {
			type: im_v2_const.RecentType.copilot,
			component: im_v2_component_list_items_collab.CollabNestedCopilotList,
			unreadComponent: im_v2_component_list_items_collab.CollabNestedCopilotUnreadList,
			getTitle: getCopilotTitle,
			isAvailable: () => im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.copilotAvailable)
		},
		[im_v2_const.RecentType.calendar]: {
			type: im_v2_const.RecentType.calendar,
			component: im_v2_component_list_items_collab.CollabNestedCalendarList,
			unreadComponent: im_v2_component_list_items_collab.CollabNestedCalendarUnreadList,
			getTitle: () => main_core.Loc.getMessage('IM_LIST_CONTAINER_COLLAB_SECTION_CALENDAR'),
			isAvailable: () => true
		}
	};

	// @vue/component
	const CollabNestedListContainer = {
		name: 'CollabNestedListContainer',
		components: {
			RecentListSlider: im_v2_component_list_container_elements_listSlider.RecentListSlider,
			CollabNavigation,
			CollabHeader,
			CollabCard,
			CardLoader,
			RecentSearch: im_v2_component_search.RecentSearch
		},
		provide() {
			return {
				promoManager: this.getPromoManager()
			};
		},
		props: {
			parentChatId: {
				type: Number,
				required: true
			},
			initialRecentSection: {
				type: String,
				required: true
			},
			compactMode: {
				type: Boolean,
				default: false
			}
		},
		emits: ['selectChat', 'close'],
		data() {
			return {
				searchAreaId: main_core.Text.getRandom(),
				searchMode: false,
				searchQuery: '',
				isSearchLoading: false,
				currentSection: null,
				unreadMode: false
			};
		},
		computed: {
			RecentType: () => im_v2_const.RecentType,
			layout() {
				return this.$store.getters['application/getLayout'];
			},
			chatEntityId() {
				return this.layout.entityId;
			},
			layoutName() {
				return this.layout.name;
			},
			listComponent() {
				const matchingItem = CollabSectionConfig[this.currentSection];
				if (!matchingItem) {
					return null;
				}
				return matchingItem.component;
			},
			listUnreadComponent() {
				const matchingItem = CollabSectionConfig[this.currentSection];
				if (!matchingItem) {
					return null;
				}
				return matchingItem.unreadComponent;
			},
			navigationSections() {
				return Object.values(CollabSectionConfig).filter(sectionItem => sectionItem.isAvailable());
			},
			parentChat() {
				return this.$store.getters['chats/getByChatId'](this.parentChatId);
			},
			isParentChatLoaded() {
				return Boolean(this.parentChat);
			}
		},
		watch: {
			// This list and the chat of its collab are opened by one and the same action, and a search the collab
			// was entered from is owed the focus back only once the last of the two is gone. So the promise made
			// to that search is held here for as long as this list shows that collab.
			parentChatId: {
				immediate: true,
				handler(newParentChatId, oldParentChatId) {
					if (oldParentChatId) {
						// Switching to another collab reuses this container: the promise of the collab it showed
						// before is over, and nothing is left of that walk to hand the focus to.
						this.releaseFocusHandoffOfNestedList(oldParentChatId);
					}
					im_v2_lib_a11y.holdKeyboardFocusHandoffForNestedList({
						layoutName: this.layoutName,
						dialogId: im_v2_lib_utils.Utils.dialog.buildChatDialogId(newParentChatId)
					});
				}
			},
			isParentChatLoaded: {
				immediate: true,
				handler(isLoaded) {
					if (!isLoaded) {
						return;
					}
					this.getPromoManager().init();
				}
			},
			chatEntityId(newEntityId, oldEntityId) {
				// The open collab chat was exited (entity id cleared) while this nested list stays
				// open. Keyboard focus would be stranded on <body>, so move it onto the list.
				const chatWasExited = !newEntityId && Boolean(oldEntityId);
				if (chatWasExited) {
					this.focusNestedListAfterChatExit(oldEntityId);
				}
			}
		},
		created() {
			im_v2_lib_logger.Logger.warn('List: Collab nested container created');
			main_core.Event.bind(document, 'mousedown', this.onDocumentClick);
			this.initCurrentRecentSection();
		},
		beforeUnmount() {
			this.promoManager?.stop();
			main_core.Event.unbind(document, 'mousedown', this.onDocumentClick);

			// Every way out of this list ends here - Esc, the close control, a section change, a collab deleted
			// under the user - so this is the one place that can tell the walk is over.
			this.returnFocusToSearchAfterClose();
		},
		methods: {
			initCurrentRecentSection() {
				if (!CollabSectionConfig[this.initialRecentSection]) {
					this.currentSection = im_v2_const.RecentType.collabDefault;
					return;
				}
				this.currentSection = this.initialRecentSection;
			},
			onDocumentClick(event) {
				const sliderContainer = this.$refs.slider.$el;
				const clickOnRecentContainer = event.composedPath().includes(sliderContainer);
				if (!clickOnRecentContainer) {
					this.onCloseSearch();
				}
			},
			onOpenSearch() {
				this.searchMode = true;
			},
			onCloseSearch() {
				this.searchMode = false;
				this.searchQuery = '';
			},
			onUpdateSearch(query) {
				this.searchMode = true;
				this.searchQuery = query;
			},
			onSearchLoading(value) {
				this.isSearchLoading = value;
			},
			onOpenSearchItem(event) {
				const {
					dialogId
				} = event;
				this.currentSection = im_v2_const.RecentType.collabDefault;
				this.$emit('selectChat', dialogId);
			},
			onClose() {
				this.$emit('close');
			},
			onSelectSection(selectedSection) {
				if (selectedSection === this.currentSection) {
					return;
				}
				this.currentSection = selectedSection;
				this.unreadMode = false;
				im_v2_lib_analytics.Analytics.getInstance().projectTab.onSelectSection(selectedSection);
			},
			onToggleUnreadMode() {
				this.unreadMode = !this.unreadMode;
			},
			focusNestedListAfterChatExit(exitedDialogId) {
				// A chat entered from the search of this header with the keyboard owes the focus back to the search
				// itself, and that promise outranks the row: the user walked in from the search, not from the list.
				const isFocusOwedToSearch = im_v2_lib_a11y.isKeyboardFocusHandoffPending({
					searchAreaId: this.searchAreaId,
					layoutName: this.layoutName,
					dialogId: exitedDialogId
				});

				// Search owns its own focus; only take over when a plain list is on screen and no popup holds
				// focus. Wait a tick so the list is settled before focusing the row.
				if (isFocusOwedToSearch || this.searchMode || !this.canMoveFocus()) {
					return;
				}
				void this.$nextTick(() => {
					this.focusExitedChatRow(exitedDialogId);
				});
			},
			focusExitedChatRow(exitedDialogId) {
				const list = this.unreadMode ? this.$refs.sectionUnreadList : this.$refs.sectionList;
				const listEl = list?.$el;
				if (!listEl) {
					return false;
				}

				// Return focus to the row of the chat that was just open (mirrors the main recent list, whose
				// roving entry stays on the active row), not the first row. Fall back to the first row when
				// that chat is no longer present in the current section.
				const exitedRow = exitedDialogId ? listEl.querySelector(`[data-id="${exitedDialogId}"]`) : null;
				const targetRow = exitedRow?.isConnected ? exitedRow : listEl.querySelector('[data-id]');
				if (!targetRow?.isConnected) {
					return false;
				}
				targetRow.focus();
				return true;
			},
			canMoveFocus() {
				// Do not steal focus from a popup/menu that currently owns it (active focus trap).
				return !im_v2_lib_a11y.isFocusOwnedByPopup();
			},
			returnFocusToSearchAfterClose() {
				const searchAreaId = this.releaseFocusHandoffOfNestedList(this.parentChatId);

				// A chat is open under this list: it was asked for after the walk and owns the focus, so the
				// promise ends here without a handover.
				if (!searchAreaId || this.chatEntityId) {
					return;
				}

				// This list is unmounted here, but its element stays on screen for the closing animation and the
				// row the focus was left on still holds it. The search only takes a focus nobody holds, so the
				// list gives up the one it is about to lose together with its own DOM.
				this.dropFocusHeldInside();

				// The search owns the element that takes the focus; all it needs from here is the moment.
				this.getEmitter().emit(im_v2_const.EventType.search.returnFocusToSearch, {
					searchAreaId
				});
			},
			dropFocusHeldInside() {
				const focused = document.activeElement;
				if (focused && this.$refs.slider?.$el?.contains(focused)) {
					focused.blur();
				}
			},
			releaseFocusHandoffOfNestedList(parentChatId) {
				return im_v2_lib_a11y.releaseKeyboardFocusHandoffFromNestedList({
					layoutName: this.layoutName,
					dialogId: im_v2_lib_utils.Utils.dialog.buildChatDialogId(parentChatId)
				});
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			getPromoManager() {
				if (!this.promoManager) {
					this.promoManager = new CollabPromoManager(this.parentChatId);
				}
				return this.promoManager;
			}
		},
		template: `
		<RecentListSlider ref="slider" :compactMode="compactMode" @close="onClose">
			<template #header>
				<CollabHeader
					:unreadMode="unreadMode"
					:currentSection="currentSection"
					:parentChatId="parentChatId"
					:searchMode="searchMode"
					:isSearchLoading="isSearchLoading"
					:searchAreaId="searchAreaId"
					@openSearch="onOpenSearch"
					@closeSearch="onCloseSearch"
					@updateSearch="onUpdateSearch"
					@toggleUnreadMode="onToggleUnreadMode"
				/>
			</template>
			<template v-if="!searchMode" #subheader>
				<CardLoader v-if="!isParentChatLoaded" />
				<CollabCard
					v-else
					:parentChatId="parentChatId"
					:withNewTabButton="compactMode"
				/>
				<CollabNavigation
					:parentChatId="parentChatId"
					:sections="navigationSections"
					:currentSection="currentSection"
					@selectSection="onSelectSection"
				/>
			</template>
			<template #content>
				<RecentSearch
					v-show="searchMode"
					:searchMode="searchMode"
					:query="searchQuery"
					:parentChatId="parentChatId"
					:showUsersCarousel="false"
					:recentSectionType="RecentType.collabDefault"
					:withKeyboardNavigation="true"
					:searchAreaId="searchAreaId"
					@loading="onSearchLoading"
					@openItem="onOpenSearchItem"
					@closeSearch="onCloseSearch"
				/>
				<KeepAlive v-show="!searchMode && !unreadMode">
					<component
						:is="listComponent"
						ref="sectionList"
						:parentChatId="parentChatId"
						@selectChat="$emit('selectChat', $event)"
						@loadError="$emit('close')"
					/>
				</KeepAlive>
				<component
					v-if="unreadMode"
					v-show="!searchMode"
					:is="listUnreadComponent"
					ref="sectionUnreadList"
					:parentChatId="parentChatId"
					@selectChat="$emit('selectChat', $event)"
					@loadError="$emit('close')"
				/>
			</template>
		</RecentListSlider>
	`
	};

	// @vue/component
	const HeaderLoader = {
		name: 'HeaderLoader',
		template: `
		<div class="bx-im-nested-list-collab-header__loader"></div>
	`
	};

	// @vue/component
	const NavigationLoader = {
		name: 'NavigationLoader',
		template: `
		<div class="bx-im-nested-list-collab__navigation-loader"></div>
	`
	};

	// @vue/component
	const NestedListLoadingState = {
		name: 'NestedListLoadingState',
		components: {
			RecentListSlider: im_v2_component_list_container_elements_listSlider.RecentListSlider,
			HeaderLoader,
			NavigationLoader,
			CardLoader,
			LoadingState: im_v2_component_elements_listLoadingState.ListLoadingState
		},
		props: {
			compactMode: {
				type: Boolean,
				default: false
			}
		},
		emits: ['close'],
		template: `
		<RecentListSlider @close="$emit('close')" :compactMode="compactMode">
			<template #header>
				<HeaderLoader />
			</template>
			<template #subheader>
				<CardLoader />
				<NavigationLoader />
			</template>
			<template #content>
				<LoadingState />
			</template>
		</RecentListSlider>
	`
	};

	exports.CollabListContainer = CollabListContainer;
	exports.CollabNestedListContainer = CollabNestedListContainer;
	exports.NestedListLoadingState = NestedListLoadingState;

})(this.BX.Messenger.v2.Component.List = this.BX.Messenger.v2.Component.List || {}, BX, BX.Vue3, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component, BX.Messenger.v2.Component, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Component.List, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Event, BX.UI.System, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Lib, BX.Messenger.v2.Application, BX.Messenger.v2.Lib, BX.UI.IconSet, BX.Messenger.v2.Css, BX, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Lib, BX.Messenger.v2.Component.EntitySelector, BX.UI.IconSet, BX.UI.System, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.Messenger.v2.Lib, BX.UI, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.Elements);
//# sourceMappingURL=registry.bundle.js.map
