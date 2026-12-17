/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core) {
	'use strict';

	class ProgressBarColor {
		static NONE = 'ui-progressbar-none';
		static DANGER = 'ui-progressbar-danger';
		static SUCCESS = 'ui-progressbar-success';
		static PRIMARY = 'ui-progressbar-primary';
		static WARNING = 'ui-progressbar-warning';
	}

	class ProgressBarSize {
		static MEDIUM = 'ui-progressbar-md';
		static LARGE = 'ui-progressbar-lg';
	}

	class ProgressBarStatus {
		static COUNTER = 'COUNTER';
		static PERCENT = 'PERCENT';
		static NONE = 'NONE';
	}

	class ProgressBar {
		static Color = ProgressBarColor;
		static Size = ProgressBarSize;
		static Status = ProgressBarStatus;
		options;
		value;
		maxValue;
		bar;
		container;
		status;
		finished;
		fill;
		column;
		statusPercent;
		statusCounter;
		textBefore;
		textBeforeContainer;
		textAfter;
		clickAfterCallback;
		textAfterContainer;
		statusType;
		size;
		colorTrack;
		colorBar;
		color;
		infiniteLoading;
		#finishTimeoutId = null;
		constructor(options = {}) {
			this.options = main_core.Type.isPlainObject(options) ? options : {};
			this.value = main_core.Type.isNumber(this.options.value) ? this.options.value : 0;
			this.maxValue = main_core.Type.isNumber(this.options.maxValue) ? this.options.maxValue : 100;
			this.bar = null;
			this.container = null;
			this.status = null;
			this.finished = false;
			this.fill = main_core.Type.isBoolean(this.options.fill) ? this.options.fill : false;
			this.column = main_core.Type.isBoolean(this.options.column) ? this.options.column : false;
			this.statusPercent = 0;
			this.statusCounter = '0 / 0';
			this.textBefore = main_core.Type.isString(this.options.textBefore) ? this.options.textBefore : null;
			this.textBeforeContainer = null;
			this.textAfter = main_core.Type.isString(this.options.textAfter) ? this.options.textAfter : null;
			this.clickAfterCallback = main_core.Type.isFunction(this.options.clickAfterCallback) ? this.options.clickAfterCallback : null;
			this.textAfterContainer = null;
			this.statusType = main_core.Type.isString(this.options.statusType) ? this.options.statusType : ProgressBarStatus.NONE;
			this.size = main_core.Type.isStringFilled(this.options.size) || main_core.Type.isNumber(this.options.size) ? this.options.size : ProgressBarSize.MEDIUM;
			this.colorTrack = main_core.Type.isString(this.options.colorTrack) ? this.options.colorTrack : null;
			this.colorBar = main_core.Type.isString(this.options.colorBar) ? this.options.colorBar : null;
			this.color = main_core.Type.isString(this.options.color) ? this.options.color : ProgressBarColor.PRIMARY;
			this.infiniteLoading = main_core.Type.isBoolean(this.options.infiniteLoading) ? this.options.infiniteLoading : false;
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
		setColor(color) {
			if (main_core.Type.isStringFilled(color)) {
				const container = this.getContainer();
				main_core.Dom.removeClass(container, this.color);
				this.color = color;
				main_core.Dom.addClass(container, this.color);
			}
			return this;
		}
		setColorBar(color) {
			if (main_core.Type.isStringFilled(color)) {
				this.colorBar = color;
				this.#setCustomColor('--ui-current-bar-color', color);
			}
			return this;
		}
		setColorTrack(color) {
			if (main_core.Type.isStringFilled(color)) {
				this.colorTrack = color;
				this.#setCustomColor('--ui-current-bar-bg-track-color', color);
			}
			return this;
		}
		#setCustomColor(property, color) {
			this.setFill(false);
			this.setColor(ProgressBarColor.NONE);
			main_core.Dom.style(this.getContainer(), property, color);
		}
		setSize(size) {
			const container = this.getContainer();
			if (main_core.Type.isStringFilled(size)) {
				if (main_core.Type.isString(this.size)) {
					main_core.Dom.removeClass(container, this.size);
				}
				this.size = size;
				main_core.Dom.addClass(container, this.size);
				main_core.Dom.style(container, '--ui-current-bar-size', null);
			} else if (main_core.Type.isNumber(size)) {
				main_core.Dom.style(container, '--ui-current-bar-size', `${size}px`);
				this.size = size;
			}
			return this;
		}
		setFill(fill) {
			if (fill) {
				main_core.Dom.addClass(this.getContainer(), 'ui-progressbar-bg');
			} else {
				main_core.Dom.removeClass(this.getContainer(), 'ui-progressbar-bg');
			}
			return this;
		}
		setColumn(column) {
			if (column === true) {
				main_core.Dom.addClass(this.getContainer(), 'ui-progressbar-column');
			} else {
				main_core.Dom.removeClass(this.getContainer(), 'ui-progressbar-column');
			}
			return this;
		}
		setTextBefore(text) {
			if (main_core.Type.isStringFilled(text)) {
				this.textBefore = text;
				if (this.textBeforeContainer) {
					main_core.Dom.adjust(this.textBeforeContainer, {
						html: text
					});
				} else {
					this.createTextBefore(text);
					if (this.container && this.textBeforeContainer) {
						main_core.Dom.insertBefore(this.textBeforeContainer, this.getStatus());
					}
				}
			}
			return this;
		}
		clearTextBefore() {
			main_core.Dom.remove(this.textBeforeContainer);
			this.textBeforeContainer = null;
			this.textBefore = null;
			return this;
		}
		createTextBefore(text) {
			if (!this.textBeforeContainer && main_core.Type.isStringFilled(text)) {
				this.textBeforeContainer = main_core.Tag.render`
				<div class="ui-progressbar-text-before">${text}</div>
			`;
			}
		}
		getTextBefore() {
			if (!this.textBeforeContainer) {
				this.createTextBefore(this.textBefore);
			}
			return this.textBeforeContainer;
		}
		setClickAfterCallback(callback) {
			if (main_core.Type.isFunction(this.clickAfterCallback) && this.textAfterContainer) {
				main_core.Event.unbind(this.textAfterContainer, 'click', this.clickAfterCallback);
			}
			this.clickAfterCallback = callback;
			if (main_core.Type.isFunction(this.clickAfterCallback) && this.textAfterContainer) {
				main_core.Event.bind(this.textAfterContainer, 'click', this.clickAfterCallback);
			}
			return this;
		}
		setTextAfter(text) {
			if (main_core.Type.isStringFilled(text)) {
				this.textAfter = text;
				if (this.textAfterContainer) {
					main_core.Dom.adjust(this.textAfterContainer, {
						text
					});
				} else {
					this.createTextAfter(text);
					if (this.container && this.textAfterContainer) {
						main_core.Dom.prepend(this.textAfterContainer, this.container);
					}
				}
				if (this.clickAfterCallback && this.textAfterContainer) {
					main_core.Event.unbind(this.textAfterContainer, 'click', this.clickAfterCallback);
					main_core.Event.bind(this.textAfterContainer, 'click', this.clickAfterCallback);
				}
			}
			return this;
		}
		clearTextAfter() {
			main_core.Dom.remove(this.textAfterContainer);
			this.textAfterContainer = null;
			this.textAfter = null;
			return this;
		}
		createTextAfter(text) {
			if (this.textAfterContainer || !main_core.Type.isStringFilled(text)) {
				return;
			}
			this.textAfterContainer = main_core.Dom.create('div', {
				props: {
					className: 'ui-progressbar-text-after'
				},
				text
			});
		}
		getTextAfter() {
			if (!this.textAfterContainer) {
				this.createTextAfter(this.textAfter);
			}
			return this.textAfterContainer;
		}
		setStatus() {
			const status = this.getStatus();
			if (this.getStatusType() === ProgressBarStatus.COUNTER) {
				main_core.Dom.adjust(status, {
					text: this.getStatusCounter()
				});
			} else if (this.getStatusType() === ProgressBarStatus.PERCENT) {
				main_core.Dom.adjust(status.firstChild, {
					text: String(this.getStatusPercent())
				});
			}
		}
		getStatus() {
			if (!this.status) {
				if (this.getStatusType() === ProgressBarStatus.COUNTER) {
					this.status = main_core.Tag.render`
					<div class="ui-progressbar-status">${this.getStatusCounter()}</div>
				`;
				} else if (this.getStatusType() === ProgressBarStatus.PERCENT) {
					this.status = main_core.Tag.render`
					<div class="ui-progressbar-status-percent">
						<span class="ui-progressbar-status-percent-value">${this.getStatusPercent()}</span>
						<span class="ui-progressbar-status-percent-sign">%</span>
					</div>
				`;
				} else {
					this.status = main_core.Dom.create('span', {});
				}
			}
			return this.status;
		}
		getStatusPercent() {
			if (this.maxValue === 0) {
				return 0;
			}
			this.statusPercent = Math.round(this.getValue() / (this.getMaxValue() / 100));
			if (this.statusPercent > 100) {
				this.statusPercent = 100;
			}
			return this.statusPercent;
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
			if (!main_core.Type.isStringFilled(type) || type === this.statusType) {
				return;
			}
			this.statusType = type;
			if (this.status) {
				const previousStatus = this.status;
				this.status = null;
				main_core.Dom.replace(previousStatus, this.getStatus());
			}
		}
		createContainer() {
			if (this.container === null) {
				this.container = main_core.Dom.create('div', {
					props: {
						className: 'ui-progressbar'
					},
					children: [this.getTextAfter(), this.getTextBefore(), this.getStatus(), main_core.Dom.create('div', {
						props: {
							className: 'ui-progressbar-track'
						},
						children: [this.getBar()]
					})].filter(child => child !== null)
				});
				this.setColor(this.color);
				this.setColumn(this.column);
				this.setSize(this.size);
				this.setFill(this.fill);
				this.setColorTrack(this.colorTrack);
				this.setColorBar(this.colorBar);
				this.setTextAfter(this.textAfter);
			}
			return this.container;
		}
		getBar() {
			if (this.bar === null) {
				this.bar = main_core.Dom.create('div', {
					props: {
						className: this.infiniteLoading ? 'ui-progressbar-bar infinite-loading' : 'ui-progressbar-bar'
					},
					style: {
						width: `${this.getStatusPercent()}%`
					}
				});
			}
			return this.bar;
		}
		update(value) {
			const container = this.getContainer();
			this.setValue(value);
			this.#cancelFinish();
			if (value >= this.maxValue) {
				this.#finishTimeoutId = setTimeout(() => {
					this.#finishTimeoutId = null;
					main_core.Dom.addClass(container, 'ui-progressbar-finished');
				}, 300);
				this.finished = true;
			} else {
				main_core.Dom.removeClass(container, 'ui-progressbar-finished');
				this.finished = false;
			}
			this.setStatus();
			main_core.Dom.adjust(this.getBar(), {
				style: {
					width: `${this.getStatusPercent()}%`
				}
			});
		}
		#cancelFinish() {
			if (this.#finishTimeoutId !== null) {
				clearTimeout(this.#finishTimeoutId);
				this.#finishTimeoutId = null;
			}
		}
		getContainer() {
			return this.createContainer();
		}
		renderTo(node) {
			if (main_core.Type.isDomNode(node)) {
				const container = this.getContainer();
				main_core.Dom.append(container, node);
				return container;
			}
			return null;
		}
		destroy() {
			this.#cancelFinish();
			main_core.Dom.remove(this.container);
			this.container = null;
			this.finished = false;
			this.textAfterContainer = null;
			this.textBeforeContainer = null;
			this.bar = null;
			Object.keys(this).forEach(property => {
				delete this[property];
			});
			Object.setPrototypeOf(this, null);
		}
	}

	exports.ProgressBar = ProgressBar;

})(this.BX.UI = this.BX.UI || {}, BX);
//# sourceMappingURL=progressbar.bundle.js.map
