/* eslint-disable */
(function (exports, main_core) {
	'use strict';

	function layout() {
		const container = main_core.Tag.render`
		<div class="main-ui-loader main-ui-hide">
			<svg class="main-ui-loader-svg" viewBox="25 25 50 50">
				<circle class="main-ui-loader-svg-circle" cx="50" cy="50" r="20" fill="none" stroke-miterlimit="10">
			</svg>
		</div>
	`;
		const circle = container.querySelector('.main-ui-loader-svg-circle');
		return {
			container,
			circle
		};
	}

	function swapClass(element, removedClass, addedClass) {
		main_core.Dom.removeClass(element, removedClass);
		main_core.Dom.addClass(element, addedClass);
		return main_core.Animation.waitAnimationEnd(element);
	}
	function show(element) {
		if (element.dataset.isShown === 'true') {
			return Promise.resolve();
		}
		main_core.Dom.attr(element, 'data-is-shown', 'true');
		main_core.Dom.style(element, 'display', null);
		return swapClass(element, 'main-ui-hide', 'main-ui-show');
	}
	function hide(element, signal) {
		if (element.dataset.isShown !== 'true') {
			return Promise.resolve();
		}
		main_core.Dom.attr(element, 'data-is-shown', 'false');
		return swapClass(element, 'main-ui-show', 'main-ui-hide').then(() => {
			if (!signal.aborted) {
				main_core.Dom.style(element, 'display', 'none');
			}
		});
	}

	const defaultOptions = {
		size: 110
	};
	const STATE_READY = 'ready';
	const STATE_SHOWN = 'shown';
	const STATE_HIDDEN = 'hidden';
	class Loader {
		data = layout();
		state = STATE_READY;
		currentTarget = null;
		mode = null;
		transitionController = null;
		settleTransition = null;
		currentTransition = null;
		constructor(options = {}) {
			const currentOptions = {
				...defaultOptions,
				...options
			};
			this.currentTarget = currentOptions.target ?? null;
			this.setOptions(currentOptions);
		}
		get layout() {
			return this.data.container;
		}
		get circle() {
			return this.data.circle;
		}
		createLayout() {
			return this.layout;
		}
		show(target = null) {
			try {
				return this.showIn(target);
			} catch (error) {
				return Promise.reject(error);
			}
		}
		showIn(target) {
			const targetElement = target || this.currentTarget;
			let moved = false;
			if (main_core.Type.isDomNode(targetElement) && targetElement !== this.layout.parentNode) {
				this.currentTarget = targetElement;
				main_core.Dom.append(this.layout, targetElement);
				moved = true;
			}
			if (this.state !== STATE_SHOWN) {
				this.state = STATE_SHOWN;
				return this.settleUnlessAborted(show, this.startTransition());
			}
			if (moved && this.transitionController) {
				const previous = this.currentTransition ?? Promise.resolve();
				const settlePrevious = this.settleTransition;
				const movedTransition = this.settleUnlessAborted(element => previous.then(() => main_core.Animation.waitAnimationEnd(element)), this.transitionController.signal);
				const settleMoved = this.settleTransition;
				this.settleTransition = () => {
					settlePrevious?.();
					settleMoved?.();
				};
				return movedTransition;
			}
			return this.currentTransition ?? Promise.resolve();
		}
		hide() {
			if (this.state !== STATE_HIDDEN) {
				this.state = STATE_HIDDEN;
				return this.settleUnlessAborted(hide, this.startTransition());
			}
			return this.currentTransition ?? Promise.resolve();
		}
		startTransition() {
			this.transitionController?.abort();
			this.transitionController = new AbortController();
			return this.transitionController.signal;
		}
		settleUnlessAborted(transition, signal) {
			this.currentTransition = new Promise(resolve => {
				this.settleTransition = resolve;
				void transition(this.layout, signal).then(() => {
					if (!signal.aborted) {
						resolve();
					}
				});
			});
			return this.currentTransition;
		}
		isShown() {
			return this.state === STATE_SHOWN;
		}
		destroy() {
			this.settleTransition?.();
			this.settleTransition = null;
			this.currentTransition = null;
			this.transitionController?.abort();
			this.transitionController = null;
			this.state = STATE_READY;
			delete this.layout.dataset.isShown;
			main_core.Dom.style(this.layout, 'display', null);
			main_core.Dom.removeClass(this.layout, 'main-ui-show');
			main_core.Dom.addClass(this.layout, 'main-ui-hide');
			main_core.Dom.remove(this.layout);
		}
		setOptions({
			target,
			size,
			color,
			offset,
			mode,
			strokeWidth
		}) {
			const layoutStyles = new Map();
			const circleStyles = new Map();
			if (main_core.Type.isDomNode(target)) {
				this.currentTarget = target;
			}
			if (!main_core.Type.isUndefined(mode)) {
				this.mode = mode;
				this.applyModeClasses(mode);
			}
			if (main_core.Type.isNumber(size)) {
				layoutStyles.set('width', `${size}px`);
				layoutStyles.set('height', `${size}px`);
			}
			if (main_core.Type.isString(color)) {
				circleStyles.set('stroke', color);
			}
			if (main_core.Type.isObjectLike(offset)) {
				const prefix = this.mode === 'inline' || this.mode === 'custom' ? '' : 'margin-';
				if (main_core.Type.isString(offset.top)) {
					layoutStyles.set(`${prefix}top`, offset.top);
				}
				if (main_core.Type.isString(offset.left)) {
					layoutStyles.set(`${prefix}left`, offset.left);
				}
			}
			if (main_core.Type.isNumber(strokeWidth)) {
				circleStyles.set('stroke-width', String(strokeWidth));
			}
			layoutStyles.forEach((value, key) => {
				main_core.Dom.style(this.layout, key, value);
			});
			circleStyles.forEach((value, key) => {
				this.circle.style.setProperty(key, value);
			});
		}
		applyModeClasses(mode) {
			if (mode === 'inline') {
				main_core.Dom.addClass(this.layout, 'main-ui-loader-inline');
			} else {
				main_core.Dom.removeClass(this.layout, 'main-ui-loader-inline');
			}
			if (mode === 'custom') {
				main_core.Dom.addClass(this.layout, 'main-ui-loader-custom');
			} else {
				main_core.Dom.removeClass(this.layout, 'main-ui-loader-custom');
			}
		}
	}

	exports.Loader = Loader;

})(this.BX = this.BX || {}, BX);
//# sourceMappingURL=loader.bundle.js.map
