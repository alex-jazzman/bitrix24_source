/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, main_core, main_popup, ui_iconSet_api_core, ui_iconSet_main, ui_a11y, ui_buttons, ui_cnt) {
	'use strict';

	class Mouse {
		#needTo = new WeakSet();
		#needCount = 0;
		#delta = {
			top: 0,
			left: 0
		};
		#position = {
			top: 0,
			left: 0
		};
		need(needTo) {
			if (this.#needTo.has(needTo)) {
				return;
			}
			this.#needTo.add(needTo);
			this.#needCount++;
			main_core.Event.bind(window, 'mousemove', this.#update);
		}
		notNeed(needTo) {
			if (!this.#needTo.has(needTo)) {
				return;
			}
			this.#needTo.delete(needTo);
			this.#needCount--;
			if (this.#needCount === 0) {
				main_core.Event.unbind(window, 'mousemove', this.#update);
			}
		}
		getPosition() {
			return this.#position;
		}
		getDelta() {
			return this.#delta;
		}
		#update = event => {
			const position = {
				top: event.clientY + window.scrollY,
				left: event.clientX + window.scrollX
			};
			this.#delta = {
				top: position.top - this.#position.top,
				left: position.left - this.#position.left
			};
			this.#position = position;
		};
	}
	const mouse = new Mouse();

	const MenuItemDesign = Object.freeze({
		Default: 'default',
		Accent1: 'accent-1',
		Accent2: 'accent-2',
		Alert: 'alert',
		Copilot: 'copilot',
		Disabled: 'disabled',
		BitrixGPT: 'bitrix-gpt'
	});
	const MenuSectionDesign = Object.freeze({
		Default: 'default',
		Accent: 'accent'
	});
	const MenuRichHeaderDesign = Object.freeze({
		Default: 'default',
		Copilot: 'copilot'
	});

	const withConsumerEvents = (own, events) => {
		if (!events) {
			return [own];
		}
		return main_core.Type.isArray(events) ? [own, ...events] : [own, events];
	};

	const defaultItemOptions = {
		closeOnSubItemClick: true
	};
	class MenuItem {
		#options;
		#callbacks;
		#subMenu = null;
		#element;
		#action;
		#showTimeout;
		#closeTimeout;
		#subMenuHovered;
		#subMenuOutdated = false;
		#appliedDatasetKeys = [];
		constructor(options, callbacks) {
			this.#options = {
				...defaultItemOptions,
				...options
			};
			this.#callbacks = callbacks;
		}
		update(options) {
			this.#options = {
				...defaultItemOptions,
				...options
			};
			this.#syncSubMenu();
			if (this.#element) {
				this.#refreshElement();
			}
		}
		getOptions() {
			return this.#options;
		}
		getSubMenu() {
			return this.#subMenu;
		}
		getActionElement() {
			return this.#action;
		}
		render() {
			if (this.#element) {
				return this.#element;
			}
			const uiButtonOptions = this.#options.uiButtonOptions;
			this.#action = uiButtonOptions ? new ui_buttons.Button(uiButtonOptions).render() : main_core.Tag.render`
				<button
					class="ui-popup-menu-item-action"
					title="${main_core.Text.encode(this.#options.title ?? '')}"
					onclick="${this.#handleClick}"
					onmouseenter="${this.#onMouseEnter}"
					onmouseleave="${this.#onMouseLeave}"
				>${this.#renderHeader()}${this.#renderButtons()}</button>
			`;
			this.#element = main_core.Tag.render`
			<div class="${this.#getClassName()}" role="none">
				${this.#action}
			</div>
		`;
			this.#applyAccessibilityAttributes();
			this.#applyDataset();
			return this.#element;
		}
		isDisabled() {
			return this.#options.disabled === true || this.#options.design === MenuItemDesign.Disabled;
		}
		#getClassName() {
			const isUiButton = this.#options.uiButtonOptions ? ' --is-ui-button' : '';
			const design = this.#options.design ? ` --${this.#options.design}` : '';
			const disabled = this.isDisabled() && this.#options.design !== MenuItemDesign.Disabled ? ` --${MenuItemDesign.Disabled}` : '';
			return `ui-popup-menu-item${isUiButton}${design}${disabled}`;
		}
		#applyAccessibilityAttributes() {
			const action = this.#action;
			const isCheckbox = main_core.Type.isBoolean(this.#options.isSelected);
			action.setAttribute('role', isCheckbox ? 'menuitemcheckbox' : 'menuitem');
			if (isCheckbox) {
				action.setAttribute('aria-checked', this.#options.isSelected ? 'true' : 'false');
			}
			if (this.#options.subMenu) {
				action.setAttribute('aria-haspopup', 'menu');
				action.setAttribute('aria-expanded', 'false');
			}
			if (this.isDisabled()) {
				action.setAttribute('aria-disabled', 'true');
			}
		}
		#applyDataset() {
			if (this.#options.uiButtonOptions) {
				return;
			}
			const dataset = main_core.Type.isPlainObject(this.#options.dataset) ? {
				...this.#options.dataset
			} : {};
			if (main_core.Type.isStringFilled(this.#options.id) && !('testid' in dataset)) {
				dataset.testid = this.#options.id;
			}
			const map = this.#action.dataset;
			this.#appliedDatasetKeys.forEach(key => {
				delete map[key];
			});
			this.#appliedDatasetKeys = [];
			Object.entries(dataset).forEach(([key, value]) => {
				if (main_core.Type.isNil(value)) {
					return;
				}
				map[key] = value;
				this.#appliedDatasetKeys.push(key);
			});
		}
		#handleClick = () => {
			this.#options.onClick?.();
		};
		#syncSubMenu() {
			if (!this.#options.subMenu) {
				clearTimeout(this.#showTimeout);
				clearTimeout(this.#closeTimeout);
			}
			if (!this.#subMenu) {
				return;
			}
			const shown = Boolean(this.#subMenu.getPopup()?.isShown());
			if (shown && this.#options.subMenu && this.#subMenu.getOptions().closeOnItemClick === false) {
				this.#subMenu.updateItems(this.#prepareSubMenuItemsOptions());
				this.#subMenuOutdated = true;
				return;
			}
			clearTimeout(this.#showTimeout);
			clearTimeout(this.#closeTimeout);
			this.#subMenu.destroy();
			this.#forgetSubMenu();
		}
		#refreshElement() {
			const hovered = main_core.Dom.hasClass(this.#element, '--hovered') ? ' --hovered' : '';
			this.#element.className = `${this.#getClassName()}${hovered}`;
			this.#action.setAttribute('title', this.#options.title ?? '');
			main_core.Dom.clean(this.#action);
			main_core.Dom.append(this.#renderHeader(), this.#action);
			main_core.Dom.append(this.#renderButtons(), this.#action);
			['aria-checked', 'aria-haspopup', 'aria-expanded', 'aria-disabled'].forEach(name => this.#action.removeAttribute(name));
			this.#applyAccessibilityAttributes();
			if (this.#subMenu?.getPopup()?.isShown()) {
				this.#action.setAttribute('aria-expanded', 'true');
			}
			this.#applyDataset();
		}
		showSubMenu = (options = {}) => {
			if (this.isDisabled()) {
				return;
			}
			if (this.#subMenuOutdated && !this.#subMenu?.getPopup()?.isShown()) {
				this.#subMenu?.destroy();
				this.#forgetSubMenu();
			}
			clearTimeout(this.#showTimeout);
			clearTimeout(this.#closeTimeout);
			this.#subMenuHovered = false;
			if (!this.#subMenu) {
				const subMenuOptions = {
					...this.#options.subMenu,
					parentItem: this.#action,
					onCloseAll: this.#callbacks.onCloseAll,
					onSubItemClick: this.#onDeepItemClick,
					hasTreeFocus: this.#callbacks.hasTreeFocus,
					targetContainer: this.#callbacks.getTargetContainer(),
					autoHide: false,
					items: this.#prepareSubMenuItemsOptions(),
					offsetLeft: this.#element.offsetWidth,
					offsetTop: -this.#element.offsetHeight,
					bindOptions: {
						forceBindPosition: true,
						forceTop: true,
						forceLeft: true
					},
					events: withConsumerEvents({
						onFirstShow: this.#onFirstShow,
						onShow: this.#onShow,
						onClose: this.#onClose,
						onDestroy: this.#onSubMenuDestroy
					}, this.#options.subMenu?.events)
				};
				this.#subMenu = new Menu(subMenuOptions);
			}
			this.#subMenu.show(this.#element, {
				viaKeyboard: options.viaKeyboard === true
			});
		};
		#prepareSubMenuItemsOptions() {
			const items = this.#options.subMenu?.items ?? [];
			return items.map(itemOptions => {
				if (!itemOptions) {
					return null;
				}
				return {
					...itemOptions,
					onClick: () => this.#onSubMenuItemClick(itemOptions)
				};
			});
		}
		adjustSubMenu = () => {
			const popup = this.#subMenu?.getPopup();
			if (!popup?.isShown()) {
				return;
			}
			let offsetLeft = this.#element.offsetWidth;
			let offsetTop = -this.#element.offsetHeight;
			popup.setOffset({
				offsetLeft,
				offsetTop
			});
			popup.adjustPosition();
			const targetContainer = this.#callbacks.getTargetContainer();
			const targetIsBody = targetContainer === document.body;
			const targetRect = {
				...targetContainer.getBoundingClientRect().toJSON(),
				...(targetIsBody ? {
					top: 0
				} : null),
				...(targetIsBody ? {
					right: window.innerWidth
				} : null),
				...(targetIsBody ? {
					bottom: window.innerHeight
				} : null),
				...(targetIsBody ? {
					left: 0
				} : null)
			};
			let popupRect = popup.getPopupContainer().getBoundingClientRect();
			if (popupRect.right >= targetRect.right) {
				offsetLeft = -popupRect.width;
			}
			if (popupRect.bottom >= targetRect.bottom) {
				offsetTop = -popupRect.height;
			}
			popup.setOffset({
				offsetLeft,
				offsetTop
			});
			popup.adjustPosition();
			popupRect = popup.getPopupContainer().getBoundingClientRect();
			if (popupRect.left <= targetRect.left) {
				offsetLeft = this.#element.offsetWidth;
			}
			if (popupRect.top <= targetRect.top) {
				offsetTop = -this.#element.offsetHeight;
			}
			popup.setOffset({
				offsetLeft,
				offsetTop
			});
			popup.adjustPosition();
		};
		closeSubMenu = () => {
			clearTimeout(this.#showTimeout);
			this.#subMenu?.close();
		};
		closeSubMenuWithTimeout() {
			clearTimeout(this.#closeTimeout);
			this.#closeTimeout = setTimeout(this.closeSubMenu, 200);
		}
		destroy() {
			clearTimeout(this.#showTimeout);
			clearTimeout(this.#closeTimeout);
			this.#subMenu?.destroy();
		}
		#onMouseEnter = () => {
			if (this.isDisabled()) {
				return;
			}
			this.#subMenuHovered = false;
			this.#callbacks.onMouseEnter?.();
			if (this.#options.subMenu) {
				clearTimeout(this.#closeTimeout);
				this.#showTimeout = setTimeout(this.showSubMenu, 200);
			}
		};
		#onMouseLeave = event => {
			clearTimeout(this.#showTimeout);
			const subMenuContainer = this.#subMenu?.getPopupContainer();
			if (!this.#subMenuHovered && subMenuContainer && !subMenuContainer.contains(event.relatedTarget)) {
				const subMenuLeft = subMenuContainer.getBoundingClientRect().left + window.scrollX;
				const distance = mouse.getPosition().left - subMenuLeft;
				const distanceDelta = Math.abs(distance) - Math.abs(distance + mouse.getDelta().left);
				if (distanceDelta <= 1) {
					this.closeSubMenu();
				} else {
					this.closeSubMenuWithTimeout();
				}
			}
		};
		#onSubMenuItemClick(item) {
			item.onClick?.();
			if (!item.subMenu) {
				this.#onDeepItemClick();
			}
		}
		#onDeepItemClick = () => {
			if (this.#options.closeOnSubItemClick) {
				this.#callbacks.onSubMenuItemClick?.();
			}
		};
		#onFirstShow = () => {
			main_core.Event.bind(this.#subMenu.getPopupContainer(), 'mouseenter', () => {
				clearTimeout(this.#closeTimeout);
				this.#subMenuHovered = true;
			});
		};
		#onShow = () => {
			this.adjustSubMenu();
			main_core.Dom.addClass(this.#element, '--hovered');
			mouse.need(this);
		};
		#onClose = () => {
			main_core.Dom.removeClass(this.#element, '--hovered');
			mouse.notNeed(this);
		};
		#onSubMenuDestroy = () => {
			this.#onClose();
			this.#forgetSubMenu();
		};
		#forgetSubMenu() {
			this.#subMenu = null;
			this.#subMenuOutdated = false;
		}
		#renderHeader() {
			return main_core.Tag.render`
			<div class="ui-popup-menu-item-header">
				${this.#renderTitle()}
				${this.#renderSubtitle()}
			</div>
		`;
		}
		#renderTitle() {
			return main_core.Tag.render`
			<div class="ui-popup-menu-item-title">
				${this.#renderLock()}
				<div class="ui-popup-menu-item-title-text">${main_core.Text.encode(this.#options.title)}</div>
				${this.#renderBadgeText()}
			</div>
		`;
		}
		#renderLock() {
			if (!this.#options.isLocked) {
				return '';
			}
			return main_core.Tag.render`
			<div class="ui-popup-menu-item-lock" aria-hidden="true">
				<div class="ui-icon-set --${ui_iconSet_api_core.Outline.LOCK_L}"></div>
			</div>
		`;
		}
		#renderBadgeText() {
			if (!main_core.Type.isStringFilled(this.#options.badgeText?.title)) {
				return '';
			}
			const badge = main_core.Tag.render`
			<div class="ui-popup-menu-item-badge-text">
				${main_core.Text.encode(this.#options.badgeText.title)}
			</div>
		`;
			const {
				color
			} = this.#options.badgeText;
			if (main_core.Type.isStringFilled(color)) {
				main_core.Dom.style(badge, '--badge-color', color);
			}
			return badge;
		}
		#renderSubtitle() {
			if (!main_core.Type.isStringFilled(this.#options.subtitle)) {
				return '';
			}
			return main_core.Tag.render`
			<div class="ui-popup-menu-item-subtitle">${main_core.Text.encode(this.#options.subtitle)}</div>
		`;
		}
		#renderButtons() {
			return main_core.Tag.render`
			<div class="ui-popup-menu-item-buttons">
				${this.#renderCheck()}
				${this.#renderExtra()}
				${this.#renderCounter()}
				${this.#renderIcon()}
				${this.#renderArrow()}
			</div>
		`;
		}
		#renderCheck() {
			if (!main_core.Type.isBoolean(this.#options.isSelected)) {
				return '';
			}
			if (!this.#options.isSelected) {
				return main_core.Tag.render`
				<div class="ui-popup-menu-item-check" aria-hidden="true"></div>
			`;
			}
			return main_core.Tag.render`
			<div class="ui-popup-menu-item-check" aria-hidden="true">
				<div class="ui-icon-set --${ui_iconSet_api_core.Outline.CHECK_L}"></div>
			</div>
		`;
		}
		#renderExtra() {
			if (!this.#options.extraIcon) {
				return '';
			}
			const extra = main_core.Tag.render`
			<div class="ui-popup-menu-item-extra ${this.#options.extraIcon.isSelected ? '--selected' : ''}">
				<div class="ui-icon-set --${this.#options.extraIcon.icon}"></div>
			</div>
		`;
			main_core.Event.bind(extra, 'click', event => {
				this.#options.extraIcon.onClick();
				event.stopPropagation();
			}, true);
			return extra;
		}
		#renderCounter() {
			if (!this.#options.counter) {
				return '';
			}
			if (!this.#options.counter.value) {
				return main_core.Tag.render`
				<div class="ui-popup-menu-item-counter" aria-hidden="true"></div>
			`;
			}
			return main_core.Tag.render`
			<div class="ui-popup-menu-item-counter">
				${new ui_cnt.Counter({
			color: ui_cnt.CounterColor.DANGER,
			...this.#options.counter
		}).render()}
			</div>
		`;
		}
		#renderIcon() {
			if (this.#options.icon) {
				return main_core.Tag.render`
				<div class="ui-popup-menu-item-icon" aria-hidden="true">
					<div class="ui-icon-set --${this.#options.icon}"></div>
				</div>
			`;
			}
			if (this.#options.svg) {
				return main_core.Tag.render`
				<div class="ui-popup-menu-item-svg" aria-hidden="true">
					${this.#options.svg}
				</div>
			`;
			}
			return '';
		}
		#renderArrow() {
			if (!this.#options.subMenu) {
				return '';
			}
			return main_core.Tag.render`
			<div class="ui-popup-menu-item-arrow" aria-hidden="true">
				<div class="ui-icon-set --${ui_iconSet_api_core.Outline.CHEVRON_RIGHT_L}"></div>
			</div>
		`;
		}
	}

	const activateByKey = (event, target) => {
		if (event.key !== 'Enter' && event.key !== ' ') {
			return false;
		}
		event.preventDefault();
		target.click();
		return true;
	};

	const ITEM_SELECTOR = '[role="menuitem"], [role="menuitemcheckbox"]';
	const NAVIGATION_KEYS = new Set(['ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']);
	const POINTER_FOCUS_CLASS = '--pointer-focus';
	const TYPEAHEAD_RESET_DELAY = 500;
	const SCROLL_HOVER_MUTE_DELAY = 100;
	const collator = new Intl.Collator(undefined, {
		sensitivity: 'base'
	});
	const isMenuItem = element => element.matches(ITEM_SELECTOR);
	class MenuKeyboard {
		#itemsContainer;
		#eventContainer;
		#isSubMenu;
		#richHeader;
		#onClose;
		#onCloseAll;
		#onOpenSubMenu;
		#onItemFocusMoved;
		#isFocusInsideMenu;
		#finishShowAnimation;
		#focusZone;
		#lastPointerPosition = null;
		#scrolledUntil = 0;
		#typeaheadBuffer = '';
		#typeaheadTimer = 0;
		#keyDownHandler = this.#handleKeyDown.bind(this);
		#mouseOverHandler = this.#handleMouseOver.bind(this);
		#mouseLeaveHandler = () => {
			this.#setPointerFocus(false);
			this.#lastPointerPosition = null;
		};
		#scrollHandler = () => {
			this.#scrolledUntil = Date.now() + SCROLL_HOVER_MUTE_DELAY;
		};
		constructor(options) {
			this.#itemsContainer = options.itemsContainer;
			this.#eventContainer = options.eventContainer;
			this.#isSubMenu = options.isSubMenu;
			this.#richHeader = options.richHeader;
			this.#onClose = options.onClose;
			this.#onCloseAll = options.onCloseAll;
			this.#onOpenSubMenu = options.onOpenSubMenu;
			this.#onItemFocusMoved = options.onItemFocusMoved;
			this.#isFocusInsideMenu = options.isFocusInsideMenu;
			this.#finishShowAnimation = options.finishShowAnimation ?? null;
			this.#focusZone = new ui_a11y.FocusZone(this.#itemsContainer, {
				bindKeys: ui_a11y.FocusKeys.ArrowVertical | ui_a11y.FocusKeys.HomeAndEnd | ui_a11y.FocusKeys.PageUpDown,
				focusOutBehavior: 'wrap',
				focusableElementFilter: isMenuItem
			});
		}
		activate() {
			if (this.#focusZone.isActive()) {
				return;
			}
			this.#focusZone.activate();
			main_core.Event.bind(this.#eventContainer, 'keydown', this.#keyDownHandler);
			main_core.Event.bind(this.#itemsContainer, 'mouseover', this.#mouseOverHandler);
			main_core.Event.bind(this.#itemsContainer, 'mouseleave', this.#mouseLeaveHandler);
			main_core.Event.bind(this.#eventContainer, 'scroll', this.#scrollHandler, true);
		}
		isActive() {
			return this.#focusZone.isActive();
		}
		deactivate() {
			if (!this.#focusZone.isActive()) {
				return;
			}
			this.#focusZone.deactivate();
			main_core.Event.unbind(this.#eventContainer, 'keydown', this.#keyDownHandler);
			main_core.Event.unbind(this.#itemsContainer, 'mouseover', this.#mouseOverHandler);
			main_core.Event.unbind(this.#itemsContainer, 'mouseleave', this.#mouseLeaveHandler);
			main_core.Event.unbind(this.#eventContainer, 'scroll', this.#scrollHandler, true);
			this.#setPointerFocus(false);
			this.#scrolledUntil = 0;
			this.#lastPointerPosition = null;
			this.#clearTypeahead();
		}
		refresh() {
			this.#focusZone.refreshElements();
		}
		destroy() {
			this.deactivate();
		}
		getInitialFocusTarget() {
			return this.#getFirstItem();
		}
		getFocusedPosition() {
			return this.#getItems().indexOf(ui_a11y.FocusNavigator.getActiveElement(this.#itemsContainer));
		}
		getItemAtPosition(position) {
			if (position < 0) {
				return null;
			}
			const items = this.#getItems();
			return items[Math.min(position, items.length - 1)] ?? null;
		}
		#getItems() {
			const walker = ui_a11y.FocusNavigator.createWalker(this.#itemsContainer, {
				accept: isMenuItem
			});
			const items = [];
			for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
				items.push(node);
			}
			return items;
		}
		#getFirstItem() {
			return ui_a11y.FocusNavigator.getFirst(this.#itemsContainer, {
				accept: isMenuItem,
				tabbableOnly: false
			});
		}
		#getLastItem() {
			return ui_a11y.FocusNavigator.getLast(this.#itemsContainer, {
				accept: isMenuItem,
				tabbableOnly: false
			});
		}
		#handleKeyDown(event) {
			if (!ui_a11y.InputModalityTracker.isBareModifier(event.key)) {
				this.#setPointerFocus(false);
			}
			if (event.defaultPrevented) {
				if (NAVIGATION_KEYS.has(event.key)) {
					this.#onItemFocusMoved();
				}
				return;
			}
			const {
				key,
				target
			} = event;
			if (this.#isOutsideItems(target) && !this.#spansWholePopup(key, target)) {
				return;
			}
			if (NAVIGATION_KEYS.has(key)) {
				this.#handleNavigationBootstrap(event);
				return;
			}
			switch (key) {
				case 'Enter':
				case ' ':
					this.#activateCurrent(event);
					break;
				case 'ArrowRight':
					this.#openSubMenu(event);
					break;
				case 'ArrowLeft':
					this.#closeLevel(event);
					break;
				case 'Tab':
					this.#handleTab(event);
					break;
				default:
					this.#handleTypeahead(event);
			}
		}
		#isOutsideItems(target) {
			return main_core.Type.isElementNode(target) && target !== this.#eventContainer && !this.#itemsContainer.contains(target);
		}
		#spansWholePopup(key, target) {
			return key === 'Tab' || NAVIGATION_KEYS.has(key) && !ui_a11y.InteractivityChecker.isEditable(target);
		}
		#handleNavigationBootstrap(event) {
			if (this.#itemsContainer.contains(ui_a11y.FocusNavigator.getActiveElement(this.#itemsContainer))) {
				return;
			}
			event.preventDefault();
			this.#finishShowAnimation?.();
			const target = event.key === 'ArrowUp' || event.key === 'End' || event.key === 'PageDown' ? this.#getLastItem() : this.#getFirstItem();
			if (target) {
				target.focus({
					preventScroll: true
				});
				this.#onItemFocusMoved();
			}
		}
		#handleMouseOver(event) {
			if (Date.now() < this.#scrolledUntil) {
				return;
			}
			const pointerMoved = this.#lastPointerPosition === null || this.#lastPointerPosition.left !== event.clientX || this.#lastPointerPosition.top !== event.clientY;
			this.#lastPointerPosition = {
				left: event.clientX,
				top: event.clientY
			};
			const action = this.#getEventItem(event);
			if (!pointerMoved || !action || !this.#canSyncHoverFocus()) {
				return;
			}
			this.#setPointerFocus(true);
			if (action !== ui_a11y.FocusNavigator.getActiveElement(action)) {
				action.focus({
					preventScroll: true
				});
			}
		}
		#canSyncHoverFocus() {
			return ui_a11y.FocusNavigator.getActiveElement(this.#eventContainer) === this.#eventContainer || this.#isFocusInsideMenu();
		}
		#setPointerFocus(enabled) {
			if (enabled) {
				main_core.Dom.addClass(this.#itemsContainer, POINTER_FOCUS_CLASS);
			} else {
				main_core.Dom.removeClass(this.#itemsContainer, POINTER_FOCUS_CLASS);
			}
		}
		#activateCurrent(event) {
			const action = this.#getEventItem(event);
			if (!action) {
				if (event.key === ' ' && event.target === this.#eventContainer) {
					event.preventDefault();
				}
				return;
			}
			activateByKey(event, action);
			if (action.getAttribute('aria-haspopup') === 'menu') {
				this.#onOpenSubMenu(action);
			}
		}
		#handleTab(event) {
			if (this.#richHeader) {
				this.#cycleRichHeaderFocus(event);
				return;
			}
			const from = this.#getTabOrigin(event);
			if (from && this.#getTabNeighbour(from, event.shiftKey, false)) {
				return;
			}
			event.preventDefault();
			this.#onCloseAll();
		}
		#cycleRichHeaderFocus(event) {
			event.preventDefault();
			const from = this.#getTabOrigin(event);
			if (!from) {
				this.#richHeader.focus({
					preventScroll: true
				});
				return;
			}
			const target = this.#getTabNeighbour(from, event.shiftKey, true);
			if (!target || target === from) {
				this.#onCloseAll();
				return;
			}
			target.focus({
				preventScroll: true
			});
		}
		#getTabNeighbour(from, reversed, wrap) {
			const options = {
				from,
				tabbableOnly: true,
				wrap
			};
			return reversed ? ui_a11y.FocusNavigator.getPrevious(this.#eventContainer, options) : ui_a11y.FocusNavigator.getNext(this.#eventContainer, options);
		}
		#getTabOrigin(event) {
			const {
				target
			} = event;
			const isInside = main_core.Type.isElementNode(target) && target !== this.#eventContainer && this.#eventContainer.contains(target);
			return isInside ? target : null;
		}
		#openSubMenu(event) {
			const action = this.#getEventItem(event);
			if (!action || action.getAttribute('aria-haspopup') !== 'menu') {
				return;
			}
			event.preventDefault();
			this.#onOpenSubMenu(action);
		}
		#closeLevel(event) {
			if (!this.#isSubMenu) {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			this.#onClose();
		}
		#getEventItem(event) {
			const {
				target
			} = event;
			return main_core.Type.isElementNode(target) ? this.#getOwnItem(target) : null;
		}
		#getOwnItem(node) {
			const action = node.closest(ITEM_SELECTOR);
			return action && this.#itemsContainer.contains(action) ? action : null;
		}
		#handleTypeahead(event) {
			if (event.isComposing || event.keyCode === 229) {
				return;
			}
			const altGraph = event.getModifierState('AltGraph') || event.ctrlKey && event.altKey;
			if (!altGraph && (event.ctrlKey || event.metaKey || event.altKey)) {
				return;
			}
			const char = event.key;
			if (char.length !== 1 || char === ' ') {
				return;
			}
			event.preventDefault();
			this.#typeaheadBuffer += char;
			this.#restartTypeaheadTimer();
			this.#finishShowAnimation?.();
			const match = this.#findTypeaheadMatch();
			if (match) {
				match.focus({
					preventScroll: true
				});
				this.#onItemFocusMoved();
			}
		}
		#findTypeaheadMatch() {
			const items = this.#getItems();
			const buffer = this.#typeaheadBuffer;
			const query = new Set(buffer).size === 1 ? buffer[0] : buffer;
			const currentIndex = items.indexOf(ui_a11y.FocusNavigator.getActiveElement(this.#itemsContainer));
			const startIndex = this.#getTypeaheadStartIndex(currentIndex, query.length);
			const candidates = [...items.slice(startIndex), ...items.slice(0, startIndex)];
			return candidates.find(element => {
				const label = this.#getItemLabel(element).slice(0, query.length);
				return collator.compare(query, label) === 0;
			}) ?? null;
		}
		#getTypeaheadStartIndex(currentIndex, queryLength) {
			if (currentIndex === -1) {
				return 0;
			}
			return queryLength === 1 ? currentIndex + 1 : currentIndex;
		}
		#getItemLabel(action) {
			const titleNode = action.querySelector('.ui-popup-menu-item-title-text');
			const text = titleNode ? titleNode.textContent : action.textContent;
			return (text ?? '').trim();
		}
		#restartTypeaheadTimer() {
			clearTimeout(this.#typeaheadTimer);
			this.#typeaheadTimer = setTimeout(() => {
				this.#typeaheadBuffer = '';
			}, TYPEAHEAD_RESET_DELAY);
		}
		#clearTypeahead() {
			clearTimeout(this.#typeaheadTimer);
			this.#typeaheadBuffer = '';
		}
	}

	const BASE_SECTION_CODE = 'base';
	const triggerOwners = new WeakMap();
	const pendingTabIndexRestores = new WeakMap();
	const restorePendingTabIndex = trigger => {
		if (!pendingTabIndexRestores.has(trigger)) {
			return;
		}
		const value = pendingTabIndexRestores.get(trigger) ?? null;
		pendingTabIndexRestores.delete(trigger);
		restoreStampedTabIndex(trigger, value);
	};
	const restoreStampedTabIndex = (trigger, value) => {
		if (trigger.getAttribute('aria-expanded') === 'true') {
			return;
		}
		if (main_core.Type.isString(value)) {
			trigger.setAttribute('tabindex', value);
		} else {
			trigger.removeAttribute('tabindex');
		}
	};
	class Menu {
		#options;
		#items;
		#popup;
		#container;
		#itemsContainer;
		#richHeader = null;
		#bindElement;
		#keyboard;
		#triggerWithGeneratedId = null;
		#stampedTrigger = null;
		#triggerPredecessor = null;
		#openedViaKeyboard = false;
		#showWindow = null;
		#focusOrigin = null;
		#destroyed = false;
		#adjustingPositionTree = false;
		constructor(options) {
			const defaultOptions = {
				noAllPaddings: true,
				autoHide: true,
				closeByEsc: true,
				autoHideHandler: this.#shouldHide,
				closeOnItemClick: true
			};
			this.#options = {
				...defaultOptions,
				...options
			};
		}
		getOptions() {
			return this.#options;
		}
		getPopup() {
			return this.#popup;
		}
		getPopupContainer() {
			return this.#popup.getPopupContainer();
		}
		adjustPositionTree() {
			this.#adjustPositionTree(() => this.#popup.adjustPosition());
		}
		#adjustPositionTree(adjustPosition) {
			if (this.#adjustingPositionTree || this.#destroyed || !this.#popup?.isShown() || this.#popup.isDestroyed()) {
				return;
			}
			this.#adjustingPositionTree = true;
			try {
				adjustPosition();
				if (this.#destroyed || !this.#popup.isShown() || this.#popup.isDestroyed()) {
					return;
				}
				this.#items.forEach(item => {
					const subMenu = item.getSubMenu();
					if (subMenu) {
						subMenu.#adjustPositionTree(item.adjustSubMenu);
					}
				});
			} finally {
				this.#adjustingPositionTree = false;
			}
		}
		show(bindElement, options = {}) {
			if (this.#destroyed || this.#popup?.isDestroyed()) {
				return;
			}
			this.#openedViaKeyboard = options.viaKeyboard ?? this.#getInputModality() === 'keyboard';
			this.#items ??= this.#prepareItems(this.#options.items ?? []);
			this.#popup ??= new main_popup.Popup({
				...this.#options,
				bindElement: Menu.#resolveTrigger(this.#options.bindElement),
				role: this.#options.role ?? 'menu',
				content: this.#render(),
				focusTrap: this.#resolveFocusTrapOptions(),
				events: withConsumerEvents({
					onShow: this.#onPopupShow,
					onAfterShow: this.#onPopupAfterShow,
					onClose: this.#onPopupClose,
					onDestroy: this.#onPopupDestroy,
					onBeforeAdjustPosition: this.#onBeforeAdjustPosition
				}, this.#options.events)
			});
			this.#keyboard ??= this.#createKeyboard();
			const target = bindElement ?? this.#options.bindElement;
			const resolvedTarget = main_core.Type.isNil(target) ? null : Menu.#resolveTrigger(target);
			const nextBindElement = main_core.Type.isNil(resolvedTarget) ? this.#bindElement : resolvedTarget;
			if (!this.#options.parentItem && main_core.Type.isDomNode(this.#bindElement) && this.#bindElement !== nextBindElement) {
				this.#clearTriggerAria(this.#bindElement);
			}
			this.#bindElement = nextBindElement;
			this.#popup.setBindElement(this.#bindElement);
			this.#syncMenuName();
			this.#rememberFocusOrigin();
			this.#popup.show();
		}
		static #resolveTrigger(bindElement) {
			if (main_core.Type.isObject(bindElement) && '$el' in bindElement) {
				const root = bindElement.$el;
				return main_core.Type.isElementNode(root) ? root : null;
			}
			return bindElement;
		}
		static #asTriggerNode(target) {
			return main_core.Type.isElementNode(target) ? target : null;
		}
		#resolveFocusTrapOptions() {
			const {
				focusTrap
			} = this.#options;
			if (focusTrap === false) {
				return false;
			}
			const menuOwnedFocus = {
				initialFocus: false,
				restoreFocus: false,
				looped: true
			};
			return main_core.Type.isPlainObject(focusTrap) ? {
				...menuOwnedFocus,
				...focusTrap
			} : menuOwnedFocus;
		}
		#restoreFocusOnClose() {
			if (this.#options.focusTrap === false || this.#isTrapOptionOverridden('restoreFocus')) {
				return;
			}
			const active = ui_a11y.FocusNavigator.getActiveElement();
			if (!ui_a11y.FocusNavigator.isFocusLost() && !this.#treeContainsNode(active)) {
				return;
			}
			ui_a11y.FocusNavigator.restoreFocus(this.#options.parentItem ?? this.#getRestoreTarget(), {
				preventScroll: true
			});
		}
		#getRestoreTarget() {
			const origin = this.#focusOrigin;
			const insideTrigger = main_core.Type.isDomNode(origin) && main_core.Type.isDomNode(this.#bindElement) && this.#bindElement.contains(origin);
			if (insideTrigger && ui_a11y.InteractivityChecker.isFocusable(origin)) {
				return origin;
			}
			return Menu.#asTriggerNode(this.#bindElement) ?? origin;
		}
		#rememberFocusOrigin() {
			const active = ui_a11y.FocusNavigator.getActiveElement();
			if (main_core.Type.isElementNode(active) && !this.#treeContainsNode(active)) {
				this.#focusOrigin = active;
			}
		}
		#applyEntryFocus(openedViaKeyboard) {
			if (this.#options.focusTrap === false || this.#isTrapOptionOverridden('initialFocus')) {
				return;
			}
			if (this.#options.parentItem && !openedViaKeyboard) {
				return;
			}
			if (openedViaKeyboard && !this.#options.animation) {
				this.#focusOpeningTarget();
				return;
			}
			this.getPopupContainer().focus({
				preventScroll: true
			});
		}
		#applyOpeningFocus(openedViaKeyboard) {
			if (this.#options.focusTrap === false || this.#isTrapOptionOverridden('initialFocus')) {
				return;
			}
			if (!openedViaKeyboard) {
				return;
			}
			if (!this.#hasEntryPointFocus()) {
				return;
			}
			this.#focusOpeningTarget();
		}
		#focusOpeningTarget() {
			(this.#keyboard?.getInitialFocusTarget() ?? this.getPopupContainer()).focus({
				preventScroll: true
			});
		}
		#hasEntryPointFocus() {
			const active = ui_a11y.FocusNavigator.getActiveElement();
			const parentItem = this.#options.parentItem;
			if (main_core.Type.isDomNode(parentItem) && parentItem.contains(active)) {
				return true;
			}
			return active === this.#getLiveContainer() || ui_a11y.FocusNavigator.isFocusLost();
		}
		#isTrapOptionOverridden(key) {
			return main_core.Type.isPlainObject(this.#options.focusTrap) && key in this.#options.focusTrap;
		}
		#finishShowAnimation = () => {
			if (!this.#showWindow) {
				return;
			}
			this.#getLiveContainer()?.getAnimations().forEach(animation => {
				try {
					animation.finish();
				} catch {
				}
			});
		};
		#createKeyboard() {
			return new MenuKeyboard({
				itemsContainer: this.#itemsContainer,
				eventContainer: this.getPopupContainer(),
				isSubMenu: Boolean(this.#options.parentItem),
				richHeader: this.#richHeader,
				onClose: () => this.close(),
				onCloseAll: () => this.#closeAllLevels(),
				onOpenSubMenu: this.#openSubMenuByKeyboard,
				onItemFocusMoved: this.#closeSubMenusExceptFocused,
				isFocusInsideMenu: () => this.#hasTreeFocus(),
				finishShowAnimation: this.#finishShowAnimation
			});
		}
		#hasTreeFocus() {
			return this.#options.hasTreeFocus?.() ?? this.#hasMenuOwnedFocus();
		}
		#hasMenuOwnedFocus() {
			const parentItem = this.#options.parentItem;
			const active = ui_a11y.FocusNavigator.getActiveElement();
			if (main_core.Type.isDomNode(parentItem) && parentItem.contains(active)) {
				return true;
			}
			if (this.#itemsContainer?.contains(active)) {
				return true;
			}
			return Boolean(this.#items?.some(item => {
				const subMenu = item.getSubMenu();
				return subMenu !== null && subMenu.#hasMenuOwnedFocus();
			}));
		}
		#closeSubMenusExceptFocused = () => {
			const focused = this.#getFocusedItem();
			this.#items?.forEach(item => {
				if (item && item !== focused) {
					item.closeSubMenu();
				}
			});
		};
		#openSubMenuByKeyboard = action => {
			const item = this.#items.find(it => it.getActionElement() === action);
			if (!item) {
				return;
			}
			const openLevel = item.getSubMenu();
			const wasNavigable = openLevel !== null && openLevel.#keyboard?.isActive() === true;
			item.showSubMenu({
				viaKeyboard: true
			});
			if (wasNavigable) {
				openLevel.#applyOpeningFocus(true);
			}
		};
		#getInputModality() {
			return ui_a11y.FocusMonitor.Instance.getModalityTracker().getLastModality();
		}
		#syncTriggerExpanded(expanded) {
			const trigger = Menu.#asTriggerNode(this.#options.parentItem ?? this.#bindElement);
			if (!trigger) {
				return;
			}
			if (this.#options.parentItem) {
				trigger.setAttribute('aria-haspopup', 'menu');
				trigger.setAttribute('aria-expanded', expanded ? 'true' : 'false');
				return;
			}
			if (!this.#ownTrigger(trigger, expanded)) {
				return;
			}
			if (this.#stampedTrigger?.trigger !== trigger) {
				this.#stampedTrigger = {
					trigger,
					saved: new Map()
				};
			}
			this.#stampTrigger('aria-haspopup', 'menu');
			this.#stampTrigger('aria-expanded', expanded ? 'true' : 'false');
			if (pendingTabIndexRestores.has(trigger)) {
				this.#stampedTrigger.saved.set('tabindex', pendingTabIndexRestores.get(trigger) ?? null);
				pendingTabIndexRestores.delete(trigger);
			} else if (!ui_a11y.InteractivityChecker.isFocusable(trigger)) {
				this.#stampTrigger('tabindex', '-1');
			}
		}
		#ownTrigger(trigger, show) {
			const owner = triggerOwners.get(trigger);
			if (!show) {
				if (!owner) {
					triggerOwners.set(trigger, this);
				}
				return !owner || owner === this;
			}
			if (owner && owner !== this) {
				this.#triggerPredecessor = owner;
				if (owner.#stampedTrigger?.trigger === trigger) {
					this.#stampedTrigger = owner.#stampedTrigger;
					owner.#stampedTrigger = null;
				}
				if (owner.#triggerWithGeneratedId === trigger) {
					this.#triggerWithGeneratedId = trigger;
					owner.#triggerWithGeneratedId = null;
				}
			}
			triggerOwners.set(trigger, this);
			return true;
		}
		#stampTrigger(name, value) {
			const {
				trigger,
				saved
			} = this.#stampedTrigger;
			if (!saved.has(name)) {
				saved.set(name, trigger.getAttribute(name));
			}
			trigger.setAttribute(name, value);
		}
		#syncMenuName() {
			const menu = this.#popup?.getPopupContainer();
			if (!menu) {
				return;
			}
			menu.setAttribute('aria-orientation', 'vertical');
			menu.removeAttribute('aria-labelledby');
			menu.removeAttribute('aria-label');
			if (main_core.Type.isStringFilled(this.#options.ariaLabel)) {
				menu.setAttribute('aria-label', this.#options.ariaLabel);
				return;
			}
			const trigger = Menu.#asTriggerNode(this.#options.parentItem ?? this.#bindElement);
			if (trigger && this.#applyTriggerName(trigger, menu)) {
				return;
			}
			const {
				title
			} = this.#options.richHeader ?? {};
			if (main_core.Type.isStringFilled(title)) {
				menu.setAttribute('aria-label', title);
			}
		}
		#applyTriggerName(trigger, menu) {
			const labelledBy = trigger.getAttribute('aria-labelledby');
			if (main_core.Type.isStringFilled(labelledBy)) {
				menu.setAttribute('aria-labelledby', labelledBy);
				return true;
			}
			const ariaLabel = trigger.getAttribute('aria-label');
			if (main_core.Type.isStringFilled(ariaLabel)) {
				menu.setAttribute('aria-label', ariaLabel);
				return true;
			}
			if (main_core.Type.isStringFilled(trigger.textContent?.trim())) {
				menu.setAttribute('aria-labelledby', this.#ensureTriggerId(trigger));
				return true;
			}
			const title = trigger.getAttribute('title');
			if (main_core.Type.isStringFilled(title)) {
				menu.setAttribute('aria-label', title);
				return true;
			}
			return false;
		}
		#ensureTriggerId(trigger) {
			if (main_core.Type.isStringFilled(trigger.id)) {
				return trigger.id;
			}
			const id = `ui-popup-menu-trigger-${main_core.Text.getRandom(8).toLowerCase()}`;
			trigger.setAttribute('id', id);
			this.#triggerWithGeneratedId = trigger;
			return id;
		}
		#clearTriggerAria(target = this.#options.parentItem ?? this.#bindElement) {
			const trigger = Menu.#asTriggerNode(target);
			const owner = trigger ? triggerOwners.get(trigger) : undefined;
			if (trigger && !this.#options.parentItem && owner && owner !== this) {
				return;
			}
			if (trigger && !this.#options.parentItem && owner === this && this.#giveTriggerBack(trigger)) {
				return;
			}
			if (trigger && owner === this) {
				triggerOwners.delete(trigger);
			}
			if (trigger) {
				if (this.#options.parentItem) {
					trigger.setAttribute('aria-expanded', 'false');
				} else {
					this.#restoreTriggerAria(trigger);
				}
			}
			if (trigger && this.#triggerWithGeneratedId === trigger) {
				this.#triggerWithGeneratedId.removeAttribute('id');
				this.#triggerWithGeneratedId = null;
			}
		}
		#giveTriggerBack(trigger) {
			const predecessor = this.#triggerPredecessor;
			this.#triggerPredecessor = null;
			if (!predecessor || predecessor.#destroyed || !predecessor.#popup?.isShown() || Menu.#asTriggerNode(predecessor.#bindElement) !== trigger) {
				return false;
			}
			triggerOwners.set(trigger, predecessor);
			if (this.#stampedTrigger?.trigger === trigger) {
				predecessor.#stampedTrigger = this.#stampedTrigger;
				this.#stampedTrigger = null;
			}
			if (this.#triggerWithGeneratedId === trigger) {
				predecessor.#triggerWithGeneratedId = trigger;
				this.#triggerWithGeneratedId = null;
			}
			trigger.setAttribute('aria-expanded', 'true');
			return true;
		}
		#restoreTriggerAria(trigger) {
			const stamped = this.#stampedTrigger;
			if (stamped?.trigger !== trigger) {
				return;
			}
			stamped.saved.forEach((value, name) => {
				if (name === 'tabindex') {
					this.#restoreStampedTabIndex(trigger, value);
					return;
				}
				this.#restoreAttribute(trigger, name, value);
			});
			this.#stampedTrigger = null;
		}
		#restoreStampedTabIndex(trigger, value) {
			if (ui_a11y.FocusNavigator.getActiveElement(trigger) !== trigger) {
				restoreStampedTabIndex(trigger, value);
				return;
			}
			pendingTabIndexRestores.set(trigger, value);
			main_core.Event.bindOnce(trigger, 'blur', () => restorePendingTabIndex(trigger));
		}
		#restoreAttribute(element, name, value) {
			if (main_core.Type.isString(value)) {
				element.setAttribute(name, value);
			} else {
				element.removeAttribute(name);
			}
		}
		updateItems(itemsOptions) {
			if (this.#destroyed) {
				return;
			}
			const focusedItem = this.#getFocusedItem();
			const focusedPosition = this.#keyboard?.getFocusedPosition() ?? -1;
			const hadFocusInside = Boolean(this.#popup?.isShown()) && this.#treeContainsNode(ui_a11y.FocusNavigator.getActiveElement());
			const openedSubMenuIndex = this.#getOpenedSubMenuIndex();
			const openedSubMenu = this.#getSubMenuAt(openedSubMenuIndex);
			const focusedSubItemKey = this.#getFocusedSubItemKey(openedSubMenu);
			this.#reconcileItems(itemsOptions);
			this.#render();
			this.#syncMenuName();
			this.#keyboard?.refresh();
			this.#reopenSubMenuAt(openedSubMenuIndex);
			const levelRebuilt = hadFocusInside && this.#getSubMenuAt(openedSubMenuIndex) !== openedSubMenu;
			if (levelRebuilt && this.#restoreFocusInReopenedSubMenu(openedSubMenuIndex, focusedSubItemKey)) {
				return;
			}
			if (hadFocusInside && !this.#treeContainsNode(ui_a11y.FocusNavigator.getActiveElement())) {
				this.#restoreFocusAfterUpdate(focusedItem, focusedPosition);
			}
		}
		#getSubMenuAt(index) {
			return (index < 0 ? null : this.#items?.[index]?.getSubMenu()) ?? null;
		}
		#getFocusedSubItemKey(subMenu) {
			if (!subMenu) {
				return null;
			}
			const focused = subMenu.#getFocusedItem();
			return focused ? subMenu.#getItemKey(focused.getOptions()) : null;
		}
		#restoreFocusInReopenedSubMenu(index, itemKey) {
			const subMenu = this.#getSubMenuAt(index);
			if (main_core.Type.isNil(itemKey) || !subMenu?.getPopup()?.isShown()) {
				return false;
			}
			const target = subMenu.#items?.find(item => {
				return subMenu.#getItemKey(item.getOptions()) === itemKey;
			});
			if (!target) {
				return false;
			}
			target.getActionElement().focus({
				preventScroll: true
			});
			return true;
		}
		#getOpenedSubMenuIndex() {
			return this.#items?.findIndex(item => {
				return Boolean(item.getSubMenu()?.getPopup()?.isShown());
			}) ?? -1;
		}
		#reopenSubMenuAt(index) {
			if (index < 0 || this.#getOpenedSubMenuIndex() === index) {
				return;
			}
			const item = this.#items[index];
			if (item?.getOptions().subMenu) {
				item.showSubMenu();
			}
		}
		#reconcileItems(itemsOptions) {
			const oldItems = this.#items ?? [];
			const oldByKey = new Map();
			oldItems.forEach(item => {
				const key = this.#getItemKey(item.getOptions());
				if (!main_core.Type.isNil(key)) {
					oldByKey.set(key, oldByKey.has(key) ? null : item);
				}
			});
			const newKeyCounts = new Map();
			itemsOptions.forEach(itemOptions => {
				const key = this.#getItemKey(itemOptions);
				if (!main_core.Type.isNil(key)) {
					newKeyCounts.set(key, (newKeyCounts.get(key) ?? 0) + 1);
				}
			});
			const reused = new Set();
			this.#items = itemsOptions.map(itemOptions => {
				if (!itemOptions) {
					return null;
				}
				const key = this.#getItemKey(itemOptions);
				const matched = !main_core.Type.isNil(key) && newKeyCounts.get(key) === 1 ? oldByKey.get(key) : null;
				if (matched && !matched.getOptions().uiButtonOptions && !itemOptions.uiButtonOptions) {
					reused.add(matched);
					matched.update({
						...itemOptions,
						onClick: () => this.#onItemClick(itemOptions)
					});
					return matched;
				}
				return this.#createItem(itemOptions);
			}).filter(it => Boolean(it));
			oldItems.forEach(item => {
				if (!reused.has(item)) {
					item.destroy();
				}
			});
		}
		#getFocusedItem() {
			return this.#items?.find(item => {
				const action = item.getActionElement();
				if (main_core.Type.isDomNode(action) && action.contains(ui_a11y.FocusNavigator.getActiveElement(action))) {
					return true;
				}
				const subMenu = item.getSubMenu();
				return subMenu ? subMenu.#treeContainsNode(ui_a11y.FocusNavigator.getActiveElement()) : false;
			}) ?? null;
		}
		#getItemKey(options) {
			if (!options) {
				return null;
			}
			if (!main_core.Type.isNil(options.id)) {
				return `id:${options.id}`;
			}
			if (main_core.Type.isStringFilled(options.title)) {
				return `title:${options.sectionCode ?? ''}:${options.title}`;
			}
			return null;
		}
		#getLiveContainer() {
			return this.#popup?.getPopupContainer() ?? null;
		}
		#restoreFocusAfterUpdate(focusedItem, focusedPosition) {
			const container = this.#getLiveContainer();
			if (focusedItem && this.#items.includes(focusedItem)) {
				focusedItem.getActionElement().focus({
					preventScroll: true
				});
				return;
			}
			if (this.#getInputModality() !== 'keyboard') {
				container?.focus({
					preventScroll: true
				});
				return;
			}
			const target = this.#keyboard?.getItemAtPosition(focusedPosition) ?? this.#keyboard?.getInitialFocusTarget();
			(target ?? container)?.focus({
				preventScroll: true
			});
		}
		close() {
			if (this.#destroyed) {
				return;
			}
			this.#popup?.close();
		}
		#closeAllLevels() {
			if (this.#options.onCloseAll) {
				this.#options.onCloseAll();
			} else {
				this.close();
			}
		}
		destroy() {
			if (this.#destroyed) {
				return;
			}
			this.#destroyed = true;
			if (this.#popup?.isShown()) {
				this.#restoreFocusOnClose();
			}
			this.#keyboard?.destroy();
			this.#items?.forEach(item => item.destroy());
			this.#popup?.destroy();
			this.#clearTriggerAria();
			this.#releaseLayout();
		}
		#releaseLayout() {
			if (this.#richHeader) {
				main_core.Event.unbindAll(this.#richHeader, 'click');
				main_core.Event.unbindAll(this.#richHeader, 'keydown');
			}
			this.#container = null;
			this.#itemsContainer = null;
			this.#richHeader = null;
			this.#items = null;
			this.#keyboard = null;
			this.#focusOrigin = null;
		}
		#shouldHide = event => {
			return !this.#treeContainsNode(event.target);
		};
		#treeContainsNode(node) {
			if (this.#getLiveContainer()?.contains(node)) {
				return true;
			}
			return Boolean(this.#items?.some(item => {
				const subMenu = item.getSubMenu();
				return subMenu !== null && subMenu.#treeContainsNode(node);
			}));
		}
		#onPopupShow = () => {
			this.#showWindow = {
				openedViaKeyboard: this.#openedViaKeyboard
			};
			this.#keyboard?.activate();
			this.#syncTriggerExpanded(true);
			this.#applyEntryFocus(this.#showWindow.openedViaKeyboard);
		};
		#onPopupAfterShow = () => {
			const showWindow = this.#showWindow;
			this.#showWindow = null;
			this.#applyOpeningFocus(showWindow?.openedViaKeyboard === true);
		};
		#onPopupClose = () => {
			this.#showWindow = null;
			this.#restoreFocusOnClose();
			this.#keyboard?.deactivate();
			this.#items.forEach(item => item.closeSubMenu());
			this.#syncTriggerExpanded(false);
		};
		#onPopupDestroy = () => {
			this.destroy();
		};
		#onBeforeAdjustPosition = () => {
			if (this.#adjustingPositionTree) {
				return;
			}
			this.#items.forEach(item => item.adjustSubMenu());
		};
		#prepareItems(itemsOptions) {
			return itemsOptions.map(itemOptions => {
				return itemOptions ? this.#createItem(itemOptions) : null;
			}).filter(it => Boolean(it));
		}
		#createItem(itemOptions) {
			const item = new MenuItem({
				...itemOptions,
				onClick: () => this.#onItemClick(itemOptions)
			}, {
				getTargetContainer: () => this.#popup.getTargetContainer(),
				onMouseEnter: () => {
					this.#items.filter(it => it !== item).forEach(it => it.closeSubMenuWithTimeout());
				},
				onSubMenuItemClick: this.#onSubMenuItemClick,
				onCloseAll: () => this.#closeAllLevels(),
				hasTreeFocus: () => this.#hasTreeFocus()
			});
			return item;
		}
		#onItemClick = itemOptions => {
			itemOptions.onClick?.();
			if (!itemOptions.subMenu && this.#options.closeOnItemClick) {
				this.close();
			}
		};
		#onSubMenuItemClick = () => {
			if (this.#options.closeOnItemClick) {
				this.close();
				this.#options.onSubItemClick?.();
			}
		};
		#render() {
			this.#container ??= main_core.Tag.render`
			<div class="ui-popup-menu-container"></div>
		`;
			if (!this.#itemsContainer) {
				this.#appendRichHeader();
				this.#itemsContainer = this.#renderItemsContainer();
				main_core.Dom.append(this.#itemsContainer, this.#container);
			}
			this.#syncItemNodes(this.#renderItems());
			return this.#container;
		}
		#syncItemNodes(nodes) {
			nodes.forEach((node, index) => {
				const current = this.#itemsContainer.children[index];
				if (current === node) {
					return;
				}
				if (current) {
					main_core.Dom.insertBefore(node, current);
				} else {
					main_core.Dom.append(node, this.#itemsContainer);
				}
			});
			while (this.#itemsContainer.children.length > nodes.length) {
				main_core.Dom.remove(this.#itemsContainer.lastElementChild);
			}
		}
		#renderItemsContainer() {
			return main_core.Tag.render`
			<div class="ui-popup-menu-items" role="none"></div>
		`;
		}
		#appendRichHeader() {
			const richHeader = this.#renderRichHeader();
			if (richHeader) {
				main_core.Dom.append(richHeader, this.#container);
			}
		}
		#renderRichHeader() {
			const options = this.#options.richHeader;
			if (!options) {
				return null;
			}
			const design = options.design ?? MenuRichHeaderDesign.Default;
			const richHeader = main_core.Tag.render`
			<div class="ui-popup-menu-rich-header --${design}" role="none">
				<div class="ui-popup-menu-rich-header-image">
					<div class="ui-icon-set --${this.#getRichHeaderIcon(design)}"></div>
				</div>
				<div class="ui-popup-menu-rich-header-header">
					${this.#renderRichHeaderSubtitle(options)}
					<div class="ui-popup-menu-rich-header-title">
						${main_core.Text.encode(options.title)}
					</div>
				</div>
				<div class="ui-popup-menu-rich-header-buttons">
					${this.#renderRichHeaderIcon(options)}
				</div>
			</div>
		`;
			const {
				onClick
			} = options;
			if (onClick) {
				richHeader.setAttribute('role', 'button');
				richHeader.setAttribute('tabindex', '0');
				main_core.Event.bind(richHeader, 'click', onClick);
				main_core.Event.bind(richHeader, 'keydown', event => {
					activateByKey(event, richHeader);
				});
				this.#richHeader = richHeader;
			}
			return richHeader;
		}
		#getRichHeaderIcon(design) {
			return {
				[MenuRichHeaderDesign.Default]: ui_iconSet_api_core.Main.DIAMOND,
				[MenuRichHeaderDesign.Copilot]: ui_iconSet_api_core.Main.COPILOT_AI
			}[design] ?? ui_iconSet_api_core.Main.DIAMOND;
		}
		#renderRichHeaderSubtitle(options) {
			if (!options.subtitle) {
				return '';
			}
			return main_core.Tag.render`
			<div class="ui-popup-menu-rich-header-subtitle">
				${main_core.Text.encode(options.subtitle)}
			</div>
		`;
		}
		#renderRichHeaderIcon(options) {
			if (!options.icon) {
				return '';
			}
			return main_core.Tag.render`
			<div class="ui-popup-menu-rich-header-icon">
				<div class="ui-icon-set --${options.icon}"></div>
			</div>
		`;
		}
		#renderItems() {
			const itemsBySection = this.#groupItemsBySection();
			const sections = this.#options.sections ?? [];
			const nodes = (itemsBySection.get(BASE_SECTION_CODE) ?? []).map(item => item.render());
			sections.forEach(options => {
				const items = itemsBySection.get(options.code);
				if (!items) {
					return;
				}
				const renderedItems = items.map(item => item.render());
				if (main_core.Type.isStringFilled(options.title)) {
					nodes.push(this.#renderSectionGroup(options, renderedItems));
					return;
				}
				if (nodes.length > 0) {
					nodes.push(this.#renderSectionSeparator(options));
				}
				nodes.push(...renderedItems);
			});
			return nodes;
		}
		#groupItemsBySection() {
			const knownCodes = new Set([BASE_SECTION_CODE, ...(this.#options.sections ?? []).map(section => section.code)]);
			const itemsBySection = new Map();
			this.#items.forEach(item => {
				const sectionCode = item.getOptions().sectionCode ?? BASE_SECTION_CODE;
				if (!knownCodes.has(sectionCode)) {
					console.error(`UI.System.Menu: item "${item.getOptions().title ?? ''}" has unknown` + ` sectionCode "${sectionCode}" and is not rendered`);
					return;
				}
				const sectionItems = itemsBySection.get(sectionCode) ?? [];
				sectionItems.push(item);
				itemsBySection.set(sectionCode, sectionItems);
			});
			return itemsBySection;
		}
		#renderSectionGroup(options, items) {
			const header = this.#renderSectionHeader(options);
			const group = main_core.Tag.render`
			<div class="ui-popup-menu-section-group" role="group">
				${header}
				${items}
			</div>
		`;
			group.setAttribute('aria-label', options.title);
			return group;
		}
		#renderSectionHeader(options) {
			return main_core.Tag.render`
			<div
				class="ui-popup-menu-section --${options.design ?? MenuSectionDesign.Default}"
				role="none"
				aria-hidden="true"
			>
				<div class="ui-popup-menu-section-title">${main_core.Text.encode(options.title)}</div>
				<div class="ui-popup-menu-section-divider" aria-hidden="true"></div>
			</div>
		`;
		}
		#renderSectionSeparator(options) {
			return main_core.Tag.render`
			<div
				class="ui-popup-menu-section --${options.design ?? MenuSectionDesign.Default}"
				role="separator"
			>
				<div class="ui-popup-menu-section-divider" aria-hidden="true"></div>
			</div>
		`;
		}
	}

	exports.Menu = Menu;
	exports.MenuItemDesign = MenuItemDesign;
	exports.MenuRichHeaderDesign = MenuRichHeaderDesign;
	exports.MenuSectionDesign = MenuSectionDesign;

})(this.BX.UI.System = this.BX.UI.System || {}, BX, BX.Main, BX.UI.IconSet, window, BX.UI.Accessibility, BX.UI, BX.UI);
//# sourceMappingURL=menu.bundle.js.map
