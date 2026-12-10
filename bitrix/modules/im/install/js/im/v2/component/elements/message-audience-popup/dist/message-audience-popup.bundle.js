/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
this.BX.Messenger.v2.Component = this.BX.Messenger.v2.Component || {};
(function (exports, ui_vue3, im_v2_component_elements_popup, main_core, im_v2_component_elements_loader, im_v2_lib_utils, im_v2_const, im_v2_lib_rest, im_v2_lib_user, ui_iconSet_api_vue, ui_reaction_item_vue, ui_iconSet_outline, im_v2_component_elements_avatar, im_v2_component_elements_chatTitle, im_v2_lib_dateFormatter) {
	'use strict';

	const ITEMS_PER_PAGE = 20;
	const VIEWERS_DESCRIPTOR = {
		restMethod: im_v2_const.RestMethod.imV2ChatMessageTailViewers,
		messageIdParam: 'id',
		extractItems: result => result.views ?? [],
		mapItem: item => ({
			id: item.id,
			userId: item.userId,
			date: im_v2_lib_utils.Utils.date.cast(item.dateView),
			reaction: null
		})
	};
	const REACTIONS_DESCRIPTOR = {
		restMethod: im_v2_const.RestMethod.imV2ChatMessageReactionTail,
		messageIdParam: 'messageId',
		extractItems: result => result.reactions ?? [],
		mapItem: item => ({
			id: item.id,
			userId: item.userId,
			date: im_v2_lib_utils.Utils.date.cast(item.dateCreate),
			reaction: item.reaction
		})
	};
	class TailService {
		#descriptor;
		#isLoading = false;
		#hasMoreItemsToLoad = true;
		#lastId = null;
		constructor(descriptor) {
			this.#descriptor = descriptor;
		}
		getItemsPerPage() {
			return ITEMS_PER_PAGE;
		}
		hasMoreItemsToLoad() {
			return this.#hasMoreItemsToLoad;
		}
		getRequestFilter(firstPage) {
			const filter = {};
			if (!firstPage && this.#lastId !== null) {
				filter.lastId = this.#lastId;
			}
			return filter;
		}
		loadFirstPage(messageId) {
			this.#hasMoreItemsToLoad = true;
			this.#lastId = null;
			return this.#requestItems(messageId, true);
		}
		loadNextPage(messageId) {
			if (this.#isLoading || !this.#hasMoreItemsToLoad) {
				return Promise.resolve([]);
			}
			return this.#requestItems(messageId, false);
		}
		async #requestItems(messageId, firstPage) {
			this.#isLoading = true;
			try {
				const result = await im_v2_lib_rest.runAction(this.#descriptor.restMethod, {
					data: {
						[this.#descriptor.messageIdParam]: messageId,
						limit: this.getItemsPerPage(),
						filter: this.getRequestFilter(firstPage),
						includeViewedCount: 'N'
					}
				});
				const userManager = new im_v2_lib_user.UserManager();
				await userManager.setUsersToModel(Object.values(result.users ?? {}));
				const rows = this.#descriptor.extractItems(result).map(item => this.#descriptor.mapItem(item));
				this.#hasMoreItemsToLoad = Boolean(result.hasNextPage);
				if (rows.length > 0) {
					this.#lastId = Math.min(...rows.map(row => row.id));
				}
				return rows;
			} finally {
				this.#isLoading = false;
			}
		}
	}

	const SOURCE_PAGES_PER_LOAD = 3;
	class MixedTailService {
		#includeReactions;
		#reactions;
		#viewers;
		#reactorUserIds = new Set();
		#viewersStarted = false;
		#buffer = [];
		constructor(options = {}) {
			this.#includeReactions = options.includeReactions !== false;
			this.#reactions = options.reactionsSource ?? new TailService(REACTIONS_DESCRIPTOR);
			this.#viewers = options.viewersSource ?? new TailService(VIEWERS_DESCRIPTOR);
		}
		hasMoreItemsToLoad() {
			if (this.#buffer.length > 0) {
				return true;
			}
			if (this.#includeReactions && this.#reactions.hasMoreItemsToLoad()) {
				return true;
			}
			return !this.#viewersStarted || this.#viewers.hasMoreItemsToLoad();
		}
		async loadFirstPage(messageId) {
			this.#reactorUserIds.clear();
			this.#viewersStarted = false;
			this.#buffer = [];
			if (this.#includeReactions) {
				const rows = await this.#reactions.loadFirstPage(messageId);
				this.#registerReactors(rows);
				this.#buffer.push(...rows);
			}
			const remainingSourcePages = this.#includeReactions ? SOURCE_PAGES_PER_LOAD - 1 : SOURCE_PAGES_PER_LOAD;
			await this.#fillBuffer(messageId, remainingSourcePages);
			return this.#takePage();
		}
		async loadNextPage(messageId) {
			await this.#fillBuffer(messageId, SOURCE_PAGES_PER_LOAD);
			return this.#takePage();
		}
		#registerReactors(rows) {
			rows.forEach(row => this.#reactorUserIds.add(row.userId));
		}
		async #fillBuffer(messageId, remainingSourcePages) {
			if (this.#buffer.length >= this.#getPageSize() || remainingSourcePages === 0) {
				return;
			}
			const rows = await this.#loadSourcePage(messageId);
			if (rows === null) {
				return;
			}
			this.#buffer.push(...rows);
			await this.#fillBuffer(messageId, remainingSourcePages - 1);
		}
		async #loadSourcePage(messageId) {
			if (this.#includeReactions && this.#reactions.hasMoreItemsToLoad()) {
				const rows = await this.#reactions.loadNextPage(messageId);
				this.#registerReactors(rows);
				return rows;
			}
			return this.#loadViewerPage(messageId);
		}
		async #loadViewerPage(messageId) {
			if (this.#viewersStarted && !this.#viewers.hasMoreItemsToLoad()) {
				return null;
			}
			const page = this.#viewersStarted ? await this.#viewers.loadNextPage(messageId) : await this.#viewers.loadFirstPage(messageId);
			this.#viewersStarted = true;
			return page.filter(row => !this.#reactorUserIds.has(row.userId));
		}
		#takePage() {
			return this.#buffer.splice(0, this.#getPageSize());
		}
		#getPageSize() {
			return this.#viewers.getItemsPerPage();
		}
	}

	const REACTION_SIZE = 18;
	const VIEWED_ICON_SIZE = 24;
	const SUBTITLE_HEART_SIZE = 12;
	const MessageAudienceRow = ui_vue3.defineComponent({
		name: 'MessageAudienceRow',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			ChatAvatar: im_v2_component_elements_avatar.ChatAvatar,
			ChatTitle: im_v2_component_elements_chatTitle.ChatTitle,
			Reaction: ui_reaction_item_vue.Reaction
		},
		props: {
			row: {
				type: Object,
				required: true
			},
			contextDialogId: {
				type: String,
				required: true
			}
		},
		emits: ['select'],
		setup() {
			return {
				AvatarSize: im_v2_component_elements_avatar.AvatarSize,
				OutlineIcons: ui_iconSet_api_vue.Outline,
				REACTION_SIZE,
				VIEWED_ICON_SIZE,
				SUBTITLE_HEART_SIZE
			};
		},
		computed: {
			userDialogId() {
				return this.row.userId.toString();
			},
			isReactionRow() {
				return this.row.reaction !== null;
			},
			formattedDate() {
				const date = im_v2_lib_dateFormatter.DateFormatter.formatReadDate(this.row.date);
				return date.charAt(0).toUpperCase() + date.slice(1);
			}
		},
		methods: {
			async handleUserClick() {
				this.$emit('select');
				try {
					const {
						Messenger
					} = await main_core.Runtime.loadExtension('im.public');
					await Messenger.openChat(this.userDialogId);
				} catch (error) {
					console.error('MessageAudienceRow: failed to open the chat with the user', error);
				}
			}
		},
		template: `
		<div class="bx-im-message-audience-popup__row" @click="handleUserClick">
			<div class="bx-im-message-audience-popup__row-avatar">
				<ChatAvatar
					:avatarDialogId="userDialogId"
					:contextDialogId="contextDialogId"
					:size="AvatarSize.M"
				/>
			</div>
			<div class="bx-im-message-audience-popup__row-info">
				<ChatTitle :dialogId="userDialogId" :showItsYou="false" class="bx-im-message-audience-popup__row-name" />
				<div class="bx-im-message-audience-popup__row-subtitle">
					<BIcon
						v-if="isReactionRow"
						:name="OutlineIcons.HEART"
						:size="SUBTITLE_HEART_SIZE"
						color="var(--ui-color-base-4)"
					/>
					<span class="bx-im-message-audience-popup__row-date">{{ formattedDate }}</span>
				</div>
			</div>
			<div v-if="isReactionRow" class="bx-im-message-audience-popup__row-reaction">
				<Reaction :name="row.reaction" :size="REACTION_SIZE" />
			</div>
			<div v-else class="bx-im-message-audience-popup__row-viewed">
				<BIcon :name="OutlineIcons.DOUBLE_CHECK" :size="VIEWED_ICON_SIZE" color="var(--ui-color-base-5)" />
			</div>
		</div>
	`
	});

	const AUDIENCE_RELOAD_DEBOUNCE_DELAY = 100;
	const REACTIONS_MUTATION_PREFIX = 'messages/reactions/';
	const VIEWS_MUTATION_TYPE = 'messages/setViewedByOthers';
	const ROW_HEIGHT = 48;
	const OVERSCAN_ROWS = 5;
	const MAX_RENDERED_ROWS = 20;
	function createAudienceVirtualWindow(rows, scrollTop) {
		const maxStart = Math.max(0, rows.length - MAX_RENDERED_ROWS);
		const start = Math.min(maxStart, Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN_ROWS));
		const end = Math.min(rows.length, start + MAX_RENDERED_ROWS);
		return {
			rows: rows.slice(start, end),
			offsetTop: start * ROW_HEIGHT,
			offsetBottom: (rows.length - end) * ROW_HEIGHT
		};
	}
	const MessageAudienceContent = ui_vue3.defineComponent({
		name: 'MessageAudienceContent',
		components: {
			Loader: im_v2_component_elements_loader.Loader,
			MessageAudienceRow
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			messageId: {
				type: Number,
				required: true
			},
			adjustPopupFunction: {
				type: Function,
				required: true
			}
		},
		emits: ['close', 'userSelect'],
		setup() {
			return {
				serviceHolder: {
					service: null
				}
			};
		},
		data() {
			return {
				rows: [],
				isLoading: false,
				isLoadingNextPage: false,
				needReload: false,
				pendingCloseWhenEmpty: false,
				hasError: false,
				paginationScrollOffset: 0,
				virtualScrollTop: 0,
				reloadAfterAudienceChange: null,
				storeUnsubscribe: null,
				lastReactionsCount: 0,
				isUnmounting: false
			};
		},
		computed: {
			reactionsCount() {
				return this.$store.getters['messages/reactions/getTotalCountByMessageId'](this.messageId);
			},
			showLoader() {
				return this.isLoading && this.rows.length === 0;
			},
			showEmptyState() {
				return !this.isLoading && this.rows.length === 0;
			},
			emptyStateText() {
				return this.loc(this.hasError ? 'IM_MESSAGE_AUDIENCE_POPUP_ERROR' : 'IM_MESSAGE_AUDIENCE_POPUP_EMPTY');
			},
			virtualWindow() {
				return createAudienceVirtualWindow(this.rows, this.virtualScrollTop);
			}
		},
		created() {
			this.reloadAfterAudienceChange = main_core.Runtime.debounce(() => {
				if (!this.isUnmounting) {
					void this.reload({
						closeWhenEmpty: true
					});
				}
			}, AUDIENCE_RELOAD_DEBOUNCE_DELAY);
			this.lastReactionsCount = this.reactionsCount;
			this.storeUnsubscribe = this.$store.subscribe(this.handleStoreMutation);
			void this.reload();
		},
		beforeUnmount() {
			this.isUnmounting = true;
			this.storeUnsubscribe?.();
			this.storeUnsubscribe = null;
		},
		methods: {
			handleStoreMutation(mutation) {
				if (!main_core.Type.isString(mutation.type)) {
					return;
				}
				if (mutation.type === VIEWS_MUTATION_TYPE) {
					if (this.isCurrentMessageViewed(mutation)) {
						this.reloadAfterAudienceChange?.();
					}
					return;
				}
				if (!mutation.type.startsWith(REACTIONS_MUTATION_PREFIX)) {
					return;
				}
				const payload = main_core.Type.isArray(mutation.payload) ? mutation.payload : [mutation.payload];
				const isCurrentMessageMutation = payload.some(item => item?.messageId === this.messageId);
				const reactionsCount = this.reactionsCount;
				if (!isCurrentMessageMutation && reactionsCount === this.lastReactionsCount) {
					return;
				}
				this.lastReactionsCount = reactionsCount;
				this.reloadAfterAudienceChange?.();
			},
			isCurrentMessageViewed(mutation) {
				const ids = main_core.Type.isArray(mutation.payload) ? null : mutation.payload?.ids;
				return main_core.Type.isArray(ids) && ids.some(id => Number(id) === this.messageId);
			},
			async reload(options = {}) {
				if (this.isLoading) {
					this.needReload = true;
					this.pendingCloseWhenEmpty = this.pendingCloseWhenEmpty || options.closeWhenEmpty === true;
					return;
				}
				this.isLoading = true;
				this.hasError = false;
				this.paginationScrollOffset = 0;
				const service = new MixedTailService({
					includeReactions: this.reactionsCount > 0
				});
				try {
					const rows = await service.loadFirstPage(this.messageId);
					this.serviceHolder.service = service;
					this.rows = rows;
				} catch {
					this.hasError = true;
				}
				this.isLoading = false;
				if (this.isUnmounting) {
					return;
				}
				if (this.needReload) {
					this.needReload = false;
					const closeWhenEmpty = this.pendingCloseWhenEmpty;
					this.pendingCloseWhenEmpty = false;
					await this.reload({
						closeWhenEmpty
					});
					return;
				}
				if (options.closeWhenEmpty === true && !this.hasError && this.rows.length === 0) {
					this.$emit('close');
					return;
				}
				this.adjustPopup();
			},
			async handleScroll(event) {
				const service = this.serviceHolder.service;
				const target = event.target;
				this.virtualScrollTop = target.scrollTop;
				if (!service || this.isLoading || this.isLoadingNextPage || !service.hasMoreItemsToLoad() || !im_v2_lib_utils.Utils.dom.isOneScreenRemaining(target)) {
					return;
				}
				this.isLoadingNextPage = true;
				try {
					const rows = await service.loadNextPage(this.messageId);
					if (this.serviceHolder.service !== service || this.isLoading) {
						return;
					}
					if (rows.length > 0) {
						this.rows.push(...rows);
						this.paginationScrollOffset = 0;
					} else if (service.hasMoreItemsToLoad()) {
						this.paginationScrollOffset++;
					}
				} catch {
				} finally {
					this.isLoadingNextPage = false;
				}
			},
			handleUserSelect() {
				this.$emit('userSelect');
			},
			adjustPopup() {
				void this.$nextTick(() => {
					this.adjustPopupFunction();
				});
			},
			loc(phraseCode) {
				return main_core.Loc.getMessage(phraseCode) ?? '';
			}
		},
		template: `
		<div class="bx-im-message-audience-popup__container bx-im-message-audience-popup__scope">
			<div class="bx-im-message-audience-popup__list" @scroll="handleScroll">
				<template v-if="!showLoader">
					<div
						v-if="virtualWindow.offsetTop > 0"
						:style="{ height: virtualWindow.offsetTop + 'px' }"
						aria-hidden="true"
					></div>
					<MessageAudienceRow
						v-for="row in virtualWindow.rows"
						:key="(row.reaction ? 'reaction-' : 'view-') + row.id"
						:row="row"
						:contextDialogId="dialogId"
						@select="handleUserSelect"
					/>
					<div
						v-if="virtualWindow.offsetBottom > 0"
						:style="{ height: virtualWindow.offsetBottom + 'px' }"
						aria-hidden="true"
					></div>
				</template>
				<div v-if="showLoader" class="bx-im-message-audience-popup__loader">
					<Loader />
				</div>
				<div v-else-if="showEmptyState" class="bx-im-message-audience-popup__empty">
					{{ emptyStateText }}
				</div>
				<div
					v-if="paginationScrollOffset > 0"
					:style="{ height: paginationScrollOffset + 'px' }"
					aria-hidden="true"
				></div>
			</div>
		</div>
	`
	});

	const POPUP_ID = 'bx-im-message-audience-popup';
	const POPUP_WIDTH = 302;
	const POPUP_GAP = 6;
	const MAX_LIST_HEIGHT = 420;
	const MIN_LIST_HEIGHT = 5 * 48 + 8;
	const VIEWPORT_MARGIN = 16;
	const MessageAudiencePopup = ui_vue3.defineComponent({
		name: 'MessageAudiencePopup',
		components: {
			MessengerPopup: im_v2_component_elements_popup.MessengerPopup,
			MessageAudienceContent
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			messageId: {
				type: Number,
				required: true
			},
			bindElement: {
				type: Object,
				required: true
			}
		},
		emits: ['close', 'userSelect'],
		setup() {
			return {
				POPUP_ID
			};
		},
		computed: {
			bindElementRect() {
				return this.bindElement.getBoundingClientRect();
			},
			popupDimensions() {
				const rect = this.bindElementRect;
				const spaceBelowRowTop = window.innerHeight - rect.top - VIEWPORT_MARGIN;
				const listMaxHeight = Math.min(MAX_LIST_HEIGHT, Math.max(spaceBelowRowTop, MIN_LIST_HEIGHT));
				const fitsRight = rect.right + POPUP_GAP + POPUP_WIDTH <= window.innerWidth - VIEWPORT_MARGIN;
				const alignedTop = rect.top - POPUP_GAP;
				const maxTop = window.innerHeight - listMaxHeight - VIEWPORT_MARGIN;
				const popupTop = Math.min(alignedTop, maxTop);
				return {
					offsetLeft: fitsRight ? rect.width + POPUP_GAP : -308,
					offsetTop: popupTop - rect.bottom,
					listMaxHeight
				};
			},
			config() {
				return {
					bindElement: this.bindElement,
					targetContainer: document.body,
					offsetLeft: this.popupDimensions.offsetLeft,
					offsetTop: this.popupDimensions.offsetTop,
					padding: 0,
					angle: false,
					autoHide: false,
					closeByEsc: false
				};
			}
		},
		template: `
		<MessengerPopup
			v-slot="{adjustPosition}"
			:config="config"
			:id="POPUP_ID"
			@close="$emit('close')"
		>
			<MessageAudienceContent
				:dialogId="dialogId"
				:messageId="messageId"
				:adjustPopupFunction="adjustPosition"
				:style="{'--bx-im-message-audience-popup-max-height': popupDimensions.listMaxHeight + 'px'}"
				@close="$emit('close')"
				@userSelect="$emit('userSelect')"
			/>
		</MessengerPopup>
	`
	});

	exports.MessageAudiencePopup = MessageAudiencePopup;

})(this.BX.Messenger.v2.Component.Elements = this.BX.Messenger.v2.Component.Elements || {}, BX.Vue3, BX.Messenger.v2.Component.Elements, BX, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Lib, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.UI.IconSet, BX.UI.Reaction.Item.Vue, window, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Lib);
//# sourceMappingURL=message-audience-popup.bundle.js.map
