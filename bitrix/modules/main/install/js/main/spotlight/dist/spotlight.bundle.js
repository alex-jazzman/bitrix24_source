/* eslint-disable */
(function (exports, main_core, main_core_events, ui_dialogs_messagebox) {
	'use strict';

	class SpotLight {
		container;
		popup;
		id;
		options;
		targetElement;
		targetElementRect;
		targetElementFixed;
		targetElementVisible;
		targetVertex;
		content;
		title;
		top;
		left;
		lightMode;
		autoSave;
		zIndex;
		color;
		observerTimeoutId;
		observerTimeout;
		closing;
		closed;
		instanceKey = Symbol('SpotLight');
		constructor(options) {
			this.container = null;
			this.popup = null;
			this.id = `spotlight-${main_core.Text.getRandom()}`;
			this.options = {};
			this.targetElement = null;
			this.targetElementRect = null;
			this.targetElementFixed = false;
			this.targetElementVisible = false;
			this.targetVertex = 'top-left';
			this.content = null;
			this.title = null;
			this.top = 0;
			this.left = 0;
			this.lightMode = false;
			this.autoSave = false;
			this.zIndex = null;
			this.color = null;
			this.observerTimeoutId = null;
			this.observerTimeout = 1000;
			this.closing = false;
			this.closed = false;
			this.setOptions(options);
			if (!this.targetElement) {
				throw new Error("BX.SpotLight: 'targetElement' is not a DOMNode.");
			}
			this.handlePageResize = this.handlePageResize.bind(this);
		}
		setOptions(inputOptions) {
			const options = main_core.Type.isPlainObject(inputOptions) ? inputOptions : {};
			this.options = options;
			this.setTargetElement(options.renderTo);
			this.setTargetElement(options.targetElement);
			this.setTargetVertex(options.targetVertex);
			this.setZindex(options.zIndex);
			this.setLightMode(options.lightMode);
			this.setContent(options.content);
			this.setTitle(options.title);
			this.setColor(options.color);
			this.setOffsetLeft(options.left);
			this.setOffsetTop(options.top);
			this.setAutoSave(options.autoSave);
			this.setObserverTimeout(options.observerTimeout);
			this.setId(options.id);
		}
		bindEvents(events) {
			this.forEachHandler(events, (eventName, handler) => {
				main_core_events.EventEmitter.subscribe(this, eventName, handler, {
					compatMode: true,
					useGlobalNaming: true
				});
			});
		}
		unbindEvents(events) {
			this.forEachHandler(events, (eventName, handler) => {
				main_core_events.EventEmitter.unsubscribe(this, eventName, handler, {
					useGlobalNaming: true
				});
			});
		}
		forEachHandler(events, callback) {
			if (!main_core.Type.isPlainObject(events)) {
				return;
			}
			for (const [eventName, handler] of Object.entries(events)) {
				const cb = main_core.Type.isFunction(handler) ? handler : main_core.Reflection.getClass(handler);
				if (cb) {
					callback(this.getFullEventName(eventName), cb);
				}
			}
		}
		getOptions() {
			return this.options;
		}
		getId() {
			return this.id;
		}
		setId(id) {
			if (main_core.Type.isStringFilled(id)) {
				this.id = id;
			}
		}
		getZindex() {
			if (!main_core.Type.isNull(this.zIndex)) {
				return this.zIndex;
			}
			return this.getGlobalIndex(this.getTargetElement()) + 1;
		}
		getGlobalIndex(target) {
			let element = target;
			let index = 0;
			do {
				const propertyValue = main_core.Dom.style(element, 'z-index');
				if (propertyValue !== 'auto') {
					index = main_core.Text.toInteger(propertyValue);
				}
				element = this.getAncestor(element);
			} while (element && element.tagName !== 'BODY');
			return index;
		}
		setZindex(zIndex) {
			if (main_core.Type.isNumber(zIndex) || main_core.Type.isNull(zIndex)) {
				this.zIndex = zIndex;
			}
		}
		getAncestor(element) {
			if (element.parentElement) {
				return element.parentElement;
			}
			const root = element.parentNode;
			return root instanceof ShadowRoot ? root.host : null;
		}
		isFixedPosition(element) {
			let currentElement = element;
			while (currentElement && currentElement.tagName !== 'BODY') {
				const position = window.getComputedStyle(currentElement).getPropertyValue('position');
				if (position === 'fixed') {
					return true;
				}
				currentElement = this.getAncestor(currentElement);
			}
			return false;
		}
		getContent() {
			return this.content;
		}
		setContent(content) {
			if (main_core.Type.isStringFilled(content) || main_core.Type.isDomNode(content) || main_core.Type.isNull(content)) {
				this.content = content;
			}
		}
		getTitle() {
			return this.title;
		}
		setTitle(title) {
			if (main_core.Type.isStringFilled(title) || main_core.Type.isNull(title)) {
				this.title = title;
			}
		}
		getTargetElement() {
			return this.targetElement;
		}
		setTargetElement(target) {
			let targetElement = target;
			if (main_core.Type.isStringFilled(targetElement)) {
				targetElement = this.findBySelector(targetElement) || document.getElementById(targetElement);
			}
			if (main_core.Type.isDomNode(targetElement)) {
				this.targetElement = targetElement;
				this.renderTo = targetElement;
			}
		}
		findBySelector(selector) {
			try {
				return document.querySelector(selector);
			} catch {
				return null;
			}
		}
		getOffsetLeft() {
			return this.left;
		}
		setOffsetLeft(offset) {
			if (main_core.Type.isNumber(offset)) {
				this.left = offset;
			}
		}
		getOffsetTop() {
			return this.top;
		}
		setOffsetTop(offset) {
			if (main_core.Type.isNumber(offset)) {
				this.top = offset;
			}
		}
		getLightMode() {
			return this.lightMode;
		}
		setLightMode(mode) {
			if (main_core.Type.isBoolean(mode)) {
				this.lightMode = mode;
			}
		}
		getColor() {
			return this.color;
		}
		setColor(color) {
			this.color = color;
			main_core.Dom.style(this.container, 'color', this.getColor() ?? null);
		}
		getAutoSave() {
			return this.autoSave;
		}
		setAutoSave(mode) {
			if (main_core.Type.isBoolean(mode)) {
				this.autoSave = mode;
			}
		}
		getObserverTimeout() {
			return this.observerTimeout;
		}
		setObserverTimeout(timeout) {
			if (main_core.Type.isNumber(timeout) && timeout >= 0) {
				this.observerTimeout = timeout;
			}
		}
		getTargetVertex() {
			return this.targetVertex;
		}
		setTargetVertex(vertex) {
			if (main_core.Type.isStringFilled(vertex)) {
				this.targetVertex = vertex;
			}
		}
		getPopup() {
			if (this.popup) {
				return this.popup;
			}
			const messageBox = ui_dialogs_messagebox.MessageBox.create({
				message: this.getContent(),
				title: this.getTitle(),
				modal: true,
				okCaption: main_core.Loc.getMessage('MAIN_SPOTLIGHT_UNDERSTAND'),
				onOk: () => {
					try {
						this.fireEvent('onPopupAccept');
						this.emitCompat('spotLightOk', [this.getTargetElement(), this]);
					} finally {
						this.close();
					}
				},
				buttons: ui_dialogs_messagebox.MessageBoxButtons.OK,
				popupOptions: {
					bindElement: this.container ?? this.getTargetElement(),
					offsetTop: 10,
					angle: {
						position: 'top'
					},
					animation: {
						showClassName: 'main-spot-light-popup-animation',
						closeAnimationType: 'animation'
					},
					closeByEsc: true,
					fixed: this.isFixedPosition(this.getTargetElement()),
					events: {
						onPopupShow: () => {
							this.fireEvent('onPopupShow');
						},
						onPopupClose: () => {
							try {
								this.fireEvent('onPopupClose');
							} finally {
								this.close();
							}
						}
					}
				}
			});
			const popup = messageBox.getPopupWindow();
			if (this.closed) {
				popup.destroy();
				return popup;
			}
			this.popup = popup;
			return this.popup;
		}
		getTargetContainer() {
			if (this.container) {
				return this.container;
			}
			this.container = main_core.Dom.create('div', {
				dataset: {
					testid: 'main-spotlight'
				},
				attrs: {
					className: this.getLightMode() ? 'main-spot-light main-spot-light-white' : 'main-spot-light'
				},
				events: {
					mouseenter: this.handleTargetMouseEnter.bind(this),
					mouseleave: this.handleTargetMouseLeave.bind(this)
				}
			});
			if ('ontouchstart' in window) {
				main_core.Event.bind(this.container, 'touchstart', this.handleTargetMouseEnter.bind(this));
			}
			return this.container;
		}
		adjustPosition() {
			const container = this.container;
			if (!container) {
				return;
			}
			const targetElement = this.getTargetElement();
			const isFixed = this.isFixedPosition(targetElement);
			this.targetElementFixed = isFixed;
			const rect = this.getTargetElementRect(isFixed);
			this.targetElementRect = rect;
			this.targetElementVisible = this.isTargetElementVisible();
			if (!this.targetElementVisible) {
				container.hidden = true;
				return;
			}
			let left = 0;
			let top = 0;
			const vertex = this.getTargetVertex();
			switch (vertex) {
				case 'top-center':
					left = rect.left + rect.width / 2;
					top = rect.top;
					break;
				case 'top-right':
					left = rect.right;
					top = rect.top;
					break;
				case 'middle-left':
					left = rect.left;
					top = rect.top + rect.height / 2;
					break;
				case 'middle-center':
					left = rect.left + rect.width / 2;
					top = rect.top + rect.height / 2;
					break;
				case 'middle-right':
					left = rect.right;
					top = rect.top + rect.height / 2;
					break;
				case 'bottom-left':
					left = rect.left;
					top = rect.bottom;
					break;
				case 'bottom-center':
					left = rect.left + rect.width / 2;
					top = rect.bottom;
					break;
				case 'bottom-right':
					left = rect.right;
					top = rect.bottom;
					break;
				case 'top-left':
				default:
					left = rect.left;
					top = rect.top;
					break;
			}
			container.hidden = false;
			main_core.Dom.style(container, 'left', `${left + this.getOffsetLeft()}px`);
			main_core.Dom.style(container, 'top', `${top + this.getOffsetTop()}px`);
			main_core.Dom.style(container, 'zIndex', this.getZindex());
			main_core.Dom.style(container, 'color', this.getColor() ?? null);
			main_core.Dom.style(container, 'position', isFixed ? 'fixed' : null);
			if (this.popup && this.popup.isFixed() !== isFixed) {
				this.popup.setFixed(isFixed);
			}
			if (this.popup?.isShown()) {
				this.popup.adjustPosition();
			}
		}
		handlePageResize() {
			this.adjustPosition();
		}
		handleTargetMouseEnter() {
			this.fireEvent('onTargetEnter');
			if (this.getContent() && this.container) {
				this.getPopup().show();
			}
			if (this.getAutoSave()) {
				this.save();
			}
		}
		handleTargetMouseLeave() {
			this.fireEvent('onTargetLeave');
		}
		getTargetElementRect(isFixed) {
			const targetElement = this.getTargetElement();
			return isFixed ? targetElement.getBoundingClientRect() : main_core.Dom.getPosition(targetElement);
		}
		isTargetElementVisible() {
			const targetElement = this.getTargetElement();
			return (targetElement.offsetWidth > 0 || targetElement.offsetHeight > 0 || targetElement.getClientRects().length > 0) && main_core.Dom.style(targetElement, 'visibility') !== 'hidden';
		}
		handleTargetElementResize() {
			const previousRect = this.targetElementRect;
			if (!previousRect) {
				this.adjustPosition();
				return;
			}
			const currentRect = this.getTargetElementRect(this.targetElementFixed);
			if (
			this.isTargetElementVisible() !== this.targetElementVisible || currentRect.left !== previousRect.left || currentRect.right !== previousRect.right || currentRect.top !== previousRect.top || currentRect.bottom !== previousRect.bottom) {
				this.adjustPosition();
			}
		}
		show() {
			if (this.closing) {
				return;
			}
			this.closed = false;
			if (!this.getTargetContainer().parentNode) {
				main_core.Event.bind(window, 'resize', this.handlePageResize);
				main_core.Event.bind(window, 'load', this.handlePageResize);
				main_core_events.EventEmitter.unsubscribe(main_core_events.EventEmitter.GLOBAL_TARGET, 'onFrameDataProcessed', this.handlePageResize);
				main_core_events.EventEmitter.subscribe(main_core_events.EventEmitter.GLOBAL_TARGET, 'onFrameDataProcessed', this.handlePageResize, {
					compatMode: true
				});
				this.unbindEvents(this.getOptions().events);
				this.bindEvents(this.getOptions().events);
				main_core.Dom.append(this.getTargetContainer(), document.body);
				this.popup?.setBindElement(this.getTargetContainer());
				this.stopObserver();
				if (this.getObserverTimeout()) {
					this.observerTimeoutId = setInterval(this.handleTargetElementResize.bind(this), this.getObserverTimeout());
				}
			}
			try {
				this.fireEvent('onShow');
			} finally {
				this.adjustPosition();
			}
		}
		close() {
			if (this.closing || !this.container && !this.popup) {
				return;
			}
			this.closing = true;
			this.closed = true;
			try {
				this.fireEvent('onClose');
			} finally {
				try {
					this.removeMarker();
				} finally {
					this.closing = false;
				}
			}
		}
		removeMarker() {
			this.stopObserver();
			main_core.Event.unbind(window, 'resize', this.handlePageResize);
			main_core.Event.unbind(window, 'load', this.handlePageResize);
			main_core_events.EventEmitter.unsubscribe(main_core_events.EventEmitter.GLOBAL_TARGET, 'onFrameDataProcessed', this.handlePageResize);
			this.unbindEvents(this.getOptions().events);
			main_core.Dom.remove(this.container);
			this.container = null;
			this.targetElementRect = null;
			const popup = this.popup;
			this.popup = null;
			popup?.destroy();
		}
		destroy() {
			try {
				this.close();
			} finally {
				for (const [id, spotlight] of Object.entries(SpotLight.Manager.spotlights)) {
					if (spotlight.instanceKey === this.instanceKey) {
						SpotLight.Manager.remove(id);
					}
				}
			}
		}
		stopObserver() {
			if (this.observerTimeoutId) {
				clearInterval(this.observerTimeoutId);
				this.observerTimeoutId = null;
			}
		}
		save() {
			const optionName = `view_date_${this.getId()}`;
			BX.userOptions.save('spotlight', optionName, null, Math.floor(Date.now() / 1000));
			BX.userOptions.send(null);
		}
		fireEvent(eventName) {
			if (main_core.Type.isStringFilled(eventName)) {
				this.emitCompat(this.getFullEventName(eventName), [this]);
			}
		}
		emitCompat(eventName, params) {
			const event = new main_core_events.BaseEvent({
				data: params,
				compatData: params
			});
			main_core_events.EventEmitter.emit(this, eventName, event, {
				useGlobalNaming: true
			});
		}
		getFullEventName(shortName) {
			return `BX.SpotLight:${shortName}`;
		}
		static Manager = {
			spotlights: Object.create(null),
			create(inputOptions) {
				const options = main_core.Type.isPlainObject(inputOptions) ? inputOptions : {};
				const id = options.id;
				if (!main_core.Type.isStringFilled(id)) {
					throw new Error("'id' parameter is required.");
				}
				if (this.get(id)) {
					throw new Error("The spotlight instance with the same 'id' already exists.");
				}
				const spotlight = new SpotLight(options);
				this.spotlights[id] = spotlight;
				return spotlight;
			},
			get(id) {
				return this.spotlights[id] ?? null;
			},
			remove(id) {
				delete this.spotlights[id];
			}
		};
	}

	exports.SpotLight = SpotLight;

})(this.BX = this.BX || {}, BX, BX.Event, BX.UI.Dialogs);
//# sourceMappingURL=spotlight.bundle.js.map
