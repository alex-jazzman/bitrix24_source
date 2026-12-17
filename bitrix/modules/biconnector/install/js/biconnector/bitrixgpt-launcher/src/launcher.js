import { Dom, Event, Loc, Tag, Type } from 'main.core';
import { AiChatPanel } from 'intranet.ai-chat-panel';
import { LiveAnnouncer } from 'ui.a11y';
import { UI } from 'ui.notification';
import './launcher.css';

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
const WIDGET_DIALOG_STORAGE_KEYS = [
	'im-ai-assistant-widget-copilotWidgetLastDialogId',
	'im-ai-marta-widget-copilotWidgetLastDialogId',
];

type LauncherOptions = {
	panelNode: HTMLElement,
	initiallyOpen?: boolean,
	bitrixGptName?: string,
	isAgentRenamed?: boolean,
	createPanel?: () => AiChatPanel,
};

export class BitrixGptLauncher
{
	static #instance: ?BitrixGptLauncher = null;

	#panelNode: HTMLElement;
	#panel: ?AiChatPanel = null;
	#isOpen: boolean = false;
	#isFocusHeldOnPanel: boolean = false;
	#boundReleasePanelFocus: ?Function = null;
	#chatRenderObserver: ?MutationObserver = null;
	#mountPromise: ?Promise<void> = null;
	#bitrixGptName: string = '';
	#isAgentRenamed: boolean;
	#createPanel: ?() => AiChatPanel = null;
	#pendingDialogId: ?string = null;
	#stubNode: ?HTMLElement = null;
	#stubContentNode: ?HTMLElement = null;

	#resizeHandleNode: ?HTMLElement = null;
	#dragOverlayNode: ?HTMLElement = null;
	#widthHostNode: HTMLElement;
	#isDragging: boolean = false;
	#isKeyboardResizing: boolean = false;
	#dragStartX: number = 0;
	#dragStartWidth: number = 0;
	#boundOnPointerMove: ?Function = null;
	#boundOnPointerUp: ?Function = null;
	#resizeRafId: ?number = null;
	#pendingWidth: number = 0;

