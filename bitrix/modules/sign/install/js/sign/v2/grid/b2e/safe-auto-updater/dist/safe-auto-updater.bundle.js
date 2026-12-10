/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
this.BX.Sign.V2.Grid = this.BX.Sign.V2.Grid || {};
(function (exports, main_core, main_core_events, ui_notification, ui_a11y) {
	'use strict';

	class ErrorNotification {
		#balloon;
		#container;
		#closeButton;
		#gridContainer;
		#onClose;
		#returnFocus = null;
		#restoreFocus = false;
		#hovered = false;
		#closed = false;
		#restoringFocus = false;
		constructor(balloon, gridContainer, onClose) {
			this.#balloon = balloon;
			this.#container = balloon.getContainer();
			this.#closeButton = balloon.getCloseButton();
			this.#gridContainer = gridContainer;
			this.#onClose = onClose;
			this.#hovered = this.#container.matches(':hover');
			main_core.Dom.attr(this.#closeButton, {
				role: 'button',
				tabindex: '0',
				'aria-label': main_core.Loc.getMessage('JS_CORE_WINDOW_CLOSE'),
				'data-testid': 'sign-safe-auto-update-error-close'
			});
			main_core.Dom.addClass(this.#closeButton, 'sign-safe-auto-update-error__close');
			main_core.Event.bind(this.#closeButton, 'keydown', this.#handleKeyDown);
			main_core.Event.bind(this.#closeButton, 'click', this.#handleCloseClick, true);
			main_core.Event.bind(this.#container, 'focusin', this.#handleFocusIn);
			main_core.Event.bind(this.#container, 'focusout', this.#handleFocusOut);
			main_core.Event.bind(this.#container, 'mouseenter', this.#handleMouseEnter);
			main_core.Event.bind(this.#container, 'mouseleave', this.#handleMouseLeave);
			balloon.addEvent('onClose', this.#handleClose);
			this.#updateAutoHide();
		}
		dispose() {
			if (this.#closed) {
				return;
			}
			this.#restoreFocus = false;
			this.#balloon.setState(ui_notification.State.OPENING);
			this.#balloon.close();
		}
		repeat(options) {
			const active = this.#container.ownerDocument.activeElement;
			const focused = main_core.Type.isElementNode(active) && this.#container.contains(active);
			ui_notification.Center.notify({
				...options,
				autoHide: !this.#hovered && !focused,
				blinkOnUpdate: false
			});
			if (focused && this.#container.ownerDocument.activeElement !== active) {
				this.#restoringFocus = true;
				ui_a11y.FocusNavigator.restoreFocus(active, {
					preventScroll: true
				});
				this.#restoringFocus = false;
			}
			this.#updateAutoHide();
		}
		#updateAutoHide() {
			const autoHide = !this.#hovered && !this.#container.contains(this.#container.ownerDocument.activeElement);
			this.#balloon.setAutoHide(autoHide);
			this.#balloon.deactivateAutoHide();
			if (autoHide && this.#balloon.getState() === ui_notification.State.OPEN) {
				this.#balloon.activateAutoHide();
			}
		}
		#handleFocusIn = event => {
			const previous = event.relatedTarget;
			if (!this.#restoringFocus && main_core.Type.isElementNode(previous) && !this.#container.contains(previous)) {
				this.#returnFocus = previous;
			}
			this.#updateAutoHide();
		};
		#handleFocusOut = event => {
			if (!main_core.Type.isElementNode(event.relatedTarget) || !this.#container.contains(event.relatedTarget)) {
				this.#balloon.setAutoHide(!this.#hovered);
				this.#balloon.deactivateAutoHide();
				if (!this.#hovered && this.#balloon.getState() === ui_notification.State.OPEN) {
					this.#balloon.activateAutoHide();
				}
			}
		};
		#handleMouseEnter = () => {
			this.#hovered = true;
			this.#updateAutoHide();
		};
		#handleMouseLeave = () => {
			this.#hovered = false;
			this.#updateAutoHide();
		};
		#handleKeyDown = event => {
			if (event.key === 'Enter' || event.key === ' ') {
				event.preventDefault();
				if (!event.repeat) {
					this.#closeButton.click();
				}
			}
		};
		#handleCloseClick = () => {
			this.#restoreFocus = this.#container.contains(this.#container.ownerDocument.activeElement);
			main_core.Event.bind(this.#container.ownerDocument, 'focusin', this.#handleClosingFocus);
		};
		#handleClosingFocus = event => {
			if (!this.#container.contains(event.target)) {
				this.#restoreFocus = false;
			}
		};
		#handleClose = () => {
			this.#closed = true;
			main_core.Event.unbind(this.#closeButton, 'keydown', this.#handleKeyDown);
			main_core.Event.unbind(this.#closeButton, 'click', this.#handleCloseClick, true);
			main_core.Event.unbind(this.#container, 'focusin', this.#handleFocusIn);
			main_core.Event.unbind(this.#container, 'focusout', this.#handleFocusOut);
			main_core.Event.unbind(this.#container, 'mouseenter', this.#handleMouseEnter);
			main_core.Event.unbind(this.#container, 'mouseleave', this.#handleMouseLeave);
			main_core.Event.unbind(this.#container.ownerDocument, 'focusin', this.#handleClosingFocus);
			this.#balloon.removeEvent('onClose', this.#handleClose);
			this.#onClose(this);
			if (this.#restoreFocus && ui_a11y.FocusNavigator.isFocusLost(this.#container)) {
				if (this.#returnFocus && ui_a11y.InteractivityChecker.isFocusable(this.#returnFocus) && !ui_a11y.InteractivityChecker.isDisabled(this.#returnFocus)) {
					ui_a11y.FocusNavigator.restoreFocus(this.#returnFocus, {
						preventScroll: true
					});
				} else if (ui_a11y.InteractivityChecker.isVisible(this.#gridContainer)) {
					ui_a11y.FocusNavigator.focusFirst(this.#gridContainer, {
						preventScroll: true,
						accept: element => !ui_a11y.InteractivityChecker.isDisabled(element)
					});
				}
			}
			this.#returnFocus = null;
		};
	}

	const REQUEST_DEADLINE = 60000;
	const ERROR_NOTIFICATION = 'sign-safe-auto-update-error';
	function getParentAjax() {
		try {
			const parentWindow = window.parent;
			const parentAjax = parentWindow.BX?.ajax ?? null;
			return main_core.Type.isFunction(parentAjax?.UpdatePageData) ? parentAjax : null;
		} catch {
			return null;
		}
	}
	function getGrid(gridId) {
		const manager = main_core.Reflection.getClass('BX.Main.gridManager');
		return manager?.getInstanceById(gridId) ?? null;
	}
	class SafeAutoUpdater {
		static #instances = new Map();
		#grid;
		#container;
		#navigationKey;
		#generation = 0;
		#dirty = false;
		#disposed = false;
		#paused = false;
		#attempt = null;
		#deadline = null;
		#scheduled = null;
		#manualRequests = new Map();
		#completedRequests = new WeakSet();
		#notification = null;
		constructor({
			gridId,
			navigationKey
		}) {
			const grid = getGrid(gridId);
			if (!grid) {
				throw new Error(`Grid ${gridId} is not initialized`);
			}
			SafeAutoUpdater.#instances.get(gridId)?.dispose();
			this.#grid = grid;
			this.#container = grid.getContainer();
			this.#navigationKey = navigationKey;
			SafeAutoUpdater.#instances.set(gridId, this);
			this.#subscribeGridEvents();
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onCloseComplete', this.#handleSliderClose);
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onOpenComplete', this.#handleSliderOpen);
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onDestroy', this.#handleSliderDestroy);
			main_core.Event.bind(window, 'pagehide', this.#handlePageHide);
			main_core.Event.bind(window, 'pageshow', this.#handlePageShow);
		}
		refresh() {
			if (this.#disposed || this.#paused) {
				return;
			}
			this.#dirty = true;
			this.#schedule();
		}
		dispose() {
			if (this.#disposed) {
				return;
			}
			this.#disposed = true;
			this.#stop();
			this.#clearManualRequests();
			this.#unsubscribeGridEvents();
			main_core_events.EventEmitter.unsubscribe('SidePanel.Slider:onCloseComplete', this.#handleSliderClose);
			main_core_events.EventEmitter.unsubscribe('SidePanel.Slider:onOpenComplete', this.#handleSliderOpen);
			main_core_events.EventEmitter.unsubscribe('SidePanel.Slider:onDestroy', this.#handleSliderDestroy);
			main_core.Event.unbind(window, 'pagehide', this.#handlePageHide);
			main_core.Event.unbind(window, 'pageshow', this.#handlePageShow);
			SafeAutoUpdater.#instances.delete(this.#grid.getId());
		}
		#subscribeGridEvents() {
			main_core_events.EventEmitter.subscribe('Grid::beforeRequest', this.#handleBeforeRequest);
			main_core_events.EventEmitter.subscribe('onAjaxSuccess', this.#handleAjaxApplied);
			main_core_events.EventEmitter.subscribe('onAjaxSuccessFinish', this.#handleAjaxSuccess);
			main_core_events.EventEmitter.subscribe('onAjaxFailure', this.#handleAjaxFailure);
		}
		#unsubscribeGridEvents() {
			main_core_events.EventEmitter.unsubscribe('Grid::beforeRequest', this.#handleBeforeRequest);
			main_core_events.EventEmitter.unsubscribe('onAjaxSuccess', this.#handleAjaxApplied);
			main_core_events.EventEmitter.unsubscribe('onAjaxSuccessFinish', this.#handleAjaxSuccess);
			main_core_events.EventEmitter.unsubscribe('onAjaxFailure', this.#handleAjaxFailure);
		}
		#schedule() {
			if (this.#disposed || this.#paused || this.#scheduled !== null || this.#attempt || this.#manualRequests.size > 0 || !this.#dirty) {
				return;
			}
			this.#scheduled = setTimeout(() => {
				this.#scheduled = null;
				if (this.#isAlive() && !this.#paused && this.#manualRequests.size === 0 && this.#dirty) {
					this.#start();
				}
			}, 0);
		}
		#start() {
			this.#dirty = false;
			const attempt = {
				generation: this.#generation,
				xhr: null
			};
			this.#attempt = attempt;
			this.#deadline = setTimeout(() => this.#fail(attempt), REQUEST_DEADLINE);
			try {
				attempt.xhr = main_core.ajax({
					url: this.#getUrl(),
					method: 'GET',
					dataType: 'html',
					processData: false,
					timeout: 30,
					headers: [{
						name: 'X-Ajax-Grid-UID',
						value: this.#grid.getAjaxId()
					}, {
						name: 'X-Ajax-Grid-Req',
						value: JSON.stringify({
							action: 'showpage'
						})
					}],
					onsuccess: html => this.#accept(attempt, html),
					onfailure: () => this.#fail(attempt)
				});
				if (!attempt.xhr) {
					this.#fail(attempt);
				}
			} catch {
				this.#fail(attempt);
			}
		}
		#getUrl() {
			const url = new URL(this.#grid.baseUrl, window.location.href);
			const parameterNames = [...url.searchParams.keys()];
			for (const name of parameterNames) {
				if (['apply_filter', 'clear_nav', 'mode', 'ncc'].includes(name) || name.startsWith('selectedIds') || name.startsWith('selectedFolderIds')) {
					url.searchParams.delete(name);
				}
			}
			url.searchParams.set(this.#navigationKey, `page-${Math.max(1, this.#grid.getCurrentPage())}`);
			url.searchParams.set('sessid', main_core.Loc.getMessage('bitrix_sessid') ?? '');
			url.searchParams.set('internal', 'true');
			url.searchParams.set('grid_id', this.#grid.getId());
			url.searchParams.set('grid_action', 'showpage');
			url.searchParams.set('bxajaxid', this.#grid.getAjaxId());
			return url.toString();
		}
		#accept(attempt, html) {
			if (!this.#isCurrent(attempt)) {
				this.#finish(attempt);
				return;
			}
			try {
				const parsed = BX.processHTML(html);
				const response = main_core.Dom.create('div', {
					html: parsed.HTML
				});
				const container = response.querySelector(`#${CSS.escape(this.#grid.getContainerId())}`);
				const tableClass = this.#grid.settings.get('classTable');
				if (!container?.querySelector(`table.${CSS.escape(tableClass)}`)) {
					this.#fail(attempt);
					return;
				}
				const GridDataReader = main_core.Reflection.getClass('BX.Grid.Data');
				const data = new GridDataReader(this.#grid);
				data.response = container;
				const resources = [...parsed.STYLE, ...parsed.SCRIPT.filter(script => !script.isInternal).map(script => script.JS)];
				const apply = () => {
					if (!this.#isCurrent(attempt)) {
						this.#finish(attempt);
						return;
					}
					try {
						main_core_events.EventEmitter.emit('BX.Main.Grid:onBeforeReload', [this.#grid]);
						if (!this.#isCurrent(attempt)) {
							this.#finish(attempt);
							return;
						}
						this.#apply(data);
						const scripts = parsed.SCRIPT.filter(script => script.isInternal);
						this.#runResponseScripts(scripts);
						this.#grid.adjustEmptyTable(data.getBodyRows());
						main_core_events.EventEmitter.emit('Grid::updated', [this.#grid]);
						if (this.#grid.getParam('ALLOW_PIN_HEADER')) {
							this.#grid.getPinHeader()._onGridUpdate();
						}
						this.#finish(attempt);
					} catch {
						this.#fail(attempt);
					}
				};
				if (resources.length > 0) {
					BX.load(resources, apply, document, () => this.#fail(attempt));
				} else {
					apply();
				}
			} catch {
				this.#fail(attempt);
			}
		}
		#runResponseScripts(scripts) {
			const parentAjax = getParentAjax();
			if (!parentAjax) {
				main_core.ajax.processScripts(scripts);
				return;
			}
			const updatePageData = parentAjax.UpdatePageData;
			parentAjax.UpdatePageData = () => {};
			try {
				main_core.ajax.processScripts(scripts);
			} finally {
				parentAjax.UpdatePageData = updatePageData;
			}
		}
		#apply(data) {
			const grid = this.#grid;
			const updater = grid.getUpdater();
			grid.getRows().reset();
			updater.updateContainer(data.getContainer());
			updater.updateHeadRows(data.getHeadRows());
			updater.updateBodyRows(data.getBodyRows());
			updater.updateFootRows(data.getFootRows());
			updater.updatePagination(data.getPagination());
			updater.updateMoreButton(data.getMoreButton());
			updater.updateCounterTotal(data.getCounterTotal());
			grid.bindOnRowEvents();
			grid.bindOnMoreButtonEvents();
			grid.bindOnClickPaginationLinks();
			grid.bindOnClickHeader();
			grid.bindOnCheckAll();
			grid.updateCounterDisplayed();
			grid.updateCounterSelected();
			grid.disableActionsPanel();
			grid.disableForAllCounter();
			if (grid.getParam('SHOW_ACTION_PANEL')) {
				updater.updateGroupActions(data.getActionPanel());
			}
			if (grid.getParam('ALLOW_COLUMNS_SORT')) {
				grid.colsSortable.reinit();
			}
			if (grid.getParam('ALLOW_ROWS_SORT')) {
				grid.rowsSortable.reinit();
			}
			if (main_core.Dom.hasClass(grid.getTable(), grid.settings.get('classTableFade'))) {
				grid.tableUnfade();
			}
		}
		#isAlive() {
			return !this.#disposed && this.#container.isConnected && getGrid(this.#grid.getId()) === this.#grid && this.#grid.getContainer() === this.#container;
		}
		#isCurrent(attempt) {
			return this.#isAlive() && !this.#paused && this.#attempt === attempt && this.#generation === attempt.generation && this.#manualRequests.size === 0;
		}
		#fail(attempt) {
			if (this.#isCurrent(attempt)) {
				const message = main_core.Loc.getMessage('SIGN_V2_GRID_SAFE_AUTO_UPDATE_ERROR') ?? '';
				this.#notify(main_core.Text.encode(message));
				ui_a11y.LiveAnnouncer.announce(message);
			}
			this.#finish(attempt);
		}
		#notify(content) {
			const options = {
				content,
				category: ERROR_NOTIFICATION,
				testId: ERROR_NOTIFICATION
			};
			if (this.#notification) {
				this.#notification.repeat(options);
				return;
			}
			const balloon = ui_notification.Center.notify(options);
			if (balloon) {
				this.#notification = new ErrorNotification(balloon, this.#container, notification => {
					if (this.#notification === notification) {
						this.#notification = null;
					}
				});
			}
		}
		#finish(attempt) {
			if (this.#attempt === attempt) {
				this.#clearDeadline();
				this.#attempt = null;
				this.#schedule();
			}
		}
		#clearDeadline() {
			if (this.#deadline !== null) {
				clearTimeout(this.#deadline);
				this.#deadline = null;
			}
		}
		#cancel() {
			this.#generation++;
			const attempt = this.#attempt;
			this.#attempt = null;
			this.#clearDeadline();
			attempt?.xhr?.abort();
		}
		#stop() {
			this.#notification?.dispose();
			this.#dirty = false;
			if (this.#scheduled !== null) {
				clearTimeout(this.#scheduled);
				this.#scheduled = null;
			}
			this.#cancel();
		}
		#handleBeforeRequest = event => {
			const [, request] = event.getData();
			if (request.gridId !== this.#grid.getId() || request.cancelRequest) {
				return;
			}
			this.#manualRequests.set(request, setTimeout(() => this.#forgetManualRequest(request), REQUEST_DEADLINE));
			this.#cancel();
			queueMicrotask(() => {
				if (request.cancelRequest) {
					this.#forgetManualRequest(request);
				}
			});
		};
		#handleAjaxApplied = event => {
			const [, config] = event.getData();
			if (this.#isOwnGridRequest(config)) {
				this.#discardAttempt();
			}
		};
		#handleAjaxSuccess = event => {
			const [config] = event.getData();
			this.#completeManualRequest(config);
		};
		#handleAjaxFailure = event => {
			const config = event.getData()[2];
			this.#completeManualRequest(config);
		};
		#isOwnGridRequest(config) {
			if (!config || config.processData === false) {
				return false;
			}
			const url = new URL(config.url, window.location.href);
			return url.searchParams.get('grid_id') === this.#grid.getId() && (config.headers?.some(header => header.name === 'X-Ajax-Grid-UID' && header.value === this.#grid.getAjaxId()) ?? false);
		}
		#completeManualRequest(config) {
			if (!this.#isOwnGridRequest(config) || this.#completedRequests.has(config)) {
				return;
			}
			this.#completedRequests.add(config);
			this.#discardAttempt();
			const request = this.#manualRequests.keys().next().value;
			if (request) {
				this.#forgetManualRequest(request);
			} else {
				this.#schedule();
			}
		}
		#discardAttempt() {
			if (this.#attempt === null) {
				return;
			}
			this.#dirty = true;
			this.#cancel();
		}
		#forgetManualRequest(request) {
			const deadline = this.#manualRequests.get(request);
			if (deadline === undefined) {
				return;
			}
			clearTimeout(deadline);
			this.#manualRequests.delete(request);
			this.#schedule();
		}
		#clearManualRequests() {
			for (const deadline of this.#manualRequests.values()) {
				clearTimeout(deadline);
			}
			this.#manualRequests.clear();
		}
		#isOwnSlider(event) {
			const [sliderEvent] = event.getData();
			const slider = sliderEvent.getSlider();
			return slider.getFrameWindow() === window || slider.getContentContainer().contains(this.#container);
		}
		#handleSliderClose = event => {
			if (this.#isOwnSlider(event)) {
				this.#paused = true;
				this.#stop();
			}
		};
		#handleSliderOpen = event => {
			if (this.#isOwnSlider(event)) {
				this.#paused = false;
			}
		};
		#handleSliderDestroy = event => {
			if (this.#isOwnSlider(event)) {
				this.dispose();
			}
		};
		#handlePageHide = () => {
			this.#paused = true;
			this.#stop();
		};
		#handlePageShow = () => {
			this.#paused = false;
		};
	}

	exports.SafeAutoUpdater = SafeAutoUpdater;

})(this.BX.Sign.V2.Grid.B2e = this.BX.Sign.V2.Grid.B2e || {}, BX, BX.Event, BX.UI.Notification, BX.UI.Accessibility);
//# sourceMappingURL=safe-auto-updater.bundle.js.map
