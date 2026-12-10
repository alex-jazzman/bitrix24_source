/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
this.BX.Messenger.v2.Component = this.BX.Messenger.v2.Component || {};
(function (exports, ui_vue3, im_v2_component_list_items_base, im_v2_component_list_items_elements_activeCallList, im_v2_const, im_v2_lib_draft, im_v2_lib_collab, im_v2_lib_recent, im_v2_component_list_items_elements_emptyState, im_v2_provider_service_recent, im_v2_lib_menu, im_v2_component_list_items_elements_createChatStatus, im_v2_lib_createChat, im_v2_lib_notifier, im_v2_application_core, main_core, im_v2_lib_copilot, main_core_events, im_v2_lib_utils) {
	'use strict';

	// Tail loader of the Collabs tab. Both of its consumers - the plain list and the unread one - belong
	// to the folder of the tab, so the folder tail is the normal path here. A run without a folder is the
	// fallback of an unresolved folder: it keeps the plain recent tail of the base class, because a folder
	// request with an empty folder would fetch nothing at all.
	class CollabService extends im_v2_provider_service_recent.BaseRecentService {
		getRestMethodName(firstPage) {
			if (!this.#loadsFolder()) {
				return super.getRestMethodName(firstPage);
			}
			return im_v2_const.RestMethod.imV2FolderRecentTail;
		}
		getQueryParams(firstPage = false) {
			if (!this.#loadsFolder()) {
				return super.getQueryParams(firstPage);
			}
			return {
				folderId: this.getFolderId(),
				limit: this.getItemsPerPage(),
				filter: this.getRequestFilter(firstPage)
			};
		}
		getRecentType() {
			return im_v2_const.RecentType.collab;
		}
		#loadsFolder() {
			return this.getFolderId() !== null;
		}
	}

	class CollabRecentMenu extends im_v2_lib_menu.RecentMenu {
		getMenuItems() {
			return [this.getUnreadMessageItem(), this.getPinMessageItem(), this.getAddToFolderItem(), this.getMuteItem()];
		}
	}

	// @vue/component
	const CollabUnreadList = {
		name: 'CollabUnreadList',
		components: {
			ActiveCallList: im_v2_component_list_items_elements_activeCallList.ActiveCallList,
			BaseRecentList: im_v2_component_list_items_base.BaseRecentList,
			RecentEmptyState: im_v2_component_list_items_elements_emptyState.RecentEmptyState
		},
		props: {
			// The folder of the tab, resolved by the container. Optional here, unlike in the lists that
			// serve a folder and nothing else: the container renders this tab with no folder as well, and
			// then the list keeps the behaviour it had before folders - the plain tail and the row flags.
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
				return this.getCollabUnreadService().getCollection();
			},
			pinnedIds() {
				return im_v2_lib_recent.RecentManager.getPinnedIds(this.collection, this.folderId);
			}
		},
		async created() {
			this.contextMenuManager = ui_vue3.markRaw(new CollabRecentMenu({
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
				await this.getCollabUnreadService().loadFirstPage();
				this.firstPageLoaded = true;
				this.isLoading = false;
			},
			onListScroll(isScrolled) {
				this.listIsScrolled = isScrolled;
			},
			async onLoadNextPage() {
				if (this.isLoadingNextPage || !this.getCollabUnreadService().hasMoreItemsToLoad()) {
					return;
				}
				this.isLoadingNextPage = true;
				await this.getCollabUnreadService().loadNextPage();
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
			getCollabUnreadService() {
				if (!this.service) {
					this.service = new CollabService({
						unreadMode: true,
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
					data-testid="collab-unread-empty-state"
					:title="loc('IM_LIST_COLLAB_UNREAD_EMPTY_STATE_TITLE')"
					:subtitle="loc('IM_LIST_COLLAB_UNREAD_EMPTY_STATE_SUBTITLE')"
				/>
			</template>
		</BaseRecentList>
	`
	};

	// @vue/component
	const CollabList = {
		name: 'CollabList',
		components: {
			ActiveCallList: im_v2_component_list_items_elements_activeCallList.ActiveCallList,
			BaseRecentList: im_v2_component_list_items_base.BaseRecentList,
			RecentEmptyState: im_v2_component_list_items_elements_emptyState.RecentEmptyState
		},
		props: {
			// The folder of the tab, resolved by the container. Optional here, unlike in the lists that
			// serve a folder and nothing else: the container renders this tab with no folder as well, and
			// then the list keeps the behaviour it had before folders - the plain tail and the row flags.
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
			RecentType: () => im_v2_const.RecentType,
			collection() {
				return this.getRecentService().getCollection();
			},
			pinnedIds() {
				return im_v2_lib_recent.RecentManager.getPinnedIds(this.collection, this.folderId);
			},
			emptyStateTitle() {
				return im_v2_lib_collab.CollabManager.getListEmptyStateText();
			},
			emptyStateSubtitle() {
				return im_v2_lib_collab.CollabManager.getListEmptyStateSubtitleText();
			}
		},
		async created() {
			this.contextMenuManager = ui_vue3.markRaw(new CollabRecentMenu({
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
					this.service = new CollabService({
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
				<RecentEmptyState 
					:title="emptyStateTitle"
					:subtitle="emptyStateSubtitle"
					:recentSection="RecentType.collab"
				/>
			</template>
		</BaseRecentList>
	`
	};

	class CollabNestedRecentMenu extends im_v2_lib_menu.RecentMenu {
		getMenuItems() {
			return [this.getUnreadMessageItem(), this.getPinMessageItem(), this.getMuteItem(), this.getHideItem(), this.getLeaveItem()];
		}
	}

	class CollabDefaultService extends im_v2_provider_service_recent.BaseRecentService {
		getRecentType() {
			return im_v2_const.RecentType.collabDefault;
		}
		saveRecentItems(restResult) {
			const {
				collectionItems,
				fixedItems
			} = this.#extractFixedItems(restResult);
			return Promise.all([im_v2_application_core.Core.getStore().dispatch('recent/set', fixedItems), super.saveRecentItems({
				...restResult,
				recentItems: collectionItems
			})]);
		}
		#extractFixedItems(restResult) {
			const {
				recentItems,
				sectionMeta
			} = restResult;
			const fixedChatIds = sectionMeta ? sectionMeta.fixedChatIds : [];
			const collectionItems = [];
			const fixedItems = [];
			recentItems.forEach(item => {
				if (fixedChatIds.includes(item.chatId)) {
					fixedItems.push(item);
					return;
				}
				collectionItems.push(item);
			});
			return {
				collectionItems,
				fixedItems
			};
		}
	}

	class CollabChatService extends im_v2_provider_service_recent.BaseRecentService {
		getRecentType() {
			return im_v2_const.RecentType.collabChat;
		}
	}

	const TitleByTypeHandler = {
		[im_v2_const.RecentType.taskComments]: () => main_core.Loc.getMessage('IM_LIST_COLLAB_V2_EMPTY_TASK_TITLE'),
		[im_v2_const.RecentType.collabChat]: () => main_core.Loc.getMessage('IM_LIST_COLLAB_V2_EMPTY_CHAT_TITLE'),
		[im_v2_const.RecentType.calendar]: () => main_core.Loc.getMessage('IM_LIST_COLLAB_V2_EMPTY_CALENDAR_TITLE'),
		[im_v2_const.RecentType.copilot]: () => main_core.Loc.getMessage('IM_LIST_COLLAB_V2_EMPTY_COPILOT_TITLE', {
			'#COPILOT_NAME#': new im_v2_lib_copilot.CopilotManager().getName()
		})
	};
	const SubtitleByTypeHandler = {
		[im_v2_const.RecentType.taskComments]: () => main_core.Loc.getMessage('IM_LIST_COLLAB_V2_EMPTY_TASK_SUBTITLE'),
		[im_v2_const.RecentType.collabChat]: () => main_core.Loc.getMessage('IM_LIST_COLLAB_V2_EMPTY_CHAT_SUBTITLE'),
		[im_v2_const.RecentType.calendar]: () => main_core.Loc.getMessage('IM_LIST_COLLAB_V2_EMPTY_CALENDAR_SUBTITLE'),
		[im_v2_const.RecentType.copilot]: () => main_core.Loc.getMessage('IM_LIST_COLLAB_V2_EMPTY_COPILOT_SUBTITLE')
	};

	// @vue/component
	const CollabNestedEmptyState = {
		name: 'CollabNestedEmptyState',
		components: {
			RecentEmptyState: im_v2_component_list_items_elements_emptyState.RecentEmptyState
		},
		props: {
			type: {
				type: String,
				required: true
			}
		},
		computed: {
			title() {
				return TitleByTypeHandler[this.type]();
			},
			subtitle() {
				return SubtitleByTypeHandler[this.type]();
			}
		},
		template: `
		<RecentEmptyState :title="title" :subtitle="subtitle" :recentSection="type" />
	`
	};

	const ServiceByRecentType = {
		[im_v2_const.RecentType.collabDefault]: CollabDefaultService,
		[im_v2_const.RecentType.taskComments]: im_v2_provider_service_recent.TaskRecentService,
		[im_v2_const.RecentType.collabChat]: CollabChatService,
		[im_v2_const.RecentType.calendar]: im_v2_provider_service_recent.CalendarRecentService,
		[im_v2_const.RecentType.copilot]: im_v2_provider_service_recent.CopilotRecentV2Service
	};

	// @vue/component
	const BaseCollabNestedList = {
		name: 'BaseCollabNestedList',
		components: {
			ActiveCallList: im_v2_component_list_items_elements_activeCallList.ActiveCallList,
			CollabNestedEmptyState,
			BaseRecentList: im_v2_component_list_items_base.BaseRecentList,
			CreateChatStatus: im_v2_component_list_items_elements_createChatStatus.CreateChatStatus
		},
		props: {
			parentChatId: {
				type: Number,
				required: true
			},
			type: {
				type: String,
				required: true
			},
			creatableChatType: {
				type: String,
				default: ''
			},
			withEmptyState: {
				type: Boolean,
				default: true
			}
		},
		emits: ['selectChat', 'loadError'],
		data() {
			return {
				isLoading: false,
				isLoadingNextPage: false,
				firstPageLoaded: false,
				listIsScrolled: false,
				isCreatingChat: false
			};
		},
		computed: {
			collection() {
				return this.getRecentService().getCollection();
			},
			pinnedIds() {
				return im_v2_lib_recent.RecentManager.getPinnedIds(this.collection);
			},
			showCreationStatus() {
				return this.isCreatingChat && this.creatableChatType;
			}
		},
		async created() {
			this.initCreateChatManager();
			this.contextMenuManager = ui_vue3.markRaw(new CollabNestedRecentMenu({
				emitter: this.getEmitter()
			}));
			await this.loadInitialItems();
			void im_v2_lib_draft.DraftManager.getInstance().initDraftHistory();
		},
		beforeUnmount() {
			this.destroyCreateChatManager();
			this.contextMenuManager.destroy();
		},
		methods: {
			async loadInitialItems() {
				if (this.firstPageLoaded || this.isLoading) {
					return;
				}
				this.isLoading = true;
				await this.getRecentService().loadFirstPage().catch(error => {
					im_v2_lib_notifier.Notifier.chat.handleLoadError(error);
					this.$emit('loadError');
				});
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
					recentItem: item
				};
				this.contextMenuManager.openMenu(context, {
					left: event.pageX,
					top: event.pageY
				});
			},
			onCloseMenu() {
				this.contextMenuManager.close();
			},
			initCreateChatManager() {
				if (im_v2_lib_createChat.CreateChatManager.getInstance().isCreating()) {
					this.isCreatingChat = true;
				}
				this.onCreationStatusChange = event => {
					this.isCreatingChat = event.getData();
				};
				im_v2_lib_createChat.CreateChatManager.getInstance().subscribe(im_v2_lib_createChat.CreateChatManager.events.creationStatusChange, this.onCreationStatusChange);
			},
			destroyCreateChatManager() {
				im_v2_lib_createChat.CreateChatManager.getInstance().unsubscribe(im_v2_lib_createChat.CreateChatManager.events.creationStatusChange, this.onCreationStatusChange);
				const isOwnChatTypeCreation = im_v2_lib_createChat.CreateChatManager.getInstance().getChatType() === this.creatableChatType;
				if (this.isCreatingChat && isOwnChatTypeCreation) {
					im_v2_lib_createChat.CreateChatManager.getInstance().setCreationStatus(false);
				}
			},
			getRecentService() {
				if (!this.service) {
					const ServiceClass = ServiceByRecentType[this.type];
					this.service = new ServiceClass({
						parentChatId: this.parentChatId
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
				<ActiveCallList
					:listIsScrolled="listIsScrolled"
					:parentChatId="parentChatId"
					@onCallClick="onCallClick"
				/>
			</template>
			<template #before-list>
				<slot name="fixed-chats"></slot>
				<CreateChatStatus v-if="showCreationStatus" :allowedTypes="[creatableChatType]" />
			</template>
			<template #empty-state>
				<CollabNestedEmptyState v-if="withEmptyState" :type="type" />
			</template>
		</BaseRecentList>
	`
	};

	// @vue/component
	const CollabNestedTaskList = {
		name: 'CollabNestedTaskList',
		components: {
			BaseCollabNestedList
		},
		props: {
			parentChatId: {
				type: Number,
				required: true
			}
		},
		computed: {
			RecentType: () => im_v2_const.RecentType
		},
		template: `
		<BaseCollabNestedList :type="RecentType.taskComments" :parentChatId="parentChatId" />
	`
	};

	class FixedParentRecentMenu extends im_v2_lib_menu.RecentMenu {
		getMenuItems() {
			return [this.getUnreadMessageItem(), this.getMuteItem()];
		}
		hasCounter() {
			const {
				chatId
			} = this.store.getters['chats/get'](this.context.dialogId, true);
			const chatCounter = this.store.getters['counters/getCounterByChatId'](chatId);
			const isChatMarkedUnread = this.store.getters['counters/getUnreadStatus'](chatId);
			return isChatMarkedUnread || chatCounter > 0;
		}
	}

	// @vue/component
	const FixedParentItem = {
		name: 'FixedParentItem',
		components: {
			FixedItemContainer: im_v2_component_list_items_base.FixedItemContainer,
			BaseRecentItem: im_v2_component_list_items_base.BaseRecentItem
		},
		props: {
			parentChatId: {
				type: Number,
				required: true
			}
		},
		computed: {
			parentDialogId() {
				return im_v2_lib_utils.Utils.dialog.buildChatDialogId(this.parentChatId);
			},
			parentRecentItem() {
				return this.$store.getters['recent/get'](this.parentDialogId);
			}
		},
		created() {
			this.contextMenuManager = ui_vue3.markRaw(new FixedParentRecentMenu({
				emitter: this.getEmitter()
			}));
		},
		beforeUnmount() {
			this.contextMenuManager.destroy();
		},
		methods: {
			onRightClick(event) {
				event.preventDefault();
				const context = {
					dialogId: this.parentRecentItem.dialogId,
					recentItem: this.parentRecentItem
				};
				this.contextMenuManager.openMenu(context, {
					left: event.pageX,
					top: event.pageY
				});
			},
			// The row of the project chat is pinned here precisely because it is not in the collection of
			// the section, so the list-wide row keydown handler finds no item for it and drops the
			// keystroke. This row answers for its own keyboard, the way the create-chat draft row does.
			handleActivationKeydown(event) {
				// Only the row itself reacts; keydowns bubbling up from nested content stay with them.
				if (event.target !== event.currentTarget) {
					return;
				}
				if (im_v2_lib_utils.Utils.key.isCombination(event, im_v2_const.HotkeyCombination.list.contextMenu)) {
					// The same menu as a right click, anchored to the focused row instead of cursor
					// coordinates; preventDefault stops the browser's native menu.
					event.preventDefault();
					this.contextMenuManager.openMenuFromKeyboard({
						dialogId: this.parentRecentItem.dialogId,
						recentItem: this.parentRecentItem
					}, event.currentTarget);
					return;
				}
				if (event.key === 'Enter' || event.key === ' ') {
					// Synthesize the native click the mouse path uses: the list binds @click, which falls
					// through to the root of this component, so keyboard and mouse share one handler.
					event.preventDefault();
					event.currentTarget.click();
				}
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			}
		},
		template: `
		<FixedItemContainer  class="bx-im-collab-nested-list__fixed-items_container">
			<!-- The parent chat row stands outside the pinned and general blocks, so it is never
			a pinned row: it carries no pin status either. -->
			<BaseRecentItem
				:item="parentRecentItem"
				:isPinned="false"
				:withPinStatus="false"
				:withChildrenCounter="false"
				:forceOwnMessage="true"
				@click.right="onRightClick"
				@keydown="handleActivationKeydown"
			/>
		</FixedItemContainer>
	`
	};

	// @vue/component
	const CollabNestedDefaultList = {
		name: 'CollabNestedDefaultList',
		components: {
			BaseCollabNestedList,
			FixedParentItem
		},
		props: {
			parentChatId: {
				type: Number,
				required: true
			}
		},
		emits: ['selectChat'],
		computed: {
			RecentType: () => im_v2_const.RecentType,
			CreatableChatType: () => im_v2_lib_createChat.CreatableChatType,
			layout() {
				return this.$store.getters['application/getLayout'];
			},
			parentDialogId() {
				return im_v2_lib_utils.Utils.dialog.buildChatDialogId(this.parentChatId);
			}
		},
		mounted() {
			if (this.shouldSelectParentChat()) {
				this.selectParentChat();
			}
			main_core_events.EventEmitter.emit(im_v2_const.EventType.collab.onFirstOpen, {
				parentChatId: this.parentChatId
			});
		},
		methods: {
			selectParentChat() {
				this.$emit('selectChat', this.parentDialogId);
			},
			shouldSelectParentChat() {
				const currentDialogId = this.layout.entityId;
				if (!currentDialogId) {
					return true;
				}

				// A chat the client has not loaded yet is not this list's to replace.
				const currentChat = this.$store.getters['chats/get'](currentDialogId);
				return currentChat ? currentChat.parentChatId !== this.parentChatId : false;
			},
			onParentItemClick() {
				this.selectParentChat();
			}
		},
		template: `
		<BaseCollabNestedList
			:type="RecentType.collabDefault"
			:parentChatId="parentChatId"
			:creatableChatType="CreatableChatType.collabChat"
			:withEmptyState="false"
			@selectChat="$emit('selectChat', $event)"
		>
			<template #fixed-chats>
				<FixedParentItem :parentChatId="parentChatId" @click="onParentItemClick" />
			</template>
		</BaseCollabNestedList>
	`
	};

	// @vue/component
	const CollabNestedCalendarList = {
		name: 'CollabNestedCalendarList',
		components: {
			BaseCollabNestedList
		},
		props: {
			parentChatId: {
				type: Number,
				required: true
			}
		},
		computed: {
			RecentType: () => im_v2_const.RecentType
		},
		template: `
		<BaseCollabNestedList :type="RecentType.calendar" :parentChatId="parentChatId" />
	`
	};

	// @vue/component
	const CollabNestedChatList = {
		name: 'CollabNestedChatList',
		components: {
			BaseCollabNestedList
		},
		props: {
			parentChatId: {
				type: Number,
				required: true
			}
		},
		computed: {
			RecentType: () => im_v2_const.RecentType,
			CreatableChatType: () => im_v2_lib_createChat.CreatableChatType
		},
		template: `
		<BaseCollabNestedList
			:type="RecentType.collabChat"
			:parentChatId="parentChatId"
			:creatableChatType="CreatableChatType.collabChat"
		/>
	`
	};

	// @vue/component
	const CollabNestedCopilotList = {
		name: 'CollabNestedCopilotList',
		components: {
			BaseCollabNestedList
		},
		props: {
			parentChatId: {
				type: Number,
				required: true
			}
		},
		computed: {
			RecentType: () => im_v2_const.RecentType
		},
		template: `
		<BaseCollabNestedList :type="RecentType.copilot" :parentChatId="parentChatId" />
	`
	};

	// @vue/component
	const BaseCollabNestedUnreadList = {
		name: 'BaseCollabNestedUnreadList',
		components: {
			ActiveCallList: im_v2_component_list_items_elements_activeCallList.ActiveCallList,
			BaseRecentList: im_v2_component_list_items_base.BaseRecentList,
			RecentEmptyState: im_v2_component_list_items_elements_emptyState.RecentEmptyState
		},
		props: {
			parentChatId: {
				type: Number,
				required: true
			},
			type: {
				type: String,
				required: true
			},
			withEmptyState: {
				type: Boolean,
				default: true
			}
		},
		emits: ['selectChat', 'loadError'],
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
				return this.getUnreadRecentService().getCollection();
			},
			pinnedIds() {
				return im_v2_lib_recent.RecentManager.getPinnedIds(this.collection);
			}
		},
		async created() {
			this.contextMenuManager = ui_vue3.markRaw(new CollabNestedRecentMenu({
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
				await this.getUnreadRecentService().loadFirstPage().catch(error => {
					im_v2_lib_notifier.Notifier.chat.handleLoadError(error);
					this.$emit('loadError');
				});
				this.firstPageLoaded = true;
				this.isLoading = false;
			},
			onListScroll(isScrolled) {
				this.listIsScrolled = isScrolled;
			},
			async onLoadNextPage() {
				if (this.isLoadingNextPage || !this.getUnreadRecentService().hasMoreItemsToLoad()) {
					return;
				}
				this.isLoadingNextPage = true;
				await this.getUnreadRecentService().loadNextPage();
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
					recentItem: item
				};
				this.contextMenuManager.openMenu(context, {
					left: event.pageX,
					top: event.pageY
				});
			},
			onCloseMenu() {
				this.contextMenuManager.close();
			},
			getUnreadRecentService() {
				if (!this.service) {
					const ServiceClass = ServiceByRecentType[this.type];
					this.service = new ServiceClass({
						unreadMode: true,
						parentChatId: this.parentChatId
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
				<ActiveCallList
					:listIsScrolled="listIsScrolled"
					:parentChatId="parentChatId"
					@onCallClick="onCallClick"
				/>
			</template>
			<template #before-list>
				<slot name="fixed-chats"></slot>
			</template>
			<template #empty-state>
				<RecentEmptyState 
					v-if="withEmptyState" 
					:title="loc('IM_LIST_COLLAB_UNREAD_EMPTY_STATE_TITLE')"
					:subtitle="loc('IM_LIST_COLLAB_UNREAD_EMPTY_STATE_SUBTITLE')"
				/>
			</template>
		</BaseRecentList>
	`
	};

	// @vue/component
	const CollabNestedTaskUnreadList = {
		name: 'CollabNestedTaskUnreadList',
		components: {
			BaseCollabNestedUnreadList
		},
		props: {
			parentChatId: {
				type: Number,
				required: true
			}
		},
		computed: {
			RecentType: () => im_v2_const.RecentType
		},
		template: `
		<BaseCollabNestedUnreadList :type="RecentType.taskComments" :parentChatId="parentChatId" />
	`
	};

	// @vue/component
	const CollabNestedDefaultUnreadList = {
		name: 'CollabNestedDefaultUnreadList',
		components: {
			BaseCollabNestedUnreadList,
			FixedParentItem
		},
		props: {
			parentChatId: {
				type: Number,
				required: true
			}
		},
		emits: ['selectChat'],
		computed: {
			RecentType: () => im_v2_const.RecentType,
			parentDialogId() {
				return im_v2_lib_utils.Utils.dialog.buildChatDialogId(this.parentChatId);
			}
		},
		methods: {
			onParentItemClick() {
				this.$emit('selectChat', this.parentDialogId);
			}
		},
		template: `
		<BaseCollabNestedUnreadList 
			:type="RecentType.collabDefault" 
			:parentChatId="parentChatId"
			:withEmptyState="false"
			@selectChat="$emit('selectChat', $event)"
		>
			<template #fixed-chats>
				<FixedParentItem :parentChatId="parentChatId" @click="onParentItemClick" />
			</template>
		</BaseCollabNestedUnreadList>
	`
	};

	// @vue/component
	const CollabNestedCalendarUnreadList = {
		name: 'CollabNestedCalendarUnreadList',
		components: {
			BaseCollabNestedUnreadList
		},
		props: {
			parentChatId: {
				type: Number,
				required: true
			}
		},
		computed: {
			RecentType: () => im_v2_const.RecentType
		},
		template: `
		<BaseCollabNestedUnreadList :type="RecentType.calendar" :parentChatId="parentChatId" />
	`
	};

	// @vue/component
	const CollabNestedChatUnreadList = {
		name: 'CollabNestedChatUnreadList',
		components: {
			BaseCollabNestedUnreadList
		},
		props: {
			parentChatId: {
				type: Number,
				required: true
			}
		},
		computed: {
			RecentType: () => im_v2_const.RecentType
		},
		template: `
		<BaseCollabNestedUnreadList :type="RecentType.collabChat" :parentChatId="parentChatId" />
	`
	};

	// @vue/component
	const CollabNestedCopilotUnreadList = {
		name: 'CollabNestedCopilotUnreadList',
		components: {
			BaseCollabNestedUnreadList
		},
		props: {
			parentChatId: {
				type: Number,
				required: true
			}
		},
		computed: {
			RecentType: () => im_v2_const.RecentType
		},
		template: `
		<BaseCollabNestedUnreadList :type="RecentType.copilot" :parentChatId="parentChatId" />
	`
	};

	exports.CollabList = CollabList;
	exports.CollabNestedCalendarList = CollabNestedCalendarList;
	exports.CollabNestedCalendarUnreadList = CollabNestedCalendarUnreadList;
	exports.CollabNestedChatList = CollabNestedChatList;
	exports.CollabNestedChatUnreadList = CollabNestedChatUnreadList;
	exports.CollabNestedCopilotList = CollabNestedCopilotList;
	exports.CollabNestedCopilotUnreadList = CollabNestedCopilotUnreadList;
	exports.CollabNestedDefaultList = CollabNestedDefaultList;
	exports.CollabNestedDefaultUnreadList = CollabNestedDefaultUnreadList;
	exports.CollabNestedTaskList = CollabNestedTaskList;
	exports.CollabNestedTaskUnreadList = CollabNestedTaskUnreadList;
	exports.CollabUnreadList = CollabUnreadList;

})(this.BX.Messenger.v2.Component.List = this.BX.Messenger.v2.Component.List || {}, BX.Vue3, BX.Messenger.v2.Component.List, BX.Messenger.v2.Component.List, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Component.List, BX.Messenger.v2.Service, BX.Messenger.v2.Lib, BX.Messenger.v2.Component.List, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Application, BX, BX.Messenger.v2.Lib, BX.Event, BX.Messenger.v2.Lib);
//# sourceMappingURL=registry.bundle.js.map
