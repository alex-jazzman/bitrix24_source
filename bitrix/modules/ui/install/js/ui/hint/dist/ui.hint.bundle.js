/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_popup, ui_iconSet_api_core) {
	'use strict';

	const POPUP_ANGLE_HALF_WIDTH = 17;
	const SCROLLABLE_OVERFLOW_VALUES = new Set(['auto', 'scroll', 'overlay']);
	let instanceCounter = 0;
	const cursorPositions = new WeakMap();
	const trackCursor = ownerDocument => {
		if (cursorPositions.has(ownerDocument)) {
			return;
		}
		cursorPositions.set(ownerDocument, {
			x: 0,
			y: 0
		});
		main_core.Event.bind(ownerDocument, 'mousemove', e => {
			cursorPositions.set(ownerDocument, {
				x: e.x,
				y: e.y
			});
		});
	};
	const hasText = text => main_core.Type.isString(text) && text.trim() !== '';
	const isHovered = (cursorPosition, element) => {
		const rect = element.getBoundingClientRect();
		const xMin = rect.x;
		const xMax = rect.x + rect.width;
		const yMin = rect.y;
		const yMax = rect.y + rect.height;
		return cursorPosition.x >= xMin && cursorPosition.x <= xMax && cursorPosition.y >= yMin && cursorPosition.y <= yMax;
	};
	const getAnchorWidth = anchorNode => {
		const rect = anchorNode.getBoundingClientRect();
		return rect.width || anchorNode.offsetWidth;
	};
	const getCenteredAngleOffset = anchorNode => {
		const anchorWidth = getAnchorWidth(anchorNode);
		return anchorWidth ? main_popup.Popup.getOption('angleLeftOffset') - POPUP_ANGLE_HALF_WIDTH + anchorWidth / 2 : false;
	};
	const getCenteredAngleOffsetByPosition = (anchorNode, popupContainer) => {
		const anchorRect = anchorNode.getBoundingClientRect();
		const popupRect = popupContainer.getBoundingClientRect();
		return anchorRect.width ? anchorRect.left + anchorRect.width / 2 - popupRect.left - POPUP_ANGLE_HALF_WIDTH : false;
	};
	const getAngleOffsetRange = (popupContainer, angleElement, anglePosition) => {
		const styles = getComputedStyle(popupContainer);
		const isBottom = anglePosition === 'bottom';
		const leftRadius = parseFloat(isBottom ? styles.borderBottomLeftRadius : styles.borderTopLeftRadius) || 0;
		const rightRadius = parseFloat(isBottom ? styles.borderBottomRightRadius : styles.borderTopRightRadius) || 0;
		const angleWidth = angleElement.offsetWidth || POPUP_ANGLE_HALF_WIDTH * 2;
		const max = popupContainer.offsetWidth - angleWidth - rightRadius;
		return {
			min: leftRadius,
			max: Math.max(max, leftRadius)
		};
	};
	const shiftPopupHorizontally = (popupContainer, desiredShift) => {
		const popupRect = popupContainer.getBoundingClientRect();
		const viewportWidth = popupContainer.ownerDocument.documentElement.clientWidth;
		const shift = desiredShift > 0 ? Math.min(desiredShift, Math.max(0, viewportWidth - popupRect.right)) : Math.max(desiredShift, Math.min(0, -popupRect.left));
		if (shift !== 0) {
			const popupLeft = parseFloat(String(main_core.Dom.style(popupContainer, 'left'))) || 0;
			main_core.Dom.style(popupContainer, 'left', `${popupLeft + shift}px`);
		}
		return shift;
	};
	const isScrollableY = element => {
		const {
			overflowY
		} = getComputedStyle(element);
		return SCROLLABLE_OVERFLOW_VALUES.has(overflowY) && element.scrollHeight > element.clientHeight;
	};
	class Manager {
		id;
		attributeName = 'data-hint';
		attributeHtmlName = 'data-hint-html';
		attributeInitName = 'data-hint-init';
		attributeInteractivityName = 'data-hint-interactivity';
		classNameContent = 'ui-hint-content';
		#className = 'ui-hint';
		#classNameIcon = 'ui-hint-icon';
		#classNamePopup = 'ui-hint-popup';
		#classNamePopupInteractivity = 'ui-hint-popup-interactivity';
		#attributeSizeName = 'data-hint-size';
		popup = null;
		content = null;
		popupParameters = null;
		ownerDocument = null;
		#popupAnchor = null;
		#isExternalPopup = false;
		#isShownByHint = false;
		#leaveBoundPopups = new WeakSet();
		#pendingHideTimeout = null;
		#attributeIconName = 'data-hint-icon';
		#defaultIcon = ui_iconSet_api_core.Main.HELP;
		#iconResolver = null;
		constructor(params = {}) {
			instanceCounter++;
			this.id = params.id || `ui-hint-popup-${Date.now()}-${instanceCounter}`;
			if (params.attributeName) {
				this.attributeName = params.attributeName;
			}
			if (params.attributeInitName) {
				this.attributeInitName = params.attributeInitName;
			}
			if (params.classNameIcon) {
				this.#classNameIcon = params.classNameIcon;
			}
			if (params.className) {
				this.#className = params.className;
			}
			if (params.content) {
				if (!main_core.Type.isDomNode(params.content)) {
					throw new Error('Parameter `content` should be a DOM Node.');
				}
				this.content = params.content;
			}
			if (params.popup) {
				if (!(params.popup instanceof main_popup.Popup)) {
					throw new TypeError('Parameter `popup` should be an instance of Popup.');
				}
				this.popup = params.popup;
				this.#isExternalPopup = true;
			}
			if (params.popupParameters) {
				this.popupParameters = params.popupParameters;
			}
			if (params.icon) {
				this.#defaultIcon = params.icon;
			}
			if (params.iconResolver) {
				this.#iconResolver = params.iconResolver;
			}
		}
		#getIconForNode(node) {
			if (this.#iconResolver) {
				const resolved = this.#iconResolver(node);
				if (main_core.Type.isString(resolved) && resolved !== '') {
					return resolved;
				}
			}
			const attributeIcon = node.getAttribute(this.#attributeIconName);
			if (main_core.Type.isString(attributeIcon) && attributeIcon !== '') {
				return attributeIcon;
			}
			if (node.hasAttribute('data-hint-outline')) {
				return ui_iconSet_api_core.Outline.QUESTION;
			}
			return this.#defaultIcon;
		}
		initPage() {
			if (document.body) {
				this.initByClassName();
			}
			main_core.Event.ready(() => this.initByClassName());
		}
		createInstance(params) {
			return new Manager(params || {});
		}
		initByClassName(context) {
			const root = context || document.body;
			if (!root) {
				return;
			}
			const nodes = [...root.getElementsByClassName(this.#className)];
			nodes.forEach(node => this.initNode(node));
			this.#initOwnerDocument(root);
		}
		init(context) {
			const root = context || document.body;
			if (!root) {
				return;
			}
			const nodes = [...root.querySelectorAll(`[${this.attributeName}]`)];
			nodes.forEach(node => this.initNode(node));
			this.#initOwnerDocument(root);
		}
		initOwnerDocument(element) {
			if (!element) {
				return;
			}
			this.#initOwnerDocument(element);
		}
		#initOwnerDocument(element) {
			const ownerDocument = element.nodeType === Node.DOCUMENT_NODE ? element : element.ownerDocument;
			if (!ownerDocument || ownerDocument === this.ownerDocument) {
				return;
			}
			this.ownerDocument = ownerDocument;
			trackCursor(ownerDocument);
		}
		get cursorPosition() {
			return this.ownerDocument && cursorPositions.get(this.ownerDocument) || {
				x: 0,
				y: 0
			};
		}
		set cursorPosition(position) {
			if (this.ownerDocument) {
				cursorPositions.set(this.ownerDocument, position);
			}
		}
		createNode(text) {
			const node = document.createElement('span');
			node.setAttribute(this.attributeName, text);
			this.initNode(node);
			return node;
		}
		initNode(node) {
			if (node.getAttribute(this.attributeInitName)) {
				return;
			}
			node.setAttribute(this.attributeInitName, 'y');
			let text = node.getAttribute(this.attributeName);
			if (!hasText(text)) {
				return;
			}
			if (!node.hasAttribute(this.attributeHtmlName)) {
				text = main_core.Text.encode(text);
			}
			text = text.trim().replaceAll(/\r?\n/g, '<br>');
			const hasIcon = !node.hasAttribute('data-hint-no-icon');
			if (hasIcon) {
				this.#renderIcon(node);
			}
			const center = node.hasAttribute('data-hint-center');
			main_core.Event.bind(node, 'mouseenter', () => this.show(node, text || '', center, true));
			main_core.Event.bind(node, 'mouseleave', () => this.hide(node));
		}
		#renderIcon(node) {
			main_core.Dom.addClass(node, this.#className);
			const iconName = this.#getIconForNode(node);
			const iconInstance = new ui_iconSet_api_core.Icon({
				icon: iconName
			});
			const iconElement = iconInstance.render();
			main_core.Dom.addClass(iconElement, this.#classNameIcon);
			const existingIconNode = node.querySelector(`.${this.#classNameIcon}`);
			if (existingIconNode) {
				main_core.Dom.replace(existingIconNode, iconElement);
			} else {
				node.prepend(iconElement);
			}
			const size = node.getAttribute(this.#attributeSizeName);
			if (size) {
				main_core.Dom.addClass(node, `--ui-hint-size-${size.toLowerCase()}`);
			}
		}
		#getTargetContainer(node) {
			let parent = node.parentElement;
			const ownerDocument = node.ownerDocument;
			while (parent && parent !== ownerDocument.body) {
				if (isScrollableY(parent)) {
					const style = getComputedStyle(parent);
					if (style.position === 'static') {
						main_core.Dom.style(parent, 'position', 'relative');
					}
					return parent;
				}
				parent = parent.parentElement;
			}
			return ownerDocument.body;
		}
		#validateAnchor(anchorNode, check) {
			if (!check) {
				return true;
			}
			const value = anchorNode.getAttribute(this.attributeName);
			return main_core.Type.isString(value);
		}
		#ensurePopup(anchorNode, centerPos) {
			const targetContainer = this.#getTargetContainer(anchorNode);
			if (!this.content) {
				this.content = document.createElement('div');
				main_core.Dom.addClass(this.content, this.classNameContent);
			}
			if (this.popup && this.popup.isDestroyed()) {
				this.popup = null;
				this.#popupAnchor = null;
				this.#isExternalPopup = false;
			}
			const popup = this.popup && this.#isExternalPopup ? this.#attachExternalPopup(this.popup, anchorNode, targetContainer) : this.#attachOwnPopup(anchorNode, centerPos, targetContainer);
			this.#bindPopupLeave(popup);
			this.#syncContent(popup);
			return popup;
		}
		#attachOwnPopup(anchorNode, centerPos, targetContainer) {
			if (this.popup && this.#popupAnchor === anchorNode && this.popup.getTargetContainer() === targetContainer) {
				this.popup.setBindElement(anchorNode);
				return this.popup;
			}
			this.popup?.destroy();
			const popup = new main_popup.Popup(this.id, anchorNode, {
				...this.#buildPopupParams(anchorNode, centerPos),
				targetContainer
			});
			this.popup = popup;
			this.#popupAnchor = anchorNode;
			return popup;
		}
		#syncContent(popup) {
			if (this.content && !popup.getPopupContainer().contains(this.content)) {
				popup.setContent(this.content);
			}
		}
		#attachExternalPopup(popup, anchorNode, targetContainer) {
			if (this.#popupAnchor !== anchorNode) {
				popup.setBindElement(anchorNode);
			}
			if (popup.getTargetContainer() !== targetContainer) {
				popup.setTargetContainer(targetContainer);
			}
			this.#popupAnchor = anchorNode;
			return popup;
		}
		#bindPopupLeave(popup) {
			if (this.#leaveBoundPopups.has(popup)) {
				return;
			}
			this.#leaveBoundPopups.add(popup);
			main_core.Event.bind(popup.getPopupContainer(), 'mouseleave', () => {
				if (popup === this.popup && this.#isShownByHint) {
					this.hide(popup.getPopupContainer());
				}
			});
			popup.subscribe('onClose', () => {
				if (popup === this.popup) {
					this.#isShownByHint = false;
				}
			});
		}
		#buildPopupParams(anchorNode, centerPos) {
			const base = this.#applyBasePopupParams(this.popupParameters);
			return this.#applyAnglePopupParams(base, anchorNode, centerPos);
		}
		#applyBasePopupParams(params) {
			return {
				content: this.content ?? undefined,
				className: this.#classNamePopup,
				darkMode: true,
				focusTrap: false,
				animation: 'fading-slide',
				...params
			};
		}
		#applyAnglePopupParams(params, anchorNode, centerPos) {
			const result = {
				...params
			};
			if (centerPos) {
				result.offsetLeft ??= 0;
				result.angle ??= {
					offset: 0
				};
				result.events ??= {
					onPopupShow: () => {
						this.fixPopupAngle();
					}
				};
			} else if (main_core.Type.isNil(result.angle)) {
				const offset = getCenteredAngleOffset(anchorNode);
				result.angle = offset === false ? true : {
					offset
				};
			}
			return result;
		}
		fixPopupAngle(anchorNode) {
			const popup = this.popup;
			const angleElement = popup ? this.#getAngleElement(popup) : null;
			if (!popup || !angleElement) {
				return;
			}
			const popupContainer = popup.getPopupContainer();
			setTimeout(() => {
				if (popup !== this.popup || popup.isDestroyed()) {
					return;
				}
				const isBottomAngle = popup.isBottomAngle();
				const popupWidth = popupContainer.offsetWidth;
				let offset = anchorNode ? getCenteredAngleOffsetByPosition(anchorNode, popupContainer) : popupWidth ? popupWidth / 2 - POPUP_ANGLE_HALF_WIDTH : false;
				if (offset !== false) {
					const range = getAngleOffsetRange(popupContainer, angleElement, isBottomAngle ? 'bottom' : 'top');
					const clampedOffset = Math.min(Math.max(offset, range.min), range.max);
					const popupShift = anchorNode && clampedOffset !== offset ? shiftPopupHorizontally(popupContainer, offset - clampedOffset) : 0;
					offset = Math.min(Math.max(offset - popupShift, range.min), range.max);
				}
				if (isBottomAngle) {
					main_core.Dom.style(angleElement, 'left', '0');
					main_core.Dom.style(angleElement, 'marginLeft', offset === false ? '' : `${offset}px`);
				} else {
					main_core.Dom.style(angleElement, 'marginLeft', '0');
					main_core.Dom.style(angleElement, 'left', offset === false ? '' : `${offset}px`);
				}
			}, 0);
		}
		#getAngleElement(popup) {
			return popup.getPopupContainer()?.querySelector(':scope > .popup-window-angly') ?? null;
		}
		#applyInteractivity(popup, anchorNode) {
			const popupContainer = popup.getPopupContainer();
			if (anchorNode.hasAttribute(this.attributeInteractivityName)) {
				main_core.Dom.addClass(popupContainer, this.#classNamePopupInteractivity);
			} else {
				main_core.Dom.removeClass(popupContainer, this.#classNamePopupInteractivity);
			}
		}
		#renderContent(html) {
			if (this.content) {
				this.content.innerHTML = html;
			}
		}
		#fixCenterVisibility(popup) {
			const cont = popup.getPopupContainer();
			main_core.Dom.style(cont, 'visibility', 'hidden');
			setTimeout(() => {
				main_core.Dom.style(cont, 'visibility', '');
			}, 10);
		}
		show(anchorNode, html, centerPos = false, checkAttribute = false) {
			if (!this.#validateAnchor(anchorNode, checkAttribute)) {
				return;
			}
			const text = main_core.Type.isNumber(html) ? String(html) : html;
			if (!hasText(text)) {
				if (anchorNode === this.#popupAnchor) {
					this.hide();
				}
				return;
			}
			this.#cancelPendingHide();
			const popup = this.#ensurePopup(anchorNode, centerPos);
			this.#applyInteractivity(popup, anchorNode);
			this.#renderContent(text);
			if (popup.isShown()) {
				popup.adjustPosition();
			}
			popup.show();
			this.#isShownByHint = true;
			if (centerPos) {
				this.#fixCenterVisibility(popup);
			} else {
				this.fixPopupAngle(anchorNode);
			}
		}
		hide(anchorNode) {
			if (!this.popup) {
				return;
			}
			this.#cancelPendingHide();
			if (anchorNode && anchorNode.hasAttribute(this.attributeInteractivityName)) {
				this.#pendingHideTimeout = setTimeout(() => {
					this.#pendingHideTimeout = null;
					if (this.popup && !this.popup.isDestroyed() && !isHovered(this.cursorPosition, this.popup.getPopupContainer())) {
						this.popup.close();
					}
				}, 100);
			} else {
				this.popup.close();
			}
		}
		#cancelPendingHide() {
			if (this.#pendingHideTimeout !== null) {
				clearTimeout(this.#pendingHideTimeout);
				this.#pendingHideTimeout = null;
			}
		}
	}

	const hintManager = new Manager();
	hintManager.initPage();

	exports.Hint = hintManager;

})(this.BX.UI = this.BX.UI || {}, BX, BX.Main, BX.UI.IconSet);
//# sourceMappingURL=ui.hint.bundle.js.map
