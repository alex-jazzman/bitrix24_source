/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, main_core, main_core_events, main_popup) {
	'use strict';

	class GuideConditionColor {
		static WARNING = '--condition-warning';
		static ALERT = '--condition-alert';
		static PRIMARY = '--condition-primary';
		static COPILOT = '--condition-copilot';
	}

	class Step extends main_core.Event.EventEmitter {
		constructor(options) {
			super(options);
			this.target = null;
			if (main_core.Type.isString(options.target) && options.target !== '' || main_core.Type.isFunction(options.target) || main_core.Type.isDomNode(options.target)) {
				this.target = options.target;
			}
			this.id = options.id || null;
			this.text = options.text;
			this.areaPadding = options.areaPadding;
			this.link = options.link || '';
			this.linkTitle = options.linkTitle || null;
			this.rounded = options.rounded || false;
			this.title = options.title || null;
			this.iconSrc = options.iconSrc || null;
			this.article = options.article || null;
			this.articleAnchor = options.articleAnchor || null;
			this.infoHelperCode = options.infoHelperCode || null;
			this.position = options.position || null;
			this.cursorMode = options.cursorMode || false;
			this.targetEvent = options.targetEvent || null;
			this.buttons = options.buttons || [];
			this.condition = options.condition || null;
			const events = main_core.Type.isPlainObject(options.events) ? options.events : {};
			for (const eventName in events) {
				const callback = main_core.Type.isFunction(events[eventName]) ? events[eventName] : main_core.Reflection.getClass(events[eventName]);
				if (callback) {
					this.subscribe(this.constructor.getFullEventName(eventName), (...args) => {
						callback(...args);
					});
				}
			}
		}
		getCondition() {
			return this.condition;
		}
		getTarget() {
			if (main_core.Type.isString(this.target) && this.target !== '') {
				return document.querySelector(this.target);
			}
			if (main_core.Type.isFunction(this.target)) {
				return this.target();
			}
			return this.target;
		}
		getTargetPos() {
			const target = this.getTarget();
			if (main_core.Type.isDomNode(target)) {
				return main_core.Dom.getPosition(target);
			}
		}
		isTargetVisible() {
			const target = this.getTarget();
			return main_core.Type.isDomNode(target) && document.body.contains(target) && main_core.Dom.isShownRecursive(target);
		}
		getId() {
			return this.id;
		}
		getButtons() {
			return this.buttons;
		}
		getAreaPadding() {
			return this.areaPadding;
		}
		getRounded() {
			return this.rounded;
		}
		getText() {
			return this.text;
		}
		getLink() {
			return this.link;
		}
		getLinkTitle() {
			return this.linkTitle;
		}
		getTitle() {
			return this.title;
		}
		getIconSrc() {
			return this.iconSrc;
		}
		getPosition() {
			return this.position;
		}
		getArticle() {
			return this.article;
		}
		getArticleAnchor() {
			return this.articleAnchor;
		}
		getInfoHelperCode() {
			return this.infoHelperCode;
		}
		getCursorMode() {
			return this.cursorMode;
		}
		getTargetEvent() {
			return this.targetEvent;
		}
		static getFullEventName(shortName) {
			return `Step:${shortName}`;
		}
		setTarget(target) {
			this.target = target;
		}
		initTargetEvent() {
			if (main_core.Type.isFunction(this.targetEvent)) {
				this.targetEvent();
				return;
			}
			this.getTarget().dispatchEvent(new MouseEvent(this.targetEvent));
		}
	}

	class Guide extends main_core.Event.EventEmitter {
		static ConditionColor = GuideConditionColor;
		constructor(options = {}) {
			super(options);
			options = main_core.Type.isPlainObject(options) ? options : {};
			this.steps = [];
			if (Array.isArray(options.steps)) {
				options.steps.forEach(step => {
					this.steps.push(new Step(step));
				});
			}
			if (this.steps.length < 1) {
				throw new Error("BX.UI.Tour.Guide: 'steps' argument is required.");
			}
			this.id = "ui-tour-guide-" + main_core.Text.getRandom();
			this.setId(options.id);
			this.autoSave = false;
			this.popup = null;
			this.layout = {
				overlay: null,
				element: null,
				title: null,
				text: null,
				link: null,
				closeIcon: {
					right: '0',
					top: '0'
				},
				btnContainer: null,
				nextBtn: null,
				backBtn: null,
				content: null,
				finalContent: null,
				counter: null,
				currentCounter: null,
				counterItems: []
			};
			this.buttons = options.buttons || "";
			this.onEvents = options.onEvents || false;
			this.currentStepIndex = 0;
			this.targetPos = null;
			this.clickOnBackBtn = false;
			this.targetClick = null;
			this.timeoutIds = [];
			this.helper = top.BX.Helper;
			this.targetContainer = main_core.Type.isDomNode(options.targetContainer) ? options.targetContainer : null;
			this.overlay = main_core.Type.isBoolean(options.overlay) ? options.overlay : true;
			this.canShowWithoutTarget = main_core.Type.isBoolean(options.canShowWithoutTarget) ? options.canShowWithoutTarget : true;
			this.finalStep = options.finalStep || false;
			this.finalText = options.finalText || "";
			this.finalTitle = options.finalTitle || "";
			this.simpleMode = options.simpleMode || false;
			this.setAutoSave(options.autoSave);
			const events = main_core.Type.isPlainObject(options.events) ? options.events : {};
			for (let eventName in events) {
				let cb = main_core.Type.isFunction(events[eventName]) ? events[eventName] : main_core.Reflection.getClass(events[eventName]);
				if (cb) {
					this.subscribe(this.constructor.getFullEventName(eventName), () => {
						cb();
					});
				}
			}
			main_core.Event.bind(window, "resize", this.handleResizeWindow.bind(this));
		}
		getId() {
			return this.id;
		}
		setId(id) {
			if (main_core.Type.isString(id) && id !== '') {
				this.id = id;
			}
		}
		getAutoSave() {
			return this.autoSave;
		}
		setAutoSave(mode) {
			if (main_core.Type.isBoolean(mode)) {
				this.autoSave = mode;
			}
		}
		save() {
			const optionName = "view_date_" + this.getId();
			BX.userOptions.save("ui-tour", optionName, null, Math.floor(Date.now() / 1000));
			BX.userOptions.send(null);
		}
		start() {
			this.emit(this.constructor.getFullEventName("onStart"), {
				guide: this
			});
			if (this.getAutoSave()) {
				this.save();
			}
			if (this.overlay) {
				this.setOverlay();
			}
			const popup = this.getPopup();
			popup.show();
			if (this.popup.getPopupContainer()) {
				main_core.Dom.removeClass(this.popup.getPopupContainer(), "popup-window-ui-tour-opacity");
			}
			this.showStep();
			main_core.Dom.addClass(this.layout.backBtn, "ui-tour-popup-btn-hidden");
			if (this.getCurrentStep().getTarget()) {
				main_core.Dom.addClass(this.getCurrentStep().getTarget(), "ui-tour-selector");
			}
		}
		close() {
			if (this.currentStepIndex === this.steps.length && this.onEvents) return;
			this.clearStepTimeouts();
			this.closeStep();
			this.emit(this.constructor.getFullEventName("onFinish"), {
				guide: this
			});
			if (this.popup) {
				this.popup.destroy();
			}
			if (this.layout.cursor) {
				main_core.Dom.remove(this.layout.cursor);
				this.layout.cursor = null;
			}
			if (this.onEvents) {
				this.increaseCurrentStepIndex();
			}
			main_core.Dom.remove(this.layout.overlay);
			main_core.Dom.removeClass(document.body, "ui-tour-body-overflow");
			if (this.getCurrentStep() && this.getCurrentStep().getTarget()) {
				this.getCurrentStep().getTarget().classList.remove("ui-tour-selector");
			}
			this.layout.overlay = null;
			this.layout.element = null;
			this.layout.title = null;
			this.layout.text = null;
			this.layout.link = null;
			this.layout.btnContainer = null;
			this.layout.nextBtn = null;
			this.layout.backBtn = null;
			this.layout.content = null;
			this.layout.finalContent = null;
			this.layout.counter = null;
			this.layout.currentCounter = null;
			this.layout.counterItems = [];
			this.popup = null;
		}
		showStep() {
			this.adjustEvents();
			main_core.Dom.removeClass(this.popup.getPopupContainer(), "popup-window-ui-tour-opacity");
			if (this.layout.element) {
				main_core.Dom.removeClass(this.layout.element, "ui-tour-overlay-element-opacity");
			}
			if (this.layout.backBtn) {
				this.setStepTimeout(() => {
					if (this.layout.backBtn) {
						this.layout.backBtn.style.display = "block";
					}
				}, 200);
			}
			if (this.overlay) {
				this.setOverlayElementForm();
			}
			if (this.getCurrentStep()) {
				this.setCoords(this.getCurrentStep().getTarget());
			}
			this.setPopupData();
		}
		showNextStep() {
			if (this.currentStepIndex === this.steps.length || !this.canShowWithoutTarget && !this.getCurrentStep().isTargetVisible()) {
				return;
			}
			if (this.getCurrentStep().getCursorMode()) {
				this.showCursor();
			} else {
				const popup = this.getPopup();
				popup.show();
				if (popup.getPopupContainer()) {
					main_core.Dom.removeClass(popup.getPopupContainer(), "popup-window-ui-tour-opacity");
				}
				if (this.getCurrentStep()) {
					this.setCoords(this.getCurrentStep().getTarget());
				}
				this.setPopupData();
			}
			this.adjustEvents();
			if (this.getCurrentStep() && this.getCurrentStep().getTarget()) {
				main_core.Dom.addClass(this.getCurrentStep().getTarget(), 'ui-tour-selector');
			}
		}
		adjustEvents() {
			let currentStep = this.getCurrentStep();
			currentStep.emit(currentStep.constructor.getFullEventName("onShow"), {
				step: currentStep,
				guide: this
			});
			this.unbindTargetClick();
			const target = currentStep.getTarget();
			if (target) {
				const clickEvent = e => {
					if (this.targetClick?.handler === clickEvent) {
						this.unbindTargetClick();
					}
					if (e.isTrusted) {
						this.close();
					}
					main_core_events.EventEmitter.emit('UI.Tour.Guide:clickTarget', this);
				};
				main_core.Event.bind(target, 'click', clickEvent);
				this.targetClick = {
					node: target,
					handler: clickEvent
				};
				const targetPosWindow = main_core.Dom.getPosition(target);
				if (!this.isTargetVisible(targetPosWindow)) {
					this.scrollToTarget(targetPosWindow);
				}
			}
		}
		setStepTimeout(callback, delay) {
			const timeoutId = window.setTimeout(() => {
				this.timeoutIds = this.timeoutIds.filter(id => id !== timeoutId);
				callback();
			}, delay);
			this.timeoutIds.push(timeoutId);
		}
		clearStepTimeouts() {
			this.timeoutIds.forEach(timeoutId => window.clearTimeout(timeoutId));
			this.timeoutIds = [];
		}
		unbindTargetClick() {
			if (this.targetClick) {
				main_core.Event.unbind(this.targetClick.node, 'click', this.targetClick.handler);
				this.targetClick = null;
			}
		}
		closeStep() {
			this.unbindTargetClick();
			const currentStep = this.getCurrentStep();
			if (currentStep) {
				currentStep.emit(currentStep.constructor.getFullEventName("onClose"), {
					step: currentStep,
					guide: this
				});
				const target = currentStep.getTarget();
				if (target) {
					main_core.Dom.removeClass(target, "ui-tour-selector");
				}
			}
		}
		setPopupPosition() {
			if (!this.getCurrentStep().getTarget() || this.targetPos === null || this.getCurrentStep().getPosition() === 'center') {
				this.getPopup().setBindElement(null);
				this.getPopup().setOffset({
					offsetLeft: 0,
					offsetTop: 0
				});
				this.getPopup().setAngle(false);
				this.getPopup().adjustPosition({
					forceTop: true,
					forceLeft: true,
					forceBindPosition: true
				});
				return;
			}
			let offsetLeft = 0;
			let offsetTop = -15;
			let angleOffset = 0;
			let anglePosition = "top";
			const bindOptions = {
				forceTop: true,
				forceLeft: true,
				forceBindPosition: true
			};
			const popupWidth = this.getPopup().getPopupContainer().offsetWidth;
			const clientWidth = document.documentElement.clientWidth;
			if (this.getCurrentStep().getPosition() === "right") {
				anglePosition = "left";
				offsetLeft = this.targetPos.width + 30;
				offsetTop = this.targetPos.height + this.getAreaPadding();
				if (this.targetPos.left + offsetLeft + popupWidth > clientWidth) {
					let left = this.targetPos.left - popupWidth;
					if (left > 0) {
						offsetLeft = -popupWidth - 30;
						anglePosition = "right";
					}
				}
			} else if (this.getCurrentStep().getPosition() === "left") {
				anglePosition = "right";
				offsetLeft = -this.targetPos.width - (popupWidth - this.targetPos.width) - 40;
				offsetTop = this.targetPos.height + this.getAreaPadding();
				if (this.targetPos.right + offsetLeft + popupWidth < clientWidth) {
					let left = this.targetPos.left - popupWidth;
					if (left < 0) {
						offsetLeft = this.targetPos.width + 40;
						anglePosition = "left";
					}
				}
			} else
				{
					bindOptions.forceLeft = false;
					bindOptions.forceTop = false;
					if (this.getCurrentStep().getPosition() === 'top') {
						bindOptions.position = 'top';
					}
					if (this.getCurrentStep().getRounded()) {
						if (!this.onEvents && this.layout.element) {
							offsetTop = -(Number(this.layout.element.getAttribute("r")) - this.targetPos.height / 2 + 10);
						}
						angleOffset = 0;
						offsetLeft = this.targetPos.width / 2;
					} else if (this.targetPos.width < 30) {
						offsetLeft = this.targetPos.width / 2;
						offsetTop = -15;
						angleOffset = 0;
					} else {
						offsetLeft = 25;
						if (!this.onEvents && this.layout.element) {
							const elementHeight = Number(this.layout.element.getAttribute("height"));
							offsetTop = -(elementHeight / 2 - this.targetPos.height / 2 + 10);
						} else {
							offsetTop = 0;
						}
						angleOffset = 0;
					}
				}
			let bindElement = this.getCurrentStep().getTarget();
			if (this.getCurrentStep().getPosition() === 'center') bindElement = window;
			this.getPopup().setBindElement(bindElement);
			this.getPopup().setOffset({
				offsetLeft: offsetLeft,
				offsetTop: -offsetTop
			});
			this.getPopup().setAngle({
				position: anglePosition,
				offset: angleOffset
			});
			this.getPopup().adjustPosition(bindOptions);
		}
		setOverlay() {
			this.layout.overlay = main_core.Tag.render`
			<svg class="ui-tour-overlay" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" preserveAspectRatio="none">
				<mask id="hole">
					<defs>
						<filter id="ui-tour-filter">
							<feGaussianBlur stdDeviation="0"/>
						</filter>
					</defs>
					<rect x="0" y="0" width="100%" height="100%" fill="white"></rect>
					<rect id="rect" class="ui-tour-overlay-element ui-tour-overlay-element-rect" x="1035.5" y="338" width="422" rx="2" ry="2" height="58" filter="url(#ui-tour-filter)"></rect>
					<circle id="circle" class="ui-tour-overlay-element ui-tour-overlay-element-circle" cx="10" cy="10" r="10" filter="url(#ui-tour-filter)"></circle>
				</mask>
				<rect x="0" y="0" width="100%" height="100%" fill="#000" mask="url(#hole)"></rect>
			</svg>
		`;
			main_core.Dom.addClass(document.body, 'ui-tour-body-overflow');
			if (this.targetContainer) {
				main_core.Dom.append(this.layout.overlay, this.targetContainer);
			} else {
				main_core.Dom.append(this.layout.overlay, document.body);
			}
			this.setOverlayElementForm();
		}
		setOverlayElementForm() {
			if (this.getCurrentStep().getRounded()) {
				this.layout.overlay.querySelector(".ui-tour-overlay-element-rect").style.display = "none";
				this.layout.overlay.querySelector(".ui-tour-overlay-element-circle").style.display = "block";
				this.layout.element = this.layout.overlay.querySelector(".ui-tour-overlay-element-circle");
			} else {
				this.layout.overlay.querySelector(".ui-tour-overlay-element-circle").style.display = "none";
				this.layout.overlay.querySelector(".ui-tour-overlay-element-rect").style.display = "block";
				this.layout.element = this.layout.overlay.querySelector(".ui-tour-overlay-element-rect");
			}
			return this.layout.element;
		}
		handleResizeWindow() {
			if (this.layout.element && this.getCurrentStep()) {
				this.setCoords(this.getCurrentStep().getTarget());
			}
		}
		setCoords(node) {
			if (!node) {
				if (this.layout.element) {
					this.layout.element.style.display = "none";
				}
				return;
			}
			this.targetPos = node.getBoundingClientRect();
			if (this.layout.element) {
				this.layout.element.style.display = "block";
				if (this.getCurrentStep().getRounded()) {
					this.layout.element.setAttribute('cx', String(this.targetPos.left + this.targetPos.width / 2));
					this.layout.element.setAttribute('cy', String(this.targetPos.top + this.targetPos.height / 2));
					this.layout.element.setAttribute('r', String(this.targetPos.width / 2 + this.getAreaPadding()));
				} else {
					this.layout.element.setAttribute('x', String(this.targetPos.left - this.getAreaPadding()));
					this.layout.element.setAttribute('y', String(this.targetPos.top - this.getAreaPadding()));
					this.layout.element.setAttribute('width', String(this.targetPos.width + this.getAreaPadding() * 2));
					this.layout.element.setAttribute('height', String(this.targetPos.height + this.getAreaPadding() * 2));
				}
			}
		}
		getAreaPadding() {
			let padding = 15;
			const areaPadding = this.getCurrentStep().getAreaPadding();
			if (areaPadding >= 0) {
				padding = areaPadding;
			}
			return padding;
		}
		increaseCurrentStepIndex() {
			this.currentStepIndex++;
			if (this.currentStepIndex + 1 === this.steps.length && !this.finalStep && !this.onEvents) {
				this.setStepTimeout(() => {
					this.layout.nextBtn.textContent = main_core.Loc.getMessage("JS_UI_TOUR_BUTTON_CLOSE");
				}, 200);
			}
		}
		reduceCurrentStepIndex() {
			if (this.currentStepIndex === 0) {
				return;
			}
			if (this.currentStepIndex < this.steps.length && !this.finalStep) {
				this.setStepTimeout(() => {
					this.layout.nextBtn.textContent = main_core.Loc.getMessage("JS_UI_TOUR_BUTTON");
				}, 200);
			}
			this.currentStepIndex--;
		}
		getPopup() {
			if (!this.popup) {
				const step = this.getCurrentStep();
				let bindElement = step ? step.getTarget() : window;
				let className = 'popup-window-ui-tour popup-window-ui-tour-opacity';
				this.onEvents ? className = className + ' popup-window-ui-tour-animate' : null;
				let buttons = [];
				if (this.getCurrentStep() && this.getCurrentStep().getButtons().length > 0) {
					this.getCurrentStep().getButtons().forEach(item => {
						buttons.push(new main_popup.PopupWindowButton({
							text: item.text,
							className: 'ui-btn ui-btn-sm ui-btn-primary ui-btn-round',
							events: {
								click: main_core.Type.isFunction(item.event) ? item.event : null
							}
						}));
					});
				}
				const popupWidth = this.onEvents ? 280 : 420;
				this.popup = new main_popup.Popup({
					targetContainer: this.targetContainer,
					content: this.getContent(),
					bindElement: bindElement,
					className: className,
					autoHide: this.onEvents ? false : true,
					offsetTop: 15,
					width: popupWidth,
					closeIcon: true,
					noAllPaddings: true,
					bindOptions: {
						forceTop: true,
						forceLeft: true,
						forceBindPosition: true
					},
					events: {
						onBeforeShow: () => {
							if (this.getCurrentStep()) {
								const currentStep = this.getCurrentStep();
								currentStep.emit(currentStep.constructor.getFullEventName('onBeforeShow'), {
									step: currentStep,
									guide: this
								});
							}
						},
						onPopupClose: popup => {
							if (popup instanceof main_popup.Popup && !popup.isDestroyed() && this.onEvents) main_core_events.EventEmitter.emit('UI.Tour.Guide:onPopupClose', this);
							this.close();
						}
					},
					buttons
				});
				this.setPopupCondition();
			}
			return this.popup;
		}
		setPopupCondition() {
			const container = this.popup.getPopupContainer();
			[...container.classList].filter(className => className.startsWith('--condition')).forEach(className => main_core.Dom.removeClass(container, className));
			container.querySelectorAll('.ui-tour-popup-condition-top, .ui-tour-popup-condition-bottom').forEach(node => main_core.Dom.remove(node));
			const condition = this.getCurrentStep()?.getCondition();
			if (!condition) {
				return;
			}
			const color = main_core.Type.isString(condition) ? condition : condition.color;
			if (main_core.Type.isStringFilled(color)) {
				main_core.Dom.addClass(container, `--condition-${this.getConditionColorName(color)}`);
			}
			const top = main_core.Type.isString(condition) || condition.top !== false;
			if (top) {
				main_core.Dom.addClass(container, '--condition');
				main_core.Dom.append(main_core.Tag.render`
					<div class="ui-tour-popup-condition-top">
						<div class="ui-tour-popup-condition-angle"></div>
					</div>
				`, this.popup.getContentContainer());
			}
			if (main_core.Type.isString(condition) || condition.bottom !== false) {
				main_core.Dom.append(main_core.Tag.render`<div class="ui-tour-popup-condition-bottom"></div>`, this.popup.getContentContainer());
			}
		}
		getConditionColorName(color) {
			return color.toLowerCase().replace(/^--condition-/, '');
		}
		getContent() {
			if (!this.layout.content) {
				let iconNode = '';
				const iconSrc = this.getCurrentStep()?.getIconSrc();
				if (iconSrc) {
					iconNode = main_core.Tag.render`
					<div
						class="ui-tour-popup-icon"
						style="background-image: url(${encodeURI(iconSrc)});"
					></div>
				`;
				}
				let linkNode = '';
				if (this.steps.some(step => step.getLink()) || this.steps.some(step => step.getArticle()) || this.steps.some(step => step.getInfoHelperCode())) {
					linkNode = this.getLink();
				}
				this.layout.content = main_core.Tag.render`
				<div
					class="ui-tour-popup ${this.simpleMode ? 'ui-tour-popup-simple' : ''} ${this.onEvents ? 'ui-tour-popup-events' : ''}"
					style="${iconNode ? 'padding-left: 13px;' : ''};"
				>
					${iconNode}
					<div>
						${this.getTitle()}
						<div class="ui-tour-popup-content">
							${this.getText()}
							${linkNode}
						</div>
						${linkNode}
						<div class="ui-tour-popup-footer">
							<div class="ui-tour-popup-index">
								${this.onEvents ? '' : this.getCounterItems()}
								${this.onEvents ? '' : this.getCurrentCounter()}
							</div>
								${this.onEvents ? '' : this.getBtnContainer()}
						</div>
					</div>
				</div>
			`;
			}
			return this.layout.content;
		}
		setPopupData() {
			main_core.Event.unbindAll(this.layout.link, 'click');
			this.getTitle().innerHTML = this.getCurrentStep().getTitle();
			this.getText().innerHTML = this.getCurrentStep().getText();
			if (this.getCurrentStep().getArticle() || this.getCurrentStep().getLink() || this.getCurrentStep().getInfoHelperCode()) {
				main_core.Dom.removeClass(this.layout.link, 'ui-tour-popup-link-hide');
				if (this.getCurrentStep().getArticle()) {
					main_core.Event.bind(this.layout.link, 'click', this.handleClickLink.bind(this));
				} else if (this.getCurrentStep().getInfoHelperCode()) {
					main_core.Event.bind(this.layout.link, 'click', this.handleInfoHelperCodeClickLink.bind(this));
				}
				if (this.getCurrentStep().getLink()) {
					this.getLink().setAttribute('href', this.getCurrentStep().getLink());
				}
			} else {
				main_core.Dom.addClass(this.layout.link, "ui-tour-popup-link-hide");
			}
			this.getCurrentCounter().textContent = main_core.Loc.getMessage("JS_UI_TOUR_STEP_INDEX_TEXT").replace('#NUMBER#', String(this.currentStepIndex + 1)).replace('#NUMBER_TOTAL#', String(this.steps.length));
			this.setPopupCondition();
			for (let i = 0; i < this.steps.length; i++) {
				if (this.layout.counterItems[i]) {
					main_core.Dom.removeClass(this.layout.counterItems[i], 'ui-tour-popup-index-item-current');
					main_core.Dom.removeClass(this.layout.counterItems[i], 'ui-tour-popup-index-item-passed');
				}
				if (i === this.currentStepIndex) {
					main_core.Dom.addClass(this.layout.counterItems[i], 'ui-tour-popup-index-item-current');
				} else if (i < this.currentStepIndex) {
					main_core.Dom.addClass(this.layout.counterItems[i], 'ui-tour-popup-index-item-passed');
				}
			}
			this.setPopupPosition();
		}
		handleClickLink(event) {
			event?.preventDefault();
			if (!this.helper) {
				this.helper = top.BX.Helper;
			}
			const article = this.getCurrentStep().getArticle();
			const anchor = this.getCurrentStep().getArticleAnchor();
			const url = `redirect=detail&code=${article}${anchor ? `&anchor=${anchor}` : ''}`;
			this.helper.show(url);
		}
		handleInfoHelperCodeClickLink(event) {
			event?.preventDefault();
			if (main_core.Reflection.getClass('BX.UI.InfoHelper.show')) {
				const helper = top.BX.UI.InfoHelper;
				helper.show(this.getCurrentStep().getInfoHelperCode());
			}
		}
		getTitle() {
			if (this.layout.title === null) {
				this.layout.title = main_core.Tag.render`
				<div class="ui-tour-popup-title"></div>
			`;
			}
			return this.layout.title;
		}
		getText() {
			if (this.layout.text === null) {
				this.layout.text = main_core.Tag.render`
				<div class="ui-tour-popup-text"></div>
			`;
			}
			return this.layout.text;
		}
		getLink() {
			if (!this.layout.link) {
				const title = this.steps[this.currentStepIndex].getLinkTitle() ?? main_core.Loc.getMessage('JS_UI_TOUR_LINK');
				this.layout.link = main_core.Tag.render`
				<a target="_blank" href="" class="ui-tour-popup-link">
					${title}
				</a>
			`;
			}
			return this.layout.link;
		}
		getCurrentCounter() {
			if (this.layout.currentCounter === null) {
				this.layout.currentCounter = main_core.Tag.render`
				<span class="ui-tour-popup-counter">
					${main_core.Loc.getMessage("JS_UI_TOUR_STEP_INDEX_TEXT").replace('#NUMBER#', String(this.currentStepIndex + 1)).replace('#NUMBER_TOTAL#', String(this.steps.length))}
				</span>
			`;
			}
			return this.layout.currentCounter;
		}
		getNextBtnCaption() {
			if (this.simpleMode) {
				return main_core.Loc.getMessage("JS_UI_TOUR_BUTTON_SIMPLE");
			}
			if (this.currentStepIndex + 1 === this.steps.length && !this.finalStep && !this.onEvents) {
				return main_core.Loc.getMessage("JS_UI_TOUR_BUTTON_CLOSE");
			}
			return main_core.Loc.getMessage("JS_UI_TOUR_BUTTON");
		}
		getBtnContainer() {
			if (this.layout.btnContainer === null) {
				this.layout.btnContainer = main_core.Tag.render`
				<div class="ui-tour-popup-btn-block"></div>
			`;
				this.layout.nextBtn = main_core.Tag.render`
				<button id="next" class="ui-tour-popup-btn-next">
					${this.getNextBtnCaption()}
				</button>
			`;
				this.layout.backBtn = main_core.Tag.render`
				<button id="back" class="ui-tour-popup-btn-back">
				</button>
			`;
				main_core.Dom.append(this.layout.backBtn, this.layout.btnContainer);
				main_core.Dom.append(this.layout.nextBtn, this.layout.btnContainer);
				main_core.Event.bind(this.layout.nextBtn, "click", this.handleClickOnNextBtn.bind(this));
				main_core.Event.bind(this.layout.backBtn, "click", this.handleClickOnBackBtn.bind(this));
			}
			return this.layout.btnContainer;
		}
		getCounterItems() {
			if (this.layout.counter === null) {
				this.layout.counter = main_core.Tag.render`
				<span class="ui-tour-popup-index-items">
				</span>
			`;
			}
			this.layout.counterItems = [];
			for (let i = 0; i < this.steps.length; i++) {
				const currentStepIndex = main_core.Tag.render`
				<span class="ui-tour-popup-index-item">
				</span>
			`;
				this.layout.counterItems.push(currentStepIndex);
				main_core.Dom.append(currentStepIndex, this.layout.counter);
			}
			return this.layout.counter;
		}
		getCurrentStep() {
			return this.steps[this.currentStepIndex];
		}
		getPreviousStep() {
			if (this.steps[this.currentStepIndex - 1]) {
				return this.steps[this.currentStepIndex - 1];
			}
		}
		handleClickOnNextBtn() {
			main_core.Dom.addClass(this.layout.element, "ui-tour-overlay-element-opacity");
			main_core.Dom.addClass(this.popup.getPopupContainer(), "popup-window-ui-tour-opacity");
			this.clickOnBackBtn = false;
			if (this.getCurrentStep()) {
				this.closeStep();
			}
			this.increaseCurrentStepIndex();
			if (this.getCurrentStep() && this.getCurrentStep().getTarget()) {
				main_core.Dom.addClass(this.getCurrentStep().getTarget(), 'ui-tour-selector');
			}
			if (this.currentStepIndex === this.steps.length) {
				if (this.finalStep) {
					this.setFinalStep();
				} else {
					this.close();
				}
			} else {
				this.setStepTimeout(() => {
					this.showStep();
				}, 200);
				if (main_core.Dom.hasClass(this.layout.backBtn, 'ui-tour-popup-btn-hidden')) {
					main_core.Dom.removeClass(this.layout.backBtn, 'ui-tour-popup-btn-hidden');
				}
			}
		}
		handleClickOnBackBtn() {
			main_core.Dom.addClass(this.layout.element, "ui-tour-overlay-element-opacity");
			main_core.Dom.addClass(this.popup.getPopupContainer(), "popup-window-ui-tour-opacity");
			this.closeStep();
			this.reduceCurrentStepIndex();
			if (this.currentStepIndex === 0) {
				main_core.Dom.addClass(this.layout.backBtn, 'ui-tour-popup-btn-hidden');
			}
			this.clickOnBackBtn = true;
			this.setStepTimeout(() => {
				this.layout.backBtn.style.display = "none";
				this.showStep();
			}, 200);
			if (this.getCurrentStep().getTarget()) {
				main_core.Dom.addClass(this.getCurrentStep().getTarget(), 'ui-tour-selector');
			}
		}
		setFinalStep() {
			if (this.layout.element) {
				this.layout.element.style.display = "none";
			}
			this.getPopup().destroy();
			const finalPopup = this.getFinalPopup();
			finalPopup.show();
			main_core.Dom.addClass(finalPopup.getPopupContainer(), "popup-window-ui-tour-final-show");
		}
		getFinalPopup() {
			this.popup = new main_popup.Popup({
				content: this.getFinalContent(),
				className: 'popup-window-ui-tour-final',
				offsetTop: this.onEvents ? 0 : 15,
				offsetLeft: 35,
				maxWidth: 430,
				minWidth: 300
			});
			return this.popup;
		}
		getFinalContent() {
			if (!this.layout.finalContent) {
				this.layout.finalContent = main_core.Tag.render`
				<div class="ui-tour-popup --final">
					<div class="ui-tour-popup-title">
						${this.finalTitle}
					</div>
					<div class="ui-tour-popup-content">
						<div class="ui-tour-popup-text">
							${this.finalText}
						</div>
					</div>
					<div class="ui-tour-popup-footer-btn">
						${this.getFinalBtn()}
					</div>
				</div>
			`;
			}
			return this.layout.finalContent;
		}
		getFinalBtn() {
			const buttons = [];
			if (this.buttons !== "") {
				for (let i = 0; i < this.buttons.length; i++) {
					let btn = main_core.Tag.render`
					<button class="${this.buttons[i].class}" onclick="${this.buttons[i].events?.click}">
					${this.buttons[i].text}
					</button>
				`;
					buttons.push(btn);
				}
			} else {
				let btn = main_core.Tag.render`
				<button class="ui-btn ui-btn-sm ui-btn-primary ui-btn-round" onclick="${this.close.bind(this)}">
				${main_core.Loc.getMessage("JS_UI_TOUR_BUTTON_CLOSE")}
				</button>
			`;
				buttons.push(btn);
			}
			return buttons;
		}
		isTargetVisible(node) {
			const {
				documentElement,
				body
			} = document;
			const scrollTop = Math.max(window.pageYOffset || 0, documentElement ? documentElement.scrollTop : 0, body ? body.scrollTop : 0);
			const scrollLeft = Math.max(window.pageXOffset || 0, documentElement ? documentElement.scrollLeft : 0, body ? body.scrollLeft : 0);
			const viewportHeight = window.innerHeight || (documentElement ? documentElement.clientHeight : 0);
			const viewportWidth = window.innerWidth || (documentElement ? documentElement.clientWidth : 0);
			return node.top - scrollTop >= 0 && node.left - scrollLeft >= 0 && node.bottom - scrollTop <= viewportHeight && node.right - scrollLeft <= viewportWidth;
		}
		scrollToTarget(target) {
			window.scrollTo(0, target.y - this.getAreaPadding());
		}
		static getFullEventName(shortName) {
			return "UI.Tour.Guide:" + shortName;
		}
		showCursor() {
			this.setCursorPos();
			this.setStepTimeout(() => {
				this.animateCursor();
			}, 1000);
		}
		getCursor() {
			if (!this.layout.cursor) {
				this.layout.cursor = main_core.Tag.render`
				<div class="ui-tour-cursor"></div>
			`;
				main_core.Event.bind(this.layout.cursor, 'transitionend', () => {
					this.getCurrentStep().initTargetEvent();
				});
				main_core.Dom.append(this.layout.cursor, document.body);
			}
			return this.layout.cursor;
		}
		setCursorPos() {
			const targetPos = this.getCurrentStep().getTargetPos();
			let left = targetPos.left + targetPos.width / 2;
			if (left < 0) {
				left = 0;
			}
			this.cursorPaddingTop = 30;
			let top = targetPos.bottom + this.cursorPaddingTop;
			if (top < 0) {
				top = 0;
			}
			main_core.Dom.adjust(this.getCursor(), {
				style: {
					top: top + 'px',
					left: left + 'px'
				}
			});
		}
		animateCursor() {
			const adjustment = this.cursorPaddingTop + this.getCurrentStep().getTargetPos().height / 2;
			this.layout.cursor.style.transform = 'translateY(-' + adjustment + 'px)';
		}
	}

	class Manager {
		constructor() {
			this.guides = new Map();
			this.autoStartQueue = [];
			this.currentGuide = null;
		}
		create(options) {
			options = main_core.Type.isPlainObject(options) ? options : {};
			const id = options.id;
			if (!main_core.Type.isStringFilled(id)) {
				throw new Error("'id' parameter is required.");
			}
			if (this.get(id)) {
				throw new Error("The tour instance with the same 'id' already exists.");
			}
			const guide = new Guide(options);
			this.guides.set(guide.getId(), guide);
			guide.subscribe('UI.Tour.Guide:onFinish', () => {
				if (this.get(guide.getId()) === guide) {
					this.guides.delete(guide.getId());
				}
			});
			return guide;
		}
		add(options) {
			const guide = this.create(options);
			guide.subscribe('UI.Tour.Guide:onFinish', () => {
				this.handleTourFinish(guide);
			});
			if (this.currentGuide) {
				this.autoStartQueue.push(guide);
			} else {
				this.currentGuide = guide;
				guide.start();
			}
		}
		get(id) {
			return this.guides.get(id);
		}
		remove(id) {
			this.guides.delete(id);
			this.autoStartQueue = this.autoStartQueue.filter(guide => guide.getId() !== id);
		}
		getCurrentGuide() {
			return this.currentGuide;
		}
		handleTourFinish(guide) {
			if (guide !== this.currentGuide) {
				return;
			}
			this.currentGuide = null;
			this.remove(guide.getId());
			const autoStartGuide = this.autoStartQueue.shift();
			if (autoStartGuide) {
				this.currentGuide = autoStartGuide;
				autoStartGuide.start();
			}
		}
	}
	var manager = new Manager();

	exports.Guide = Guide;
	exports.Manager = manager;
	exports.Step = Step;

})(this.BX.UI.Tour = this.BX.UI.Tour || {}, BX, BX.Event, BX.Main);
//# sourceMappingURL=tour.bundle.js.map
