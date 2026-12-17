/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_system_dialog, main_sidepanel, ui_buttons, ui_analytics, vibecodeconnector_catalogAnalytics, im_public, vibecodeconnector_openApp, vibecodeconnector_openPlatform, main_core_events, main_popup, vibecodeconnector_appCreation, ui_iconSet_api_core, ui_system_typography, ui_system_skeleton, ui_notification, ui_system_menu, ui_cnt, ui_iconSet_outline, ui_iconSet_solid, ui_system_input, clipboard, ui_switcher, ui_dialogs_messagebox, ui_datePicker, ui_entitySelector, ui_system_chip) {
	'use strict';

	const TOOL = 'intranet';
	const CATEGORY = 'vibecode_catalog';
	function sendCatalogAnalytics(payload) {
		ui_analytics.sendData({
			tool: TOOL,
			category: CATEGORY,
			...payload
		});
	}

	/**
	 * The catalog contract of "open the app of this card": synchronous, so that a
	 * caller which has to decide between the slider and a plain navigation (the
	 * side panel binder of the app page) can branch on the answer.
	 */
	function openCatalogAppById(itemId, presentation = {}) {
		return vibecodeconnector_openApp.openAppSlider(itemId, presentation);
	}
	main_core.Extension.getSettings('vibecodeconnector.catalog').get('vibecodeUrl', 'https://vibecode.bitrix24.tech');
	vibecodeconnector_openPlatform.getPlatformUrl();
	function openVibecodeDashboard() {
		vibecodeconnector_openPlatform.openPlatform();
	}
	function openCatalogChat(appChatId, appId = 0, source) {
		if (!main_core.Type.isNumber(appChatId) || appChatId <= 0) {
			return Promise.resolve(false);
		}
		const launch = vibecodeconnector_catalogAnalytics.startCatalogLaunch(appId, source, 'chat_open');
		let request = null;
		try {
			request = im_public.Messenger.openChat(`chat${appChatId}`);
		} catch {
			vibecodeconnector_catalogAnalytics.finishCatalogLaunch(launch, 'error');
			return Promise.resolve(false);
		}
		return Promise.resolve(request).then(() => {
			vibecodeconnector_catalogAnalytics.finishCatalogLaunch(launch, 'success');
			return true;
		}, () => {
			vibecodeconnector_catalogAnalytics.finishCatalogLaunch(launch, 'error');
			return false;
		});
	}

	const EXTENSION_NAME = 'vibecodeconnector.catalog';
	function getCatalogBrand() {
		return main_core.Extension.getSettings(EXTENSION_NAME).get('catalogBrand') === 'alaio' ? 'alaio' : 'bitrix24';
	}
	function getCatalogBrandName() {
		return main_core.Extension.getSettings(EXTENSION_NAME).get('brandName') ?? '';
	}
	function isItemClickOpensChatEnabled() {
		return main_core.Extension.getSettings(EXTENSION_NAME).get('itemClickOpensChat', false) === true;
	}
	function isTabCountersEnabled() {
		return main_core.Extension.getSettings(EXTENSION_NAME).get('tabCounters', false) === true;
	}
	function isMarketplaceName() {
		return main_core.Extension.getSettings(EXTENSION_NAME).get('isMarketplaceName', false) === true;
	}

	class CatalogEmptyState {
		render() {
			const emptyTitleMessageId = getCatalogBrand() === 'alaio' ? 'VIBECODECONNECTOR_CATALOG_POPUP_EMPTY_TITLE_ALAIO' : 'VIBECODECONNECTOR_CATALOG_POPUP_EMPTY_TITLE_BITRIX24';
			const actionButton = new ui_buttons.Button({
				className: 'vibecode-catalog__popup-empty-state-button',
				size: ui_buttons.ButtonSize.MEDIUM,
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.FILLED_SUCCESS,
				text: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_POPUP_EMPTY_BUTTON'),
				props: {
					type: 'button'
				}
			}).render();
			main_core.Event.bind(actionButton, 'click', event => {
				event.preventDefault();
				sendCatalogAnalytics({
					event: 'click_vibecode',
					c_section: 'empty_state'
				});
				openVibecodeDashboard();
			});
			return main_core.Tag.render`
			<div class="vibecode-catalog__empty-popup --ui-context-edge-dark">
				<div class="vibecode-catalog__popup-empty-state">
					<div class="vibecode-catalog__popup-empty-state-text">
						<h4 class="vibecode-catalog__popup-empty-state-title ui-headline --sm">
							${main_core.Loc.getMessage(emptyTitleMessageId)}
						</h4>
						<p class="vibecode-catalog__popup-empty-state-description ui-text --sm">
							${main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_POPUP_EMPTY_DESCRIPTION')}
						</p>
					</div>
					${actionButton}
				</div>
			</div>
		`;
		}
	}

	class CatalogNoAccessState {
		render() {
			return main_core.Tag.render`
			<div class="vibecode-catalog__empty-popup --no-action --ui-context-edge-dark" data-testid="vibecode-catalog-no-access">
				<div class="vibecode-catalog__popup-empty-state">
					<div class="vibecode-catalog__popup-empty-state-text">
						<h4 class="vibecode-catalog__popup-empty-state-title ui-headline --sm">
							${main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_POPUP_NO_ACCESS_TITLE')}
						</h4>
						<p class="vibecode-catalog__popup-empty-state-description ui-text --sm">
							${main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_POPUP_NO_ACCESS_DESCRIPTION')}
						</p>
					</div>
				</div>
			</div>
		`;
		}
	}

	const POPUP_WIDTH_PX = 460;
	const POPUP_BIND_GAP_PX = 6;
	const POPUP_BIND_OFFSET_LEFT_PX = 20;
	const POPUP_VIEWPORT_MARGIN_PX = 16;
	class CatalogPopupPositioner {
		#getRootNode;
		#getBindNode;
		#onReposition;
		#dialogContainer = null;
		#repositionHandler = null;
		#scrollHandler = null;
		constructor(options) {
			this.#getRootNode = options.getRootNode;
			this.#getBindNode = options.getBindNode;
			this.#onReposition = options.onReposition;
		}
		bind() {
			if (this.#repositionHandler) {
				return;
			}
			this.#repositionHandler = () => {
				this.#onReposition?.();
				this.position();
			};
			this.#scrollHandler = () => this.position();
			main_core.Event.bind(window, 'resize', this.#repositionHandler, {
				passive: true
			});
			main_core.Event.bind(window, 'scroll', this.#scrollHandler, {
				passive: true,
				capture: true
			});
		}
		unbind() {
			if (!this.#repositionHandler) {
				return;
			}
			main_core.Event.unbind(window, 'resize', this.#repositionHandler);
			main_core.Event.unbind(window, 'scroll', this.#scrollHandler, true);
			this.#repositionHandler = null;
			this.#scrollHandler = null;
		}
		reset() {
			this.unbind();
			this.#dialogContainer = null;
		}
		position() {
			const container = this.#ensureDialogContainer();
			if (!container) {
				return;
			}
			const bindNode = this.#getBindNode();
			if (!bindNode || !bindNode.isConnected) {
				main_core.Dom.style(container, 'left', '');
				main_core.Dom.style(container, 'top', '');
				main_core.Dom.style(container, 'transform', '');
				return;
			}
			const rect = bindNode.getBoundingClientRect();
			const containerWidth = container.offsetWidth || POPUP_WIDTH_PX;
			const containerHeight = container.offsetHeight;
			const minLeft = window.scrollX + POPUP_VIEWPORT_MARGIN_PX;
			const maxLeft = window.scrollX + document.documentElement.clientWidth - containerWidth - POPUP_VIEWPORT_MARGIN_PX;
			let left = window.scrollX + rect.left + POPUP_BIND_OFFSET_LEFT_PX;
			if (maxLeft > minLeft) {
				left = Math.min(Math.max(left, minLeft), maxLeft);
			} else {
				left = minLeft;
			}
			const availableBelow = window.innerHeight - rect.bottom - POPUP_BIND_GAP_PX - POPUP_VIEWPORT_MARGIN_PX;
			const availableAbove = rect.top - POPUP_BIND_GAP_PX - POPUP_VIEWPORT_MARGIN_PX;
			let top = window.scrollY + rect.bottom + POPUP_BIND_GAP_PX;
			if (containerHeight > 0 && availableBelow < containerHeight && availableAbove > availableBelow) {
				top = window.scrollY + rect.top - containerHeight - POPUP_BIND_GAP_PX;
			}
			main_core.Dom.style(container, 'left', `${Math.round(left)}px`);
			main_core.Dom.style(container, 'top', `${Math.round(Math.max(window.scrollY + POPUP_VIEWPORT_MARGIN_PX, top))}px`);
			main_core.Dom.style(container, 'transform', 'none');
		}
		#ensureDialogContainer() {
			if (this.#dialogContainer && document.body.contains(this.#dialogContainer)) {
				return this.#dialogContainer;
			}
			const container = this.#getRootNode()?.closest('.popup-window') ?? null;
			if (!(container instanceof HTMLElement)) {
				return null;
			}
			this.#dialogContainer = container;
			return container;
		}
	}

	const SLIDER_OPEN_EVENT = 'SidePanel.Slider:onOpenStart';
	const SLIDER_CLOSE_EVENTS = ['SidePanel.Slider:onCloseComplete', 'SidePanel.Slider:onDestroyComplete'];
	/**
	 * While a slider covers the catalog, a click inside it is a click outside the dialog and Esc
	 * belongs to the slider, so both closing paths of the dialog are switched off until the last
	 * slider opened above the catalog is gone.
	 */
	class CatalogPopupSliderGuard {
		#getRootNode;
		#openSliders = new Set();
		#isBound = false;
		#isClosingDisabled = false;
		constructor(options) {
			this.#getRootNode = options.getRootNode;
		}
		bind() {
			if (this.#isBound) {
				return;
			}
			this.#isBound = true;
			main_core_events.EventEmitter.subscribe(SLIDER_OPEN_EVENT, this.#handleSliderOpen);
			for (const eventName of SLIDER_CLOSE_EVENTS) {
				main_core_events.EventEmitter.subscribe(eventName, this.#handleSliderClose);
			}
		}
		reset() {
			if (!this.#isBound) {
				return;
			}
			main_core_events.EventEmitter.unsubscribe(SLIDER_OPEN_EVENT, this.#handleSliderOpen);
			for (const eventName of SLIDER_CLOSE_EVENTS) {
				main_core_events.EventEmitter.unsubscribe(eventName, this.#handleSliderClose);
			}
			this.#openSliders.clear();
			this.#isBound = false;
			this.#isClosingDisabled = false;
		}
		#handleSliderOpen = event => {
			const slider = getEventSlider(event);
			if (slider === null) {
				return;
			}
			this.#openSliders.add(slider);
			if (this.#openSliders.size === 1) {
				this.#setClosingEnabled(false);
			}
		};
		#handleSliderClose = event => {
			const slider = getEventSlider(event);

			// a closed slider is destroyed right after, so the same slider arrives twice
			if (slider !== null) {
				this.#openSliders.delete(slider);
			}

			// an event that names no slider would otherwise leave the catalog locked for good, so
			// the page is asked whether anything is still open - it may only release the lock,
			// never take the tracked sliders away
			if (this.#openSliders.size > 0 && !noSlidersLeft()) {
				return;
			}
			this.#openSliders.clear();
			this.#setClosingEnabled(true);
		};
		#setClosingEnabled(enabled) {
			if (this.#isClosingDisabled === !enabled) {
				return;
			}
			const popup = this.#getPopup();
			if (!popup) {
				console.error('[vibecodeconnector.catalog] the dialog popup is out of reach, the catalog will close under the slider');
				return;
			}
			popup.setAutoHide(enabled);
			popup.setClosingByEsc(enabled);
			this.#isClosingDisabled = !enabled;
		}

		// the dialog keeps its popup private, and the container id is the popup id
		#getPopup() {
			const container = this.#getRootNode()?.closest('.popup-window') ?? null;
			return container instanceof HTMLElement ? main_popup.PopupManager.getPopupById(container.id) : null;
		}
	}
	function noSlidersLeft() {
		const sliders = window.BX?.SidePanel?.Instance?.getOpenSliders?.();
		return Array.isArray(sliders) && sliders.length === 0;
	}
	function getEventSlider(event) {
		const [sliderEvent] = event.getData() ?? [];
		return sliderEvent?.getSlider?.() ?? null;
	}

	const NAME_MAP = {
		chevron: ui_iconSet_api_core.Actions.CHEVRON_RIGHT,
		search: ui_iconSet_api_core.Main.SEARCH_1,
		dots: ui_iconSet_api_core.Outline.MORE_M,
		plus: ui_iconSet_api_core.Actions.PLUS_30,
		close: ui_iconSet_api_core.Outline.CROSS_L,
		market: ui_iconSet_api_core.Outline.MARKET,
		apps: ui_iconSet_api_core.Outline.APPS
	};
	function getIconName(name) {
		return NAME_MAP[name] ?? name;
	}
	function renderIcon(name, size = null) {
		const iconName = getIconName(name);
		const params = {
			icon: iconName
		};
		if (size !== null) {
			params.size = size;
		}
		return new ui_iconSet_api_core.Icon(params).render();
	}

	class CatalogPopupFab {
		#options;
		#node = null;
		#unbind = null;
		constructor(options = {}) {
			this.#options = options;
		}
		render() {
			this.#node ??= this.#renderButton();
			return this.#node;
		}
		destroy() {
			this.#unbind?.();
			this.#unbind = null;
			if (this.#node) {
				main_core.Dom.remove(this.#node);
			}
			this.#node = null;
		}
		#renderButton() {
			const label = main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_CREATE_LABEL');
			const shortLabel = main_core.Loc.getMessage('UI_BUTTONS_CREATE_BTN_TEXT');
			const fab = new ui_buttons.Button({
				className: `vibecode-catalog__fab${this.#options.compact ? ' vibecode-catalog__fab--compact' : ''}`,
				size: this.#options.compact ? ui_buttons.ButtonSize.MEDIUM : ui_buttons.ButtonSize.EXTRA_LARGE,
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.TINTED,
				icon: getIconName('plus'),
				text: this.#options.compact && shortLabel ? shortLabel : label,
				props: {
					type: 'button',
					'aria-label': label
				}
			}).render();
			this.#unbind = vibecodeconnector_appCreation.bindAppCreation(fab, {
				analytics: {
					tool: 'intranet',
					category: 'vibecode_catalog',
					c_section: 'fab'
				},
				getInitialPrompt: () => this.#options.getInitialPrompt?.(),
				onClose: () => this.#options.onCreateClosed?.()
			});
			return fab;
		}
	}

	const SKELETON_TAB_WIDTHS = [70, 49, 63, 128];
	class CatalogSkeleton {
		renderPopup(itemCount) {
			const tabsNode = main_core.Tag.render`
			<nav class="vibecode-catalog__tabs vibecode-catalog__tabs--placeholder" aria-hidden="true"></nav>
		`;
			for (const width of SKELETON_TAB_WIDTHS) {
				main_core.Dom.append(ui_system_skeleton.Line(width, 26, 99), tabsNode);
			}
			return main_core.Tag.render`
			<div class="vibecode-catalog vibecode-catalog--loading">
				<header class="vibecode-catalog__header">
					<h3 class="vibecode-catalog__title ui-headline --md --accent">
						${ui_system_skeleton.Line(200, 26)}
					</h3>
					<div class="vibecode-catalog__search vibecode-catalog__search--placeholder" aria-hidden="true">
						${ui_system_skeleton.Line(null, 34)}
					</div>
					${tabsNode}
				</header>
				<div class="vibecode-catalog__content">
					<div class="vibecode-catalog__body vibecode-catalog__body--static">
						${this.#renderList(itemCount)}
					</div>
				</div>
			</div>
		`;
		}
		appendItems(container, itemCount) {
			for (let i = 0; i < itemCount; i++) {
				main_core.Dom.append(this.renderItem(), container);
			}
		}
		renderItem() {
			return main_core.Tag.render`
			<li class="vibecode-catalog__item vibecode-catalog__item--placeholder" aria-hidden="true">
				<span class="vibecode-catalog__item-icon vibecode-catalog__item-icon--placeholder">
					${ui_system_skeleton.Line(56, 56)}
				</span>
				<div class="vibecode-catalog__item-content vibecode-catalog__item-content--placeholder">
					${ui_system_skeleton.Line(136, 14)}
					<div class="vibecode-catalog__item-subtitle-placeholder">
						${ui_system_skeleton.Line(null, 10)}
						${ui_system_skeleton.Line(168, 10)}
					</div>
				</div>
			</li>
		`;
		}
		#renderList(itemCount) {
			const listNode = main_core.Tag.render`<ul class="vibecode-catalog__list"></ul>`;
			this.appendItems(listNode, itemCount);
			return listNode;
		}
	}

	function createCounter(value, options = {}) {
		return new ui_cnt.Counter({
			value,
			size: options.size ?? ui_cnt.Counter.Size.MEDIUM,
			style: options.style ?? ui_cnt.CounterStyle.FILLED,
			border: options.border === true,
			useAirDesign: true
		});
	}
	function renderTabCounter(value) {
		return main_core.Tag.render`
		<span class="vibecode-catalog__tab-counter">
			${createCounter(value, {
		border: true
	}).render()}
		</span>
	`;
	}
	function renderItemCounter(value) {
		return main_core.Tag.render`
		<span class="vibecode-catalog__item-counter">
			${createCounter(value, {
		size: ui_cnt.Counter.Size.LARGE
	}).render()}
		</span>
	`;
	}

	/**
	 * Draws the bookmark of the item and reports the wish to change it. The command itself, with
	 * its request and rollback, belongs to the catalog controller.
	 */
	class CatalogPopupItemFavoriteButton {
		#item;
		#tab;
		#onToggle;
		#node = null;
		constructor(item, tab = null, options = {}) {
			this.#item = item;
			this.#tab = tab;
			this.#onToggle = options.onToggle ?? null;
		}
		canBeFavorited() {
			return !this.#tab?.extraData?.previewUserId;
		}
		getMenuItem() {
			if (!this.canBeFavorited()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage(this.#item.isFavorite ? 'VIBECODECONNECTOR_CATALOG_FAVORITE_OFF' : 'VIBECODECONNECTOR_CATALOG_FAVORITE_ON'),
				onClick: () => this.toggle()
			};
		}
		render() {
			if (!this.canBeFavorited()) {
				return null;
			}
			if (this.#node === null) {
				this.#node = main_core.Tag.render`<button type="button" data-testid="vibecode-catalog-item-favorite-button"></button>`;
				main_core.Event.bind(this.#node, 'click', event => {
					event.preventDefault();
					event.stopPropagation();
					this.toggle();
				});
				main_core.Event.bind(this.#node, 'keydown', event => {
					if (event.key === 'Enter' || event.key === ' ') {
						event.stopPropagation();
					}
				});
			}
			this.#syncNode();
			return this.#node;
		}
		toggle() {
			this.#onToggle?.(!this.#item.isFavorite);
		}
		update() {
			this.#syncNode();
		}
		#syncNode() {
			if (!(this.#node instanceof HTMLButtonElement)) {
				return;
			}
			this.#node.className = `vibecode-catalog__item-favorite-button${this.#item.isFavorite ? ' vibecode-catalog__item-favorite-button--favorite' : ''}`;
			const label = main_core.Loc.getMessage(this.#item.isFavorite ? 'VIBECODECONNECTOR_CATALOG_FAVORITE_OFF' : 'VIBECODECONNECTOR_CATALOG_FAVORITE_ON');
			this.#node.setAttribute('aria-label', label);
			this.#node.setAttribute('title', label);
			this.#node.setAttribute('aria-pressed', this.#item.isFavorite ? 'true' : 'false');
			main_core.Dom.clean(this.#node);
			main_core.Dom.append(renderIcon(this.#item.isFavorite ? 's-bookmark' : 'o-bookmark', 20), this.#node);
		}
	}

	/**
	 * Offers to pin or unpin the item and reports the wish. The command itself, with its request
	 * and rollback, belongs to the catalog controller.
	 */
	class CatalogPopupItemPinAction {
		#item;
		#onToggle;
		constructor(item, options = {}) {
			this.#item = item;
			this.#onToggle = options.onToggle ?? null;
		}
		canBePinned() {
			return this.#item.isHidden !== true;
		}
		getMenuItem() {
			if (!this.canBePinned()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage(this.#item.isPinned ? 'VIBECODECONNECTOR_CATALOG_MENU_UNPIN' : 'VIBECODECONNECTOR_CATALOG_MENU_PIN'),
				onClick: () => this.toggle()
			};
		}
		toggle() {
			this.#onToggle?.(!this.#item.isPinned);
		}
	}

	const UNDO_TOAST_DELAY_MS = 5000;
	// An Undo can outlive its card and must share the next card's mutation queue.
	const hiddenMutations = new Map();
	class CatalogPopupItemHideAction {
		#item;
		#tab;
		#options;
		constructor(item, tab = null, options = {}) {
			this.#item = item;
			this.#tab = tab;
			this.#options = options;
		}
		canBeHidden() {
			return this.#item.isMine !== true || this.#item.editUrl !== null;
		}
		getMenuItem() {
			if (!this.canBeHidden()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage(this.#getDesiredHidden() ? 'VIBECODECONNECTOR_CATALOG_MENU_UNHIDE' : 'VIBECODECONNECTOR_CATALOG_MENU_HIDE'),
				onClick: () => this.#setHidden(!this.#getDesiredHidden())
			};
		}
		#getContextKey() {
			return `${this.#tab?.extraData?.previewUserId ?? 0}:${this.#item.id}`;
		}
		#getDesiredHidden() {
			return hiddenMutations.get(this.#getContextKey())?.desiredHidden ?? this.#item.isHidden;
		}
		#setHidden(isHidden, restorePin = false) {
			const key = this.#getContextKey();
			let context = hiddenMutations.get(key);
			if (!context) {
				context = {
					revision: 0,
					running: false,
					queue: [],
					desiredHidden: null,
					isHidden: this.#item.isHidden,
					isPinned: this.#item.isPinned,
					toasts: 0
				};
				hiddenMutations.set(key, context);
			} else if (!context.running) {
				context.isPinned = this.#item.isPinned;
			}
			const revision = ++context.revision;
			context.desiredHidden = isHidden;
			context.queue.push(() => this.#applyHidden({
				isHidden,
				restorePin
			}, context, revision));
			void this.#runQueue(context);
		}
		async #runQueue(context) {
			if (context.running) {
				return;
			}
			context.running = true;
			await this.#runNextRequest(context);
		}
		async #runNextRequest(context) {
			const request = context.queue.shift();
			if (!request) {
				this.#finishQueue(context);
				return;
			}
			try {
				await request();
			} catch (error) {
				this.#finishQueue(context);
				throw error;
			}
			await this.#runNextRequest(context);
		}
		#finishQueue(context) {
			context.running = false;
			context.desiredHidden = null;
			this.#releaseContext(context);
		}
		#releaseContext(context) {
			const key = this.#getContextKey();
			if (!context.running && context.queue.length === 0 && context.toasts === 0 && hiddenMutations.get(key) === context) {
				hiddenMutations.delete(key);
			}
		}
		async #applyHidden(intent, context, revision) {
			if (context.isHidden === intent.isHidden) {
				return;
			}
			const confirmedPinned = context.isPinned;
			const action = {
				itemId: this.#item.id,
				isHidden: intent.isHidden
			};
			this.#options.onItemActionPending?.(action);
			try {
				await this.#runAction(intent.isHidden ? 'vibecodeconnector.Catalog.hide' : 'vibecodeconnector.Catalog.unhide');
			} catch (error) {
				this.#notifyError(action, error);
				return;
			}
			context.isHidden = intent.isHidden;
			context.isPinned = intent.isHidden ? false : confirmedPinned;
			if (!intent.isHidden && intent.restorePin) {
				try {
					await this.#runAction('vibecodeconnector.Catalog.pin');
					context.isPinned = true;
				} catch (error) {
					context.isPinned = false;
					this.#notifyError(action, error);
				}
			}
			if (intent.isHidden && revision === context.revision) {
				this.#showUndoToast(confirmedPinned, context, revision);
			}
			this.#options.onItemActionCommitted?.({
				...action,
				isPinned: context.isPinned
			});
		}
		#notifyError(action, error) {
			this.#options.onItemActionError?.(action, error);
			this.#showError();
			console.error('[vibecodeconnector.catalog] failed to change hidden state', this.#item.id, error);
		}
		#showUndoToast(wasPinned, context, revision) {
			let consumed = false;
			let closed = false;
			context.toasts++;
			ui_notification.Center.notify({
				content: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_HIDE_TOAST'),
				autoHideDelay: UNDO_TOAST_DELAY_MS,
				events: {
					onClose: () => {
						if (!closed) {
							closed = true;
							context.toasts--;
							this.#releaseContext(context);
						}
					}
				},
				actions: [{
					title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_HIDE_TOAST_UNDO'),
					events: {
						click: (event, balloon) => {
							if (!consumed && !closed && revision === context.revision) {
								consumed = true;
								this.#setHidden(false, wasPinned);
							}
							balloon?.close();
						}
					}
				}]
			});
		}
		#runAction(action) {
			return main_core.ajax.runAction(action, {
				data: {
					...this.#tab?.extraData,
					catalogItemId: this.#item.id
				}
			});
		}
		#showError() {
			ui_notification.Center.notify({
				content: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_HIDE_ERROR')
			});
		}
	}

	function toWireFlag(value) {
		return value ? 'Y' : 'N';
	}
	class CatalogShareApi {
		getShare(catalogItemId) {
			return main_core.ajax.runAction('vibecodeconnector.Catalog.getShare', {
				data: {
					catalogItemId
				}
			}).then(response => response.data.share);
		}
		setShare(catalogItemId, share) {
			const data = {
				catalogItemId,
				audience: share.audience
			};
			if (share.users.length > 0) {
				data.users = share.users;
			}
			if (share.departments.length > 0) {
				data.departments = share.departments;
			}
			if (share.external) {
				data.external = share.external;
			}
			return main_core.ajax.runAction('vibecodeconnector.Catalog.setShare', {
				data
			}).then(response => response.data.share);
		}
		getLink(catalogItemId) {
			return main_core.ajax.runAction('vibecodeconnector.Catalog.getLink', {
				data: {
					catalogItemId
				}
			}).then(response => response.data.linkState);
		}
		setLink(catalogItemId, payload) {
			const data = {
				catalogItemId,
				enabled: payload.enabled ? 1 : 0
			};
			if (payload.enabled) {
				data.requireB24Auth = payload.requireB24Auth ? 1 : 0;
				if (payload.expiresAt !== null) {
					data.expiresAt = payload.expiresAt;
				}
			}
			return main_core.ajax.runAction('vibecodeconnector.Catalog.setLink', {
				data
			}).then(response => response.data.linkState);
		}
		setChatWriting(catalogItemId, allowed) {
			return main_core.ajax.runAction('vibecodeconnector.Catalog.setChatWriting', {
				data: {
					catalogItemId,
					allowed: toWireFlag(allowed)
				}
			}).then(response => ({
				ok: response.data.ok === true,
				allowed: response.data.allowed === true
			}));
		}
	}
	const catalogShareApi = new CatalogShareApi();

	const Audience = Object.freeze({
		OwnerOnly: 'OWNER_ONLY',
		SpecificMembers: 'SPECIFIC_MEMBERS',
		Portal: 'PORTAL',
		Authenticated: 'AUTHENTICATED',
		Public: 'PUBLIC'
	});
	const LinkAvailability = Object.freeze({
		Available: 'AVAILABLE',
		Unavailable: 'UNAVAILABLE'
	});

	const LINK_EXPIRY_MIN_OFFSET_SECONDS = 5 * 60;
	const LINK_EXPIRY_MAX_OFFSET_SECONDS = 315_360_000;
	function createDefaultLinkExpiry(now = new Date()) {
		const expiry = new Date(now.getTime());
		const day = expiry.getUTCDate();
		expiry.setUTCDate(1);
		expiry.setUTCMonth(expiry.getUTCMonth() + 1);
		const lastDay = new Date(Date.UTC(expiry.getUTCFullYear(), expiry.getUTCMonth() + 1, 0)).getUTCDate();
		expiry.setUTCDate(Math.min(day, lastDay));
		return expiry;
	}
	function createEnabledLinkPayload(expiresAt, requireB24Auth, now = new Date()) {
		if (expiresAt === null) {
			return {
				enabled: true,
				expiresAt: null,
				requireB24Auth
			};
		}
		const offset = expiresAt.getTime() - now.getTime();
		if (!Number.isFinite(offset) || offset < LINK_EXPIRY_MIN_OFFSET_SECONDS * 1000) {
			throw new Error('LINK_EXPIRY_TOO_SOON');
		}
		if (offset > LINK_EXPIRY_MAX_OFFSET_SECONDS * 1000) {
			throw new Error('LINK_EXPIRY_TOO_LATE');
		}
		return {
			enabled: true,
			expiresAt: expiresAt.toISOString(),
			requireB24Auth
		};
	}
	const CatalogShareViewState = Object.freeze({
		Loading: 'loading',
		Audience: 'audience',
		MemberDraft: 'memberDraft',
		SavingShare: 'savingShare',
		RefreshingLink: 'refreshingLink',
		LinkMissing: 'linkMissing',
		GeneratingDefaultLink: 'generatingDefaultLink',
		LinkSettings: 'linkSettings',
		ConfirmAnonymousLink: 'confirmAnonymousLink',
		ConfirmPortalLinkRevoke: 'confirmPortalLinkRevoke',
		SavingLink: 'savingLink',
		Closed: 'closed'
	});
	const GLOBAL_AUDIENCES = new Set([Audience.Authenticated, Audience.Public]);
	function audienceAddsCompanyToChat(audience, portalAutoAddEnabled = false) {
		return portalAutoAddEnabled === true && isPortalOrWiderAudience(audience);
	}
	function externalAccessExpands(before, after) {
		return after === 'NETWORK' && ['CLOSED', 'LEGACY'].includes(before) || after === 'PUBLIC' && ['CLOSED', 'LEGACY', 'NETWORK'].includes(before);
	}
	function isPortalOrWiderAudience(audience) {
		return audience === Audience.Portal || GLOBAL_AUDIENCES.has(audience);
	}
	function cloneParticipants(participants) {
		return participants.map(participant => ({
			...participant
		}));
	}
	function cloneShare(share) {
		return {
			audience: share.audience,
			users: cloneParticipants(share.users),
			departments: cloneParticipants(share.departments),
			...(main_core.Type.isBoolean(share.portalAutoAddEnabled) ? {
				portalAutoAddEnabled: share.portalAutoAddEnabled
			} : {}),
			...(share.external ? {
				external: {
					...share.external
				}
			} : {})
		};
	}
	function deduplicateParticipants(participants) {
		const uniqueParticipants = new Map();
		participants.forEach(participant => {
			const id = String(participant.id);
			if (!uniqueParticipants.has(id)) {
				uniqueParticipants.set(id, {
					id,
					name: participant.name
				});
			}
		});
		return [...uniqueParticipants.values()];
	}
	function haveSameParticipantIds(left, right) {
		if (left.length !== right.length) {
			return false;
		}
		const rightIds = new Set(right.map(participant => String(participant.id)));
		return left.every(participant => rightIds.has(String(participant.id)));
	}
	class CatalogShareStateMachine {
		#status = CatalogShareViewState.Loading;
		#share = null;
		#linkState = null;
		#draftShare = null;
		#specificMembersDraft = {
			audience: Audience.SpecificMembers,
			users: [],
			departments: []
		};
		#errorCode = null;
		#shareErrorCode = null;
		#linkErrorCode = null;
		#shareLoading = true;
		#linkLoading = true;
		#pendingAudience = null;
		#confirmedRevokeAudience = null;
		#pendingAudienceAddsCompanyToChat = false;
		#pendingAudienceRevokesLink = false;
		#ownerOnlyConfirmationRequired = false;
		#previousEditableState = null;
		#linkSettingsReturnState = null;
		#linkDraft = null;
		getSnapshot() {
			return {
				status: this.#status,
				share: this.#share === null ? null : cloneShare(this.#share),
				linkState: this.#linkState,
				draftShare: this.#draftShare === null ? null : cloneShare(this.#draftShare),
				errorCode: this.#errorCode,
				shareErrorCode: this.#shareErrorCode,
				linkErrorCode: this.#linkErrorCode,
				isShareLoading: this.#shareLoading,
				isLinkLoading: this.#linkLoading,
				pendingAudience: this.#pendingAudience,
				pendingAudienceAddsCompanyToChat: this.#pendingAudienceAddsCompanyToChat,
				pendingAudienceRevokesLink: this.#pendingAudienceRevokesLink,
				ownerOnlyConfirmationRequired: this.#ownerOnlyConfirmationRequired,
				linkDraft: this.#linkDraft === null ? null : {
					expiryEnabled: this.#linkDraft.expiryEnabled,
					lastFiniteExpiresAt: new Date(this.#linkDraft.lastFiniteExpiresAt.getTime()),
					requireB24Auth: this.#linkDraft.requireB24Auth
				},
				isShareDraftDirty: this.#isShareDraftDirty(),
				isLinkDraftDirty: this.#isLinkDraftDirty(),
				isShareSaveBlockedByUnknownLink: this.#isShareSaveBlockedByUnknownLink()
			};
		}
		beginLoading() {
			if (this.#status === CatalogShareViewState.Loading || this.#status === CatalogShareViewState.SavingShare || this.#status === CatalogShareViewState.RefreshingLink || this.#status === CatalogShareViewState.GeneratingDefaultLink || this.#status === CatalogShareViewState.SavingLink || this.#status === CatalogShareViewState.Closed) {
				return false;
			}
			this.#status = CatalogShareViewState.Loading;
			this.#errorCode = null;
			this.#shareLoading = true;
			this.#linkLoading = true;
			this.#shareErrorCode = null;
			this.#linkErrorCode = null;
			return true;
		}
		settleLoading(result) {
			if (this.#status !== CatalogShareViewState.Loading) {
				return false;
			}
			this.#shareLoading = false;
			this.#linkLoading = false;
			this.#errorCode = null;
			this.#applyShareLoadResult(result.share, result.shareErrorCode);
			this.#applyLinkLoadResult(result.linkState, result.linkErrorCode);
			return true;
		}
		settlePublicLinkLoading(linkState, linkErrorCode, now = new Date()) {
			if (this.#status !== CatalogShareViewState.Loading) {
				return false;
			}
			this.#shareLoading = false;
			this.#linkLoading = false;
			this.#errorCode = null;
			this.#applyLinkLoadResult(linkState, linkErrorCode);
			this.#linkSettingsReturnState = null;
			this.#linkDraft = null;
			this.#status = CatalogShareViewState.LinkSettings;
			if (this.#linkState?.availability !== LinkAvailability.Available) {
				return true;
			}
			if (this.#linkState.link === null) {
				this.#status = CatalogShareViewState.LinkMissing;
				return true;
			}
			this.#linkDraft = this.#createLinkDraft(now);
			return true;
		}
		beginShareReload() {
			if (this.#shareLoading || !this.#isEditorVisible()) {
				return false;
			}
			this.#shareLoading = true;
			this.#shareErrorCode = null;
			return true;
		}
		completeShareReload(share) {
			if (!this.#shareLoading) {
				return false;
			}
			this.#shareLoading = false;
			if (!this.#isEditorVisible()) {
				return false;
			}
			this.#applyShareLoadResult(share, null);
			return true;
		}
		failShareReload(errorCode) {
			if (!this.#shareLoading) {
				return false;
			}
			this.#shareLoading = false;
			if (!this.#isEditorVisible()) {
				return false;
			}
			this.#applyShareLoadResult(null, errorCode);
			return true;
		}
		beginLinkReload() {
			if (this.#linkLoading || !this.#isEditorVisible()) {
				return false;
			}
			this.#linkLoading = true;
			this.#linkErrorCode = null;
			return true;
		}
		completeLinkReload(linkState) {
			if (!this.#linkLoading) {
				return false;
			}
			this.#linkLoading = false;
			this.#applyLinkLoadResult(linkState, null);
			if (this.#isUnconfirmedLinkRevoke() && this.#isAudienceEditable()) {
				this.#pendingAudience = this.#draftShare.audience;
				this.#pendingAudienceAddsCompanyToChat = audienceAddsCompanyToChat(this.#draftShare.audience, this.#share.portalAutoAddEnabled) && !audienceAddsCompanyToChat(this.#share.audience, this.#share.portalAutoAddEnabled);
				this.#pendingAudienceRevokesLink = true;
				this.#applyAudience(this.#share.audience);
			}
			return true;
		}
		failLinkReload(errorCode) {
			if (!this.#linkLoading) {
				return false;
			}
			this.#linkLoading = false;
			this.#applyLinkLoadResult(null, errorCode);
			return true;
		}
		selectAudience(audience) {
			if (!this.#isAudienceEditable() || this.#share.external && GLOBAL_AUDIENCES.has(audience)) {
				return false;
			}
			const revokesLink = GLOBAL_AUDIENCES.has(audience) && this.#hasActiveLink();
			const addsCompanyToChat = audienceAddsCompanyToChat(audience, this.#share?.portalAutoAddEnabled) && !audienceAddsCompanyToChat(this.#share?.audience, this.#share?.portalAutoAddEnabled);
			if ((revokesLink || addsCompanyToChat) && !this.#share.external) {
				this.#pendingAudience = audience;
				this.#pendingAudienceAddsCompanyToChat = addsCompanyToChat;
				this.#pendingAudienceRevokesLink = revokesLink;
				return false;
			}
			this.#applyAudience(audience);
			return true;
		}
		selectExternal(mode) {
			if (!this.#isAudienceEditable() || !this.#draftShare.external || this.#pendingAudience !== null || this.#ownerOnlyConfirmationRequired || !['CLOSED', 'NETWORK', 'PUBLIC'].includes(mode)) {
				return false;
			}
			this.#draftShare.external = {
				mode
			};
			this.#errorCode = null;
			return true;
		}
		confirmLinkRevoke() {
			if (!this.#isAudienceEditable() || this.#pendingAudience === null) {
				return false;
			}
			const audience = this.#pendingAudience;
			const revokesLink = this.#pendingAudienceRevokesLink;
			this.#clearPendingAudience();
			this.#applyAudience(audience);
			if (revokesLink) {
				this.#confirmedRevokeAudience = audience;
			}
			return true;
		}
		cancelLinkRevoke() {
			if (this.#pendingAudience === null) {
				return false;
			}
			this.#clearPendingAudience();
			return true;
		}
		setMembers(users, departments) {
			if (this.#status !== CatalogShareViewState.MemberDraft || this.#draftShare === null) {
				return false;
			}
			const previousMemberCount = this.#getMemberCount();
			this.#specificMembersDraft = {
				...cloneShare(this.#draftShare),
				audience: Audience.SpecificMembers,
				users: deduplicateParticipants(users),
				departments: deduplicateParticipants(departments)
			};
			this.#draftShare = cloneShare(this.#specificMembersDraft);
			this.#ownerOnlyConfirmationRequired = previousMemberCount > 0 && this.#getMemberCount() === 0;
			this.#errorCode = null;
			return true;
		}
		confirmOwnerOnly() {
			if (!this.#ownerOnlyConfirmationRequired || !this.#isAudienceEditable()) {
				return false;
			}
			this.#ownerOnlyConfirmationRequired = false;
			this.#applyAudience(Audience.OwnerOnly);
			return true;
		}
		cancelOwnerOnly() {
			if (!this.#ownerOnlyConfirmationRequired) {
				return false;
			}
			this.#ownerOnlyConfirmationRequired = false;
			return true;
		}
		setEditableError(errorCode) {
			if (!this.#isAudienceEditable()) {
				return false;
			}
			this.#errorCode = errorCode;
			return true;
		}
		beginShareSave() {
			if (!this.#isAudienceEditable() || this.#draftShare === null) {
				throw new Error('SHARE_NOT_EDITABLE');
			}
			if (this.#draftShare.audience === Audience.SpecificMembers && this.#getMemberCount() === 0) {
				throw new Error('EMPTY_PARTICIPANTS');
			}
			if (this.#isShareSaveBlockedByUnknownLink()) {
				throw new Error('LINK_STATE_UNKNOWN');
			}
			if (this.#isUnconfirmedLinkRevoke()) {
				throw new Error('LINK_REVOKE_NOT_CONFIRMED');
			}
			this.#previousEditableState = this.#status;
			this.#shareLoading = false;
			this.#status = CatalogShareViewState.SavingShare;
			this.#errorCode = null;
			const payload = cloneShare(this.#draftShare);
			if (payload.external?.mode === this.#share.external?.mode) {
				delete payload.external;
			}
			return payload;
		}
		completeShareSave(share) {
			if (this.#status !== CatalogShareViewState.SavingShare) {
				return false;
			}
			this.#replaceCanonicalShare(share);
			this.#status = CatalogShareViewState.RefreshingLink;
			return true;
		}
		completeLinkRefresh(linkState) {
			if (this.#status !== CatalogShareViewState.RefreshingLink) {
				return false;
			}
			this.#linkState = linkState;
			this.#linkErrorCode = null;
			this.#status = this.#draftShare?.audience === Audience.SpecificMembers ? CatalogShareViewState.MemberDraft : CatalogShareViewState.Audience;
			this.#previousEditableState = null;
			return true;
		}
		openLinkSettings(now = new Date()) {
			if (!this.#isAudienceEditable() || this.#linkState?.availability !== LinkAvailability.Available) {
				return false;
			}
			this.#linkSettingsReturnState = this.#status;
			this.#errorCode = null;
			if (this.#linkState.link === null) {
				this.#linkDraft = null;
				this.#status = CatalogShareViewState.LinkMissing;
				return true;
			}
			this.#linkDraft = this.#createLinkDraft(now);
			this.#status = CatalogShareViewState.LinkSettings;
			return true;
		}
		beginDefaultLinkGeneration(now = new Date()) {
			if (this.#status !== CatalogShareViewState.LinkMissing) {
				throw new Error('LINK_GENERATION_NOT_AVAILABLE');
			}
			const payload = createEnabledLinkPayload(createDefaultLinkExpiry(now), true, now);
			this.#status = CatalogShareViewState.GeneratingDefaultLink;
			this.#errorCode = null;
			return payload;
		}
		completeDefaultLinkGeneration(linkState, now = new Date()) {
			if (this.#status !== CatalogShareViewState.GeneratingDefaultLink) {
				return false;
			}
			this.#linkState = linkState;
			this.#linkDraft = this.#createLinkDraft(now);
			this.#status = CatalogShareViewState.LinkSettings;
			this.#errorCode = null;
			return true;
		}
		failDefaultLinkGeneration(errorCode) {
			if (this.#status !== CatalogShareViewState.GeneratingDefaultLink) {
				return false;
			}
			this.#status = CatalogShareViewState.LinkMissing;
			this.#linkDraft = null;
			this.#errorCode = errorCode;
			return true;
		}
		closeLinkSettings() {
			if (this.#status !== CatalogShareViewState.LinkSettings && this.#status !== CatalogShareViewState.LinkMissing && this.#status !== CatalogShareViewState.ConfirmAnonymousLink && this.#status !== CatalogShareViewState.ConfirmPortalLinkRevoke) {
				return false;
			}
			this.#status = this.#linkSettingsReturnState ?? CatalogShareViewState.Audience;
			this.#linkSettingsReturnState = null;
			this.#linkDraft = null;
			this.#errorCode = null;
			return true;
		}
		setLinkExpiry(expiresAt) {
			if (this.#status !== CatalogShareViewState.LinkSettings || this.#linkDraft === null) {
				return false;
			}
			this.#linkDraft.lastFiniteExpiresAt = new Date(expiresAt.getTime());
			this.#errorCode = null;
			return true;
		}
		setLinkExpiryEnabled(expiryEnabled) {
			if (this.#status !== CatalogShareViewState.LinkSettings || this.#linkDraft === null || !main_core.Type.isBoolean(expiryEnabled)) {
				return false;
			}
			this.#linkDraft.expiryEnabled = expiryEnabled;
			this.#errorCode = null;
			return true;
		}
		setLinkRequireB24Auth(requireB24Auth) {
			if (this.#status !== CatalogShareViewState.LinkSettings || this.#linkDraft === null || !main_core.Type.isBoolean(requireB24Auth)) {
				return false;
			}
			this.#linkDraft.requireB24Auth = requireB24Auth;
			this.#errorCode = null;
			return true;
		}
		prepareLinkSave(now = new Date()) {
			if (this.#status !== CatalogShareViewState.LinkSettings || this.#linkDraft === null) {
				throw new Error('LINK_NOT_EDITABLE');
			}
			const payload = createEnabledLinkPayload(this.#linkDraft.expiryEnabled ? this.#linkDraft.lastFiniteExpiresAt : null, this.#linkDraft.requireB24Auth, now);
			if (!payload.requireB24Auth) {
				this.#status = CatalogShareViewState.ConfirmAnonymousLink;
				return null;
			}
			this.#startLinkSave();
			return payload;
		}
		confirmAnonymousLinkSave(now = new Date()) {
			if (this.#status !== CatalogShareViewState.ConfirmAnonymousLink || this.#linkDraft === null) {
				throw new Error('LINK_CONFIRMATION_NOT_ACTIVE');
			}
			const payload = createEnabledLinkPayload(this.#linkDraft.expiryEnabled ? this.#linkDraft.lastFiniteExpiresAt : null, this.#linkDraft.requireB24Auth, now);
			this.#startLinkSave();
			return payload;
		}
		cancelAnonymousLinkSave() {
			if (this.#status !== CatalogShareViewState.ConfirmAnonymousLink) {
				return false;
			}
			this.#status = CatalogShareViewState.LinkSettings;
			return true;
		}
		requestPortalLinkRevoke() {
			if (this.#status !== CatalogShareViewState.LinkSettings || this.#linkState?.availability !== LinkAvailability.Available || this.#linkState.link === null) {
				return false;
			}
			this.#status = CatalogShareViewState.ConfirmPortalLinkRevoke;
			this.#errorCode = null;
			return true;
		}
		confirmPortalLinkRevoke() {
			if (this.#status !== CatalogShareViewState.ConfirmPortalLinkRevoke) {
				throw new Error('LINK_REVOKE_CONFIRMATION_NOT_ACTIVE');
			}
			this.#startLinkSave();
			return {
				enabled: false
			};
		}
		cancelPortalLinkRevoke() {
			if (this.#status !== CatalogShareViewState.ConfirmPortalLinkRevoke) {
				return false;
			}
			this.#status = CatalogShareViewState.LinkSettings;
			return true;
		}
		setLinkSettingsError(errorCode) {
			if (this.#status !== CatalogShareViewState.LinkSettings) {
				return false;
			}
			this.#errorCode = errorCode;
			return true;
		}
		completeLinkSave(linkState) {
			if (this.#status !== CatalogShareViewState.SavingLink) {
				return false;
			}
			this.#linkState = linkState;
			this.#linkErrorCode = null;
			this.#previousEditableState = null;
			if (linkState.availability === LinkAvailability.Available && linkState.link === null) {
				this.#status = CatalogShareViewState.LinkMissing;
				this.#linkDraft = null;
				return true;
			}
			this.#status = CatalogShareViewState.LinkSettings;
			if (linkState.link !== null) {
				const lastFiniteExpiresAt = linkState.link.expiresAt === null ? this.#linkDraft?.lastFiniteExpiresAt ?? createDefaultLinkExpiry() : new Date(linkState.link.expiresAt);
				this.#linkDraft = {
					expiryEnabled: linkState.link.expiresAt !== null,
					lastFiniteExpiresAt,
					requireB24Auth: linkState.link.requireB24Auth
				};
			}
			return true;
		}
		failSaving(errorCode) {
			if (this.#status !== CatalogShareViewState.SavingShare && this.#status !== CatalogShareViewState.RefreshingLink && this.#status !== CatalogShareViewState.SavingLink) {
				return false;
			}
			this.#status = this.#previousEditableState ?? CatalogShareViewState.Audience;
			this.#previousEditableState = null;
			this.#errorCode = errorCode;
			return true;
		}
		close() {
			this.#status = CatalogShareViewState.Closed;
			this.#clearPendingAudience();
			this.#ownerOnlyConfirmationRequired = false;
			this.#linkSettingsReturnState = null;
			this.#linkDraft = null;
		}
		#replaceCanonicalShare(share) {
			this.#share = cloneShare(share);
			this.#draftShare = cloneShare(share);
			this.#specificMembersDraft = {
				audience: Audience.SpecificMembers,
				users: share.audience === Audience.SpecificMembers ? cloneParticipants(share.users) : [],
				departments: share.audience === Audience.SpecificMembers ? cloneParticipants(share.departments) : []
			};
			this.#clearPendingAudience();
			this.#confirmedRevokeAudience = null;
			this.#ownerOnlyConfirmationRequired = false;
		}
		#clearPendingAudience() {
			this.#pendingAudience = null;
			this.#pendingAudienceAddsCompanyToChat = false;
			this.#pendingAudienceRevokesLink = false;
		}
		#applyAudience(audience) {
			const keepMembers = audience === Audience.SpecificMembers;
			if (this.#draftShare?.audience === Audience.SpecificMembers) {
				this.#specificMembersDraft = cloneShare(this.#draftShare);
			}
			this.#draftShare = {
				...cloneShare(this.#draftShare ?? this.#share),
				audience,
				users: keepMembers ? cloneParticipants(this.#specificMembersDraft.users) : [],
				departments: keepMembers ? cloneParticipants(this.#specificMembersDraft.departments) : []
			};
			this.#status = keepMembers ? CatalogShareViewState.MemberDraft : CatalogShareViewState.Audience;
			this.#errorCode = null;
			this.#ownerOnlyConfirmationRequired = false;
		}
		#isEditorVisible() {
			return this.#status === CatalogShareViewState.Audience || this.#status === CatalogShareViewState.MemberDraft;
		}
		#isAudienceEditable() {
			return this.#isEditorVisible() && this.#share !== null && this.#draftShare !== null;
		}
		#applyShareLoadResult(share, errorCode) {
			if (share === null) {
				this.#share = null;
				this.#draftShare = null;
				this.#specificMembersDraft = {
					audience: Audience.SpecificMembers,
					users: [],
					departments: []
				};
				this.#clearPendingAudience();
				this.#ownerOnlyConfirmationRequired = false;
				this.#status = CatalogShareViewState.Audience;
				this.#shareErrorCode = errorCode ?? 'UNKNOWN_ERROR';
				return;
			}
			this.#replaceCanonicalShare(share);
			this.#status = share.audience === Audience.SpecificMembers ? CatalogShareViewState.MemberDraft : CatalogShareViewState.Audience;
			this.#shareErrorCode = null;
		}
		#applyLinkLoadResult(linkState, errorCode) {
			if (linkState === null) {
				this.#linkState = null;
				this.#linkErrorCode = errorCode ?? 'UNKNOWN_ERROR';
				return;
			}
			this.#linkState = linkState;
			this.#linkErrorCode = null;
		}
		#isShareDraftDirty() {
			if (this.#share === null || this.#draftShare === null) {
				return false;
			}
			if (this.#share.audience !== this.#draftShare.audience || this.#share.external?.mode !== this.#draftShare.external?.mode) {
				return true;
			}
			if (this.#draftShare.audience !== Audience.SpecificMembers) {
				return false;
			}
			return !haveSameParticipantIds(this.#share.users, this.#draftShare.users) || !haveSameParticipantIds(this.#share.departments, this.#draftShare.departments);
		}
		#isUnconfirmedLinkRevoke() {
			return this.#hasActiveLink() && this.#draftShare !== null && GLOBAL_AUDIENCES.has(this.#draftShare.audience) && !GLOBAL_AUDIENCES.has(this.#share?.audience) && this.#confirmedRevokeAudience !== this.#draftShare.audience;
		}
		#isShareSaveBlockedByUnknownLink() {
			return this.#linkState === null && this.#draftShare !== null && GLOBAL_AUDIENCES.has(this.#draftShare.audience) && !GLOBAL_AUDIENCES.has(this.#share?.audience);
		}
		#hasActiveLink() {
			return this.#linkState?.availability === LinkAvailability.Available && this.#linkState.link !== null;
		}
		#getMemberCount() {
			return (this.#draftShare?.users.length ?? 0) + (this.#draftShare?.departments.length ?? 0);
		}
		#createLinkDraft(now) {
			const link = this.#linkState?.link;
			if (link !== null && link !== undefined) {
				return {
					expiryEnabled: link.expiresAt !== null,
					lastFiniteExpiresAt: link.expiresAt === null ? createDefaultLinkExpiry(now) : new Date(link.expiresAt),
					requireB24Auth: link.requireB24Auth
				};
			}
			return {
				expiryEnabled: true,
				lastFiniteExpiresAt: createDefaultLinkExpiry(now),
				requireB24Auth: true
			};
		}
		#isLinkDraftDirty() {
			if (this.#linkDraft === null || this.#linkState?.link === null || this.#linkState?.link === undefined) {
				return this.#linkDraft !== null;
			}
			const canonicalLink = this.#linkState.link;
			if (canonicalLink.requireB24Auth !== this.#linkDraft.requireB24Auth) {
				return true;
			}
			if (canonicalLink.expiresAt === null) {
				return this.#linkDraft.expiryEnabled;
			}
			return !this.#linkDraft.expiryEnabled || new Date(canonicalLink.expiresAt).getTime() !== this.#linkDraft.lastFiniteExpiresAt.getTime();
		}
		#startLinkSave() {
			this.#previousEditableState = CatalogShareViewState.LinkSettings;
			this.#status = CatalogShareViewState.SavingLink;
			this.#errorCode = null;
		}
	}

	const CREATE_CHAT_ACTION = 'vibecodeconnector.Catalog.createChat';
	class CatalogPopupItemCreateChatAction {
		#item;
		#onChatOpen;
		#onItemChanged;
		#creating = false;
		#loading = false;
		#destroyed = false;
		#generation = 0;
		#dialog = null;
		constructor(item, options = {}) {
			this.#item = item;
			this.#onChatOpen = options.onChatOpen ?? null;
			this.#onItemChanged = options.onItemChanged ?? null;
		}
		canCreateChat() {
			return this.#item.appChatCreatable === true;
		}
		getMenuItem() {
			if (!this.canCreateChat()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_MENU_CREATE_APP_CHAT'),
				onClick: () => {
					void this.#confirmCreate();
				},
				dataset: {
					testid: 'vibecode-catalog-item-create-chat'
				}
			};
		}
		destroy() {
			this.#destroyed = true;
			this.#generation += 1;
			this.#dialog?.hide();
			this.#dialog = null;
		}
		async #confirmCreate() {
			if (this.#destroyed || this.#creating || this.#loading || this.#dialog !== null || !this.canCreateChat()) {
				return;
			}
			this.#loading = true;
			const generation = ++this.#generation;
			let share = null;
			try {
				share = await catalogShareApi.getShare(this.#item.id);
			} catch {
				share = null;
			} finally {
				this.#loading = false;
			}
			if (this.#destroyed || generation !== this.#generation || !this.canCreateChat()) {
				return;
			}
			this.#showConfirmation(share);
		}
		#getWarning(share) {
			let messageId = 'VIBECODECONNECTOR_CATALOG_CREATE_CHAT_DIALOG_NEUTRAL_TEXT';
			if (share !== null && main_core.Type.isArray(share?.users) && main_core.Type.isArray(share?.departments) && Object.values(Audience).includes(share.audience)) {
				messageId = isPortalOrWiderAudience(share.audience) && share.portalAutoAddEnabled !== true ? 'VIBECODECONNECTOR_CATALOG_CREATE_CHAT_DIALOG_PORTAL_SELF_JOIN_TEXT' : 'VIBECODECONNECTOR_CATALOG_CREATE_CHAT_DIALOG_TEXT';
			}
			return main_core.Loc.getMessage(messageId) ?? main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_CREATE_CHAT_DIALOG_TITLE');
		}
		#showConfirmation(share) {
			const content = main_core.Tag.render`
			<div class="vibecode-catalog__delete-dialog ui-text --sm" data-testid="vibecode-catalog-create-chat-dialog">
				${this.#getWarning(share)}
			</div>
		`;
			const cancelButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_CREATE_CHAT_DIALOG_CANCEL'),
				size: ui_buttons.ButtonSize.MEDIUM,
				style: ui_buttons.AirButtonStyle.OUTLINE,
				useAirDesign: true,
				dataset: {
					testid: 'vibecode-catalog-create-chat-dialog-cancel'
				},
				onclick: () => {
					if (this.#dialog === dialog) {
						this.#dialog = null;
					}
					dialog.hide();
				}
			});
			const confirmButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_CREATE_CHAT_DIALOG_CONFIRM'),
				size: ui_buttons.ButtonSize.MEDIUM,
				style: ui_buttons.AirButtonStyle.FILLED,
				useAirDesign: true,
				dataset: {
					testid: 'vibecode-catalog-create-chat-dialog-confirm'
				},
				onclick: () => {
					if (this.#destroyed || this.#dialog !== dialog) {
						return;
					}
					this.#dialog = null;
					dialog.hide();
					void this.#createChat();
				}
			});
			const dialog = new ui_system_dialog.Dialog({
				title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_CREATE_CHAT_DIALOG_TITLE'),
				content,
				width: 400,
				hasOverlay: true,
				rightButtons: [cancelButton, confirmButton],
				events: {
					onAfterHide: () => {
						if (this.#dialog === dialog) {
							this.#dialog = null;
						}
					}
				}
			});
			this.#dialog = dialog;
			dialog.show();
		}
		async #createChat() {
			if (this.#creating) {
				return;
			}
			this.#creating = true;
			try {
				const response = await main_core.ajax.runAction(CREATE_CHAT_ACTION, {
					data: {
						catalogItemId: this.#item.id
					}
				});
				const chatId = main_core.Text.toInteger(response?.data?.chatId);
				if (response?.data?.ok !== true || chatId <= 0) {
					this.#notifyUnavailable();
					return;
				}
				this.#onItemChanged?.({
					appChatId: chatId,
					appChatAccessible: true,
					appChatCreatable: false
				});
				const opened = await openCatalogChat(chatId);
				if (!opened) {
					this.#notifyUnavailable();
					return;
				}
				this.#onChatOpen?.();
			} catch (error) {
				this.#notifyUnavailable();
				console.error('[vibecodeconnector.catalog] failed to create the app chat', this.#item.id, error);
			} finally {
				this.#creating = false;
			}
		}
		#notifyUnavailable() {
			ui_notification.Center.notify({
				content: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_APP_CHAT_UNAVAILABLE')
			});
		}
	}

	const DELETE_ACTION = 'vibecodeconnector.Catalog.deleteApplication';
	const KNOWN_GROUPS = new Set(['complete', 'partial', 'already_deleted', 'access_denied', 'temporary', 'unknown', 'failed']);
	const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
	const ACCESS_DENIED_CODE = 'ACCESS_DENIED';
	function keptCard(result, reloadList = false) {
		return {
			result,
			cardRemoved: false,
			keysRevoked: null,
			reloadList
		};
	}
	function fromSuccess(response) {
		const data = main_core.Type.isPlainObject(response) ? response.data : null;
		const isParsed = main_core.Type.isPlainObject(data) && KNOWN_GROUPS.has(data.result) && main_core.Type.isBoolean(data.cardRemoved);
		if (!isParsed) {
			return keptCard('unknown');
		}
		return {
			result: data.result,
			cardRemoved: data.cardRemoved,
			keysRevoked: main_core.Type.isBoolean(data.keysRevoked) ? data.keysRevoked : null,
			reloadList: false
		};
	}
	function errorCodes(rejection) {
		if (!main_core.Type.isPlainObject(rejection) || !main_core.Type.isArray(rejection.errors)) {
			return [];
		}
		return rejection.errors.map(error => main_core.Type.isPlainObject(error) ? error.code : null).filter(code => main_core.Type.isStringFilled(code));
	}
	function fromRejection(rejection) {
		const codes = errorCodes(rejection);
		if (codes.length === 0 || codes.includes(NETWORK_ERROR_CODE)) {
			return keptCard('unknown');
		}
		if (codes.includes(ACCESS_DENIED_CODE)) {
			return keptCard('access_denied');
		}
		return keptCard('failed', true);
	}
	async function deleteCatalogApplication(catalogItemId) {
		try {
			const response = await main_core.ajax.runAction(DELETE_ACTION, {
				data: {
					catalogItemId
				}
			});
			return fromSuccess(response);
		} catch (rejection) {
			return fromRejection(rejection);
		}
	}

	class CatalogDeleteOpenPlatformLink {
		#editUrl;
		constructor(editUrl) {
			this.#editUrl = editUrl;
		}
		render() {
			const link = main_core.Tag.render`
			<a
				class="ui-link ui-link-primary vibecode-catalog__delete-confirm-open-platform"
				href="${this.#editUrl}"
				target="_blank"
				rel="noopener noreferrer"
				data-slider-ignore-autobinding="true"
				data-testid="vibecode-catalog-delete-confirm-open-platform"
			>
				<span>${main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_CONFIRM_OPEN_PLATFORM')}</span>
				${new ui_iconSet_api_core.Icon({
			icon: ui_iconSet_api_core.Outline.GO_TO_S,
			size: 16
		}).render()}
			</a>
		`;
			main_core.Event.bind(link, 'click', event => {
				vibecodeconnector_openPlatform.openPlatformUrl(this.#editUrl, event);
			});
			return link;
		}
	}

	function normalizeTitle(value) {
		return String(value ?? '').replaceAll(/\s+/g, ' ').trim();
	}
	function isTitleConfirmed(value, reference) {
		const typed = normalizeTitle(value);
		if (typed === '') {
			return false;
		}
		return typed === normalizeTitle(reference);
	}

	const DIALOG_WIDTH = 440;
	class CatalogDeleteDialog {
		#itemId;
		#editUrl;
		#reference;
		#onOutcome;
		#request;
		#dialog = null;
		#input = null;
		#deleteButton = null;
		#inFlight = false;
		constructor(options) {
			this.#itemId = options.item.id;
			this.#editUrl = main_core.Type.isStringFilled(options.item.editUrl) ? options.item.editUrl : null;
			this.#reference = String(options.item.title ?? '');
			this.#onOutcome = options.onOutcome;
			this.#request = options.request ?? deleteCatalogApplication;
		}
		show() {
			if (this.#dialog !== null) {
				return;
			}
			this.#dialog = this.#createDialog();
			this.#syncControls();
			this.#dialog.show();
		}
		hide() {
			const dialog = this.#dialog;
			this.#dialog = null;
			dialog?.hide();
		}
		#createDialog() {
			this.#input = new ui_system_input.Input({
				value: '',
				label: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_CONFIRM_INPUT_LABEL'),
				ariaLabel: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_CONFIRM_INPUT_LABEL'),
				size: ui_system_input.InputSize.Md,
				stretched: true,
				dataTestId: 'vibecode-catalog-delete-confirm-input',
				onInput: () => this.#syncControls()
			});
			this.#deleteButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_CONFIRM_DELETE'),
				size: ui_buttons.ButtonSize.MEDIUM,
				style: ui_buttons.AirButtonStyle.FILLED_ALERT,
				useAirDesign: true,
				dataset: {
					testid: 'vibecode-catalog-delete-confirm-submit'
				},
				onclick: () => this.#submit()
			});
			const cancelButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_CONFIRM_CANCEL'),
				size: ui_buttons.ButtonSize.MEDIUM,
				style: ui_buttons.AirButtonStyle.OUTLINE,
				useAirDesign: true,
				dataset: {
					testid: 'vibecode-catalog-delete-confirm-cancel'
				},
				onclick: () => this.hide()
			});
			const leftButtons = this.#editUrl === null ? [] : [new CatalogDeleteOpenPlatformLink(this.#editUrl)];
			const dialog = new ui_system_dialog.Dialog({
				title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_DIALOG_TITLE'),
				content: this.#renderContent(),
				width: DIALOG_WIDTH,
				hasOverlay: true,
				closeByEsc: true,
				closeByClickOutside: true,
				leftButtons,
				rightButtons: [cancelButton, this.#deleteButton],
				events: {
					onAfterShow: () => this.#input?.focus(),
					onHide: () => this.#forget(dialog)
				}
			});
			return dialog;
		}
		#forget(dialog) {
			if (this.#dialog === dialog) {
				this.#dialog = null;
			}
		}
		#renderContent() {
			const warningMessageId = getCatalogBrand() === 'alaio' ? 'VIBECODECONNECTOR_CATALOG_DELETE_CONFIRM_TEXT_ALAIO' : 'VIBECODECONNECTOR_CATALOG_DELETE_CONFIRM_TEXT_BITRIX24';
			const copyButton = new ui_buttons.Button({
				icon: ui_iconSet_api_core.Outline.COPY,
				size: ui_buttons.ButtonSize.SMALL,
				style: ui_buttons.AirButtonStyle.PLAIN_NO_ACCENT,
				useAirDesign: true,
				dataset: {
					testid: 'vibecode-catalog-delete-confirm-copy'
				},
				props: {
					'aria-label': main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_COPY_TITLE_ARIA')
				},
				onclick: () => this.#copyReference()
			});
			const inputNode = this.#input.render();
			main_core.Event.bind(inputNode, 'keydown', event => this.#handleKeyDown(event));
			return main_core.Tag.render`
			<div class="vibecode-catalog__delete-confirm" data-testid="vibecode-catalog-delete-confirm">
				<div class="vibecode-catalog__delete-confirm-text ui-text --sm">${main_core.Loc.getMessage(warningMessageId)}</div>
				<div class="vibecode-catalog__delete-confirm-hint ui-text --sm" data-testid="vibecode-catalog-delete-confirm-hint">${main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_CONFIRM_HINT')}</div>
				<div class="vibecode-catalog__delete-confirm-reference">
					<div class="vibecode-catalog__delete-confirm-title ui-text --sm" data-testid="vibecode-catalog-delete-confirm-title">${main_core.Text.encode(this.#reference)}</div>
					${copyButton.render()}
				</div>
				${inputNode}
			</div>
		`;
		}
		#handleKeyDown(event) {
			if (event.key !== 'Enter' || event.isComposing) {
				return;
			}
			event.preventDefault();
			this.#submit();
		}
		#isConfirmed() {
			return isTitleConfirmed(this.#input?.getValue() ?? '', this.#reference);
		}
		#syncControls() {
			this.#deleteButton?.setDisabled(this.#inFlight || !this.#isConfirmed());
			this.#input?.setDesign(this.#inFlight ? ui_system_input.InputDesign.Disabled : ui_system_input.InputDesign.Grey);
		}
		async #submit() {
			if (this.#inFlight || !this.#isConfirmed()) {
				return;
			}
			this.#inFlight = true;
			this.#syncControls();
			const outcome = await this.#requestOutcome();
			this.#inFlight = false;
			this.hide();
			this.#onOutcome(outcome);
		}
		async #requestOutcome() {
			try {
				return await this.#request(this.#itemId);
			} catch {
				return keptCard('unknown');
			}
		}
		async #copyReference() {
			try {
				await this.#writeToClipboard();
				ui_notification.Center.notify({
					content: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_COPY_SUCCESS')
				});
			} catch {
				ui_notification.Center.notify({
					content: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_COPY_ERROR')
				});
			}
		}
		async #writeToClipboard() {
			const text = normalizeTitle(this.#reference);
			if (await this.#writeWithClipboardApi(text)) {
				return;
			}
			if (BX.clipboard.copy(text) !== true) {
				throw new Error('Clipboard copy failed');
			}
		}
		async #writeWithClipboardApi(text) {
			if (!main_core.Type.isFunction(navigator.clipboard?.writeText)) {
				return false;
			}
			try {
				await navigator.clipboard.writeText(text);
				return true;
			} catch {
				return false;
			}
		}
	}

	const MESSAGE_BY_GROUP = {
		complete: 'VIBECODECONNECTOR_CATALOG_DELETE_RESULT_COMPLETE',
		partial: 'VIBECODECONNECTOR_CATALOG_DELETE_RESULT_PARTIAL',
		already_deleted: 'VIBECODECONNECTOR_CATALOG_DELETE_RESULT_ALREADY_DELETED',
		access_denied: 'VIBECODECONNECTOR_CATALOG_DELETE_RESULT_ACCESS_DENIED',
		temporary: 'VIBECODECONNECTOR_CATALOG_DELETE_RESULT_TEMPORARY',
		unknown: 'VIBECODECONNECTOR_CATALOG_DELETE_RESULT_UNKNOWN',
		failed: 'VIBECODECONNECTOR_CATALOG_DELETE_RESULT_FAILED'
	};
	const PARTIAL_KEPT_MESSAGE = 'VIBECODECONNECTOR_CATALOG_DELETE_RESULT_PARTIAL_KEPT';
	const GROUPS_OFFERING_PLATFORM = new Set(['access_denied', 'failed']);
	function getMessageId(outcome) {
		if (outcome.result === 'partial' && outcome.cardRemoved !== true) {
			return PARTIAL_KEPT_MESSAGE;
		}
		return MESSAGE_BY_GROUP[outcome.result] ?? MESSAGE_BY_GROUP.unknown;
	}
	function buildPlatformActions(outcome, item) {
		const editUrl = item.editUrl;
		if (!GROUPS_OFFERING_PLATFORM.has(outcome.result) || !main_core.Type.isStringFilled(editUrl)) {
			return [];
		}
		return [{
			title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_RESULT_OPEN_PLATFORM'),
			events: {
				click: (event, balloon) => {
					balloon?.close();
					vibecodeconnector_openPlatform.openPlatformUrl(editUrl);
				}
			}
		}];
	}
	function showDeleteOutcome(outcome, item) {
		ui_notification.Center.notify({
			content: main_core.Loc.getMessage(getMessageId(outcome)),
			actions: buildPlatformActions(outcome, item)
		});
	}

	class CatalogPopupItemDeleteAction {
		#item;
		#callbacks;
		constructor(item, callbacks = {}) {
			this.#item = item;
			this.#callbacks = callbacks;
		}
		canBeDeleted() {
			return this.#item.canDelete === true;
		}
		getMenuItem() {
			if (!this.canBeDeleted()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_MENU_DELETE'),
				onClick: () => this.#confirmDelete()
			};
		}
		#confirmDelete() {
			const dialog = new CatalogDeleteDialog({
				item: this.#item,
				onOutcome: outcome => this.#handleOutcome(outcome)
			});
			dialog.show();
		}
		#handleOutcome(outcome) {
			showDeleteOutcome(outcome, this.#item);
			if (outcome.cardRemoved === true) {
				this.#callbacks.onDeleted?.(this.#item, outcome);
			}
			if (outcome.reloadList === true) {
				this.#callbacks.onReloadRequested?.();
			}
		}
	}

	const HEADER_BYTES = 1024 * 1024;
	async function readImageSize(file) {
		const buffer = await file.slice(0, HEADER_BYTES).arrayBuffer();
		const view = new DataView(buffer);
		return readPngSize(view) ?? readGifSize(view) ?? readBmpSize(view) ?? readWebpSize(view) ?? readJpegSize(view);
	}
	function ascii(view, offset, length) {
		if (offset + length > view.byteLength) {
			return '';
		}
		let out = '';
		for (let i = 0; i < length; i++) {
			out += String.fromCodePoint(view.getUint8(offset + i));
		}
		return out;
	}
	function readPngSize(view) {
		if (view.byteLength < 24 || ascii(view, 1, 3) !== 'PNG') {
			return null;
		}
		return {
			width: view.getUint32(16),
			height: view.getUint32(20)
		};
	}
	function readGifSize(view) {
		if (view.byteLength < 10 || ascii(view, 0, 3) !== 'GIF') {
			return null;
		}
		return {
			width: view.getUint16(6, true),
			height: view.getUint16(8, true)
		};
	}
	function readBmpSize(view) {
		if (view.byteLength < 26 || ascii(view, 0, 2) !== 'BM') {
			return null;
		}
		return {
			width: Math.abs(view.getInt32(18, true)),
			height: Math.abs(view.getInt32(22, true))
		};
	}
	function readWebpSize(view) {
		if (view.byteLength < 30 || ascii(view, 0, 4) !== 'RIFF' || ascii(view, 8, 4) !== 'WEBP') {
			return null;
		}
		const chunk = ascii(view, 12, 4);
		if (chunk === 'VP8 ') {
			return {
				width: view.getUint16(26, true) & 0x3FFF,
				height: view.getUint16(28, true) & 0x3FFF
			};
		}
		if (chunk === 'VP8L') {
			const bits = view.getUint32(21, true);
			return {
				width: (bits & 0x3FFF) + 1,
				height: (bits >> 14 & 0x3FFF) + 1
			};
		}
		if (chunk === 'VP8X') {
			const width = view.getUint8(24) | view.getUint8(25) << 8 | view.getUint8(26) << 16;
			const height = view.getUint8(27) | view.getUint8(28) << 8 | view.getUint8(29) << 16;
			return {
				width: width + 1,
				height: height + 1
			};
		}
		return null;
	}
	function readJpegSize(view) {
		if (view.byteLength < 4 || view.getUint16(0) !== 0xFFD8) {
			return null;
		}
		let offset = 2;
		while (offset + 9 < view.byteLength) {
			if (view.getUint8(offset) !== 0xFF) {
				offset++;
				continue;
			}
			const marker = view.getUint8(offset + 1);
			if (marker >= 0xC0 && marker <= 0xCF && marker !== 0xC4 && marker !== 0xC8 && marker !== 0xCC) {
				return {
					width: view.getUint16(offset + 7),
					height: view.getUint16(offset + 5)
				};
			}
			if (marker === 0xFF || marker >= 0xD0 && marker <= 0xD9) {
				offset += marker === 0xFF ? 1 : 2;
				continue;
			}
			if (marker === 0xDA) {
				return null;
			}
			offset += 2 + view.getUint16(offset + 2);
		}
		return null;
	}

	const TITLE_MIN_LENGTH = 2;
	const TITLE_MAX_LENGTH = 100;
	const DESCRIPTION_MAX_LENGTH = 500;
	const ICON_ACTION_KEEP = 'keep';
	const ICON_ACTION_REPLACE = 'replace';
	const ICON_ACTION_DELETE = 'delete';
	const ICON_MAX_BYTES = 5 * 1024 * 1024;
	const ICON_MAX_PIXELS = 4_000_000;
	const ICON_ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp', 'image/x-ms-bmp']);
	const ICON_ACCEPT_ATTRIBUTE = 'image/png,image/jpeg,image/gif,image/webp,image/bmp';
	const ICON_PREVIEW_SIZE = 45;

	// eslint-disable-next-line no-control-regex
	const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F]/;
	// eslint-disable-next-line no-control-regex
	const DESCRIPTION_CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
	const DESCRIPTION_ROWS = 4;
	function validateRenameInput(title, description, initial = {}) {
		const trimmedTitle = String(title ?? '').trim();
		const trimmedDescription = String(description ?? '').trim();
		const titleChanged = initial.title === undefined || trimmedTitle !== String(initial.title ?? '').trim();
		const descriptionChanged = initial.description === undefined || trimmedDescription !== String(initial.description ?? '').trim();
		const titleLength = [...trimmedTitle].length;
		if (titleChanged && titleLength < TITLE_MIN_LENGTH) {
			return {
				field: 'title',
				message: main_core.Loc.getMessagePlural('VIBECODECONNECTOR_CATALOG_RENAME_ERROR_TITLE_MIN', TITLE_MIN_LENGTH, {
					'#MIN#': String(TITLE_MIN_LENGTH)
				})
			};
		}
		if (titleChanged && titleLength > TITLE_MAX_LENGTH) {
			return {
				field: 'title',
				message: main_core.Loc.getMessagePlural('VIBECODECONNECTOR_CATALOG_RENAME_ERROR_TITLE_MAX', TITLE_MAX_LENGTH, {
					'#MAX#': String(TITLE_MAX_LENGTH)
				})
			};
		}
		if (titleChanged && CONTROL_CHARS_REGEX.test(trimmedTitle)) {
			return {
				field: 'title',
				message: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_RENAME_ERROR_TITLE_CONTROL')
			};
		}
		if (!descriptionChanged) {
			return null;
		}
		if ([...String(description ?? '')].length > DESCRIPTION_MAX_LENGTH) {
			return {
				field: 'description',
				message: main_core.Loc.getMessagePlural('VIBECODECONNECTOR_CATALOG_RENAME_ERROR_DESCRIPTION_MAX', DESCRIPTION_MAX_LENGTH, {
					'#MAX#': String(DESCRIPTION_MAX_LENGTH)
				})
			};
		}
		if (DESCRIPTION_CONTROL_CHARS_REGEX.test(String(description ?? ''))) {
			return {
				field: 'description',
				message: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_RENAME_ERROR_DESCRIPTION_CONTROL')
			};
		}
		return null;
	}
	function validateIconFile(file) {
		if (file.size > ICON_MAX_BYTES) {
			return main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_RENAME_ERROR_ICON_SIZE');
		}
		const type = String(file.type ?? '');
		if (type !== '' && type !== 'application/octet-stream' && !ICON_ALLOWED_TYPES.has(type)) {
			return main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_RENAME_ERROR_ICON_FORMAT');
		}
		return null;
	}
	class CatalogRenameDialog {
		#titleInput;
		#descriptionInput;
		#initialTitle;
		#initialDescription;
		#onSubmit;
		#dialog = null;
		#saveButton = null;
		#cancelButton = null;
		#errorNode = null;
		#submitting = false;
		#iconUrl;
		#iconColor;
		#iconAction = ICON_ACTION_KEEP;
		#iconFile = null;
		#iconError = '';
		#iconPreviewUrl = null;
		#iconPreviewNode = null;
		#iconErrorNode = null;
		#iconFileInput = null;
		#iconDeleteButton = null;
		#iconPickGeneration = 0;
		#iconPending = false;
		#initialChatWritingAllowed;
		#chatWritingSwitcher = null;
		constructor(options) {
			this.#onSubmit = options.onSubmit;
			this.#initialChatWritingAllowed = main_core.Type.isBoolean(options.chatWritingAllowed) ? options.chatWritingAllowed : null;
			this.#iconUrl = options.iconUrl ?? null;
			this.#iconColor = options.color ?? null;
			this.#initialTitle = options.title ?? '';
			this.#titleInput = new ui_system_input.Input({
				value: options.title ?? '',
				label: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_RENAME_TITLE_LABEL'),
				placeholder: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_RENAME_TITLE_PLACEHOLDER'),
				size: ui_system_input.InputSize.Md,
				stretched: true,
				required: true,
				active: true,
				dataTestId: 'vibecode-catalog-rename-title'
			});
			const descriptionValue = options.isDescriptionDefault === true ? '' : options.description ?? '';
			this.#initialDescription = descriptionValue;
			this.#descriptionInput = new ui_system_input.Input({
				value: '',
				label: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_RENAME_DESCRIPTION_LABEL'),
				placeholder: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_RENAME_DESCRIPTION_PLACEHOLDER'),
				size: ui_system_input.InputSize.Md,
				stretched: true,
				rowsQuantity: DESCRIPTION_ROWS,
				resize: 'vertical',
				dataTestId: 'vibecode-catalog-rename-description'
			});
			this.#descriptionInput.render();
			this.#descriptionInput.setValue(descriptionValue);
		}
		show() {
			if (this.#dialog === null) {
				this.#saveButton = new ui_buttons.Button({
					text: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_RENAME_SAVE'),
					useAirDesign: true,
					style: ui_buttons.AirButtonStyle.FILLED,
					size: ui_buttons.ButtonSize.MEDIUM,
					onclick: () => this.submit()
				});
				this.#cancelButton = new ui_buttons.Button({
					text: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_RENAME_CANCEL'),
					useAirDesign: true,
					style: ui_buttons.AirButtonStyle.OUTLINE,
					size: ui_buttons.ButtonSize.MEDIUM,
					onclick: () => this.hide()
				});
				this.#dialog = new ui_system_dialog.Dialog({
					title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_RENAME_DIALOG_TITLE'),
					content: this.#renderContent(),
					hasOverlay: true,
					closeByEsc: true,
					closeByClickOutside: true,
					leftButtons: [this.#cancelButton],
					rightButtons: [this.#saveButton],
					events: {
						onAfterShow: () => this.#titleInput.focus(),
						onAfterHide: () => this.#onHidden()
					}
				});
			}
			this.#dialog.show();
		}
		hide() {
			this.#iconPickGeneration++;
			this.#iconPending = false;
			this.#dialog?.hide();
		}
		#onHidden() {
			this.#iconPickGeneration++;
			this.#iconPending = false;
			this.#releaseIconPreview();
			this.#releaseChatWritingSwitcher();
		}
		getPayload() {
			const title = this.#titleInput.getValue().trim();
			const description = this.#descriptionInput.getValue();
			const chatWritingAllowed = this.#getChatWritingAllowed();
			return {
				title,
				description,
				titleChanged: title !== this.#initialTitle.trim(),
				descriptionChanged: description.trim() !== this.#initialDescription.trim(),
				iconAction: this.#iconAction,
				iconFile: this.#iconAction === ICON_ACTION_REPLACE ? this.#iconFile : null,
				chatWritingAllowed,
				chatWritingChanged: chatWritingAllowed !== this.#initialChatWritingAllowed
			};
		}
		#getChatWritingAllowed() {
			if (this.#initialChatWritingAllowed === null) {
				return null;
			}
			return this.#chatWritingSwitcher === null ? this.#initialChatWritingAllowed : this.#chatWritingSwitcher.isChecked();
		}
		getFieldError(field) {
			return field === 'description' ? this.#descriptionInput.getError() : this.#titleInput.getError();
		}
		getIconError() {
			return this.#iconError;
		}
		isIconDeletable() {
			if (this.#iconAction === ICON_ACTION_REPLACE) {
				return this.#iconFile !== null;
			}
			return this.#iconAction === ICON_ACTION_KEEP && this.#iconUrl !== null;
		}
		async selectIconFile(file) {
			const generation = ++this.#iconPickGeneration;
			this.#iconPending = false;
			const error = validateIconFile(file);
			if (error !== null) {
				this.#setIconError(error);
				this.#syncIconControls();
				return;
			}
			this.#iconPending = true;
			this.#syncIconControls();
			let size = null;
			try {
				size = await readImageSize(file);
			} catch {
				if (generation !== this.#iconPickGeneration) {
					return;
				}
				this.#iconPending = false;
				this.#setIconError(main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_RENAME_ERROR_ICON_READ'));
				this.#syncIconControls();
				return;
			}
			if (generation !== this.#iconPickGeneration) {
				return;
			}
			this.#iconPending = false;
			if (size !== null && size.width * size.height > ICON_MAX_PIXELS) {
				this.#setIconError(main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_RENAME_ERROR_ICON_PIXELS'));
				this.#syncIconControls();
				return;
			}
			this.#setIconError('');
			this.#iconAction = ICON_ACTION_REPLACE;
			this.#iconFile = file;
			this.#showIconPreview(URL.createObjectURL(file));
			this.#syncIconControls();
		}
		deleteIcon() {
			this.#iconPickGeneration++;
			this.#iconPending = false;
			this.#setIconError('');
			this.#iconAction = ICON_ACTION_DELETE;
			this.#iconFile = null;
			this.#releaseIconPreview();
			this.#renderIconPreview();
			this.#syncIconControls();
		}
		submit() {
			if (this.#submitting || this.#iconPending) {
				return;
			}
			this.#setIconError('');
			const payload = this.getPayload();
			if (!this.#validate(payload)) {
				return;
			}
			this.#clearServerError();
			this.#setSubmitting(true);
			Promise.resolve(this.#onSubmit(payload)).then(() => {
				this.hide();
			}).catch(error => {
				this.#setSubmitting(false);
				this.#showServerError(error?.message);
			});
		}
		#validate(payload) {
			this.#titleInput.setError('');
			this.#descriptionInput.setError('');
			const error = validateRenameInput(payload.title, payload.description, {
				title: this.#initialTitle,
				description: this.#initialDescription
			});
			if (error === null) {
				return true;
			}
			if (error.field === 'description') {
				this.#descriptionInput.setError(error.message);
			} else {
				this.#titleInput.setError(error.message);
			}
			return false;
		}
		#renderContent() {
			this.#errorNode = main_core.Tag.render`
			<div
				class="vibecode-catalog__rename-error ui-text --xs"
				data-testid="vibecode-catalog-rename-error"
				role="alert"
				aria-live="polite"
				hidden
			></div>
		`;
			return main_core.Tag.render`
			<div class="vibecode-catalog__rename-form" data-testid="vibecode-catalog-rename-form">
				${this.#renderIconBlock()}
				${this.#titleInput.render()}
				${this.#descriptionInput.render()}
				${this.#renderChatWriting()}
				${this.#errorNode}
			</div>
		`;
		}
		#renderChatWriting() {
			if (this.#initialChatWritingAllowed === null) {
				return '';
			}
			const label = main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_CHAT_WRITING');
			this.#chatWritingSwitcher = new ui_switcher.Switcher({
				checked: this.#initialChatWritingAllowed,
				size: ui_switcher.SwitcherSize.extraSmall,
				useAirDesign: true,
				style: ui_switcher.AirSwitcherStyle.TINTED,
				showStateTitle: false,
				accessible: true,
				ariaLabel: label
			});
			this.#chatWritingSwitcher.getNode().dataset.testid = 'vibecode-catalog-rename-chat-writing';
			return main_core.Tag.render`
			<div
				class="vibecode-catalog__share-link-switch-row vibecode-catalog__rename-chat-writing"
				data-testid="vibecode-catalog-rename-chat-writing-row"
			>
				${this.#chatWritingSwitcher.getNode()}
				<span class="ui-text --sm">${label}</span>
			</div>
		`;
		}
		#releaseChatWritingSwitcher() {
			const switcherList = ui_switcher.Switcher.getList();
			const index = switcherList.indexOf(this.#chatWritingSwitcher);
			if (index !== -1) {
				switcherList.splice(index, 1);
			}
		}
		#renderIconBlock() {
			const uploadButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_RENAME_ICON_UPLOAD'),
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.OUTLINE,
				size: ui_buttons.ButtonSize.SMALL,
				onclick: () => {
					this.#setIconError('');
					this.#iconFileInput?.click();
				}
			});
			this.#iconDeleteButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_RENAME_ICON_DELETE'),
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.PLAIN_NO_ACCENT,
				size: ui_buttons.ButtonSize.SMALL,
				onclick: () => this.deleteIcon()
			});
			this.#iconFileInput = main_core.Tag.render`
			<input
				class="vibecode-catalog__rename-icon-input"
				type="file"
				accept="${ICON_ACCEPT_ATTRIBUTE}"
				tabindex="-1"
				aria-hidden="true"
				data-testid="vibecode-catalog-rename-icon-input"
			/>
		`;
			main_core.Event.bind(this.#iconFileInput, 'change', () => {
				const file = this.#iconFileInput?.files?.[0] ?? null;
				if (file !== null) {
					this.selectIconFile(file);
				}
				this.#iconFileInput.value = '';
			});
			this.#iconPreviewNode = main_core.Tag.render`
			<span
				class="vibecode-catalog__rename-icon-preview"
				style="${this.#iconColor === null ? '' : `--vibecode-catalog-item-icon-background: ${this.#iconColor};`}"
				data-testid="vibecode-catalog-rename-icon-preview"
			></span>
		`;
			this.#renderIconPreview();
			this.#iconErrorNode = main_core.Tag.render`
			<div
				class="vibecode-catalog__rename-icon-error ui-text --xs"
				data-testid="vibecode-catalog-rename-icon-error"
				role="alert"
				aria-live="polite"
				hidden
			></div>
		`;
			const block = main_core.Tag.render`
			<div class="vibecode-catalog__rename-icon" data-testid="vibecode-catalog-rename-icon">
				<div class="vibecode-catalog__rename-icon-label ui-text --xs">
					${main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_RENAME_ICON_LABEL')}
				</div>
				<div class="vibecode-catalog__rename-icon-row">
					${this.#iconPreviewNode}
					<div class="vibecode-catalog__rename-icon-buttons">
						${uploadButton.render()}
						${this.#iconDeleteButton.render()}
					</div>
					${this.#iconFileInput}
				</div>
				${this.#iconErrorNode}
			</div>
		`;
			this.#syncIconControls();
			return block;
		}
		#renderIconPreview() {
			if (!this.#iconPreviewNode) {
				return;
			}
			const source = this.#iconPreviewUrl ?? (this.#iconAction === ICON_ACTION_DELETE ? null : this.#iconUrl);
			const content = source === null ? renderIcon('apps', ICON_PREVIEW_SIZE) : main_core.Tag.render`
				<img
					class="vibecode-catalog__rename-icon-img"
					src="${source}"
					alt="${main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_RENAME_ICON_ALT')}"
				/>
			`;
			main_core.Dom.clean(this.#iconPreviewNode);
			main_core.Dom.append(content, this.#iconPreviewNode);
		}
		#showIconPreview(objectUrl) {
			this.#releaseIconPreview();
			this.#iconPreviewUrl = objectUrl;
			this.#renderIconPreview();
		}
		#releaseIconPreview() {
			if (this.#iconPreviewUrl === null) {
				return;
			}
			URL.revokeObjectURL(this.#iconPreviewUrl);
			this.#iconPreviewUrl = null;
		}
		#syncIconControls() {
			this.#iconDeleteButton?.setDisabled(this.#iconPending || !this.isIconDeletable());
			this.#saveButton?.setDisabled(this.#submitting || this.#iconPending);
		}
		#setIconError(message) {
			this.#iconError = message;
			if (!this.#iconErrorNode) {
				return;
			}
			this.#iconErrorNode.textContent = message;
			if (message === '') {
				this.#iconErrorNode.setAttribute('hidden', '');
			} else {
				this.#iconErrorNode.removeAttribute('hidden');
			}
		}
		#setSubmitting(submitting) {
			this.#submitting = submitting;
			this.#saveButton?.setWaiting(submitting);
			this.#saveButton?.setDisabled(submitting);
			this.#cancelButton?.setDisabled(submitting);
			this.#chatWritingSwitcher?.disable(submitting, false);
		}
		#showServerError(message) {
			if (!this.#errorNode) {
				return;
			}
			this.#errorNode.textContent = message ?? main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_RENAME_ERROR_GENERIC');
			this.#errorNode.removeAttribute('hidden');
		}
		#clearServerError() {
			if (!this.#errorNode) {
				return;
			}
			this.#errorNode.textContent = '';
			this.#errorNode.setAttribute('hidden', '');
		}
	}

	const KIND_APPLICATION$1 = 'application';
	const UPDATE_ACTION = 'vibecodeconnector.Catalog.update';
	class CatalogPopupItemRenameAction {
		#item;
		#tab;
		#onRenamed;
		#sendAnalytics;
		#dialog = null;
		constructor(item, tab = null, options = {}) {
			this.#item = item;
			this.#tab = tab;
			this.#onRenamed = options.onRenamed ?? null;
			this.#sendAnalytics = options.sendAnalytics ?? sendCatalogAnalytics;
		}
		canBeRenamed() {
			if (this.#tab?.extraData?.previewUserId) {
				return false;
			}
			return this.#item.isMine === true && this.#item.kind === KIND_APPLICATION$1;
		}
		getMenuItem() {
			if (!this.canBeRenamed()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_MENU_EDIT'),
				onClick: () => this.#openDialog()
			};
		}
		#openDialog() {
			this.#dialog = new CatalogRenameDialog({
				title: this.#item.title,
				description: this.#item.description,
				isDescriptionDefault: this.#item.isDescriptionDefault === true,
				iconUrl: this.#item.iconUrl,
				color: this.#item.color,
				chatWritingAllowed: this.#item.appChatWritingAllowed,
				onSubmit: payload => this.submitRename(payload)
			});
			this.#dialog.show();
		}
		submitRename(payload) {
			const previousChatWritingAllowed = this.#item.appChatWritingAllowed;
			return this.#saveChatWriting(payload).then(chatWritingSaved => {
				if (!this.#hasDetailChanges(payload)) {
					return null;
				}
				return this.#saveDetails(payload).catch(error => {
					if (!chatWritingSaved) {
						throw error;
					}
					return this.#rollbackChatWriting(previousChatWritingAllowed).then(rolledBack => {
						if (rolledBack) {
							throw error;
						}
						throw new Error(main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_RENAME_ERROR_CHAT_WRITING_KEPT', {
							'#ERROR#': error.message
						}));
					});
				});
			}).then(response => {
				this.#applyServerItem(response);
				this.#dialog?.hide();
				this.#showSuccessToast();
				this.#sendAnalyticsSafely();
				this.#notifyRenamedSafely();
			});
		}
		#hasDetailChanges(payload) {
			return payload.titleChanged || payload.descriptionChanged || payload.iconAction !== ICON_ACTION_KEEP;
		}
		#saveDetails(payload) {
			return main_core.ajax.runAction(UPDATE_ACTION, {
				data: this.#buildFormData(payload)
			}).catch(rejection => {
				throw new Error(this.#firstErrorMessage(rejection));
			}).then(response => {
				if (this.#hasErrors(response)) {
					throw new Error(this.#firstErrorMessage(response));
				}
				return response;
			});
		}
		#saveChatWriting(payload) {
			if (!payload.chatWritingChanged || !main_core.Type.isBoolean(payload.chatWritingAllowed)) {
				return Promise.resolve(false);
			}
			return catalogShareApi.setChatWriting(this.#item.id, payload.chatWritingAllowed).catch(() => {
				throw new Error(main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_CHAT_WRITING_ERROR'));
			}).then(result => {
				if (result.ok !== true) {
					throw new Error(main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_APP_CHAT_UNAVAILABLE'));
				}
				this.#item.appChatWritingAllowed = result.allowed;
				return true;
			});
		}
		#rollbackChatWriting(previousAllowed) {
			if (!main_core.Type.isBoolean(previousAllowed)) {
				return Promise.resolve(false);
			}
			return catalogShareApi.setChatWriting(this.#item.id, previousAllowed).then(result => {
				if (result.ok !== true) {
					return false;
				}
				this.#item.appChatWritingAllowed = result.allowed;
				return true;
			}, () => false);
		}
		#buildFormData(payload) {
			const formData = new FormData();
			formData.append('catalogItemId', String(this.#item.id));
			if (payload.titleChanged) {
				formData.append('title', payload.title);
			}
			if (payload.descriptionChanged) {
				formData.append('description', payload.description);
			}
			formData.append('iconAction', payload.iconAction);
			if (payload.iconAction === ICON_ACTION_REPLACE && payload.iconFile !== null) {
				formData.append('icon', payload.iconFile);
			}
			return formData;
		}
		#applyServerItem(response) {
			const item = response?.data?.item;
			if (!main_core.Type.isPlainObject(item)) {
				return;
			}
			if (main_core.Type.isStringFilled(item.title)) {
				this.#item.title = item.title;
			}
			this.#item.description = main_core.Type.isStringFilled(item.description) ? item.description : null;
			this.#item.isDescriptionDefault = item.isDescriptionDefault === true;
			if (item.iconUrl !== undefined) {
				this.#item.iconUrl = main_core.Type.isStringFilled(item.iconUrl) ? item.iconUrl : null;
			}
		}
		#sendAnalyticsSafely() {
			try {
				this.#sendAnalytics({
					event: 'rename_app',
					c_section: 'menu'
				});
			} catch (error) {
				console.error('[vibecodeconnector.catalog] rename analytics failed', this.#item.id, error);
			}
		}
		#notifyRenamedSafely() {
			try {
				this.#onRenamed?.();
			} catch (error) {
				console.error('[vibecodeconnector.catalog] rename re-render failed', this.#item.id, error);
			}
		}
		#showSuccessToast() {
			ui_notification.Center.notify({
				content: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_RENAME_SUCCESS'),
				autoHide: true
			});
		}
		#hasErrors(response) {
			return main_core.Type.isArrayFilled(response?.errors);
		}
		#firstErrorMessage(response) {
			const first = response?.errors?.[0];
			return main_core.Type.isStringFilled(first?.message) ? first.message : main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_RENAME_ERROR_GENERIC');
		}
	}

	const AUDIENCE_MESSAGES = Object.freeze({
		[Audience.OwnerOnly]: 'VIBECODECONNECTOR_CATALOG_SHARE_AUDIENCE_OWNER_ONLY',
		[Audience.SpecificMembers]: 'VIBECODECONNECTOR_CATALOG_SHARE_AUDIENCE_SPECIFIC_MEMBERS',
		[Audience.Portal]: 'VIBECODECONNECTOR_CATALOG_SHARE_AUDIENCE_PORTAL',
		[Audience.Authenticated]: 'VIBECODECONNECTOR_CATALOG_SHARE_AUDIENCE_AUTHENTICATED',
		[Audience.Public]: 'VIBECODECONNECTOR_CATALOG_SHARE_AUDIENCE_PUBLIC'
	});
	const EXTERNAL_MESSAGES = Object.freeze({
		CLOSED: 'VIBECODECONNECTOR_CATALOG_SHARE_EXTERNAL_CLOSED',
		NETWORK: 'VIBECODECONNECTOR_CATALOG_SHARE_EXTERNAL_NETWORK',
		PUBLIC: 'VIBECODECONNECTOR_CATALOG_SHARE_EXTERNAL_PUBLIC'
	});
	const EXTERNAL_MODES = ['CLOSED', 'NETWORK', 'PUBLIC'];
	const AUDIENCES = [Audience.OwnerOnly, Audience.SpecificMembers, Audience.Portal, Audience.Authenticated, Audience.Public];
	function getMessage(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}
	function hasDirectGlobalAccess(audience) {
		return audience === Audience.Authenticated || audience === Audience.Public;
	}
	class CatalogShareDialogView {
		#application;
		#callbacks;
		#selectorFactory;
		#now;
		#tagSelector = null;
		#audienceMenu = null;
		#audienceMenuOpened = false;
		#audienceMenuBindNode = null;
		#snapshot = null;
		#shareButton = null;
		#buttons = [];
		#inputs = [];
		#switchers = new Map();
		#datePicker = null;
		#boundNodes = [];
		constructor(options) {
			this.#application = options.application;
			this.#callbacks = options.callbacks;
			this.#now = options.now ?? (() => new Date());
			this.#selectorFactory = options.selectorFactory ?? (selectorOptions => {
				return new ui_entitySelector.TagSelector(selectorOptions);
			});
		}
		render(snapshot) {
			this.#disposeControls();
			this.#destroyTagSelector();
			this.#snapshot = snapshot;
			if (snapshot.status === CatalogShareViewState.Loading) {
				return {
					content: this.#renderLoading(),
					leftButtons: [],
					rightButtons: []
				};
			}
			if (snapshot.status === CatalogShareViewState.LinkMissing || snapshot.status === CatalogShareViewState.GeneratingDefaultLink || snapshot.status === CatalogShareViewState.LinkSettings || snapshot.status === CatalogShareViewState.ConfirmAnonymousLink || snapshot.status === CatalogShareViewState.ConfirmPortalLinkRevoke || snapshot.status === CatalogShareViewState.SavingLink) {
				return this.#renderLinkSettings(snapshot);
			}
			const content = this.#renderEditor(snapshot);
			const buttons = this.#createFooterButtons(snapshot);
			return {
				content,
				leftButtons: buttons.left,
				rightButtons: buttons.right
			};
		}
		destroy() {
			this.#disposeControls();
			this.#destroySwitchers();
			this.#destroyTagSelector();
			this.#snapshot = null;
		}
		updateShareButton(snapshot) {
			const isDisabled = this.#isShareButtonDisabled(snapshot);
			this.#shareButton?.setDisabled(isDisabled);
			if (this.#shareButton !== null) {
				this.#shareButton.render().hidden = this.#isShareButtonHidden(snapshot);
			}
			if (!isDisabled) {
				this.#shareButton?.removeClass(ui_buttons.ButtonState.DISABLED);
			}
		}
		isShareSaveAvailable(snapshot) {
			return !this.#isShareButtonDisabled(snapshot);
		}
		#renderLoading() {
			return main_core.Tag.render`
			<div
				class="vibecode-catalog__share-dialog-loading ui-text --sm"
				data-state="loading"
				aria-busy="true"
			>
				${getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LOADING')}
			</div>
		`;
		}
		#renderLinkSettings(snapshot) {
			const content = document.createElement('div');
			content.className = 'vibecode-catalog__share-dialog vibecode-catalog__share-link-settings';
			content.dataset.state = snapshot.status;
			main_core.Dom.append(main_core.Tag.render`
			<p class="vibecode-catalog__share-link-description ui-text --sm">
				${getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_DESCRIPTION')}
			</p>
		`, content);
			if (snapshot.status === CatalogShareViewState.LinkMissing || snapshot.status === CatalogShareViewState.GeneratingDefaultLink) {
				return this.#renderLinkCreation(snapshot, content);
			}
			if (snapshot.linkErrorCode !== null) {
				main_core.Dom.append(this.#renderSectionError({
					message: getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_LOAD_ERROR'),
					errorTestId: 'vibecode-catalog-share-link-error',
					retryTestId: 'vibecode-catalog-share-link-retry',
					onRetry: this.#callbacks.onRetryLink
				}), content);
				return {
					content,
					leftButtons: [],
					rightButtons: []
				};
			}
			if (snapshot.linkState?.availability === LinkAvailability.Unavailable) {
				main_core.Dom.append(main_core.Tag.render`
				<p class="vibecode-catalog__share-notice ui-text --sm" role="status">
					${getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_UNAVAILABLE')}
				</p>
			`, content);
				return {
					content,
					leftButtons: [],
					rightButtons: []
				};
			}
			if (snapshot.linkDraft !== null) {
				main_core.Dom.append(this.#renderExpiryInput(snapshot), content);
				main_core.Dom.append(this.#renderAuthCheckbox(snapshot), content);
			}
			if (snapshot.errorCode !== null) {
				let errorMessage = 'VIBECODECONNECTOR_CATALOG_SHARE_LINK_SAVE_ERROR';
				if (snapshot.errorCode === 'COPY_FAILED') {
					errorMessage = 'VIBECODECONNECTOR_CATALOG_SHARE_LINK_COPY_ERROR';
				} else if (['LINK_EXPIRY_TOO_SOON', 'LINK_EXPIRY_TOO_LATE'].includes(snapshot.errorCode)) {
					errorMessage = 'VIBECODECONNECTOR_CATALOG_SHARE_LINK_EXPIRY_ERROR';
				}
				main_core.Dom.append(main_core.Tag.render`
				<p class="vibecode-catalog__share-error ui-text --sm" role="alert">
					${getMessage(errorMessage)}
				</p>
			`, content);
			}
			const buttons = this.#createLinkFooterButtons(snapshot);
			return {
				content,
				leftButtons: buttons.left,
				rightButtons: buttons.right
			};
		}
		#renderLinkCreation(snapshot, content) {
			const isGenerating = snapshot.status === CatalogShareViewState.GeneratingDefaultLink;
			if (isGenerating) {
				main_core.Dom.append(main_core.Tag.render`
				<p
					class="vibecode-catalog__share-link-generating ui-text --sm"
					data-testid="vibecode-catalog-share-link-generating"
					aria-busy="true"
				>
					${getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_GENERATING')}
				</p>
			`, content);
			} else if (snapshot.errorCode !== null) {
				main_core.Dom.append(main_core.Tag.render`
				<p class="vibecode-catalog__share-error ui-text --sm" role="alert">
					${getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_SAVE_ERROR')}
				</p>
			`, content);
			}
			const createButton = this.#createButton({
				text: getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_CREATE'),
				style: ui_buttons.AirButtonStyle.FILLED,
				dataset: {
					testid: 'vibecode-catalog-share-create-link'
				},
				disabled: isGenerating,
				onclick: this.#callbacks.onCreateLink
			});
			return {
				content,
				leftButtons: [],
				rightButtons: [createButton]
			};
		}
		#renderExpiryInput(snapshot) {
			const isEditable = snapshot.status === CatalogShareViewState.LinkSettings;
			const expiryEnabled = snapshot.linkDraft?.expiryEnabled === true;
			const isExpired = this.#isLinkExpired(snapshot);
			const section = document.createElement('div');
			section.className = 'vibecode-catalog__share-link-expiry';
			const expirySwitcher = this.#createSwitcher({
				id: `vibecode-catalog-share-expiry-enabled-${this.#application.id}`,
				checked: expiryEnabled,
				disabled: !isEditable,
				testId: 'vibecode-catalog-share-link-expiry-switch',
				ariaLabel: getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_EXPIRY'),
				onToggle: this.#callbacks.onSetLinkExpiryEnabled
			});
			const switchLabel = document.createElement('div');
			switchLabel.className = 'vibecode-catalog__share-link-switch-row';
			main_core.Dom.append(expirySwitcher.getNode(), switchLabel);
			main_core.Dom.append(main_core.Tag.render`
			<span class="ui-text --sm">${getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_EXPIRY')}</span>
		`, switchLabel);
			main_core.Dom.append(switchLabel, section);
			const expiryInput = this.#createInput({
				readonly: true,
				design: !isEditable || !expiryEnabled ? ui_system_input.InputDesign.Disabled : ui_system_input.InputDesign.Grey,
				error: isExpired ? getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_EXPIRED') : '',
				stretched: false,
				ariaLabel: getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_EXPIRY_ARIA')
			});
			const inputWrapper = expiryInput.render();
			const inputField = inputWrapper.querySelector('input');
			const composition = document.createElement('div');
			composition.className = 'vibecode-catalog__share-link-expiry-date';
			composition.dataset.testid = 'vibecode-catalog-share-link-expiry-date';
			main_core.Dom.append(inputWrapper, composition);
			const calendarButton = document.createElement('button');
			calendarButton.type = 'button';
			calendarButton.className = 'vibecode-catalog__share-link-expiry-calendar';
			calendarButton.disabled = !isEditable || !expiryEnabled;
			calendarButton.dataset.testid = 'vibecode-catalog-share-link-expiry-calendar';
			calendarButton.setAttribute('aria-label', getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_CALENDAR_ARIA'));
			const calendarIcon = new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Outline.CALENDAR,
				size: 20
			}).render();
			calendarIcon.setAttribute('aria-hidden', 'true');
			main_core.Dom.append(calendarIcon, calendarButton);
			main_core.Dom.append(calendarButton, composition);
			main_core.Dom.append(composition, section);
			const now = this.#now();
			const minimumExpiry = new Date(now.getTime() + 5 * 60 * 1000);
			this.#datePicker = new ui_datePicker.DatePicker({
				enableTime: true,
				selectionMode: 'single',
				selectedDates: [snapshot.linkDraft.lastFiniteExpiresAt],
				minDate: minimumExpiry,
				maxDate: new Date(now.getTime() + 315_360_000 * 1000),
				inputField,
				targetNode: composition
			});
			this.#datePicker.subscribe('onSelect', event => {
				const date = event.getData().date;
				if (date instanceof Date) {
					this.#callbacks.onSetLinkExpiry(date);
				}
			});
			this.#datePicker.updateInputFields();
			const showDatePicker = () => {
				if (isEditable && expiryEnabled) {
					this.#datePicker?.show();
				}
			};
			if (inputField !== null) {
				main_core.Event.bind(inputField, 'click', showDatePicker);
				this.#boundNodes.push(inputField);
			}
			main_core.Event.bind(calendarButton, 'click', showDatePicker);
			this.#boundNodes.push(calendarButton);
			return section;
		}
		#renderAuthCheckbox(snapshot) {
			const label = document.createElement('div');
			label.className = 'vibecode-catalog__share-link-switch-row';
			const switcher = this.#createSwitcher({
				id: `vibecode-catalog-share-require-auth-${this.#application.id}`,
				checked: snapshot.linkDraft?.requireB24Auth === true,
				disabled: snapshot.status !== CatalogShareViewState.LinkSettings,
				testId: 'vibecode-catalog-share-link-require-auth',
				ariaLabel: getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_REQUIRE_AUTH'),
				onToggle: this.#callbacks.onSetLinkRequireB24Auth
			});
			main_core.Dom.append(switcher.getNode(), label);
			main_core.Dom.append(main_core.Tag.render`<span class="ui-text --sm">${getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_REQUIRE_AUTH')}</span>`, label);
			return label;
		}
		#createSwitcher(options) {
			let switcher = this.#switchers.get(options.id);
			if (!switcher) {
				switcher = new ui_switcher.Switcher({
					id: options.id,
					checked: options.checked,
					disabled: options.disabled,
					size: ui_switcher.SwitcherSize.extraSmall,
					useAirDesign: true,
					style: ui_switcher.AirSwitcherStyle.TINTED,
					showStateTitle: false,
					handlers: {
						toggled() {
							options.onToggle(this.isChecked());
						}
					}
				});
				const node = switcher.getNode();
				main_core.Event.bind(node, 'keydown', event => {
					if (event.key === ' ' || event.key === 'Enter') {
						event.preventDefault();
						switcher.toggle(event);
					}
				});
				this.#switchers.set(options.id, switcher);
			}
			switcher.check(options.checked, false);
			switcher.disable(options.disabled, false);
			const node = switcher.getNode();
			node.dataset.testid = options.testId;
			node.setAttribute('role', 'switch');
			node.setAttribute('aria-label', options.ariaLabel);
			node.setAttribute('aria-checked', String(options.checked));
			node.setAttribute('aria-disabled', String(options.disabled));
			node.tabIndex = options.disabled ? -1 : 0;
			return switcher;
		}
		#createLinkFooterButtons(snapshot) {
			const isSaving = snapshot.status === CatalogShareViewState.SavingLink;
			const isExpired = this.#isLinkExpired(snapshot);
			const right = [];
			if (snapshot.linkState?.link !== null && snapshot.linkState?.link !== undefined) {
				right.push(this.#createButton({
					text: getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_REVOKE'),
					style: ui_buttons.AirButtonStyle.PLAIN,
					dataset: {
						testid: 'vibecode-catalog-share-link-revoke'
					},
					disabled: isSaving,
					onclick: this.#callbacks.onRequestPortalLinkRevoke
				}));
			}
			right.push(this.#createButton({
				text: getMessage(snapshot.isLinkDraftDirty ? 'VIBECODECONNECTOR_CATALOG_SHARE_LINK_SAVE_AND_COPY' : 'VIBECODECONNECTOR_CATALOG_SHARE_LINK_COPY'),
				style: ui_buttons.AirButtonStyle.FILLED,
				dataset: {
					testid: 'vibecode-catalog-share-link-copy'
				},
				disabled: isSaving || isExpired,
				onclick: this.#callbacks.onSaveAndCopyLink
			}));
			return {
				left: [],
				right
			};
		}
		#isLinkExpired(snapshot) {
			return snapshot.linkDraft?.expiryEnabled === true && snapshot.linkDraft.lastFiniteExpiresAt.getTime() <= this.#now().getTime();
		}
		#createInput(options) {
			const input = new ui_system_input.Input(options);
			this.#inputs.push(input);
			return input;
		}
		#renderEditor(snapshot) {
			const root = document.createElement('div');
			root.className = 'vibecode-catalog__share-dialog';
			root.dataset.state = snapshot.status;
			main_core.Dom.append(main_core.Tag.render`
			<p class="vibecode-catalog__share-description ui-text --sm">
				${getMessage('VIBECODECONNECTOR_CATALOG_SHARE_DESCRIPTION')}
			</p>
		`, root);
			main_core.Dom.append(this.#renderApplication(), root);
			main_core.Dom.append(this.#renderAudienceSection(snapshot), root);
			if (this.#hasOnlyLinkLoadError(snapshot)) {
				main_core.Dom.append(this.#renderSectionError({
					message: getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_LOAD_ERROR'),
					errorTestId: 'vibecode-catalog-share-link-error',
					retryTestId: 'vibecode-catalog-share-link-retry',
					onRetry: this.#callbacks.onRetryLink
				}), root);
			}
			if (snapshot.errorCode !== null) {
				const error = main_core.Tag.render`
				<p class="vibecode-catalog__share-error ui-text --sm" role="alert">
					${getMessage('VIBECODECONNECTOR_CATALOG_SHARE_SAVE_ERROR')}
				</p>
			`;
				main_core.Dom.append(error, root);
			}
			return root;
		}
		#hasOnlyLinkLoadError(snapshot) {
			return !snapshot.isLinkLoading && snapshot.linkErrorCode !== null && !snapshot.isShareLoading && snapshot.shareErrorCode === null;
		}
		#renderAudienceSection(snapshot) {
			const section = document.createElement('div');
			section.className = 'vibecode-catalog__share-audience-section';
			section.dataset.testid = 'vibecode-catalog-share-audience-section';
			main_core.Dom.append(main_core.Tag.render`
			<h3 class="vibecode-catalog__share-audience-title ui-text --sm">
				${getMessage(snapshot.share?.external ? 'VIBECODECONNECTOR_CATALOG_SHARE_PORTAL_TITLE' : 'VIBECODECONNECTOR_CATALOG_SHARE_AUDIENCE_TITLE')}
			</h3>
		`, section);
			if (snapshot.isShareLoading) {
				main_core.Dom.append(this.#renderSectionLoading('vibecode-catalog-share-audience-loading'), section);
				return section;
			}
			if (snapshot.shareErrorCode !== null) {
				main_core.Dom.append(this.#renderSectionError({
					message: getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LOAD_ERROR'),
					errorTestId: 'vibecode-catalog-share-audience-error',
					retryTestId: 'vibecode-catalog-share-audience-retry',
					onRetry: this.#callbacks.onRetryShare
				}), section);
				return section;
			}
			main_core.Dom.append(this.#renderAudience(snapshot), section);
			if (snapshot.status === CatalogShareViewState.MemberDraft) {
				main_core.Dom.append(this.#renderMembers(snapshot), section);
			}
			if (snapshot.draftShare?.external) {
				main_core.Dom.append(main_core.Tag.render`
				<h3 class="vibecode-catalog__share-audience-title ui-text --sm">
					${getMessage('VIBECODECONNECTOR_CATALOG_SHARE_EXTERNAL_TITLE')}
				</h3>
			`, section);
				main_core.Dom.append(this.#renderAudience(snapshot, true), section);
			}
			return section;
		}
		#renderSectionLoading(testId) {
			const node = document.createElement('p');
			node.className = 'vibecode-catalog__share-section-loading ui-text --sm';
			node.dataset.testid = testId;
			node.setAttribute('aria-busy', 'true');
			node.textContent = getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LOADING');
			return node;
		}
		#renderSectionError(options) {
			const section = document.createElement('div');
			section.className = 'vibecode-catalog__share-section-error';
			section.dataset.testid = options.errorTestId;
			section.setAttribute('role', 'alert');
			const message = document.createElement('span');
			message.className = 'ui-text --sm';
			message.textContent = options.message;
			main_core.Dom.append(message, section);
			const retryButton = this.#createButton({
				text: getMessage('VIBECODECONNECTOR_CATALOG_SHARE_RETRY'),
				style: ui_buttons.AirButtonStyle.OUTLINE,
				dataset: {
					testid: options.retryTestId
				},
				onclick: options.onRetry
			});
			main_core.Dom.append(retryButton.render(), section);
			return section;
		}
		#renderApplication() {
			const application = document.createElement('div');
			application.className = 'vibecode-catalog__share-application';
			const iconContainer = document.createElement('span');
			iconContainer.className = 'vibecode-catalog__share-application-icon';
			iconContainer.setAttribute('aria-hidden', 'true');
			if (this.#application.color !== null) {
				main_core.Dom.style(iconContainer, 'backgroundColor', this.#application.color);
			}
			if (this.#application.iconUrl !== null) {
				const icon = document.createElement('img');
				icon.alt = '';
				icon.src = this.#application.iconUrl;
				main_core.Dom.append(icon, iconContainer);
			}
			const title = document.createElement('span');
			title.className = 'ui-text --sm';
			title.textContent = this.#application.title;
			main_core.Dom.append(iconContainer, application);
			main_core.Dom.append(title, application);
			return application;
		}
		#renderAudience(snapshot, external = false) {
			const audience = document.createElement('div');
			audience.className = 'vibecode-catalog__share-audience';
			const isDisabled = snapshot.status !== CatalogShareViewState.Audience && snapshot.status !== CatalogShareViewState.MemberDraft || snapshot.pendingAudience !== null || snapshot.ownerOnlyConfirmationRequired;
			const currentValue = external ? snapshot.draftShare.external.mode : snapshot.draftShare?.audience ?? Audience.OwnerOnly;
			const messages = external ? EXTERNAL_MESSAGES : AUDIENCE_MESSAGES;
			let triggerNode = null;
			const input = this.#createInput({
				value: currentValue === 'LEGACY' ? '' : getMessage(messages[currentValue]),
				readonly: true,
				dropdown: true,
				clickable: true,
				stretched: true,
				design: isDisabled ? ui_system_input.InputDesign.Disabled : ui_system_input.InputDesign.Grey,
				ariaLabel: getMessage(external ? 'VIBECODECONNECTOR_CATALOG_SHARE_EXTERNAL_TITLE' : 'VIBECODECONNECTOR_CATALOG_SHARE_AUDIENCE_ARIA'),
				onClick: () => {
					if (triggerNode !== null) {
						this.#toggleAudienceMenu(triggerNode, isDisabled, external);
					}
				}
			});
			const node = input.render();
			triggerNode = node;
			node.dataset.testid = external ? 'vibecode-catalog-share-external' : 'vibecode-catalog-share-audience';
			node.setAttribute('aria-label', getMessage(external ? 'VIBECODECONNECTOR_CATALOG_SHARE_EXTERNAL_TITLE' : 'VIBECODECONNECTOR_CATALOG_SHARE_AUDIENCE_ARIA'));
			node.setAttribute('role', 'combobox');
			node.setAttribute('aria-haspopup', 'listbox');
			node.setAttribute('aria-expanded', 'false');
			node.setAttribute('aria-disabled', String(isDisabled));
			node.tabIndex = isDisabled ? -1 : 0;
			main_core.Event.bind(node, 'keydown', event => {
				if (!isDisabled && (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown')) {
					event.preventDefault();
					this.#toggleAudienceMenu(node, false, external);
				}
			});
			this.#boundNodes.push(node);
			main_core.Dom.append(node, audience);
			return audience;
		}
		#toggleAudienceMenu(bindNode, isDisabled, external = false) {
			if (isDisabled) {
				return;
			}
			if (this.#audienceMenuOpened) {
				this.#audienceMenu?.close();
				if (this.#audienceMenuBindNode === bindNode) {
					return;
				}
			}
			const share = this.#snapshot?.draftShare;
			const currentValue = external ? share.external.mode : share?.audience ?? Audience.OwnerOnly;
			const messages = external ? EXTERNAL_MESSAGES : AUDIENCE_MESSAGES;
			const values = external ? EXTERNAL_MODES : AUDIENCES.filter(value => !share?.external || value !== Audience.Authenticated && value !== Audience.Public);
			const field = external ? 'external' : 'audience';
			const items = values.map(audienceValue => ({
				id: audienceValue,
				dataset: {
					testid: `vibecode-catalog-share-${field}-${audienceValue.toLowerCase().replaceAll('_', '-')}`
				},
				title: getMessage(messages[audienceValue]),
				isSelected: audienceValue === currentValue,
				onClick: () => {
					this.#audienceMenu?.close();
					if (external) {
						this.#callbacks.onSelectExternal(audienceValue);
					} else {
						this.#callbacks.onSelectAudience(audienceValue);
					}
				}
			}));
			if (this.#audienceMenuBindNode !== bindNode) {
				this.#audienceMenu?.destroy();
				this.#audienceMenu = null;
			}
			if (this.#audienceMenu === null) {
				this.#audienceMenuBindNode = bindNode;
				this.#audienceMenu = new ui_system_menu.Menu({
					closeOnItemClick: false,
					items,
					events: {
						onShow: () => {
							const menuButtons = this.#audienceMenu?.getPopup()?.getPopupContainer()?.querySelectorAll('.ui-popup-menu-item-action') ?? [];
							items.forEach((item, index) => {
								if (menuButtons[index]) {
									Object.assign(menuButtons[index].dataset, item.dataset);
								}
							});
							this.#audienceMenuOpened = true;
							bindNode.setAttribute('aria-expanded', 'true');
							main_core.Dom.addClass(bindNode, '--active');
						},
						onClose: () => {
							this.#audienceMenuOpened = false;
							bindNode.setAttribute('aria-expanded', 'false');
							main_core.Dom.removeClass(bindNode, '--active');
						}
					}
				});
			} else {
				this.#audienceMenu.updateItems(items);
			}
			this.#audienceMenu.show(bindNode);
		}
		#renderMembers(snapshot) {
			const section = document.createElement('div');
			section.className = 'vibecode-catalog__share-members';
			section.dataset.testid = 'vibecode-catalog-share-members';
			section.setAttribute('aria-label', getMessage('VIBECODECONNECTOR_CATALOG_SHARE_MEMBERS_ARIA'));
			const selectedItems = [...(snapshot.draftShare?.users ?? []).map(({
				id
			}) => ['user', id]), ...(snapshot.draftShare?.departments ?? []).map(({
				id
			}) => ['department', id])];
			let tagSelector = null;
			let memberSyncScheduled = false;
			const scheduleMemberSync = () => {
				if (memberSyncScheduled) {
					return;
				}
				memberSyncScheduled = true;
				void Promise.resolve().then(() => {
					memberSyncScheduled = false;
					if (this.#tagSelector === tagSelector) {
						this.#syncMembers();
					}
				});
			};
			tagSelector = this.#selectorFactory({
				id: `vibecode-catalog-share-members-${this.#application.id}`,
				multiple: true,
				textBoxAutoHide: false,
				textBoxWidth: 350,
				maxHeight: 99,
				placeholder: getMessage('VIBECODECONNECTOR_CATALOG_SHARE_ADD_MEMBERS'),
				addButtonCaption: getMessage('VIBECODECONNECTOR_CATALOG_SHARE_ADD_MEMBERS'),
				events: {
					onTagAdd: scheduleMemberSync,
					onTagRemove: scheduleMemberSync
				},
				dialogOptions: {
					preselectedItems: selectedItems,
					multiple: true,
					hideOnDeselect: false,
					entities: [{
						id: 'user',
						options: {
							intranetUsersOnly: true
						}
					}, {
						id: 'department',
						options: {
							selectMode: 'usersAndDepartments',
							allowFlatDepartments: true,
							allowSelectRootDepartment: true
						}
					}],
					events: {
						'Item:onSelect': scheduleMemberSync,
						'Item:onDeselect': scheduleMemberSync
					}
				}
			});
			this.#tagSelector = tagSelector;
			this.#tagSelector.renderTo(section);
			return section;
		}
		#createFooterButtons(snapshot) {
			const isSaving = snapshot.status === CatalogShareViewState.SavingShare || snapshot.status === CatalogShareViewState.RefreshingLink;
			if (snapshot.status !== CatalogShareViewState.Audience && snapshot.status !== CatalogShareViewState.MemberDraft && !isSaving) {
				return {
					left: [],
					right: []
				};
			}
			const right = [];
			if (hasDirectGlobalAccess(snapshot.draftShare?.audience) && main_core.Type.isStringFilled(this.#application.viewUrl)) {
				right.push(this.#createButton({
					text: getMessage('VIBECODECONNECTOR_CATALOG_SHARE_COPY_APPLICATION_LINK'),
					style: ui_buttons.AirButtonStyle.PLAIN,
					dataset: {
						testid: 'vibecode-catalog-share-copy-application-link'
					},
					disabled: isSaving,
					onclick: this.#callbacks.onCopyApplicationLink
				}));
			}
			this.#shareButton = this.#createButton({
				text: getMessage('VIBECODECONNECTOR_CATALOG_SHARE_SAVE'),
				style: ui_buttons.AirButtonStyle.FILLED,
				dataset: {
					testid: 'vibecode-catalog-share-save'
				},
				disabled: this.#isShareButtonDisabled(snapshot),
				onclick: this.#callbacks.onSaveShare
			});
			this.updateShareButton(snapshot);
			right.push(this.#shareButton);
			return {
				left: [],
				right
			};
		}
		#isShareButtonDisabled(snapshot) {
			return snapshot.status === CatalogShareViewState.SavingShare || snapshot.status === CatalogShareViewState.RefreshingLink || this.#isShareButtonHidden(snapshot) || !snapshot.isShareDraftDirty || snapshot.isShareSaveBlockedByUnknownLink;
		}
		#isShareButtonHidden(snapshot) {
			return snapshot.draftShare?.audience === Audience.SpecificMembers && snapshot.draftShare.users.length === 0 && snapshot.draftShare.departments.length === 0;
		}
		#createButton(options) {
			const button = new ui_buttons.Button({
				size: ui_buttons.ButtonSize.MEDIUM,
				useAirDesign: true,
				...options
			});
			this.#buttons.push(button);
			return button;
		}
		#syncMembers() {
			const users = [];
			const departments = [];
			this.#tagSelector?.getDialog()?.getSelectedItems().forEach(item => {
				const participant = {
					id: String(item.getId()),
					name: item.getTitle()
				};
				if (item.getEntityId() === 'user') {
					users.push(participant);
				} else if (item.getEntityId() === 'department') {
					departments.push(participant);
				}
			});
			this.#callbacks.onSetMembers(users, departments);
		}
		#disposeControls() {
			this.#audienceMenu?.destroy();
			this.#audienceMenu = null;
			this.#audienceMenuBindNode = null;
			this.#audienceMenuOpened = false;
			this.#datePicker?.destroy();
			this.#datePicker = null;
			this.#inputs.forEach(input => input.destroy());
			this.#inputs = [];
			this.#boundNodes.forEach(node => main_core.Event.unbindAll(node));
			this.#boundNodes = [];
			this.#buttons.forEach(button => button.unbindEvent('click'));
			this.#buttons = [];
			this.#shareButton = null;
		}
		#destroySwitchers() {
			const switcherList = ui_switcher.Switcher.getList();
			this.#switchers.forEach(switcher => {
				main_core.Event.unbindAll(switcher.getNode());
				const index = switcherList.indexOf(switcher);
				if (index !== -1) {
					switcherList.splice(index, 1);
				}
			});
			this.#switchers.clear();
		}
		#destroyTagSelector() {
			if (this.#tagSelector === null) {
				return;
			}
			this.#tagSelector.focusZone?.deactivate();
			this.#tagSelector.unsubscribeAll();
			this.#tagSelector.getDialog()?.destroy();
			this.#tagSelector = null;
		}
	}

	const CATALOG_SHARE_DIALOG_WIDTH = 588;
	const CatalogShareDialogScreen = Object.freeze({
		Access: 'access',
		PublicLink: 'publicLink'
	});
	Object.freeze({
		Loading: CatalogShareViewState.Loading,
		Ready: CatalogShareViewState.Audience,
		Audience: CatalogShareViewState.Audience,
		MemberDraft: CatalogShareViewState.MemberDraft,
		SavingShare: CatalogShareViewState.SavingShare,
		RefreshingLink: CatalogShareViewState.RefreshingLink,
		LinkMissing: CatalogShareViewState.LinkMissing,
		GeneratingDefaultLink: CatalogShareViewState.GeneratingDefaultLink,
		LinkSettings: CatalogShareViewState.LinkSettings,
		ConfirmAnonymousLink: CatalogShareViewState.ConfirmAnonymousLink,
		ConfirmPortalLinkRevoke: CatalogShareViewState.ConfirmPortalLinkRevoke,
		SavingLink: CatalogShareViewState.SavingLink,
		Closed: CatalogShareViewState.Closed
	});
	class CatalogShareDialog {
		#application;
		#trigger;
		#screen;
		#api;
		#machine;
		#view;
		#dialog;
		#confirmationMessageBox = null;
		#confirmationCancel = null;
		#draft = null;
		#request = null;
		#saveRequest = null;
		#linkRequest = null;
		#shareReloadRequest = null;
		#linkReloadRequest = null;
		#applicationLinkCopyRequest = null;
		#copyText;
		#now;
		#shown = false;
		#destroyed = false;
		constructor(options) {
			this.#application = options.application;
			this.#trigger = options.trigger;
			this.#screen = options.screen === CatalogShareDialogScreen.PublicLink ? CatalogShareDialogScreen.PublicLink : CatalogShareDialogScreen.Access;
			this.#api = options.api ?? catalogShareApi;
			this.#copyText = options.copyText ?? this.#copyToClipboard;
			this.#now = options.now ?? (() => new Date());
			this.#machine = new CatalogShareStateMachine();
			this.#view = new CatalogShareDialogView({
				application: this.#application,
				selectorFactory: options.selectorFactory,
				now: this.#now,
				callbacks: {
					onRetryShare: this.#handleRetryShare,
					onRetryLink: this.#handleRetryLink,
					onSelectAudience: this.#handleSelectAudience,
					onSelectExternal: this.#handleSelectExternal,
					onSetMembers: this.#handleSetMembers,
					onSaveShare: this.#handleSaveShare,
					onCopyApplicationLink: this.#handleCopyApplicationLink,
					onSetLinkExpiryEnabled: this.#handleSetLinkExpiryEnabled,
					onSetLinkExpiry: this.#handleSetLinkExpiry,
					onSetLinkRequireB24Auth: this.#handleSetLinkRequireB24Auth,
					onSaveAndCopyLink: this.#handleSaveAndCopyLink,
					onRequestPortalLinkRevoke: this.#handleRequestPortalLinkRevoke,
					onCreateLink: this.#handleCreateLink
				}
			});
			const snapshot = this.#machine.getSnapshot();
			const rendering = this.#view.render(snapshot);
			this.#dialog = new ui_system_dialog.Dialog({
				title: this.#getTitle(),
				width: CATALOG_SHARE_DIALOG_WIDTH,
				content: rendering.content,
				leftButtons: rendering.leftButtons,
				rightButtons: rendering.rightButtons,
				hasOverlay: true,
				events: {
					onAfterHide: this.#handleAfterHide
				}
			});
			this.#syncCloseConfirmation(snapshot);
		}
		static show(options) {
			const dialog = new CatalogShareDialog(options);
			void dialog.show();
			return dialog;
		}
		show() {
			if (this.#destroyed) {
				return Promise.resolve();
			}
			if (!this.#shown) {
				this.#shown = true;
				this.#dialog?.show();
			}
			return this.refresh();
		}
		refresh() {
			if (this.#destroyed) {
				return Promise.resolve();
			}
			if (this.#request !== null) {
				return this.#request;
			}
			const status = this.#machine.getSnapshot().status;
			if (status !== CatalogShareViewState.Loading) {
				if (!this.#machine.beginLoading()) {
					return Promise.resolve();
				}
				this.#render();
			}
			const load = this.#isPublicLinkScreen() ? this.#loadPublicLink() : this.#loadAccess();
			const request = load.finally(() => {
				if (this.#request === request) {
					this.#request = null;
				}
			});
			this.#request = request;
			return request;
		}
		#loadAccess() {
			return Promise.all([this.#api.getShare(this.#application.id).then(share => ({
				value: share,
				errorCode: null
			}), error => ({
				value: null,
				errorCode: this.#getErrorCode(error)
			})), this.#api.getLink(this.#application.id).then(linkState => ({
				value: linkState,
				errorCode: null
			}), error => ({
				value: null,
				errorCode: this.#getErrorCode(error)
			}))]).then(([shareResult, linkResult]) => {
				if (this.#destroyed) {
					return;
				}
				this.#machine.settleLoading({
					share: shareResult.value,
					shareErrorCode: shareResult.errorCode,
					linkState: linkResult.value,
					linkErrorCode: linkResult.errorCode
				});
				this.#syncDraft();
				this.#render();
			});
		}
		#loadPublicLink() {
			return Promise.resolve(this.#api.getLink(this.#application.id)).then(linkState => ({
				value: linkState,
				errorCode: null
			}), error => ({
				value: null,
				errorCode: this.#getErrorCode(error)
			})).then(linkResult => {
				if (this.#destroyed) {
					return;
				}
				this.#machine.settlePublicLinkLoading(linkResult.value, linkResult.errorCode, this.#now());
				this.#render();
			});
		}
		#isPublicLinkScreen() {
			return this.#screen === CatalogShareDialogScreen.PublicLink;
		}
		#getTitle() {
			return main_core.Loc.getMessage(this.#isPublicLinkScreen() ? 'VIBECODECONNECTOR_CATALOG_SHARE_LINK_TITLE' : 'VIBECODECONNECTOR_CATALOG_ACCESS_TITLE');
		}
		getState() {
			return this.#machine.getSnapshot().status;
		}
		getDraft() {
			return this.#draft;
		}
		destroy() {
			this.#release(true);
		}
		#handleRetryShare = () => {
			if (this.#shareReloadRequest !== null || this.#destroyed || !this.#machine.beginShareReload()) {
				return;
			}
			this.#render();
			const request = this.#reloadShare();
			this.#shareReloadRequest = request;
			void request.finally(() => {
				if (this.#shareReloadRequest === request) {
					this.#shareReloadRequest = null;
				}
			});
			if (this.#machine.getSnapshot().linkErrorCode !== null) {
				this.#handleRetryLink();
			}
		};
		async #reloadShare() {
			try {
				const share = await this.#api.getShare(this.#application.id);
				if (this.#destroyed) {
					return;
				}
				this.#machine.completeShareReload(share);
			} catch (error) {
				if (this.#destroyed) {
					return;
				}
				this.#machine.failShareReload(this.#getErrorCode(error));
			}
			this.#syncDraft();
			this.#render();
		}
		#handleRetryLink = () => {
			if (this.#isPublicLinkScreen()) {
				void this.refresh();
				return;
			}
			if (this.#linkReloadRequest !== null || this.#destroyed || !this.#machine.beginLinkReload()) {
				return;
			}
			this.#render();
			const request = this.#reloadLink();
			this.#linkReloadRequest = request;
			void request.finally(() => {
				if (this.#linkReloadRequest === request) {
					this.#linkReloadRequest = null;
				}
			});
		};
		async #reloadLink() {
			try {
				const linkState = await this.#api.getLink(this.#application.id);
				if (this.#destroyed) {
					return;
				}
				this.#machine.completeLinkReload(linkState);
			} catch (error) {
				if (this.#destroyed) {
					return;
				}
				this.#machine.failLinkReload(this.#getErrorCode(error));
			}
			this.#syncDraft();
			this.#render();
			this.#showLinkRevokeConfirmation();
		}
		#handleSelectExternal = mode => {
			if (this.#machine.selectExternal(mode)) {
				this.#syncDraft();
				this.#render();
			}
		};
		#handleSelectAudience = audience => {
			if (this.#machine.selectAudience(audience)) {
				this.#syncDraft();
				this.#render();
				return;
			}
			this.#showLinkRevokeConfirmation();
		};
		#showLinkRevokeConfirmation() {
			const snapshot = this.#machine.getSnapshot();
			if (snapshot.pendingAudience !== null) {
				const {
					title,
					description
				} = this.#getPendingAudienceConfirmationTexts(snapshot);
				this.#showConfirmation({
					title,
					description,
					confirmText: snapshot.pendingAudienceAddsCompanyToChat ? main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_CONFIRM_APP_CHAT_BUTTON') : main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_CONFIRM_GLOBAL_BUTTON'),
					onConfirm: this.#handleConfirmLinkRevoke,
					onCancel: this.#handleCancelLinkRevoke
				});
			}
		}
		#getPendingAudienceConfirmationTexts(snapshot) {
			const addsCompanyToChat = snapshot.pendingAudienceAddsCompanyToChat;
			const revokesLink = snapshot.pendingAudienceRevokesLink;
			if (snapshot.pendingAudience === Audience.Portal) {
				return {
					title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_CONFIRM_PORTAL_TITLE'),
					description: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_CONFIRM_PORTAL_DESCRIPTION')
				};
			}
			if (snapshot.pendingAudience === Audience.Authenticated) {
				let description = main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_CONFIRM_AUTHENTICATED_DESCRIPTION');
				if (addsCompanyToChat) {
					description = revokesLink ? main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_CONFIRM_AUTHENTICATED_APP_CHAT_LINK_DESCRIPTION') : main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_CONFIRM_AUTHENTICATED_APP_CHAT_DESCRIPTION');
				}
				return {
					title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_CONFIRM_AUTHENTICATED_TITLE'),
					description
				};
			}
			let description = main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_CONFIRM_PUBLIC_DESCRIPTION');
			if (addsCompanyToChat) {
				description = revokesLink ? main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_CONFIRM_PUBLIC_APP_CHAT_LINK_DESCRIPTION') : main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_CONFIRM_PUBLIC_APP_CHAT_DESCRIPTION');
			}
			return {
				title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_CONFIRM_PUBLIC_TITLE'),
				description
			};
		}
		#handleConfirmLinkRevoke = () => {
			if (this.#machine.confirmLinkRevoke()) {
				this.#syncDraft();
				this.#render();
			}
		};
		#handleCancelLinkRevoke = () => {
			if (this.#machine.cancelLinkRevoke()) {
				this.#render();
			}
		};
		#handleSetMembers = (users, departments) => {
			if (!this.#machine.setMembers(users, departments)) {
				return;
			}
			this.#syncDraft();
			const snapshot = this.#machine.getSnapshot();
			this.#view.updateShareButton(snapshot);
			this.#syncCloseConfirmation(snapshot);
			if (snapshot.ownerOnlyConfirmationRequired) {
				this.#showConfirmation({
					title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_CONFIRM_OWNER_ONLY_TITLE'),
					description: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_CONFIRM_OWNER_ONLY_DESCRIPTION'),
					confirmText: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_CONFIRM_OWNER_ONLY_BUTTON'),
					onConfirm: this.#handleConfirmOwnerOnly,
					onCancel: this.#handleCancelOwnerOnly
				});
			}
		};
		#handleConfirmOwnerOnly = () => {
			if (this.#machine.confirmOwnerOnly()) {
				this.#syncDraft();
				this.#render();
			}
		};
		#handleCancelOwnerOnly = () => {
			if (this.#machine.cancelOwnerOnly()) {
				this.#render();
			}
		};
		#handleSaveShare = () => {
			if (this.#saveRequest !== null || this.#destroyed) {
				return;
			}
			const confirmation = this.#getSplitShareConfirmation();
			if (confirmation !== null) {
				this.#showConfirmation({
					...confirmation,
					onConfirm: () => this.#startShareSave(),
					onCancel: () => {}
				});
				return;
			}
			this.#startShareSave();
		};
		#getSplitShareConfirmation() {
			const snapshot = this.#machine.getSnapshot();
			const before = snapshot.share;
			const after = snapshot.draftShare;
			if (!before?.external || !after?.external) {
				return null;
			}
			const expandsExternal = externalAccessExpands(before.external.mode, after.external.mode);
			const addsCompanyToChat = audienceAddsCompanyToChat(after.audience, before.portalAutoAddEnabled) && !audienceAddsCompanyToChat(before.audience, before.portalAutoAddEnabled);
			if (!expandsExternal && !addsCompanyToChat) {
				return null;
			}
			const confirmation = {
				...(addsCompanyToChat ? this.#getPendingAudienceConfirmationTexts({
					...snapshot,
					pendingAudience: after.audience
				}) : {
					title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_ACCESS_TITLE'),
					description: ''
				}),
				confirmText: main_core.Loc.getMessage(addsCompanyToChat ? 'VIBECODECONNECTOR_CATALOG_SHARE_CONFIRM_APP_CHAT_BUTTON' : 'VIBECODECONNECTOR_CATALOG_SHARE_CONFIRM_GLOBAL_BUTTON')
			};
			if (!expandsExternal) {
				return confirmation;
			}
			const descriptions = [];
			if (addsCompanyToChat) {
				descriptions.push(confirmation.description);
			} else if (this.#portalAccessExpands(before, after)) {
				descriptions.push(main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_CONFIRM_PORTAL_CHANGE', {
					'#BEFORE#': main_core.Loc.getMessage(AUDIENCE_MESSAGES[before.audience]),
					'#AFTER#': main_core.Loc.getMessage(AUDIENCE_MESSAGES[after.audience])
				}));
			}
			if (before.external.mode === 'LEGACY') {
				descriptions.push(main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_CONFIRM_EXTERNAL_SET', {
					'#AFTER#': main_core.Loc.getMessage(EXTERNAL_MESSAGES[after.external.mode])
				}));
			} else {
				descriptions.push(main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_CONFIRM_EXTERNAL_CHANGE', {
					'#BEFORE#': main_core.Loc.getMessage(EXTERNAL_MESSAGES[before.external.mode]),
					'#AFTER#': main_core.Loc.getMessage(EXTERNAL_MESSAGES[after.external.mode])
				}));
			}
			return {
				...confirmation,
				description: descriptions.map(text => main_core.Text.encode(text)).join('<br><br>')
			};
		}
		#portalAccessExpands(before, after) {
			const audiences = [Audience.OwnerOnly, Audience.SpecificMembers, Audience.Portal];
			if (before.audience !== after.audience) {
				return audiences.indexOf(after.audience) > audiences.indexOf(before.audience);
			}
			return after.audience === Audience.SpecificMembers && (after.users.some(user => !before.users.some(({
				id
			}) => id === user.id)) || after.departments.some(department => !before.departments.some(({
				id
			}) => id === department.id)));
		}
		#startShareSave() {
			if (this.#saveRequest !== null || this.#destroyed) {
				return;
			}
			const request = this.#saveShare();
			this.#saveRequest = request;
			void request.finally(() => {
				if (this.#saveRequest === request) {
					this.#saveRequest = null;
				}
			});
		}
		#handleCopyApplicationLink = () => {
			if (this.#applicationLinkCopyRequest !== null || this.#destroyed) {
				return;
			}
			const viewUrl = this.#application.viewUrl?.trim();
			if (!viewUrl) {
				return;
			}
			let absoluteUrl = '';
			try {
				absoluteUrl = new URL(viewUrl, window.location.origin).toString();
			} catch {
				return;
			}
			const request = this.#copyApplicationLink(absoluteUrl);
			this.#applicationLinkCopyRequest = request;
			void request.finally(() => {
				if (this.#applicationLinkCopyRequest === request) {
					this.#applicationLinkCopyRequest = null;
				}
			});
		};
		async #copyApplicationLink(url) {
			let copied = false;
			try {
				copied = await this.#copyText(url);
			} catch {
				copied = false;
			}
			if (this.#destroyed) {
				return;
			}
			ui_notification.Center.notify({
				content: main_core.Loc.getMessage(copied ? 'VIBECODECONNECTOR_CATALOG_SHARE_LINK_COPIED' : 'VIBECODECONNECTOR_CATALOG_SHARE_LINK_COPY_ERROR'),
				position: ui_notification.Position.TOP_RIGHT,
				useAirDesign: true
			});
		}
		#handleSetLinkExpiry = expiresAt => {
			if (this.#machine.setLinkExpiry(expiresAt)) {
				this.#render();
			}
		};
		#handleSetLinkExpiryEnabled = expiryEnabled => {
			if (this.#machine.setLinkExpiryEnabled(expiryEnabled)) {
				this.#render();
			}
		};
		#handleSetLinkRequireB24Auth = requireB24Auth => {
			if (this.#machine.setLinkRequireB24Auth(requireB24Auth)) {
				this.#render();
			}
		};
		#handleSaveAndCopyLink = () => {
			if (this.#linkRequest !== null || this.#destroyed) {
				return;
			}
			const snapshot = this.#machine.getSnapshot();
			if (!snapshot.isLinkDraftDirty && snapshot.linkState?.link !== null) {
				this.#startCopyRequest(snapshot.linkState.link.url);
				return;
			}
			try {
				const payload = this.#machine.prepareLinkSave(this.#now());
				if (payload === null) {
					this.#showConfirmation({
						title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_CONFIRM_ANONYMOUS_TITLE'),
						description: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_CONFIRM_ANONYMOUS_DESCRIPTION'),
						confirmText: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_CONFIRM_ANONYMOUS_BUTTON'),
						onConfirm: this.#handleConfirmAnonymousLink,
						onCancel: this.#handleCancelAnonymousLink
					});
					return;
				}
				this.#render();
				this.#startLinkRequest(payload, true);
			} catch (error) {
				this.#machine.setLinkSettingsError(this.#getErrorCode(error));
				this.#render();
			}
		};
		#handleConfirmAnonymousLink = () => {
			if (this.#linkRequest !== null || this.#destroyed) {
				return;
			}
			try {
				const payload = this.#machine.confirmAnonymousLinkSave(this.#now());
				this.#render();
				this.#startLinkRequest(payload, true);
			} catch (error) {
				this.#machine.cancelAnonymousLinkSave();
				this.#machine.setLinkSettingsError(this.#getErrorCode(error));
				this.#render();
			}
		};
		#handleCancelAnonymousLink = () => {
			if (this.#machine.cancelAnonymousLinkSave()) {
				this.#render();
			}
		};
		#handleRequestPortalLinkRevoke = () => {
			if (this.#machine.requestPortalLinkRevoke()) {
				this.#showConfirmation({
					title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_CONFIRM_REVOKE_TITLE'),
					description: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_CONFIRM_REVOKE_DESCRIPTION'),
					confirmText: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_CONFIRM_REVOKE_BUTTON'),
					confirmStyle: ui_buttons.AirButtonStyle.FILLED_ALERT,
					onConfirm: this.#handleConfirmPortalLinkRevoke,
					onCancel: this.#handleCancelPortalLinkRevoke
				});
			}
		};
		#handleConfirmPortalLinkRevoke = () => {
			if (this.#linkRequest !== null || this.#destroyed) {
				return;
			}
			try {
				const payload = this.#machine.confirmPortalLinkRevoke();
				this.#render();
				this.#startLinkRequest(payload, false);
			} catch (error) {
				this.#machine.cancelPortalLinkRevoke();
				this.#machine.setLinkSettingsError(this.#getErrorCode(error));
				this.#render();
			}
		};
		#handleCancelPortalLinkRevoke = () => {
			if (this.#machine.cancelPortalLinkRevoke()) {
				this.#render();
			}
		};
		#showConfirmation(options) {
			if (this.#destroyed || this.#confirmationMessageBox !== null) {
				return;
			}
			let confirmationMessageBox = null;
			confirmationMessageBox = ui_dialogs_messagebox.MessageBox.create({
				useAirDesign: true,
				title: options.title,
				message: options.description,
				buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
				okCaption: options.confirmText,
				cancelCaption: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_CANCEL'),
				onOk: () => {
					if (confirmationMessageBox === null || !this.#settleConfirmation(confirmationMessageBox)) {
						return false;
					}
					options.onConfirm();
					return true;
				},
				onCancel: () => {
					if (confirmationMessageBox === null || !this.#settleConfirmation(confirmationMessageBox)) {
						return false;
					}
					options.onCancel();
					return true;
				},
				popupOptions: {
					closeByEsc: true,
					events: {
						onClose: () => {
							if (confirmationMessageBox !== null) {
								this.#handleConfirmationClose(confirmationMessageBox);
							}
						}
					}
				}
			});
			confirmationMessageBox.getOkButton().setStyle(options.confirmStyle ?? ui_buttons.AirButtonStyle.FILLED);
			confirmationMessageBox.getOkButton().getDataSet().testid = 'vibecode-catalog-share-confirm-accept';
			confirmationMessageBox.getCancelButton().getDataSet().testid = 'vibecode-catalog-share-confirm-cancel';
			this.#confirmationMessageBox = confirmationMessageBox;
			this.#confirmationCancel = options.onCancel;
			confirmationMessageBox.show();
		}
		#handleConfirmationClose(messageBox) {
			if (this.#confirmationMessageBox !== messageBox) {
				return;
			}
			const cancel = this.#confirmationCancel;
			this.#confirmationMessageBox = null;
			this.#confirmationCancel = null;
			cancel?.();
		}
		#settleConfirmation(messageBox) {
			if (this.#confirmationMessageBox !== messageBox) {
				return false;
			}
			this.#confirmationMessageBox = null;
			this.#confirmationCancel = null;
			return true;
		}
		#startLinkRequest(payload, copyAfterSave) {
			const request = this.#saveLink(payload, copyAfterSave);
			this.#linkRequest = request;
			void request.finally(() => {
				if (this.#linkRequest === request) {
					this.#linkRequest = null;
				}
			});
		}
		async #saveLink(payload, copyAfterSave) {
			try {
				const linkState = await this.#api.setLink(this.#application.id, payload);
				if (this.#destroyed) {
					return;
				}
				this.#machine.completeLinkSave(linkState);
				this.#syncDraft();
				if (copyAfterSave && linkState.link !== null) {
					let copied = false;
					try {
						copied = await this.#copyText(linkState.link.url);
					} catch {
						copied = false;
					}
					if (this.#destroyed) {
						return;
					}
					if (copied) {
						ui_notification.Center.notify({
							content: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_COPIED'),
							position: ui_notification.Position.TOP_RIGHT,
							useAirDesign: true
						});
					} else {
						this.#machine.setLinkSettingsError('COPY_FAILED');
					}
				}
				this.#render();
			} catch (error) {
				if (!this.#destroyed) {
					this.#machine.failSaving(this.#getErrorCode(error));
					this.#syncDraft();
					this.#render();
				}
			}
		}
		#handleCreateLink = () => {
			if (this.#linkRequest !== null || this.#destroyed) {
				return;
			}
			let payload = null;
			try {
				payload = this.#machine.beginDefaultLinkGeneration(this.#now());
			} catch {
				return;
			}
			this.#render();
			const request = this.#generateDefaultLink(payload);
			this.#linkRequest = request;
			void request.finally(() => {
				if (this.#linkRequest === request) {
					this.#linkRequest = null;
				}
			});
		};
		async #generateDefaultLink(payload) {
			try {
				const linkState = await this.#api.setLink(this.#application.id, payload);
				if (this.#destroyed) {
					return;
				}
				if (linkState.link === null) {
					throw new Error('LINK_GENERATION_FAILED');
				}
				this.#machine.completeDefaultLinkGeneration(linkState, this.#now());
				this.#syncDraft();
				this.#render();
			} catch (error) {
				if (!this.#destroyed) {
					this.#machine.failDefaultLinkGeneration(this.#getErrorCode(error));
					this.#render();
				}
			}
		}
		#startCopyRequest(url) {
			const request = this.#copyCanonicalLink(url);
			this.#linkRequest = request;
			void request.finally(() => {
				if (this.#linkRequest === request) {
					this.#linkRequest = null;
				}
			});
		}
		async #copyCanonicalLink(url) {
			let copied = false;
			try {
				copied = await this.#copyText(url);
			} catch {
				copied = false;
			}
			if (this.#destroyed) {
				return;
			}
			if (copied) {
				ui_notification.Center.notify({
					content: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_LINK_COPIED'),
					position: ui_notification.Position.TOP_RIGHT,
					useAirDesign: true
				});
			} else {
				this.#machine.setLinkSettingsError('COPY_FAILED');
			}
			this.#render();
		}
		async #saveShare() {
			let desiredShare = null;
			try {
				desiredShare = this.#machine.beginShareSave();
			} catch (error) {
				this.#machine.setEditableError(this.#getErrorCode(error));
				this.#render();
				return;
			}
			this.#render();
			try {
				const canonicalShare = await this.#api.setShare(this.#application.id, desiredShare);
				if (this.#destroyed) {
					return;
				}
				this.#machine.completeShareSave(canonicalShare);
				this.#syncDraft();
				this.#render();
				const canonicalLinkState = await this.#api.getLink(this.#application.id);
				if (this.#destroyed) {
					return;
				}
				this.#machine.completeLinkRefresh(canonicalLinkState);
				this.#syncDraft();
				this.#render();
				ui_notification.Center.notify({
					content: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SHARE_SAVED'),
					position: ui_notification.Position.TOP_RIGHT,
					useAirDesign: true
				});
			} catch (error) {
				if (!this.#destroyed) {
					this.#machine.failSaving(this.#getErrorCode(error));
					this.#syncDraft();
					this.#render();
				}
			}
		}
		#syncDraft() {
			const snapshot = this.#machine.getSnapshot();
			if (snapshot.draftShare === null || snapshot.linkState === null) {
				return;
			}
			this.#draft = {
				share: snapshot.draftShare,
				linkState: snapshot.linkState
			};
		}
		#render() {
			if (this.#dialog === null) {
				return;
			}
			const snapshot = this.#machine.getSnapshot();
			const rendering = this.#view.render(snapshot);
			this.#dialog.setTitle(this.#getTitle());
			this.#dialog.setContent(rendering.content);
			this.#dialog.setLeftButtons(rendering.leftButtons);
			this.#dialog.setRightButtons(rendering.rightButtons);
			this.#syncCloseConfirmation(snapshot);
		}
		#syncCloseConfirmation(snapshot) {
			this.#dialog?.setCloseConfirmation(this.#view.isShareSaveAvailable(snapshot) ? {} : null);
		}
		#getErrorCode(error) {
			return error instanceof Error && error.message !== '' ? error.message : 'UNKNOWN_ERROR';
		}
		#copyToClipboard = async text => {
			if (navigator.clipboard && window.isSecureContext) {
				await navigator.clipboard.writeText(text);
				return true;
			}
			return BX.clipboard?.copy(text) === true;
		};
		#handleAfterHide = () => {
			this.#release(false);
		};
		#release(hide) {
			if (this.#destroyed) {
				return;
			}
			this.#destroyed = true;
			const confirmationMessageBox = this.#confirmationMessageBox;
			this.#confirmationMessageBox = null;
			this.#confirmationCancel = null;
			confirmationMessageBox?.close();
			this.#machine.close();
			this.#request = null;
			this.#saveRequest = null;
			this.#linkRequest = null;
			this.#shareReloadRequest = null;
			this.#linkReloadRequest = null;
			this.#applicationLinkCopyRequest = null;
			this.#view.destroy();
			const dialog = this.#dialog;
			this.#dialog = null;
			dialog?.unsubscribeAll();
			if (hide) {
				dialog?.hide();
			}
			this.#trigger.focus({
				preventScroll: true
			});
		}
	}

	class CatalogPopupItemShareAction {
		#item;
		constructor(item) {
			this.#item = item;
		}
		canBeShared() {
			return this.#item.kind === 'application' && this.#item.canShare === true;
		}
		getMenuItem(trigger) {
			if (!this.canBeShared()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_MENU_ACCESS'),
				dataset: {
					testid: 'vibecode-catalog-share-menu'
				},
				onClick: () => this.#openDialog(trigger, CatalogShareDialogScreen.Access)
			};
		}
		getPublicLinkMenuItem(trigger) {
			if (!this.canBeShared()) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_MENU_PUBLIC_LINK'),
				dataset: {
					testid: 'vibecode-catalog-public-link-menu'
				},
				onClick: () => this.#openDialog(trigger, CatalogShareDialogScreen.PublicLink)
			};
		}
		#openDialog(trigger, screen) {
			CatalogShareDialog.show({
				application: {
					id: this.#item.id,
					title: this.#item.title,
					iconUrl: this.#item.iconUrl,
					color: this.#item.color,
					viewUrl: this.#item.viewUrl
				},
				trigger,
				screen
			});
		}
	}

	class CatalogPopupItemReaction {
		#item;
		#onSelect;
		#button = null;
		constructor(item, onSelect) {
			this.#item = item;
			this.#onSelect = onSelect;
		}
		render() {
			if (!this.#button) {
				this.#button = new ui_buttons.Button({
					size: ui_buttons.ButtonSize.EXTRA_SMALL,
					useAirDesign: true,
					style: ui_buttons.AirButtonStyle.PLAIN,
					props: {
						type: 'button'
					},
					dataset: {
						testid: 'vibecode-catalog-item-reaction'
					}
				});
				const node = this.#button.render();
				main_core.Dom.addClass(node, 'vibecode-catalog__reaction');
				main_core.Event.bind(node, 'click', this.#onClick);
				main_core.Event.bind(node, 'keydown', this.#onKeyDown);
				this.update();
			}
			return this.#button.getContainer();
		}
		update() {
			if (!this.#button) {
				return;
			}
			const node = this.#button.getContainer();
			this.#button.setIcon(this.#item.isReacted ? ui_iconSet_api_core.Solid.HEART : ui_iconSet_api_core.Outline.HEART);
			this.#button.setText(this.#item.reactionCount > 0 ? String(this.#item.reactionCount) : '');
			main_core.Dom.attr(node, 'aria-label', main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_REACTION_LABEL'));
			main_core.Dom.attr(node, 'aria-pressed', String(this.#item.isReacted));
			main_core.Dom.attr(node, 'aria-disabled', String(this.#item.reactionPending === true));
			main_core.Dom.attr(node, 'aria-busy', String(this.#item.reactionPending === true));
			main_core.Dom.toggleClass(node, '--selected', this.#item.isReacted);
		}
		#onClick = event => {
			event.preventDefault();
			event.stopPropagation();
			if (this.#item.reactionPending !== true) {
				this.#onSelect(!this.#item.isReacted);
			}
		};
		#onKeyDown = event => {
			event.stopPropagation();
		};
		destroy() {
			if (this.#button) {
				const node = this.#button.getContainer();
				main_core.Event.unbind(node, 'click', this.#onClick);
				main_core.Event.unbind(node, 'keydown', this.#onKeyDown);
				main_core.Dom.remove(node);
				this.#button = null;
			}
		}
	}

	const KIND_APPLICATION = 'application';
	const RECORD_OPEN_ACTION = 'vibecodeconnector.Catalog.recordOpen';
	const OPEN_CHAT_ACTION = 'vibecodeconnector.Catalog.openChat';
	/**
	 * A card of a catalog item. It draws the item it was given and redraws it in place on update():
	 * the card node, its buttons and the focus inside them survive any change of the item fields.
	 */
	class CatalogPopupItem {
		#item;
		#reaction = null;
		#favoriteButton;
		#pinAction;
		#hideAction;
		#createChatAction;
		#deleteAction;
		#renameAction;
		#shareAction;
		#callbacks;
		#showHiddenBadge;
		#node = null;
		#iconNode = null;
		#titleRowNode = null;
		#subtitleNode = null;
		#metaNode = null;
		#authorNode = null;
		#metricsNode = null;
		#usageNode = null;
		#counterNode = null;
		#actionsNode = null;
		#actionButtonNode = null;
		#actionMenu = null;
		#clickOpensChat;
		#chatOpening = false;
		#scrollBody = null;
		#scrollShelf = null;
		#headPopupAdjustBound = false;
		constructor(item, tab = null, callbacks = {}) {
			this.#item = item;
			this.#callbacks = callbacks;
			if (callbacks.onReaction) {
				this.#reaction = new CatalogPopupItemReaction(item, callbacks.onReaction);
			}
			this.#clickOpensChat = !this.#isApplication() && isItemClickOpensChatEnabled();
			this.#showHiddenBadge = callbacks.showHiddenBadge === true;
			this.#favoriteButton = new CatalogPopupItemFavoriteButton(item, tab, {
				onToggle: callbacks.onFavoriteToggle
			});
			this.#pinAction = new CatalogPopupItemPinAction(item, {
				onToggle: callbacks.onPinToggle
			});
			this.#hideAction = new CatalogPopupItemHideAction(item, tab, {
				onItemActionPending: callbacks.onItemActionPending,
				onItemActionCommitted: callbacks.onItemActionCommitted,
				onItemActionError: callbacks.onItemActionError
			});
			this.#createChatAction = new CatalogPopupItemCreateChatAction(item, {
				onChatOpen: callbacks.onChatOpen,
				onItemChanged: callbacks.onItemChanged
			});
			this.#deleteAction = new CatalogPopupItemDeleteAction(item, {
				onDeleted: callbacks.onDeleted,
				onReloadRequested: callbacks.onReloadRequested
			});
			this.#renameAction = new CatalogPopupItemRenameAction(item, tab, {
				onRenamed: callbacks.onRenamed
			});
			this.#shareAction = new CatalogPopupItemShareAction(item);
		}
		render() {
			if (this.#node) {
				return this.#node;
			}
			this.#iconNode = this.#renderItemIcon();
			this.#titleRowNode = this.#renderTitleRow();
			this.#authorNode = this.#renderAuthor();
			this.#metricsNode = main_core.Tag.render`
			<div class="vibecode-catalog__item-metrics">${this.#reaction ? this.#reaction.render() : ''}</div>
		`;
			this.#metaNode = main_core.Tag.render`
			<div class="vibecode-catalog__item-meta">${this.#authorNode}${this.#metricsNode}</div>
		`;
			this.#actionsNode = main_core.Tag.render`<div class="vibecode-catalog__item-actions"></div>`;
			this.#actionButtonNode = this.#renderActionButton();
			this.#node = main_core.Tag.render`
			<li class="vibecode-catalog__item" data-id="${this.#item.id}" data-testid="vibecode-catalog-item">
				${this.#iconNode}
				<div class="vibecode-catalog__item-content">
					${this.#titleRowNode}
					${this.#metaNode}
				</div>
				${this.#favoriteButton.render()}
				${this.#actionsNode}
			</li>
		`;
			this.#bindLink(this.#node);
			this.#sync();
			return this.#node;
		}

		/**
		 * Redraws the fields of the item without rebuilding the card.
		 */
		update() {
			if (!this.#node) {
				return;
			}
			this.#iconNode = this.#syncNode(this.#iconNode, this.#renderItemIcon());
			this.#titleRowNode = this.#syncNode(this.#titleRowNode, this.#renderTitleRow());
			this.#authorNode = this.#syncNode(this.#authorNode, this.#renderAuthor());
			this.#sync();
			this.#reaction?.update();
			this.#favoriteButton.update();
		}
		#isHiddenBadgeShown() {
			return this.#showHiddenBadge && this.#item.isHidden === true;
		}
		#sync() {
			const isClickable = this.#hasOpenTarget();
			main_core.Dom.toggleClass(this.#node, 'vibecode-catalog__item--clickable', isClickable);
			main_core.Dom.toggleClass(this.#node, 'vibecode-catalog__item--pinned', this.#item.isPinned === true);
			main_core.Dom.toggleClass(this.#node, 'vibecode-catalog__item--hidden', this.#isHiddenBadgeShown());
			if (isClickable) {
				this.#node.tabIndex = 0;
				this.#node.setAttribute('role', 'link');
			} else {
				this.#node.removeAttribute('tabindex');
				this.#node.removeAttribute('role');
			}

			// the list toggles the "more" button and the reader expands the text, so the text tells a change
			const subtitle = this.#renderSubtitle();
			if ((this.#subtitleNode?.textContent ?? null) !== (subtitle?.textContent ?? null)) {
				this.#subtitleNode = this.#syncNode(this.#subtitleNode, subtitle, this.#metaNode);
			}
			if (this.#reaction) {
				this.#usageNode = this.#syncNode(this.#usageNode, this.#renderUsage(), this.#reaction.render());
			} else {
				this.#counterNode = this.#syncNode(this.#counterNode, this.#renderCounter(), null, this.#metricsNode);
			}
			const hasMenu = this.#getActionMenuItems(this.#actionButtonNode).length > 0;
			if (hasMenu && this.#actionButtonNode.parentNode !== this.#actionsNode) {
				main_core.Dom.append(this.#actionButtonNode, this.#actionsNode);
			} else if (!hasMenu) {
				main_core.Dom.remove(this.#actionButtonNode);
			}
		}

		/**
		 * Puts the fresh node of a part where the previous one was, before the anchor or at the end
		 * of the parent; an unchanged part keeps its node, a part that is gone leaves no node behind.
		 */
		#syncNode(current, next, before = null, parent = null) {
			if (current && next && current.isEqualNode(next)) {
				return current;
			}
			if (current && next) {
				main_core.Dom.replace(current, next);
			} else if (current) {
				main_core.Dom.remove(current);
			} else if (next && before) {
				main_core.Dom.insertBefore(next, before);
			} else if (next && parent) {
				main_core.Dom.append(next, parent);
			}
			return next;
		}
		#renderAuthor() {
			const authorText = this.#item.isMine === true ? main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_ITEM_AUTHOR_YOU') : this.#item.ownerName ?? main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_ITEM_AUTHOR_UNKNOWN');
			const authorNode = ui_system_typography.Text.render(authorText, {
				tag: 'p',
				size: 'xs',
				className: 'vibecode-catalog__item-author'
			});
			authorNode.dataset.testid = 'vibecode-catalog-item-author';
			authorNode.title = authorText;
			return authorNode;
		}
		#renderTitleRow() {
			const row = main_core.Tag.render`<div class="vibecode-catalog__item-title-row"></div>`;
			for (const node of [this.#renderTitle(), this.#renderPinnedMark(), this.#isHiddenBadgeShown() ? this.#renderHiddenBadge() : null, this.#renderNewBadge()]) {
				if (node) {
					main_core.Dom.append(node, row);
				}
			}
			return row;
		}
		#renderTitle() {
			const titleNode = ui_system_typography.Headline.render(this.#item.title, {
				tag: 'h4',
				size: 'xs',
				className: 'vibecode-catalog__item-title'
			});
			titleNode.dataset.testid = 'vibecode-catalog-item-title';
			titleNode.title = this.#item.title;
			return titleNode;
		}
		#renderPinnedMark() {
			if (this.#item.isPinned !== true) {
				return null;
			}
			return main_core.Tag.render`
			<span
				class="vibecode-catalog__item-pinned-mark"
				data-testid="vibecode-catalog-item-pinned-mark"
				role="img"
				title="${main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_BADGE_PINNED')}"
				aria-label="${main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_BADGE_PINNED')}"
			>${renderIcon('s-pin', 14)}</span>
		`;
		}
		#renderHiddenBadge() {
			return main_core.Tag.render`
			<span class="vibecode-catalog__item-badge ui-text --2xs" data-testid="vibecode-catalog-item-hidden-badge">
				${main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_BADGE_HIDDEN')}
			</span>
		`;
		}
		#renderNewBadge() {
			if (this.#item.isNew !== true || this.#callbacks.showNewBadge === false) {
				return null;
			}
			return main_core.Tag.render`
			<span class="vibecode-catalog__item-badge vibecode-catalog__item-badge--new ui-text --2xs" data-testid="vibecode-catalog-item-new-badge">
				${main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_BADGE_NEW')}
			</span>
		`;
		}
		#renderSubtitle() {
			if (this.#item.description === null || this.#item.description === '') {
				return null;
			}

			// the list marks the description clamped when the text overflows, then the button shows
			const moreText = main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_ITEM_DESCRIPTION_MORE');
			const moreButton = ui_system_typography.Text.render(moreText, {
				tag: 'button',
				size: 'xs',
				className: 'vibecode-catalog__item-more'
			});
			moreButton.setAttribute('type', 'button');
			moreButton.dataset.testid = 'vibecode-catalog-item-description-more';
			const subtitle = ui_system_typography.Text.render(this.#item.description, {
				tag: 'p',
				size: 'xs',
				className: 'vibecode-catalog__item-subtitle'
			});
			const node = main_core.Tag.render`
			<div class="vibecode-catalog__item-description">
				${subtitle}
				${moreButton}
			</div>
		`;
			// the fade under the button is as wide as its text
			main_core.Dom.style(node, '--vibecode-catalog-item-more-chars', String(moreText.length));
			main_core.Event.bind(moreButton, 'click', event => {
				event.stopPropagation();
				const hadFocus = document.activeElement === moreButton;
				main_core.Dom.removeClass(node, 'vibecode-catalog__item-description--clamped');
				main_core.Dom.addClass(node, 'vibecode-catalog__item-description--expanded');
				if (hadFocus && this.#node?.tabIndex === 0) {
					this.#node.focus();
				}
			});
			return node;
		}
		#renderCounter() {
			return this.#item.counter !== null && this.#item.counter > 0 ? renderItemCounter(this.#item.counter) : null;
		}
		#renderUsage() {
			if (this.#item.usageCount <= 0) {
				return null;
			}
			const label = main_core.Loc.getMessagePlural('VIBECODECONNECTOR_CATALOG_USAGE', this.#item.usageCount, {
				'#COUNT#': this.#item.usageCount
			});
			return main_core.Tag.render`
			<span class="vibecode-catalog__item-usage ui-text --2xs" aria-label="${label}" title="${label}">
				${renderIcon('person', 14)}
				<span>${this.#item.usageCount}</span>
			</span>
		`;
		}
		destroy() {
			this.#reaction?.destroy();
			this.#createChatAction.destroy();
			this.#destroyMenu();
			if (this.#actionButtonNode) {
				main_core.Event.unbindAll(this.#actionButtonNode);
			}
			if (this.#node) {
				main_core.Event.unbindAll(this.#node);
				this.#node.querySelectorAll('*').forEach(node => main_core.Event.unbindAll(node));
				main_core.Dom.remove(this.#node);
			}
			this.#node = null;
		}
		#destroyMenu() {
			this.#unbindMenuFollowScroll();
			this.#unbindHeadPopupAdjust();
			this.#actionMenu?.destroy();
			this.#actionMenu = null;
		}
		#hasOpenTarget() {
			if (this.#clickOpensChat && this.#hasAppChat()) {
				return true;
			}
			return vibecodeconnector_openApp.hasCatalogAppOpenTarget(this.#item.id, this.#item.viewUrl, this.#isApplication(), this.#item.externalId);
		}
		#isApplication() {
			return this.#item.kind === KIND_APPLICATION;
		}
		#hasAppChat() {
			return main_core.Type.isNumber(this.#item.appChatId) && this.#item.appChatId > 0;
		}
		#recordOpen() {
			main_core.ajax.runAction(RECORD_OPEN_ACTION, {
				data: {
					catalogItemId: this.#item.id
				}
			}).catch(console.error);
		}
		#openTarget() {
			if (this.#clickOpensChat && this.#hasAppChat()) {
				this.#openAppChat();
				return;
			}
			this.#recordOpen();
			vibecodeconnector_openApp.openCatalogApp(this.#buildOpenAppTarget(), vibecodeconnector_openApp.openUrl, this.#callbacks.analyticsSource);
		}
		#openAppChat() {
			if (this.#chatOpening) {
				return;
			}
			if (this.#item.appChatAccessible !== true) {
				const launch = vibecodeconnector_catalogAnalytics.startCatalogLaunch(this.#item.id, this.#callbacks.analyticsSource, 'chat_open');
				vibecodeconnector_catalogAnalytics.finishCatalogLaunch(launch, 'error');
				this.#notify('VIBECODECONNECTOR_CATALOG_APP_CHAT_UNAVAILABLE');
				return;
			}
			this.#chatOpening = true;
			void openCatalogChat(this.#item.appChatId, this.#item.id, this.#callbacks.analyticsSource).then(opened => {
				if (!opened) {
					this.#notify('VIBECODECONNECTOR_CATALOG_APP_CHAT_UNAVAILABLE');
					return;
				}
				this.#callbacks.onChatOpen?.();
			}).finally(() => {
				this.#chatOpening = false;
			});
		}
		#notify(messageId) {
			ui_notification.Center.notify({
				content: main_core.Loc.getMessage(messageId)
			});
		}
		#buildOpenAppTarget() {
			return {
				id: this.#item.id,
				title: this.#item.title,
				viewUrl: this.#item.viewUrl,
				externalId: this.#item.externalId,
				canOpenInIframe: this.#isApplication() && main_core.Type.isFunction(BX.SidePanel?.Instance?.open) && main_core.Type.isFunction(BX.SidePanel?.Instance?.getSlider),
				ownerId: this.#item.ownerId,
				ownerName: this.#item.ownerName,
				isMine: this.#item.isMine === true,
				iconUrl: this.#item.iconUrl,
				color: this.#item.color
			};
		}
		#getAppChatMenuItem() {
			if (this.#clickOpensChat || !this.#hasAppChat() || this.#item.appChatAccessible !== true) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_MENU_OPEN_APP_CHAT'),
				onClick: () => {
					void this.#openAppChatThroughEndpoint();
				}
			};
		}
		async #openAppChatThroughEndpoint() {
			if (this.#chatOpening) {
				return;
			}
			this.#chatOpening = true;
			try {
				const response = await main_core.ajax.runAction(OPEN_CHAT_ACTION, {
					data: {
						catalogItemId: this.#item.id
					}
				});
				const chatId = main_core.Text.toInteger(response?.data?.chatId);
				if (response?.data?.ok !== true || chatId <= 0) {
					this.#notify('VIBECODECONNECTOR_CATALOG_APP_CHAT_UNAVAILABLE');
					return;
				}
				this.#callbacks.onItemChanged?.({
					appChatId: chatId
				});
				const opened = await openCatalogChat(chatId, this.#item.id, this.#callbacks.analyticsSource);
				if (!opened) {
					this.#notify('VIBECODECONNECTOR_CATALOG_APP_CHAT_UNAVAILABLE');
					return;
				}
				this.#callbacks.onChatOpen?.();
			} catch (error) {
				this.#notify('VIBECODECONNECTOR_CATALOG_APP_CHAT_UNAVAILABLE');
				console.error('[vibecodeconnector.catalog] failed to open the app chat', this.#item.id, error);
			} finally {
				this.#chatOpening = false;
			}
		}
		#getEditInVibeMenuItem() {
			if (this.#item.editUrl === null || this.#item.isMine !== true) {
				return null;
			}
			return {
				title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_MENU_EDIT_IN_VIBE'),
				onClick: () => vibecodeconnector_openPlatform.openPlatformUrl(this.#item.editUrl)
			};
		}
		#getActionMenuItems(trigger) {
			const items = [];
			const orderedMenuItems = [this.#pinAction.getMenuItem(), this.#favoriteButton.getMenuItem(), this.#renameAction.getMenuItem(), this.#shareAction.getMenuItem(trigger), this.#shareAction.getPublicLinkMenuItem(trigger), this.#getEditInVibeMenuItem(), this.#getAppChatMenuItem(), this.#createChatAction.getMenuItem(), this.#hideAction.getMenuItem(), this.#deleteAction.getMenuItem()];
			for (const menuItem of orderedMenuItems) {
				if (menuItem) {
					items.push(menuItem);
				}
			}
			return items;
		}

		// the button is shown while the item has at least one menu command, see #sync()
		#renderActionButton() {
			const actionButtonNode = main_core.Tag.render`
			<button
				class="vibecode-catalog__item-action-button"
				type="button"
				aria-label="${main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_ACTIONS_LABEL')}"
				data-testid="vibecode-catalog-item-action-btn"
			>
				${renderIcon('dots', 24)}
			</button>
		`;
			main_core.Event.bind(actionButtonNode, 'click', event => {
				event.preventDefault();
				event.stopPropagation();
				this.#destroyMenu();
				const currentMenuItems = this.#getActionMenuItems(actionButtonNode);
				this.#actionMenu = new ui_system_menu.Menu({
					items: currentMenuItems,
					events: {
						onShow: () => {
							const menuButtons = this.#actionMenu?.getPopup()?.getPopupContainer()?.querySelectorAll('.ui-popup-menu-item-action') ?? [];
							currentMenuItems.forEach((item, index) => {
								if (menuButtons[index] && item.dataset) {
									Object.assign(menuButtons[index].dataset, item.dataset);
								}
							});
							this.#bindMenuFollowScroll();
							this.#bindHeadPopupAdjust();
						},
						onClose: () => {
							this.#unbindMenuFollowScroll();
							this.#unbindHeadPopupAdjust();
						}
					}
				});
				this.#actionMenu.show(actionButtonNode);
			});
			return actionButtonNode;
		}
		#followScrollHandler = () => {
			const popup = this.#actionMenu?.getPopup();
			if (!popup || !this.#node) {
				return;
			}
			const body = this.#node.closest('.vibecode-catalog__body');
			if (!body) {
				return;
			}
			const itemRect = this.#node.getBoundingClientRect();
			const bodyRect = body.getBoundingClientRect();
			const shelfRect = this.#scrollShelf?.getBoundingClientRect();
			if (itemRect.bottom <= bodyRect.top || itemRect.top >= bodyRect.bottom - this.#node.offsetHeight || shelfRect && (itemRect.right <= shelfRect.left || itemRect.left >= shelfRect.right)) {
				this.#actionMenu.close();
				return;
			}
			popup.adjustPosition();
		};
		#bindMenuFollowScroll() {
			const body = this.#node?.closest('.vibecode-catalog__body');
			if (!body) {
				return;
			}
			this.#unbindMenuFollowScroll();
			this.#scrollBody = body;
			main_core.Event.bind(body, 'scroll', this.#followScrollHandler, {
				passive: true
			});
			this.#scrollShelf = this.#node?.closest('.vibecode-catalog__shelf-list');
			if (this.#scrollShelf) {
				main_core.Event.bind(this.#scrollShelf, 'scroll', this.#followScrollHandler, {
					passive: true
				});
			}
		}
		#unbindMenuFollowScroll() {
			if (this.#scrollShelf) {
				main_core.Event.unbind(this.#scrollShelf, 'scroll', this.#followScrollHandler);
				this.#scrollShelf = null;
			}
			if (this.#scrollBody) {
				main_core.Event.unbind(this.#scrollBody, 'scroll', this.#followScrollHandler);
				this.#scrollBody = null;
			}
		}
		#headPopupAdjustHandler = event => {
			const headContainer = this.#node?.closest('.popup-window');
			if (!headContainer) {
				return;
			}
			const adjustingPopup = event.getTarget();
			if (adjustingPopup?.getPopupContainer?.() === headContainer) {
				this.#actionMenu?.close();
			}
		};
		#bindHeadPopupAdjust() {
			if (!this.#headPopupAdjustBound) {
				main_core_events.EventEmitter.subscribe('BX.Main.Popup:onBeforeAdjustPosition', this.#headPopupAdjustHandler);
				this.#headPopupAdjustBound = true;
			}
		}
		#unbindHeadPopupAdjust() {
			if (this.#headPopupAdjustBound) {
				main_core_events.EventEmitter.unsubscribe('BX.Main.Popup:onBeforeAdjustPosition', this.#headPopupAdjustHandler);
				this.#headPopupAdjustBound = false;
			}
		}
		#renderItemIcon() {
			const iconNode = this.#item.iconUrl === null ? renderIcon('apps', 45) : main_core.Tag.render`<img class="vibecode-catalog__item-icon-img" src="${this.#item.iconUrl}" alt="" />`;
			const colorStyle = this.#item.color === null ? '' : `--vibecode-catalog-item-icon-background: ${this.#item.color};`;
			return main_core.Tag.render`
			<span
				class="vibecode-catalog__item-icon"
				aria-hidden="true"
				style="${colorStyle}"
			>${iconNode}</span>
		`;
		}

		// the link role and the tab stop follow the item, see #sync()
		#bindLink(itemNode) {
			main_core.Event.bind(itemNode, 'click', () => {
				if (this.#hasOpenTarget()) {
					this.#openTarget();
				}
			});
			main_core.Event.bind(itemNode, 'keydown', event => {
				if (event.target === itemNode && (event.key === 'Enter' || event.key === ' ') && this.#hasOpenTarget()) {
					event.preventDefault();
					this.#openTarget();
				}
			});
		}
	}

	const TITLE_KEYS = {
		department: 'VIBECODECONNECTOR_CATALOG_SHELF_DEPARTMENT',
		new: 'VIBECODECONNECTOR_CATALOG_SHELF_NEW',
		popular: 'VIBECODECONNECTOR_CATALOG_SHELF_POPULAR'
	};
	class CatalogPopupShelf {
		#options;
		#node = null;
		#previous = null;
		#next = null;
		#observer = null;
		#frame = null;
		#state = {
			loading: false,
			hasMore: false,
			failed: false
		};
		constructor(options) {
			this.#options = options;
		}
		render() {
			if (this.#node) {
				return this.#node;
			}
			const title = main_core.Loc.getMessage(TITLE_KEYS[this.#options.key]);
			const heading = ui_system_typography.Headline.render(title, {
				tag: 'h4',
				size: 'xs',
				className: 'vibecode-catalog__shelf-title'
			});
			const list = this.#options.list;
			main_core.Dom.addClass(list, 'vibecode-catalog__shelf-list');
			main_core.Dom.attr(list, 'tabindex', '0');
			main_core.Dom.attr(list, 'aria-label', title);
			main_core.Dom.attr(list, 'data-testid', `vibecode-catalog-shelf-${this.#options.key}`);
			this.#previous = this.#createButton(-1);
			this.#next = this.#createButton(1);
			this.#node = main_core.Tag.render`
			<section class="vibecode-catalog__group vibecode-catalog__shelf"
				data-testid="vibecode-catalog-group-${this.#options.key}">
				<div class="vibecode-catalog__shelf-header">
					${heading}
					<div class="vibecode-catalog__shelf-navigation">
						${this.#previous.render()}${this.#next.render()}
					</div>
				</div>
				${list}
				${this.#options.status}
			</section>
		`;
			main_core.Event.bind(list, 'scroll', this.#onScroll, {
				passive: true
			});
			main_core.Event.bind(list, 'keydown', this.#onKeyDown);
			main_core.Event.bind(list, 'focusin', this.#onFocus);
			this.#observer = new ResizeObserver(this.#syncControls);
			this.#observer.observe(list);
			this.#frame = requestAnimationFrame(() => {
				this.#frame = null;
				list.scrollLeft = this.#options.offset;
				this.#syncControls();
			});
			return this.#node;
		}
		#createButton(direction) {
			return new ui_buttons.Button({
				size: ui_buttons.ButtonSize.EXTRA_SMALL,
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.PLAIN,
				icon: direction < 0 ? ui_iconSet_api_core.Outline.CHEVRON_LEFT_M : ui_iconSet_api_core.Outline.CHEVRON_RIGHT_M,
				props: {
					type: 'button',
					'aria-label': main_core.Loc.getMessage(direction < 0 ? 'VIBECODECONNECTOR_CATALOG_SHELF_PREVIOUS' : 'VIBECODECONNECTOR_CATALOG_SHELF_NEXT')
				},
				dataset: {
					testid: `vibecode-catalog-shelf-${direction < 0 ? 'previous' : 'next'}`
				},
				onclick: () => this.#move(direction)
			});
		}
		update(state) {
			this.#state = state;
			this.#next?.setWaiting(state.loading);
			this.#syncControls();
		}
		getOffset() {
			return this.#options.list.scrollLeft;
		}
		#move(direction) {
			const list = this.#options.list;
			list.scrollLeft += direction * list.clientWidth;
			this.#onScroll();
		}
		#onScroll = () => {
			this.#syncControls();
			const list = this.#options.list;
			const remaining = list.scrollWidth - list.clientWidth - list.scrollLeft;
			if (this.#state.hasMore && !this.#state.loading && !this.#state.failed && remaining <= list.clientWidth) {
				this.#options.onLoadMore();
			}
		};
		#syncControls = () => {
			const list = this.#options.list;
			this.#previous?.setDisabled(list.scrollLeft <= 0);
			this.#next?.setDisabled(list.scrollLeft + list.clientWidth >= list.scrollWidth - 1 && !this.#state.hasMore);
		};
		#onKeyDown = event => {
			if (event.target !== this.#options.list) {
				return;
			}
			if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
				event.preventDefault();
				event.stopPropagation();
				if (event.key === 'Home' || event.key === 'End') {
					this.#options.list.scrollLeft = event.key === 'Home' ? 0 : this.#options.list.scrollWidth;
					this.#onScroll();
				} else {
					this.#move(event.key === 'ArrowLeft' ? -1 : 1);
				}
			}
		};
		#onFocus = event => {
			const target = event.target;
			if (!(target instanceof HTMLElement) || target === this.#options.list) {
				return;
			}
			const card = target.closest('.vibecode-catalog__item') ?? target;
			const list = this.#options.list;
			const viewport = list.getBoundingClientRect();
			const bounds = card.getBoundingClientRect();
			const scale = viewport.width / list.offsetWidth || 1;
			if (bounds.left < viewport.left) {
				list.scrollLeft += (bounds.left - viewport.left) / scale;
			} else if (bounds.right > viewport.right) {
				list.scrollLeft += (bounds.right - viewport.right) / scale;
			}
			this.#onScroll();
		};
		destroy() {
			if (this.#frame !== null) {
				cancelAnimationFrame(this.#frame);
			}
			this.#observer?.disconnect();
			main_core.Event.unbind(this.#options.list, 'scroll', this.#onScroll);
			main_core.Event.unbind(this.#options.list, 'keydown', this.#onKeyDown);
			main_core.Event.unbind(this.#options.list, 'focusin', this.#onFocus);
			main_core.Dom.remove(this.#node);
			this.#node = null;
		}
	}

	class CatalogPopupShelfItem {
		#item;
		constructor(item, tab, callbacks) {
			this.#item = new CatalogPopupItem(item, tab, callbacks);
		}
		render() {
			const node = this.#item.render();
			main_core.Dom.addClass(node, 'vibecode-catalog__shelf-item');
			return node;
		}
		update() {
			this.#item.update();
		}
		destroy() {
			this.#item.destroy();
		}
	}

	/**
	 * Draws the selections of the catalog. Membership and order come with renderDiscovery(); the
	 * fields of an item come from its record, and updateItems() redraws its cards in place.
	 */
	class CatalogPopupList {
		#cardObserver = new vibecodeconnector_catalogAnalytics.CatalogCardObserver();
		#onScroll;
		#onChatOpen;
		#initialSkeletonTiles;
		#paginationSkeletonTiles;
		#skeleton = new CatalogSkeleton();
		#bodyNode = null;
		#discoveryOptions;
		#groupsNode = null;
		#groups = new Map();
		#discoveryStatusNode = null;
		#discoveryStatusKey = '';
		#overviewErrorNode = null;
		#scrollRevision = null;
		#shelfOffsets = new WeakMap();
		// the card that had the focus last and its part that had it, the card itself when testId is null
		#focusAnchor = null;
		constructor(options) {
			this.#onScroll = options.onScroll;
			this.#onChatOpen = options.onChatOpen ?? null;
			this.#initialSkeletonTiles = options.initialSkeletonTiles;
			this.#paginationSkeletonTiles = options.paginationSkeletonTiles;
			this.#discoveryOptions = options;
		}
		render() {
			if (this.#bodyNode) {
				return this.#bodyNode;
			}
			this.#bodyNode = main_core.Tag.render`<div class="vibecode-catalog__body" tabindex="-1"></div>`;
			main_core.Event.bind(this.#bodyNode, 'scroll', this.#onScroll);
			main_core.Event.bind(this.#bodyNode, 'focusin', this.#onFocusIn);
			return this.#bodyNode;
		}
		renderDiscovery(state) {
			if (!this.#bodyNode) {
				return;
			}
			this.#cardObserver.reset();
			const focused = this.#getFocusedNode();
			const focusPlace = this.#findFocusPlace();
			const resetScroll = this.#scrollRevision !== state.scrollRevision;
			const scrollTop = resetScroll ? 0 : this.#bodyNode.scrollTop;
			this.#scrollRevision = state.scrollRevision;
			this.#groupsNode ??= main_core.Tag.render`<div class="vibecode-catalog__groups"></div>`;
			if (this.#groupsNode.parentNode !== this.#bodyNode) {
				main_core.Dom.clean(this.#bodyNode);
				main_core.Dom.append(this.#groupsNode, this.#bodyNode);
			}
			main_core.Dom.addClass(this.#bodyNode, 'vibecode-catalog__body--discovery');
			this.#removeInactiveGroups(state.groups);
			const nodes = [];
			for (const group of state.groups) {
				const rendered = this.#renderGroup(group, state.query.length > 0);
				const isEmpty = group.loaded && !group.loading && !group.error && group.items.length === 0;
				if (!isEmpty) {
					nodes.push(rendered.node);
				}
			}
			const statusKey = this.#getDiscoveryStatusKey(state);
			if (statusKey !== this.#discoveryStatusKey) {
				this.#discoveryStatusKey = statusKey;
				this.#discoveryStatusNode = statusKey ? this.#renderDiscoveryStatus(statusKey) : null;
			}
			if (this.#discoveryStatusNode) {
				nodes.push(this.#discoveryStatusNode);
			}
			if (state.overviewError) {
				this.#overviewErrorNode ??= this.#renderGroupError(() => {
					this.#discoveryOptions.onOverviewRetryRequested?.();
				});
				nodes.push(this.#overviewErrorNode);
			} else {
				this.#overviewErrorNode = null;
			}
			this.#syncChildren(this.#groupsNode, nodes);
			this.#bodyNode.scrollTop = scrollTop;
			this.#restoreFocus(focused, focusPlace);
		}
		#getFocusedNode() {
			const focused = document.activeElement;
			return focused !== this.#bodyNode && this.#bodyNode?.contains(focused) ? focused : null;
		}
		#onFocusIn = event => {
			const target = event.target;
			this.#focusAnchor = null;
			for (const group of this.#groups.values()) {
				for (const entry of group.items.values()) {
					if (entry.node.contains(target)) {
						const testId = target === entry.node ? null : target.dataset?.testid ?? null;
						this.#focusAnchor = {
							node: entry.node,
							testId
						};
						return;
					}
				}
			}
		};
		#findFocusPlace() {
			if (!this.#focusAnchor) {
				return null;
			}
			for (const [groupKey, group] of this.#groups) {
				const index = [...group.list.children].indexOf(this.#focusAnchor.node);
				if (index >= 0) {
					return {
						...this.#focusAnchor,
						groupKey,
						index
					};
				}
			}
			return null;
		}

		/**
		 * Keeps the focus in the catalog when a render moves or removes what held it.
		 * - A card that stays keeps it: moving a card to its new place in the order detaches it for
		 *   a moment, which drops the focus held inside it, so the same control gets it back.
		 * - A card that left the list, the one with the focus or the one whose menu ran the action,
		 *   hands it to the same part of the next card, of the previous one if it was the last.
		 * - With no card to take it the focus leaves the list through onFocusLost().
		 * - The focus already outside the list stays where it is.
		 */
		#restoreFocus(focused, place) {
			if (focused?.isConnected) {
				if (document.activeElement !== focused) {
					focused.focus({
						preventScroll: true
					});
				}
				return;
			}
			if (!focused && !place || place?.node.isConnected) {
				return;
			}
			if (place && this.#focusAnchor?.node === place.node) {
				this.#focusAnchor = null;
			}
			const active = document.activeElement;
			if (active && active !== document.body && active.isConnected) {
				return;
			}
			const target = place ? this.#findNeighborTarget(place) : null;
			if (target) {
				target.focus();
			} else if (this.#discoveryOptions.onFocusLost) {
				this.#discoveryOptions.onFocusLost();
			} else {
				this.#bodyNode?.focus({
					preventScroll: true
				});
			}
		}
		#findNeighborTarget(place) {
			const group = this.#groups.get(place.groupKey);
			const siblings = group?.node.isConnected ? [...group.list.children] : [];
			const neighbor = siblings[place.index] ?? siblings[place.index - 1] ?? null;
			if (!neighbor) {
				return null;
			}
			const same = place.testId === null ? neighbor : neighbor.querySelector(`[data-testid="${CSS.escape(place.testId)}"]`);
			return [same, neighbor, neighbor.querySelector('button')].find(node => node instanceof HTMLElement && node.tabIndex >= 0 && !node.disabled) ?? null;
		}

		/**
		 * The records of these items changed: every card showing one of them is redrawn in place.
		 */
		updateItems(itemIds) {
			const changed = new Set(itemIds);
			for (const group of this.#groups.values()) {
				for (const [itemId, entry] of group.items) {
					if (changed.has(itemId)) {
						entry.component.update();
					}
				}
			}
		}
		#removeInactiveGroups(groups) {
			const activeKeys = new Set(groups.map(group => group.key));
			for (const [key, rendered] of this.#groups) {
				if (!activeKeys.has(key)) {
					this.#destroyGroup(rendered);
					this.#groups.delete(key);
				}
			}
		}
		resetScroll() {
			if (this.#bodyNode) {
				this.#bodyNode.scrollTop = 0;
			}
		}
		#renderGroup(group, isSearch) {
			let rendered = this.#groups.get(group.key);
			if (rendered && rendered.controller !== group.controller) {
				this.#destroyGroup(rendered);
				rendered = null;
			}
			if (!rendered) {
				const list = main_core.Tag.render`<ul class="vibecode-catalog__list vibecode-catalog__list--group"></ul>`;
				const status = main_core.Tag.render`<div class="vibecode-catalog__group-status"></div>`;
				const titleKey = group.key === 'search_archive' ? 'VIBECODECONNECTOR_CATALOG_SEARCH_GROUP_ARCHIVE' : 'VIBECODECONNECTOR_CATALOG_SEARCH_GROUP_APPS';
				const title = isSearch ? ui_system_typography.Headline.render(main_core.Loc.getMessage(titleKey), {
					tag: 'h4',
					size: 'xs',
					className: 'vibecode-catalog__group-title'
				}) : '';
				const shelf = this.#createShelf(group, list, status);
				const node = shelf ? shelf.render() : main_core.Tag.render`
				<section class="vibecode-catalog__group" data-testid="vibecode-catalog-group-${group.key}">
					${title}
					${list}
					${status}
				</section>
			`;
				rendered = {
					controller: group.controller,
					shelf,
					node,
					list,
					status,
					statusKey: '',
					items: new Map()
				};
				this.#groups.set(group.key, rendered);
			}
			const itemIds = new Set(group.items.map(item => item.id));
			for (const [id, entry] of rendered.items) {
				if (!itemIds.has(id)) {
					entry.component.destroy?.();
					main_core.Dom.remove(entry.node);
					rendered.items.delete(id);
				}
			}
			const nodes = group.items.map(item => this.#renderGroupItem(item, group, rendered));
			this.#syncChildren(rendered.list, nodes);
			main_core.Dom.attr(rendered.node, 'aria-busy', group.loading ? 'true' : 'false');
			rendered.statusKey = this.#renderGroupStatus(group, rendered);
			rendered.shelf?.update({
				loading: group.loading,
				hasMore: group.nextCursor !== null,
				failed: Boolean(group.error)
			});
			return rendered;
		}
		#createShelf(group, list, status) {
			if (!['department', 'new', 'popular'].includes(group.key)) {
				return null;
			}
			return new CatalogPopupShelf({
				key: group.key,
				list,
				status,
				offset: this.#shelfOffsets.get(group.controller) ?? 0,
				onLoadMore: () => this.#discoveryOptions.onShelfLoadMore?.(group.key)
			});
		}
		#renderGroupItem(item, group, rendered) {
			let entry = rendered.items.get(item.id);
			// another record under the same id belongs to another session of the store
			if (entry && entry.item !== item) {
				entry.component.destroy?.();
				entry = null;
			}
			if (!entry) {
				const component = this.#createDiscoveryItem(item, group);
				entry = {
					item,
					component,
					node: component.render()
				};
				rendered.items.set(item.id, entry);
			}
			this.#cardObserver.observe(entry.node, item.id, vibecodeconnector_catalogAnalytics.catalogSource(group.key));
			return entry.node;
		}
		#renderGroupStatus(group, rendered) {
			const statusKey = `${group.loading}:${group.items.length === 0}:${Boolean(group.error)}`;
			if (statusKey !== rendered.statusKey) {
				main_core.Dom.clean(rendered.status);
				if (group.loading && (!rendered.shelf || group.items.length === 0)) {
					main_core.Dom.append(this.#renderLoading(group.items.length === 0), rendered.status);
				}
				if (group.error) {
					main_core.Dom.append(this.#renderGroupError(() => {
						this.#discoveryOptions.onRetryRequested?.(group.key);
					}), rendered.status);
				}
			}
			return statusKey;
		}
		#createDiscoveryItem(item, group) {
			const ItemComponent = ['department', 'new', 'popular'].includes(group.key) ? CatalogPopupShelfItem : CatalogPopupItem;
			return new ItemComponent(item, group.actionContext.tab, {
				onReaction: selected => this.#discoveryOptions.onReaction?.(item.id, selected),
				onFavoriteToggle: selected => this.#discoveryOptions.onFavoriteToggle?.(item.id, selected),
				analyticsSource: vibecodeconnector_catalogAnalytics.catalogSource(group.key),
				onPinToggle: pinned => this.#discoveryOptions.onPinToggle?.(item.id, pinned),
				onItemChanged: fields => this.#discoveryOptions.onItemChanged?.(item.id, fields),
				onItemActionPending: action => this.#discoveryOptions.onItemActionPending?.(action),
				onItemActionCommitted: action => this.#discoveryOptions.onItemActionCommitted?.(action),
				onItemActionError: (action, error) => this.#discoveryOptions.onItemActionError?.(action, error),
				onRenamed: () => this.#discoveryOptions.onItemRenamed?.(item),
				onDeleted: () => this.#discoveryOptions.onItemDeleted?.(item),
				onReloadRequested: () => this.#discoveryOptions.onReloadRequested?.(),
				onChatOpen: () => this.#onChatOpen?.(),
				showHiddenBadge: group.actionContext.archive,
				showNewBadge: group.key !== 'new'
			});
		}
		#getDiscoveryStatusKey(state) {
			const isWaitingForOverview = state.overviewLoading && state.groups.every(group => !group.loaded && !group.loading && !group.error && group.items.length === 0);
			if (isWaitingForOverview) {
				return 'loading';
			}
			if (state.groups.length === 0) {
				return '';
			}
			const isEmpty = state.groups.every(group => group.loaded && !group.loading && !group.error && group.items.length === 0);
			if (!isEmpty) {
				return '';
			}
			return state.query.length > 0 ? 'search-empty' : state.selectedKey;
		}
		#renderDiscoveryStatus(key) {
			if (key === 'loading') {
				return this.#renderLoading(true);
			}
			const messageIds = {
				'search-empty': 'VIBECODECONNECTOR_CATALOG_SEARCH_EMPTY_TITLE',
				archive: 'VIBECODECONNECTOR_CATALOG_HIDDEN_EMPTY',
				favorite: 'VIBECODECONNECTOR_CATALOG_FAVORITE_EMPTY'
			};
			const title = ui_system_typography.Headline.render(main_core.Loc.getMessage(messageIds[key] ?? 'VIBECODECONNECTOR_CATALOG_TAB_EMPTY'), {
				tag: 'h4',
				size: 'xs',
				className: 'vibecode-catalog__group-title'
			});
			const resetButton = key === 'search-empty' ? new ui_buttons.Button({
				size: ui_buttons.ButtonSize.MEDIUM,
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.PLAIN,
				text: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SEARCH_RESET'),
				dataset: {
					testid: 'vibecode-catalog-search-reset'
				},
				props: {
					type: 'button'
				},
				onclick: () => this.#discoveryOptions.onSearchReset?.()
			}).render() : '';
			return main_core.Tag.render`
			<div class="vibecode-catalog__discovery-empty" data-testid="vibecode-catalog-${key}">
				${title}
				${resetButton}
			</div>
		`;
		}
		#renderLoading(initial) {
			const list = main_core.Tag.render`
			<ul class="vibecode-catalog__list vibecode-catalog__list--group" aria-busy="true"></ul>
		`;
			this.#skeleton.appendItems(list, initial ? this.#initialSkeletonTiles : this.#paginationSkeletonTiles);
			return list;
		}
		#renderGroupError(onRetry) {
			const text = ui_system_typography.Text.render(main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_LIST_LOAD_ERROR'), {
				tag: 'p',
				size: 'sm',
				className: 'vibecode-catalog__group-error-text'
			});
			const retry = new ui_buttons.Button({
				size: ui_buttons.ButtonSize.MEDIUM,
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.PLAIN,
				text: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_LIST_LOAD_RETRY'),
				dataset: {
					testid: 'vibecode-catalog-group-retry'
				},
				props: {
					type: 'button'
				},
				onclick: () => {
					this.#bodyNode?.focus({
						preventScroll: true
					});
					onRetry();
				}
			});
			return main_core.Tag.render`<div class="vibecode-catalog__group-error" role="alert">${text}${retry.render()}</div>`;
		}
		#syncChildren(parent, nodes) {
			const desired = new Set(nodes);
			const children = [...parent.children];
			for (const node of children) {
				if (!desired.has(node)) {
					main_core.Dom.remove(node);
				}
			}
			nodes.forEach((node, index) => {
				const current = parent.children[index];
				if (current && current !== node) {
					main_core.Dom.insertBefore(node, current);
				} else if (!current) {
					main_core.Dom.append(node, parent);
				}
			});
		}
		#destroyGroup(group) {
			if (group.shelf) {
				this.#shelfOffsets.set(group.controller, group.shelf.getOffset());
				group.shelf.destroy();
			}
			for (const entry of group.items.values()) {
				entry.component.destroy?.();
			}
			main_core.Dom.remove(group.node);
		}
		isScrollThresholdReached(thresholdPx) {
			if (!this.#bodyNode) {
				return false;
			}
			const distance = this.#bodyNode.scrollHeight - this.#bodyNode.scrollTop - this.#bodyNode.clientHeight;
			return distance <= thresholdPx;
		}

		/**
		 * Marks the descriptions their max height cuts off: they fade out under the "more" button.
		 */
		updateSubtitleClamps() {
			if (!this.#bodyNode || !this.#bodyNode.isConnected) {
				return;
			}
			const descriptions = this.#bodyNode.querySelectorAll('.vibecode-catalog__item-description:not(.vibecode-catalog__item-description--expanded)');
			const toggles = [];
			for (const description of descriptions) {
				const subtitle = description.querySelector('.vibecode-catalog__item-subtitle');
				if (subtitle) {
					toggles.push([description, subtitle.scrollHeight > subtitle.clientHeight + 1]);
				}
			}
			for (const [description, isClamped] of toggles) {
				main_core.Dom.toggleClass(description, 'vibecode-catalog__item-description--clamped', isClamped);
			}
		}
		destroy() {
			this.#cardObserver.destroy();
			if (this.#bodyNode) {
				main_core.Event.unbind(this.#bodyNode, 'scroll', this.#onScroll);
				main_core.Event.unbind(this.#bodyNode, 'focusin', this.#onFocusIn);
			}
			this.#focusAnchor = null;
			for (const group of this.#groups.values()) {
				this.#destroyGroup(group);
			}
			this.#groups.clear();
			this.#groupsNode = null;
			this.#discoveryStatusNode = null;
			this.#discoveryStatusKey = '';
			this.#overviewErrorNode = null;
			this.#scrollRevision = null;
			this.#bodyNode = null;
		}
	}

	class CatalogPopupSearch {
		#input;
		constructor(options) {
			const useSearch = options.useSearch !== false;
			this.#input = new ui_system_input.Input({
				placeholder: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_SEARCH_PLACEHOLDER'),
				size: ui_system_input.InputSize.Md,
				stretched: true,
				withSearch: useSearch,
				onInput: options.onInput,
				onClear: options.onClear
			});
		}
		render() {
			return this.#input.render();
		}
		focus() {
			this.#input.focus();
		}
		getRawQuery() {
			return this.#input.getValue();
		}
		clear() {
			this.#input.setValue('');
		}
		destroy() {
			this.#input.destroy();
		}
	}

	function createPopupTabChip(tab, onClick) {
		const chip = new ui_system_chip.Chip({
			size: ui_system_chip.ChipSize.Md,
			design: ui_system_chip.ChipDesign.Outline,
			rounded: true,
			compact: true,
			text: tab.title,
			onClick
		});
		const node = chip.render();
		main_core.Dom.addClass(node, 'vibecode-catalog__tab');
		node.dataset.tabId = tab.id;
		node.setAttribute('role', 'tab');
		node.setAttribute('aria-selected', 'false');
		node.setAttribute('data-testid', `vibecode-catalog-tab-${tab.id}`);
		let counterNode = null;
		let counterValue = null;
		const setCounter = value => {
			// the tab counts new items only, so an empty tab shows no zero
			const nextValue = main_core.Type.isNumber(value) && Number.isFinite(value) && value >= 1 ? Math.trunc(value) : null;
			if (counterValue === nextValue) {
				return;
			}
			main_core.Dom.remove(counterNode);
			counterValue = nextValue;
			counterNode = main_core.Type.isNumber(nextValue) ? renderTabCounter(nextValue) : null;
			if (counterNode) {
				main_core.Dom.append(counterNode, node);
			}
		};
		setCounter(tab.counter);
		return {
			chip,
			node,
			setCounter
		};
	}

	class CatalogPopupTabsNav {
		#tabs;
		#onTabSelect;
		#tabChips = new Map();
		#tabCounters = new Map();
		#selectedKey;
		#searching = false;
		#counts;
		#showCounters;
		#navNode = null;
		constructor(options) {
			this.#tabs = options.tabs;
			this.#onTabSelect = options.onTabSelect;
			this.#selectedKey = options.selectedKey ?? null;
			this.#counts = options.counts;
			this.#showCounters = options.showCounters !== false;
		}
		render() {
			if (this.#navNode) {
				return this.#navNode;
			}
			this.#tabChips.clear();
			this.#navNode = main_core.Tag.render`
			<nav
				class="vibecode-catalog__tabs vibecode-catalog__tabs--discovery"
				role="tablist"
				aria-label="${main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_TABS_LABEL')}"
			></nav>
		`;
			for (const tab of this.#tabs) {
				main_core.Dom.append(this.#renderChip(tab), this.#navNode);
			}
			main_core.Event.bind(this.#navNode, 'keydown', this.#handleKeyDown);
			this.setActiveTab(this.#selectedKey);
			return this.#navNode;
		}
		setActiveTab(tabId) {
			this.#selectedKey = tabId;
			const focusableTabId = this.#tabChips.has(tabId) ? tabId : this.#tabChips.keys().next().value;
			for (const [candidateTabId, chip] of this.#tabChips) {
				const node = chip.getWrapper();
				if (!node) {
					continue;
				}
				const isActive = candidateTabId === tabId && !this.#searching;
				chip.setDesign(isActive ? ui_system_chip.ChipDesign.OutlineAccent2 : ui_system_chip.ChipDesign.Outline);
				node.setAttribute('aria-selected', isActive ? 'true' : 'false');
				node.tabIndex = candidateTabId === focusableTabId ? 0 : -1;
			}
		}

		/**
		 * Focuses the chip that keeps the tab stop of the list; false when there is none.
		 */
		focusActiveTab() {
			const node = [...this.#tabChips.values()].map(chip => chip.getWrapper()).find(wrapper => wrapper?.isConnected && wrapper.tabIndex === 0);
			node?.focus();
			return Boolean(node);
		}
		update(state) {
			this.#counts = state.counts;
			this.#searching = state.searching === true;
			for (const [key, setCounter] of this.#tabCounters) {
				setCounter(state.counts[key]);
			}
			this.setActiveTab(state.selectedKey);
		}
		destroy() {
			if (this.#navNode) {
				main_core.Event.unbind(this.#navNode, 'keydown', this.#handleKeyDown);
			}
			for (const chip of this.#tabChips.values()) {
				chip.destroy();
			}
			this.#tabChips.clear();
			this.#tabCounters.clear();
			this.#navNode = null;
		}
		#renderChip(tab) {
			const {
				chip,
				node,
				setCounter
			} = createPopupTabChip(tab, () => this.#onTabSelect(tab.id));
			this.#tabChips.set(tab.id, chip);
			if (this.#showCounters) {
				this.#tabCounters.set(tab.id, setCounter);
				setCounter(this.#counts[tab.id]);
			}
			return node;
		}
		#handleKeyDown = event => {
			if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
				return;
			}
			const nodes = [...this.#tabChips.values()].map(chip => chip.getWrapper()).filter(Boolean);
			const index = nodes.findIndex(node => node.contains(event.target));
			if (index < 0) {
				return;
			}
			event.preventDefault();
			let nextIndex = event.key === 'ArrowLeft' ? index - 1 : index + 1;
			if (event.key === 'Home' || event.key === 'End') {
				nextIndex = event.key === 'Home' ? 0 : nodes.length - 1;
			}
			const nextNode = nodes[(nextIndex + nodes.length) % nodes.length];
			nextNode.focus();
			this.#onTabSelect(nextNode.dataset.tabId);
		};
	}

	function renderPopupTitleLink() {
		const catalogBrand = getCatalogBrand();
		const titleLabel = main_core.Text.encode(getCatalogBrandName());
		const logoClass = catalogBrand === 'alaio' ? ' --alaio' : '';
		const titleLinkNode = main_core.Tag.render`
		<a
			data-testid="vibecode-catalog-title-link"
			class="vibecode-catalog__title vibecode-catalog__title--link ui-headline --md --accent"
			href="${vibecodeconnector_openPlatform.getPlatformUrl()}"
			target="_blank"
			rel="noopener noreferrer"
			data-slider-ignore-autobinding="true"
			aria-label="${titleLabel}"
			title="${titleLabel}"
		>
			<span class="vibecode-catalog__title-logo${logoClass}" aria-hidden="true">
				<span class="vibecode-catalog__title-logo-text">${titleLabel}</span>
			</span>
			<span class="vibecode-catalog__title-breadcrumb" aria-hidden="true">
				${renderIcon('chevron', 18)}
			</span>
		</a>
	`;
		main_core.Event.bind(titleLinkNode, 'click', event => {
			event.stopPropagation();
			sendCatalogAnalytics({
				event: 'click_vibecode',
				c_section: 'header'
			});
			vibecodeconnector_openPlatform.openPlatform(event);
		});
		return titleLinkNode;
	}

	class CatalogPopupView {
		#rootNode = null;
		#tabsNav;
		#search;
		#list;
		#fab;
		#options;
		#hasShelves = false;
		#marketNode = null;
		#searching = false;
		constructor(options) {
			this.#options = options;
			this.#tabsNav = this.#createTabsNav(options.discoveryState);
			this.#search = new CatalogPopupSearch({
				onInput: options.onSearchInput,
				onClear: options.onSearchClear,
				useSearch: options.useSearch
			});
			this.#fab = new CatalogPopupFab({
				onCreateClosed: options.onCreateClosed,
				getInitialPrompt: () => this.#search.getRawQuery(),
				compact: true
			});
			this.#list = new CatalogPopupList({
				onScroll: options.onScroll,
				onChatOpen: options.onChatOpen,
				onRetryRequested: options.onRetryRequested,
				onOverviewRetryRequested: options.onOverviewRetryRequested,
				onSearchReset: options.onSearchReset,
				onReaction: options.onReaction,
				onFavoriteToggle: options.onFavoriteToggle,
				onPinToggle: options.onPinToggle,
				onItemChanged: options.onItemChanged,
				onItemRenamed: options.onItemRenamed,
				onItemDeleted: options.onItemDeleted,
				onReloadRequested: options.onReloadRequested,
				onShelfLoadMore: options.onShelfLoadMore,
				onItemActionCommitted: options.onItemActionCommitted,
				onFocusLost: () => this.#focusNavigation(),
				initialSkeletonTiles: options.initialSkeletonTiles,
				paginationSkeletonTiles: options.paginationSkeletonTiles
			});
		}
		render() {
			if (this.#rootNode) {
				return this.#rootNode;
			}
			this.#rootNode = main_core.Tag.render`
			<div class="vibecode-catalog --ui-context-content-light">
				<header class="vibecode-catalog__header">
					${renderPopupTitleLink()}
					<div class="vibecode-catalog__search">
						${this.#search.render()}
					</div>
					${this.#tabsNav.render()}
				</header>
				<div class="vibecode-catalog__content">
					${this.#list.render()}
				</div>
				${this.#renderFooter(this.#fab.render())}
			</div>
		`;
			return this.#rootNode;
		}
		#createTabsNav(state) {
			this.#hasShelves = state.overview.shelves.length > 0;
			return new CatalogPopupTabsNav({
				tabs: this.#options.tabs.filter(tab => tab.id !== 'shelves' || this.#hasShelves),
				onTabSelect: this.#options.onTabSelect,
				selectedKey: state.selectedKey,
				counts: state.overview.newCounts,
				showCounters: isTabCountersEnabled()
			});
		}
		#renderFooter(fab) {
			if (this.#options.onMarket) {
				const button = new ui_buttons.Button({
					size: ui_buttons.ButtonSize.MEDIUM,
					useAirDesign: true,
					style: ui_buttons.AirButtonStyle.PLAIN,
					text: main_core.Loc.getMessage(isMarketplaceName() ? 'VIBECODECONNECTOR_CATALOG_MARKETPLACE_BUTTON' : 'VIBECODECONNECTOR_CATALOG_MARKET_BUTTON'),
					props: {
						type: 'button'
					},
					dataset: {
						testid: 'vibecode-catalog-market'
					}
				});
				this.#marketNode = button.render();
				main_core.Event.bind(this.#marketNode, 'click', this.#options.onMarket);
			}
			return main_core.Tag.render`<footer class="vibecode-catalog__footer-market">${this.#marketNode}${fab}</footer>`;
		}
		renderDiscovery(state) {
			if (!this.#rootNode) {
				return;
			}
			if (this.#hasShelves !== state.overview.shelves.length > 0) {
				const oldNav = this.#tabsNav.render();
				const hadFocus = oldNav.contains(document.activeElement);
				this.#tabsNav.destroy();
				this.#tabsNav = this.#createTabsNav(state);
				const newNav = this.#tabsNav.render();
				main_core.Dom.replace(oldNav, newNav);
				if (hadFocus) {
					this.focusSearch();
				}
			}
			this.#searching = state.query !== '';
			this.#tabsNav.update({
				selectedKey: state.selectedKey,
				counts: state.overview.newCounts,
				searching: this.#searching
			});
			this.#list.renderDiscovery(state);
		}
		#focusNavigation() {
			if (this.#searching || !this.#tabsNav.focusActiveTab()) {
				this.focusSearch();
			}
		}
		updateItems(itemIds) {
			this.#list.updateItems(itemIds);
		}
		destroy() {
			this.#tabsNav.destroy();
			this.#search.destroy();
			this.#list.destroy();
			this.#fab.destroy();
			if (this.#marketNode && this.#options.onMarket) {
				main_core.Event.unbind(this.#marketNode, 'click', this.#options.onMarket);
			}
			this.#marketNode = null;
			this.#rootNode = null;
		}
		focusSearch() {
			this.#search.focus();
		}
		getSearchQuery() {
			return this.#search.getRawQuery();
		}
		clearSearch() {
			this.#search.clear();
		}
		isScrollThresholdReached(thresholdPx) {
			return this.#list.isScrollThresholdReached(thresholdPx);
		}
		updateSubtitleClamps() {
			this.#list.updateSubtitleClamps();
		}
	}

	// a subset of the CatalogItem fields

	const CHANGE_FIELDS = {
		reaction: ['isReacted', 'reactionCount'],
		favorite: ['isFavorite'],
		pin: ['isPinned'],
		rename: ['title', 'description', 'isDescriptionDefault', 'iconUrl']
	};
	const PENDING_FIELDS = {
		reaction: 'reactionPending',
		favorite: 'favoritePending',
		pin: null,
		rename: null
	};
	function normalizeCount(value) {
		return main_core.Type.isNumber(value) && Number.isFinite(value) && value > 0 ? Math.trunc(value) : 0;
	}

	/**
	 * The catalog keeps one record per item for the whole session. Listings hold item ids and point
	 * here, server answers write into the record, and a local action (reaction, bookmark, pin,
	 * rename) is a change on top of it: it outweighs the server while its request is in flight and
	 * for the reads started before it settled, after that the server data wins.
	 */
	class CatalogItemStore {
		#records = new Map();
		// the read whose data the record carries: an earlier read answering later does not roll it back
		#readAt = new Map();
		#changes = new Map();
		#sequence = 0;
		#anomalies = 0;
		#listeners = new Set();
		subscribe(listener) {
			this.#listeners.add(listener);
			return () => {
				this.#listeners.delete(listener);
			};
		}
		get(key) {
			return this.#records.get(key) ?? null;
		}
		resolve(keys) {
			const items = [];
			for (const key of keys) {
				const record = this.#records.get(key);
				if (record) {
					items.push(record);
				}
			}
			return items;
		}
		beginRead() {
			this.#sequence += 1;
			return this.#sequence;
		}

		/**
		 * Writes a server page read under the given token and returns the keys of its items in the
		 * server order. A page repeating an item keeps its first copy; an item without an id is an
		 * anomaly of the response and gets a record of its own instead of standing for every other one.
		 */
		writeServerItems(rawItems, readToken) {
			const keys = [];
			const seen = new Set();
			const changed = [];
			for (const raw of rawItems) {
				const fields = normalizeCatalogItem(raw);
				if (fields.id <= 0) {
					this.#anomalies += 1;
					const key = -this.#anomalies;
					this.#records.set(key, fields);
					keys.push(key);
					continue;
				}
				if (seen.has(fields.id)) {
					continue;
				}
				seen.add(fields.id);
				keys.push(fields.id);
				if (this.#writeServerItem(fields, readToken)) {
					changed.push(fields.id);
				}
			}
			this.#emit(changed);
			return keys;
		}

		/**
		 * A field the server confirms on its own: the archive mark, a chat binding.
		 */
		patch(itemId, fields) {
			const record = this.#records.get(itemId);
			if (record) {
				Object.assign(record, fields);
				this.#emit([itemId]);
			}
		}
		isPending(itemId, kind) {
			return this.#changes.get(itemId)?.get(kind)?.pending === true;
		}

		/**
		 * Applies an optimistic change. False when the item is unknown or the same change is still
		 * waiting for the server.
		 */
		startChange(itemId, kind, values) {
			const record = this.#records.get(itemId);
			if (!record || this.isPending(itemId, kind)) {
				return false;
			}
			const own = pick(values, CHANGE_FIELDS[kind]);
			this.#changesOf(itemId).set(kind, {
				values: own,
				previous: pick(record, CHANGE_FIELDS[kind]),
				pending: true,
				settledAt: null
			});
			this.#apply(itemId, record, kind, own, true);
			return true;
		}

		/**
		 * The server confirmed the change, with the values it answered or with the requested ones.
		 */
		settleChange(itemId, kind, values = null) {
			const record = this.#records.get(itemId);
			if (!record) {
				return;
			}
			const change = this.#changes.get(itemId)?.get(kind);
			const own = pick(values ?? change?.values ?? record, CHANGE_FIELDS[kind]);
			this.#changesOf(itemId).set(kind, {
				values: own,
				previous: change?.previous ?? own,
				pending: false,
				settledAt: this.#sequence
			});
			this.#apply(itemId, record, kind, own, false);
		}

		/**
		 * The server refused the change: the item returns to the state it had before it, and that
		 * state settles the way a confirmed one does.
		 */
		revertChange(itemId, kind) {
			const change = this.#changes.get(itemId)?.get(kind);
			if (change) {
				this.settleChange(itemId, kind, change.previous);
			}
		}
		clear() {
			this.#records.clear();
			this.#readAt.clear();
			this.#changes.clear();
		}
		destroy() {
			this.clear();
			this.#listeners.clear();
		}
		#writeServerItem(fields, readToken) {
			const record = this.#records.get(fields.id);
			if (!record) {
				this.#records.set(fields.id, fields);
				this.#readAt.set(fields.id, readToken);
				return false;
			}
			if (readToken < (this.#readAt.get(fields.id) ?? 0)) {
				return false;
			}
			this.#readAt.set(fields.id, readToken);
			const server = {
				...fields
			};
			const changes = this.#changes.get(fields.id);
			for (const [kind, change] of changes ?? []) {
				if (change.pending || change.settledAt !== null && change.settledAt >= readToken) {
					for (const field of CHANGE_FIELDS[kind]) {
						delete server[field];
					}
				} else {
					changes?.delete(kind);
				}
			}
			if (changes?.size === 0) {
				this.#changes.delete(fields.id);
			}
			return assignChanged(record, server);
		}
		#apply(itemId, record, kind, values, pending) {
			const pendingField = PENDING_FIELDS[kind];
			Object.assign(record, values, pendingField ? {
				[pendingField]: pending
			} : {});
			this.#emit([itemId]);
		}
		#changesOf(itemId) {
			let changes = this.#changes.get(itemId);
			if (!changes) {
				changes = new Map();
				this.#changes.set(itemId, changes);
			}
			return changes;
		}
		#emit(itemIds) {
			if (itemIds.length === 0) {
				return;
			}
			for (const listener of this.#listeners) {
				listener(itemIds);
			}
		}
	}
	function pick(source, fields) {
		const present = fields.filter(field => Object.hasOwn(source, field));
		return Object.fromEntries(present.map(field => [field, source[field]]));
	}
	function assignChanged(record, fields) {
		const changed = Object.entries(fields).filter(([field, value]) => record[field] !== value);
		Object.assign(record, Object.fromEntries(changed));
		return changed.length > 0;
	}
	function normalizeId(value) {
		return main_core.Type.isNumber(value) ? value : Number.parseInt(value, 10) || 0;
	}
	function normalizeCatalogItem(raw) {
		return {
			id: normalizeId(raw?.id),
			title: main_core.Type.isString(raw?.title) ? raw.title : '',
			description: main_core.Type.isString(raw?.description) ? raw.description : null,
			isDescriptionDefault: Boolean(raw?.isDescriptionDefault),
			iconUrl: main_core.Type.isString(raw?.iconUrl) ? raw.iconUrl : null,
			editUrl: normalizeUrl(raw?.editUrl ?? raw?.EDIT_URL),
			viewUrl: normalizeUrl(raw?.viewUrl ?? raw?.VIEW_URL),
			externalId: main_core.Type.isString(raw?.externalId) ? raw.externalId : null,
			color: normalizeColor(raw?.color ?? raw?.COLOR),
			counter: main_core.Type.isNumber(raw?.counter) ? raw.counter : null,
			isPinned: Boolean(raw?.isPinned),
			isHidden: Boolean(raw?.isHidden),
			isFavorite: Boolean(raw?.isFavorite),
			isMine: Boolean(raw?.isMine),
			isPublished: Boolean(raw?.isPublished),
			isNew: Boolean(raw?.isNew),
			canShare: main_core.Type.isBoolean(raw?.canShare) ? raw.canShare : false,
			canDelete: main_core.Type.isBoolean(raw?.canDelete) ? raw.canDelete : false,
			ownerId: normalizeId(raw?.ownerId),
			ownerName: main_core.Type.isStringFilled(raw?.ownerName) ? raw.ownerName : null,
			kind: main_core.Type.isString(raw?.kind) ? raw.kind : '',
			chatId: normalizeChatId(raw?.chatId),
			appChatId: normalizeChatId(raw?.appChatId),
			appChatAccessible: Boolean(raw?.appChatAccessible),
			appChatCreatable: Boolean(raw?.appChatCreatable),
			appChatWritingAllowed: main_core.Type.isBoolean(raw?.appChatWritingAllowed) ? raw.appChatWritingAllowed : null,
			usageCount: normalizeCount(raw?.usageCount),
			reactionCount: normalizeCount(raw?.reactionCount),
			isReacted: raw?.isReacted === true
		};
	}
	function normalizeChatId(value) {
		if (main_core.Type.isNumber(value) && value > 0) {
			return value;
		}
		if (main_core.Type.isString(value)) {
			const parsed = Number.parseInt(value, 10);
			return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
		}
		return null;
	}
	function normalizeColor(value) {
		if (!main_core.Type.isString(value)) {
			return null;
		}
		return /^#[\dA-Fa-f]{6}$/.test(value) ? value : null;
	}
	function normalizeUrl(value) {
		if (!main_core.Type.isString(value)) {
			return null;
		}
		const normalized = value.trim();
		if (normalized === '') {
			return null;
		}
		if (normalized.startsWith('//')) {
			return null;
		}
		if (!/^[A-Za-z][\d+.A-Za-z-]*:/.test(normalized)) {
			return normalized.startsWith('/') ? normalized : null;
		}
		try {
			const url = new URL(normalized);
			return ['http:', 'https:'].includes(url.protocol) ? normalized : null;
		} catch {
			return null;
		}
	}

	// the server clamps the discovery page limit to the same bound
	const DISCOVERY_MAX_LIMIT = 200;
	const CATALOG_SELECTIONS = new Set(['all', 'mine', 'favorite', 'archive', 'department', 'new', 'popular', 'search', 'search_archive']);
	const ARCHIVE_SELECTIONS = new Set(['archive', 'search_archive']);

	// the size of a page the web asks a selection for: its page size within the server bound
	function discoveryPageLimit(pageSize) {
		return Math.min(DISCOVERY_MAX_LIMIT, Math.max(1, normalizeCount(pageSize)));
	}
	function normalizeError(error) {
		const errors = main_core.Type.isArray(error?.errors) ? error.errors : [];
		const firstError = errors.find(entry => ['CATALOG_UNAVAILABLE', 'ACCESS_DENIED'].includes(entry?.code)) ?? errors[0] ?? error;
		return {
			code: main_core.Type.isStringFilled(firstError?.code) ? firstError.code : 'LOAD_FAILED',
			message: main_core.Type.isString(firstError?.message) ? firstError.message : ''
		};
	}

	/**
	 * One server selection: the ordered item keys and the cursor of the loaded range. The items
	 * themselves live in the shared CatalogItemStore, which every page read writes into.
	 */
	class TabController {
		#config;
		#pageSize;
		#store;
		#ownsStore;
		#keys = [];
		#resolved = null;
		#hasMore = true;
		#loaded = false;
		#loading = false;
		#generation = 0;
		#query = '';
		#nextCursor = null;
		#total = null;
		#error = null;
		#needsRefresh = false;
		constructor(config, pageSize, store = null) {
			this.#config = config;
			this.#pageSize = pageSize;
			this.#ownsStore = store === null;
			this.#store = store ?? new CatalogItemStore();
		}
		getConfig() {
			return this.#config;
		}
		getActionContext() {
			return {
				tab: this.#config,
				archive: this.#isArchive()
			};
		}
		#isArchive() {
			return ARCHIVE_SELECTIONS.has(this.#config.selection);
		}
		getNextCursor() {
			return this.#nextCursor;
		}
		getTotal() {
			return this.#total;
		}
		getError() {
			return this.#error;
		}
		cancelPendingLoad() {
			this.#generation += 1;
			this.#loading = false;
		}
		removeItem(itemId) {
			this.#keys = this.#keys.filter(key => key !== itemId);
		}
		retry() {
			this.#error = null;
			return this.loadNext();
		}

		/**
		 * The archive mark of an item has changed: it leaves the selection whose side of the
		 * archive it no longer belongs to.
		 */
		applyHiddenState(action) {
			if (action.isHidden !== this.#isArchive()) {
				this.removeItem(action.itemId);
			}
		}
		isLoading() {
			return this.#loading;
		}
		isLoaded() {
			return this.#loaded && !this.#needsRefresh;
		}
		getItems() {
			if (this.#resolved?.keys !== this.#keys) {
				this.#resolved = {
					keys: this.#keys,
					items: this.#store.resolve(this.#keys)
				};
			}
			return this.#resolved.items;
		}

		/**
		 * The catalog session is over. Everything the session owns goes with it: the loaded list
		 * with its query, so the next opening loads the list anew instead of rendering what is
		 * left in memory.
		 */
		endSession() {
			this.#query = '';
			this.#reset();
			if (this.#ownsStore) {
				this.#store.clear();
			}
		}
		shouldLoadMore() {
			if (this.#loading || this.#error !== null) {
				return false;
			}
			return !this.isLoaded() || this.#hasMore;
		}

		// whether the listing in hand is the whole thing, regardless of a load being in flight
		hasMorePages() {
			return this.#hasMore;
		}
		setQuery(query) {
			if (query === this.#query) {
				return;
			}
			this.#query = query;
			this.#reset();
		}
		async loadNext() {
			await this.#loadDiscoveryPage(this.#needsRefresh);
		}

		/**
		 * The first page of the selection came with another answer, read under the given token.
		 * It is taken as a page of its own only while the selection has neither read nor started
		 * reading anything: a read in flight or done keeps its result.
		 */
		applyFirstPage(page, readToken) {
			if (this.#loaded || this.#loading || this.#error !== null) {
				return false;
			}
			this.#applyDiscoveryPage({
				data: page
			}, true, readToken);
			return true;
		}
		async refresh() {
			this.cancelPendingLoad();
			this.#needsRefresh = true;
			return this.#loadDiscoveryPage(true);
		}
		async #loadDiscoveryPage(replace = false) {
			if (this.#loading || !replace && this.#loaded && !this.#hasMore) {
				return false;
			}
			this.#loading = true;
			this.#error = null;
			const generation = this.#generation;
			const readToken = this.#store.beginRead();
			try {
				const page = await this.#requestDiscoveryRange(replace, generation);
				if (page === null || generation !== this.#generation) {
					return false;
				}
				this.#applyDiscoveryPage(page.response, page.replaceItems, readToken);
				return true;
			} catch (error) {
				if (generation === this.#generation) {
					this.#error = normalizeError(error);
				}
				return false;
			} finally {
				if (generation === this.#generation) {
					this.#loading = false;
				}
			}
		}
		async #requestDiscoveryRange(replace, generation) {
			let replaceItems = replace;
			let cursor = replaceItems ? null : this.#nextCursor;
			const targetCount = Math.max(this.#getDiscoveryLimit(), this.#keys.length);
			let rawItems = [];
			let restarted = false;
			while (true) {
				let response = null;
				try {
					const limit = replaceItems ? Math.min(DISCOVERY_MAX_LIMIT, targetCount - rawItems.length) : this.#getDiscoveryLimit();
					// eslint-disable-next-line no-await-in-loop -- Each page depends on the previous cursor.
					response = await this.#requestDiscoveryPage(cursor, limit);
				} catch (error) {
					if (generation !== this.#generation || cursor === null || restarted || normalizeError(error).code !== 'INVALID_CURSOR') {
						throw error;
					}
					cursor = null;
					replaceItems = true;
					rawItems = [];
					restarted = true;
					continue;
				}
				if (generation !== this.#generation) {
					return null;
				}
				const page = this.#normalizeDiscoveryPage(response);
				rawItems.push(...page.items);
				cursor = page.nextCursor;
				if (!replaceItems || rawItems.length >= targetCount || cursor === null) {
					return {
						response: {
							data: {
								...page,
								items: rawItems
							}
						},
						replaceItems
					};
				}
			}
		}
		#normalizeDiscoveryPage(response) {
			return {
				items: main_core.Type.isArray(response?.data?.items) ? response.data.items : [],
				nextCursor: main_core.Type.isStringFilled(response?.data?.nextCursor) ? response.data.nextCursor : null,
				total: Number.isInteger(response?.data?.total) && response.data.total >= 0 ? response.data.total : null
			};
		}
		#applyDiscoveryPage(response, replaceItems, readToken) {
			const page = this.#normalizeDiscoveryPage(response);
			const keys = this.#store.writeServerItems(page.items, readToken);
			if (replaceItems) {
				this.#keys = keys;
			} else {
				this.#appendPage(keys);
			}
			this.#nextCursor = page.nextCursor;
			this.#total = page.total;
			this.#hasMore = this.#nextCursor !== null;
			this.#loaded = true;
			this.#needsRefresh = false;
		}
		#getDiscoveryLimit() {
			return discoveryPageLimit(this.#pageSize);
		}
		#requestDiscoveryPage(cursor, limit) {
			const previewUserId = this.#config.extraData?.previewUserId;
			return main_core.ajax.runAction(this.#config.action, {
				method: 'POST',
				data: {
					selection: this.#config.selection,
					q: this.#query,
					cursor,
					limit,
					// paging goes by the cursor and the web shows no total, so the server skips counting it
					withTotal: false,
					...(Number.isInteger(previewUserId) && previewUserId > 0 ? {
						previewUserId
					} : {})
				}
			});
		}

		/**
		 * Opening an app moves it in the server order, so a page loaded afterwards can bring an
		 * item the previous pages already had. The store has taken its fresh data; the item keeps
		 * its place in the list.
		 */
		#appendPage(keys) {
			const loaded = new Set(this.#keys);
			this.#keys = [...this.#keys, ...keys.filter(key => !loaded.has(key))];
		}
		#reset() {
			this.#nextCursor = null;
			this.#total = null;
			this.#error = null;
			this.#needsRefresh = false;
			this.#keys = [];
			this.#hasMore = true;
			this.#loaded = false;
			this.#loading = false;
			this.#generation += 1;
		}
	}

	// asked for with withFirstPage: the first pages of the start tab, keyed by selection

	const NAVIGATION_SELECTIONS = {
		shelves: null,
		all: 'all',
		mine: 'mine',
		favorite: 'favorite',
		archive: 'archive'
	};

	/**
	 * The catalog session: the overview, one TabController per selection and the item store they
	 * all point to. Reactions, bookmarks and pins are commands here; the view only reports intents
	 * and draws what the store holds.
	 */
	class CatalogController {
		#config;
		#store = new CatalogItemStore();
		// a command answered after its session ended must not touch the next one
		#actionSession = 0;
		#controllers = new Map();
		#listeners = new Set();
		#overview;
		#overviewLoading = false;
		#overviewError = null;
		#overviewSequence = 0;
		#generation = 0;
		#selectedKey = 'all';
		#query = '';
		#stateSelectedByUser = false;
		#defaultApplied = false;
		#opened = false;
		#scrollRevision = 0;
		#scrollReason = 'open';
		constructor(config = {}) {
			const rawPreviewUserId = config.previewUserId ?? config.extraData?.previewUserId ?? config.tabs?.find(tab => tab.extraData?.previewUserId > 0)?.extraData?.previewUserId;
			const previewUserId = Number.isInteger(rawPreviewUserId) && rawPreviewUserId > 0 ? rawPreviewUserId : null;
			this.#config = {
				...config,
				previewUserId,
				extraData: {
					...config.extraData
				}
			};
			this.#overview = this.#normalizeOverview(null);
		}
		subscribe(listener) {
			this.#listeners.add(listener);
			return () => this.#listeners.delete(listener);
		}

		/**
		 * Fields of the listed items changed: the listener gets their ids and redraws those cards
		 * in place. Membership and order of the selections come through subscribe().
		 */
		subscribeItems(listener) {
			return this.#store.subscribe(listener);
		}
		async open() {
			if (this.#opened) {
				return;
			}
			this.#opened = true;
			this.#resetScroll('open');
			const generation = this.#generation;
			const loaded = await this.loadOverview(true);
			if (loaded && this.#opened && generation === this.#generation) {
				await this.loadActive();
			}
		}
		close() {
			this.#opened = false;
			this.#actionSession += 1;
			this.#cancelPendingLoads();
			for (const controller of this.#controllers.values()) {
				controller.endSession();
			}
			this.#controllers.clear();
			this.#store.clear();
			this.#generation += 1;
			this.#overviewSequence += 1;
			this.#overviewLoading = false;
			this.#overviewError = null;
			this.#overview = this.#normalizeOverview(null);
			this.#selectedKey = 'all';
			this.#query = '';
			this.#stateSelectedByUser = false;
			this.#defaultApplied = false;
		}
		destroy() {
			this.close();
			this.#listeners.clear();
			this.#store.destroy();
		}
		getListState() {
			const groups = this.#getActiveSelections().map(key => {
				const controller = this.getSelectionController(key);
				return {
					key,
					controller,
					items: controller.getItems(),
					loading: controller.isLoading(),
					loaded: controller.isLoaded(),
					error: controller.getError(),
					nextCursor: controller.getNextCursor(),
					total: controller.getTotal(),
					actionContext: controller.getActionContext()
				};
			});
			return {
				selectedKey: this.#selectedKey,
				query: this.#query,
				groups,
				overview: this.#overview,
				overviewLoading: this.#overviewLoading,
				overviewError: this.#overviewError,
				scrollRevision: this.#scrollRevision,
				scrollReason: this.#scrollReason
			};
		}
		selectNavigation(key) {
			if (!this.#opened || !Object.hasOwn(NAVIGATION_SELECTIONS, key)) {
				return;
			}
			this.#stateSelectedByUser = true;
			if (key === this.#selectedKey) {
				return;
			}
			this.#cancelPendingLoads();
			this.#selectedKey = key;
			this.#resetScroll('navigation');
			this.#emit();
			void this.loadActive();
		}
		setQuery(query) {
			const normalizedQuery = query.trim();
			if (!this.#opened || normalizedQuery === this.#query) {
				return;
			}
			this.#cancelPendingLoads();
			this.#query = normalizedQuery;
			this.#resetScroll('query');
			this.#emit();
			void this.loadActive();
		}
		getSelectionController(selection) {
			if (!CATALOG_SELECTIONS.has(selection)) {
				throw new Error('INVALID_SELECTION');
			}
			const query = ['search', 'search_archive'].includes(selection) ? this.#query : '';
			const key = this.#controllerKey(selection);
			let controller = this.#controllers.get(key);
			if (!controller) {
				const tab = this.#config.tabs?.find(entry => entry.id === selection);
				const previewUserId = this.#config.previewUserId;
				// item actions send extraData as is: an undefined previewUserId would reach the server as "undefined"
				const extraData = {
					...tab?.extraData,
					...this.#config.extraData
				};
				delete extraData.previewUserId;
				controller = new TabController({
					...tab,
					id: selection,
					title: tab?.title ?? '',
					action: this.#config.selectionAction ?? 'vibecodeconnector.Catalog.catalogSelection',
					selection,
					extraData: previewUserId === null ? extraData : {
						...extraData,
						previewUserId
					}
				}, this.#getPageSize(), this.#store);
				controller.setQuery(query);
				this.#controllers.set(key, controller);
			}
			return controller;
		}
		async loadOverview(applyDefault = false) {
			if (!this.#opened) {
				return false;
			}
			const sequence = ++this.#overviewSequence;
			// the load that chooses the start tab brings its first pages along, so the first screen
			// takes one request; later re-reads refill the loaded ranges and ask for the counts alone
			const withFirstPage = applyDefault && !this.#defaultApplied;
			const readToken = withFirstPage ? this.#store.beginRead() : 0;
			const previewUserId = this.#config.previewUserId;
			const data = previewUserId === null ? {} : {
				previewUserId
			};
			if (withFirstPage) {
				Object.assign(data, {
					withFirstPage: true,
					limit: discoveryPageLimit(this.#getPageSize())
				});
			}
			this.#overviewLoading = true;
			this.#overviewError = null;
			this.#emit();
			try {
				const response = await main_core.ajax.runAction(this.#config.overviewAction ?? 'vibecodeconnector.Catalog.catalogOverview', {
					method: 'POST',
					data
				});
				if (sequence !== this.#overviewSequence || !this.#opened) {
					return false;
				}
				const hadShelves = this.#overview.shelves.length > 0;
				this.#overview = this.#normalizeOverview(response?.data);
				this.#reconcileNavigation(applyDefault, hadShelves);
				if (withFirstPage) {
					this.#applyFirstPages(response?.data?.firstPages, readToken);
				}
				return true;
			} catch (error) {
				if (sequence === this.#overviewSequence && this.#opened) {
					this.#overviewError = normalizeError(error);
				}
				return false;
			} finally {
				if (sequence === this.#overviewSequence && this.#opened) {
					this.#overviewLoading = false;
					this.#emit();
				}
			}
		}

		/**
		 * The overview brought the first pages of the start tab: every selection of the tab that
		 * has not been read yet takes its page and cursor from there, the others are read by
		 * loadActive() through catalogSelection as before. A selection the overview did not page,
		 * such as one an older server leaves out, is read that way too.
		 */
		#applyFirstPages(firstPages, readToken) {
			if (!main_core.Type.isPlainObject(firstPages)) {
				return;
			}
			const {
				defaultTab,
				shelves
			} = this.#overview;
			const selections = defaultTab === 'shelves' ? shelves.map(shelf => shelf.key) : [defaultTab];
			for (const selection of selections) {
				if (main_core.Type.isPlainObject(firstPages[selection])) {
					this.getSelectionController(selection).applyFirstPage(firstPages[selection], readToken);
				}
			}
		}
		#getPageSize() {
			return this.#config.pageSize ?? 20;
		}
		#reconcileNavigation(applyDefault, hadShelves) {
			if (applyDefault && !this.#defaultApplied) {
				if (!this.#stateSelectedByUser) {
					this.#selectedKey = this.#overview.defaultTab;
				}
				this.#defaultApplied = true;
			}
			if (hadShelves && this.#overview.shelves.length === 0 && this.#selectedKey === 'shelves') {
				this.#selectedKey = 'all';
				if (this.#query === '') {
					this.#resetScroll('navigation');
				}
			}
		}
		async loadActive() {
			if (!this.#opened) {
				return;
			}
			await Promise.all(this.#getActiveSelections().filter(key => !this.getSelectionController(key).isLoaded()).map(key => this.loadNext(key)));
		}
		async loadNext(selection) {
			if (!this.#opened || !this.#getActiveSelections().includes(selection)) {
				return;
			}
			const controller = this.getSelectionController(selection);
			if (!controller.shouldLoadMore()) {
				return;
			}
			const generation = this.#generation;
			const revision = this.#scrollRevision;
			const request = controller.loadNext();
			this.#emit();
			await request;
			if (this.#opened && generation === this.#generation && revision === this.#scrollRevision) {
				this.#emit();
			}
		}
		async retry(selection) {
			if (!this.#opened || !this.#getActiveSelections().includes(selection)) {
				return;
			}
			const controller = this.getSelectionController(selection);
			const generation = this.#generation;
			const revision = this.#scrollRevision;
			const request = controller.isLoaded() && controller.getError() ? controller.retry() : controller.refresh();
			this.#emit();
			await request;
			if (this.#opened && generation === this.#generation && revision === this.#scrollRevision) {
				this.#emit();
			}
		}
		async invalidate() {
			if (!this.#opened) {
				return;
			}
			const active = this.#getActiveSelections().map(selection => ({
				selection,
				controller: this.getSelectionController(selection)
			}));
			this.#cancelPendingLoads();
			this.#controllers.clear();
			this.#generation += 1;
			for (const {
				selection,
				controller
			} of active) {
				this.#controllers.set(this.#controllerKey(selection), controller);
			}
			const generation = this.#generation;
			const overviewLoad = this.loadOverview();
			const retries = Promise.all(active.map(({
				selection
			}) => this.retry(selection)));
			const overviewLoaded = await overviewLoad;
			const activeLoad = overviewLoaded && this.#opened && generation === this.#generation ? this.loadActive() : Promise.resolve();
			await Promise.all([retries, activeLoad]);
		}
		handleItemActionCommitted(action) {
			if (!this.#opened || !Number.isInteger(action.itemId) || action.itemId <= 0) {
				return;
			}
			const fields = {
				isHidden: action.isHidden
			};
			if (action.isHidden || main_core.Type.isBoolean(action.isPinned)) {
				fields.isPinned = action.isHidden ? false : action.isPinned;
			}
			this.#store.patch(action.itemId, fields);
			for (const controller of this.#controllers.values()) {
				controller.applyHiddenState(action);
			}
			void this.invalidate();
		}
		handleItemDeleted(itemId) {
			if (!this.#opened || !Number.isInteger(itemId) || itemId <= 0) {
				return;
			}
			for (const controller of this.#controllers.values()) {
				controller.removeItem(itemId);
			}
			void this.invalidate();
		}

		/**
		 * A card action changed a field the server confirms on its own, such as a chat binding: every
		 * card of the item is redrawn from the store.
		 */
		updateItem(itemId, fields) {
			if (this.#opened && Number.isInteger(itemId) && itemId > 0) {
				this.#store.patch(itemId, fields);
			}
		}

		/**
		 * The pin command: the mark changes at once, the request goes out, a refusal returns the mark
		 * the item had before. A second command for the item waits until the first one is answered.
		 * After a successful pin or unpin, the loaded flat selections read their order from the server.
		 */
		async setPinned(itemId, pinned) {
			const item = this.#getOpenItem(itemId);
			if (!item || !main_core.Type.isBoolean(pinned) || item.isPinned === pinned || !this.#store.startChange(itemId, 'pin', {
				isPinned: pinned
			})) {
				return;
			}
			const session = this.#actionSession;
			const committed = await this.#sendPin(itemId, pinned);
			if (session !== this.#actionSession || !this.#opened) {
				return;
			}
			if (!committed) {
				this.#store.revertChange(itemId, 'pin');
				return;
			}
			this.#store.settleChange(itemId, 'pin', {
				isPinned: pinned
			});
			await this.#refreshPinOrder();
		}
		async #sendPin(itemId, pinned) {
			const previewUserId = this.#config.previewUserId;
			try {
				await main_core.ajax.runAction(pinned ? 'vibecodeconnector.Catalog.pin' : 'vibecodeconnector.Catalog.unpin', {
					data: previewUserId === null ? {
						catalogItemId: itemId
					} : {
						previewUserId,
						catalogItemId: itemId
					}
				});
				return true;
			} catch (error) {
				console.error('[vibecodeconnector.catalog] failed to toggle pin', itemId, error);
				return false;
			}
		}
		async #refreshPinOrder() {
			const activeKeys = new Set(this.#getActiveSelections().map(selection => this.#controllerKey(selection)));
			const refreshes = [];
			for (const [key, controller] of this.#controllers) {
				if (['search', 'search_archive'].includes(controller.getConfig().selection) && !activeKeys.has(key)) {
					this.#controllers.delete(key);
					continue;
				}
				if (!['department', 'new', 'popular'].includes(controller.getConfig().selection) && (controller.isLoaded() || controller.isLoading() || controller.getItems().length > 0)) {
					refreshes.push(controller.refresh());
				}
			}
			if (refreshes.length > 0) {
				this.#emit();
				await Promise.all(refreshes);
				this.#emit();
			}
		}

		/**
		 * The bookmark command: the mark changes at once, the request goes out, a refusal rolls the
		 * mark back. A second command for the item waits until the first one is answered.
		 */
		async setFavorite(itemId, selected) {
			const item = this.#getOpenItem(itemId);
			if (!item || !main_core.Type.isBoolean(selected) || item.isFavorite === selected || !this.#store.startChange(itemId, 'favorite', {
				isFavorite: selected
			})) {
				return;
			}
			const session = this.#actionSession;
			try {
				await main_core.ajax.runAction(selected ? 'vibecodeconnector.Catalog.favorite' : 'vibecodeconnector.Catalog.unfavorite', {
					data: {
						catalogItemId: itemId
					}
				});
			} catch (error) {
				if (session === this.#actionSession && this.#opened) {
					this.#store.revertChange(itemId, 'favorite');
				}
				console.error('[vibecodeconnector.catalog] failed to toggle favorite', itemId, error);
				return;
			}
			if (session === this.#actionSession && this.#opened) {
				void this.handleFavoriteCommitted(itemId, selected);
			}
		}

		/**
		 * A bookmark changes the counts and the Favorite listing only: no other selection depends
		 * on it in order or membership, so the item is updated in the store instead of re-read.
		 */
		async handleFavoriteCommitted(itemId, selected) {
			if (!this.#opened || !Number.isInteger(itemId) || itemId <= 0 || !main_core.Type.isBoolean(selected)) {
				return;
			}
			this.#store.settleChange(itemId, 'favorite', {
				isFavorite: selected
			});
			const favorite = this.#controllers.get(this.#controllerKey('favorite')) ?? null;
			if (favorite && !selected) {
				favorite.removeItem(itemId);
			}
			const overviewRefresh = this.#refreshOverview();
			let favoriteRefresh = Promise.resolve();
			if (this.#getActiveSelections().includes('favorite')) {
				favoriteRefresh = this.retry('favorite');
			} else if (favorite?.isLoaded()) {
				favoriteRefresh = favorite.refresh();
			}
			await Promise.all([overviewRefresh, favoriteRefresh]);
		}

		/**
		 * Only a search depends on the title in membership: every other selection keeps its order,
		 * so the item is updated in the store instead of re-read. The open search is re-read at
		 * once, a search for another query is dropped and read anew when it returns.
		 */
		async handleItemRenamed(renamed) {
			const {
				id,
				title,
				description,
				isDescriptionDefault,
				iconUrl
			} = renamed ?? {};
			if (!this.#opened || !Number.isInteger(id) || id <= 0) {
				return;
			}
			this.#store.settleChange(id, 'rename', {
				title,
				description,
				isDescriptionDefault,
				iconUrl
			});
			const searches = this.#getActiveSelections().filter(selection => ['search', 'search_archive'].includes(selection));
			const openSearchKeys = new Set(searches.map(selection => this.#controllerKey(selection)));
			for (const [key, controller] of this.#controllers) {
				if (['search', 'search_archive'].includes(controller.getConfig().selection) && !openSearchKeys.has(key)) {
					this.#controllers.delete(key);
				}
			}
			if (searches.length === 0) {
				this.#emit();
				return;
			}
			await Promise.all(searches.map(selection => this.retry(selection)));
		}
		async #refreshOverview() {
			const generation = this.#generation;
			const loaded = await this.loadOverview();
			if (loaded && this.#opened && generation === this.#generation) {
				await this.loadActive();
			}
		}

		/**
		 * The reaction command: the mark and the count change at once, the server answer replaces
		 * them, a refusal rolls them back. A second command waits until the first one is answered.
		 */
		async setReaction(itemId, selected) {
			const item = this.#getOpenItem(itemId);
			if (!item || !main_core.Type.isBoolean(selected) || item.isReacted === selected || !this.#store.startChange(itemId, 'reaction', {
				isReacted: selected,
				reactionCount: Math.max(0, item.reactionCount + (selected ? 1 : -1))
			})) {
				return;
			}
			const session = this.#actionSession;
			try {
				const response = await main_core.ajax.runAction('vibecodeconnector.Catalog.setReaction', {
					method: 'POST',
					data: {
						catalogItemId: itemId,
						selected
					}
				});
				if (session !== this.#actionSession || !this.#opened) {
					return;
				}
				const data = response?.data;
				if (data?.catalogItemId !== itemId || !main_core.Type.isBoolean(data?.isReacted) || !Number.isInteger(data?.reactionCount) || data.reactionCount < 0) {
					throw new Error('INVALID_REACTION_RESPONSE');
				}
				this.#store.settleChange(itemId, 'reaction', {
					isReacted: data.isReacted,
					reactionCount: data.reactionCount
				});
			} catch {
				if (session === this.#actionSession && this.#opened) {
					this.#store.revertChange(itemId, 'reaction');
					ui_notification.Center.notify({
						content: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_REACTION_ERROR')
					});
				}
			}
		}
		#getOpenItem(itemId) {
			return this.#opened && Number.isInteger(itemId) && itemId > 0 ? this.#store.get(itemId) : null;
		}
		#controllerKey(selection) {
			const query = ['search', 'search_archive'].includes(selection) ? this.#query : '';
			return JSON.stringify([selection, query, this.#generation]);
		}
		#getActiveSelections() {
			if (this.#query !== '') {
				return ['search', 'search_archive'];
			}
			const selection = NAVIGATION_SELECTIONS[this.#selectedKey];
			return selection === null ? this.#overview.shelves.map(shelf => shelf.key) : [selection];
		}
		#cancelPendingLoads() {
			for (const controller of this.#controllers.values()) {
				controller.cancelPendingLoad();
			}
		}
		#resetScroll(reason) {
			this.#scrollRevision += 1;
			this.#scrollReason = reason;
		}
		#emit() {
			if (this.#opened) {
				const state = this.getListState();
				for (const listener of this.#listeners) {
					listener(state);
				}
			}
		}
		#normalizeOverview(raw) {
			const counts = {
				shelves: 0,
				all: 0,
				mine: 0,
				favorite: 0,
				archive: 0
			};
			const newCounts = {
				...counts
			};
			for (const key of Object.keys(counts)) {
				counts[key] = normalizeCount(raw?.counts?.[key]);
				newCounts[key] = normalizeCount(raw?.newCounts?.[key]);
			}
			const seen = new Set();
			const rawShelves = raw?.shelves;
			const shelves = (main_core.Type.isArray(rawShelves) ? rawShelves ?? [] : []).filter(shelf => {
				if (!['department', 'new', 'popular'].includes(shelf?.key) || normalizeCount(shelf?.count) === 0 || seen.has(shelf.key)) {
					return false;
				}
				seen.add(shelf.key);
				return true;
			}).map(shelf => ({
				key: shelf.key,
				count: normalizeCount(shelf.count)
			}));
			const defaultTab = raw?.defaultTab === 'shelves' || raw?.defaultTab === 'all' ? raw.defaultTab : shelves.length > 0 ? 'shelves' : 'all';
			return {
				counts,
				newCounts,
				shelves,
				defaultTab
			};
		}
	}

	const SEARCH_DEBOUNCE_MS = 300;
	const SKELETON_TILES = 5;
	const EMPTY_TILES_ON_PAGINATION = 3;
	const SCROLL_THRESHOLD_PX = 60;
	const DISABLE_SCROLLING_CLASS = 'ui-system-dialog__disable-scrolling';
	const CatalogStateMode = Object.freeze({
		Normal: 'normal',
		Empty: 'empty',
		NoAccess: 'no-access'
	});
	function resolveStateMode(stateMode) {
		return Object.values(CatalogStateMode).includes(stateMode) ? stateMode : CatalogStateMode.Normal;
	}
	class CatalogPopup {
		#tabs;
		#pageSize;
		#stateMode;
		#catalogController = null;
		#unsubscribeCatalog = null;
		#unsubscribeItems = null;
		#emptyState;
		#noAccessState;
		#skeleton;
		#positioner;
		#sliderGuard;
		#onCloseHandlers = [];
		#dialog = null;
		#isShown = false;
		#bindNode = null;
		#rootNode = null;
		#view = null;
		#searchTimer = null;
		#ownsScrollLock = false;
		constructor(options) {
			this.#tabs = options.tabs;
			this.#pageSize = options.pageSize;
			this.#stateMode = resolveStateMode(options.stateMode);
			this.#skeleton = new CatalogSkeleton();
			this.#emptyState = new CatalogEmptyState();
			this.#noAccessState = new CatalogNoAccessState();
			this.#positioner = new CatalogPopupPositioner({
				getRootNode: () => this.#rootNode,
				getBindNode: () => this.#bindNode,
				onReposition: () => this.#view?.updateSubtitleClamps()
			});
			this.#sliderGuard = new CatalogPopupSliderGuard({
				getRootNode: () => this.#rootNode
			});
		}
		subscribeOnClose(handler) {
			this.#onCloseHandlers.push(handler);
		}
		isShown() {
			return this.#isShown;
		}
		adoptLoadingPopup(loadingPopup) {
			const popup = loadingPopup?.takeOver(() => this.#fireCloseHandlers());
			if (popup === null || popup === undefined) {
				return false;
			}
			this.#dialog = popup.dialog;
			this.#rootNode = popup.rootNode;
			this.#bindNode = popup.bindNode;
			this.#isShown = true;
			this.#positioner.bind();
			this.#sliderGuard.bind();
			vibecodeconnector_catalogAnalytics.sendCatalogEvent('catalog_open', 'success', this.#bindNode ? vibecodeconnector_catalogAnalytics.sourceFromAnchor(this.#bindNode) : undefined);
			if (this.#hasStateCard()) {
				main_core.Dom.removeClass(this.#rootNode, 'vibecode-catalog-loading__dialog-root');
				this.#setRootContent(this.#renderStateCard());
				this.#enableScrollLock();
			} else {
				main_core.Dom.removeClass(this.#rootNode, 'vibecode-catalog-loading__dialog-root');
				main_core.Dom.addClass(this.#rootNode, 'vibecode-catalog__dialog-root');
				this.#initializePopup();
			}
			this.#syncLayout();
			this.#view?.focusSearch();
			return true;
		}
		show(bindNode) {
			if (bindNode) {
				this.#bindNode = bindNode;
			}
			if (this.#dialog === null) {
				const hasStateCard = this.#hasStateCard();
				this.#rootNode = hasStateCard ? main_core.Tag.render`<div></div>` : main_core.Tag.render`<div class="vibecode-catalog__dialog-root"></div>`;
				this.#resetViewState();
				this.#setRootContent(hasStateCard ? this.#renderStateCard() : this.#skeleton.renderPopup(SKELETON_TILES));
				this.#dialog = new ui_system_dialog.Dialog({
					hasHorizontalPadding: false,
					hasVerticalPadding: false,
					content: this.#rootNode,
					hasCloseButton: true,
					hasOverlay: true,
					disableScrolling: hasStateCard,
					closeByEsc: true,
					closeByClickOutside: true,
					events: {
						onShow: () => {
							this.#isShown = true;
							this.#positioner.bind();
							this.#sliderGuard.bind();
							this.#syncLayout();
							vibecodeconnector_catalogAnalytics.sendCatalogEvent('catalog_open', 'success', this.#bindNode ? vibecodeconnector_catalogAnalytics.sourceFromAnchor(this.#bindNode) : undefined);
						},
						onAfterShow: () => {
							this.#syncLayout();
							this.#view?.focusSearch();
						},
						onHide: () => this.#fireCloseHandlers()
					}
				});
				if (!hasStateCard) {
					this.#initializePopup();
				}
			} else if (this.#isShown) {
				this.#syncLayout();
				this.#view?.focusSearch();
				return;
			}
			this.#dialog.show();
		}

		// a state card is the whole content of the popup: no tabs, no list, no requests
		#hasStateCard() {
			return this.#stateMode !== CatalogStateMode.Normal;
		}
		#renderStateCard() {
			return this.#stateMode === CatalogStateMode.NoAccess ? this.#noAccessState.render() : this.#emptyState.render();
		}
		#invalidateController(controller) {
			void controller.invalidate();
		}
		#initializePopup() {
			if (!this.#rootNode || this.#dialog === null) {
				return;
			}
			this.#resetViewState();
			const controller = new CatalogController({
				tabs: this.#tabs,
				pageSize: this.#pageSize
			});
			this.#catalogController = controller;
			const marketUrl = main_core.Extension.getSettings('vibecodeconnector.catalog').get('marketUrl', null);
			const view = new CatalogPopupView({
				tabs: this.#tabs,
				discoveryState: controller.getListState(),
				onTabSelect: key => {
					sendCatalogAnalytics({
						event: 'click_tab',
						p1: key
					});
					controller.selectNavigation(key);
					// the search covers every tab, so a chip picked during it leaves the search for its tab
					this.#clearSearchTimer();
					if (view.getSearchQuery() !== '') {
						view.clearSearch();
					}
					this.#applySearch();
				},
				onCreateClosed: () => this.#invalidateController(controller),
				onRetryRequested: selection => {
					void controller.retry(selection);
				},
				onOverviewRetryRequested: async () => {
					if (await controller.loadOverview(true)) {
						await controller.loadActive();
					}
				},
				onReaction: (itemId, selected) => {
					void controller.setReaction(itemId, selected);
				},
				onFavoriteToggle: (itemId, selected) => {
					void controller.setFavorite(itemId, selected);
				},
				onPinToggle: (itemId, pinned) => {
					void controller.setPinned(itemId, pinned);
				},
				onItemChanged: (itemId, fields) => controller.updateItem(itemId, fields),
				onItemRenamed: item => {
					void controller.handleItemRenamed(item);
				},
				onItemDeleted: item => controller.handleItemDeleted(item.id),
				onReloadRequested: () => this.#invalidateController(controller),
				onShelfLoadMore: selection => {
					void controller.loadNext(selection);
				},
				onItemActionCommitted: action => controller.handleItemActionCommitted(action),
				onSearchReset: () => {
					this.#clearSearchTimer();
					view.clearSearch();
					this.#applySearch();
					view.focusSearch();
				},
				onSearchInput: () => this.#scheduleSearch(),
				onSearchClear: () => {
					this.#clearSearchTimer();
					this.#applySearch();
				},
				onScroll: () => this.#onMaybeLoadMore(),
				onChatOpen: () => this.close(),
				onMarket: main_core.Type.isStringFilled(marketUrl) ? () => {
					sendCatalogAnalytics({
						event: 'click_tab',
						p1: 'market'
					});
					BX.SidePanel.Instance.open(marketUrl);
				} : undefined,
				useSearch: true,
				initialSkeletonTiles: SKELETON_TILES,
				paginationSkeletonTiles: EMPTY_TILES_ON_PAGINATION
			});
			this.#view = view;
			this.#setRootContent(view.render());
			this.#unsubscribeCatalog = controller.subscribe(state => {
				const errors = [state.overviewError, ...state.groups.map(group => group.error)];
				if (errors.some(error => ['CATALOG_UNAVAILABLE', 'ACCESS_DENIED'].includes(error?.code))) {
					this.#stateMode = CatalogStateMode.NoAccess;
					this.#clearSearchTimer();
					this.#resetViewState();
					main_core.Dom.removeClass(this.#rootNode, 'vibecode-catalog__dialog-root');
					this.#setRootContent(this.#renderStateCard());
					this.#enableScrollLock();
					this.#syncLayout();
					return;
				}
				view.renderDiscovery(state);
				this.#syncLayout();
			});
			this.#unsubscribeItems = controller.subscribeItems(itemIds => {
				view.updateItems(itemIds);
				this.#syncLayout();
			});
			void controller.open();
			this.#syncLayout();
			view.focusSearch();
		}
		close() {
			this.#dialog?.hide();
		}
		#fireCloseHandlers() {
			this.#releaseScrollLock();
			this.#positioner.reset();
			this.#sliderGuard.reset();
			if (this.#searchTimer) {
				clearTimeout(this.#searchTimer);
				this.#searchTimer = null;
			}
			this.#isShown = false;
			this.#resetViewState();
			this.#dialog = null;
			this.#bindNode = null;
			this.#rootNode = null;
			this.#view = null;
			for (const handler of this.#onCloseHandlers) {
				handler();
			}
		}
		#enableScrollLock() {
			if (this.#ownsScrollLock) {
				return;
			}
			main_core.Dom.addClass(document.body, DISABLE_SCROLLING_CLASS);
			this.#ownsScrollLock = true;
		}
		#releaseScrollLock() {
			if (!this.#ownsScrollLock) {
				return;
			}
			main_core.Dom.removeClass(document.body, DISABLE_SCROLLING_CLASS);
			this.#ownsScrollLock = false;
		}
		#setRootContent(content) {
			if (!this.#rootNode) {
				return;
			}
			main_core.Dom.clean(this.#rootNode);
			main_core.Dom.append(content, this.#rootNode);
		}
		#resetViewState() {
			this.#unsubscribeCatalog?.();
			this.#unsubscribeCatalog = null;
			this.#unsubscribeItems?.();
			this.#unsubscribeItems = null;
			this.#catalogController?.destroy();
			this.#catalogController = null;
			this.#view?.destroy();
			this.#view = null;
		}
		#onMaybeLoadMore() {
			if (!this.#catalogController || !this.#view?.isScrollThresholdReached(SCROLL_THRESHOLD_PX)) {
				return;
			}
			for (const group of this.#catalogController.getListState().groups.filter(entry => !['department', 'new', 'popular'].includes(entry.key))) {
				void this.#catalogController.loadNext(group.key);
			}
		}
		#applySearch() {
			this.#catalogController?.setQuery(this.#view?.getSearchQuery() ?? '');
		}
		#scheduleSearch() {
			this.#clearSearchTimer();
			this.#searchTimer = setTimeout(() => {
				this.#searchTimer = null;
				this.#applySearch();
			}, SEARCH_DEBOUNCE_MS);
		}
		#clearSearchTimer() {
			if (this.#searchTimer) {
				clearTimeout(this.#searchTimer);
				this.#searchTimer = null;
			}
		}
		#syncLayout() {
			this.#view?.updateSubtitleClamps();
			this.#positioner.position();
		}
	}

	const DEFAULT_TABS = [{
		id: 'all',
		title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_STATE_ALL')
	}, {
		id: 'mine',
		title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_TAB_MINE')
	}, {
		id: 'shelves',
		title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_TAB_SHELVES')
	}, {
		id: 'favorite',
		title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_STATE_FAVORITE')
	}, {
		id: 'archive',
		title: main_core.Loc.getMessage('VIBECODECONNECTOR_CATALOG_TAB_ARCHIVE')
	}].map(tab => ({
		...tab,
		counter: 0
	}));
	class Catalog {
		#popup = null;
		#tabs;
		#pageSize;
		#onClose = null;
		constructor(options = {}) {
			const previewUserId = main_core.Type.isNumber(options.previewUserId) && options.previewUserId > 0 ? options.previewUserId : null;
			this.#tabs = previewUserId === null ? DEFAULT_TABS : DEFAULT_TABS.map(tab => ({
				...tab,
				extraData: {
					...tab.extraData,
					previewUserId
				}
			}));
			this.#pageSize = main_core.Type.isNumber(options.pageSize) ? options.pageSize : 20;
			this.#onClose = main_core.Type.isFunction(options.onClose) ? options.onClose : null;
		}
		showEmpty(bindNode = null) {
			const popup = new CatalogPopup({
				tabs: [],
				pageSize: 0,
				stateMode: CatalogStateMode.Empty
			});
			popup.show(bindNode);
			return popup;
		}
		show(bindNode = null, loadingPopup = null) {
			this.#openPopup(bindNode, () => new CatalogPopup({
				tabs: this.#tabs,
				pageSize: this.#pageSize
			}), loadingPopup);
		}
		showNoAccess(bindNode = null, loadingPopup = null) {
			this.#openPopup(bindNode, () => new CatalogPopup({
				tabs: [],
				pageSize: 0,
				stateMode: CatalogStateMode.NoAccess
			}), loadingPopup);
		}
		#openPopup(bindNode, createPopup, loadingPopup) {
			if (this.#popup === null) {
				this.#popup = createPopup();
				this.#popup.subscribeOnClose(() => {
					this.#popup = null;
					this.#onClose?.();
				});
				if (loadingPopup !== null && this.#popup.adoptLoadingPopup(loadingPopup)) {
					return;
				}
			}
			this.#popup.show(bindNode);
		}
		close() {
			this.#popup?.close();
		}
	}

	exports.Catalog = Catalog;
	exports.openCatalogAppById = openCatalogAppById;

})(this.BX.Vibecodeconnector = this.BX.Vibecodeconnector || {}, BX, BX.UI.System, BX.SidePanel, BX.UI, BX.UI.Analytics, BX.Vibecodeconnector, BX.Messenger.v2.Lib, BX.Vibecodeconnector.OpenApp, BX.Vibecodeconnector, BX.Event, BX.Main, BX.Vibecodeconnector, BX.UI.IconSet, BX.UI.System.Typography, BX.UI.System, BX.UI.Notification, BX.UI.System, BX.UI, window, window, BX.UI.System.Input, BX, BX.UI, BX.UI.Dialogs, BX.UI.DatePicker, BX.UI.EntitySelector, BX.UI.System.Chip);
//# sourceMappingURL=catalog.bundle.js.map
