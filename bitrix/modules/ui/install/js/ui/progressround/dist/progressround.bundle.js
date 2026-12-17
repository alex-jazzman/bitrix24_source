/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_fonts_opensans, ui_designTokens_air, ui_system_typography) {
	'use strict';

	class ProgressRoundColor {
		static DEFAULT = 'ui-progressround-default';
		static DANGER = 'ui-progressround-danger';
		static SUCCESS = 'ui-progressround-success';
		static PRIMARY = 'ui-progressround-primary';
		static WARNING = 'ui-progressround-warning';
	}

	class ProgressRoundStatus {
		static COUNTER = 'COUNTER';
		static PERCENT = 'PERCENT';
		static INCIRCLE = 'INCIRCLE';
		static INCIRCLECOUNTER = 'INCIRCLECOUNTER';
		static NONE = 'NONE';
	}

	class ProgressRound {
		static Color = ProgressRoundColor;
		static Status = ProgressRoundStatus;
		#finishTimer = null;
		constructor(options) {
			this.options = main_core.Type.isPlainObject(options) ? options : {};
			this.value = main_core.Type.isNumber(this.options.value) ? this.options.value : 0;
			this.maxValue = main_core.Type.isNumber(this.options.maxValue) ? this.options.maxValue : 100;
			this.bar = null;
			this.container = null;
			this.width = main_core.Type.isNumber(this.options.width) ? this.options.width : 100;
			this.useAirDesign = this.options.useAirDesign === true;
			this.lineSize = main_core.Type.isNumber(this.options.lineSize) ? this.options.lineSize : this.useAirDesign ? 8 : 5;
			this.status = null;
			this.statusType = main_core.Type.isString(this.options.statusType) ? this.options.statusType : ProgressRoundStatus.NONE;
			this.statusPercent = '0%';
			this.statusCounter = '0 / 0';
			this.textBefore = main_core.Type.isString(this.options.textBefore) ? this.options.textBefore : null;
			this.textBeforeContainer = null;
			this.textAfter = main_core.Type.isString(this.options.textAfter) ? this.options.textAfter : null;
			this.textAfterContainer = null;
			this.fill = false;
			this.finished = false;
			this.rotation = main_core.Type.isBoolean(this.options.rotation) ? this.options.rotation : false;
			this.colorTrack = main_core.Type.isString(this.options.colorTrack) ? this.options.colorTrack : null;
			this.colorBar = main_core.Type.isString(this.options.colorBar) ? this.options.colorBar : null;
			this.color = main_core.Type.isString(this.options.color) ? this.options.color : ProgressRoundColor.PRIMARY;
		}
		isAirDesign() {
			return this.useAirDesign;
		}
		setValue(value) {
			if (main_core.Type.isNumber(value)) {
				this.value = value > this.maxValue ? this.maxValue : value;
			}
			return this;
		}
		getValue() {
			return this.value;
		}
		setMaxValue(value) {
			if (main_core.Type.isNumber(value)) {
				this.maxValue = value;
			}
			return this;
		}
		getMaxValue() {
			return this.maxValue;
		}
		finish() {
			this.update(this.maxValue);
		}
		isFinish() {
			return this.finished;
		}
		setWidth(value) {
			if (main_core.Type.isNumber(value)) {
				this.width = value;
			}
			return this;
		}
		getWidth() {
			return this.width;
		}
		setLineSize(value) {
			if (main_core.Type.isNumber(value)) {
				this.lineSize = value > this.width / 2 ? this.width / 2 : value;
			}
			return this;
		}
		getLineSize() {
			return this.lineSize;
		}
		setColor(color) {
			if (main_core.Type.isStringFilled(color)) {
				if (this.container === null) {
					this.createContainer();
				}
				main_core.Dom.removeClass(this.container, this.color);
				this.color = color;
				main_core.Dom.addClass(this.container, this.color);
			}
			return this;
		}
		setColorBar(color) {
			if (main_core.Type.isStringFilled(color)) {
				this.colorBar = color;
				this.#setCustomColors(`--ui-current-round-color:${color};`);
			}
			return this;
		}
		setColorTrack(color) {
			if (main_core.Type.isStringFilled(color)) {
				this.colorTrack = color;
				this.setFill(true);
				this.#setCustomColors(`--ui-current-round-bg-track-color:${color};`);
			}
			return this;
		}
		#setCustomColors(value) {
			if (this.container === null) {
				this.createContainer();
			}
			const currentAttribute = this.container.getAttribute('style');
			const customColorsValue = currentAttribute ? currentAttribute + value : value;
			this.container.setAttribute('style', customColorsValue);
		}
		setFill(fill) {
			if (this.container === null) {
				this.createContainer();
			}
			if (main_core.Type.isBoolean(fill)) {
				this.fill = fill;
				if (fill === true) {
					main_core.Dom.addClass(this.container, 'ui-progressround-bg');
				} else {
					main_core.Dom.removeClass(this.container, 'ui-progressround-bg');
				}
			}
			return this;
		}
		setRotation(rotation) {
			if (this.container === null) {
				this.createContainer();
			}
			if (main_core.Type.isBoolean(rotation)) {
				this.rotation = rotation;
				if (rotation === true) {
					main_core.Dom.addClass(this.container, 'ui-progressround-rotation');
				} else {
					main_core.Dom.removeClass(this.container, 'ui-progressround-rotation');
				}
			}
			return this;
		}
		setTextBefore(text) {
			if (main_core.Type.isStringFilled(text)) {
				this.textBefore = text;
				if (this.textBeforeContainer) {
					main_core.Dom.adjust(this.textBeforeContainer, this.useAirDesign ? {
						text
					} : {
						html: text
					});
				} else {
					this.createTextBefore(text);
					this.#mountText(this.textBeforeContainer, this.textAfterContainer);
				}
			}
			return this;
		}
		createTextBefore(text) {
			if (!this.textBeforeContainer && main_core.Type.isStringFilled(text)) {
				if (this.useAirDesign) {
					this.textBeforeContainer = ui_system_typography.Text.render(text, {
						size: 'md',
						tag: 'div',
						className: 'ui-progressround-text-before'
					});
				} else {
					this.textBeforeContainer = main_core.Tag.render`
					<div class="ui-progressround-text-before">${text}</div>
				`;
				}
			}
		}
		getTextBefore() {
			if (!this.textBeforeContainer) {
				this.createTextBefore(this.textBefore);
			}
			return this.textBeforeContainer;
		}
		setTextAfter(text) {
			if (main_core.Type.isStringFilled(text)) {
				this.textAfter = text;
				if (this.textAfterContainer) {
					main_core.Dom.adjust(this.textAfterContainer, this.useAirDesign ? {
						text
					} : {
						html: text
					});
				} else {
					this.createTextAfter(text);
					this.#mountText(this.textAfterContainer, null);
				}
			}
			return this;
		}
		#mountText(node, previous) {
			if (this.container === null || node === null) {
				return;
			}
			if (previous !== null && previous.parentNode === this.container) {
				main_core.Dom.insertAfter(node, previous);
			} else {
				main_core.Dom.prepend(node, this.container);
			}
		}
		createTextAfter(text) {
			if (!this.textAfterContainer && main_core.Type.isStringFilled(text)) {
				if (this.useAirDesign) {
					this.textAfterContainer = ui_system_typography.Text.render(text, {
						size: 'md',
						tag: 'div',
						className: 'ui-progressround-text-after'
					});
				} else {
					this.textAfterContainer = main_core.Tag.render`
					<div class="ui-progressround-text-after">${text}</div>
				`;
				}
			}
		}
		getTextAfter() {
			if (!this.textAfterContainer) {
				this.createTextAfter(this.textAfter);
			}
			return this.textAfterContainer;
		}
		setStatus() {
			if (this.useAirDesign) {
				this.#updateAirStatus();
				return;
			}
			if (this.#getStatusClassName(this.getStatusType()) !== null) {
				main_core.Dom.adjust(this.status, {
					text: this.#getClassicStatusText()
				});
			}
		}
		getStatus() {
			if (!this.status) {
				const className = this.#getStatusClassName(this.getStatusType());
				if (className === null) {
					this.status = main_core.Dom.create('span', {});
				} else if (this.useAirDesign) {
					this.status = main_core.Dom.create('div', {
						props: {
							className
						},
						children: this.#renderAirStatusContent()
					});
				} else {
					this.status = main_core.Dom.create('div', {
						props: {
							className
						},
						text: this.#getClassicStatusText()
					});
				}
			}
			return this.status;
		}
		#getStatusClassName(type) {
			switch (type) {
				case ProgressRoundStatus.COUNTER:
					return 'ui-progressround-status';
				case ProgressRoundStatus.PERCENT:
					return 'ui-progressround-status-percent';
				case ProgressRoundStatus.INCIRCLE:
					return 'ui-progressround-status-percent-incircle';
				case ProgressRoundStatus.INCIRCLECOUNTER:
					return 'ui-progressround-status-incircle';
				default:
					return null;
			}
		}
		#isCounterStatus(type) {
			return type === ProgressRoundStatus.COUNTER || type === ProgressRoundStatus.INCIRCLECOUNTER;
		}
		#getClassicStatusText() {
			return this.#isCounterStatus(this.getStatusType()) ? this.getStatusCounter() : this.getStatusPercent();
		}
		getStatusPercent() {
			if (this.maxValue === 0) {
				return '0%';
			}
			this.statusPercent = Math.round(this.getValue() / (this.getMaxValue() / 100));
			if (this.statusPercent > 100) {
				this.statusPercent = 100;
			}
			return `${this.statusPercent}%`;
		}
		getStatusCounter() {
			if (Math.round(this.getValue()) > Math.round(this.getMaxValue())) {
				this.statusCounter = `${Math.round(this.getMaxValue())} / ${Math.round(this.getMaxValue())}`;
			} else {
				this.statusCounter = `${Math.round(this.getValue())} / ${Math.round(this.getMaxValue())}`;
			}
			return this.statusCounter;
		}
		getStatusType() {
			return this.statusType;
		}
		setStatusType(type) {
			if (main_core.Type.isStringFilled(type)) {
				this.statusType = type;
			}
			return this;
		}
		#updateAirStatus() {
			if (!this.status || this.getStatusType() === ProgressRoundStatus.NONE) {
				return;
			}
			main_core.Dom.clean(this.status);
			this.#renderAirStatusContent().forEach(node => {
				main_core.Dom.append(node, this.status);
			});
		}
		#renderAirStatusContent() {
			const type = this.getStatusType();
			if (this.#isCounterStatus(type)) {
				const current = Math.min(Math.round(this.getValue()), Math.round(this.getMaxValue()));
				const max = Math.round(this.getMaxValue());
				return [ui_system_typography.Text.render(String(current), {
					size: 'md',
					tag: 'span',
					accent: true
				}), ui_system_typography.Text.render('/', {
					size: 'md',
					tag: 'span',
					className: 'ui-progressround-status-divider'
				}), ui_system_typography.Text.render(String(max), {
					size: 'md',
					tag: 'span',
					accent: true
				})];
			}
			const percent = this.getMaxValue() === 0 ? 0 : Math.min(100, Math.round(this.getValue() / (this.getMaxValue() / 100)));
			if (type === ProgressRoundStatus.INCIRCLE) {
				return [ui_system_typography.Headline.render(String(percent), {
					size: 'xl',
					tag: 'span'
				}), ui_system_typography.Text.render('%', {
					size: 'md',
					tag: 'span',
					className: 'ui-progressround-status-symbol'
				})];
			}
			return [ui_system_typography.Text.render(String(percent), {
				size: 'md',
				tag: 'span',
				accent: true
			}), ui_system_typography.Text.render('%', {
				size: 'md',
				tag: 'span',
				className: 'ui-progressround-status-symbol'
			})];
		}
		createContainer() {
			if (this.container === null) {
				this.container = main_core.Dom.create('div', {
					props: {
						className: 'ui-progressround'
					},
					children: [this.getTextAfter(), this.getTextBefore(), main_core.Dom.create('div', {
						props: {
							className: 'ui-progressround-track'
						},
						children: [this.getStatus(), this.getBar()]
					})]
				});
				if (this.useAirDesign) {
					main_core.Dom.addClass(this.container, '--air');
					main_core.Dom.style(this.container, '--ui-progressround-air-bg-inset', `${this.lineSize}px`);
					this.#setCustomColors(`--ui-progressround-air-bar-stroke:url(#${this.airBarGradientId});` + `--ui-progressround-air-track-stroke:url(#${this.airTrackGradientId});`);
				}
				this.setStatusType(this.statusType);
				this.setColor(this.color);
				this.setRotation(this.rotation);
				this.setFill(this.fill);
				this.setColorTrack(this.colorTrack);
				this.setColorBar(this.colorBar);
			}
		}
		getCircleFerence() {
			return (this.width / 2 - this.lineSize / 2) * 2 * 3.14;
		}
		getCircleProgress() {
			return this.getCircleFerence() - this.getCircleFerence() / this.maxValue * this.value;
		}
		getBar() {
			const factRadius = this.width / 2 - this.lineSize / 2;
			this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
			this.svg.setAttributeNS(null, 'class', 'ui-progressround-track-bar');
			this.svg.setAttributeNS(null, 'viewport', `0 0 ${this.width} ${this.width}`);
			this.svg.setAttributeNS(null, 'width', String(this.width));
			this.svg.setAttributeNS(null, 'height', String(this.width));
			if (this.useAirDesign) {
				this.svg.appendChild(this.#createAirGradientDefs());
			}
			this.progressBg = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
			this.progressBg.setAttributeNS(null, 'r', String(factRadius));
			this.progressBg.setAttributeNS(null, 'cx', String(this.width / 2));
			this.progressBg.setAttributeNS(null, 'cy', String(this.width / 2));
			this.progressBg.setAttributeNS(null, 'stroke-width', String(this.lineSize));
			this.progressBg.setAttributeNS(null, 'class', 'ui-progressround-track-bar-bg');
			this.svg.appendChild(this.progressBg);
			this.progressMove = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
			this.progressMove.setAttributeNS(null, 'r', String(factRadius));
			this.progressMove.setAttributeNS(null, 'cx', String(this.width / 2));
			this.progressMove.setAttributeNS(null, 'cy', String(this.width / 2));
			this.progressMove.setAttributeNS(null, 'stroke-width', String(this.lineSize));
			this.progressMove.setAttributeNS(null, 'stroke-dasharray', String(this.getCircleFerence()));
			this.progressMove.setAttributeNS(null, 'stroke-dashoffset', String(this.getCircleFerence()));
			this.progressMove.setAttributeNS(null, 'class', 'ui-progressround-track-bar-progress');
			this.svg.appendChild(this.progressMove);
			return this.svg;
		}
		#createAirGradientDefs() {
			const ns = 'http://www.w3.org/2000/svg';
			this.airBarGradientId = `ui-progressround-air-bar-${main_core.Text.getRandom(8)}`;
			this.airTrackGradientId = `ui-progressround-air-track-${main_core.Text.getRandom(8)}`;
			const defs = document.createElementNS(ns, 'defs');
			const barGradient = document.createElementNS(ns, 'linearGradient');
			barGradient.setAttributeNS(null, 'id', this.airBarGradientId);
			barGradient.setAttributeNS(null, 'gradientUnits', 'userSpaceOnUse');
			barGradient.setAttributeNS(null, 'x1', String(this.width * 0.924));
			barGradient.setAttributeNS(null, 'y1', String(this.width * 0.674));
			barGradient.setAttributeNS(null, 'x2', String(this.width * 0.076));
			barGradient.setAttributeNS(null, 'y2', String(this.width * 0.229));
			const barStop1 = document.createElementNS(ns, 'stop');
			barStop1.setAttributeNS(null, 'offset', '0%');
			barStop1.setAttributeNS(null, 'class', 'ui-progressround-air-stop-1');
			const barStop2 = document.createElementNS(ns, 'stop');
			barStop2.setAttributeNS(null, 'offset', '100%');
			barStop2.setAttributeNS(null, 'class', 'ui-progressround-air-stop-2');
			barGradient.appendChild(barStop1);
			barGradient.appendChild(barStop2);
			const trackGradientRadius = this.width * 0.772;
			const trackGradientOffset = this.width * 0.364;
			const trackOffsetComponent = trackGradientOffset * 0.7071;
			const trackGradient = document.createElementNS(ns, 'radialGradient');
			trackGradient.setAttributeNS(null, 'id', this.airTrackGradientId);
			trackGradient.setAttributeNS(null, 'gradientUnits', 'userSpaceOnUse');
			trackGradient.setAttributeNS(null, 'cx', String(this.width / 2 + trackOffsetComponent));
			trackGradient.setAttributeNS(null, 'cy', String(this.width / 2 + trackOffsetComponent));
			trackGradient.setAttributeNS(null, 'r', String(trackGradientRadius));
			const trackStop1 = document.createElementNS(ns, 'stop');
			trackStop1.setAttributeNS(null, 'offset', '0%');
			trackStop1.setAttributeNS(null, 'class', 'ui-progressround-air-track-stop-1');
			const trackStop2 = document.createElementNS(ns, 'stop');
			trackStop2.setAttributeNS(null, 'offset', '100%');
			trackStop2.setAttributeNS(null, 'class', 'ui-progressround-air-track-stop-2');
			trackGradient.appendChild(trackStop1);
			trackGradient.appendChild(trackStop2);
			defs.appendChild(barGradient);
			defs.appendChild(trackGradient);
			return defs;
		}
		animateProgressBar() {
			this.svg.setAttributeNS(null, 'class', 'task-report-circle-bar task-report-circle-bar-animate');
			const progressDashoffset = this.maxValue === 0 ? this.getCircleFerence() : this.getCircleProgress();
			this.progressMove.setAttributeNS(null, 'stroke-dashoffset', String(progressDashoffset));
		}
		update(value) {
			if (this.container === null) {
				this.createContainer();
			}
			this.setValue(value);
			if (value >= this.maxValue) {
				if (this.#finishTimer === null && !main_core.Dom.hasClass(this.container, 'ui-progressround-finished')) {
					this.#finishTimer = setTimeout(() => {
						this.#finishTimer = null;
						main_core.Dom.addClass(this.container, 'ui-progressround-finished');
					}, 300);
				}
				this.finished = true;
			} else {
				this.#clearFinishTimer();
				main_core.Dom.removeClass(this.container, 'ui-progressround-finished');
				this.finished = false;
			}
			this.setStatus();
			if (this.svg === null) {
				this.getBar();
			}
			this.animateProgressBar();
		}
		getContainer() {
			if (this.container === null) {
				this.createContainer();
			}
			this.animateProgressBar();
			return this.container;
		}
		renderTo(node) {
			if (main_core.Type.isDomNode(node)) {
				const container = this.getContainer();
				main_core.Dom.append(container, node);
				return container;
			}
			return null;
		}
		#clearFinishTimer() {
			if (this.#finishTimer !== null) {
				clearTimeout(this.#finishTimer);
				this.#finishTimer = null;
			}
		}
		destroy() {
			this.#clearFinishTimer();
			main_core.Dom.remove(this.container);
			this.container = null;
			this.finished = false;
			this.textAfterContainer = null;
			this.textBeforeContainer = null;
			this.bar = null;
			this.svg = null;
			Object.keys(this).forEach(property => {
				delete this[property];
			});
			Object.setPrototypeOf(this, null);
		}
	}

	const UI = main_core.Reflection.namespace('BX.UI');
	UI.Progressround = ProgressRound;

	exports.ProgressRound = ProgressRound;
	exports.ProgressRoundColor = ProgressRoundColor;
	exports.ProgressRoundStatus = ProgressRoundStatus;

})(this.BX.UI = this.BX.UI || {}, BX, BX, window, BX.UI.System.Typography);
//# sourceMappingURL=progressround.bundle.js.map
