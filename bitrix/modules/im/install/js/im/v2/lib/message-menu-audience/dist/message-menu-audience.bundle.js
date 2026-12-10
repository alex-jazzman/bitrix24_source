/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core, ui_iconSet_api_core, im_v2_application_core, im_v2_const, im_v2_lib_analytics, im_v2_lib_dateFormatter, im_v2_lib_utils, ui_system_skeleton, ui_reaction_item, ui_iconSet_outline, im_v2_lib_rest, im_v2_lib_user, ui_reaction_picker) {
	'use strict';

	const MAX_STACK_AVATARS = 3;
	const AVATAR_SIZE = 20;
	function buildMessageAudienceAvatarStack(userIds) {
		const users = userIds.map(userId => im_v2_application_core.Core.getStore().getters['users/get'](userId)).filter(user => Boolean(user)).slice(0, MAX_STACK_AVATARS);
		if (users.length === 0) {
			return null;
		}
		const stack = main_core.Tag.render`
		<div class="bx-im-menu-message-audience-avatars"></div>
	`;
		users.forEach(user => {
			stack.append(renderAvatar(user));
		});
		return stack;
	}

	// same stack layout, but with shimmering circles while the avatars are being loaded
	function buildMessageAudienceAvatarStackSkeleton(knownMinimumCount) {
		const count = Math.min(Math.max(knownMinimumCount, 1), MAX_STACK_AVATARS);
		const stack = main_core.Tag.render`
		<div class="bx-im-menu-message-audience-avatars"></div>
	`;
		for (let index = 0; index < count; index++) {
			const item = main_core.Tag.render`
			<div class="bx-im-menu-message-audience-avatars__item"></div>
		`;
			item.append(ui_system_skeleton.Circle(AVATAR_SIZE));
			stack.append(item);
		}
		return stack;
	}
	function renderAvatar(user) {
		if (user.avatar) {
			return main_core.Tag.render`
			<div class="bx-im-menu-message-audience-avatars__item">
				<img src="${main_core.Text.encode(user.avatar)}" alt="${main_core.Text.encode(user.name)}">
			</div>
		`;
		}
		const initial = [...user.name.trim()][0] ?? '';
		return main_core.Tag.render`
		<div class="bx-im-menu-message-audience-avatars__item" style="background-color: ${main_core.Text.encode(user.color)}">
			<span>${main_core.Text.encode(initial.toUpperCase())}</span>
		</div>
	`;
	}

	const TITLE_TEXT_SELECTOR = '.ui-popup-menu-item-title-text';
	const MEASURE_CLASS = 'bx-im-menu-message-audience-title-measure';
	const DIGITS = '0123456789';

	// The row has to hold the width of its final text from its very first frame: the read date arrives
	// a fraction of a second later, and a menu that resizes under the cursor is what gets misclicked.
	// The reservation stays after the swap as well - the real date may turn out shorter than reserved.
	function reserveMessageAudienceTitleWidth(rowElement, candidates) {
		const titleTextElement = rowElement.querySelector(TITLE_TEXT_SELECTOR);
		if (!titleTextElement || candidates.length === 0) {
			return null;
		}
		const measureElement = main_core.Tag.render`<span class="${MEASURE_CLASS}"></span>`;
		titleTextElement.append(measureElement);
		const measure = text => {
			measureElement.textContent = text;
			return measureElement.getBoundingClientRect().width;
		};
		const widestDigit = getWidestDigit(measure);
		const measuredWidth = candidates.reduce((maxWidth, candidate) => {
			return Math.max(maxWidth, measure(candidate.replaceAll(/\d/g, widestDigit)));
		}, 0);
		measureElement.remove();
		if (measuredWidth <= 0) {
			return null;
		}
		const reservedWidth = Math.ceil(measuredWidth);
		main_core.Dom.style(titleTextElement, 'min-width', `${reservedWidth}px`);
		return reservedWidth;
	}

	// Digits of the interface font are not of equal width, and the exact read time is still unknown:
	// a sample measured as 11:11 would reserve less than the 10:00 that actually arrives.
	function getWidestDigit(measure) {
		return [...DIGITS].map(digit => ({
			digit,
			width: measure(digit)
		})).reduce((widest, current) => current.width > widest.width ? current : widest).digit;
	}

	const TITLE_SELECTOR$1 = '.ui-popup-menu-item-title';
	const TITLE_SKELETON_CLASS = 'bx-im-menu-message-audience-title-skeleton';
	const TITLE_SKELETON_LINE_CLASS = 'bx-im-menu-message-audience-title-skeleton__line';
	const SKELETON_WIDTH = 72;
	const SKELETON_HEIGHT = 10;
	const SKELETON_RADIUS = 5;
	function setMessageAudienceTitleSkeleton(rowElement, isPending, lineWidth = null) {
		const titleElement = rowElement.querySelector(TITLE_SELECTOR$1);
		if (!titleElement) {
			return;
		}
		const skeletonElement = titleElement.querySelector(`.${TITLE_SKELETON_LINE_CLASS}`);
		main_core.Dom.toggleClass(titleElement, TITLE_SKELETON_CLASS, isPending);
		if (!isPending) {
			skeletonElement?.remove();
			return;
		}
		if (skeletonElement) {
			return;
		}

		// The line stands in for the text that is on its way, so it is as wide as the reserved place.
		const width = main_core.Type.isNumber(lineWidth) && lineWidth > 0 ? lineWidth : SKELETON_WIDTH;
		const skeleton = ui_system_skeleton.Line(width, SKELETON_HEIGHT, SKELETON_RADIUS);
		main_core.Dom.addClass(skeleton, TITLE_SKELETON_LINE_CLASS);
		skeleton.setAttribute('aria-hidden', 'true');
		titleElement.append(skeleton);
	}

	function collectReactorUserIds(reactionUsers) {
		const userIds = Object.values(reactionUsers ?? {}).flatMap(users => [...users]);
		return [...new Set(userIds)];
	}

	// The reaction of the other side is the one whose counter is bigger than the current user's own
	// share of it: the model keeps at most a few ids per reaction, so reactionUsers cannot answer this.
	function getOpponentReaction(reactions) {
		const counters = reactions?.reactionCounters ?? {};
		const ownReactions = reactions?.ownReactions ?? new Set();
		const opponentEntry = Object.entries(counters).find(([reaction, count]) => {
			return count > (ownReactions.has(reaction) ? 1 : 0);
		});
		return opponentEntry ? opponentEntry[0] : null;
	}
	function getMessageAudienceState(options) {
		const {
			isUserChat,
			isOwnMessage,
			viewedByOthers,
			reactionsCount
		} = options;
		if (isUserChat) {
			return {
				visible: isOwnMessage && viewedByOthers,
				clickable: false
			};
		}
		return {
			visible: viewedByOthers || reactionsCount > 0,
			clickable: true
		};
	}
	function buildGroupMessageAudienceTitle(viewedCount, reactionsCount) {
		if (reactionsCount > 0) {
			return main_core.Loc.getMessagePlural('IM_LIB_MENU_MESSAGE_AUDIENCE_REACTIONS', reactionsCount, {
				'#COUNT#': reactionsCount
			});
		}
		if (!Number.isInteger(viewedCount) || viewedCount <= 0) {
			return null;
		}
		return main_core.Loc.getMessagePlural('IM_LIB_MENU_MESSAGE_AUDIENCE_VIEWS', viewedCount, {
			'#COUNT#': viewedCount
		});
	}
	function getGroupMessageAudiencePendingTitle() {
		return main_core.Loc.getMessage('IM_LIB_MENU_MESSAGE_AUDIENCE_VIEWS_PENDING');
	}
	function buildUserChatMessageAudienceTitle(formattedDate) {
		if (!formattedDate) {
			return main_core.Loc.getMessage('IM_LIB_MENU_MESSAGE_AUDIENCE_READ');
		}
		return main_core.Loc.getMessage('IM_LIB_MENU_MESSAGE_AUDIENCE_READ_AT', {
			'#DATE#': formattedDate
		});
	}

	const TITLE_SELECTOR = '.ui-popup-menu-item-title';
	const TITLE_HEART_CLASS = 'bx-im-menu-message-audience-title-heart';
	const REACTION_SIZE = 18;
	const HEART_SIZE = 12;
	function buildOpponentReactionEmoji(reaction) {
		return new ui_reaction_item.Reaction({
			name: reaction,
			size: REACTION_SIZE
		}).render();
	}

	// A menu item has no leading icon slot of its own, so the heart is put into the already rendered
	// title - the same way the title skeleton is.
	function setOpponentReactionHeart(rowElement, isVisible) {
		const titleElement = rowElement.querySelector(TITLE_SELECTOR);
		if (!titleElement) {
			return;
		}
		const heartElement = titleElement.querySelector(`.${TITLE_HEART_CLASS}`);
		if (!isVisible) {
			heartElement?.remove();
			return;
		}
		if (heartElement) {
			return;
		}
		const heart = new ui_iconSet_api_core.Icon({
			icon: ui_iconSet_api_core.Outline.HEART,
			size: HEART_SIZE,
			color: 'var(--ui-color-base-4)'
		}).render();
		main_core.Dom.addClass(heart, TITLE_HEART_CLASS);
		heart.setAttribute('aria-hidden', 'true');
		titleElement.prepend(heart);
	}

	// must match POPUP_ID in im.v2.component.elements.message-audience-popup
	const MESSAGE_AUDIENCE_POPUP_ID = 'bx-im-message-audience-popup';
	const SHOW_DELAY = 200;
	const HIDE_DELAY = 300;
	// hover-intent state machine for the message audience popover:
	// opens on row click or hover and stays open while the row or the popover itself is hovered
	class MessageAudiencePopover {
		#emitter;
		#messageId;
		#dialogId;
		#onClick;
		#row = null;
		#shown = false;
		#showTimeout = null;
		#hideTimeout = null;
		constructor(options) {
			this.#emitter = options.emitter;
			this.#messageId = options.messageId;
			this.#dialogId = options.dialogId;
			this.#onClick = options.onClick;
			this.#emitter.subscribe(im_v2_const.EventType.dialog.hideMessageAudiencePopup, this.#onPopupHidden);
		}
		attach(row) {
			this.#row = row;

			// capture phase: the click must not reach the menu item button, otherwise the menu closes
			main_core.Event.bind(row, 'click', this.#onRowClick, true);
			main_core.Event.bind(row, 'mouseenter', this.#onRowMouseEnter);
			main_core.Event.bind(row, 'mouseleave', this.#onRowMouseLeave);
			if (this.#shown) {
				// menu items were re-rendered, the popover must follow the new row element
				this.#shown = false;
				this.#show();
			}
		}
		containsTarget(target) {
			return target instanceof Element && Boolean(target.closest(`#${MESSAGE_AUDIENCE_POPUP_ID}`));
		}
		close() {
			this.#hide();
			this.#emitter.unsubscribe(im_v2_const.EventType.dialog.hideMessageAudiencePopup, this.#onPopupHidden);
			this.#row = null;
		}

		// the popup can also be closed from the outside - by the chat, or by the content itself when the
		// last reaction is gone. Without this the flag would stay raised: the row would refuse to open the
		// popup again, and the next menu refresh would open it on its own.
		#onPopupHidden = event => {
			if (event.getData().messageId !== this.#messageId) {
				return;
			}
			clearTimeout(this.#showTimeout);
			clearTimeout(this.#hideTimeout);
			this.#shown = false;
		};
		#onRowClick = event => {
			event.stopPropagation();
			this.#onClick();
			this.#show();
		};
		#onRowMouseEnter = () => {
			clearTimeout(this.#hideTimeout);
			clearTimeout(this.#showTimeout);
			this.#showTimeout = setTimeout(() => this.#show(), SHOW_DELAY);
		};
		#onRowMouseLeave = () => {
			clearTimeout(this.#showTimeout);
			this.#scheduleHide();
		};
		#show() {
			clearTimeout(this.#showTimeout);
			clearTimeout(this.#hideTimeout);
			if (this.#shown || !this.#row) {
				return;
			}
			this.#shown = true;
			this.#emitter.emit(im_v2_const.EventType.dialog.showMessageAudiencePopup, {
				messageId: this.#messageId,
				dialogId: this.#dialogId,
				bindElement: this.#row
			});
		}
		#scheduleHide() {
			if (!this.#shown) {
				return;
			}
			clearTimeout(this.#hideTimeout);
			this.#hideTimeout = setTimeout(() => {
				if (this.#isHovered()) {
					this.#scheduleHide();
					return;
				}
				this.#hide();
			}, HIDE_DELAY);
		}
		#isHovered() {
			const popover = document.getElementById(MESSAGE_AUDIENCE_POPUP_ID);
			return Boolean(this.#row?.matches(':hover') || popover?.matches(':hover'));
		}
		#hide() {
			clearTimeout(this.#showTimeout);
			clearTimeout(this.#hideTimeout);
			if (!this.#shown) {
				return;
			}
			this.#shown = false;
			this.#emitter.emit(im_v2_const.EventType.dialog.hideMessageAudiencePopup, {
				messageId: this.#messageId
			});
		}
	}

	class MessageAudienceService {
		#sendRequest;
		constructor(options = {}) {
			this.#sendRequest = options.sendRequest ?? im_v2_lib_rest.runAction;
		}
		async getMessageReadDate(messageId) {
			const {
				views
			} = await this.#sendRequest(im_v2_const.RestMethod.imV2ChatMessageTailViewers, {
				data: {
					id: messageId,
					limit: 1
				}
			}).catch(([error]) => {
				console.error('MessageAudienceService: error loading message read date', error);
				return {
					views: []
				};
			});
			return views?.[0]?.dateView ?? null;
		}
		getReactorUserIds(messageId, limit) {
			return this.#getTailUserIds(im_v2_const.RestMethod.imV2ChatMessageReactionTail, 'reactions', 'messageId', messageId, limit);
		}
		getViewerUserIds(messageId, limit) {
			return this.#getTailUserIds(im_v2_const.RestMethod.imV2ChatMessageTailViewers, 'views', 'id', messageId, limit);
		}
		async #getTailUserIds(restMethod, itemsKey, messageIdParam, messageId, limit) {
			const result = await this.#sendRequest(restMethod, {
				data: {
					[messageIdParam]: messageId,
					limit,
					includeViewedCount: 'Y'
				}
			}).catch(([error]) => {
				console.error('MessageAudienceService: error loading message audience users', error);
				return null;
			});
			if (!result) {
				return {
					userIds: [],
					viewedCount: null
				};
			}
			const users = Object.values(result.users ?? {});
			if (users.length > 0) {
				await new im_v2_lib_user.UserManager().setUsersToModel(users);
			}
			const items = result[itemsKey] ?? [];
			const viewedCount = Number.isInteger(result.viewedCount) && result.viewedCount > 0 ? result.viewedCount : null;
			return {
				userIds: [...new Set(items.map(item => item.userId))],
				viewedCount
			};
		}
	}

	// A Pull burst changes the audience of one message several times in a row - reactions of a poll,
	// a read of the same message by a whole department; one refresh per burst is enough, and it saves a
	// full menu redraw and an avatars request on every mutation.
	const AUDIENCE_BURST_DELAY = 100;
	const REACTIONS_MUTATION_PREFIX = 'messages/reactions/';
	const VIEWS_MUTATION_TYPE = 'messages/setViewedByOthers';

	// The row keeps its rendered node through updateItems() only while its key stays the same, and an
	// id-less item is keyed by its title - which changes with every new view or reaction. The node is
	// what the popover is bound to, so it must outlive the counter.
	const MESSAGE_AUDIENCE_ITEM_ID = 'message-audience';
	class MessageAudienceController {
		#context;
		#store;
		#onItemsChange;
		#audienceService;
		#popover;
		#menuInstance = null;
		#userChatReadDate = null;
		#readDateLoadFinished = false;
		#loadedAvatarIds = [];
		#loadedViewedCount = null;
		#avatarsLoadFinished = false;
		#avatarsLoadGeneration = 0;
		#storeUnsubscribe = null;
		#audienceBurstTimeoutId = null;
		#lastReactionsCount;
		constructor(options) {
			this.#context = options.context;
			this.#store = options.store;
			this.#onItemsChange = options.onItemsChange;
			this.#lastReactionsCount = this.#getReactionsCount();
			this.#audienceService = new MessageAudienceService();
			this.#popover = new MessageAudiencePopover({
				emitter: options.emitter,
				messageId: this.#context.id,
				dialogId: this.#context.dialogId,
				onClick: () => {
					im_v2_lib_analytics.Analytics.getInstance().messageContextMenu.onMessageAudienceClick(this.#context.dialogId);
				}
			});
		}
		getMenuItem() {
			if (!this.#getState().visible) {
				return null;
			}
			if (this.#isUserChat()) {
				return this.#getUserChatItem();
			}
			return this.#getGroupItem();
		}
		onMenuOpened(menuInstance) {
			this.#menuInstance = menuInstance;
			this.#subscribeToAudienceChanges();
			this.#attachPopover();
			this.#applyTitleDecorations();
			void this.#loadUserChatReadDate();
			void this.#loadAvatars();
		}
		onMenuItemsRefreshed(menuInstance) {
			this.#menuInstance = menuInstance;
			this.#attachPopover();
			this.#applyTitleDecorations();
		}
		shouldKeepMenuOpen(event) {
			return this.#popover.containsTarget(event.target);
		}
		close() {
			this.#popover.close();
			this.#menuInstance = null;
			this.#avatarsLoadGeneration++;
			this.#cancelScheduledRefresh();
			this.#storeUnsubscribe?.();
			this.#storeUnsubscribe = null;
		}
		#subscribeToAudienceChanges() {
			if (this.#storeUnsubscribe) {
				return;
			}
			this.#lastReactionsCount = this.#getReactionsCount();
			this.#storeUnsubscribe = this.#store.subscribe(this.#handleStoreMutation);
		}
		#handleStoreMutation = mutation => {
			if (!main_core.Type.isString(mutation.type)) {
				return;
			}

			// A read event of any other user arrives as one mutation for all the messages it viewed, so
			// the message is looked up in its ids. Its own counter of reactions does not move, and for a
			// message without them this is the only signal the row has.
			if (mutation.type === VIEWS_MUTATION_TYPE) {
				if (this.#isCurrentMessageViewed(mutation)) {
					this.#scheduleRefresh();
				}
				return;
			}
			if (!mutation.type.startsWith(REACTIONS_MUTATION_PREFIX)) {
				return;
			}
			const reactionsCount = this.#getReactionsCount();
			if (!this.#isCurrentMessageMutation(mutation) && reactionsCount === this.#lastReactionsCount) {
				return;
			}
			this.#lastReactionsCount = reactionsCount;
			this.#scheduleRefresh();
		};
		#scheduleRefresh() {
			this.#cancelScheduledRefresh();
			this.#audienceBurstTimeoutId = setTimeout(() => {
				this.#audienceBurstTimeoutId = null;
				this.#refreshAudience();
			}, AUDIENCE_BURST_DELAY);
		}
		#cancelScheduledRefresh() {
			if (this.#audienceBurstTimeoutId === null) {
				return;
			}
			clearTimeout(this.#audienceBurstTimeoutId);
			this.#audienceBurstTimeoutId = null;
		}
		#refreshAudience() {
			this.#loadedAvatarIds = [];
			this.#loadedViewedCount = null;
			this.#avatarsLoadFinished = false;
			this.#readDateLoadFinished = false;
			this.#onItemsChange();
			void this.#loadUserChatReadDate();
			void this.#loadAvatars();
		}
		#isCurrentMessageViewed(mutation) {
			const ids = main_core.Type.isArray(mutation.payload) ? null : mutation.payload?.ids;
			return main_core.Type.isArray(ids) && ids.some(id => Number(id) === this.#context.id);
		}
		#isCurrentMessageMutation(mutation) {
			if (main_core.Type.isArray(mutation.payload)) {
				return mutation.payload.some(item => item?.messageId === this.#context.id);
			}
			return mutation.payload?.messageId === this.#context.id;
		}
		#getState() {
			if (this.#isDeletedMessage() || !this.#isRealMessage()) {
				return {
					visible: false,
					clickable: false
				};
			}
			return getMessageAudienceState({
				isUserChat: this.#isUserChat(),
				isOwnMessage: this.#isOwnMessage(),
				viewedByOthers: this.#isViewedByOthers(),
				reactionsCount: this.#getReactionsCount()
			});
		}
		#getGroupItem() {
			const reactionsCount = this.#getReactionsCount();
			const title = buildGroupMessageAudienceTitle(this.#loadedViewedCount, reactionsCount) ?? getGroupMessageAudiencePendingTitle();
			return {
				id: MESSAGE_AUDIENCE_ITEM_ID,
				title,
				svg: this.#getAvatarStackElement()
			};
		}
		#getAvatarStackElement() {
			const userIds = this.#getAvatarUserIds();
			if (userIds.length > 0) {
				return buildMessageAudienceAvatarStack(userIds);
			}
			if (this.#avatarsLoadFinished) {
				return null;
			}
			const reactionsCount = this.#getReactionsCount();
			const knownMinimumCount = reactionsCount > 0 ? reactionsCount : 1;
			return buildMessageAudienceAvatarStackSkeleton(knownMinimumCount);
		}
		#getUserChatItem() {
			const item = {
				id: MESSAGE_AUDIENCE_ITEM_ID,
				title: buildUserChatMessageAudienceTitle(this.#userChatReadDate)
			};
			const opponentReaction = this.#getOpponentReaction();
			if (!opponentReaction) {
				return {
					...item,
					icon: ui_iconSet_api_core.Outline.DOUBLE_CHECK
				};
			}

			// The reaction of the other side replaces the read mark: the menu item renders either an
			// icon or an svg, and both of them land in the same right-hand zone of the row.
			return {
				...item,
				svg: buildOpponentReactionEmoji(opponentReaction)
			};
		}
		#getAvatarUserIds() {
			if (this.#getReactionsCount() > 0) {
				// Large reaction payloads may omit reactionUsers; fallback IDs are loaded from the reaction tail.
				const reactionsData = this.#store.getters['messages/reactions/getByMessageId'](this.#context.id);
				const userIds = collectReactorUserIds(reactionsData?.reactionUsers);
				if (userIds.length > 0) {
					return userIds;
				}
			}
			return this.#loadedAvatarIds;
		}
		async #loadUserChatReadDate() {
			if (!this.#isUserChat() || !this.getMenuItem()) {
				return;
			}
			const rawDate = await this.#audienceService.getMessageReadDate(this.#context.id);
			if (!this.#isMenuActual()) {
				return;
			}

			// Refresh even without a date so the waiting state is taken off instead of shimmering forever.
			this.#readDateLoadFinished = true;
			if (rawDate) {
				this.#userChatReadDate = im_v2_lib_dateFormatter.DateFormatter.formatReadDate(im_v2_lib_utils.Utils.date.cast(rawDate));
			}
			this.#onItemsChange();
		}
		async #loadAvatars() {
			const generation = ++this.#avatarsLoadGeneration;
			const needAvatars = !this.#isUserChat() && this.#getState().visible && this.#getAvatarUserIds().length === 0;
			if (!needAvatars) {
				this.#avatarsLoadFinished = true;
				return;
			}
			const {
				id: messageId
			} = this.#context;
			const withReactions = this.#getReactionsCount() > 0;
			this.#avatarsLoadFinished = false;
			const {
				userIds,
				viewedCount
			} = withReactions ? await this.#audienceService.getReactorUserIds(messageId, MAX_STACK_AVATARS) : await this.#audienceService.getViewerUserIds(messageId, MAX_STACK_AVATARS);
			if (generation !== this.#avatarsLoadGeneration || !this.#isMenuActual()) {
				return;
			}
			this.#avatarsLoadFinished = true;
			this.#loadedAvatarIds = userIds;
			this.#loadedViewedCount = viewedCount;
			// Refresh even if no avatars were loaded so the skeleton stack is removed.
			this.#onItemsChange();
		}

		// a lazy load response may arrive after the menu was closed or reopened for another message
		#isMenuActual() {
			return Boolean(this.#menuInstance);
		}
		#attachPopover() {
			const row = this.#getRowElement();
			if (!row || !this.#getState().clickable) {
				return;
			}
			this.#popover.attach(row);
		}
		#applyTitleDecorations() {
			const row = this.#getRowElement();
			if (!row) {
				return;
			}
			if (this.#isUserChat()) {
				setOpponentReactionHeart(row, this.#getOpponentReaction() !== null);
				const reservedWidth = reserveMessageAudienceTitleWidth(row, this.#getUserChatTitleCandidates());
				setMessageAudienceTitleSkeleton(row, this.#isUserChatTitlePending(), reservedWidth);
				return;
			}
			setMessageAudienceTitleSkeleton(row, this.#isGroupTitlePending());
		}

		// The read date lies between the date of the message and now, and of the formatter shapes in
		// that range the widest one is what the row has to fit: a place reserved by the shorter one
		// still moves the menu when the date arrives.
		#getUserChatTitleCandidates() {
			const dates = [new Date(), this.#context.date].filter(date => main_core.Type.isDate(date));
			return dates.map(date => {
				return buildUserChatMessageAudienceTitle(im_v2_lib_dateFormatter.DateFormatter.formatReadDate(date));
			});
		}
		#isUserChatTitlePending() {
			return this.#userChatReadDate === null && this.#readDateLoadFinished === false;
		}
		#isGroupTitlePending() {
			return this.#getReactionsCount() === 0 && this.#loadedViewedCount === null && this.#avatarsLoadFinished === false;
		}
		#getRowElement() {
			if (!this.#menuInstance || !this.getMenuItem()) {
				return null;
			}

			// the message audience section is always the last one, so its single item is the last rendered item
			const items = this.#menuInstance.getPopupContainer().querySelectorAll('.ui-popup-menu-item');
			return items.length > 0 ? items[items.length - 1] : null;
		}
		#isUserChat() {
			const dialog = this.#store.getters['chats/get'](this.#context.dialogId, true);
			return dialog.type === im_v2_const.ChatType.user;
		}
		#isOwnMessage() {
			return this.#context.authorId === im_v2_application_core.Core.getUserId();
		}
		#isDeletedMessage() {
			return this.#context.isDeleted;
		}
		#isRealMessage() {
			return this.#store.getters['messages/isRealMessage'](this.#context.id);
		}

		// The context is a copy of the message made when the menu was opened, and the first viewer is
		// exactly what makes the row appear, so the flag is read from the store every time.
		#isViewedByOthers() {
			const message = this.#store.getters['messages/getById'](this.#context.id);
			return message?.viewedByOthers === true;
		}
		#getOpponentReaction() {
			const reactionsData = this.#store.getters['messages/reactions/getByMessageId'](this.#context.id);
			return getOpponentReaction(reactionsData);
		}
		#getReactionsCount() {
			return this.#store.getters['messages/reactions/getTotalCountByMessageId'](this.#context.id);
		}
	}

	class MessageMenuReactionPanel {
		#picker = null;
		#onSelect;
		constructor(options) {
			this.#onSelect = options.onSelect;
		}
		show(target) {
			this.#picker = new ui_reaction_picker.ReactionPicker({
				target,
				alignTargetLeft: true,
				accessibilityTarget: null
			});
			this.#picker.subscribe(ui_reaction_picker.ReactionPickerEvents.select, event => {
				const {
					reaction
				} = event.getData();
				this.#onSelect(reaction);
			});
			this.#picker.show();
		}
		adjustPosition() {
			if (this.#picker?.isShown()) {
				this.#picker.adjustPosition();
			}
		}
		destroy() {
			if (!this.#picker) {
				return;
			}
			this.#picker.hide();
			this.#picker = null;
		}
	}

	exports.MessageAudienceController = MessageAudienceController;
	exports.MessageMenuReactionPanel = MessageMenuReactionPanel;

})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX, BX.UI.IconSet, BX.Messenger.v2.Application, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.UI.System, BX.UI.Reaction.Item, window, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.UI.Reaction.Picker);
//# sourceMappingURL=message-menu-audience.bundle.js.map
