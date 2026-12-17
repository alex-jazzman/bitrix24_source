/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
this.BX.Messenger.v2.Component = this.BX.Messenger.v2.Component || {};
(function (exports, main_core, main_core_events, main_popup, ui_a11y, ui_vue3, pull_vue3_status, im_v2_application_core, im_v2_component_elements_guestNamePopup, im_v2_component_entitySelector, im_v2_component_messageList, im_v2_const, im_v2_lib_guest, im_v2_lib_analytics, im_v2_lib_call, im_v2_lib_channel, im_v2_lib_layout, im_v2_lib_logger, im_v2_lib_menu, im_v2_lib_notifier, im_v2_lib_permission, im_v2_provider_service_chat, im_v2_provider_service_message, im_v2_lib_rest, im_v2_provider_service_dateNavigation, im_v2_lib_demo, im_v2_lib_animation, im_v2_lib_counter, im_v2_lib_a11y, ui_vue3_components_button, ui_system_typography_vue, im_v2_lib_escManager, im_v2_lib_parser, ui_iconSet_api_vue, ui_iconSet_outline, im_v2_lib_dateFormatter, im_v2_component_elements_avatar, ui_system_chip_vue, ui_system_input_vue, im_v2_lib_quote, im_v2_lib_utils, im_v2_component_elements_popup) {
	'use strict';

	const DEBOUNCE_TIME = 50;
	class AnchorService {
		#store;
		messagesToRead = new Set();
		#timerBeforeSendRequest = null;
		constructor() {
			this.#store = im_v2_application_core.Core.getStore();
		}
		readChatAnchors(chatId) {
			im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatAnchorRead, {
				data: {
					chatId
				}
			}).then(() => {
				this.#store.dispatch('messages/anchors/removeChatAnchors', chatId);
			}).catch(error => {
				console.error('AnchorService: read chat anchors error', error);
			});
		}
		debouncedReadMessageAnchors(messageId) {
			this.messagesToRead.add(messageId);
			this.#store.dispatch('messages/anchors/removeUserAnchorsFromMessage', messageId);
			if (this.#timerBeforeSendRequest) {
				clearTimeout(this.#timerBeforeSendRequest);
				this.#timerBeforeSendRequest = null;
			}
			this.#timerBeforeSendRequest = setTimeout(() => {
				return this.#batchReadMessageAnchors();
			}, DEBOUNCE_TIME);
			return Promise.resolve();
		}
		#batchReadMessageAnchors() {
			if (this.messagesToRead.size === 0) {
				return;
			}
			im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2AnchorRead, {
				data: {
					messageIds: [...this.messagesToRead]
				}
			}).catch(error => {
				console.error('AnchorService: read anchor error', error);
			});
			this.messagesToRead.clear();
		}
	}

	class DateNavigationManager {
		#goToMessage;
		#queue = Promise.resolve();
		#latestRequestId = 0;
		constructor(goToMessage) {
			this.#goToMessage = goToMessage;
		}
		goToDate(dialogId, date) {
			const requestId = ++this.#latestRequestId;
			const navigation = this.#queue.catch(() => {}).then(() => this.#navigate(dialogId, date, requestId));
			this.#queue = navigation;
			return navigation;
		}
		async #navigate(dialogId, date, requestId) {
			if (requestId !== this.#latestRequestId) {
				return;
			}
			const {
				message,
				errorCode
			} = await im_v2_provider_service_dateNavigation.DateNavigationService.resolveDate(dialogId, date);
			if (requestId !== this.#latestRequestId) {
				return;
			}
			if (!message) {
				im_v2_lib_notifier.Notifier.message.onDateNavigationError(errorCode);
				return;
			}
			await this.#goToMessage(message.messageId);
		}
	}

	const HIGHLIGHT_CLASS = 'bx-im-dialog-chat__highlighted';
	const HIGHLIGHT_DURATION = 1600;

	// One flash for the whole chat: the message and the group of a day share the class and the timer,
	// so a new jump carries the light onto itself instead of stacking a second timer over it.
	class HighlightManager {
		#element = null;
		#timeoutId = null;
		show(element) {
			if (!element?.isConnected) {
				return false;
			}
			this.clear();
			main_core.Dom.addClass(element, HIGHLIGHT_CLASS);
			this.#element = element;
			this.#timeoutId = setTimeout(() => this.clear(), HIGHLIGHT_DURATION);
			return true;
		}
		clear() {
			clearTimeout(this.#timeoutId);
			this.#timeoutId = null;
			if (!this.#element) {
				return;
			}
			main_core.Dom.removeClass(this.#element, HIGHLIGHT_CLASS);
			this.#element = null;
		}
	}

	const MESSAGES_TAG_PREFIX = 'IM_PUBLIC_';
	const COMMENTS_TAG_PREFIX = 'IM_PUBLIC_COMMENT_';
	// The server drops a watch older than 32 minutes (CPullWatch::CheckExpireAgent), while the pull client
	// renews the tags of its queue once in 29 minutes (TagWatcher.watchUpdateInterval) and stops renewing
	// a tag as soon as the chat is left. Skipping the request is safe only inside the gap between the two:
	// a watch this fresh is guaranteed to outlive the wait for the next renewal of the client.
	const WATCH_REQUEST_INTERVAL = 3 * 60 * 1000;
	class PullWatchManager {
		#dialog;
		#pullClient;

		// static: every dialog creates its own manager, but the watch of a chat is one for the whole session
		static #nextWatchRequestAllowedAt = new Map();
		constructor(dialogId) {
			this.#dialog = im_v2_application_core.Core.getStore().getters['chats/get'](dialogId, true);
			this.#pullClient = im_v2_application_core.Core.getPullClient();
		}
		subscribe() {
			if (this.#isChannel()) {
				this.#watchTags({
					withMessages: true,
					withComments: true
				});
				return;
			}
			if (this.#isCommentsChat() || this.#isDemoChat()) {
				return;
			}

			// A guest of an open chat has no relation, so messages of the chat reach them by tag only.
			// A thread-capable parent adds the comment tag: thread events travel by the tag of the parent
			// (EVENT-01), and the web client has no delta sync to fall back on.
			const withMessages = this.#isGuest();
			const withComments = im_v2_lib_channel.ThreadManager.areThreadsAvailable(this.#dialog.dialogId);
			if (!withMessages && !withComments) {
				return;
			}
			this.#watchTags({
				withMessages,
				withComments
			});
		}
		unsubscribe() {
			this.#pullClient.clearWatch(`${MESSAGES_TAG_PREFIX}${this.#dialog.chatId}`);
			this.#pullClient.clearWatch(`${COMMENTS_TAG_PREFIX}${this.#dialog.chatId}`);
		}
		#watchTags({
			withMessages,
			withComments
		}) {
			this.#requestWatchStart();
			if (withMessages) {
				this.#pullClient.extendWatch(`${MESSAGES_TAG_PREFIX}${this.#dialog.chatId}`);
			}
			if (withComments) {
				this.#pullClient.extendWatch(`${COMMENTS_TAG_PREFIX}${this.#dialog.chatId}`);
			}
		}
		#requestWatchStart() {
			const {
				dialogId
			} = this.#dialog;
			if (Date.now() < (PullWatchManager.#nextWatchRequestAllowedAt.get(dialogId) ?? 0)) {
				return;
			}
			PullWatchManager.#nextWatchRequestAllowedAt.set(dialogId, Date.now() + WATCH_REQUEST_INTERVAL);
			im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatExtendPullWatch, {
				data: {
					dialogId
				}
			}).catch(error => {
				// a silent refusal costs the whole session its realtime in threads and open chats, so a
				// failed attempt must not hold the interval
				PullWatchManager.#nextWatchRequestAllowedAt.delete(dialogId);
				im_v2_lib_logger.Logger.error('PullWatchManager: could not extend the pull watch', dialogId, error);
			});
		}
		#isGuest() {
			return this.#dialog?.role === im_v2_const.UserRole.guest;
		}
		#isDemoChat() {
			return im_v2_lib_demo.DemoChatBuilder.isDemoDialogId(this.#dialog?.dialogId);
		}
		#isChannel() {
			return im_v2_lib_channel.ChannelManager.isChannel(this.#dialog?.dialogId);
		}
		#isCommentsChat() {
			return this.#dialog?.type === im_v2_const.ChatType.comment;
		}
	}

	// a position further than this from the one we wrote ourselves was set by someone else
	const EXTERNAL_SCROLL_TOLERANCE = 1;

	// handed to Animation in place of the element, so every animated write goes through here
	class ProgrammaticScrollPosition {
		#container;
		#lastWritten = null;
		#onWrite;
		constructor(container, onWrite = () => {}) {
			this.#container = container;
			this.#onWrite = onWrite;
		}

		// the browser clamps the write, so the value is read back rather than remembered as asked for
		set scrollTop(value) {
			this.#container.scrollTop = value;
			this.#lastWritten = this.#container.scrollTop;
			this.#onWrite();
		}
		get scrollTop() {
			return this.#container.scrollTop;
		}
		forget() {
			this.#lastWritten = null;
		}
		wasMovedByOthers() {
			if (this.#lastWritten === null) {
				return false;
			}
			return Math.abs(this.#container.scrollTop - this.#lastWritten) > EXTERNAL_SCROLL_TOLERANCE;
		}
	}

	const EVENT_NAMESPACE = 'BX.Messenger.v2.Dialog.ScrollManager';
	const BOTTOM_POSITION_THRESHOLD = 40;
	class ScrollManager extends main_core_events.EventEmitter {
		messageListElement = null;
		isScrolling = false;
		currentScroll = 0;
		lastScroll = 0;
		chatIsScrolledUp = false;
		scrollButtonClicked = false;
		startScrollNeeded = true;
		#resizeObserver = null;
		#lastContainerHeight = 0;
		#activeAnimation = null;
		#resolveActiveScroll = null;
		#animatingToBottom = false;
		#programmaticPosition = null;
		#clearScrollFlagFrameId = null;

		// The resize cannot be asked for this instead - by then the window is already shorter, and a shrink of
		// a couple of dozen pixels turns the answer over
		// (im/.ai/knowledge-base/architecture/web-frontend/architecture.md)
		#wasAtContentBottom = false;
		static events = {
			onScrollTriggerUp: 'onScrollTriggerUp',
			onScrollTriggerDown: 'onScrollTriggerDown',
			onScrollThresholdPass: 'onScrollThresholdPass'
		};
		static scrollPosition = {
			messageTop: 'messageTop',
			messageBottom: 'messageBottom',
			messageCenter: 'messageCenter'
		};
		static FLOATING_DATE_OFFSET = 52;
		constructor() {
			super();
			this.setEventNamespace(EVENT_NAMESPACE);
		}
		setContainer(container) {
			this.container = container;
			this.#programmaticPosition = new ProgrammaticScrollPosition(container, this.#markWasAtContentBottom);
		}
		setMessageListElement(element) {
			this.messageListElement = element;
		}
		getContentScrollHeight() {
			return this.container.scrollHeight;
		}

		// Not clamped at zero: content shorter than the window answers with a negative number, and the
		// correction after a history addition takes the difference of two answers.
		getAvailableScrollHeight() {
			return this.getContentScrollHeight() - this.container.clientHeight;
		}
		observeResize() {
			if (this.#resizeObserver || !this.container) {
				return;
			}
			this.#lastContainerHeight = this.container.clientHeight;
			this.#resizeObserver = new ResizeObserver(this.#handleContainerResize);
			this.#resizeObserver.observe(this.container);
		}

		// An empty scrollable area of its own instead of the chat's: whatever comes back after the chat
		// closed reads zeroes and moves nothing, and no reader has to ask whether there is one at all.
		destroy() {
			this.cancelAnimatedScroll();
			if (this.#clearScrollFlagFrameId !== null) {
				cancelAnimationFrame(this.#clearScrollFlagFrameId);
				this.#clearScrollFlagFrameId = null;
			}
			this.#resizeObserver?.disconnect();
			this.#resizeObserver = null;
			this.setContainer(document.createElement('div'));
			this.setMessageListElement(null);
			this.#wasAtContentBottom = false;
		}
		#handleContainerResize = () => {
			const newHeight = this.container.clientHeight;
			const heightDecreased = newHeight < this.#lastContainerHeight;
			this.#lastContainerHeight = newHeight;
			if (!heightDecreased || !this.#shouldStickToBottomOnResize()) {
				return;
			}
			this.scrollToBottom();
		};

		// Whatever shrank the window, the feed follows the end of the conversation if, and only if, it stood at
		// that end. A chat with a scroll of its own answers for the position it holds, and that answer is first.
		#shouldStickToBottomOnResize() {
			return this.#wasAtContentBottom && !this.keepsItsPosition();
		}
		#markWasAtContentBottom = () => {
			this.#wasAtContentBottom = this.isAtContentBottom();
		};
		onScroll(event) {
			if (!event.target) {
				return;
			}
			this.currentScroll = event.target.scrollTop;
			const isScrollingDown = this.lastScroll < this.currentScroll;
			const isScrollingUp = !isScrollingDown;
			if (!this.isScrolling) {
				if (isScrollingUp) {
					this.scrollButtonClicked = false;
				}
				const SCROLLING_THRESHOLD = 1500;
				const leftSpaceBottom = this.#distanceToContentBottom();
				if (isScrollingDown && this.isStartScrollCompleted() && leftSpaceBottom < SCROLLING_THRESHOLD) {
					this.emit(ScrollManager.events.onScrollTriggerDown);
				} else if (isScrollingUp && this.currentScroll <= SCROLLING_THRESHOLD) {
					this.emit(ScrollManager.events.onScrollTriggerUp);
				}
			}
			this.lastScroll = this.currentScroll;
			this.checkIfChatIsScrolledUp();
		}

		// Called straight from the container's scroll event, before the debounced onScroll: the
		// programmatic-scroll flag lives one animation frame, and by the time the debounced handler
		// runs it is long cleared, so a move the manager made itself would read as a user gesture.
		onRawScroll() {
			const movedByOthers = this.#cancelAnimationIfMovedByOthers();

			// a position the manager did not write is by definition not its own movement, and the
			// cancel above keeps the programmatic flag up until the next frame
			const movedByUser = movedByOthers || !this.isProgrammaticScroll();
			if (movedByUser) {
				// the feed is where somebody else put it, and this is the last word on where it stands until it
				// is moved again; a scroll event of the manager's own write is not asked, see the field above
				this.#markWasAtContentBottom();
				this.onMovedByUser();
			}
		}
		onMovedByUser() {}
		isProgrammaticScroll() {
			return this.isScrolling;
		}
		checkIfChatIsScrolledUp() {
			const SCROLLED_UP_THRESHOLD = 400;
			const availableScrollHeight = this.getAvailableScrollHeight();
			const newFlag = this.currentScroll + SCROLLED_UP_THRESHOLD < availableScrollHeight;
			if (newFlag !== this.chatIsScrolledUp) {
				this.emit(ScrollManager.events.onScrollThresholdPass, newFlag);
			}
			this.chatIsScrolledUp = newFlag;
		}
		scrollToBottom() {
			im_v2_lib_logger.Logger.warn('Dialog: ScrollManager: scroll to bottom');
			this.forceScrollTo(this.getAvailableScrollHeight());
		}
		animatedScrollToBottom() {
			im_v2_lib_logger.Logger.warn('Dialog: ScrollManager: animated scroll to bottom');
			this.animatedScrollTo(this.getAvailableScrollHeight(), {
				toBottom: true
			});
		}
		scrollToMessage(messageId, params = {}) {
			im_v2_lib_logger.Logger.warn('Dialog: ScrollManager: scroll to message - ', messageId);
			const element = this.getDomElementById(messageId);
			if (!element) {
				im_v2_lib_logger.Logger.warn('Dialog: ScrollManager: message not found - ', messageId);
				return;
			}
			const scrollPosition = this.getScrollPosition(element, params);
			this.forceScrollTo(scrollPosition);
		}
		setStartScrollNeeded(flag) {
			this.startScrollNeeded = flag;
			if (!flag) {
				// Nobody writes the position when the start scroll moves nothing, so without a reading here the
				// feed would answer "I was not at the end" for the rest of its life
				this.#markWasAtContentBottom();
			}
		}
		isStartScrollCompleted() {
			if (!this.startScrollNeeded) {
				return true;
			}
			return this.lastScroll > 0;
		}
		animatedScrollToMessage(messageId, params = {}) {
			im_v2_lib_logger.Logger.warn('Dialog: ScrollManager: animated scroll to message - ', messageId);
			const element = this.getDomElementById(messageId);
			if (!element) {
				im_v2_lib_logger.Logger.warn('Dialog: ScrollManager: message not found - ', messageId);
				return Promise.resolve();
			}
			const scrollPosition = this.getScrollPosition(element, params);
			return this.animatedScrollTo(scrollPosition);
		}
		forceScrollTo(position) {
			im_v2_lib_logger.Logger.warn('Dialog: ScrollManager: Force scroll to - ', position);
			this.cancelAnimatedScroll();
			this.#markProgrammaticScrollStart();
			this.container.scroll({
				top: position,
				behavior: 'instant'
			});
			this.#markWasAtContentBottom();
			this.#markProgrammaticScrollEnd();
		}

		// Programmatic relative scroll: shift scrollTop by delta under the programmatic-scroll flag, so the
		// resulting scroll event is not misread as a user gesture (mirrors forceScrollTo's flag handling).
		adjustScrollBy(delta) {
			this.#markProgrammaticScrollStart();
			this.container.scrollTop += delta;
			this.#markWasAtContentBottom();
			this.#markProgrammaticScrollEnd();
		}
		adjustScrollOnHistoryAddition(oldAvailableScrollHeight) {
			im_v2_lib_logger.Logger.warn('Dialog: ScrollManager: Adjusting scroll after history addition');
			const newScrollPosition = this.container.scrollTop + this.getAvailableScrollHeight() - oldAvailableScrollHeight;
			this.forceScrollTo(newScrollPosition);
		}
		animatedScrollTo(position, {
			toBottom = false
		} = {}) {
			im_v2_lib_logger.Logger.warn('Dialog: ScrollManager: Animated scroll to - ', position);
			this.cancelAnimatedScroll();
			if (this.prefersReducedMotion()) {
				this.forceScrollTo(position);
				return Promise.resolve();
			}
			return new Promise(resolve => {
				this.#markProgrammaticScrollStart();
				this.#animatingToBottom = toBottom;
				this.#resolveActiveScroll = resolve;
				this.#activeAnimation = im_v2_lib_animation.Animation.start({
					start: this.container.scrollTop,
					end: position,
					element: this.#programmaticPosition,
					elementProperty: 'scrollTop',
					callback: () => {
						this.checkIfChatIsScrolledUp();
						this.#finalizeScrollAnimation();
					}
				});
			});
		}
		cancelAnimatedScroll() {
			if (!this.#activeAnimation) {
				return;
			}
			this.#activeAnimation.cancel();
			this.#finalizeScrollAnimation();
		}

		// The cause of an outside move does not matter - the manager stops leading and lets geometry
		// decide again.
		#cancelAnimationIfMovedByOthers() {
			if (!this.#animatingToBottom || !this.#programmaticPosition.wasMovedByOthers()) {
				return false;
			}
			im_v2_lib_logger.Logger.warn('Dialog: ScrollManager: the feed was moved from outside, stopping the animated scroll');
			this.cancelAnimatedScroll();
			return true;
		}
		#finalizeScrollAnimation() {
			const resolve = this.#resolveActiveScroll;
			this.#activeAnimation = null;
			this.#resolveActiveScroll = null;
			this.#animatingToBottom = false;
			this.#programmaticPosition.forget();
			this.#markProgrammaticScrollEnd();
			resolve?.();
		}
		#markProgrammaticScrollStart() {
			if (this.#clearScrollFlagFrameId !== null) {
				cancelAnimationFrame(this.#clearScrollFlagFrameId);
				this.#clearScrollFlagFrameId = null;
			}
			this.isScrolling = true;
		}
		#markProgrammaticScrollEnd() {
			if (this.#clearScrollFlagFrameId !== null) {
				cancelAnimationFrame(this.#clearScrollFlagFrameId);
			}
			this.#clearScrollFlagFrameId = requestAnimationFrame(() => {
				this.#clearScrollFlagFrameId = null;
				this.isScrolling = false;
			});
		}
		prefersReducedMotion() {
			return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
		}
		isAtTheTop() {
			return this.container.scrollTop === 0;
		}
		isAtOrBelowContentBottom() {
			return this.#distanceToContentBottom() < BOTTOM_POSITION_THRESHOLD;
		}
		isAtContentBottom() {
			return Math.abs(this.#distanceToContentBottom()) < BOTTOM_POSITION_THRESHOLD;
		}

		// A running animation to the bottom counts as being there: a block landing mid-flight retargets
		// it instead of being dropped for the distance the animation has not covered yet.
		shouldFollowNewContent() {
			if (this.keepsItsPosition()) {
				return false;
			}
			return this.#animatingToBottom || this.isAtContentBottom();
		}

		// Does the chat hold a position that new content must not drag it off? An ordinary chat holds none,
		// geometry alone decides where it stands.
		keepsItsPosition() {
			return false;
		}
		keepsContentAtBottom() {
			return true;
		}
		#distanceToContentBottom() {
			return this.getAvailableScrollHeight() - this.container.scrollTop;
		}
		getDomElementById(id) {
			return this.container.querySelector(`[data-id="${id}"]`);
		}
		getScrollPosition(element, params = {}) {
			const MESSAGE_BOTTOM_OFFSET = 100;
			const {
				withDateOffset = true,
				position = ScrollManager.scrollPosition.messageTop
			} = params;
			const offset = withDateOffset ? -ScrollManager.FLOATING_DATE_OFFSET : -10;
			let scrollPosition = element.offsetTop + offset;
			if (position === ScrollManager.scrollPosition.messageBottom) {
				scrollPosition += element.clientHeight - MESSAGE_BOTTOM_OFFSET;
			} else if (position === ScrollManager.scrollPosition.messageCenter && this.container.clientHeight > element.clientHeight) {
				scrollPosition = scrollPosition - this.container.clientHeight / 2 + element.clientHeight / 2;
			}
			return scrollPosition;
		}
	}

	class VisibleMessagesManager {
		#visibleMessages = new Set();
		setMessageAsVisible(messageId) {
			this.#visibleMessages.add(messageId);
		}
		setMessageAsNotVisible(messageId) {
			this.#visibleMessages.delete(messageId);
		}
		getVisibleMessages() {
			return [...this.#visibleMessages];
		}
		getFirstMessageId() {
			if (this.#visibleMessages.size === 0) {
				return 0;
			}
			const [firstVisibleMessage] = [...this.#visibleMessages].sort((a, b) => a - b);
			return firstVisibleMessage;
		}
	}

	const FloatButtonColor = Object.freeze({
		accent: 'accent',
		alert: 'alert',
		success: 'success'
	});
	const FloatButtonIcon = Object.freeze({
		chevronDown: 'chevron-down',
		heart: 'heart',
		atSymbol: 'at-symbol',
		comment: 'comment'
	});

	// @vue/component
	const FloatButton = {
		name: 'FloatButton',
		props: {
			counter: {
				type: Number,
				default: 0
			},
			color: {
				type: String,
				required: false,
				default: FloatButtonColor.accent,
				validator: value => {
					return Object.values(FloatButtonColor).includes(value);
				}
			},
			icon: {
				type: String,
				required: true,
				validator: value => {
					return Object.values(FloatButtonIcon).includes(value);
				}
			},
			// Only a name makes the button native: a Tab stop a screen reader cannot name is worse than none.
			ariaLabel: {
				type: String,
				default: null
			}
		},
		computed: {
			isNativeButton() {
				return Boolean(this.ariaLabel);
			},
			// The glyph and the counter are decoration beside the name: left in the tree of a named button,
			// they would only be read out after it as a bare number.
			decorationHidden() {
				return this.isNativeButton ? true : null;
			},
			buttonClassname() {
				return ['bx-im-dialog-chat__float-button', `--color-${this.color}`, `--icon-${this.icon}`];
			},
			formattedCounter() {
				if (this.counter === 0) {
					return '';
				}
				return im_v2_lib_counter.CounterManager.formatCounter(this.counter);
			}
		},
		// Explicit tabindex: without full keyboard access in the OS, WebKit skips a bare button on Tab.
		template: `
		<component
			:is="isNativeButton ? 'button' : 'div'"
			:class="buttonClassname"
			:type="isNativeButton ? 'button' : null"
			:tabindex="isNativeButton ? 0 : null"
			:aria-label="ariaLabel"
		>
			<span class="bx-im-dialog-chat__float-button_icon" :aria-hidden="decorationHidden"></span>
			<span v-if="counter" class="bx-im-dialog-chat__float-button_counter" :aria-hidden="decorationHidden">
				{{ formattedCounter }}
			</span>
		</component>
	`
	};

	// @vue/component
	const ScrollButton = {
		name: 'ScrollButton',
		components: {
			FloatButton
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			chatCounter() {
				return this.$store.getters['counters/getCounterByChatId'](this.dialog.chatId);
			},
			floatButtonProps() {
				return {
					color: FloatButtonColor.accent,
					icon: FloatButtonIcon.chevronDown,
					counter: this.chatCounter
				};
			}
		},
		template: `
		<FloatButton v-bind="floatButtonProps" />
	`
	};

	const ReactionsButton = {
		name: 'ReactionsButton',
		components: {
			FloatButton
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			reactionCounter() {
				return this.$store.getters['messages/anchors/getCounterInChatByType'](this.dialog.chatId, im_v2_const.AnchorType.reaction);
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			floatButtonProps() {
				return {
					color: FloatButtonColor.alert,
					icon: FloatButtonIcon.heart,
					counter: this.reactionCounter
				};
			}
		},
		template: `
		<FloatButton v-bind="floatButtonProps" />
	`
	};

	// @vue/component
	const MentionsButton = {
		name: 'MentionsButton',
		components: {
			FloatButton
		},
		props: {
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			mentionCounter() {
				return this.$store.getters['messages/anchors/getCounterInChatByType'](this.dialog.chatId, im_v2_const.AnchorType.mention);
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			floatButtonProps() {
				return {
					color: FloatButtonColor.accent,
					icon: FloatButtonIcon.atSymbol,
					counter: this.mentionCounter
				};
			}
		},
		template: `
		<FloatButton v-bind="floatButtonProps" />
	`
	};

	// @vue/component
	const FloatButtons = {
		components: {
			ScrollButton,
			ReactionsButton,
			MentionsButton
		},
		props: {
			dialogId: {
				type: String,
				default: ''
			},
			isScrolledUp: {
				type: Boolean,
				required: false,
				default: false
			}
		},
		emits: ['scrollButtonClick', 'reactionsButtonClick', 'mentionsButtonClick'],
		computed: {
			dialogInited() {
				return this.dialog.inited;
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			showScrollButton() {
				return this.isScrolledUp || this.dialog.hasNextPage;
			},
			showMentionsButton() {
				return this.dialogInited && this.$store.getters['messages/anchors/getCounterInChatByType'](this.dialog.chatId, im_v2_const.AnchorType.mention);
			},
			showReactionsButton() {
				return this.dialogInited && this.$store.getters['messages/anchors/getCounterInChatByType'](this.dialog.chatId, im_v2_const.AnchorType.reaction);
			},
			hasAdditionalButtonSlot() {
				const slot = this.$slots['additional-float-button'];
				if (!slot) {
					return false;
				}
				const slotChildren = slot();

				/**
				 * Check that slot has empty content.
				 * Used for case when parent component passes a slot to this slot
				 * This is important for the animation to work correctly
				 */
				return slotChildren[0]?.children.length > 0;
			}
		},
		methods: {
			onReactionsButtonClick() {
				this.$emit('reactionsButtonClick');
			},
			onMentionsButtonClick() {
				this.$emit('mentionsButtonClick');
			},
			onScrollButtonClick() {
				this.$emit('scrollButtonClick');
			}
		},
		template: `
		<TransitionGroup
			name="float-button-transition"
			tag="div"
			class="bx-im-dialog-chat__float-buttons"
		>
			<div
				v-if="showReactionsButton"
				key="reaction"
				class="bx-im-dialog-chat__float-buttons_button"
			>
				<ReactionsButton :dialogId="dialogId" @click="onReactionsButtonClick" />
			</div>
			<div
				v-if="showMentionsButton"
				key="mention"
				class="bx-im-dialog-chat__float-buttons_button"
			>
				<MentionsButton :dialogId="dialogId" @click="onMentionsButtonClick" />
			</div>
			<div
				v-if="hasAdditionalButtonSlot"
				key="additionalButton"
				class="bx-im-dialog-chat__float-buttons_button"
			>
				<slot name="additional-float-button"></slot>
			</div>
			<div
				v-if="showScrollButton"
				key="scroll"
				class="bx-im-dialog-chat__float-buttons_button"
			>
				<ScrollButton :dialogId="dialogId" @click="onScrollButtonClick" />
			</div>
		</TransitionGroup>
	`
	};

	function toEntry(message, isPersonal) {
		return {
			messageId: message.id,
			isPersonal
		};
	}

	/**
	 * @description
	 * Merges the two blocks into the sequence the header steps through. Both come in the order of the
	 * server (messageId DESC), so this is a stable merge and never a sort. On an equal messageId the
	 * common entry goes first.
	 */
	function mergeByMessageIdDesc(commonPins, personalPins) {
		const sequence = [];
		let commonIndex = 0;
		let personalIndex = 0;
		while (commonIndex < commonPins.length && personalIndex < personalPins.length) {
			if (personalPins[personalIndex].id > commonPins[commonIndex].id) {
				sequence.push(toEntry(personalPins[personalIndex], true));
				personalIndex++;
			} else {
				sequence.push(toEntry(commonPins[commonIndex], false));
				commonIndex++;
			}
		}
		while (commonIndex < commonPins.length) {
			sequence.push(toEntry(commonPins[commonIndex], false));
			commonIndex++;
		}
		while (personalIndex < personalPins.length) {
			sequence.push(toEntry(personalPins[personalIndex], true));
			personalIndex++;
		}
		return sequence;
	}

	// The record leaves the screen by its own press, so the focus is moved on before the press is
	// reported: to a neighbour of the block, or to the panel when the record has no neighbour left.
	const UNPIN_CONTROL_SELECTOR = '.bx-im-dialog-chat__pinned_icon-item-unpin';
	const LIST_SELECTOR = '[data-testid="im-pinned-list"]';
	// The mark rides next to the name, so it is the size of the line and not of the avatar.
	const MARK_ICON_SIZE$1 = 16;

	// @vue/component
	const PinnedMessage = {
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			MessageAvatar: im_v2_component_elements_avatar.MessageAvatar,
			Text2Xs: ui_system_typography_vue.Text2Xs
		},
		props: {
			message: {
				type: Object,
				required: true
			},
			isPersonal: {
				type: Boolean,
				required: true
			},
			showUnpinIcon: {
				type: Boolean,
				required: true
			},
			// Already trimmed and lowercased by the panel; the record marks it inside its own preview.
			query: {
				type: String,
				default: ''
			},
			// Where the match starts, counted by the panel over the index it already lowercased; -1 when
			// there is nothing to mark in this record.
			matchFrom: {
				type: Number,
				default: -1
			}
		},
		emits: ['messageClick', 'messageUnpin'],
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			Outline: () => ui_iconSet_api_vue.Outline,
			MARK_ICON_SIZE: () => MARK_ICON_SIZE$1,
			// The list holds the pins of the whole chat, so a record of the reader's own message is named:
			// without it the same avatar and name read as somebody else's.
			isOwnMessage() {
				return this.authorId === im_v2_application_core.Core.getUserId();
			},
			typedMessage() {
				return this.message;
			},
			text() {
				return im_v2_lib_parser.Parser.purifyMessage(this.typedMessage);
			},
			// Three text nodes and never markup: Vue escapes each of them, so the message brings no markup
			// of its own and no encoding is done here.
			textParts() {
				const text = this.text;
				const from = this.matchFrom;
				if (from === -1 || this.query.length === 0) {
					return {
						before: text,
						match: '',
						after: ''
					};
				}
				const to = from + this.query.length;
				return {
					before: text.slice(0, from),
					match: text.slice(from, to),
					after: text.slice(to)
				};
			},
			// The date of the message and not the date the mark was put on it: the mobile list shows the
			// same one.
			date() {
				return im_v2_lib_dateFormatter.DateFormatter.formatByTemplate(this.typedMessage.date, im_v2_lib_dateFormatter.DateTemplate.recent);
			},
			authorId() {
				return this.typedMessage.authorId;
			},
			author() {
				return this.$store.getters['users/get'](this.authorId);
			},
			// A phrase and not a colour, since the mark is the only thing that tells the two kinds apart.
			markLabel() {
				return this.loc('IM_DIALOG_CHAT_PINNED_LIST_ITEM_MARK_PERSONAL');
			},
			// The two kinds are taken off by different actions, so the name says which one this is.
			unpinLabel() {
				return this.isPersonal ? this.loc('IM_DIALOG_CHAT_PINNED_LIST_ITEM_UNPIN_PERSONAL') : this.loc('IM_DIALOG_CHAT_PINNED_LIST_ITEM_UNPIN_COMMON');
			}
		},
		methods: {
			onUnpinClick() {
				this.carryFocusOutOfRecord();
				// The focus tells where the user now stands, not what became of the record.
				ui_a11y.LiveAnnouncer.announce(this.loc('IM_DIALOG_CHAT_PINNED_LIST_ITEM_UNPINNED'), 'polite');
				this.$emit('messageUnpin', this.typedMessage.id);
			},
			// The focus is carried only while it stands inside this very record - on either of its controls,
			// both of which go away with it. A focus that sits elsewhere in the panel must not move at all.
			carryFocusOutOfRecord() {
				const record = this.$el;
				if (!record || im_v2_lib_a11y.isFocusOwnedByPopup()) {
					return;
				}
				const focused = ui_a11y.FocusNavigator.getActiveElement(record);
				if (focused === null || !record.contains(focused)) {
					return;
				}

				// The neighbours are the rendered records, so a filtered-out one is skipped as the eye skips it.
				const neighbour = record.nextElementSibling ?? record.previousElementSibling;
				const control = neighbour?.querySelector(UNPIN_CONTROL_SELECTOR);
				if (control) {
					ui_a11y.FocusNavigator.focusTarget(control, {
						preventScroll: true
					});
					return;
				}

				// The last record of the block: the panel takes the focus, the same way it does as it opens.
				const panel = record.closest(LIST_SELECTOR);
				if (panel) {
					ui_a11y.FocusNavigator.focusContainer(panel, {
						preventScroll: true
					});
				}
			},
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			}
		},
		template: `
		<!-- the record names its message the way the feed does, so one of them can be singled out -->
		<li class="bx-im-dialog-chat__pinned_item" data-testid="im-pinned-item" :data-id="typedMessage.id">
			<button
				type="button"
				class="bx-im-dialog-chat__pinned_item_link"
				data-testid="im-pinned-item-link"
				@click="$emit('messageClick', typedMessage.id)"
			>
				<!-- Decoration only: the head of the record already names the author, and the avatar would
						 put the name into the accessible name of the button a second time. -->
				<MessageAvatar
					v-if="typedMessage.authorId"
					:messageId="typedMessage.id"
					:authorId="typedMessage.authorId"
					:size="AvatarSize.M"
					aria-hidden="true"
				/>
				<div class="bx-im-dialog-chat__pinned_item_content">
					<div class="bx-im-dialog-chat__pinned_item_head">
						<div v-if="author" class="bx-im-dialog-chat__pinned_item_user">
							{{ author.name }}
							<span
								v-if="isOwnMessage"
								class="bx-im-dialog-chat__pinned_item_you"
								data-testid="im-pinned-item-you"
							>{{ loc('IM_DIALOG_CHAT_PINNED_LIST_ITEM_YOU') }}</span>
						</div>
						<span
							v-if="isPersonal"
							class="bx-im-dialog-chat__pinned_item_mark"
							data-testid="im-pinned-item-mark"
						>
							<BIcon :name="Outline.PIN" :size="MARK_ICON_SIZE" />
							<span class="bx-im-dialog-chat__pinned_item_mark_label">{{ markLabel }}</span>
						</span>
						<Text2Xs class="bx-im-dialog-chat__pinned_item_date" data-testid="im-pinned-item-date">
							{{ date }}
						</Text2Xs>
					</div>
					<div class="bx-im-dialog-chat__pinned_item_text --line-clamp-2">
						<span>{{ textParts.before }}</span>
						<mark
							v-if="textParts.match.length > 0"
							class="bx-im-dialog-chat__pinned_item_match"
						>{{ textParts.match }}</mark>
						<span>{{ textParts.after }}</span>
					</div>
				</div>
			</button>
			<button
				v-if="showUnpinIcon"
				type="button"
				class="bx-im-dialog-chat__pinned_icon-item-unpin"
				data-testid="im-pinned-item-unpin"
				:aria-label="unpinLabel"
				@click.stop="onUnpinClick"
			></button>
		</li>
	`
	};

	/**
	 * @description
	 * Apart from both the list and the header: the chips ride in the header, the filtering happens in
	 * the list, and neither owns the other.
	 */
	const PinFilter = Object.freeze({
		all: 'all',
		personal: 'personal',
		shared: 'shared'
	});

	/**
	 * @description
	 * The one place the filter is expressed - the list draws through it and the header counts through
	 * it, so a chip can never disagree with what the list shows.
	 */
	function matchesFilter(entry, filter) {
		if (filter === PinFilter.personal) {
			return entry.isPersonal;
		}
		if (filter === PinFilter.shared) {
			return !entry.isPersonal;
		}
		return true;
	}

	/* global $Values */
	// The button of the reset is rendered by vanilla code after mount, so attributes put on the
	// component never reach it - the dataset prop is the way in.
	const RESET_BUTTON_DATASET = {
		testid: 'im-pinned-search-reset'
	};
	const SEARCH_ANNOUNCE_DELAY = 700;

	// The length of the move of the cells in list.css. The move is held by the clock and not by
	// `transitionend`: under a reduced motion there is no transition, so the event never comes.
	const MOVE_TRANSITION_DURATION = 260;

	// The list draws a window of the sequence and adds to it as the body is scrolled. A chat that
	// collected its pins before the server ceiling may hold thousands of them, and a cell carries an
	// avatar and a parsed text: mounting the whole collection on opening costs far more than the screen
	// ever shows. The window is counted in records and not in pixels, so a cell of any height is served.
	const RENDER_WINDOW_SIZE = 60;
	// How close to the end of the drawn part the scroll has to come for the next window to be added.
	const RENDER_AHEAD_PX = 600;
	// Records that appear or leave in one update above this count are drawn without the folding
	// animation: each folding cell changes the geometry of the list on every frame of its 260ms, the
	// cells beyond the viewport are laid out again with them, and a query typed at speed swaps hundreds
	// of records at once.
	const BULK_CHANGE_THRESHOLD = 20;
	const SCROLL_ENTER_THRESHOLD = 24;
	// How much shorter the header gets once folded. The header is not folded if the room left to scroll
	// after that would be no more than the threshold - the fold and the unfold would chase each other.
	const HEADER_COMPACT_GAIN = 32;

	// @vue/component
	const PinnedList = {
		name: 'PinnedList',
		components: {
			PinnedMessage,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			// Comes ready from the owner of the panel: the list never merges the two sets on its own.
			sequence: {
				type: Array,
				required: true
			},
			commonPins: {
				type: Array,
				required: true
			},
			personalPins: {
				type: Array,
				required: true
			},
			showCommonUnpinIcon: {
				type: Boolean,
				required: true
			},
			showPersonalUnpinIcon: {
				type: Boolean,
				required: true
			},
			listId: {
				type: String,
				required: true
			},
			searchQuery: {
				type: String,
				required: true
			},
			filter: {
				type: String,
				required: true
			},
			isSearchOpened: {
				type: Boolean,
				default: false
			}
		},
		emits: ['entryClick', 'entryUnpin', 'close', 'update:searchQuery', 'update:isScrolled'],
		data() {
			return {
				isEdgeOn: false,
				// Kept here so the owner is told about a change and not about every pixel of the scroll.
				isCompact: false,
				// How many records of the visible sequence are drawn right now.
				renderLimit: RENDER_WINDOW_SIZE
			};
		},
		computed: {
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			RESET_BUTTON_DATASET: () => RESET_BUTTON_DATASET,
			preparedQuery() {
				return this.searchQuery.trim().toLowerCase();
			},
			// Looked up once per set of marks and not once per render.
			messageById() {
				const index = new Map();
				[...this.commonPins, ...this.personalPins].forEach(message => {
					index.set(message.id, message);
				});
				return index;
			},
			// While the search is open the chips are off the screen, so the slice is 'All': an invisible
			// choice must not cut the results. The chosen chip is kept and comes back with the row.
			effectiveFilter() {
				return this.isSearchOpened ? PinFilter.all : this.filter;
			},
			filteredSequence() {
				return this.sequence.filter(entry => matchesFilter(entry, this.effectiveFilter));
			},
			// A query is answered from the whole chronology and not from the slice (see `effectiveFilter`).
			visibleSequence() {
				if (this.preparedQuery.length === 0) {
					return this.filteredSequence;
				}
				return this.sequence.filter(entry => {
					return (this.searchIndex.get(entry.messageId) ?? '').includes(this.preparedQuery);
				});
			},
			isEmptyFilterResult() {
				return this.preparedQuery.length === 0 && this.visibleSequence.length === 0 && this.effectiveFilter !== PinFilter.all;
			},
			emptyFilterText() {
				return this.loc(this.effectiveFilter === PinFilter.personal ? 'IM_DIALOG_CHAT_PINNED_LIST_EMPTY_PERSONAL' : 'IM_DIALOG_CHAT_PINNED_LIST_EMPTY_SHARED');
			},
			// A new filter remounts the body; a query deliberately does not, so its records fold one by one.
			swapKey() {
				return this.effectiveFilter;
			},
			// The part of the sequence that is drawn. Everything the panel says about the set - the
			// counters, the announcement of the search, the empty states - is counted over the whole of
			// it: what the list reports must not depend on how far it has been scrolled.
			renderedSequence() {
				return this.visibleSequence.slice(0, this.renderLimit);
			},
			hasMoreToRender() {
				return this.visibleSequence.length > this.renderLimit;
			},
			// Names the records on screen and their order: two updates with the same name moved nothing.
			entryKeys() {
				return this.renderedSequence.map(entry => this.entryKey(entry));
			},
			entriesKey() {
				return this.entryKeys.join(' ');
			},
			// The panel lowercased every text once for the index, so the record is told where its match
			// starts instead of lowercasing the same text again on every keystroke.
			matchOffsets() {
				const offsets = new Map();
				if (this.preparedQuery.length === 0) {
					return offsets;
				}
				this.renderedSequence.forEach(entry => {
					const text = this.searchIndex.get(entry.messageId) ?? '';
					offsets.set(entry.messageId, text.indexOf(this.preparedQuery));
				});
				return offsets;
			},
			// Parsing is not cheap, so the text is parsed once per set of marks and not once per keystroke.
			searchIndex() {
				const index = new Map();
				[...this.commonPins, ...this.personalPins].forEach(message => {
					index.set(message.id, im_v2_lib_parser.Parser.purifyMessage(message).toLowerCase());
				});
				return index;
			},
			isEmptySearchResult() {
				return this.preparedQuery.length > 0 && this.visibleSequence.length === 0;
			},
			hasVisibleEntries() {
				return this.visibleSequence.length > 0;
			},
			showTopEdge() {
				return this.isEdgeOn && this.hasVisibleEntries;
			},
			searchResultAnnouncement() {
				if (this.preparedQuery.length === 0) {
					return '';
				}
				if (this.isEmptySearchResult) {
					return this.loc('IM_DIALOG_CHAT_PINNED_LIST_SEARCH_NOT_FOUND');
				}
				const found = this.visibleSequence.length;
				return this.loc('IM_DIALOG_CHAT_PINNED_LIST_SEARCH_FOUND', {
					'#COUNT#': String(found)
				});
			}
		},
		watch: {
			// A shorter list falls back to the top without a scroll event, and the header has to follow it.
			effectiveFilter() {
				this.resetRenderWindow();
				this.$nextTick(this.updateScrollState);
				this.announceEmptyFilterResult();
			},
			preparedQuery() {
				this.resetRenderWindow();
				this.$nextTick(this.updateScrollState);
			},
			hasVisibleEntries() {
				this.$nextTick(this.updateScrollState);
			},
			// Only the outcome the typing settled on is spoken, or a word typed at speed leaves a queue of
			// announcements trailing behind the field.
			searchResultAnnouncement(announcement) {
				this.cancelSearchAnnouncement();
				if (announcement.length === 0) {
					return;
				}

				// read at the moment it fires: the blocks can change under a query that stands still
				this.announceTimeoutId = setTimeout(() => {
					this.announceTimeoutId = null;
					ui_a11y.LiveAnnouncer.announce(this.searchResultAnnouncement, 'polite');
				}, SEARCH_ANNOUNCE_DELAY);
			}
		},
		created() {
			// the timer of the announcement is kept out of the reactive state: nothing on screen depends on it
			this.announceTimeoutId = null;
			// both are out of the reactive state as well: they decide nothing that is drawn, they only keep
			// the panel from measuring and laying itself out again for nothing
			this.renderedEntriesKey = null;
			// the records of the draw before this one, to tell a change of a few records from a change
			// that swaps the list whole
			this.renderedEntryKeys = null;
			this.scrollFrameId = null;
			// the live move is read while drawing, but it never has to ask for a draw of its own: it is
			// read on the updates the typing brings anyway
			this.moveTimeoutId = null;

			// EscManager asks the global bus, where the panel of this feature already lives.
			main_core_events.EventEmitter.subscribe(im_v2_const.EventType.key.onBeforeEscape, this.onBeforeEscape);
		},
		updated() {
			// A move begins on the update that changed the records, and an update that lands while it runs
			// makes Vue pick that move up where it got to and run it over. Either way a shift outlives the
			// draw, so the hold is armed from here instead of lasting to the next draw of the same records.
			if (this.haveEntriesMoved()) {
				this.holdMove();
			}
			this.renderedEntriesKey = this.entriesKey;
			this.renderedEntryKeys = new Set(this.entryKeys);

			// A window that did not fill the body leaves no room to scroll, and without a scroll nothing
			// would ever ask for the rest: a very tall panel, or a slice that draws short cells.
			this.fillViewport();
		},
		beforeUnmount() {
			this.cancelSearchAnnouncement();
			this.cancelScrollFrame();
			this.cancelMoveHold();
			main_core_events.EventEmitter.unsubscribe(im_v2_const.EventType.key.onBeforeEscape, this.onBeforeEscape);
		},
		methods: {
			// An Escape that got this far belongs to the panel: a query is cleared first, and only an empty
			// field closes the panel. Taking the key here keeps EscManager from falling through.
			onBeforeEscape() {
				if (this.searchQuery.length > 0) {
					this.resetSearch();
					return im_v2_lib_escManager.EscEventAction.handled;
				}
				this.$emit('close');
				return im_v2_lib_escManager.EscEventAction.handled;
			},
			// Methods and never arrows written in the template: an arrow is a new function on every render,
			// so a keystroke in the search would reach a block whose visible set did not change.
			onEntryClick(entry) {
				this.$emit('entryClick', entry);
			},
			onEntryUnpin(entry) {
				this.$emit('entryUnpin', entry);
			},
			entryKey(entry) {
				return `${entry.messageId}${entry.isPersonal ? '-personal' : '-common'}`;
			},
			matchFrom(entry) {
				return this.matchOffsets.get(entry.messageId) ?? -1;
			},
			// The records of this update against the ones the draw before it left on screen. The first
			// draw has nothing to compare with: the records came in, and coming in is not a move.
			haveEntriesChanged() {
				return this.renderedEntriesKey !== null && this.entriesKey !== this.renderedEntriesKey;
			},
			// While the move of the cells is live Vue measures every rendered one of them over again on
			// each update. An update that left the same cells in the same order moved none of them, so
			// that update does not pay for the move - unless a move begun earlier is still running: with
			// the rule gone Vue ends that move where it got to and the cells jump the rest of the way.
			haveEntriesMoved() {
				return this.haveEntriesChanged() || this.moveTimeoutId !== null;
			},
			// How many records this update brings in or takes away against the draw before it. A window
			// added to the list counts here too: its records arrive at once, and arriving folded one by
			// one is exactly what the scroll must not pay for.
			isBulkUpdate() {
				if (this.renderedEntryKeys === null) {
					return false;
				}
				const added = this.entryKeys.filter(key => !this.renderedEntryKeys.has(key)).length;
				const removed = this.renderedEntryKeys.size - (this.entryKeys.length - added);
				return added + removed >= BULK_CHANGE_THRESHOLD;
			},
			resetRenderWindow() {
				this.renderLimit = RENDER_WINDOW_SIZE;
			},
			growRenderWindow() {
				if (!this.hasMoreToRender) {
					return;
				}
				this.renderLimit += RENDER_WINDOW_SIZE;
			},
			fillViewport() {
				const body = this.$refs.body;

				// A body of no height is a panel nobody is looking at yet: its window is filled by the
				// draw that gives it a height, not by this one.
				if (!body || !this.hasMoreToRender || body.clientHeight === 0) {
					return;
				}
				if (body.scrollHeight > body.clientHeight) {
					return;
				}
				this.growRenderWindow();
			},
			holdMove() {
				this.cancelMoveHold();
				this.moveTimeoutId = setTimeout(() => {
					this.moveTimeoutId = null;
				}, MOVE_TRANSITION_DURATION);
			},
			cancelMoveHold() {
				if (this.moveTimeoutId === null) {
					return;
				}
				clearTimeout(this.moveTimeoutId);
				this.moveTimeoutId = null;
			},
			// The reads of the scroll are collected into a frame: the handler fires on every pixel of the
			// scroll, and a read of the layout at that rate makes the browser lay the panel out again.
			onBodyScroll() {
				if (this.scrollFrameId !== null) {
					return;
				}
				this.scrollFrameId = requestAnimationFrame(() => {
					this.scrollFrameId = null;
					this.updateScrollState();
				});
			},
			cancelScrollFrame() {
				if (this.scrollFrameId === null) {
					return;
				}
				cancelAnimationFrame(this.scrollFrameId);
				this.scrollFrameId = null;
			},
			/**
			 * One threshold and a hard return at the very top, and not two thresholds: folding the header
			 * moves the panel up, and a return distance would be crossed by that very move.
			 */
			updateScrollState() {
				const body = this.$refs.body;
				if (!body) {
					return;
				}
				const top = body.scrollTop;
				this.isEdgeOn = top > 0;
				if (body.scrollHeight - top - body.clientHeight <= RENDER_AHEAD_PX) {
					this.growRenderWindow();
				}

				// With a query the top comes back on its own, so the header is left as it stands.
				if (this.preparedQuery.length > 0) {
					return;
				}
				if (top <= 0) {
					this.setCompact(false);
					return;
				}
				if (top <= SCROLL_ENTER_THRESHOLD) {
					return;
				}
				const room = body.scrollHeight - body.clientHeight;
				if (room - HEADER_COMPACT_GAIN > SCROLL_ENTER_THRESHOLD) {
					this.setCompact(true);
				}
			},
			setCompact(value) {
				if (this.isCompact === value) {
					return;
				}
				this.isCompact = value;
				this.$emit('update:isScrolled', value);
			},
			resetSearch() {
				this.$emit('update:searchQuery', '');
			},
			cancelSearchAnnouncement() {
				if (this.announceTimeoutId === null) {
					return;
				}
				clearTimeout(this.announceTimeoutId);
				this.announceTimeoutId = null;
			},
			// The chip reports its own pressed state, but a slice that came out empty leaves nothing on the
			// screen to notice. One press settles the outcome, so there is nothing here to wait out.
			announceEmptyFilterResult() {
				if (!this.isEmptyFilterResult) {
					return;
				}
				ui_a11y.LiveAnnouncer.announce(this.emptyFilterText, 'polite');
			},
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			}
		},
		template: `
		<div
			class="bx-im-dialog-chat__pinned_list"
			:class="{ '--compact': isCompact }"
			data-testid="im-pinned-list"
			:id="listId"
			role="group"
			:aria-label="loc('IM_DIALOG_CHAT_PINNED_LIST_TITLE')"
			tabindex="-1"
		>
			<!-- the root is focusable: the panel takes the focus on it as it opens, so its name is read out -->
			<div class="bx-im-dialog-chat__pinned_list_area">
				<div
					class="bx-im-dialog-chat__pinned_list_edge --top"
					:class="{ '--on': showTopEdge }"
					aria-hidden="true"
				></div>
				<div v-if="showTopEdge" class="bx-im-dialog-chat__pinned_list_edge --blur" aria-hidden="true"></div>
				<div ref="body" class="bx-im-dialog-chat__pinned_list_body" @scroll="onBodyScroll">
				<div :key="swapKey" class="bx-im-dialog-chat__pinned_list_swap">
				<!-- role="list" stays: Safari drops the list semantics of a ul that carries no markers -->
				<TransitionGroup
					v-if="visibleSequence.length > 0"
					tag="ul"
					name="pin-cell"
					class="bx-im-dialog-chat__pinned_items"
					:class="{ '--move-on': haveEntriesMoved(), '--bulk': isBulkUpdate() }"
					role="list"
				>
					<PinnedMessage
						v-for="entry in renderedSequence"
						:key="entryKey(entry)"
						:message="messageById.get(entry.messageId)"
						:isPersonal="entry.isPersonal"
						:query="preparedQuery"
						:matchFrom="matchFrom(entry)"
						:showUnpinIcon="entry.isPersonal ? showPersonalUnpinIcon : showCommonUnpinIcon"
						@messageClick="onEntryClick({ messageId: entry.messageId, isPersonal: entry.isPersonal })"
						@messageUnpin="onEntryUnpin({ messageId: entry.messageId, isPersonal: entry.isPersonal })"
					/>
				</TransitionGroup>
				<div
					v-if="isEmptySearchResult"
					class="bx-im-dialog-chat__pinned_list_empty"
					data-testid="im-pinned-search-empty"
				>
					<div class="bx-im-dialog-chat__pinned_list_empty_image" aria-hidden="true"></div>
					<TextSm accent>
						{{ loc('IM_DIALOG_CHAT_PINNED_LIST_SEARCH_NOT_FOUND') }}
					</TextSm>
					<TextXs class="bx-im-dialog-chat__pinned_list_empty_text">
						{{ loc('IM_DIALOG_CHAT_PINNED_LIST_SEARCH_NOT_FOUND_DESCRIPTION') }}
					</TextXs>
					<UiButton
						:text="loc('IM_DIALOG_CHAT_PINNED_LIST_SEARCH_RESET')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN_ACCENT"
						:dataset="RESET_BUTTON_DATASET"
						@click="resetSearch"
					/>
				</div>
				<div
					v-if="isEmptyFilterResult"
					class="bx-im-dialog-chat__pinned_list_empty-filter"
					data-testid="im-pinned-filter-empty"
				>
					{{ emptyFilterText }}
				</div>
				</div>
				</div>
				<div v-if="hasVisibleEntries" class="bx-im-dialog-chat__pinned_list_edge --bottom" aria-hidden="true"></div>
			</div>
		</div>
	`
	};

	// @vue/component
	const PinnedSearch = {
		name: 'PinnedSearch',
		components: {
			BInput: ui_system_input_vue.BInput
		},
		props: {
			query: {
				type: String,
				required: true
			}
		},
		emits: ['update:query', 'clear'],
		computed: {
			InputDesign: () => ui_system_input_vue.InputDesign,
			Outline: () => ui_iconSet_api_vue.Outline,
			InputSize: () => ui_system_input_vue.InputSize,
			// The query belongs to the list and the field only relays it: a copy here would be a second
			// string to keep in step with the reset the empty state offers.
			fieldQuery: {
				get() {
					return this.query;
				},
				set(value) {
					this.$emit('update:query', value);
				}
			},
			isEmptyQuery() {
				return this.query.length === 0;
			},
			// Doubles as the name of the field: the placeholder is gone the moment anything is typed.
			placeholder() {
				return this.loc('IM_DIALOG_CHAT_PINNED_LIST_SEARCH_PLACEHOLDER');
			}
		},
		// The row appears by a press on the icon, so the field takes the focus at once.
		mounted() {
			this.$refs.input?.focus();
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-dialog-chat__pinned_search" data-testid="im-pinned-search-row">
			<!--
				The cross is drawn by the field (withClear), so it stands inside the frame and not in
				the header; it both clears and closes the search, and that handler belongs to the
				owner of the query.
			-->
			<BInput
				ref="input"
				v-model="fieldQuery"
				:placeholder="placeholder"
				:ariaLabel="placeholder"
				:design="InputDesign.LightGrey"
				:size="InputSize.Md"
				:icon="Outline.SEARCH"
				:withClear="!isEmptyQuery"
				stretched
				data-testid="im-pinned-search"
				@clear="$emit('clear')"
			/>
		</div>
	`
	};

	const HEADER_ICON_SIZE = 20;

	// @vue/component
	const HeaderTitle = {
		name: 'HeaderTitle',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Chip: ui_system_chip_vue.Chip,
			PinnedSearch,
			TextLg: ui_system_typography_vue.TextLg
		},
		props: {
			totalPinCounter: {
				type: Number,
				required: true
			},
			commonCounter: {
				type: Number,
				required: true
			},
			personalCounter: {
				type: Number,
				required: true
			},
			filter: {
				type: String,
				required: true
			},
			isSearchOpened: {
				type: Boolean,
				required: true
			},
			searchQuery: {
				type: String,
				required: true
			},
			// Reported by the list as soon as its body leaves the top: the name gives its row to the chips.
			isScrolled: {
				type: Boolean,
				required: true
			},
			// The set of the chat is still being read. Until it is whole the panel shows the records and
			// nothing that counts over them - the count, the chips and the search would all answer wrongly.
			isSetComplete: {
				type: Boolean,
				default: true
			}
		},
		emits: ['toggleList', 'toggleSearch', 'update:searchQuery', 'update:filter'],
		data() {
			return {
				// The chips grow back with a keyframe only after a compact state, so the first render never jumps.
				everCompact: false
			};
		},
		computed: {
			Outline: () => ui_iconSet_api_vue.Outline,
			HEADER_ICON_SIZE: () => HEADER_ICON_SIZE,
			PinFilter: () => PinFilter,
			isCompact() {
				return this.isScrolled;
			},
			// The field stands in the row of the header in compact only. Typing never moves it: under a
			// query the field stays where it was opened.
			isFieldInHeader() {
				return this.isSearchOpened && this.isCompact;
			},
			// The chips appear with the first personal mark and leave with the last: while every record is
			// of one kind the choice changes nothing. An open search takes them away without waiting for
			// a query.
			showFilters() {
				return this.personalCounter > 0 && !this.isSearchOpened && this.isSetComplete;
			},
			// The name leaves the DOM only for the field; on a scrolled list it dissolves in place.
			showTitle() {
				return !this.isFieldInHeader;
			},
			// The chips take the row of the name while the field is not there.
			areFiltersRaised() {
				return this.isCompact && !this.isFieldInHeader;
			},
			// The row stands as long as the search is open, so the field is one node that is never
			// recreated: the focus would go with the node.
			showSearchRow() {
				return this.isSearchOpened;
			},
			hasOwnFieldRow() {
				return this.showSearchRow && !this.isFieldInHeader;
			},
			chipSize() {
				return this.isCompact ? ui_system_chip_vue.ChipSize.Xs : ui_system_chip_vue.ChipSize.Sm;
			},
			// Every step of the size swaps one keyframe class for the other, so the animation starts anew
			// on the same nodes: a remount would take the pressed chip out from under the focus.
			chipsAnimationClass() {
				if (this.isCompact) {
					return '--to-xs';
				}
				return this.everCompact ? '--to-s' : '';
			},
			fieldQuery: {
				get() {
					return this.searchQuery;
				},
				set(value) {
					this.$emit('update:searchQuery', value);
				}
			}
		},
		watch: {
			isScrolled(value) {
				if (value) {
					this.everCompact = true;
				}
			}
		},
		methods: {
			// The cross does what the loupe does on an open search: the query goes and the field folds back.
			onClearClick() {
				this.fieldQuery = '';
				if (this.isSearchOpened) {
					this.$emit('toggleSearch');
				}
			},
			chipLabel(value) {
				if (value === PinFilter.personal) {
					return `${this.loc('IM_DIALOG_CHAT_PINNED_LIST_FILTER_PERSONAL')} ${this.personalCounter}`;
				}
				if (value === PinFilter.shared) {
					return `${this.loc('IM_DIALOG_CHAT_PINNED_LIST_FILTER_SHARED')} ${this.commonCounter}`;
				}
				return `${this.loc('IM_DIALOG_CHAT_PINNED_LIST_FILTER_ALL')} ${this.totalPinCounter}`;
			},
			// An outline without a fill, so the row reads as one set of chips and not as a filled block.
			chipDesign(value) {
				return this.filter === value ? ui_system_chip_vue.ChipDesign.OutlineAccent2 : ui_system_chip_vue.ChipDesign.OutlineNoAccent;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div
			class="bx-im-dialog-chat__pin-header_list"
			:class="{ '--inline': isFieldInHeader, '--compact': isCompact, '--with-field-row': hasOwnFieldRow }"
			data-testid="im-pinned-list-header"
		>
			<!-- a column at rest, one row once the field stands in the header -->
			<div class="bx-im-dialog-chat__pin-header_top">
				<div class="bx-im-dialog-chat__pin-header_opened">
					<transition name="pin-header-title">
						<div
							v-if="showTitle"
							class="bx-im-dialog-chat__pin-header_name"
							:class="{ '--hidden': isCompact }"
							:aria-hidden="isCompact ? 'true' : null"
						>
							<TextLg accent>{{ loc('IM_DIALOG_CHAT_PINNED_LIST_HEADER') }}</TextLg>
							<TextLg
								v-if="isSetComplete"
								accent
								class="bx-im-dialog-chat__pin-header_counter-total"
							>{{ totalPinCounter }}</TextLg>
						</div>
					</transition>
					<div class="bx-im-dialog-chat__pin-header_spacer"></div>
					<button
						v-if="isSetComplete"
						type="button"
						class="bx-im-dialog-chat__pin-header_icon-button"
						:class="{ '--active': isSearchOpened }"
						data-testid="im-pinned-search-toggle"
						:aria-label="loc('IM_DIALOG_CHAT_PINNED_LIST_SEARCH_PLACEHOLDER')"
						:aria-pressed="isSearchOpened ? 'true' : 'false'"
						@click="$emit('toggleSearch')"
					>
						<BIcon :name="Outline.SEARCH" :size="HEADER_ICON_SIZE" />
					</button>
					<button
						type="button"
						class="bx-im-dialog-chat__pin-header_icon-button"
						data-testid="im-pinned-list-close"
						:aria-label="loc('IM_DIALOG_CHAT_PINNED_LIST_CLOSE')"
						@click="$emit('toggleList')"
					>
						<BIcon :name="Outline.CROSS_L" :size="HEADER_ICON_SIZE" />
					</button>
				</div>
				<transition name="pin-search-row">
					<div v-if="showSearchRow" class="bx-im-dialog-chat__pin-header_search-row">
						<PinnedSearch v-model:query="fieldQuery" @clear="onClearClick" />
					</div>
				</transition>
			</div>
			<!--
				The chip of the design system is a focusable div with no role and no state of its own,
				so the row names itself as a group and every chip says whether it is the one chosen.
				The press by Space is added here for the same reason: the chip answers Enter only.
			-->
			<transition name="pin-header-chips">
				<div
					v-if="showFilters"
					class="bx-im-dialog-chat__pinned_filters"
					:class="{ '--raised': areFiltersRaised }"
					data-testid="im-pinned-filters"
					role="group"
					:aria-label="loc('IM_DIALOG_CHAT_PINNED_LIST_FILTER_TITLE')"
				>
					<div
						class="bx-im-dialog-chat__pinned_filters_chips"
						:class="chipsAnimationClass"
					>
						<Chip
							v-for="value in [PinFilter.all, PinFilter.personal, PinFilter.shared]"
							:key="value"
							:text="chipLabel(value)"
							:size="chipSize"
							:design="chipDesign(value)"
							rounded
							:data-testid="'im-pinned-filter-' + value"
							role="button"
							:aria-pressed="filter === value ? 'true' : 'false'"
							@click="$emit('update:filter', value)"
							@keydown.space.prevent="$emit('update:filter', value)"
						/>
					</div>
				</div>
			</transition>
		</div>
	`
	};

	const ICON_SIZE = 20;

	// @vue/component
	const CounterControl = {
		name: 'CounterControl',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			messagePosition: {
				type: Number,
				required: true
			},
			totalPinCounter: {
				type: Number,
				required: true
			},
			// The control is on screen only while the panel is closed, so what it reports is "collapsed".
			isListOpened: {
				type: Boolean,
				required: true
			},
			// A set still being read has no honest place and no honest total, so the control keeps the press
			// that opens the panel and shows no numbers until the set is whole.
			isSetComplete: {
				type: Boolean,
				default: true
			}
		},
		emits: ['toggleList'],
		computed: {
			Outline: () => ui_iconSet_api_vue.Outline,
			ICON_SIZE: () => ICON_SIZE
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<!--
			The fraction leaves the button while the set is being read, and an icon alone carries no name
			at all, so the name is the action and it holds whatever the numbers are doing.
		-->
		<button
			type="button"
			@click="$emit('toggleList')"
			class="bx-im-dialog-chat__pinned_counter_control"
			data-testid="im-pinned-counter-control"
			:aria-expanded="isListOpened"
			:aria-label="loc('IM_DIALOG_CHAT_PINNED_LIST_OPEN')"
		>
			<BIcon :name="Outline.PIN" :size="ICON_SIZE" />
			<span v-if="isSetComplete" class="bx-im-dialog-chat__pinned_counter_control-text">
				<span class="bx-im-dialog-chat__pinned_counter_control-position">{{ messagePosition }}</span>
				<span class="bx-im-dialog-chat__pinned_counter_control-total"> / {{ totalPinCounter }}</span>
			</span>
		</button>
	`
	};

	const WINDOW_SIZE = 4;
	const STRIPE_HEIGHT = 30;
	const SEGMENT_GAP = 2;
	const FADE_SIZE = 5;
	// One segment is drawn on either side of the window: the tape slides a step at a time, and both
	// neighbours of the window show through while it moves.
	const WINDOW_MARGIN = 1;

	// @vue/component
	const PositionStripe = {
		name: 'PositionStripe',
		props: {
			total: {
				type: Number,
				required: true
			},
			// Zero-based position of the pin the bar is showing.
			index: {
				type: Number,
				required: true
			}
		},
		computed: {
			visibleCount() {
				return Math.max(1, Math.min(this.total, WINDOW_SIZE));
			},
			// Up to the window size the segments fill the height; past it the stripe becomes a scrolling tape.
			segmentHeight() {
				return (STRIPE_HEIGHT - (this.visibleCount - 1) * SEGMENT_GAP) / this.visibleCount;
			},
			step() {
				return this.segmentHeight + SEGMENT_GAP;
			},
			// The active segment is held second from the top, clamped at both ends of the tape.
			windowStart() {
				if (this.total <= this.visibleCount) {
					return 0;
				}
				return Math.min(Math.max(this.index - 1, 0), this.total - this.visibleCount);
			},
			// Only the window and its two neighbours are drawn: the tape is as long as the set of the chat,
			// and a segment outside that slice never comes into view.
			renderCount() {
				return Math.min(this.total, this.visibleCount + WINDOW_MARGIN * 2);
			},
			renderStart() {
				return Math.min(Math.max(this.windowStart - WINDOW_MARGIN, 0), this.total - this.renderCount);
			},
			renderedIndexes() {
				return Array.from({
					length: this.renderCount
				}, (unused, offset) => this.renderStart + offset);
			},
			hasSegmentsAbove() {
				return this.windowStart > 0;
			},
			hasSegmentsBelow() {
				return this.windowStart + this.visibleCount < this.total;
			},
			// The fade is only on the side where the pins go on.
			maskImage() {
				const top = this.hasSegmentsAbove ? `transparent 0, #000 ${FADE_SIZE}px` : '#000 0';
				const bottom = this.hasSegmentsBelow ? `#000 calc(100% - ${FADE_SIZE}px), transparent 100%` : '#000 100%';
				return `linear-gradient(to bottom, ${top}, ${bottom})`;
			},
			containerStyle() {
				return {
					maskImage: this.maskImage,
					WebkitMaskImage: this.maskImage
				};
			},
			// The drawn slice is held down at the place it takes on the whole tape, so the shift of the tape
			// stays the one it would be with every segment of the chat in the DOM.
			trackStyle() {
				return {
					paddingTop: `${this.renderStart * this.step}px`,
					transform: `translateY(-${this.windowStart * this.step}px)`
				};
			},
			segmentStyle() {
				return {
					height: `${this.segmentHeight}px`
				};
			}
		},
		created() {
			// the window the tape was last drawn at is kept out of the reactive state: it decides nothing
			// that is drawn, it only tells a step of the tape from a jump across it
			this.renderedWindowStart = this.windowStart;
		},
		updated() {
			this.renderedWindowStart = this.windowStart;
		},
		methods: {
			// The tape carries the window and its two neighbours alone, so a jump further than that has
			// nothing left to slide through: the drawn slice is outside the window for almost the whole
			// shift, and the window stands empty until the very end of it. Such a jump is put in place at
			// once - the segments it would have slid through are not in the DOM to be seen anyway.
			hasWindowJumped() {
				return Math.abs(this.windowStart - this.renderedWindowStart) > WINDOW_MARGIN;
			}
		},
		template: `
		<span
			class="bx-im-dialog-chat__pin-stripe"
			:style="containerStyle"
			aria-hidden="true"
			data-testid="im-pinned-position-stripe"
		>
			<span
				class="bx-im-dialog-chat__pin-stripe_track"
				:class="{ '--snap': hasWindowJumped() }"
				:style="trackStyle"
			>
				<span
					v-for="pinIndex in renderedIndexes"
					:key="pinIndex"
					class="bx-im-dialog-chat__pin-stripe_segment"
					:class="{ '--active': pinIndex === index }"
					:style="segmentStyle"
				></span>
			</span>
		</span>
	`
	};

	// The mark rides next to the title, so it is the size of the line.
	const MARK_ICON_SIZE = 16;

	// @vue/component
	const HeaderPin = {
		name: 'HeaderPin',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			CounterControl,
			PositionStripe
		},
		props: {
			message: {
				type: Object,
				required: true
			},
			isPersonalPin: {
				type: Boolean,
				required: true
			},
			// One-based position of the pin across both kinds of mark.
			messagePosition: {
				type: Number,
				required: true
			},
			showUnpinIcon: {
				type: Boolean,
				required: true
			},
			totalPinCounter: {
				type: Number,
				required: true
			},
			isSingleEntry: {
				type: Boolean,
				required: true
			},
			// The set of the chat is still being read: the stripe of the position and the numbers of the
			// control are not shown over it.
			isSetComplete: {
				type: Boolean,
				default: true
			},
			contextDialogId: {
				type: String,
				required: true
			},
			isListOpened: {
				type: Boolean,
				required: true
			}
		},
		emits: ['toggleList', 'messageUnpin', 'messageClick'],
		data() {
			return {
				// The preview does not fit its row: it fades to the right and gets an ellipsis of its own.
				isPreviewOverflowing: false
			};
		},
		computed: {
			Outline: () => ui_iconSet_api_vue.Outline,
			MARK_ICON_SIZE: () => MARK_ICON_SIZE,
			typedMessage() {
				return this.message;
			},
			authorId() {
				return this.typedMessage.authorId;
			},
			author() {
				return this.$store.getters['users/get'](this.authorId);
			},
			isOwnMessage() {
				return this.authorId === im_v2_application_core.Core.getUserId();
			},
			text() {
				return im_v2_lib_parser.Parser.purifyMessage(this.typedMessage);
			},
			isCommentChatContext() {
				const dialog = this.$store.getters['chats/get'](this.contextDialogId, true);
				return dialog.type === im_v2_const.ChatType.comment;
			},
			// One title for both kinds of mark: the kind is told by the mark next to it.
			title() {
				if (this.isCommentChatContext) {
					return this.loc('IM_DIALOG_CHAT_PINNED_TITLE_IN_CHANNEL');
				}
				return this.loc(this.isSingleEntry ? 'IM_DIALOG_CHAT_PINNED_TITLE' : 'IM_DIALOG_CHAT_PINNED_TITLE_MULTIPLE');
			},
			authorLabel() {
				if (!this.author) {
					return '';
				}
				const name = this.isOwnMessage ? this.loc('IM_DIALOG_CHAT_PINNED_HEADER_AUTHOR_YOU') : this.author.name;
				return `${name}:`;
			},
			markLabel() {
				return this.loc('IM_DIALOG_CHAT_PINNED_LIST_ITEM_MARK_PERSONAL');
			},
			// The two kinds are taken off by different actions, so the name says which one this is.
			unpinLabel() {
				return this.isPersonalPin ? this.loc('IM_DIALOG_CHAT_PINNED_LIST_ITEM_UNPIN_PERSONAL') : this.loc('IM_DIALOG_CHAT_PINNED_LIST_ITEM_UNPIN_COMMON');
			},
			stripeIndex() {
				return this.messagePosition - 1;
			}
		},
		watch: {
			// A new text is a new width: measured once it is on screen.
			text() {
				this.$nextTick(this.measurePreview);
			}
		},
		mounted() {
			// The row changes its width with the bar, and only a measurement tells whether the text fits.
			this.previewObserver = new ResizeObserver(() => this.measurePreview());
			this.previewObserver.observe(this.$el);
			this.measurePreview();
		},
		beforeUnmount() {
			this.previewObserver?.disconnect();
		},
		methods: {
			measurePreview() {
				const text = this.$refs.previewText;
				if (!text) {
					return;
				}
				this.isPreviewOverflowing = text.scrollWidth > text.clientWidth + 1;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-dialog-chat__pin-header" data-testid="im-pinned-header-pin">
			<PositionStripe v-if="isSetComplete" :total="totalPinCounter" :index="stripeIndex" />
			<button
				type="button"
				class="bx-im-dialog-chat__pin-header_wrapper"
				data-testid="im-pinned-header-message"
				@click="$emit('messageClick', typedMessage.id)"
			>
				<!-- keyed by the message: the old content goes at once, the new one comes up from below -->
				<span :key="typedMessage.id" class="bx-im-dialog-chat__pin-header_body">
					<span class="bx-im-dialog-chat__pin-header_title-row">
						<span class="bx-im-dialog-chat__pin-header_title">{{ title }}</span>
						<span
							v-if="isPersonalPin"
							class="bx-im-dialog-chat__pinned_item_mark"
							data-testid="im-pinned-header-mark"
						>
							<BIcon :name="Outline.PIN" :size="MARK_ICON_SIZE" />
							<span class="bx-im-dialog-chat__pinned_item_mark_label">{{ markLabel }}</span>
						</span>
					</span>
					<span class="bx-im-dialog-chat__pin-header_content">
						<span v-if="author" class="bx-im-dialog-chat__pin-header_user">{{ authorLabel }}</span>
						<span
							class="bx-im-dialog-chat__pin-header_preview"
							:class="{ '--overflow': isPreviewOverflowing }"
						>
							<span ref="previewText" class="bx-im-dialog-chat__pin-header_text">{{ text }}</span>
							<span
								v-if="isPreviewOverflowing"
								class="bx-im-dialog-chat__pin-header_ellipsis"
								aria-hidden="true"
							>…</span>
						</span>
					</span>
				</span>
			</button>

			<div class="bx-im-dialog-chat__pin-header_controls">
				<button
					v-if="showUnpinIcon && isSingleEntry"
					type="button"
					class="bx-im-dialog-chat__pinned_icon-header-unpin"
					data-testid="im-pinned-header-unpin"
					:aria-label="unpinLabel"
					@click="$emit('messageUnpin', typedMessage.id)"
				></button>
				<CounterControl
					v-else-if="!isSingleEntry"
					:messagePosition="messagePosition"
					:totalPinCounter="totalPinCounter"
					:isListOpened="isListOpened"
					:isSetComplete="isSetComplete"
					@toggleList="$emit('toggleList')"
				/>
			</div>
		</div>
	`
	};

	// @vue/component
	const PinnedHeader = {
		name: 'PinnedHeader',
		components: {
			HeaderTitle,
			HeaderPin
		},
		props: {
			message: {
				type: Object,
				required: true
			},
			isPersonalPin: {
				type: Boolean,
				required: true
			},
			messagePosition: {
				type: Number,
				required: true
			},
			showUnpinIcon: {
				type: Boolean,
				required: true
			},
			listPinCounter: {
				type: Number,
				required: true
			},
			isSingleEntry: {
				type: Boolean,
				required: true
			},
			isListOpened: {
				type: Boolean,
				required: true
			},
			isSearchOpened: {
				type: Boolean,
				required: true
			},
			searchQuery: {
				type: String,
				required: true
			},
			commonCounter: {
				type: Number,
				required: true
			},
			personalCounter: {
				type: Number,
				required: true
			},
			filter: {
				type: String,
				required: true
			},
			isScrolled: {
				type: Boolean,
				required: true
			},
			contextDialogId: {
				type: String,
				required: true
			},
			// Passed on to both halves of the header: while the set of the chat is being read neither the
			// bar nor the panel counts over it.
			isSetComplete: {
				type: Boolean,
				default: true
			}
		},
		emits: ['toggleList', 'toggleSearch', 'update:searchQuery', 'update:filter', 'messageUnpin', 'messageClick'],
		computed: {
			typedMessage() {
				return this.message;
			}
		},
		template: `
		<div class="bx-im-dialog-chat__pinned_header" data-testid="im-pinned-header">
			<HeaderTitle
				v-if="isListOpened"
				:totalPinCounter="listPinCounter"
				:isSetComplete="isSetComplete"
				:isSearchOpened="isSearchOpened"
				:searchQuery="searchQuery"
				:commonCounter="commonCounter"
				:personalCounter="personalCounter"
				:filter="filter"
				:isScrolled="isScrolled"
				@update:filter="$emit('update:filter', $event)"
				@toggleList="$emit('toggleList')"
				@toggleSearch="$emit('toggleSearch')"
				@update:searchQuery="$emit('update:searchQuery', $event)"
			/>
			<HeaderPin
				v-else
				:message="typedMessage"
				:contextDialogId="contextDialogId"
				:isPersonalPin="isPersonalPin"
				:messagePosition="messagePosition"
				:totalPinCounter="listPinCounter"
				:isSingleEntry="isSingleEntry"
				:showUnpinIcon="showUnpinIcon"
				:isListOpened="isListOpened"
				:isSetComplete="isSetComplete"
				@toggleList="$emit('toggleList')"
				@messageUnpin="$emit('messageUnpin', typedMessage.id)"
				@messageClick="$emit('messageClick', typedMessage.id)"
			/>
		</div>
	`
	};

	// The focus comes back onto the control after the panel closes, by which time it is a new element:
	// it is looked up and never kept.
	const LIST_TRIGGER_SELECTOR = '[data-testid="im-pinned-counter-control"]';

	// @vue/component
	const PinnedMessages = {
		name: 'PinnedMessages',
		components: {
			PinnedList,
			PinnedHeader
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			messages: {
				type: Array,
				required: true
			},
			personalMessages: {
				type: Array,
				default: () => []
			}
		},
		emits: ['messageClick', 'messageUnpin'],
		data() {
			return {
				isListOpened: false,
				isSearchOpened: false,
				searchQuery: '',
				filter: 'all',
				isScrolled: false,
				upcomingEntryIndex: 0,
				listId: `bx-im-dialog-chat-pinned-list-${main_core.Text.getRandom()}`
			};
		},
		computed: {
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			/**
			 * A block of pins arrives capped by the limit of the controller. Until the rest of it is read,
			 * nothing may be counted, searched or filtered over it - the answer would be wrong.
			 */
			isSetComplete() {
				return this.$store.getters['messages/pin/isPinsSetComplete'](this.dialog.chatId);
			},
			commonPins() {
				return this.messages;
			},
			personalPins() {
				return this.personalMessages;
			},
			// The one chronology of the feature, born here: the bar steps through it and the panel renders it.
			sequence() {
				return mergeByMessageIdDesc(this.commonPins, this.personalPins);
			},
			// A single record of the whole chat and not of what is loaded so far.
			isSingleEntry() {
				return this.isSetComplete && this.sequence.length === 1;
			},
			// Counted over the sequence and never as the lengths of the two sets: a message carrying both
			// marks gives two entries, and such a sum would lose one of them.
			listPinCounter() {
				return this.sequence.length;
			},
			commonCounter() {
				return this.countEntries(PinFilter.shared);
			},
			personalCounter() {
				return this.countEntries(PinFilter.personal);
			},
			canUnpin() {
				return im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByRole(im_v2_const.ActionByRole.pinMessage, this.dialogId);
			},
			showUnpinIcon() {
				return !this.isCommentChat && this.canUnpin;
			},
			// A personal mark is taken off by its owner regardless of the right to pin for everyone.
			showPersonalUnpinIcon() {
				return !this.isCommentChat;
			},
			showHeaderUnpinIcon() {
				return this.upcomingEntry.isPersonal ? this.showPersonalUnpinIcon : this.showUnpinIcon;
			},
			isCommentChat() {
				return this.dialog.type === im_v2_const.ChatType.comment;
			},
			upcomingEntry() {
				return this.sequence[this.upcomingEntryIndex] ?? this.sequence[0];
			},
			upcomingMessage() {
				return this.blockOf(this.upcomingEntry).find(message => message.id === this.upcomingEntry.messageId);
			}
		},
		watch: {
			// nothing is left to list once the header holds the only record
			isSingleEntry(isSingle) {
				if (isSingle) {
					this.toggleList(false);
				}
			},
			sequence() {
				if (this.shouldResetIndex(this.upcomingEntryIndex)) {
					this.resetHeaderIndex();
				}
			},
			// The chips and the field leave the screen, and a choice nobody can see must not keep cutting.
			isSetComplete(isComplete) {
				if (isComplete) {
					return;
				}
				this.filter = PinFilter.all;
				this.isSearchOpened = false;
				this.searchQuery = '';
			}
		},
		created() {
			main_core_events.EventEmitter.subscribe(im_v2_const.EventType.dialog.openPinnedList, this.onOpenPinnedList);
		},
		beforeUnmount() {
			main_core_events.EventEmitter.unsubscribe(im_v2_const.EventType.dialog.openPinnedList, this.onOpenPinnedList);
		},
		methods: {
			toggleList(flag) {
				const shouldOpen = main_core.Type.isUndefined(flag) ? !this.isListOpened : flag;
				if (shouldOpen === this.isListOpened) {
					return;
				}

				// Both controls leave the screen by their own press, so the focus is carried by hand - and
				// only from this surface, since a mouse click in Safari leaves it elsewhere.
				const shouldCarryFocus = this.isFocusOnOwnSurface();
				this.isListOpened = shouldOpen;
				if (shouldOpen) {
					this.resumeReadingPins();
				}

				// The query, the field and the fold go with the panel; the filter stays for the session.
				if (!shouldOpen) {
					this.searchQuery = '';
					this.isSearchOpened = false;
					this.isScrolled = false;
				}
				if (!shouldCarryFocus) {
					return;
				}
				if (shouldOpen) {
					this.focusList();
				} else {
					this.returnFocusToHeader();
				}
			},
			/**
			 * The set is read to the end beside the load of the chat, and that reading stops with the chat:
			 * a chat that was switched away from keeps a truncated set, and nothing counts, searches or
			 * filters over it. Opening the panel asks for the rest of it - the reading itself knows how far
			 * it got and whether one is already running.
			 */
			resumeReadingPins() {
				if (this.isSetComplete) {
					return;
				}
				void this.getPinService().resumePinsTail(this.dialog.chatId, this.dialogId);
			},
			getPinService() {
				if (!this.pinService) {
					this.pinService = new im_v2_provider_service_message.PinService();
				}
				return this.pinService;
			},
			isFocusOnOwnSurface() {
				const container = this.$el;
				if (!container) {
					return false;
				}

				// The focus is already gone: the control that held it left the screen before this check.
				if (ui_a11y.FocusNavigator.isFocusLost(container)) {
					return true;
				}
				const focused = ui_a11y.FocusNavigator.getActiveElement(container);
				return focused !== null && container.contains(focused);
			},
			canMoveFocus() {
				// Do not steal focus from a popup/menu that currently owns it (active focus trap).
				return !im_v2_lib_a11y.isFocusOwnedByPopup();
			},
			// The focus lands on the root and not on the search field: the name and the role of the panel
			// are read out, and a Tab from there walks the search and the records in their order.
			focusList() {
				if (!this.canMoveFocus()) {
					return;
				}
				void this.$nextTick(() => {
					const panel = this.$refs.list?.$el;
					if (!panel?.isConnected || panel.contains(ui_a11y.FocusNavigator.getActiveElement(panel))) {
						return;
					}
					ui_a11y.FocusNavigator.focusContainer(panel, {
						preventScroll: true
					});
				});
			},
			returnFocusToHeader() {
				if (!this.canMoveFocus()) {
					return;
				}

				// The control comes back as a new element, so it is looked up after the re-render.
				void this.$nextTick(() => {
					const trigger = this.$el?.querySelector(LIST_TRIGGER_SELECTOR);
					if (trigger?.isConnected) {
						ui_a11y.FocusNavigator.restoreFocus(trigger, {
							preventScroll: true
						});
						return;
					}
					ui_a11y.FocusMonitor.Instance.restoreFocus();
				});
			},
			incrementHeaderIndex() {
				const nextIndex = this.upcomingEntryIndex + 1;
				if (this.shouldResetIndex(nextIndex)) {
					this.resetHeaderIndex();
				} else {
					this.upcomingEntryIndex = nextIndex;
				}
			},
			resetHeaderIndex() {
				this.upcomingEntryIndex = 0;
			},
			shouldResetIndex(index) {
				return index >= this.sequence.length;
			},
			blockOf(entry) {
				return entry.isPersonal ? this.personalPins : this.commonPins;
			},
			countEntries(filter) {
				return this.sequence.filter(entry => matchesFilter(entry, filter)).length;
			},
			clickOnHeaderMessage() {
				this.emitMessageClick(this.upcomingEntry.messageId);
				this.incrementHeaderIndex();
			},
			// The list navigates to one record and the bar keeps the pin it was showing: only the bar pages.
			clickOnListEntry(entry) {
				this.toggleList(false);
				this.emitMessageClick(entry.messageId);
			},
			onToggleSearch() {
				if (this.isSearchOpened) {
					this.searchQuery = '';
				}
				this.isSearchOpened = !this.isSearchOpened;
			},
			onOpenPinnedList() {
				// the event carries no address, so only the chat the user is looking at answers it
				if (this.$store.getters['application/getLayout'].entityId !== this.dialogId) {
					return;
				}
				this.toggleList(true);

				// Opened from elsewhere on screen, so the focus is carried in wherever it stood and the
				// opening is spoken out: nothing else tells the user that the panel is now there.
				this.focusList();
				ui_a11y.LiveAnnouncer.announce(this.loc('IM_DIALOG_CHAT_PINNED_LIST_OPENED'), 'polite');
			},
			emitMessageClick(messageId) {
				this.$emit('messageClick', messageId);
			},
			emitMessageUnpin(entry) {
				this.$emit('messageUnpin', {
					messageId: entry.messageId,
					isPersonal: entry.isPersonal
				});
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-dialog-chat__pinned_container" data-testid="im-pinned-container">
			<PinnedHeader
				:message="upcomingMessage"
				:isPersonalPin="upcomingEntry.isPersonal"
				:messagePosition="upcomingEntryIndex + 1"
				:showUnpinIcon="showHeaderUnpinIcon"
				:listPinCounter="listPinCounter"
				:isSingleEntry="isSingleEntry"
				:isListOpened="isListOpened"
				:contextDialogId="dialogId"
				:isSearchOpened="isSearchOpened"
				:searchQuery="searchQuery"
				:commonCounter="commonCounter"
				:personalCounter="personalCounter"
				:filter="filter"
				:isScrolled="isScrolled"
				:isSetComplete="isSetComplete"
				@update:filter="filter = $event"
				@toggleList="toggleList"
				@toggleSearch="onToggleSearch"
				@update:searchQuery="searchQuery = $event"
				@messageUnpin="emitMessageUnpin(upcomingEntry)"
				@messageClick="clickOnHeaderMessage"
			/>
			<!-- lies under the panel and over the feed, so a press anywhere else closes the list -->
			<div
				v-if="isListOpened"
				class="bx-im-dialog-chat__pinned_list_catcher"
				data-testid="im-pinned-list-catcher"
				@click="toggleList(false)"
			></div>
			<div class="bx-im-dialog-chat__pinned_list_slot">
			<transition name="pinned-list">
				<PinnedList
					v-if="isListOpened"
					ref="list"
					:sequence="sequence"
					:commonPins="commonPins"
					:personalPins="personalPins"
					:showCommonUnpinIcon="showUnpinIcon"
					:showPersonalUnpinIcon="showPersonalUnpinIcon"
					:listId="listId"
					:searchQuery="searchQuery"
					:filter="filter"
					:isSearchOpened="isSearchOpened"
					@update:searchQuery="searchQuery = $event"
					@update:isScrolled="isScrolled = $event"
					@entryClick="clickOnListEntry"
					@entryUnpin="emitMessageUnpin"
					@close="toggleList(false)"
				/>
			</transition>
			</div>
		</div>
	`
	};

	const CONTAINER_HEIGHT = 44;
	const CONTAINER_WIDTH = 60;
	const MESSAGE_TEXT_NODE_CLASS = '.bx-im-message-text-content__container';
	const POPUP_ID = 'im-quote-button-popup';

	// @vue/component
	const QuoteButton = {
		name: 'QuoteButton',
		components: {
			MessengerPopup: im_v2_component_elements_popup.MessengerPopup
		},
		props: {
			dialogId: {
				type: String,
				default: ''
			},
			targetPosition: {
				type: Object,
				required: true,
				validator(value) {
					return main_core.Type.isNumber(value.left) && main_core.Type.isNumber(value.top);
				}
			}
		},
		data() {
			return {
				text: '',
				message: null
			};
		},
		computed: {
			POPUP_ID: () => POPUP_ID,
			config() {
				const {
					top,
					left
				} = this.targetPosition;
				const offsetLeftForCenteredPopup = left - CONTAINER_WIDTH / 2;
				return {
					bindElement: {
						top,
						left: offsetLeftForCenteredPopup
					},
					className: 'bx-im-dialog-chat__quote-button_scope',
					background: 'transparent',
					bindOptions: {
						position: 'top'
					},
					animation: 'fading-slide',
					width: CONTAINER_WIDTH,
					height: CONTAINER_HEIGHT,
					autoHide: true,
					padding: 0,
					focusTrap: false
				};
			}
		},
		mounted() {
			main_core.Event.bind(window, 'mousedown', this.onMouseDown);
		},
		beforeUnmount() {
			main_core.Event.unbind(window, 'mousedown', this.onMouseDown);
		},
		methods: {
			onMessageMouseUp(message, event) {
				if (event.button === 2) {
					return;
				}
				this.prepareSelectedText();
				this.message = message;
			},
			onMouseDown(event) {
				const container = this.$refs.container;
				if (!container || container.contains(event.target)) {
					return;
				}
				this.$emit('close');
			},
			prepareSelectedText() {
				if (im_v2_lib_utils.Utils.browser.isFirefox()) {
					this.text = window.getSelection().toString();
					return;
				}
				const range = window.getSelection().getRangeAt(0);
				const rangeContents = range.cloneContents();
				let nodesToIterate = rangeContents.childNodes;
				const messageNode = rangeContents.querySelector(MESSAGE_TEXT_NODE_CLASS);
				if (messageNode) {
					nodesToIterate = messageNode.childNodes;
				}
				for (const node of nodesToIterate) {
					if (this.isImage(node)) {
						this.text += node.getAttribute('data-code') ?? node.getAttribute('alt');
					} else if (this.isLineBreak(node)) {
						this.text += '\n';
					} else {
						this.text += node.textContent;
					}
				}
			},
			isImage(node) {
				if (!(node instanceof HTMLElement)) {
					return false;
				}
				return node.tagName.toLowerCase() === 'img';
			},
			isLineBreak(node) {
				return node.nodeName.toLowerCase() === 'br';
			},
			isText(node) {
				return node.nodeName === '#text';
			},
			onQuoteClick() {
				const text = im_v2_lib_quote.Quote.prepareInlineMessageQuote(this.message, this.text);
				im_v2_lib_quote.Quote.sendQuoteEvent({
					text,
					dialogId: this.dialogId,
					context: {
						emitter: this.getEmitter()
					}
				});
				this.$emit('close');
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			}
		},
		template: `
		<MessengerPopup
			:id="POPUP_ID"
			:config="config"
			@close="$emit('close')"
		>
			<div ref="container" @click="onQuoteClick" class="bx-im-dialog-chat__quote-button">
				<div class="bx-im-dialog-chat__quote-icon"></div>
				<div class="bx-im-dialog-chat__quote-icon --hover"></div>
			</div>
		</MessengerPopup>
	`
	};

	function findUniqueNumbers(arr1, arr2) {
		const set1 = new Set(arr1);
		const set2 = new Set(arr2);
		return [...arr1.filter(num => !set2.has(num)), ...arr2.filter(num => !set1.has(num))];
	}

	const sharedQueues = new Map();

	/**
	 * @description
	 * Adds a delay between calls to the fn function.
	 * Calls with the same function execute this function in the same sequence
	 * @param fn
	 * @param delay
	 * @param context
	 * @returns Function
	 */
	function sequentializeShared(fn, delay, context = null) {
		if (sharedQueues.has(fn)) {
			return sharedQueues.get(fn);
		}
		const wrapped = sequentialize(fn, delay, context);
		sharedQueues.set(fn, wrapped);
		return wrapped;
	}
	function sequentialize(fn, delay, context = null) {
		const queue = [];
		let isRunning = false;
		async function run() {
			if (isRunning) {
				return;
			}
			isRunning = true;
			const task = queue.shift();
			if (!task) {
				isRunning = false;
				return;
			}
			const result = fn.apply(context, task.args);
			await wait(delay);
			task.resolve(result);
			isRunning = false;
			run();
		}
		return (...args) => {
			return new Promise(resolve => {
				queue.push({
					args,
					resolve
				});
				run();
			});
		};
	}
	function wait(ms) {
		return new Promise(resolve => {
			setTimeout(resolve, ms);
		});
	}

	const MessageAudiencePopup = ui_vue3.defineAsyncComponent(() => {
		return main_core.Runtime.loadExtension('im.v2.component.elements.message-audience-popup').then(({
			MessageAudiencePopup: PopupComponent
		}) => PopupComponent);
	});
	// @vue/component
	const ChatDialog = {
		name: 'ChatDialog',
		components: {
			MessageList: im_v2_component_messageList.MessageList,
			PinnedMessages,
			QuoteButton,
			FloatButtons,
			PullStatus: pull_vue3_status.PullStatus,
			ForwardPopup: im_v2_component_entitySelector.ForwardPopup,
			GuestNamePopup: im_v2_component_elements_guestNamePopup.GuestNamePopup,
			MessageAudiencePopup
		},
		props: {
			dialogId: {
				type: String,
				default: ''
			},
			saveScrollOnExit: {
				type: Boolean,
				default: true
			},
			reloadOnExit: {
				type: Boolean,
				default: true
			},
			clearOnExit: {
				type: Boolean,
				default: false
			},
			directForward: {
				type: Boolean,
				default: false
			},
			// A chat with a scroll of its own hands over the ready instance, and handing it over means giving it
			// away: this dialog destroys the manager it was handed exactly as it destroys the one it builds itself
			// (im/.ai/knowledge-base/architecture/web-frontend/architecture.md)
			scrollManager: {
				type: Object,
				default: null
			}
		},
		emits: ['startScrollEnd'],
		data() {
			return {
				forwardPopup: {
					show: false,
					messagesIds: []
				},
				messageAudiencePopup: {
					show: false,
					messageId: 0,
					bindElement: null
				},
				contextMode: {
					active: false,
					messageIsLoaded: false
				},
				isScrolledUp: false,
				lastScrollContentHeight: 0,
				windowFocused: false,
				showQuoteButton: false,
				isJumpingToAnchor: false,
				messagesToRead: new Set(),
				containerHeight: 0,
				quoteButtonPosition: {},
				shouldShowGuestNamePopup: false,
				// asked of the scroll manager once: a chat does not change this while it is open
				keepContentAtBottom: true
			};
		},
		computed: {
			layout() {
				return this.$store.getters['application/getLayout'];
			},
			dialog() {
				return this.$store.getters['chats/get'](this.dialogId, true);
			},
			isChatOpenedInWidget() {
				return this.$store.getters['copilot/isChatOpenedInWidget'](this.dialogId);
			},
			shouldForwardDirectly() {
				return this.directForward || this.isChatOpenedInWidget;
			},
			dialogInited() {
				return this.dialog.inited;
			},
			messageCollection() {
				return this.$store.getters['messages/getByChatId'](this.dialog.chatId);
			},
			pinnedMessages() {
				return this.$store.getters['messages/pin/getPinned'](this.dialog.chatId);
			},
			personalPinnedMessages() {
				const personalPins = this.$store.getters['messages/pin/getPersonalPinned'](this.dialog.chatId);
				return personalPins.map(pin => this.$store.getters['messages/getById'](pin.messageId));
			},
			hasPinnedMessages() {
				return this.pinnedMessages.length > 0 || this.personalPinnedMessages.length > 0;
			},
			chatCounter() {
				return this.$store.getters['counters/getCounterByChatId'](this.dialog.chatId);
			},
			isOpened() {
				const openedDialogId = this.$store.getters['application/getLayout'].entityId;
				return this.dialogId === openedDialogId;
			},
			isGuest() {
				return this.dialog.role === im_v2_const.UserRole.guest;
			},
			isCurrentUserGuest() {
				return this.$store.getters['users/isGuest'](im_v2_application_core.Core.getUserId());
			},
			debouncedScrollHandler() {
				const SCROLLING_DEBOUNCE_DELAY = 100;
				return main_core.Runtime.debounce(this.getScrollManager().onScroll, SCROLLING_DEBOUNCE_DELAY, this.getScrollManager());
			},
			debouncedReadHandler() {
				const READING_DEBOUNCE_DELAY = 50;
				return main_core.Runtime.debounce(this.readQueuedMessages, READING_DEBOUNCE_DELAY, this);
			},
			sequentiallyHighlightMessageHandler() {
				return sequentializeShared(this.highlightMessage, 300, this);
			},
			showScrollButton() {
				return this.isScrolledUp || this.dialog.hasNextPage;
			},
			anchorMessages() {
				return this.$store.getters['messages/anchors/getChatMessageIdsWithAnchors'](this.dialog.chatId);
			},
			hasCommentsOnTop() {
				return this.$store.getters['messages/comments/areOpenedForChannel'](this.dialogId);
			}
		},
		watch: {
			anchorMessages(newValue, oldValue) {
				const newMessageIdsWithAnchor = findUniqueNumbers(newValue, oldValue);
				const visibleMessageIds = this.getVisibleMessagesManager().getVisibleMessages();
				newMessageIdsWithAnchor.forEach(messageId => {
					if (visibleMessageIds.includes(messageId)) {
						this.getAnchorService().debouncedReadMessageAnchors(messageId);
					}
				});
			},
			dialogInited(newValue, oldValue) {
				if (!newValue || oldValue) {
					return;
				}
				// first opening
				this.getPullWatchManager().subscribe();
				this.onChatInited();
			},
			hasCommentsOnTop: {
				handler(newValue) {
					const commentsWereClosed = newValue === false;
					if (!commentsWereClosed) {
						return;
					}
					this.readVisibleMessages();
				},
				flush: 'post'
			}
		},
		created() {
			im_v2_lib_logger.Logger.warn('Dialog: Chat created', this.dialogId);
			// kept out of the reactive state: nothing renders from it
			this.highlightManager = new HighlightManager();
			this.dateNavigationManager = new DateNavigationManager(messageId => {
				return this.goToMessageContext(messageId, {
					highlightDate: true
				});
			});
			this.initContextMode();
		},
		async mounted() {
			await this.$nextTick();
			this.containerHeight = this.$refs.container.clientHeight;
			this.shouldShowGuestNamePopup = im_v2_lib_guest.GuestManager.getInstance().getGuestNamePopupState();
			this.keepContentAtBottom = this.getScrollManager().keepsContentAtBottom();
			this.getScrollManager().setContainer(this.getContainer());
			this.getScrollManager().observeResize();
			if (this.dialogInited) {
				// second+ opening
				this.getPullWatchManager().subscribe();
				this.onChatInited();
			}
			// there are P&P messages
			else if (!this.dialogInited && this.messageCollection.length > 0) {
				this.scrollOnStart();
			}
			this.windowFocused = document.hasFocus();
			this.subscribeToEvents();
		},
		beforeUnmount() {
			this.highlightManager.clear();
			this.unsubscribeFromEvents();
			// a manager the chat handed over outlives this dialog, and these three handlers are what
			// would keep the component that left reachable from it
			if (this.chatScrollManager) {
				this.chatScrollManager.unsubscribe(ScrollManager.events.onScrollTriggerUp, this.onScrollTriggerUp);
				this.chatScrollManager.unsubscribe(ScrollManager.events.onScrollTriggerDown, this.onScrollTriggerDown);
				this.chatScrollManager.unsubscribe(ScrollManager.events.onScrollThresholdPass, this.onScrollThresholdPass);
			}
			if (this.dialogInited) {
				this.saveScrollPosition();
				void this.handleMessagesOnExit();
			}
			this.getPullWatchManager().unsubscribe();
			this.closeDialogPopups();
			this.forwardPopup.show = false;
			this.onCloseMessageAudiencePopup();
			this.readAllAnchors();
			this.getEmitter().emit(im_v2_const.EventType.dialog.onCloseChat, {
				dialogId: this.dialogId
			});
			// destroy the scroll manager last: it lets go of the scrollable area, and saveScrollPosition()
			// above asks it where the scroll stood
			this.getScrollManager().destroy();
		},
		methods: {
			async scrollOnStart() {
				await this.$nextTick();
				const startScroll = this.applyStartScroll();
				try {
					// the only branch that goes to the server settles later, and the scroll stands where it
					// will stay only by then; a context that failed to load still ends the start scroll
					await startScroll;
				} catch (error) {
					im_v2_lib_logger.Logger.warn('Dialog: the start scroll could not load its context', error);
				}
				this.$emit('startScrollEnd');
			},
			applyStartScroll() {
				// we loaded chat with context
				if (this.contextMode.active && this.contextMode.messageIsLoaded) {
					this.getScrollManager().scrollToMessage(this.layout.contextId);
					void this.$nextTick(() => {
						this.highlightMessage(this.layout.contextId);
					});
					return null;
				}

				// chat was loaded before
				if (this.contextMode.active && !this.contextMode.messageIsLoaded) {
					return this.goToMessageContext(this.layout.contextId);
				}

				// marked message
				if (this.dialog.markedId) {
					this.getScrollManager().scrollToMessage(im_v2_const.DialogBlockType.newMessages);
					return null;
				}

				// saved position
				if (this.dialog.savedPositionMessageId && !this.isGuest) {
					im_v2_lib_logger.Logger.warn('Dialog: saved scroll position, scrolling to', this.dialog.savedPositionMessageId);
					this.getScrollManager().scrollToMessage(this.dialog.savedPositionMessageId, {
						withDateOffset: false
					});
					return null;
				}
				const lastReadId = this.$store.getters['chats/getLastReadId'](this.dialogId);
				const isLastMessageId = lastReadId === this.dialog.lastMessageId;
				// unread messages and read messages before them
				if (lastReadId > 0 && !isLastMessageId) {
					im_v2_lib_logger.Logger.warn('Dialog: scroll to "New messages" mark, lastReadId -', lastReadId, 'lastMessageId', this.dialog.lastMessageId);
					this.getScrollManager().scrollToMessage(im_v2_const.DialogBlockType.newMessages);
					return null;
				}

				// Two kinds of chat reach this line: one with nothing read in it at all, and one whose last message
				// is read. Only the first stays where opening put it, however many unread its own count claims
				// (im/.ai/knowledge-base/notes/chat-open-scroll-position.md)
				const hasUnread = this.$store.getters['messages/getFirstUnread'](this.dialog.chatId);
				if (lastReadId === 0) {
					this.getScrollManager().setStartScrollNeeded(false);
					im_v2_lib_logger.Logger.warn('Dialog: dont scroll, hasUnread -', hasUnread, 'lastReadId', lastReadId);
					return null;
				}

				// no unread messages
				this.getScrollManager().scrollToBottom();
				return null;
			},
			showLoadingBar() {
				this.getEmitter().emit(im_v2_const.EventType.dialog.showLoadingBar, {
					dialogId: this.dialogId
				});
			},
			hideLoadingBar() {
				this.getEmitter().emit(im_v2_const.EventType.dialog.hideLoadingBar, {
					dialogId: this.dialogId
				});
			},
			async goToMessageContext(messageId, params = {}) {
				// a running animated scroll would keep carrying the list to the target of the previous jump
				this.getScrollManager().cancelAnimatedScroll();
				const {
					position = ScrollManager.scrollPosition.messageTop,
					highlightDate
				} = params;
				const hasMessage = this.$store.getters['messages/hasMessage']({
					chatId: this.dialog.chatId,
					messageId
				});
				if (hasMessage) {
					im_v2_lib_logger.Logger.warn('Dialog: we have this message, scrolling to it', messageId);
					await this.getScrollManager().animatedScrollToMessage(messageId, {
						position
					});
					this.applyHighlight(messageId, highlightDate);
					return;
				}
				this.showLoadingBar();
				try {
					await this.getMessageService().loadContext(messageId);
					await this.$nextTick();
				} finally {
					this.hideLoadingBar();
				}
				this.getScrollManager().scrollToMessage(messageId, {
					position
				});
				await this.$nextTick();
				this.applyHighlight(messageId, highlightDate);
			},
			applyHighlight(messageId, highlightDate) {
				if (highlightDate) {
					this.highlightDay(messageId);
					return;
				}
				this.highlightMessage(messageId);
			},
			highlightMessage(messageId) {
				this.highlightManager.show(this.getScrollManager().getDomElementById(messageId));
			},
			// Lights the divider of the day and says that day to a screen reader. No guard for a chat
			// already left: its list is off the page, so nothing lights up and nothing is said.
			highlightDay(messageId) {
				const message = this.$store.getters['messages/getById'](messageId);
				const container = this.getContainer();
				const dateTitle = message && container ? im_v2_component_messageList.getDateGroupTitleElement(container, message.date) : null;
				if (!this.highlightManager.show(dateTitle)) {
					return;
				}
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('IM_DIALOG_CHAT_DATE_NAVIGATION_JUMP_ANNOUNCEMENT', {
					'#DATE#': dateTitle.textContent.trim()
				}));
			},
			saveScrollPosition() {
				if (!this.saveScrollOnExit) {
					return;
				}
				let savedPositionMessageId = this.getVisibleMessagesManager().getFirstMessageId();
				if (this.getScrollManager().isAtOrBelowContentBottom()) {
					savedPositionMessageId = 0;
				}
				this.$store.dispatch('chats/update', {
					dialogId: this.dialogId,
					fields: {
						savedPositionMessageId
					}
				});
			},
			async handleMessagesOnExit() {
				if (this.clearOnExit) {
					void this.getChatService().clearChat(this.dialogId);
					return;
				}
				await this.getChatService().readChatQueuedMessages(this.dialog.chatId);
				if (this.reloadOnExit) {
					const LOAD_MESSAGES_ON_EXIT_DELAY = 200;
					setTimeout(async () => {
						// the user came back before the reload fell due: the start scroll has already placed the list in
						// front of him, and a reload would only take it off the screen
						if (this.$store.getters['application/isChatOpen'](this.dialogId)) {
							return;
						}
						this.getMessageService().reloadMessageList();
					}, LOAD_MESSAGES_ON_EXIT_DELAY);
				}
			},
			/* region Reading */
			readQueuedMessages() {
				if (!this.messagesCanBeRead()) {
					return;
				}
				[...this.messagesToRead].forEach(messageId => {
					this.getChatService().readMessage(this.dialog.chatId, messageId);
					this.messagesToRead.delete(messageId);
				});
			},
			readVisibleMessages() {
				if (!this.messagesCanBeRead()) {
					return;
				}
				const visibleMessages = this.getVisibleMessagesManager().getVisibleMessages();
				visibleMessages.forEach(messageId => {
					const message = this.$store.getters['messages/getById'](messageId);
					if (!message || !this.messageNeedsReading(message)) {
						return;
					}
					this.getChatService().readMessage(this.dialog.chatId, messageId);
				});
			},
			readAllAnchors() {
				if (this.$store.getters['messages/anchors/isChatHasAnchors'](this.dialog.chatId)) {
					this.getAnchorService().readChatAnchors(this.dialog.chatId);
				}
			},
			// "View later" in a thread turns a read reply back into an unread one while `viewed` stays true:
			// the server keeps the view, only the read border moves back. Filtering by `viewed` alone would
			// never send that read again, so the counter and the plate of the thread would outlive the reply
			// being read (task 256909). Threads only - the comments of a channel keep their own rules.
			messageNeedsReading(message) {
				if (!message.viewed) {
					return true;
				}
				return Boolean(message.unread) && im_v2_lib_channel.ThreadManager.isThread(this.dialogId);
			},
			messagesCanBeRead() {
				if (!this.dialogInited || !this.isChatVisible()) {
					return false;
				}
				const permissionManager = im_v2_lib_permission.PermissionManager.getInstance();
				return permissionManager.canPerformActionByRole(im_v2_const.ActionByRole.readMessage, this.dialogId);
			},
			/* endregion Reading */
			/* region Event handlers */
			onChatInited() {
				// before the feed is read: the plate of the mark is drawn from the chat, and the read that
				// follows takes the counter down without taking the plate away for this look at the feed
				if (im_v2_lib_channel.ThreadManager.isThread(this.dialogId)) {
					im_v2_lib_channel.ThreadManager.restoreLocalMark(this.dialogId);
				}
				this.scrollOnStart();
				this.readVisibleMessages();
				void this.$nextTick(() => {
					this.getChatService().clearDialogMark(this.dialogId);
				});

				// the list is drawn with the inited chat, so only now is there an element to hand over
				void this.$nextTick(() => {
					this.getScrollManager().setMessageListElement(this.getMessageListElement());
				});
				this.sendInitEvents();
				this.sendGuestIdentifiedEvent();
			},
			async onScrollTriggerUp() {
				if (!this.dialogInited || !this.getContainer()) {
					return;
				}
				im_v2_lib_logger.Logger.warn('Dialog: scroll triggered UP');
				const oldAvailableScrollHeight = this.getScrollManager().getAvailableScrollHeight();

				// Insert messages if there are some
				if (this.getMessageService().hasPreparedHistoryMessages()) {
					await this.getMessageService().drawPreparedHistoryMessages();
					this.getScrollManager().adjustScrollOnHistoryAddition(oldAvailableScrollHeight);
					return;
				}

				// check if already loading or no more history
				if (this.getMessageService().isLoading() || !this.dialog.hasPrevPage) {
					return;
				}

				// Load messages and save them
				this.showLoadingBar();
				await this.getMessageService().loadHistory();
				this.hideLoadingBar();
				// Messages loaded and we are at the top
				if (this.getScrollManager().isAtTheTop()) {
					im_v2_lib_logger.Logger.warn('Dialog: we are at the top after history request, inserting messages');
					await this.getMessageService().drawPreparedHistoryMessages();
					this.getScrollManager().adjustScrollOnHistoryAddition(oldAvailableScrollHeight);
				}
			},
			async onScrollTriggerDown() {
				if (!this.dialogInited || !this.getContainer()) {
					return;
				}
				im_v2_lib_logger.Logger.warn('Dialog: scroll triggered DOWN');
				// Insert messages if there are some
				if (this.getMessageService().hasPreparedUnreadMessages()) {
					await this.getMessageService().drawPreparedUnreadMessages();
					return;
				}

				// check if already loading or no more history
				if (this.getMessageService().isLoading() || !this.dialog.hasNextPage) {
					return;
				}

				// Load messages and save them
				this.showLoadingBar();
				await this.getMessageService().loadUnread();
				this.hideLoadingBar();
				// Messages loaded and we are at the bottom
				if (this.getScrollManager().isAtOrBelowContentBottom()) {
					im_v2_lib_logger.Logger.warn('Dialog: we are at the bottom after unread request, inserting messages');
					await this.getMessageService().drawPreparedUnreadMessages();
					this.getScrollManager().checkIfChatIsScrolledUp();
				}
			},
			onScrollThresholdPass(event) {
				this.isScrolledUp = event.getData();
			},
			onHistoryCleared(event) {
				const {
					chatId,
					lastId
				} = event.getData();
				if (this.dialog.chatId !== chatId) {
					return;
				}
				this.getMessageService().clearPreparedMessages(lastId);
			},
			async onScrollToBottom(event) {
				const {
					chatId,
					threshold = im_v2_const.DialogScrollThreshold.halfScreenUp,
					animation = true
				} = event.getData();
				if (this.dialog.chatId !== chatId) {
					return;
				}

				// asked before the unread branch below, which would otherwise carry the scroll away from a chat
				// holding a position of its own whenever the window is not focused
				if (this.getScrollManager().keepsItsPosition()) {
					return;
				}
				if (!this.windowFocused || this.hasVisibleCall()) {
					const firstUnreadId = this.$store.getters['messages/getFirstUnread'](this.dialog.chatId);
					if (firstUnreadId) {
						await this.$nextTick();
						this.getScrollManager().scrollToMessage(firstUnreadId);
						return;
					}
				}
				im_v2_lib_logger.Logger.warn('Dialog: scroll to bottom', chatId, threshold);
				if (threshold === im_v2_const.DialogScrollThreshold.halfScreenUp && this.isScrolledUp) {
					return;
				}
				if (threshold === im_v2_const.DialogScrollThreshold.nearTheBottom && !this.getScrollManager().shouldFollowNewContent()) {
					return;
				}
				await this.$nextTick();
				if (animation) {
					this.getScrollManager().animatedScrollToBottom();
					return;
				}
				this.getScrollManager().scrollToBottom();
			},
			onGoToMessageContext(event) {
				const {
					dialogId,
					messageId,
					highlightDate
				} = event.getData();
				if (this.dialog.dialogId !== dialogId) {
					return;
				}
				this.goToMessageContext(messageId, {
					highlightDate
				});
			},
			onGoToMessageByDate(event) {
				const {
					dialogId,
					date
				} = event.getData();
				if (this.dialog.dialogId !== dialogId) {
					return Promise.resolve();
				}
				return this.dateNavigationManager.goToDate(dialogId, date);
			},
			onPinnedMessageClick(messageId) {
				this.goToMessageContext(messageId);
			},
			// The notification waits for the answer: a way back offered over a mark that did not come off
			// would put on what never left. Analytics counts the press and so stays ahead of the waiting.
			async onPinnedMessageUnpin(payload) {
				const {
					messageId,
					isPersonal
				} = payload;
				if (isPersonal) {
					im_v2_lib_analytics.Analytics.getInstance().messagePins.onUnpin({
						dialogId: this.dialogId,
						pinType: im_v2_lib_analytics.MessagePinType.personal
					});
					if (await this.getMessageService().unpinMessagePersonally(this.dialog.chatId, messageId)) {
						this.notifyAboutUnpin(messageId, true);
					}
					return;
				}
				im_v2_lib_analytics.Analytics.getInstance().messagePins.onUnpin({
					dialogId: this.dialogId
				});
				if (await this.getMessageService().unpinMessage(this.dialog.chatId, messageId)) {
					this.notifyAboutUnpin(messageId, false);
				}
			},
			/**
			 * The record leaves the list and the bar at once, so the way back is offered by the notification
			 * and nowhere else. The chat sorts both lists itself, so the record returns where it stood.
			 */
			notifyAboutUnpin(messageId, isPersonal) {
				im_v2_lib_notifier.Notifier.chat.onMessageUnpinned(isPersonal, () => {
					this.restorePin(messageId, isPersonal);
				});
			},
			// Nothing is sent to analytics: `messagePins` counts marks taken off, and putting one back is
			// the undo of that and not a new pin. The answer is not waited for - there is nothing to say.
			restorePin(messageId, isPersonal) {
				if (isPersonal) {
					void this.getMessageService().pinMessagePersonally(this.dialog.chatId, messageId);
					return;
				}
				void this.getMessageService().pinMessage(this.dialog.chatId, messageId);
			},
			onScroll(event) {
				if (this.isUserScroll(event)) {
					this.closeDialogPopups();
				}

				// the gesture is classified here, not in the debounced handler: 100ms later the
				// programmatic-scroll flag is already cleared and the manager's own moves read as manual
				this.getScrollManager().onRawScroll();
				this.debouncedScrollHandler(event);
			},
			// The list also scrolls without the user: the browser re-clamps scrollTop when the content
			// resizes under a standing viewport - a removed reaction shrinks its message and everything
			// below slides by that height. What the user opened over the list must survive that, so only
			// a scroll of their own closes it. The programmatic flag covers the scrolls we make ourselves.
			isUserScroll(event) {
				const contentHeight = event.target?.scrollHeight ?? 0;
				const previousHeight = this.lastScrollContentHeight;
				this.lastScrollContentHeight = contentHeight;
				if (previousHeight !== 0 && contentHeight !== previousHeight) {
					return false;
				}
				return !this.getScrollManager().isProgrammaticScroll();
			},
			async onScrollButtonClick() {
				if (this.getScrollManager().scrollButtonClicked) {
					void this.handleSecondScrollButtonClick();
					return;
				}
				this.getScrollManager().scrollButtonClicked = true;
				if (this.chatCounter === 0) {
					this.showLoadingBar();
					await this.getMessageService().loadInitialMessages();
					this.hideLoadingBar();
					this.getScrollManager().scrollToBottom();
					return;
				}
				const firstUnreadId = this.$store.getters['messages/getFirstUnread'](this.dialog.chatId);
				if (firstUnreadId) {
					await this.getScrollManager().animatedScrollToMessage(firstUnreadId);
					return;
				}

				// the number taken before the load belongs to a message the list no longer has: the first page is
				// loaded anew, and the message to go to is looked for in what has just been drawn
				this.showLoadingBar();
				await this.getMessageService().loadInitialMessages();
				this.hideLoadingBar();
				await this.$nextTick();
				const currentFirstUnreadId = this.$store.getters['messages/getFirstUnread'](this.dialog.chatId);
				if (!currentFirstUnreadId) {
					this.getScrollManager().scrollToBottom();
					return;
				}
				await this.getScrollManager().animatedScrollToMessage(currentFirstUnreadId);
			},
			async onMentionsButtonClick() {
				if (this.isJumpingToAnchor) {
					return;
				}
				this.isJumpingToAnchor = true;
				await this.goToNearestMessageWithAnchor(im_v2_const.AnchorType.mention);
				this.isJumpingToAnchor = false;
			},
			async onReactionsButtonClick() {
				if (this.isJumpingToAnchor) {
					return;
				}
				this.isJumpingToAnchor = true;
				await this.goToNearestMessageWithAnchor(im_v2_const.AnchorType.reaction);
				this.isJumpingToAnchor = false;
			},
			async goToNearestMessageWithAnchor(anchorType) {
				const nextMessage = this.$store.getters['messages/anchors/getNextMessageIdWithAnchorType'](this.dialog.chatId, anchorType);
				if (nextMessage) {
					await this.goToMessageContext(nextMessage, {
						position: ScrollManager.scrollPosition.messageTop
					});
				}
			},
			onWindowFocus() {
				this.windowFocused = true;
				this.readVisibleMessages();
			},
			onWindowBlur() {
				this.windowFocused = false;
			},
			onCallFold() {
				const callDialogId = im_v2_lib_call.CallManager.getInstance().getCurrentCallDialogId();
				if (callDialogId !== this.dialogId) {
					return;
				}
				this.readVisibleMessages();
			},
			async onShowQuoteButton(event) {
				const {
					message,
					event: $event
				} = event.getData();
				const permissionManager = im_v2_lib_permission.PermissionManager.getInstance();
				if (!permissionManager.canPerformActionByRole(im_v2_const.ActionByRole.send, this.dialogId)) {
					return;
				}
				this.showQuoteButton = true;
				this.quoteButtonPosition = {
					left: $event.pageX,
					top: $event.pageY
				};
				await this.$nextTick();
				this.$refs.quoteButton.onMessageMouseUp(message, $event);
			},
			// The press moves the feed itself instead of asking for a scroll to the bottom: the rules of an
			// arriving message would turn the order of the person into something else or into nothing at all
			async handleSecondScrollButtonClick() {
				this.getScrollManager().scrollButtonClicked = false;

				// what was fetched in reserve goes on screen first: it may be the end of the conversation
				if (this.getMessageService().hasPreparedUnreadMessages()) {
					await this.getMessageService().drawPreparedUnreadMessages();
					await this.$nextTick();
				}
				if (!this.hasLastMessage()) {
					this.showLoadingBar();
					await this.getMessageService().loadContext(this.dialog.lastMessageId);
					this.hideLoadingBar();
					await this.$nextTick();
					this.getScrollManager().scrollToBottom();
					return;
				}
				this.getScrollManager().animatedScrollToBottom();
			},
			// Asked of the list, not of the trait the chat keeps about pages left on the server: a verdict held
			// back for a message that arrived leaves that trait standing while the end is already drawn
			hasLastMessage() {
				const {
					chatId,
					lastMessageId
				} = this.dialog;
				if (!lastMessageId) {
					return true;
				}
				return this.$store.getters['messages/hasMessage']({
					chatId,
					messageId: lastMessageId
				});
			},
			onShowForwardPopup(event) {
				const {
					messagesIds
				} = event.getData();
				this.forwardPopup.messagesIds = messagesIds;
				this.forwardPopup.show = true;
			},
			onCloseForwardPopup() {
				this.forwardPopup.messagesIds = [];
				this.forwardPopup.show = false;
			},
			onShowMessageAudiencePopup(event) {
				const {
					messageId,
					dialogId,
					bindElement
				} = event.getData();
				if (dialogId !== this.dialogId) {
					return;
				}
				this.messageAudiencePopup.messageId = messageId;
				this.messageAudiencePopup.bindElement = bindElement;
				this.messageAudiencePopup.show = true;
			},
			onHideMessageAudiencePopup(event) {
				const {
					messageId
				} = event.getData();
				if (this.messageAudiencePopup.show && this.messageAudiencePopup.messageId === messageId) {
					this.onCloseMessageAudiencePopup();
				}
			},
			onCloseMessageAudiencePopup() {
				if (!this.messageAudiencePopup.show) {
					return;
				}
				const {
					messageId
				} = this.messageAudiencePopup;
				this.messageAudiencePopup.show = false;
				this.messageAudiencePopup.messageId = 0;
				this.messageAudiencePopup.bindElement = null;

				// The popover keeps its own shown flag and would refuse to reopen the popup it thinks is
				// still on screen. State is reset before the event, so the round trip stops right here.
				this.getEmitter().emit(im_v2_const.EventType.dialog.hideMessageAudiencePopup, {
					messageId
				});
			},
			onMessageAudienceUserSelect() {
				this.onCloseMessageAudiencePopup();
				im_v2_lib_menu.MessageMenuManager.getInstance().destroyMenuInstance();
			},
			onMessageIsVisible(event) {
				const {
					messageId,
					dialogId
				} = event.getData();
				if (dialogId !== this.dialogId) {
					return;
				}
				this.getVisibleMessagesManager().setMessageAsVisible(messageId);
				if (this.isChatVisible() === false) {
					return;
				}
				if (this.$store.getters['messages/anchors/isMessageHasAnchors'](messageId)) {
					this.readAnchorsIfMessageVisibleLongEnough(messageId);
				}
				const message = this.$store.getters['messages/getById'](messageId);
				if (message && this.messageNeedsReading(message)) {
					this.messagesToRead.add(messageId);
					this.debouncedReadHandler();
				}
			},
			readAnchorsIfMessageVisibleLongEnough(messageId) {
				const messageVisibilityTimeThreshold = 200;
				if (this.getScrollManager().isScrolling) {
					this.readMessageAnchorsAfterVisibilityThreshold(messageId, messageVisibilityTimeThreshold);
				} else {
					this.getAnchorService().debouncedReadMessageAnchors(messageId);
				}
			},
			readMessageAnchorsAfterVisibilityThreshold(messageId, messageVisibilityTimeThreshold) {
				setTimeout(() => {
					if (this.getVisibleMessagesManager().getVisibleMessages().includes(messageId)) {
						this.sequentiallyHighlightMessageHandler(messageId);
						this.getAnchorService().debouncedReadMessageAnchors(messageId);
					}
				}, messageVisibilityTimeThreshold);
			},
			onMessageIsNotVisible(event) {
				const {
					messageId,
					dialogId
				} = event.getData();
				if (dialogId !== this.dialogId) {
					return;
				}
				this.getVisibleMessagesManager().setMessageAsNotVisible(messageId);
			},
			/* endregion Event handlers */
			/* region Init methods */
			initContextMode() {
				const layoutManager = im_v2_lib_layout.LayoutManager.getInstance();
				if (!layoutManager.isChatContextAvailable(this.dialogId)) {
					return;
				}
				this.contextMode.active = true;
				// chat was loaded before, we didn't load context specifically
				// if chat wasn't loaded before - we load it with context
				this.contextMode.messageIsLoaded = !this.dialogInited;
			},
			getMessageService() {
				if (!this.messageService) {
					this.messageService = new im_v2_provider_service_message.MessageService({
						chatId: this.dialog.chatId
					});
				}
				return this.messageService;
			},
			getChatService() {
				if (!this.chatService) {
					this.chatService = new im_v2_provider_service_chat.ChatService();
				}
				return this.chatService;
			},
			getAnchorService() {
				if (!this.anchorService) {
					this.anchorService = new AnchorService();
				}
				return this.anchorService;
			},
			getScrollManager() {
				if (!this.chatScrollManager) {
					// a chat may keep its manager in reactive state, and a manager reached through a proxy
					// cannot write its own private fields - the dialog works with the object itself
					// (im/.ai/knowledge-base/notes/vue-reactive-proxy-class-instance.md)
					this.chatScrollManager = ui_vue3.toRaw(this.scrollManager) ?? new ScrollManager();
					this.chatScrollManager.subscribe(ScrollManager.events.onScrollTriggerUp, this.onScrollTriggerUp);
					this.chatScrollManager.subscribe(ScrollManager.events.onScrollTriggerDown, this.onScrollTriggerDown);
					this.chatScrollManager.subscribe(ScrollManager.events.onScrollThresholdPass, this.onScrollThresholdPass);
				}
				return this.chatScrollManager;
			},
			getPullWatchManager() {
				if (!this.pullWatchManager) {
					this.pullWatchManager = new PullWatchManager(this.dialogId);
				}
				return this.pullWatchManager;
			},
			getVisibleMessagesManager() {
				if (!this.visibleMessagesManager) {
					this.visibleMessagesManager = new VisibleMessagesManager();
				}
				return this.visibleMessagesManager;
			},
			/* endregion Init methods */
			isChatVisible() {
				return this.windowFocused && !this.hasVisibleCall() && !this.hasCommentsOnTop;
			},
			hasVisibleCall() {
				return im_v2_lib_call.CallManager.getInstance().hasVisibleCall();
			},
			closeDialogPopups() {
				this.showQuoteButton = false;
				main_popup.PopupManager.getPopupById(im_v2_const.PopupType.dialogAvatarMenu)?.close();
				main_popup.PopupManager.getPopupById(im_v2_const.PopupType.dialogMessageMenu)?.close();
				main_popup.PopupManager.getPopupById(im_v2_const.PopupType.dialogReactionUsers)?.close();
				main_popup.PopupManager.getPopupById(im_v2_const.PopupType.dialogReadUsers)?.close();
				main_popup.PopupManager.getPopupById(im_v2_const.PopupType.messageBaseFileMenu)?.close();
			},
			sendInitEvents() {
				const payload = {
					dialogId: this.dialogId,
					chat: this.dialog
				};
				main_core_events.EventEmitter.emit(im_v2_const.EventType.dialog.onDialogInited, payload);
				this.getEmitter().emit(im_v2_const.EventType.dialog.onDialogInited, payload);
			},
			sendGuestIdentifiedEvent() {
				// The first-visit case is signalled by the guest-name popup itself
				// via EventType.guest.onAfterGuestNamePopupClose; here we only handle
				// an already identified guest, for whom the popup will not be shown.
				if (!this.isCurrentUserGuest || im_v2_lib_guest.GuestManager.getInstance().getGuestNamePopupState()) {
					return;
				}
				main_core_events.EventEmitter.emit(im_v2_const.EventType.guest.onInitialChatOpen, {
					dialogId: this.dialogId
				});
			},
			subscribeToEvents() {
				main_core_events.EventEmitter.subscribe(im_v2_const.EventType.dialog.scrollToBottom, this.onScrollToBottom);
				main_core_events.EventEmitter.subscribe(im_v2_const.EventType.dialog.onHistoryCleared, this.onHistoryCleared);
				main_core_events.EventEmitter.subscribe(im_v2_const.EventType.call.onFold, this.onCallFold);
				this.getEmitter().subscribe(im_v2_const.EventType.dialog.onMessageIsVisible, this.onMessageIsVisible);
				this.getEmitter().subscribe(im_v2_const.EventType.dialog.onMessageIsNotVisible, this.onMessageIsNotVisible);
				this.getEmitter().subscribe(im_v2_const.EventType.dialog.goToMessageContext, this.onGoToMessageContext);
				this.getEmitter().subscribe(im_v2_const.EventType.dialog.goToMessageByDate, this.onGoToMessageByDate);
				this.getEmitter().subscribe(im_v2_const.EventType.dialog.showForwardPopup, this.onShowForwardPopup);
				this.getEmitter().subscribe(im_v2_const.EventType.dialog.showMessageAudiencePopup, this.onShowMessageAudiencePopup);
				this.getEmitter().subscribe(im_v2_const.EventType.dialog.hideMessageAudiencePopup, this.onHideMessageAudiencePopup);
				this.getEmitter().subscribe(im_v2_const.EventType.dialog.showQuoteButton, this.onShowQuoteButton);
				main_core.Event.bind(window, 'focus', this.onWindowFocus);
				main_core.Event.bind(window, 'blur', this.onWindowBlur);
			},
			unsubscribeFromEvents() {
				main_core_events.EventEmitter.unsubscribe(im_v2_const.EventType.dialog.scrollToBottom, this.onScrollToBottom);
				main_core_events.EventEmitter.unsubscribe(im_v2_const.EventType.dialog.onHistoryCleared, this.onHistoryCleared);
				main_core_events.EventEmitter.unsubscribe(im_v2_const.EventType.call.onFold, this.onCallFold);
				this.getEmitter().unsubscribe(im_v2_const.EventType.dialog.onMessageIsVisible, this.onMessageIsVisible);
				this.getEmitter().unsubscribe(im_v2_const.EventType.dialog.onMessageIsNotVisible, this.onMessageIsNotVisible);
				this.getEmitter().unsubscribe(im_v2_const.EventType.dialog.goToMessageContext, this.onGoToMessageContext);
				this.getEmitter().unsubscribe(im_v2_const.EventType.dialog.goToMessageByDate, this.onGoToMessageByDate);
				this.getEmitter().unsubscribe(im_v2_const.EventType.dialog.showForwardPopup, this.onShowForwardPopup);
				this.getEmitter().unsubscribe(im_v2_const.EventType.dialog.showMessageAudiencePopup, this.onShowMessageAudiencePopup);
				this.getEmitter().unsubscribe(im_v2_const.EventType.dialog.hideMessageAudiencePopup, this.onHideMessageAudiencePopup);
				this.getEmitter().unsubscribe(im_v2_const.EventType.dialog.showQuoteButton, this.onShowQuoteButton);
				main_core.Event.unbind(window, 'focus', this.onWindowFocus);
				main_core.Event.unbind(window, 'blur', this.onWindowBlur);
			},
			getContainer() {
				return this.$refs.container;
			},
			getMessageListElement() {
				return this.$refs.messageList?.getContainer() ?? null;
			},
			getEmitter() {
				return this.$Bitrix.eventEmitter;
			},
			closeGuestNamePopup() {
				this.shouldShowGuestNamePopup = false;
				im_v2_lib_guest.GuestManager.getInstance().setGuestNamePopupState(false);
			}
		},
		template: `
		<div class="bx-im-dialog-chat__block bx-im-dialog-chat__scope">
			<!-- Top -->
			<slot name="pinned-panel">
				<!-- the bar unfolds with the first pin and folds with the last -->
				<transition name="pinned-slot">
					<PinnedMessages
						v-if="hasPinnedMessages"
						:dialogId="dialogId"
						:messages="pinnedMessages"
						:personalMessages="personalPinnedMessages"
						@messageClick="onPinnedMessageClick"
						@messageUnpin="onPinnedMessageUnpin"
					/>
				</transition>
			</slot>
			<PullStatus/>
			<!-- Message list -->
			<div @scroll="onScroll" class="bx-im-dialog-chat__scroll-container" tabindex="-1" ref="container">
				<slot name="message-list">
					<MessageList
						ref="messageList"
						:dialogId="dialogId"
						:containerHeight="containerHeight"
						:keepContentAtBottom="keepContentAtBottom"
					/>
				</slot>
				<slot name="after-message-list"></slot>
			</div>
			<FloatButtons
				:dialogId="dialogId"
				:isScrolledUp="isScrolledUp"
				@scrollButtonClick="onScrollButtonClick"
				@reactionsButtonClick="onReactionsButtonClick"
				@mentionsButtonClick="onMentionsButtonClick"
			>
				<template #additional-float-button><slot name="additional-float-button" /></template>
			</FloatButtons>
			<!-- Absolute elements -->
			<ForwardPopup
				v-if="forwardPopup.show"
				:messagesIds="forwardPopup.messagesIds"
				:dialogId="dialogId"
				:directForward="shouldForwardDirectly"
				@close="onCloseForwardPopup"
			/>
			<MessageAudiencePopup
				v-if="messageAudiencePopup.show"
				:dialogId="dialogId"
				:messageId="messageAudiencePopup.messageId"
				:bindElement="messageAudiencePopup.bindElement"
				@close="onCloseMessageAudiencePopup"
				@userSelect="onMessageAudienceUserSelect"
			/>
			<GuestNamePopup 
				v-if="dialogInited && shouldShowGuestNamePopup" 
				:dialogId="dialogId" 
				@close="closeGuestNamePopup" 
			/>
			<QuoteButton
				v-if="showQuoteButton"
				:targetPosition="quoteButtonPosition"
				:dialogId="dialogId"
				@close="showQuoteButton = false"
				ref="quoteButton"
			/>
		</div>
	`
	};

	exports.ChatDialog = ChatDialog;
	exports.FloatButton = FloatButton;
	exports.FloatButtonColor = FloatButtonColor;
	exports.FloatButtonIcon = FloatButtonIcon;
	exports.PinnedMessages = PinnedMessages;
	exports.ScrollManager = ScrollManager;

})(this.BX.Messenger.v2.Component.Dialog = this.BX.Messenger.v2.Component.Dialog || {}, BX, BX.Event, BX.Main, BX.UI.Accessibility, BX.Vue3, window, BX.Messenger.v2.Application, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Component.EntitySelector, BX.Messenger.v2.Component, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.Messenger.v2.Service, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Vue3.Components, BX.UI.System.Typography.Vue, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.UI.IconSet, window, BX.Messenger.v2.Lib, BX.Messenger.v2.Component.Elements, BX.UI.System.Chip.Vue, BX.UI.System.Input.Vue, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Component.Elements);
//# sourceMappingURL=chat-dialog.bundle.js.map