	constructor(options: LauncherOptions)
	{
		if (!Type.isDomNode(options.panelNode))
		{
			throw new Error('BitrixGptLauncher: panelNode is required');
		}

		this.#panelNode = options.panelNode;
		this.#bitrixGptName = Type.isStringFilled(options.bitrixGptName) ? options.bitrixGptName : '';
		this.#isAgentRenamed = options.isAgentRenamed === true;
		this.#createPanel = Type.isFunction(options.createPanel) ? options.createPanel : null;

		this.#initResizeHandle();
		this.#initAccessibility();
		this.#initTriggerDelegation();
		this.#playIntroGlow();

		if (options.initiallyOpen === true)
		{
			// skipSync: this is page bootstrap, not a user action — don't overwrite user intent.
			// Defer to idle so the mount doesn't add first-paint jank on top of the synchronous
			// dashboard render.
			const schedule = window.requestIdleCallback || ((cb) => setTimeout(cb, 0));
			schedule(() => this.#expand({ skipSync: true }));
		}
	}

	static init(options: LauncherOptions): BitrixGptLauncher
	{
		if (!BitrixGptLauncher.#instance)
		{
			BitrixGptLauncher.#instance = new BitrixGptLauncher(options);
		}

		return BitrixGptLauncher.#instance;
	}

	static getInstance(): ?BitrixGptLauncher
	{
		return BitrixGptLauncher.#instance;
	}

	isOpen(): boolean
	{
		return this.#isOpen;
	}

	open(): void
	{
		if (!this.#isOpen)
		{
			this.#expand();
		}
	}

	close(): void
	{
		if (this.#isOpen)
		{
			this.#collapse({ focusTrigger: true });
		}
	}

	/**
	 * Switches the open panel to the chat. A panel closed by the user stays closed:
	 * the chat is applied on its next open.
	 */
	async openDialog(chatId: number): Promise<void>
	{
		const dialogId = `chat${chatId}`;
		this.hideStub();

		if (!this.#isOpen || !this.#mountPromise)
		{
			this.#pendingDialogId = dialogId;

			return;
		}

		try
		{
			await this.#mountPromise;
		}
		catch
		{
			this.#pendingDialogId = dialogId;

			return;
		}

		if (!this.#isOpen)
		{
			this.#pendingDialogId = dialogId;

			return;
		}

		this.#pendingDialogId = null;
		await this.#panel?.changeDialog(dialogId);
	}

	showStub(content: HTMLElement): void
	{
		if (!this.#stubNode)
		{
			this.#stubContentNode = Tag.render`<div class="dashboard-bitrixgpt-panel__stub-content"></div>`;

			// The stub covers the whole widget including its hide button, so it carries its own way back to the chat.
			const closeTitle = Loc.getMessage('JS_CORE_WINDOW_CLOSE') ?? '';
			const closeButton = Tag.render`<button type="button" class="dashboard-bitrixgpt-panel__stub-close"></button>`;
			Dom.attr(closeButton, { 'aria-label': closeTitle, title: closeTitle });
			Event.bind(closeButton, 'click', () => this.hideStub());

			this.#stubNode = Tag.render`<div class="dashboard-bitrixgpt-panel__stub"></div>`;
			Dom.append(closeButton, this.#stubNode);
			Dom.append(this.#stubContentNode, this.#stubNode);
		}

		Dom.clean(this.#stubContentNode);
		Dom.append(content, this.#stubContentNode);

		if (this.#stubNode.parentNode !== this.#panelNode)
		{
			Dom.append(this.#stubNode, this.#panelNode);
		}

		// The stub is put in whole, text and all, and a live region inserted with its text is not heard.
		const text = content.textContent.replaceAll(/\s+/g, ' ').trim();
		if (Type.isStringFilled(text))
		{
			LiveAnnouncer.announce(text);
		}
	}

	hideStub(): void
	{
		if (this.#stubNode)
		{
			Dom.remove(this.#stubNode);
		}
	}

	// One-shot attention glow on dashboard open; animation lives in aiassistant.marta's avatar.css.
	#playIntroGlow(): void
	{
		const trigger = document.querySelector(TRIGGER_SELECTOR);
		const avatarWrapper = trigger?.querySelector('.aiassistant-marta__avatar-wrapper');
		if (!avatarWrapper)
		{
			return;
		}

		Dom.remove(avatarWrapper.querySelector('.aiassistant-marta__glow-svg'));
		Dom.addClass(avatarWrapper, '--highlighting');

		const glow = Dom.create('img', {
			attrs: {
				className: 'aiassistant-marta__glow-svg',
				src: '/bitrix/js/aiassistant/marta/image/bitrixgpt-glow.webp',
				alt: '',
				role: 'presentation',
				'aria-hidden': 'true',
			},
		});

		Dom.prepend(glow, avatarWrapper);

		Event.bindOnce(glow, 'animationend', () => {
			Dom.removeClass(avatarWrapper, '--highlighting');
			Dom.remove(glow);
		});
	}

	#initAccessibility(): void
	{
		Dom.attr(this.#panelNode, {
			role: 'region',
			tabindex: '-1',
			'aria-label': this.#getPanelLabel(),
		});
		this.#syncAccessibilityState();

		Event.bind(this.#panelNode, 'keydown', this.#onPanelKeyDown.bind(this));
		Event.bind(this.#panelNode, 'focusin', this.#onPanelFocusIn.bind(this));
		this.#boundReleasePanelFocus = this.#releasePanelFocus.bind(this);
		this.#chatRenderObserver = new MutationObserver(this.#onChatRender.bind(this));
	}

	#getPanelLabel(): string
	{
		if (Type.isStringFilled(this.#bitrixGptName))
		{
			return this.#getNamedMessage(
				'BICONNECTOR_BITRIXGPT_LAUNCHER_PANEL_ARIA',
				'BICONNECTOR_BITRIXGPT_LAUNCHER_AGENT_PANEL_ARIA',
			);
		}

		return Loc.getMessage('BICONNECTOR_BITRIXGPT_LAUNCHER_PANEL_DEFAULT_ARIA');
	}

	#getNamedMessage(legacyKey: string, renamedKey: string): string
	{
		const key = this.#isAgentRenamed && Loc.hasMessage(renamedKey) ? renamedKey : legacyKey;

		return Loc.getMessage(key, { '#BITRIXGPT_NAME#': this.#bitrixGptName });
	}

	#syncAccessibilityState(): void
	{
		Dom.attr(this.#panelNode, 'inert', this.#isOpen ? null : '');

		const panelId = Type.isStringFilled(this.#panelNode.id) ? this.#panelNode.id : null;
		this.#getTriggers().forEach((trigger: HTMLElement) => {
			Dom.attr(trigger, {
				'aria-expanded': this.#isOpen ? 'true' : 'false',
				'aria-controls': panelId,
			});
		});
	}

	#getTriggers(): HTMLElement[]
	{
		return [...document.querySelectorAll(TRIGGER_SELECTOR)];
	}

	// The AI button that is seen; without one, the AI button of the header and then the first control of the header,
	// so the focus never falls onto the body.
	#focusTrigger(): void
	{
		const isSeen = (node: HTMLElement): boolean => node.getClientRects().length > 0;
		const header = document.querySelector(HEADER_SELECTOR);
		const candidates = [
			...this.#getTriggers().filter((trigger: HTMLElement) => isSeen(trigger)),
			...(header?.querySelectorAll(TRIGGER_SELECTOR) ?? []),
			...[...(header?.querySelectorAll(HEADER_FOCUSABLE_SELECTOR) ?? [])].filter((node: HTMLElement) => isSeen(node)),
		];

		for (const candidate of candidates)
		{
			candidate.focus();
			if (document.activeElement === candidate)
			{
				return;
			}
		}
	}

	// When the panel covers the page (narrow window) the AI button is laid out but hidden under it.
	#isTriggerOnScreen(): boolean
	{
		this.#finishPanelTransition();

		return this.#getTriggers().some((trigger: HTMLElement) => {
			const rect = trigger.getBoundingClientRect();
			if (rect.width === 0 || rect.height === 0)
			{
				return false;
			}

			const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);

			return hit !== null && trigger.contains(hit);
		});
	}

	// The opened panel squeezes the page only at the end of its slide: until then the AI button is still seen,
	// though the panel is about to cover it. The button is judged on the layout the panel settles in.
	#finishPanelTransition(): void
	{
		if (!Type.isFunction(this.#panelNode.getAnimations))
		{
			return;
		}

		this.#panelNode.getAnimations().forEach((animation: Animation) => {
			if (Type.isStringFilled(animation.transitionProperty))
			{
				animation.finish();
			}
		});
	}

	// The chat field takes the focus on its own once the widget is mounted, and Tab never leaves it.
	// Until the user acts, the focus stays on the first other control of the chat, where its ring is seen;
	// the container keeps it while the chat is loading. Either way the name of the panel is heard on entering it.
	#holdPanelFocus(): void
	{
		this.#focusPanelEntry();
		if (this.#isFocusHeldOnPanel)
		{
			return;
		}

		this.#isFocusHeldOnPanel = true;
		Event.bind(document, 'keydown', this.#boundReleasePanelFocus, true);
		Event.bind(document, 'pointerdown', this.#boundReleasePanelFocus, true);
		this.#chatRenderObserver.observe(this.#panelNode, { childList: true, subtree: true });
	}

	#releasePanelFocus(): void
	{
		this.#isFocusHeldOnPanel = false;
		Event.unbind(document, 'keydown', this.#boundReleasePanelFocus, true);
		Event.unbind(document, 'pointerdown', this.#boundReleasePanelFocus, true);
		this.#chatRenderObserver.disconnect();
	}

	// The head of the chat above its field is drawn last: the controls under the field, seen earlier,
	// would take the focus only for a moment.
	#getPanelEntry(): HTMLElement
	{
		let entry = null;
		for (const node of this.#panelNode.querySelectorAll('button, a[href], [tabindex], textarea'))
		{
			if (node.tagName === 'TEXTAREA')
			{
				return entry ?? this.#panelNode;
			}

			const isEntry = entry === null
				&& node !== this.#resizeHandleNode
				&& node.tabIndex >= 0
				&& !node.disabled
				&& !node.isContentEditable
				&& node.getClientRects().length > 0;
			if (isEntry)
			{
				entry = node;
			}
		}

		return this.#panelNode;
	}

	#focusPanelEntry(): void
	{
		const entry = this.#getPanelEntry();
		if (document.activeElement !== entry)
		{
			entry.focus({ preventScroll: true });
		}
	}

	// The controls of the chat appear and are redrawn after the mount: the focus follows the first of them.
	#onChatRender(): void
	{
		const active = document.activeElement;
		const isFocusLost = active === null || active === document.body;
		if (this.#isFocusHeldOnPanel && (isFocusLost || this.#panelNode.contains(active)))
		{
			this.#focusPanelEntry();
		}
	}

	#onPanelFocusIn(event: FocusEvent): void
	{
		if (!this.#isFocusHeldOnPanel)
		{
			return;
		}

		// The widget never focuses the width handle: the focus there is the user's choice.
		if (event.target === this.#resizeHandleNode)
		{
			this.#releasePanelFocus();

			return;
		}

		this.#focusPanelEntry();
	}

	#onPanelKeyDown(event: KeyboardEvent): void
	{
		// Esc is left to the widget unless the panel hides the AI button that would reopen it.
		if (event.key !== 'Escape' || event.defaultPrevented || !this.#isOpen || this.#isTriggerOnScreen())
		{
			return;
		}

		event.preventDefault();
		this.close();
	}

	#initTriggerDelegation(): void
	{
		Event.bind(this.#widthHostNode, 'click', (event: MouseEvent) => {
			const trigger = event.target?.closest?.(TRIGGER_SELECTOR);
			if (trigger)
			{
				if (this.#isOpen)
				{
					this.#collapse();
				}
				else
				{
					this.#expand();
				}
			}
		});
	}

	#expand(options: { skipSync?: boolean } = {}): void
	{
		this.#isOpen = true;
		Dom.addClass(this.#panelNode, EXPANDED_CLASS);
		this.#syncAccessibilityState();
		this.#syncResizeHandleValues();

		if (options.skipSync !== true)
		{
			this.#holdPanelFocus();
		}

		this.#mountWidget()
			.then(() => {
				if (options.skipSync !== true && this.#isOpen)
				{
					this.#syncMainChatState(true);
				}

				this.#applyPendingDialog();
			})
			.catch((error) => {
				console.error('BitrixGptLauncher: failed to mount widget', error);
				this.#collapse({ skipSync: true });
				UI.Notification.Center.notify({
					content: this.#getNamedMessage(
						'BICONNECTOR_BITRIXGPT_LAUNCHER_MOUNT_ERROR',
						'BICONNECTOR_BITRIXGPT_LAUNCHER_AGENT_MOUNT_ERROR',
					),
				});
			});
	}

	#applyPendingDialog(): void
	{
		if (!this.#isOpen || this.#pendingDialogId === null)
		{
			return;
		}

		const dialogId = this.#pendingDialogId;
		this.#pendingDialogId = null;
		this.#panel?.changeDialog(dialogId).catch((error) => {
			console.error('BitrixGptLauncher: failed to change dialog', error);
		});
	}

	#collapse(options: { skipSync?: boolean, focusTrigger?: boolean } = {}): void
	{
		const hadFocus = this.#panelNode.contains(document.activeElement);

		this.#isOpen = false;
		this.#releasePanelFocus();
		Dom.removeClass(this.#panelNode, EXPANDED_CLASS);
		this.hideStub();
		this.#syncAccessibilityState();

		// inert drops the focus to body: hand it to the AI button instead.
		if (options.focusTrigger === true || hadFocus)
		{
			this.#focusTrigger();
		}

		if (options.skipSync !== true)
		{
			this.#syncMainChatState(false);
		}
	}

	#syncMainChatState(isOpen: boolean): void
	{
		if (!BX.userOptions || !Type.isFunction(BX.userOptions.save))
		{
			return;
		}
		BX.userOptions.save('aiassistant', 'marta_is_open', null, isOpen ? 'Y' : 'N');
	}

	#mountWidget(): Promise<void>
	{
		if (this.#mountPromise)
		{
			return this.#mountPromise;
		}

		this.#resetDialogStorage();

		this.#panel = this.#createPanel ? this.#createPanel() : new AiChatPanel({
			events: {
				onHideButtonClick: () => this.close(),
				onError: (errors) => console.error('BitrixGptLauncher: AI widget error', errors),
			},
		});

		this.#mountPromise = this.#panel.mount(this.#panelNode)
			.catch((error) => {
				this.#panel?.unmount();
				this.#panel = null;
				this.#mountPromise = null;

				throw error;
			});

		// The chat wrapper is appended synchronously by mount(): the handle goes after it,
		// so Tab from the panel reaches the chat before the thin width strip.
		Dom.append(this.#resizeHandleNode, this.#panelNode);

		return this.#mountPromise;
	}

	#resetDialogStorage(): void
	{
		WIDGET_DIALOG_STORAGE_KEYS.forEach((key) => {
			try
			{
				sessionStorage.removeItem(key);
			}
			catch
			{
				// sessionStorage may be unavailable (private mode, disabled storage).
			}
		});
	}

	#initResizeHandle(): void
	{
		// header.php sets --air-right-panel-width inline on .dashboard-layout for first paint;
		// drag updates must land on the same node or the cascade ignores them.
		this.#widthHostNode = this.#panelNode.closest('.dashboard-layout') || document.documentElement;

		this.#resizeHandleNode = Tag.render`
			<div
				class="dashboard-bitrixgpt-panel__resize-handle"
				role="separator"
				aria-orientation="vertical"
				tabindex="0"
			></div>
		`;
		Dom.attr(this.#resizeHandleNode, 'aria-label', this.#getResizeHandleLabel());
		this.#syncResizeHandleValues();
		Dom.append(this.#resizeHandleNode, this.#panelNode);

		this.#boundOnPointerMove = this.#onPointerMove.bind(this);
		this.#boundOnPointerUp = this.#onPointerUp.bind(this);

		Event.bind(this.#resizeHandleNode, 'pointerdown', this.#onPointerDown.bind(this));
		Event.bind(this.#resizeHandleNode, 'keydown', this.#onResizeHandleKeyDown.bind(this));
		Event.bind(this.#resizeHandleNode, 'keyup', this.#finishKeyboardResize.bind(this));
		Event.bind(this.#resizeHandleNode, 'blur', this.#finishKeyboardResize.bind(this));
		// The maximum follows the window: refresh it before a screen reader tells the values.
		Event.bind(this.#resizeHandleNode, 'focus', this.#syncResizeHandleValues.bind(this));
	}

	#getResizeHandleLabel(): string
	{
		if (Type.isStringFilled(this.#bitrixGptName))
		{
			return this.#getNamedMessage(
				'BICONNECTOR_BITRIXGPT_LAUNCHER_RESIZE_ARIA',
				'BICONNECTOR_BITRIXGPT_LAUNCHER_AGENT_RESIZE_ARIA',
			);
		}

		return Loc.getMessage('BICONNECTOR_BITRIXGPT_LAUNCHER_RESIZE_DEFAULT_ARIA');
	}

	#getMaxWidth(): number
	{
		return Math.max(MIN_WIDTH, Math.floor(window.innerWidth * MAX_WIDTH_FRACTION));
	}

	#clampWidth(width: number): number
	{
		return Math.max(MIN_WIDTH, Math.min(this.#getMaxWidth(), width));
	}

	// The same width the stylesheet clamps --air-right-panel-width to, known without layout of the panel.
	#getCurrentWidth(): number
	{
		const value = parseFloat(Dom.style(this.#widthHostNode, '--air-right-panel-width'));

		return this.#clampWidth(Math.round(Number.isFinite(value) ? value : DEFAULT_WIDTH));
	}

	#syncResizeHandleValues(): void
	{
		Dom.attr(this.#resizeHandleNode, {
			'aria-valuemin': String(MIN_WIDTH),
			'aria-valuemax': String(this.#getMaxWidth()),
			'aria-valuenow': String(this.#getCurrentWidth()),
		});
	}

	#onResizeHandleKeyDown(event: KeyboardEvent): void
	{
		if (!this.#isOpen || this.#isDragging)
		{
			return;
		}

		const currentWidth = this.#getCurrentWidth();
		const targets = {
			ArrowLeft: currentWidth + KEYBOARD_WIDTH_STEP,
			ArrowRight: currentWidth - KEYBOARD_WIDTH_STEP,
			Home: MIN_WIDTH,
			End: this.#getMaxWidth(),
		};
		const target = targets[event.key];
		if (!Type.isNumber(target))
		{
			return;
		}

		event.preventDefault();

		// A held key repeats faster than the width animation: like the drag, the series goes without it,
		// so the report iframe is not laid out again on every frame.
		this.#isKeyboardResizing = true;
		Dom.addClass(this.#panelNode, RESIZING_CLASS);

		const width = this.#clampWidth(target);
		Dom.style(this.#widthHostNode, '--air-right-panel-width', `${width}px`);
		this.#syncResizeHandleValues();

		if (width !== currentWidth)
		{
			this.#saveWidth(width);
		}
	}

	#finishKeyboardResize(): void
	{
		if (!this.#isKeyboardResizing)
		{
			return;
		}

		this.#isKeyboardResizing = false;
		if (!this.#isDragging)
		{
			Dom.removeClass(this.#panelNode, RESIZING_CLASS);
		}
	}

	#onPointerDown(event: PointerEvent): void
	{
		if (!this.#isOpen)
		{
			return;
		}

		event.preventDefault();

		this.#isDragging = true;
		this.#dragStartX = event.clientX;
		this.#dragStartWidth = this.#panelNode.getBoundingClientRect().width;

		Dom.addClass(this.#panelNode, RESIZING_CLASS);
		this.#showDragOverlay();

		Event.bind(document, 'pointermove', this.#boundOnPointerMove);
		Event.bind(document, 'pointerup', this.#boundOnPointerUp);
		// pointercancel fires when the OS aborts the gesture (window switch, touch
		// gesture takeover). Without it `--resizing` stays on and listeners leak.
		Event.bind(document, 'pointercancel', this.#boundOnPointerUp);
	}

	#onPointerMove(event: PointerEvent): void
	{
		if (!this.#isDragging)
		{
			return;
		}

		const delta = this.#dragStartX - event.clientX;
		const desired = this.#dragStartWidth + delta;
		const maxWidth = Math.floor(window.innerWidth * MAX_WIDTH_FRACTION);
		this.#pendingWidth = Math.max(MIN_WIDTH, Math.min(maxWidth, desired));

		// Coalesce layout writes to one per frame: the panel sits next to a heavy Superset
		// iframe, so writing --air-right-panel-width on every pointermove floods reflow.
		if (this.#resizeRafId === null)
		{
			this.#resizeRafId = requestAnimationFrame(() => {
				this.#resizeRafId = null;
				Dom.style(this.#widthHostNode, '--air-right-panel-width', `${this.#pendingWidth}px`);
			});
		}
	}

	#onPointerUp(): void
	{
		if (!this.#isDragging)
		{
			return;
		}

		this.#isDragging = false;

		// Flush any frame still pending so the final width lands before we measure/save it.
		if (this.#resizeRafId !== null)
		{
			cancelAnimationFrame(this.#resizeRafId);
			this.#resizeRafId = null;
			Dom.style(this.#widthHostNode, '--air-right-panel-width', `${this.#pendingWidth}px`);
		}

		Dom.removeClass(this.#panelNode, RESIZING_CLASS);
		this.#hideDragOverlay();
		this.#syncResizeHandleValues();

		Event.unbind(document, 'pointermove', this.#boundOnPointerMove);
		Event.unbind(document, 'pointerup', this.#boundOnPointerUp);
		Event.unbind(document, 'pointercancel', this.#boundOnPointerUp);

		const finalWidth = Math.round(this.#panelNode.getBoundingClientRect().width);
		if (finalWidth > 0 && finalWidth !== Math.round(this.#dragStartWidth))
		{
			this.#saveWidth(finalWidth);
		}
	}

	#showDragOverlay(): void
	{
		if (!this.#dragOverlayNode)
		{
			this.#dragOverlayNode = Tag.render`
				<div class="dashboard-bitrixgpt-panel__drag-overlay"></div>
			`;
		}
		Dom.append(this.#dragOverlayNode, document.body);
	}

	#hideDragOverlay(): void
	{
		if (this.#dragOverlayNode)
		{
			Dom.remove(this.#dragOverlayNode);
		}
	}

	#saveWidth(width: number): void
	{
		if (!BX.userOptions || !Type.isFunction(BX.userOptions.save))
		{
			return;
		}
		BX.userOptions.save('intranet', 'right_panel_width', null, String(width));
	}
}
