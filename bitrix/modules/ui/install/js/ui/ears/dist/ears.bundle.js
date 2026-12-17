/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events) {
	'use strict';

	class TouchController {
		target;
		pos;
		touchInit;
		constructor({
			target
		}) {
			this.target = target || null;
			this.pos = {
				top: 0,
				left: 0,
				x: 0,
				y: 0
			};
			this.touchInit = false;
			this.init();
		}
		init() {
			if (!this.target) {
				console.warn('BX.UI.Ears: TouchController not initialized');
				return;
			}
			this.mouseDownHandler = this.mouseDownHandler.bind(this);
			this.mouseMoveHandler = this.mouseMoveHandler.bind(this);
			this.mouseUpHandler = this.mouseUpHandler.bind(this);
			main_core.Event.bind(this.target, 'mousedown', this.mouseDownHandler);
			main_core.Event.bind(this.target, 'mousemove', this.mouseMoveHandler);
			main_core.Event.bind(this.target, 'mouseup', this.mouseUpHandler);
			main_core.Event.bind(this.target, 'mouseleave', this.mouseUpHandler);
		}
		destroy() {
			const target = this.target;
			if (!target) {
				return;
			}
			main_core.Event.unbind(target, 'mousedown', this.mouseDownHandler);
			main_core.Event.unbind(target, 'mousemove', this.mouseMoveHandler);
			main_core.Event.unbind(target, 'mouseup', this.mouseUpHandler);
			main_core.Event.unbind(target, 'mouseleave', this.mouseUpHandler);
			this.touchInit = false;
			main_core.Dom.style(target, 'cursor', null);
			main_core.Dom.style(target, 'userSelect', null);
			main_core.Dom.removeClass(target.parentNode, '--grabbing');
		}
		mouseDownHandler(ev) {
			const target = this.target;
			this.touchInit = true;
			main_core.Dom.style(target, 'cursor', 'grabbing');
			main_core.Dom.style(target, 'userSelect', 'none');
			main_core.Dom.addClass(target.parentNode, '--grabbing');
			this.pos = {
				left: target.scrollLeft,
				top: target.scrollTop,
				x: ev.clientX,
				y: ev.clientY
			};
		}
		mouseMoveHandler(ev) {
			if (!this.touchInit) {
				return;
			}
			const dx = ev.clientX - this.pos.x;
			const dy = ev.clientY - this.pos.y;
			this.target.scrollLeft = this.pos.left - dx;
			this.target.scrollTop = this.pos.top - dy;
		}
		mouseUpHandler() {
			const target = this.target;
			this.touchInit = false;
			main_core.Dom.style(target, 'cursor', 'grab');
			main_core.Dom.style(target, 'userSelect', null);
			main_core.Dom.removeClass(target.parentNode, '--grabbing');
		}
	}

	class Ears extends main_core_events.EventEmitter {
		container;
		smallSize;
		noScrollbar;
		className;
		mousewheel;
		touchScroll;
		vertical;
		itemsInShow;
		immediateInit;
		itemSize;
		wrapper;
		leftEar;
		rightEar;
		topEar;
		bottomEar;
		parentContainer;
		delay;
		scrollTimeout;
		scrollInterval;
		initTimeout;
		activeItemInterval;
		cache;
		touchController;
		left;
		right;
		top;
		bottom;
		constructor(options) {
			super();
			this.setEventNamespace('BX.UI.Ears');
			this.container = options.container || null;
			this.smallSize = options.smallSize || null;
			this.noScrollbar = options.noScrollbar || false;
			this.className = options.className || null;
			this.mousewheel = options.mousewheel || null;
			this.touchScroll = options.touchScroll || null;
			this.vertical = options.vertical || null;
			this.itemsInShow = options.itemsInShow || null;
			if (this.itemsInShow) {
				this.noScrollbar = true;
			}
			this.immediateInit = main_core.Type.isBoolean(options.immediateInit) ? options.immediateInit : false;
			this.itemSize = null;
			this.wrapper = null;
			this.leftEar = null;
			this.rightEar = null;
			this.topEar = null;
			this.bottomEar = null;
			this.parentContainer = main_core.Type.isDomNode(this.container) ? this.container.parentNode : null;
			this.delay = 12;
			this.scrollTimeout = null;
			this.cache = new main_core.Cache.MemoryCache();
			this.touchController = null;
		}
		bindEvents() {
			this.toggleEars = this.toggleEars.bind(this);
			this.onWheel = this.onWheel.bind(this);
			this.scrollToNext = this.scrollToNext.bind(this);
			this.scrollToPrev = this.scrollToPrev.bind(this);
			this.scrollBottom = this.scrollBottom.bind(this);
			this.stopScroll = this.stopScroll.bind(this);
			this.scrollTop = this.scrollTop.bind(this);
			this.scrollLeft = this.scrollLeft.bind(this);
			this.scrollRight = this.scrollRight.bind(this);
			main_core.Event.bind(this.container, 'scroll', this.toggleEars);
			if (this.mousewheel) {
				main_core.Event.bind(this.container, 'wheel', this.onWheel);
			}
			if (this.vertical) {
				if (this.itemsInShow) {
					main_core.Event.bind(this.getBottomEar(), 'click', this.scrollToNext);
					main_core.Event.bind(this.getTopEar(), 'click', this.scrollToPrev);
				} else {
					main_core.Event.bind(this.getBottomEar(), 'mouseenter', this.scrollBottom);
					main_core.Event.bind(this.getBottomEar(), 'mouseleave', this.stopScroll);
					main_core.Event.bind(this.getBottomEar(), 'mousedown', this.stopScroll);
					main_core.Event.bind(this.getBottomEar(), 'mouseup', this.scrollBottom);
					main_core.Event.bind(this.getTopEar(), 'mouseenter', this.scrollTop);
					main_core.Event.bind(this.getTopEar(), 'mouseleave', this.stopScroll);
					main_core.Event.bind(this.getTopEar(), 'mousedown', this.stopScroll);
					main_core.Event.bind(this.getTopEar(), 'mouseup', this.scrollTop);
				}
			}
			if (!this.vertical) {
				if (this.itemsInShow) {
					main_core.Event.bind(this.getRightEar(), 'click', this.scrollToNext);
					main_core.Event.bind(this.getLeftEar(), 'click', this.scrollToPrev);
				} else {
					main_core.Event.bind(this.getLeftEar(), 'mouseenter', this.scrollLeft);
					main_core.Event.bind(this.getLeftEar(), 'mouseleave', this.stopScroll);
					main_core.Event.bind(this.getLeftEar(), 'mousedown', this.stopScroll);
					main_core.Event.bind(this.getLeftEar(), 'mouseup', this.scrollLeft);
					main_core.Event.bind(this.getRightEar(), 'mouseenter', this.scrollRight);
					main_core.Event.bind(this.getRightEar(), 'mouseleave', this.stopScroll);
					main_core.Event.bind(this.getRightEar(), 'mousedown', this.stopScroll);
					main_core.Event.bind(this.getRightEar(), 'mouseup', this.scrollRight);
				}
			}
		}
		#unbindEvents() {
			main_core.Event.unbind(this.container, 'scroll', this.toggleEars);
			main_core.Event.unbind(this.container, 'wheel', this.onWheel);
			const startEar = this.vertical ? this.getTopEar() : this.getLeftEar();
			const endEar = this.vertical ? this.getBottomEar() : this.getRightEar();
			const scrollToStart = this.vertical ? this.scrollTop : this.scrollLeft;
			const scrollToEnd = this.vertical ? this.scrollBottom : this.scrollRight;
			main_core.Event.unbind(endEar, 'click', this.scrollToNext);
			main_core.Event.unbind(startEar, 'click', this.scrollToPrev);
			main_core.Event.unbind(startEar, 'mouseenter', scrollToStart);
			main_core.Event.unbind(startEar, 'mouseleave', this.stopScroll);
			main_core.Event.unbind(startEar, 'mousedown', this.stopScroll);
			main_core.Event.unbind(startEar, 'mouseup', scrollToStart);
			main_core.Event.unbind(endEar, 'mouseenter', scrollToEnd);
			main_core.Event.unbind(endEar, 'mouseleave', this.stopScroll);
			main_core.Event.unbind(endEar, 'mousedown', this.stopScroll);
			main_core.Event.unbind(endEar, 'mouseup', scrollToEnd);
		}
		init() {
			if (!this.container) {
				console.warn("BX.UI.Ears.Preview: 'container' is not defined");
				return undefined;
			}
			this.setWrapper();
			this.bindEvents();
			if (this.touchScroll) {
				this.initTouchScroll();
			}
			const init = () => {
				const container = this.container;
				if (container.scrollWidth > container.offsetWidth) {
					this.toggleRightEar();
					const activeItem = container.querySelector('[data-role="ui-ears-active"]');
					if (activeItem) {
						this.scrollToActiveItem(activeItem);
					}
				}
				this.toggleEars();
			};
			if (this.immediateInit) {
				init();
			} else {
				this.initTimeout = setTimeout(init, 600);
			}
			return this;
		}
		destroy() {
			clearTimeout(this.scrollTimeout ?? undefined);
			clearInterval(this.scrollInterval || undefined);
			clearTimeout(this.initTimeout);
			clearInterval(this.activeItemInterval);
			this.unsubscribeAll();
			const container = this.container;
			if (!container || !this.cache) {
				return;
			}
			if (this.cache.has('wrapper')) {
				this.#unbindEvents();
				this.touchController?.destroy();
				this.touchController = null;
				main_core.Dom.removeClass(container, ['ui-ear-container', '--vertical', '--horizontal', 'ui-ear-container-no-scrollbar']);
				if (this.itemsInShow) {
					main_core.Dom.style(container, this.vertical ? 'height' : 'width', null);
				}
				main_core.Dom.replace(this.getWrapper(), container);
			}
			this.cache = null;
			this.container = null;
			this.parentContainer = null;
		}
		scrollToPrev() {
			const container = this.container;
			if (this.vertical) {
				container.scrollTo({
					top: container.scrollTop - this.getItemSize(),
					behavior: 'smooth'
				});
			} else {
				container.scrollTo({
					left: container.scrollLeft - this.getItemSize(),
					behavior: 'smooth'
				});
			}
		}
		scrollToNext() {
			const container = this.container;
			if (this.vertical) {
				container.scrollTo({
					top: container.scrollTop + this.getItemSize(),
					behavior: 'smooth'
				});
			} else {
				container.scrollTo({
					left: container.scrollLeft + this.getItemSize(),
					behavior: 'smooth'
				});
			}
		}
		scrollToActiveItem(activeItem) {
			clearInterval(this.activeItemInterval);
			const container = this.container;
			const scrollToPoint = activeItem.offsetLeft - (container.offsetWidth / 2 - activeItem.offsetWidth / 2);
			const target = Math.min(scrollToPoint, container.scrollWidth - container.offsetWidth);
			if (target <= 0) {
				return;
			}
			let position = 0;
			const interval = setInterval(() => {
				position = Math.min(position + 10, target);
				container.scrollLeft = position;
				if (position >= target) {
					clearInterval(interval);
				}
			}, 10);
			this.activeItemInterval = interval;
		}
		onWheel(event) {
			if (event.deltaY < 0 || event.deltaX > 0) {
				this.scrollRight();
			} else {
				this.scrollLeft();
			}
			clearTimeout(this.scrollTimeout ?? undefined);
			this.scrollTimeout = setTimeout(() => this.stopScroll(), 150);
			event.preventDefault();
		}
		getItemSize() {
			if (!this.itemSize) {
				const itemNode = this.container.firstElementChild;
				this.itemSize = this.vertical ? itemNode.offsetHeight : itemNode.offsetWidth;
				let spaceInt = 0;
				if (this.vertical) {
					spaceInt = Math.max(parseInt(window.getComputedStyle(itemNode).marginTop, 10), parseInt(window.getComputedStyle(itemNode).marginBottom, 10));
				} else {
					spaceInt = parseInt(window.getComputedStyle(itemNode).marginLeft, 10) + parseInt(window.getComputedStyle(itemNode).marginRight, 10);
				}
				if (spaceInt > 0) {
					this.itemSize += spaceInt;
				}
			}
			return this.itemSize;
		}
		setWrapper() {
			const container = this.container;
			main_core.Dom.addClass(container, ['ui-ear-container', this.vertical ? '--vertical' : '--horizontal']);
			if (this.noScrollbar) {
				main_core.Dom.addClass(container, 'ui-ear-container-no-scrollbar');
			}
			main_core.Dom.append(this.getWrapper(), this.parentContainer);
			if (this.itemsInShow) {
				main_core.Dom.style(container, this.vertical ? 'height' : 'width', `${this.getItemSize() * this.itemsInShow}px`);
			}
		}
		getWrapper() {
			return this.cache.remember('wrapper', () => {
				return main_core.Tag.render`
				<div class='ui-ears-wrapper ${this.smallSize ? ' ui-ears-wrapper-sm' : ''} ${this.className || ''}'>
					${this.vertical ? this.getTopEar() : this.getLeftEar()}
					${this.vertical ? this.getBottomEar() : this.getRightEar()}
					${this.container}
				</div>
			`;
			});
		}
		getTopEar() {
			return this.cache.remember('topEar', () => {
				return main_core.Tag.render`
				<div class='ui-ear ui-ear-top'></div>
			`;
			});
		}
		getBottomEar() {
			return this.cache.remember('bottomEar', () => {
				return main_core.Tag.render`
				<div class='ui-ear ui-ear-bottom'></div>
			`;
			});
		}
		getLeftEar() {
			return this.cache.remember('leftEar', () => {
				return main_core.Tag.render`
				<div class='ui-ear ui-ear-left'></div>
			`;
			});
		}
		getRightEar() {
			return this.cache.remember('rightEar', () => {
				return main_core.Tag.render`
				<div class='ui-ear ui-ear-right'></div>
			`;
			});
		}
		toggleEars() {
			if (this.vertical) {
				this.toggleTopEar();
				this.toggleBottomEar();
			} else {
				this.toggleRightEar();
				this.toggleLeftEar();
			}
		}
		toggleTopEar() {
			if (this.container.scrollTop > 0) {
				main_core.Dom.addClass(this.getTopEar(), 'ui-ear-show');
			} else {
				main_core.Dom.removeClass(this.getTopEar(), 'ui-ear-show');
			}
		}
		toggleBottomEar() {
			const container = this.container;
			if (container.scrollHeight > container.offsetHeight && Math.ceil(container.offsetHeight + container.scrollTop) < container.scrollHeight) {
				main_core.Dom.addClass(this.getBottomEar(), 'ui-ear-show');
			} else {
				main_core.Dom.removeClass(this.getBottomEar(), 'ui-ear-show');
			}
		}
		toggleRightEar() {
			const container = this.container;
			if (container.scrollWidth > container.offsetWidth && Math.ceil(container.offsetWidth + container.scrollLeft) < container.scrollWidth) {
				main_core.Dom.addClass(this.getRightEar(), 'ui-ear-show');
			} else {
				main_core.Dom.removeClass(this.getRightEar(), 'ui-ear-show');
			}
		}
		toggleLeftEar() {
			if (this.container.scrollLeft > 0) {
				main_core.Dom.addClass(this.getLeftEar(), 'ui-ear-show');
			} else {
				main_core.Dom.removeClass(this.getLeftEar(), 'ui-ear-show');
			}
		}
		scrollTop() {
			const container = this.container;
			this.stopScroll('bottom');
			const previous = container.scrollTop;
			container.scrollTop -= 10;
			this.emit('onEarsAreMoved');
			if (container.scrollTop <= 0 && previous > 0) {
				this.emit('onEarsAreHidden');
			}
			this.setDelay();
			this.scrollInterval = setInterval(this.scrollTop.bind(this), this.delay);
			this.top = true;
		}
		scrollBottom() {
			const container = this.container;
			this.stopScroll('top');
			const previous = container.scrollTop;
			container.scrollTop += 10;
			this.emit('onEarsAreMoved');
			if (container.scrollTop > 0 && previous <= 0) {
				this.emit('onEarsAreShown');
			}
			this.setDelay();
			this.scrollInterval = setInterval(this.scrollBottom.bind(this), this.delay);
			this.bottom = true;
		}
		scrollLeft() {
			const container = this.container;
			this.stopScroll('right');
			const previous = container.scrollLeft;
			container.scrollLeft -= 10;
			this.emit('onEarsAreMoved');
			if (container.scrollLeft <= 0 && previous > 0) {
				this.emit('onEarsAreHidden');
			}
			this.setDelay();
			this.scrollInterval = setInterval(this.scrollLeft.bind(this), this.delay);
			this.left = true;
		}
		scrollRight() {
			const container = this.container;
			this.stopScroll('left');
			container.scrollLeft += 10;
			this.emit('onEarsAreMoved');
			if (container.scrollLeft <= 10) {
				this.emit('onEarsAreShown');
			}
			this.setDelay();
			this.scrollInterval = setInterval(this.scrollRight.bind(this), this.delay);
			this.right = true;
		}
		setDelay() {
			const container = this.container;
			if (container.scrollWidth < container.offsetWidth * 1.6) {
				this.delay = 20;
				return;
			}
			const fullScrollLeft = container.scrollWidth - container.offsetWidth;
			const conditionRight = container.scrollLeft > fullScrollLeft / 1.3;
			const conditionLeft = container.scrollLeft < fullScrollLeft / 4;
			if (container.scrollLeft === fullScrollLeft) {
				this.delay = 12;
			}
			if (this.left) {
				if (conditionLeft) {
					this.delay = 25;
				} else {
					this.delay = 12;
				}
			}
			if (this.right) {
				if (conditionRight) {
					this.delay = 25;
				} else {
					this.delay = 12;
				}
			}
		}
		stopScroll(direction) {
			if (this.scrollInterval) {
				clearInterval(this.scrollInterval);
				this.scrollInterval = 0;
			}
			switch (direction) {
				case 'right':
					{
						this.right = false;
						break;
					}
				case 'left':
					{
						this.left = false;
						break;
					}
				case 'bottom':
					{
						this.bottom = false;
						break;
					}
				case 'top':
					{
						this.top = false;
						break;
					}
			}
		}
		initTouchScroll() {
			this.touchController = new TouchController({
				target: this.container
			});
		}
	}

	exports.Ears = Ears;

})(this.BX.UI = this.BX.UI || {}, BX, BX.Event);
//# sourceMappingURL=ears.bundle.js.map
