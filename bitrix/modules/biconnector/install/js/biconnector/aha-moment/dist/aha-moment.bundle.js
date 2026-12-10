/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_popup, ui_a11y) {
	'use strict';

	class AhaMoment {
		constructor(options = {}) {
			this.canShow = options.canShow === true;
			this.id = options.id ?? `biconnector-aha-moment-${Math.random().toString(16).slice(2)}`;
			this.title = options.title ?? '';
			this.description = options.description ?? '';
			this.compact = options.compact === true;
			this.imageSrc = options.imageSrc ?? '/bitrix/js/biconnector/aha-moment/images/aha-moment-icon.webp';
			this.backgroundImageSrc = '/bitrix/js/biconnector/aha-moment/images/aha-moment-icon-background.svg';
			this.popupAlignment = options.popupAlignment === 'start' ? 'start' : 'center';
			this.popupOffsetLeftAdjustment = main_core.Type.isNumber(options.popupOffsetLeftAdjustment) ? options.popupOffsetLeftAdjustment : 0;
			this.showDelaySeconds = main_core.Type.isNumber(options.showDelaySeconds) && options.showDelaySeconds > 0 ? options.showDelaySeconds : 0;
			this.bindElement = this.resolveBindElement(options.bindElement);
			this.actions = this.normalizeActions(options.actions);
			this.popup = null;
			this.spotlight = null;
			this.content = null;
			this.isShown = false;
			this.isViewed = false;
			this.showTimeoutId = null;
			this.focusOrigin = null;
		}
		resolveBindElement(bindElement) {
			if (main_core.Type.isDomNode(bindElement)) {
				return bindElement;
			}
			if (main_core.Type.isStringFilled(bindElement)) {
				return document.querySelector(bindElement);
			}
			return null;
		}
		setBindElement(bindElement) {
			this.bindElement = this.resolveBindElement(bindElement);
			if (this.popup) {
				this.popup.setBindElement(this.bindElement);
			}
			if (this.spotlight && this.bindElement) {
				this.spotlight.setTargetElement(this.bindElement);
			}
		}
		setActions(actions = []) {
			this.actions = this.normalizeActions(actions);
			this.content = null;
			if (this.popup) {
				this.popup.setContent(this.getContent());
				this.popup.adjustPosition();
			}
		}
		show() {
			if (!this.canShow || this.isShown || this.showTimeoutId !== null || !main_core.Type.isDomNode(this.bindElement) || !BX.SpotLight) {
				return;
			}
			if (this.showDelaySeconds > 0) {
				this.showTimeoutId = window.setTimeout(() => {
					this.showTimeoutId = null;
					this.showNow();
				}, this.showDelaySeconds * 1000);
				return;
			}
			this.showNow();
		}
		close() {
			this.cancelScheduledShow();
			this.markAsViewed();
			this.isShown = false;
			this.popup?.close();
			this.closeSpotlight();
		}
		markAsViewed() {
			if (!this.spotlight && this.canShow && main_core.Type.isDomNode(this.bindElement) && BX.SpotLight) {
				this.createSpotlight();
			}
			if (this.isViewed || !this.spotlight || !main_core.Type.isFunction(this.spotlight.save)) {
				return;
			}
			this.spotlight.save();
			this.isViewed = true;
			this.canShow = false;
		}
		showNow() {
			if (!this.canShow || this.isShown || !main_core.Type.isDomNode(this.bindElement) || !BX.SpotLight) {
				return;
			}
			this.createSpotlight();
			this.createPopup();

			// Focus is read at the moment of showing: a delayed hint must not act on a stale focus.
			const activeElement = ui_a11y.FocusNavigator.getActiveElement();
			const takesFocus = ui_a11y.FocusNavigator.isFocusLost() || activeElement === this.bindElement;
			this.focusOrigin = activeElement;
			this.spotlight.show();
			this.popup.show();
			this.isShown = true;
			if (takesFocus) {
				ui_a11y.FocusNavigator.focusContainer(this.popup.getPopupContainer(), {
					preventScroll: true
				});
			} else {
				ui_a11y.LiveAnnouncer.announce(`${this.title}. ${this.description}`);
			}
		}

		/**
		 * Gives back only the focus the hint itself holds: a user who has already moved on keeps their place.
		 * Shown over the body, the hint returns the focus to the body.
		 */
		restoreFocus() {
			const origin = this.focusOrigin;
			const container = this.popup?.getPopupContainer();
			const activeElement = ui_a11y.FocusNavigator.getActiveElement();
			this.focusOrigin = null;
			if (!container || !activeElement || !container.contains(activeElement)) {
				return;
			}
			if (origin && origin !== document.body && ui_a11y.InteractivityChecker.isFocusable(origin)) {
				ui_a11y.FocusNavigator.restoreFocus(origin, {
					preventScroll: true
				});
				return;
			}
			activeElement.blur();
		}
		createSpotlight() {
			if (this.spotlight) {
				return;
			}
			this.spotlight = new BX.SpotLight({
				id: this.id,
				targetElement: this.bindElement,
				targetVertex: 'middle-center',
				lightMode: true,
				autoSave: false,
				zIndex: 1500
			});
		}
		createPopup() {
			if (this.popup) {
				return;
			}
			const popupContent = this.getContent();
			const popupWidth = this.getPopupWidth();
			const offsetLeft = this.getPopupOffsetLeft(popupWidth);
			const angleOffset = this.getPopupAngleOffset(popupWidth);
			this.popup = new main_popup.Popup({
				id: `${this.id}-popup`,
				className: 'biconnector-aha-moment-popup',
				bindElement: this.bindElement,
				content: popupContent,
				padding: 0,
				contentPadding: 0,
				bindOptions: {
					position: 'bottom',
					forceBindPosition: true
				},
				angle: {
					position: 'top',
					offset: angleOffset
				},
				offsetLeft,
				offsetTop: 8,
				autoHide: true,
				closeByEsc: true,
				closeIcon: true,
				cacheable: false,
				animation: 'fading-slide',
				// The hint is not modal: the keyboard must stay free to reach the page it points at.
				// Said explicitly, since left out the trap is decided by a portal setting.
				focusTrap: false,
				ariaLabelledBy: this.getTitleId(),
				ariaDescribedBy: this.getDescriptionId(),
				events: {
					onPopupClose: () => {
						this.restoreFocus();
						this.markAsViewed();
						this.isShown = false;
						this.closeSpotlight();
					},
					onPopupDestroy: () => {
						this.popup = null;
						this.content = null;
					}
				}
			});
			main_core.Event.bind(this.popup.getPopupContainer(), 'keydown', event => {
				this.handleTabFromLastControl(event);
				this.handleShiftTabFromFirstControl(event);
			});
		}

		/**
		 * The hint is drawn at the end of the page, so Tab past its last control would leave the page, and a portal
		 * that puts a lost focus back would return it into the hint. Tab goes on with the page after the anchor instead.
		 */
		handleTabFromLastControl(event) {
			if (event.key !== 'Tab' || event.shiftKey || event.defaultPrevented || !main_core.Type.isDomNode(this.bindElement)) {
				return;
			}
			const container = this.popup?.getPopupContainer();
			if (!container || ui_a11y.FocusNavigator.getActiveElement() !== ui_a11y.FocusNavigator.getLast(container)) {
				return;
			}
			const next = this.getTabStopAfterBindElement(container);
			if (next) {
				event.preventDefault();
				ui_a11y.FocusNavigator.focusTarget(next);
			}
		}

		/**
		 * For the same reason Shift+Tab from the first control of the hint, or from the hint itself,
		 * goes back to the anchor instead of the end of the page.
		 */
		handleShiftTabFromFirstControl(event) {
			if (event.key !== 'Tab' || !event.shiftKey || event.defaultPrevented || !main_core.Type.isDomNode(this.bindElement)) {
				return;
			}
			const container = this.popup?.getPopupContainer();
			const activeElement = ui_a11y.FocusNavigator.getActiveElement();
			if (!container || activeElement !== container && activeElement !== ui_a11y.FocusNavigator.getFirst(container)) {
				return;
			}
			const previous = this.getTabStopBackToBindElement(container);
			if (previous) {
				event.preventDefault();
				ui_a11y.FocusNavigator.focusTarget(previous);
			}
		}
		getTabStopBackToBindElement(container) {
			if (ui_a11y.InteractivityChecker.isFocusable(this.bindElement)) {
				return this.bindElement;
			}
			const walker = ui_a11y.FocusNavigator.createWalker(this.bindElement.ownerDocument.body, {
				tabbableOnly: true
			});
			walker.currentNode = this.bindElement;
			for (let node = walker.previousNode(); node !== null; node = walker.previousNode()) {
				if (!container.contains(node)) {
					return node;
				}
			}
			return null;
		}
		getTabStopAfterBindElement(container) {
			const walker = ui_a11y.FocusNavigator.createWalker(this.bindElement.ownerDocument.body, {
				tabbableOnly: true
			});
			walker.currentNode = this.bindElement;
			for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
				if (!container.contains(node)) {
					return node;
				}
			}
			return null;
		}
		getTitleId() {
			return `${this.id}-title`;
		}
		getDescriptionId() {
			return `${this.id}-description`;
		}
		getPopupWidth() {
			return Math.min(400, Math.max(0, window.innerWidth - 32));
		}
		getPopupOffsetLeft(popupWidth) {
			if (!main_core.Type.isDomNode(this.bindElement)) {
				return 0;
			}
			if (this.popupAlignment === 'start') {
				return main_popup.Popup.getOption('angleLeftOffset') + this.popupOffsetLeftAdjustment;
			}
			return Math.round((this.bindElement.offsetWidth - popupWidth) / 2 + main_popup.Popup.getOption('angleLeftOffset')) + this.popupOffsetLeftAdjustment;
		}
		getPopupAngleOffset(popupWidth) {
			if (this.popupAlignment === 'start' && main_core.Type.isDomNode(this.bindElement)) {
				return Math.round(this.bindElement.offsetWidth / 2 + main_popup.Popup.getOption('angleMinTop') - main_popup.Popup.getOption('angleLeftOffset')) - this.popupOffsetLeftAdjustment;
			}
			return Math.round(popupWidth / 2 + main_popup.Popup.getOption('angleMinTop') - main_popup.Popup.getOption('angleLeftOffset')) - this.popupOffsetLeftAdjustment;
		}
		getContent() {
			if (this.content) {
				return this.content;
			}
			const innerChildren = [];
			if (!this.compact) {
				innerChildren.push(main_core.Dom.create('div', {
					props: {
						className: 'biconnector-aha-moment__visual'
					},
					children: [main_core.Dom.create('div', {
						props: {
							className: 'biconnector-aha-moment__ellipse'
						}
					}), main_core.Dom.create('img', {
						props: {
							className: 'biconnector-aha-moment__img_background',
							src: this.backgroundImageSrc,
							alt: ''
						}
					})]
				}), main_core.Dom.create('div', {
					props: {
						className: 'biconnector-aha-moment__logo-block'
					},
					children: [main_core.Dom.create('img', {
						props: {
							className: 'biconnector-aha-moment__image',
							src: this.imageSrc,
							alt: ''
						}
					})]
				}));
			}
			innerChildren.push(main_core.Dom.create('div', {
				props: {
					className: 'biconnector-aha-moment__content'
				},
				children: [main_core.Dom.create('div', {
					props: {
						className: 'biconnector-aha-moment__title',
						id: this.getTitleId()
					},
					text: this.title
				}), main_core.Dom.create('div', {
					props: {
						className: 'biconnector-aha-moment__description',
						id: this.getDescriptionId()
					},
					text: this.description
				})]
			}));
			const innerClassName = this.compact ? 'biconnector-aha-moment__inner biconnector-aha-moment__inner--compact' : 'biconnector-aha-moment__inner';
			const children = [main_core.Dom.create('div', {
				props: {
					className: innerClassName
				},
				children: innerChildren
			})];
			const actionsContainer = this.getActionsContainer();
			if (actionsContainer) {
				children.push(actionsContainer);
			}
			this.content = main_core.Dom.create('div', {
				props: {
					className: 'biconnector-aha-moment'
				},
				children
			});
			return this.content;
		}
		getActionsContainer() {
			if (this.actions.length === 0) {
				return null;
			}
			return main_core.Dom.create('div', {
				props: {
					className: 'biconnector-aha-moment__actions'
				},
				children: this.actions.map(action => this.createActionButton(action))
			});
		}
		createActionButton(action) {
			const button = main_core.Dom.create('button', {
				props: {
					className: `biconnector-aha-moment__action biconnector-aha-moment__action--${action.style}`,
					type: 'button'
				},
				text: action.text
			});
			main_core.Event.bind(button, 'click', () => {
				if (action.markAsViewed) {
					this.markAsViewed();
				}
				this.popup?.close();
				if (main_core.Type.isFunction(action.onclick)) {
					action.onclick(this, action);
				}
			});
			return button;
		}
		normalizeActions(actions = []) {
			if (!main_core.Type.isArray(actions)) {
				return [];
			}
			return actions.filter(action => main_core.Type.isPlainObject(action) && main_core.Type.isStringFilled(action.text)).map(action => ({
				text: action.text,
				style: action.style === 'primary' ? 'primary' : 'secondary',
				markAsViewed: action.markAsViewed !== false,
				onclick: main_core.Type.isFunction(action.onclick) ? action.onclick : null
			}));
		}
		closeSpotlight() {
			if (!this.spotlight) {
				return;
			}
			this.spotlight.close();
		}
		cancelScheduledShow() {
			if (this.showTimeoutId === null) {
				return;
			}
			window.clearTimeout(this.showTimeoutId);
			this.showTimeoutId = null;
		}
	}

	exports.AhaMoment = AhaMoment;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, BX.Main, BX.UI.Accessibility);
