/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core, ui_a11y, ui_system_typography_vue, ui_vue3, ui_vue3_components_button, im_v2_component_search, im_v2_const, im_v2_lib_feature, im_v2_lib_utils, im_v2_provider_service_messageSearch, im_public, im_v2_lib_layout, im_v2_lib_logger, im_v2_lib_notifier, ui_vue3_components_avatar, im_v2_component_elements_avatar, im_v2_lib_dateFormatter, ui_system_skeleton_vue, ui_system_menu_vue) {
	'use strict';

	const CHATS_NAV_INDEX_BASE = 0;
	const COLLAPSED_CHATS_LIMIT = 5;
	const CHATS_GROUP_ID = 'chats';
	const MESSAGES_GROUP_ID = 'messages';
	const MESSAGE_PORTION_SIZE = 20;
	const MessageSearchSortType = {
		relevance: 'relevance',
		date: 'date'
	};

	const PORTION_PHRASE_CODE = 'IM_SEARCH_RESULTS_MESSAGES_PORTION_ARIA';
	function announcePortion(count) {
		const message = main_core.Loc.getMessagePlural(PORTION_PHRASE_CODE, count, {
			'#COUNT#': String(count)
		});
		ui_a11y.LiveAnnouncer.announce(message ?? '', 'polite');
	}

	const SERVER_MIN_QUERY_SIZE = 3;
	const getMessageSearchMinSize = () => {
		return SERVER_MIN_QUERY_SIZE;
	};

	const mergeMessageItems = (seenIds, incoming) => {
		return incoming.filter(item => {
			if (seenIds.has(item.messageId)) {
				return false;
			}
			seenIds.add(item.messageId);
			return true;
		});
	};

	const openMessageItem = async (item, openLayout = null) => {
		const {
			chat,
			parent,
			dialogId,
			messageId
		} = item;
		try {
			if (chat.type === im_v2_const.ChatType.comment && parent) {
				await im_public.Messenger.openChannelComments(parent.dialogId, parent.postId, messageId, openLayout);
				return;
			}
			if (chat.type === im_v2_const.ChatType.lines) {
				await im_public.Messenger.openLines(dialogId, messageId);
				return;
			}
			if (openLayout) {
				await im_v2_lib_layout.LayoutManager.getInstance().setLayout({
					...openLayout,
					entityId: dialogId,
					contextId: messageId
				});
				return;
			}
			if (chat.type === im_v2_const.ChatType.taskComments) {
				await im_public.Messenger.openTaskComments(dialogId, messageId);
				return;
			}
			await im_public.Messenger.openChat(dialogId, messageId);
		} catch (error) {
			im_v2_lib_logger.Logger.error('SearchResults: opening the chat of a found message failed', error);
			im_v2_lib_notifier.Notifier.onDefaultError();
		}
	};

	function getQueryLength(query) {
		return [...query].length;
	}

	const DIRECT_CHAT_WIRE_TYPE = 'private';
	const CHAT_AVATAR_SIZE = 18;
	const MessageItem = ui_vue3.defineComponent({
		name: 'MessageItem',
		components: {
			MessageAvatar: im_v2_component_elements_avatar.MessageAvatar,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			TextMd: ui_system_typography_vue.TextMd,
			TextXs: ui_system_typography_vue.TextXs,
			UiAvatar: ui_vue3_components_avatar.Avatar
		},
		props: {
			item: {
				type: Object,
				required: true
			},
			navIndex: {
				type: Number,
				default: null
			},
			active: {
				type: Boolean,
				default: false
			}
		},
		emits: ['openItem'],
		setup() {
			return {
				AvatarSize: im_v2_component_elements_avatar.AvatarSize
			};
		},
		computed: {
			chatType() {
				return this.item.chat.type === DIRECT_CHAT_WIRE_TYPE ? im_v2_const.ChatType.user : this.item.chat.type;
			},
			isChatVisible() {
				return this.chatType !== im_v2_const.ChatType.user && main_core.Type.isStringFilled(this.item.chat.title);
			},
			chatTypeSubtitle() {
				return im_v2_component_search.getChatTypeSubtitle(this.chatType);
			},
			chatAvatarOptions() {
				return {
					size: CHAT_AVATAR_SIZE,
					title: this.item.chat.title ?? ''
				};
			},
			formattedDate() {
				return im_v2_lib_dateFormatter.DateFormatter.formatByTemplate(im_v2_lib_utils.Utils.date.cast(this.item.date), im_v2_lib_dateFormatter.DateTemplate.recent);
			}
		},
		methods: {
			onClick() {
				this.$emit('openItem', this.item);
			}
		},
		template: `
		<div
			class="bx-im-search-results-message-item"
			:class="{ '--keyboard-active': active }"
			:data-id="item.messageId"
			:data-testid="'im-search-message-item-' + item.messageId"
			:data-nav-index="navIndex"
			@click="onClick"
		>
			<MessageAvatar
				aria-hidden="true"
				:messageId="item.messageId"
				:contextDialogId="item.dialogId"
				:authorId="item.author.id"
				:size="AvatarSize.XL"
			/>
			<div class="bx-im-search-results-message-item__body">
				<TextMd className="bx-im-search-results-message-item__author" wrap="truncate">
					{{ item.author.name }}
				</TextMd>
				<div v-if="isChatVisible" class="bx-im-search-results-message-item__chat">
					<UiAvatar
						aria-hidden="true"
						class="bx-im-search-results-message-item__chat-avatar"
						:options="chatAvatarOptions"
					/>
					<TextXs className="bx-im-search-results-message-item__chat-title" wrap="truncate">
						{{ item.chat.title }}
					</TextXs>
					<Text2Xs
						v-if="chatTypeSubtitle"
						className="bx-im-search-results-message-item__chat-type"
					>· {{ chatTypeSubtitle }}</Text2Xs>
				</div>
				<TextXs className="bx-im-search-results-message-item__snippet">
					<span
						v-for="(segment, index) in item.snippet"
						:key="index"
						class="bx-im-search-results-message-item__snippet-segment"
						:class="{ '--highlighted': segment.highlighted }"
					>{{ segment.text }}</span>
				</TextXs>
			</div>
			<Text2Xs className="bx-im-search-results-message-item__date">{{ formattedDate }}</Text2Xs>
		</div>
	`
	});

	const AVATAR_SIZE = 48;
	const LINE_HEIGHT = 10;
	const MessageSkeleton = ui_vue3.defineComponent({
		name: 'MessageSkeleton',
		components: {
			BCircle: ui_system_skeleton_vue.BCircle,
			BLine: ui_system_skeleton_vue.BLine
		},
		setup() {
			return {
				AVATAR_SIZE,
				LINE_HEIGHT
			};
		},
		template: `
		<div class="bx-im-search-results-message-skeleton" data-testid="im-search-results-message-skeleton">
			<BCircle class="bx-im-search-results-message-skeleton__avatar" :size="AVATAR_SIZE"/>
			<div class="bx-im-search-results-message-skeleton__lines">
				<div class="bx-im-search-results-message-skeleton__line --author">
					<BLine :height="LINE_HEIGHT"/>
				</div>
				<div class="bx-im-search-results-message-skeleton__line --chat">
					<BLine :height="LINE_HEIGHT"/>
				</div>
				<div class="bx-im-search-results-message-skeleton__line --snippet">
					<BLine :height="LINE_HEIGHT"/>
				</div>
			</div>
		</div>
	`
	});

	const BLOCK_ERROR = 'ERR_009';
	const VALIDATION_ERROR_CODES = new Set(['SEARCH_QUERY_TOO_SHORT', 'SEARCH_QUERY_TOO_LONG', 'SEARCH_WRONG_SORT']);
	const FIRST_PORTION_SKELETON_ROWS = 3;
	const NEXT_PORTION_SKELETON_ROWS = 1;
	const toBlockError = errors => {
		const code = main_core.Type.isArrayFilled(errors) ? String(errors[0].code) : '';
		return VALIDATION_ERROR_CODES.has(code) ? null : BLOCK_ERROR;
	};
	const MessageBlock = ui_vue3.defineComponent({
		name: 'MessageBlock',
		components: {
			MessageItem,
			MessageSkeleton
		},
		props: {
			query: {
				type: String,
				required: true
			},
			sort: {
				type: String,
				default: MessageSearchSortType.relevance
			},
			navIndexBase: {
				type: Number,
				default: 0
			},
			activeNavIndex: {
				type: Number,
				default: null
			},
			isCursorVisible: {
				type: Boolean,
				default: false
			},
			searchAreaId: {
				type: String,
				default: null
			},
			groupTitleId: {
				type: String,
				default: null
			},
			openLayout: {
				type: Object,
				default: null
			}
		},
		emits: ['resultCount', 'navigationOrder', 'errorCode'],
		setup() {
			return {
				service: new im_v2_provider_service_messageSearch.MessageSearchService(),
				seenIds: new Set(),
				requestToken: {
					query: '',
					sort: MessageSearchSortType.relevance,
					seq: 0
				},
				runDebouncedSearch: null
			};
		},
		data() {
			return {
				items: [],
				nextOffset: 0,
				lastOffset: 0,
				hasNextPage: false,
				isAnswered: false,
				isLoading: false,
				isLoadingMore: false,
				error: null
			};
		},
		computed: {
			isVisible() {
				return this.error !== null || this.items.length > 0 || !this.isAnswered;
			},
			skeletonRowCount() {
				if (this.isLoading) {
					return FIRST_PORTION_SKELETON_ROWS;
				}
				return this.isLoadingMore && this.error === null ? NEXT_PORTION_SKELETON_ROWS : 0;
			},
			withAriaNavigation() {
				return main_core.Type.isStringFilled(this.searchAreaId);
			},
			groupId() {
				return this.withAriaNavigation ? im_v2_component_search.getSearchGroupId(this.searchAreaId, MESSAGES_GROUP_ID) : null;
			},
			navigationOrder() {
				return this.items.map(item => ({
					section: im_v2_component_search.NavigationSection.message,
					dialogId: String(item.messageId)
				}));
			}
		},
		watch: {
			query() {
				this.startSearch();
			},
			sort() {
				this.startSearch();
			},
			navigationOrder(order) {
				this.$emit('navigationOrder', order);
			},
			error(error) {
				this.$emit('errorCode', error);
			}
		},
		created() {
			this.runDebouncedSearch = main_core.Runtime.debounce(this.loadFirstPortion, im_v2_component_search.SEARCH_DEBOUNCE_MS, this);
			this.$emit('navigationOrder', this.navigationOrder);
			this.startSearch();
		},
		beforeUnmount() {
			this.requestToken = {
				...this.requestToken,
				seq: this.requestToken.seq + 1
			};
			this.runDebouncedSearch = null;
		},
		methods: {
			onOpenItem(item) {
				void openMessageItem(item, this.openLayout);
			},
			openItemByNavIndex(navIndex) {
				const item = this.items[navIndex - this.navIndexBase];
				if (item) {
					this.onOpenItem(item);
				}
			},
			isItemActive(itemIndex) {
				return this.isCursorVisible && this.getNavIndex(itemIndex) === this.activeNavIndex;
			},
			getNavIndex(itemIndex) {
				return this.navIndexBase + itemIndex;
			},
			getOptionId(item, itemIndex) {
				if (!this.withAriaNavigation) {
					return null;
				}
				return im_v2_component_search.getSearchOptionId(this.searchAreaId, this.getNavIndex(itemIndex), String(item.messageId));
			},
			loadNextPage() {
				if (this.isLoading || this.isLoadingMore || !this.hasNextPage || this.error !== null) {
					return;
				}
				this.isLoadingMore = true;
				void this.fetchPortion(this.requestToken, this.nextOffset);
			},
			retry() {
				if (this.error === null) {
					return;
				}
				this.error = null;
				if (this.lastOffset === 0) {
					this.isLoading = true;
				} else {
					this.isLoadingMore = true;
				}
				void this.fetchPortion(this.requestToken, this.lastOffset);
			},
			startSearch() {
				this.requestToken = {
					query: this.query,
					sort: this.sort,
					seq: this.requestToken.seq + 1
				};
				this.seenIds = new Set();
				this.items = [];
				this.nextOffset = 0;
				this.lastOffset = 0;
				this.hasNextPage = false;
				this.isAnswered = false;
				this.error = null;
				this.isLoadingMore = false;
				this.$emit('resultCount', null);
				if (getQueryLength(this.query) < getMessageSearchMinSize()) {
					this.isLoading = false;
					return;
				}
				this.isLoading = true;
				this.runDebouncedSearch?.(this.requestToken);
			},
			loadFirstPortion(token) {
				void this.fetchPortion(token, 0);
			},
			async fetchPortion(token, offset) {
				if (this.isStale(token)) {
					return;
				}
				this.lastOffset = offset;
				try {
					const portion = await this.service.search({
						query: token.query,
						sort: token.sort,
						offset,
						limit: MESSAGE_PORTION_SIZE
					});
					if (this.isStale(token)) {
						return;
					}
					await this.service.addUsersToModel(portion.users);
					if (this.isStale(token)) {
						return;
					}
					const arrivedItems = mergeMessageItems(this.seenIds, portion.messages);
					this.items = [...this.items, ...arrivedItems];
					this.nextOffset = portion.nextOffset;
					this.hasNextPage = portion.hasNextPage && portion.nextOffset > offset;
					this.isAnswered = true;
					this.stopLoaders();
					this.$emit('resultCount', this.items.length);
					if (offset > 0) {
						announcePortion(arrivedItems.length);
					}
				} catch (errors) {
					if (this.isStale(token)) {
						return;
					}
					this.error = toBlockError(errors);
					if (this.error === null) {
						this.hasNextPage = false;
						this.isAnswered = true;
						this.$emit('resultCount', this.items.length);
					}
					this.stopLoaders();
				}
			},
			stopLoaders() {
				this.isLoading = false;
				this.isLoadingMore = false;
			},
			isStale(token) {
				return token.seq !== this.requestToken.seq;
			}
		},
		template: `
		<div
			v-if="isVisible"
			class="bx-im-search-results__block --messages"
			:id="groupId"
			:role="withAriaNavigation ? 'group' : null"
			:aria-labelledby="groupTitleId"
			data-testid="im-search-results-message-block"
		>
			<div class="bx-im-search-results-message-block__list">
				<MessageItem
					v-for="(item, index) in items"
					:key="item.messageId"
					:item="item"
					:navIndex="getNavIndex(index)"
					:active="isItemActive(index)"
					:id="getOptionId(item, index)"
					:role="withAriaNavigation ? 'option' : null"
					:aria-selected="withAriaNavigation ? isItemActive(index) : null"
					@openItem="onOpenItem"
				/>
				<MessageSkeleton v-for="row in skeletonRowCount" :key="row"/>
			</div>
		</div>
	`
	});

	const ILLUSTRATION_SIZE = 128;
	const ILLUSTRATION_EXTENSION = 'ui.system.illustration.vue';
	const MessageError = ui_vue3.defineComponent({
		name: 'MessageError',
		components: {
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			TextXs: ui_system_typography_vue.TextXs,
			UiButton: ui_vue3_components_button.Button
		},
		emits: ['retry'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				ILLUSTRATION_SIZE
			};
		},
		data() {
			return {
				illustration: null,
				illustrationName: ''
			};
		},
		created() {
			void this.loadIllustration();
		},
		methods: {
			async loadIllustration() {
				const illustration = await main_core.Runtime.loadExtension(ILLUSTRATION_EXTENSION).then(exports => exports)
				.catch(() => null);
				if (illustration === null) {
					return;
				}
				this.illustration = ui_vue3.markRaw(illustration.Illustration);
				this.illustrationName = illustration.IllustrationName.REFRESH_ISSUE;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-search-results-message-error" data-testid="im-search-results-message-error">
			<component
				:is="illustration"
				v-if="illustration"
				:name="illustrationName"
				:size="ILLUSTRATION_SIZE"
			/>
			<div class="bx-im-search-results-message-error__texts">
				<HeadlineXs align="center" className="bx-im-search-results-message-error__title">
					{{ loc('IM_SEARCH_RESULTS_ERROR_TITLE') }}
				</HeadlineXs>
				<TextXs align="center" className="bx-im-search-results-message-error__subtitle">
					{{ loc('IM_SEARCH_RESULTS_ERROR_SUBTITLE') }}
				</TextXs>
			</div>
			<UiButton
				:text="loc('IM_SEARCH_RESULTS_ERROR_RETRY')"
				:size="ButtonSize.MEDIUM"
				:style="AirButtonStyle.FILLED"
				:dataset="{ testid: 'im-search-results-message-retry' }"
				@click="$emit('retry')"
			/>
		</div>
	`
	});

	const SortPhrase = {
		[MessageSearchSortType.relevance]: 'IM_SEARCH_RESULTS_SORT_RELEVANCE',
		[MessageSearchSortType.date]: 'IM_SEARCH_RESULTS_SORT_DATE'
	};
	const SortSwitcher = ui_vue3.defineComponent({
		name: 'SortSwitcher',
		components: {
			BMenu: ui_system_menu_vue.BMenu,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			sort: {
				type: String,
				required: true
			},
			groupTitleId: {
				type: String,
				default: null
			}
		},
		emits: ['update:sort'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				menuOptions: null
			};
		},
		data() {
			return {
				isMenuShown: false,
				triggerId: `im-search-results-sort-trigger-${main_core.Text.getRandom(8).toLowerCase()}`
			};
		},
		computed: {
			triggerText() {
				return this.loc(SortPhrase[this.sort]);
			}
		},
		mounted() {
			void this.$nextTick(() => this.markTriggerAsMenuButton());
		},
		methods: {
			getTriggerButton() {
				const wrapper = this.$refs.trigger;
				return wrapper?.querySelector('button') ?? wrapper;
			},
			markTriggerAsMenuButton() {
				const button = this.getTriggerButton();
				if (!button) {
					return;
				}
				button.setAttribute('aria-haspopup', 'menu');
				button.setAttribute('aria-expanded', 'false');
				if (this.groupTitleId !== null) {
					button.setAttribute('aria-labelledby', `${this.groupTitleId} ${this.triggerId}`);
				}
			},
			onTriggerClick() {
				this.menuOptions = this.buildMenuOptions();
				this.isMenuShown = true;
			},
			buildMenuOptions() {
				return {
					bindElement: this.getTriggerButton(),
					className: im_v2_component_search.SEARCH_OWN_POPUP_CLASS,
					items: Object.values(MessageSearchSortType).map(sort => {
						return {
							title: this.loc(SortPhrase[sort]),
							isSelected: sort === this.sort,
							dataset: {
								testid: `im-search-results-sort-${sort}`
							},
							onClick: () => {
								this.$emit('update:sort', sort);
							}
						};
					})
				};
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div ref="trigger" class="bx-im-search-results-sort-switcher">
			<UiButton
				:id="triggerId"
				:text="triggerText"
				:size="ButtonSize.EXTRA_SMALL"
				:style="AirButtonStyle.PLAIN_ACCENT"
				:dataset="{ testid: 'im-search-results-sort-trigger' }"
				dropdown
				@click="onTriggerClick"
			/>
			<BMenu v-if="isMenuShown" :options="menuOptions" @close="isMenuShown = false"/>
		</div>
	`
	});

	const SearchResults = ui_vue3.defineComponent({
		name: 'SearchResults',
		components: {
			BaseEmptyState: im_v2_component_search.BaseEmptyState,
			MessageBlock,
			MessageError,
			RecentSearch: im_v2_component_search.RecentSearch,
			SortSwitcher,
			TextSm: ui_system_typography_vue.TextSm,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			query: {
				type: String,
				default: ''
			},
			searchMode: {
				type: Boolean,
				required: true
			},
			showUsersCarousel: {
				type: Boolean,
				default: true
			},
			withKeyboardNavigation: {
				type: Boolean,
				default: false
			},
			searchAreaId: {
				type: String,
				default: null
			},
			recentSectionType: {
				type: String,
				default: im_v2_const.RecentType.default
			},
			parentChatId: {
				type: Number,
				default: 0
			},
			additionalSearchParams: {
				type: Object,
				default: () => ({})
			},
			openLayout: {
				type: Object,
				default: null
			},
			folderId: {
				type: Number,
				default: null
			}
		},
		emits: ['loading', 'openItem', 'closeSearch'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				navigationCursor: null,
				lastPublishedActiveDescendantId: null,
				isSubscribedToKeyChannel: false,
				messageAreaFrameId: null,
				scrollFrameId: null,
				lastScrollTop: 0
			};
		},
		data() {
			return {
				chatResultCount: null,
				messageResultCount: null,
				isChatsExpanded: false,
				messageSort: MessageSearchSortType.relevance,
				messageError: null,
				chatsOrder: [],
				messagesOrder: [],
				activeNavIndex: null,
				isCursorVisible: false
			};
		},
		computed: {
			isMessageSearchAvailable() {
				return im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.messageSearchAvailable);
			},
			preparedQuery() {
				return this.query.trim();
			},
			isCompositeMode() {
				return this.isMessageSearchAvailable && this.searchMode && this.preparedQuery.length > 0;
			},
			isChatsBlockVisible() {
				return !this.isCompositeMode || this.chatResultCount !== 0;
			},
			isChatsHeaderVisible() {
				return this.isCompositeMode && this.isChatsBlockVisible;
			},
			isShowMoreVisible() {
				const foundChats = this.chatResultCount ?? 0;
				return this.isChatsHeaderVisible && !this.isChatsExpanded && foundChats > COLLAPSED_CHATS_LIMIT;
			},
			isMessagesBlockVisible() {
				return this.isCompositeMode && getQueryLength(this.preparedQuery) >= getMessageSearchMinSize();
			},
			isMessagesHeaderVisible() {
				return this.isMessagesBlockVisible && this.messageResultCount !== 0;
			},
			isEmptyStateVisible() {
				return this.isCompositeMode && this.chatResultCount === 0 && (!this.isMessagesBlockVisible || this.messageResultCount === 0);
			},
			visibleItemsLimit() {
				return this.isCompositeMode && !this.isChatsExpanded ? COLLAPSED_CHATS_LIMIT : null;
			},
			isTransparentMode() {
				return !this.isCompositeMode;
			},
			chatsGroupTitleId() {
				if (!this.isChatsHeaderVisible || !main_core.Type.isStringFilled(this.searchAreaId)) {
					return null;
				}
				return im_v2_component_search.getSearchGroupTitleId(this.searchAreaId, CHATS_GROUP_ID);
			},
			chatsSectionHeadNavIndex() {
				return this.withKeyboardNavigation ? CHATS_NAV_INDEX_BASE : null;
			},
			messagesGroupTitleId() {
				if (!this.isMessagesHeaderVisible || !main_core.Type.isStringFilled(this.searchAreaId)) {
					return null;
				}
				return im_v2_component_search.getSearchGroupTitleId(this.searchAreaId, MESSAGES_GROUP_ID);
			},
			messagesSectionHeadNavIndex() {
				return this.withKeyboardNavigation ? this.messagesNavIndexBase : null;
			},
			withAriaNavigation() {
				return this.withKeyboardNavigation && main_core.Type.isStringFilled(this.searchAreaId);
			},
			withOwnNavigation() {
				return this.isCompositeMode && this.withKeyboardNavigation;
			},
			withOwnListbox() {
				return this.isCompositeMode && this.withAriaNavigation;
			},
			listboxId() {
				return this.withOwnListbox ? im_v2_component_search.getSearchListboxId(this.searchAreaId) : null;
			},
			messagesNavIndexBase() {
				return CHATS_NAV_INDEX_BASE + this.chatsOrder.length;
			},
			navigationOrder() {
				return [...this.chatsOrder, ...this.messagesOrder];
			},
			highlightedNavIndex() {
				return this.isCursorVisible ? this.activeNavIndex : null;
			},
			activeDescendantId() {
				if (!this.withOwnListbox || this.highlightedNavIndex === null) {
					return null;
				}
				const activeDescriptor = this.navigationOrder[this.highlightedNavIndex];
				if (!activeDescriptor) {
					return null;
				}
				return im_v2_component_search.getSearchOptionId(this.searchAreaId, this.highlightedNavIndex, activeDescriptor.dialogId);
			},
			resultsTestId() {
				return this.isCompositeMode ? 'im-search-results' : null;
			},
			messageBlockProps() {
				return {
					query: this.preparedQuery,
					searchAreaId: this.withOwnListbox ? this.searchAreaId : null,
					navIndexBase: this.messagesNavIndexBase,
					activeNavIndex: this.activeNavIndex,
					isCursorVisible: this.isCursorVisible,
					openLayout: this.openLayout
				};
			}
		},
		watch: {
			preparedQuery() {
				this.isChatsExpanded = false;
				this.chatResultCount = null;
				this.resetNavigationCursor();
			},
			isCompositeMode(newValue) {
				if (!newValue) {
					this.messageSort = MessageSearchSortType.relevance;
					this.chatResultCount = null;
				}
			},
			isMessagesBlockVisible(isVisible) {
				if (!isVisible) {
					this.messageResultCount = null;
					this.messagesOrder = [];
					this.messageError = null;
				}
			},
			messageError(errorCode) {
				if (errorCode === null) {
					return;
				}
				ui_a11y.LiveAnnouncer.announce(this.loc('IM_SEARCH_RESULTS_ERROR_TITLE'), 'assertive');
			},
			searchMode(newValue) {
				if (!newValue) {
					this.isChatsExpanded = false;
					this.isCursorVisible = false;
				}
			},
			navigationOrder() {
				this.updateNavigationOrder();
			},
			activeDescendantId(activeDescendantId) {
				this.publishActiveDescendant(activeDescendantId);
			},
			withOwnNavigation() {
				this.applyNavigationOwnership();
			}
		},
		created() {
			this.applyNavigationOwnership();
		},
		activated() {
			this.restoreScrollTop();
			this.measureMessageArea();
		},
		beforeUnmount() {
			this.cancelMessageAreaFrame();
			this.cancelScrollFrame();
			this.unsubscribeFromKeyChannel();
			this.publishActiveDescendant(null);
		},
		methods: {
			applyNavigationOwnership() {
				if (!this.withOwnNavigation) {
					this.unsubscribeFromKeyChannel();
					this.publishActiveDescendant(null);
					this.navigationCursor = null;
					this.activeNavIndex = null;
					this.isCursorVisible = false;
					return;
				}
				this.navigationCursor ??= new im_v2_component_search.SearchNavigationController();
				this.subscribeToKeyChannel();
				this.resetNavigationCursor();
			},
			subscribeToKeyChannel() {
				if (this.isSubscribedToKeyChannel) {
					return;
				}
				this.isSubscribedToKeyChannel = true;
				this.getEmitter().subscribe(im_v2_const.EventType.search.keyDown, this.onSearchKeyDown);
				this.getEmitter().subscribe(im_v2_const.EventType.search.inputBlur, this.onSearchInputBlur);
			},
			unsubscribeFromKeyChannel() {
				if (!this.isSubscribedToKeyChannel) {
					return;
				}
				this.isSubscribedToKeyChannel = false;
				im_v2_component_search.consumeCursorHoldOnOpen(this.searchAreaId);
				this.getEmitter().unsubscribe(im_v2_const.EventType.search.keyDown, this.onSearchKeyDown);
				this.getEmitter().unsubscribe(im_v2_const.EventType.search.inputBlur, this.onSearchInputBlur);
			},
			onChatsNavigationOrder(order) {
				this.chatsOrder = order;
			},
			onMessagesNavigationOrder(order) {
				this.messagesOrder = order;
			},
			onSearchKeyDown(event) {
				const {
					keyboardEvent,
					searchAreaId
				} = event.getData();
				if (!im_v2_component_search.isOwnSearchArea(searchAreaId, this.searchAreaId)) {
					return;
				}
				im_v2_component_search.consumeCursorHoldOnOpen(this.searchAreaId);
				if (this.navigationOrder.length === 0) {
					return;
				}
				const isCursorShown = im_v2_component_search.isCursorShownByKey(keyboardEvent, this.isCursorVisible);
				const isCursorMoved = !isCursorShown && this.moveCursorByKey(keyboardEvent);
				const isItemOpened = this.openActiveItemByKey(keyboardEvent);
				if (isCursorShown || isCursorMoved || isItemOpened) {
					keyboardEvent.preventDefault();
				}
				if (isCursorShown || isCursorMoved) {
					this.isCursorVisible = true;
					this.scrollToActiveNavIndex();
				}
			},
			onSearchInputBlur(event) {
				if (!im_v2_component_search.isOwnSearchArea(event.getData().searchAreaId, this.searchAreaId)) {
					return;
				}
				this.isCursorVisible = false;
				if (im_v2_component_search.consumeCursorHoldOnOpen(this.searchAreaId)) {
					return;
				}
				this.resetNavigationCursor();
			},
			moveCursorByKey(keyboardEvent) {
				const cursor = this.navigationCursor;
				const moveCursor = im_v2_component_search.findCursorMove(keyboardEvent);
				if (!cursor || !moveCursor) {
					return false;
				}
				moveCursor(cursor);
				this.syncActiveNavIndex();
				return true;
			},
			openActiveItemByKey(keyboardEvent) {
				if (!im_v2_lib_utils.Utils.key.isCombination(keyboardEvent, 'Enter')) {
					return false;
				}
				const navIndex = this.navigationCursor?.getActiveIndex() ?? null;
				if (navIndex === null) {
					return false;
				}
				if (navIndex < this.messagesNavIndexBase) {
					const chatSearch = this.$refs['chat-search'];
					chatSearch?.openItemByNavIndex(navIndex, keyboardEvent);
				} else {
					const messageBlock = this.$refs['message-block'];
					messageBlock?.openItemByNavIndex(navIndex);
					im_v2_component_search.armCursorHoldOnOpen(this.searchAreaId);
				}
				return true;
			},
			updateNavigationOrder() {
				this.changeCursorPosition(() => this.navigationCursor?.setOrder(this.navigationOrder));
			},
			resetNavigationCursor() {
				this.changeCursorPosition(() => {
					this.navigationCursor?.setOrder(this.navigationOrder);
					this.navigationCursor?.reset();
				});
			},
			changeCursorPosition(moveCursor) {
				if (!this.navigationCursor) {
					return;
				}
				const previousNavIndex = this.activeNavIndex;
				moveCursor();
				this.syncActiveNavIndex();
				if (this.isCursorVisible && this.activeNavIndex !== previousNavIndex) {
					void this.$nextTick(() => this.scrollToActiveNavIndex());
				}
			},
			syncActiveNavIndex() {
				this.activeNavIndex = this.navigationCursor?.getActiveIndex() ?? null;
			},
			scrollToActiveNavIndex() {
				this.onActiveNavIndexChanged(this.activeNavIndex);
			},
			publishActiveDescendant(activeDescendantId) {
				if (!this.withAriaNavigation || this.lastPublishedActiveDescendantId === activeDescendantId) {
					return;
				}
				this.lastPublishedActiveDescendantId = activeDescendantId;
				this.getEmitter().emit(im_v2_const.EventType.search.activeDescendantChanged, {
					searchAreaId: this.searchAreaId,
					activeDescendantId
				});
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			onChatResultCount(count) {
				this.chatResultCount = count;
			},
			async onMessageResultCount(count) {
				this.messageResultCount = count;
				await this.$nextTick();
				this.measureMessageArea();
			},
			measureMessageArea() {
				if (this.loadNextMessagePageIfAreaNotFilled()) {
					return;
				}
				this.cancelMessageAreaFrame();
				this.messageAreaFrameId = requestAnimationFrame(() => {
					this.messageAreaFrameId = null;
					this.loadNextMessagePageIfAreaNotFilled();
				});
			},
			loadNextMessagePageIfAreaNotFilled() {
				const container = this.$refs.container;
				if (!container?.isConnected || container.scrollHeight > container.clientHeight) {
					return false;
				}
				this.loadNextMessagePage();
				return true;
			},
			cancelMessageAreaFrame() {
				if (this.messageAreaFrameId === null) {
					return;
				}
				cancelAnimationFrame(this.messageAreaFrameId);
				this.messageAreaFrameId = null;
			},
			cancelScrollFrame() {
				if (this.scrollFrameId === null) {
					return;
				}
				cancelAnimationFrame(this.scrollFrameId);
				this.scrollFrameId = null;
			},
			onActiveNavIndexChanged(navIndex) {
				im_v2_component_search.scrollToActiveItem(this.$refs.container, navIndex);
			},
			onScroll(event) {
				const chatSearch = this.$refs['chat-search'];
				chatSearch?.closeContextMenu();
				if (this.scrollFrameId !== null) {
					return;
				}
				const target = event.target;
				this.scrollFrameId = requestAnimationFrame(() => {
					this.scrollFrameId = null;
					if (!target.isConnected) {
						return;
					}
					const {
						scrollTop,
						clientHeight,
						scrollHeight
					} = target;
					this.lastScrollTop = scrollTop;
					const isAtThreshold = scrollTop + clientHeight >= scrollHeight - clientHeight;
					if (isAtThreshold) {
						this.loadNextMessagePage();
					}
				});
			},
			restoreScrollTop() {
				const container = this.$refs.container;
				if (!container?.isConnected || this.lastScrollTop <= 0) {
					return;
				}
				container.scrollTop = this.lastScrollTop;
			},
			loadNextMessagePage() {
				const messageBlock = this.$refs['message-block'];
				messageBlock?.loadNextPage();
			},
			onExpandChats() {
				this.isChatsExpanded = true;
			},
			onMessageSortChange(sort) {
				this.messageSort = sort;
			},
			onMessageErrorCode(errorCode) {
				this.messageError = errorCode;
			},
			onMessageRetry() {
				const messageBlock = this.$refs['message-block'];
				messageBlock?.retry();
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div
			ref="container"
			class="bx-im-search-results__container"
			:class="{ '--composite': isCompositeMode, '--message-error': messageError !== null }"
			:data-testid="resultsTestId"
			@scroll="onScroll"
		>
			<div v-if="isChatsHeaderVisible" class="bx-im-search-results__header --chats">
				<TextSm
					:id="chatsGroupTitleId"
					:data-nav-section-head="chatsSectionHeadNavIndex"
					className="bx-im-search-results__title"
					data-testid="im-search-results-chats-title"
				>
					{{ loc('IM_SEARCH_SECTION_USERS_AND_CHATS') }}
				</TextSm>
				<UiButton
					v-if="isShowMoreVisible"
					:text="loc('IM_SEARCH_RESULTS_SHOW_MORE')"
					:size="ButtonSize.EXTRA_SMALL"
					:style="AirButtonStyle.PLAIN_ACCENT"
					:dataset="{ testid: 'im-search-results-chats-show-more' }"
					@click="onExpandChats"
				/>
			</div>
			<div v-if="isMessagesHeaderVisible" class="bx-im-search-results__header --messages">
				<TextSm
					:id="messagesGroupTitleId"
					:data-nav-section-head="messagesSectionHeadNavIndex"
					className="bx-im-search-results__title"
					data-testid="im-search-results-messages-title"
				>
					{{ loc('IM_SEARCH_RESULTS_MESSAGES_TITLE') }}
				</TextSm>
				<SortSwitcher
					:sort="messageSort"
					:groupTitleId="messagesGroupTitleId"
					@update:sort="onMessageSortChange"
				/>
			</div>
			<div
				class="bx-im-search-results__listbox"
				:id="listboxId"
				:role="withOwnListbox ? 'listbox' : null"
				:aria-label="withOwnListbox ? loc('IM_SEARCH_RESULTS_ARIA') : null"
				data-testid="im-search-results-listbox"
			>
				<div
					v-show="isChatsBlockVisible"
					class="bx-im-search-results__block --chats"
					data-testid="im-search-results-chats-block"
				>
					<RecentSearch
						ref="chat-search"
						:query="query"
						:searchMode="searchMode"
						:showUsersCarousel="showUsersCarousel"
						:withKeyboardNavigation="withKeyboardNavigation"
						:searchAreaId="searchAreaId"
						:recentSectionType="recentSectionType"
						:parentChatId="parentChatId"
						:folderId="folderId"
						:additionalSearchParams="additionalSearchParams"
						:visibleItemsLimit="visibleItemsLimit"
						:withOwnScroll="isTransparentMode"
						:withOwnEmptyState="isTransparentMode"
						:withOwnListbox="!withOwnListbox"
						:withOwnNavigation="!withOwnNavigation"
						:activeNavIndex="activeNavIndex"
						:isCursorVisible="isCursorVisible"
						:groupTitleId="chatsGroupTitleId"
						@loading="$emit('loading', $event)"
						@openItem="$emit('openItem', $event)"
						@closeSearch="$emit('closeSearch')"
						@resultCount="onChatResultCount"
						@activeNavIndexChanged="onActiveNavIndexChanged"
						@navigationOrder="onChatsNavigationOrder"
					/>
				</div>
				<MessageBlock
					v-if="isMessagesBlockVisible"
					ref="message-block"
					v-bind="messageBlockProps"
					:sort="messageSort"
					:groupTitleId="messagesGroupTitleId"
					@resultCount="onMessageResultCount"
					@navigationOrder="onMessagesNavigationOrder"
					@errorCode="onMessageErrorCode"
				/>
			</div>
			<div v-if="messageError" class="bx-im-search-results__error-panel">
				<MessageError @retry="onMessageRetry"/>
			</div>
			<BaseEmptyState
				v-if="isEmptyStateVisible"
				class="bx-im-search-results__empty-state"
				:title="loc('IM_SEARCH_RESULTS_EMPTY_TITLE')"
				:subtitle="loc('IM_SEARCH_RESULTS_EMPTY_DESCRIPTION')"
				data-testid="im-search-empty-state"
			/>
		</div>
	`
	});

	exports.SearchResults = SearchResults;

})(this.BX.Messenger.v2.Component = this.BX.Messenger.v2.Component || {}, BX, BX.UI.Accessibility, BX.UI.System.Typography.Vue, BX.Vue3, BX.Vue3.Components, BX.Messenger.v2.Component, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.UI.Vue3.Components, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Lib, BX.UI.System.Skeleton.Vue, BX.UI.System.Menu);
//# sourceMappingURL=search-results.bundle.js.map
