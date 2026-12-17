/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, intranet_aiChatPanel, ui_a11y, ui_notification) {
	'use strict';

	const EXPANDED_CLASS = '--expanded';
	const RESIZING_CLASS = '--resizing';
	const TRIGGER_SELECTOR = '[data-bitrixgpt-trigger]';
	const MIN_WIDTH = 320;
	const MAX_WIDTH_FRACTION = 0.4;
	const DEFAULT_WIDTH = 380;
	const KEYBOARD_WIDTH_STEP = 16;
	const HEADER_SELECTOR = '.dashboard-header';
	const HEADER_FOCUSABLE_SELECTOR = 'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

	// Widget restores last opened dialog from these sessionStorage keys.
	// Without reset embed pages open a stale dialog instead of the latest from recent.
	const WIDGET_DIALOG_STORAGE_KEYS = ['im-ai-assistant-widget-copilotWidgetLastDialogId', 'im-ai-marta-widget-copilotWidgetLastDialogId'];
	class BitrixGptLauncher {
		static #instance = null;
		#panelNode;
		#panel = null;
		#isOpen = false;
		#isFocusHeldOnPanel = false;
		#boundReleasePanelFocus = null;
		#chatRenderObserver = null;
		#mountPromise = null;
		#bitrixGptName = '';
		#isAgentRenamed;
		#createPanel = null;
		#pendingDialogId = null;
		#stubNode = null;
		#stubContentNode = null;
		#resizeHandleNode = null;
		#dragOverlayNode = null;
		#widthHostNode;
		#isDragging = false;
		#isKeyboardResizing = false;
		#dragStartX = 0;
		#dragStartWidth = 0;
		#boundOnPointerMove = null;
		#boundOnPointerUp = null;
		#resizeRafId = null;
		#pendingWidth = 0;
		constructor(options) {
			if (!main_core.Type.isDomNode(options.panelNode)) {
				throw new Error('BitrixGptLauncher: panelNode is required');
			}
			this.#panelNode = options.panelNode;
			this.#bitrixGptName = main_core.Type.isStringFilled(options.bitrixGptName) ? options.bitrixGptName : '';
			this.#isAgentRenamed = options.isAgentRenamed === true;
			this.#createPanel = main_core.Type.isFunction(options.createPanel) ? options.createPanel : null;
			this.#initResizeHandle();
			this.#initAccessibility();
			this.#initTriggerDelegation();
			this.#playIntroGlow();
			if (options.initiallyOpen === true) {
				// skipSync: this is page bootstrap, not a user action — don't overwrite user intent.
				// Defer to idle so the mount doesn't add first-paint jank on top of the synchronous
				// dashboard render.
				const schedule = window.requestIdleCallback || (cb => setTimeout(cb, 0));
				schedule(() => this.#expand({
					skipSync: true
				}));
			}
		}
		static init(options) {
			if (!BitrixGptLauncher.#instance) {
				BitrixGptLauncher.#instance = new BitrixGptLauncher(options);
			}
			return BitrixGptLauncher.#instance;
		}
		static getInstance() {
			return BitrixGptLauncher.#instance;
		}
		isOpen() {
			return this.#isOpen;
		}
		open() {
			if (!this.#isOpen) {
				this.#expand();
			}
		}
		close() {
			if (this.#isOpen) {
				this.#collapse({
					focusTrigger: true
				});
			}
		}

		/**
		 * Switches the open panel to the chat. A panel closed by the user stays closed:
		 * the chat is applied on its next open.
		 */
		async openDialog(chatId) {
			const dialogId = `chat${chatId}`;
			this.hideStub();
			if (!this.#isOpen || !this.#mountPromise) {
				this.#pendingDialogId = dialogId;
				return;
			}
			try {
				await this.#mountPromise;
			} catch {
				this.#pendingDialogId = dialogId;
				return;
			}
			if (!this.#isOpen) {
				this.#pendingDialogId = dialogId;
				return;
			}
			this.#pendingDialogId = null;
			await this.#panel?.changeDialog(dialogId);
		}
		showStub(content) {
			if (!this.#stubNode) {
				this.#stubContentNode = main_core.Tag.render`<div class="dashboard-bitrixgpt-panel__stub-content"></div>`;

				// The stub covers the whole widget including its hide button, so it carries its own way back to the chat.
				const closeTitle = main_core.Loc.getMessage('JS_CORE_WINDOW_CLOSE') ?? '';
				const closeButton = main_core.Tag.render`<button type="button" class="dashboard-bitrixgpt-panel__stub-close"></button>`;
				main_core.Dom.attr(closeButton, {
					'aria-label': closeTitle,
					title: closeTitle
				});
				main_core.Event.bind(closeButton, 'click', () => this.hideStub());
				this.#stubNode = main_core.Tag.render`<div class="dashboard-bitrixgpt-panel__stub"></div>`;
				main_core.Dom.append(closeButton, this.#stubNode);
				main_core.Dom.append(this.#stubContentNode, this.#stubNode);
			}
			main_core.Dom.clean(this.#stubContentNode);
			main_core.Dom.append(content, this.#stubContentNode);
			if (this.#stubNode.parentNode !== this.#panelNode) {
				main_core.Dom.append(this.#stubNode, this.#panelNode);
			}

			// The stub is put in whole, text and all, and a live region inserted with its text is not heard.
			const text = content.textContent.replaceAll(/\s+/g, ' ').trim();
			if (main_core.Type.isStringFilled(text)) {
				ui_a11y.LiveAnnouncer.announce(text);
			}
		}
		hideStub() {
			if (this.#stubNode) {
				main_core.Dom.remove(this.#stubNode);
			}
		}

		// One-shot attention glow on dashboard open; animation lives in aiassistant.marta's avatar.css.
		#playIntroGlow() {
			const trigger = document.querySelector(TRIGGER_SELECTOR);
			const avatarWrapper = trigger?.querySelector('.aiassistant-marta__avatar-wrapper');
			if (!avatarWrapper) {
				return;
			}
			main_core.Dom.remove(avatarWrapper.querySelector('.aiassistant-marta__glow-svg'));
			main_core.Dom.addClass(avatarWrapper, '--highlighting');
			const glow = main_core.Dom.create('img', {
				attrs: {
					className: 'aiassistant-marta__glow-svg',
					src: '/bitrix/js/aiassistant/marta/image/bitrixgpt-glow.webp',
					alt: '',
					role: 'presentation',
					'aria-hidden': 'true'
				}
			});
			main_core.Dom.prepend(glow, avatarWrapper);
			main_core.Event.bindOnce(glow, 'animationend', () => {
				main_core.Dom.removeClass(avatarWrapper, '--highlighting');
				main_core.Dom.remove(glow);
			});
		}
		#initAccessibility() {
			main_core.Dom.attr(this.#panelNode, {
				role: 'region',
				tabindex: '-1',
				'aria-label': this.#getPanelLabel()
			});
			this.#syncAccessibilityState();
			main_core.Event.bind(this.#panelNode, 'keydown', this.#onPanelKeyDown.bind(this));
			main_core.Event.bind(this.#panelNode, 'focusin', this.#onPanelFocusIn.bind(this));
			this.#boundReleasePanelFocus = this.#releasePanelFocus.bind(this);
			this.#chatRenderObserver = new MutationObserver(this.#onChatRender.bind(this));
		}
		#getPanelLabel() {
			if (main_core.Type.isStringFilled(this.#bitrixGptName)) {
				return this.#getNamedMessage('BICONNECTOR_BITRIXGPT_LAUNCHER_PANEL_ARIA', 'BICONNECTOR_BITRIXGPT_LAUNCHER_AGENT_PANEL_ARIA');
			}
			return main_core.Loc.getMessage('BICONNECTOR_BITRIXGPT_LAUNCHER_PANEL_DEFAULT_ARIA');
		}
		#getNamedMessage(legacyKey, renamedKey) {
			const key = this.#isAgentRenamed && main_core.Loc.hasMessage(renamedKey) ? renamedKey : legacyKey;
			return main_core.Loc.getMessage(key, {
				'#BITRIXGPT_NAME#': this.#bitrixGptName
			});
		}
		#syncAccessibilityState() {
			main_core.Dom.attr(this.#panelNode, 'inert', this.#isOpen ? null : '');
			const panelId = main_core.Type.isStringFilled(this.#panelNode.id) ? this.#panelNode.id : null;
			this.#getTriggers().forEach(trigger => {
				main_core.Dom.attr(trigger, {
					'aria-expanded': this.#isOpen ? 'true' : 'false',
					'aria-controls': panelId
				});
			});
		}
		#getTriggers() {
			return [...document.querySelectorAll(TRIGGER_SELECTOR)];
		}

		// The AI button that is seen; without one, the AI button of the header and then the first control of the header,
		// so the focus never falls onto the body.
		#focusTrigger() {
			const isSeen = node => node.getClientRects().length > 0;
			const header = document.querySelector(HEADER_SELECTOR);
			const candidates = [...this.#getTriggers().filter(trigger => isSeen(trigger)), ...(header?.querySelectorAll(TRIGGER_SELECTOR) ?? []), ...[...(header?.querySelectorAll(HEADER_FOCUSABLE_SELECTOR) ?? [])].filter(node => isSeen(node))];
			for (const candidate of candidates) {
				candidate.focus();
				if (document.activeElement === candidate) {
					return;
				}
			}
		}

		// When the panel covers the page (narrow window) the AI button is laid out but hidden under it.
		#isTriggerOnScreen() {
			this.#finishPanelTransition();
			return this.#getTriggers().some(trigger => {
				const rect = trigger.getBoundingClientRect();
				if (rect.width === 0 || rect.height === 0) {
					return false;
				}
				const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
				return hit !== null && trigger.contains(hit);
			});
		}

		// The opened panel squeezes the page only at the end of its slide: until then the AI button is still seen,
		// though the panel is about to cover it. The button is judged on the layout the panel settles in.
		#finishPanelTransition() {
			if (!main_core.Type.isFunction(this.#panelNode.getAnimations)) {
				return;
			}
			this.#panelNode.getAnimations().forEach(animation => {
				if (main_core.Type.isStringFilled(animation.transitionProperty)) {
					animation.finish();
				}
			});
		}

		// The chat field takes the focus on its own once the widget is mounted, and Tab never leaves it.
		// Until the user acts, the focus stays on the first other control of the chat, where its ring is seen;
		// the container keeps it while the chat is loading. Either way the name of the panel is heard on entering it.
		#holdPanelFocus() {
			this.#focusPanelEntry();
			if (this.#isFocusHeldOnPanel) {
				return;
			}
			this.#isFocusHeldOnPanel = true;
			main_core.Event.bind(document, 'keydown', this.#boundReleasePanelFocus, true);
			main_core.Event.bind(document, 'pointerdown', this.#boundReleasePanelFocus, true);
			this.#chatRenderObserver.observe(this.#panelNode, {
				childList: true,
				subtree: true
			});
		}
		#releasePanelFocus() {
			this.#isFocusHeldOnPanel = false;
			main_core.Event.unbind(document, 'keydown', this.#boundReleasePanelFocus, true);
			main_core.Event.unbind(document, 'pointerdown', this.#boundReleasePanelFocus, true);
			this.#chatRenderObserver.disconnect();
		}

		// The head of the chat above its field is drawn last: the controls under the field, seen earlier,
		// would take the focus only for a moment.
		#getPanelEntry() {
			let entry = null;
			for (const node of this.#panelNode.querySelectorAll('button, a[href], [tabindex], textarea')) {
				if (node.tagName === 'TEXTAREA') {
					return entry ?? this.#panelNode;
				}
				const isEntry = entry === null && node !== this.#resizeHandleNode && node.tabIndex >= 0 && !node.disabled && !node.isContentEditable && node.getClientRects().length > 0;
				if (isEntry) {
					entry = node;
				}
			}
			return this.#panelNode;
		}
		#focusPanelEntry() {
			const entry = this.#getPanelEntry();
			if (document.activeElement !== entry) {
				entry.focus({
					preventScroll: true
				});
			}
		}

		// The controls of the chat appear and are redrawn after the mount: the focus follows the first of them.
		#onChatRender() {
			const active = document.activeElement;
			const isFocusLost = active === null || active === document.body;
			if (this.#isFocusHeldOnPanel && (isFocusLost || this.#panelNode.contains(active))) {
				this.#focusPanelEntry();
			}
		}
		#onPanelFocusIn(event) {
			if (!this.#isFocusHeldOnPanel) {
				return;
			}

			// The widget never focuses the width handle: the focus there is the user's choice.
			if (event.target === this.#resizeHandleNode) {
				this.#releasePanelFocus();
				return;
			}
			this.#focusPanelEntry();
		}
		#onPanelKeyDown(event) {
			// Esc is left to the widget unless the panel hides the AI button that would reopen it.
			if (event.key !== 'Escape' || event.defaultPrevented || !this.#isOpen || this.#isTriggerOnScreen()) {
				return;
			}
			event.preventDefault();
			this.close();
		}
		#initTriggerDelegation() {
			main_core.Event.bind(this.#widthHostNode, 'click', event => {
				const trigger = event.target?.closest?.(TRIGGER_SELECTOR);
				if (trigger) {
					if (this.#isOpen) {
						this.#collapse();
					} else {
						this.#expand();
					}
				}
			});
		}
		#expand(options = {}) {
			this.#isOpen = true;
			main_core.Dom.addClass(this.#panelNode, EXPANDED_CLASS);
			this.#syncAccessibilityState();
			this.#syncResizeHandleValues();
			if (options.skipSync !== true) {
				this.#holdPanelFocus();
			}
			this.#mountWidget().then(() => {
				if (options.skipSync !== true && this.#isOpen) {
					this.#syncMainChatState(true);
				}
				this.#applyPendingDialog();
			}).catch(error => {
				console.error('BitrixGptLauncher: failed to mount widget', error);
				this.#collapse({
					skipSync: true
				});
				ui_notification.UI.Notification.Center.notify({
					content: this.#getNamedMessage('BICONNECTOR_BITRIXGPT_LAUNCHER_MOUNT_ERROR', 'BICONNECTOR_BITRIXGPT_LAUNCHER_AGENT_MOUNT_ERROR')
				});
			});
		}
		#applyPendingDialog() {
			if (!this.#isOpen || this.#pendingDialogId === null) {
				return;
			}
			const dialogId = this.#pendingDialogId;
			this.#pendingDialogId = null;
			this.#panel?.changeDialog(dialogId).catch(error => {
				console.error('BitrixGptLauncher: failed to change dialog', error);
			});
		}
		#collapse(options = {}) {
			const hadFocus = this.#panelNode.contains(document.activeElement);
			this.#isOpen = false;
			this.#releasePanelFocus();
			main_core.Dom.removeClass(this.#panelNode, EXPANDED_CLASS);
			this.hideStub();
			this.#syncAccessibilityState();

			// inert drops the focus to body: hand it to the AI button instead.
			if (options.focusTrigger === true || hadFocus) {
				this.#focusTrigger();
			}
			if (options.skipSync !== true) {
				this.#syncMainChatState(false);
			}
		}
		#syncMainChatState(isOpen) {
			if (!BX.userOptions || !main_core.Type.isFunction(BX.userOptions.save)) {
				return;
			}
			BX.userOptions.save('aiassistant', 'marta_is_open', null, isOpen ? 'Y' : 'N');
		}
		#mountWidget() {
			if (this.#mountPromise) {
				return this.#mountPromise;
			}
			this.#resetDialogStorage();
			this.#panel = this.#createPanel ? this.#createPanel() : new intranet_aiChatPanel.AiChatPanel({
				events: {
					onHideButtonClick: () => this.close(),
					onError: errors => console.error('BitrixGptLauncher: AI widget error', errors)
				}
			});
			this.#mountPromise = this.#panel.mount(this.#panelNode).catch(error => {
				this.#panel?.unmount();
				this.#panel = null;
				this.#mountPromise = null;
				throw error;
			});

			// The chat wrapper is appended synchronously by mount(): the handle goes after it,
			// so Tab from the panel reaches the chat before the thin width strip.
			main_core.Dom.append(this.#resizeHandleNode, this.#panelNode);
			return this.#mountPromise;
		}
		#resetDialogStorage() {
			WIDGET_DIALOG_STORAGE_KEYS.forEach(key => {
				try {
					sessionStorage.removeItem(key);
				} catch {
					// sessionStorage may be unavailable (private mode, disabled storage).
				}
			});
		}
		#initResizeHandle() {
			// header.php sets --air-right-panel-width inline on .dashboard-layout for first paint;
			// drag updates must land on the same node or the cascade ignores them.
			this.#widthHostNode = this.#panelNode.closest('.dashboard-layout') || document.documentElement;
			this.#resizeHandleNode = main_core.Tag.render`
			<div
				class="dashboard-bitrixgpt-panel__resize-handle"
				role="separator"
				aria-orientation="vertical"
				tabindex="0"
			></div>
		`;
			main_core.Dom.attr(this.#resizeHandleNode, 'aria-label', this.#getResizeHandleLabel());
			this.#syncResizeHandleValues();
			main_core.Dom.append(this.#resizeHandleNode, this.#panelNode);
			this.#boundOnPointerMove = this.#onPointerMove.bind(this);
			this.#boundOnPointerUp = this.#onPointerUp.bind(this);
			main_core.Event.bind(this.#resizeHandleNode, 'pointerdown', this.#onPointerDown.bind(this));
			main_core.Event.bind(this.#resizeHandleNode, 'keydown', this.#onResizeHandleKeyDown.bind(this));
			main_core.Event.bind(this.#resizeHandleNode, 'keyup', this.#finishKeyboardResize.bind(this));
			main_core.Event.bind(this.#resizeHandleNode, 'blur', this.#finishKeyboardResize.bind(this));
			// The maximum follows the window: refresh it before a screen reader tells the values.
			main_core.Event.bind(this.#resizeHandleNode, 'focus', this.#syncResizeHandleValues.bind(this));
		}
		#getResizeHandleLabel() {
			if (main_core.Type.isStringFilled(this.#bitrixGptName)) {
				return this.#getNamedMessage('BICONNECTOR_BITRIXGPT_LAUNCHER_RESIZE_ARIA', 'BICONNECTOR_BITRIXGPT_LAUNCHER_AGENT_RESIZE_ARIA');
			}
			return main_core.Loc.getMessage('BICONNECTOR_BITRIXGPT_LAUNCHER_RESIZE_DEFAULT_ARIA');
		}
		#getMaxWidth() {
			return Math.max(MIN_WIDTH, Math.floor(window.innerWidth * MAX_WIDTH_FRACTION));
		}
		#clampWidth(width) {
			return Math.max(MIN_WIDTH, Math.min(this.#getMaxWidth(), width));
		}

		// The same width the stylesheet clamps --air-right-panel-width to, known without layout of the panel.
		#getCurrentWidth() {
			const value = parseFloat(main_core.Dom.style(this.#widthHostNode, '--air-right-panel-width'));
			return this.#clampWidth(Math.round(Number.isFinite(value) ? value : DEFAULT_WIDTH));
		}
		#syncResizeHandleValues() {
			main_core.Dom.attr(this.#resizeHandleNode, {
				'aria-valuemin': String(MIN_WIDTH),
				'aria-valuemax': String(this.#getMaxWidth()),
				'aria-valuenow': String(this.#getCurrentWidth())
			});
		}
		#onResizeHandleKeyDown(event) {
			if (!this.#isOpen || this.#isDragging) {
				return;
			}
			const currentWidth = this.#getCurrentWidth();
			const targets = {
				ArrowLeft: currentWidth + KEYBOARD_WIDTH_STEP,
				ArrowRight: currentWidth - KEYBOARD_WIDTH_STEP,
				Home: MIN_WIDTH,
				End: this.#getMaxWidth()
			};
			const target = targets[event.key];
			if (!main_core.Type.isNumber(target)) {
				return;
			}
			event.preventDefault();

			// A held key repeats faster than the width animation: like the drag, the series goes without it,
			// so the report iframe is not laid out again on every frame.
			this.#isKeyboardResizing = true;
			main_core.Dom.addClass(this.#panelNode, RESIZING_CLASS);
			const width = this.#clampWidth(target);
			main_core.Dom.style(this.#widthHostNode, '--air-right-panel-width', `${width}px`);
			this.#syncResizeHandleValues();
			if (width !== currentWidth) {
				this.#saveWidth(width);
			}
		}
		#finishKeyboardResize() {
			if (!this.#isKeyboardResizing) {
				return;
			}
			this.#isKeyboardResizing = false;
			if (!this.#isDragging) {
				main_core.Dom.removeClass(this.#panelNode, RESIZING_CLASS);
			}
		}
		#onPointerDown(event) {
			if (!this.#isOpen) {
				return;
			}
			event.preventDefault();
			this.#isDragging = true;
			this.#dragStartX = event.clientX;
			this.#dragStartWidth = this.#panelNode.getBoundingClientRect().width;
			main_core.Dom.addClass(this.#panelNode, RESIZING_CLASS);
			this.#showDragOverlay();
			main_core.Event.bind(document, 'pointermove', this.#boundOnPointerMove);
			main_core.Event.bind(document, 'pointerup', this.#boundOnPointerUp);
			// pointercancel fires when the OS aborts the gesture (window switch, touch
			// gesture takeover). Without it `--resizing` stays on and listeners leak.
			main_core.Event.bind(document, 'pointercancel', this.#boundOnPointerUp);
		}
		#onPointerMove(event) {
			if (!this.#isDragging) {
				return;
			}
			const delta = this.#dragStartX - event.clientX;
			const desired = this.#dragStartWidth + delta;
			const maxWidth = Math.floor(window.innerWidth * MAX_WIDTH_FRACTION);
			this.#pendingWidth = Math.max(MIN_WIDTH, Math.min(maxWidth, desired));

			// Coalesce layout writes to one per frame: the panel sits next to a heavy Superset
			// iframe, so writing --air-right-panel-width on every pointermove floods reflow.
			if (this.#resizeRafId === null) {
				this.#resizeRafId = requestAnimationFrame(() => {
					this.#resizeRafId = null;
					main_core.Dom.style(this.#widthHostNode, '--air-right-panel-width', `${this.#pendingWidth}px`);
				});
			}
		}
		#onPointerUp() {
			if (!this.#isDragging) {
				return;
			}
			this.#isDragging = false;

			// Flush any frame still pending so the final width lands before we measure/save it.
			if (this.#resizeRafId !== null) {
				cancelAnimationFrame(this.#resizeRafId);
				this.#resizeRafId = null;
				main_core.Dom.style(this.#widthHostNode, '--air-right-panel-width', `${this.#pendingWidth}px`);
			}
			main_core.Dom.removeClass(this.#panelNode, RESIZING_CLASS);
			this.#hideDragOverlay();
			this.#syncResizeHandleValues();
			main_core.Event.unbind(document, 'pointermove', this.#boundOnPointerMove);
			main_core.Event.unbind(document, 'pointerup', this.#boundOnPointerUp);
			main_core.Event.unbind(document, 'pointercancel', this.#boundOnPointerUp);
			const finalWidth = Math.round(this.#panelNode.getBoundingClientRect().width);
			if (finalWidth > 0 && finalWidth !== Math.round(this.#dragStartWidth)) {
				this.#saveWidth(finalWidth);
			}
		}
		#showDragOverlay() {
			if (!this.#dragOverlayNode) {
				this.#dragOverlayNode = main_core.Tag.render`
				<div class="dashboard-bitrixgpt-panel__drag-overlay"></div>
			`;
			}
			main_core.Dom.append(this.#dragOverlayNode, document.body);
		}
		#hideDragOverlay() {
			if (this.#dragOverlayNode) {
				main_core.Dom.remove(this.#dragOverlayNode);
			}
		}
		#saveWidth(width) {
			if (!BX.userOptions || !main_core.Type.isFunction(BX.userOptions.save)) {
				return;
			}
			BX.userOptions.save('intranet', 'right_panel_width', null, String(width));
		}
	}

	exports.BitrixGptLauncher = BitrixGptLauncher;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, BX.Intranet, BX.UI.Accessibility, BX.UI.Notification);
//# sourceMappingURL=bitrixgpt-launcher.bundle.js.map
