import { Cache, Dom, Event, Tag, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { TouchController } from './touch-controller';
import './style.css';

export type EarsOptions = {
	container?: HTMLElement | null;
	smallSize?: boolean | null;
	noScrollbar?: boolean;
	className?: string | null;
	mousewheel?: boolean | null;
	touchScroll?: boolean | null;
	vertical?: boolean | null;
	itemsInShow?: number | null;
	immediateInit?: boolean;
};

export type EarsScrollDirection = 'left' | 'right' | 'top' | 'bottom';

export class Ears extends EventEmitter
{
	container: HTMLElement | null;
	smallSize: boolean | null;
	noScrollbar: boolean;
	className: string | null;
	mousewheel: boolean | null;
	touchScroll: boolean | null;
	vertical: boolean | null;
	itemsInShow: number | null;
	immediateInit: boolean;
	itemSize: number | null;
	/** @deprecated Always null, use getWrapper(). */
	wrapper: HTMLElement | null;
	/** @deprecated Always null, use getLeftEar(). */
	leftEar: HTMLElement | null;
	/** @deprecated Always null, use getRightEar(). */
	rightEar: HTMLElement | null;
	/** @deprecated Always null, use getTopEar(). */
	topEar: HTMLElement | null;
	/** @deprecated Always null, use getBottomEar(). */
	bottomEar: HTMLElement | null;
	parentContainer: HTMLElement | null;
	delay: number;
	scrollTimeout: ReturnType<typeof setTimeout> | null;
	scrollInterval?: ReturnType<typeof setInterval> | 0;
	initTimeout?: ReturnType<typeof setTimeout>;
	activeItemInterval?: ReturnType<typeof setInterval>;
	cache: InstanceType<typeof Cache.MemoryCache<HTMLElement>> | null;
	touchController: TouchController | null;
	left?: boolean;
	right?: boolean;
	top?: boolean;
	bottom?: boolean;

	constructor(options: EarsOptions)
	{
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
		if (this.itemsInShow)
		{
			this.noScrollbar = true;
		}
		this.immediateInit = Type.isBoolean(options.immediateInit) ? options.immediateInit : false;

		this.itemSize = null;

		// layouts
		this.wrapper = null;
		this.leftEar = null;
		this.rightEar = null;
		this.topEar = null;
		this.bottomEar = null;
		this.parentContainer = Type.isDomNode(this.container) ? this.container.parentNode as HTMLElement | null : null;
		this.delay = 12;
		this.scrollTimeout = null;
		this.cache = new Cache.MemoryCache();
		this.touchController = null;
	}

	bindEvents(): void
	{
		this.toggleEars = this.toggleEars.bind(this);
		this.onWheel = this.onWheel.bind(this);
		this.scrollToNext = this.scrollToNext.bind(this);
		this.scrollToPrev = this.scrollToPrev.bind(this);
		this.scrollBottom = this.scrollBottom.bind(this);
		this.stopScroll = this.stopScroll.bind(this);
		this.scrollTop = this.scrollTop.bind(this);
		this.scrollLeft = this.scrollLeft.bind(this);
		this.scrollRight = this.scrollRight.bind(this);

		Event.bind(this.container!, 'scroll', this.toggleEars);

		if (this.mousewheel)
		{
			Event.bind(this.container!, 'wheel', this.onWheel);
		}

		if (this.vertical)
		{
			if (this.itemsInShow)
			{
				Event.bind(this.getBottomEar(), 'click', this.scrollToNext);
				Event.bind(this.getTopEar(), 'click', this.scrollToPrev);
			}
			else
			{
				Event.bind(this.getBottomEar(), 'mouseenter', this.scrollBottom);
				Event.bind(this.getBottomEar(), 'mouseleave', this.stopScroll);
				Event.bind(this.getBottomEar(), 'mousedown', this.stopScroll);
				Event.bind(this.getBottomEar(), 'mouseup', this.scrollBottom);

				Event.bind(this.getTopEar(), 'mouseenter', this.scrollTop);
				Event.bind(this.getTopEar(), 'mouseleave', this.stopScroll);
				Event.bind(this.getTopEar(), 'mousedown', this.stopScroll);
				Event.bind(this.getTopEar(), 'mouseup', this.scrollTop);
			}
		}

		if (!this.vertical)
		{
			if (this.itemsInShow)
			{
				Event.bind(this.getRightEar(), 'click', this.scrollToNext);
				Event.bind(this.getLeftEar(), 'click', this.scrollToPrev);
			}
			else
			{
				Event.bind(this.getLeftEar(), 'mouseenter', this.scrollLeft);
				Event.bind(this.getLeftEar(), 'mouseleave', this.stopScroll);
				Event.bind(this.getLeftEar(), 'mousedown', this.stopScroll);
				Event.bind(this.getLeftEar(), 'mouseup', this.scrollLeft);

				Event.bind(this.getRightEar(), 'mouseenter', this.scrollRight);
				Event.bind(this.getRightEar(), 'mouseleave', this.stopScroll);
				Event.bind(this.getRightEar(), 'mousedown', this.stopScroll);
				Event.bind(this.getRightEar(), 'mouseup', this.scrollRight);
			}
		}
	}

	#unbindEvents(): void
	{
		Event.unbind(this.container!, 'scroll', this.toggleEars);

		Event.unbind(this.container!, 'wheel', this.onWheel);

		const startEar = this.vertical ? this.getTopEar() : this.getLeftEar();
		const endEar = this.vertical ? this.getBottomEar() : this.getRightEar();
		const scrollToStart = this.vertical ? this.scrollTop : this.scrollLeft;
		const scrollToEnd = this.vertical ? this.scrollBottom : this.scrollRight;

		Event.unbind(endEar, 'click', this.scrollToNext);
		Event.unbind(startEar, 'click', this.scrollToPrev);

		Event.unbind(startEar, 'mouseenter', scrollToStart);
		Event.unbind(startEar, 'mouseleave', this.stopScroll);
		Event.unbind(startEar, 'mousedown', this.stopScroll);
		Event.unbind(startEar, 'mouseup', scrollToStart);

		Event.unbind(endEar, 'mouseenter', scrollToEnd);
		Event.unbind(endEar, 'mouseleave', this.stopScroll);
		Event.unbind(endEar, 'mousedown', this.stopScroll);
		Event.unbind(endEar, 'mouseup', scrollToEnd);
	}

	init(): this | undefined
	{
		if (!this.container)
		{
			console.warn("BX.UI.Ears.Preview: 'container' is not defined");

			return undefined;
		}

		this.setWrapper();
		this.bindEvents();

		if (this.touchScroll)
		{
			this.initTouchScroll();
		}

		const init = () => {
			const container = this.container!;
			if (container.scrollWidth > container.offsetWidth)
			{
				// Subclasses may override toggleEars() with a no-op and still need the right ear shown.
				this.toggleRightEar();

				const activeItem = container.querySelector<HTMLElement>('[data-role="ui-ears-active"]');

				if (activeItem)
				{
					this.scrollToActiveItem(activeItem);
				}
			}

			this.toggleEars();
		};

		if (this.immediateInit)
		{
			init();
		}
		else
		{
			this.initTimeout = setTimeout(init, 600);
		}

		return this;
	}

	destroy(): void
	{
		clearTimeout(this.scrollTimeout ?? undefined);
		clearInterval(this.scrollInterval || undefined);
		clearTimeout(this.initTimeout);
		clearInterval(this.activeItemInterval);

		this.unsubscribeAll();

		const container = this.container;
		if (!container || !this.cache)
		{
			return;
		}

		// The wrapper exists only after init(); building it here would pull the container out of the page.
		if (this.cache.has('wrapper'))
		{
			this.#unbindEvents();
			this.touchController?.destroy();
			this.touchController = null;

			Dom.removeClass(container, [
				'ui-ear-container',
				'--vertical',
				'--horizontal',
				'ui-ear-container-no-scrollbar',
			]);
			if (this.itemsInShow)
			{
				Dom.style(container, this.vertical ? 'height' : 'width', null);
			}

			Dom.replace(this.getWrapper(), container);
		}

		this.cache = null;
		this.container = null;
		this.parentContainer = null;
	}

	scrollToPrev(): void
	{
		const container = this.container!;
		if (this.vertical)
		{
			container.scrollTo({
				top: container.scrollTop - this.getItemSize(),
				behavior: 'smooth',
			});
		}
		else
		{
			container.scrollTo({
				left: container.scrollLeft - this.getItemSize(),
				behavior: 'smooth',
			});
		}
	}

	scrollToNext(): void
	{
		const container = this.container!;
		if (this.vertical)
		{
			container.scrollTo({
				top: container.scrollTop + this.getItemSize(),
				behavior: 'smooth',
			});
		}
		else
		{
			container.scrollTo({
				left: container.scrollLeft + this.getItemSize(),
				behavior: 'smooth',
			});
		}
	}

	scrollToActiveItem(activeItem: HTMLElement): void
	{
		clearInterval(this.activeItemInterval);

		const container = this.container!;
		const scrollToPoint = activeItem.offsetLeft - (container.offsetWidth / 2 - activeItem.offsetWidth / 2);
		const target = Math.min(scrollToPoint, container.scrollWidth - container.offsetWidth);
		if (target <= 0)
		{
			return;
		}

		let position = 0;
		const interval = setInterval(() => {
			position = Math.min(position + 10, target);
			container.scrollLeft = position;
			if (position >= target)
			{
				clearInterval(interval);
			}
		}, 10);
		this.activeItemInterval = interval;
	}

	onWheel(event: WheelEvent): void
	{
		if (event.deltaY < 0 || event.deltaX > 0)
		{
			this.scrollRight();
		}
		else
		{
			this.scrollLeft();
		}

		clearTimeout(this.scrollTimeout ?? undefined);
		this.scrollTimeout = setTimeout(() => this.stopScroll(), 150);
		event.preventDefault();
	}

	getItemSize(): number
	{
		if (!this.itemSize)
		{
			const itemNode = this.container!.firstElementChild as HTMLElement;
			this.itemSize = this.vertical ? itemNode.offsetHeight : itemNode.offsetWidth;

			let spaceInt = 0;

			if (this.vertical)
			{
				spaceInt = Math.max(
					parseInt(window.getComputedStyle(itemNode).marginTop, 10),
					parseInt(window.getComputedStyle(itemNode).marginBottom, 10),
				);
			}
			else
			{
				spaceInt = parseInt(window.getComputedStyle(itemNode).marginLeft, 10)
					+ parseInt(window.getComputedStyle(itemNode).marginRight, 10);
			}

			if (spaceInt > 0)
			{
				this.itemSize += spaceInt;
			}
		}

		return this.itemSize;
	}

	setWrapper(): void
	{
		const container = this.container!;
		Dom.addClass(container, ['ui-ear-container', this.vertical ? '--vertical' : '--horizontal']);

		if (this.noScrollbar)
		{
			Dom.addClass(container, 'ui-ear-container-no-scrollbar');
		}

		Dom.append(this.getWrapper(), this.parentContainer);

		if (this.itemsInShow)
		{
			Dom.style(container, this.vertical ? 'height' : 'width', `${this.getItemSize() * this.itemsInShow}px`);
		}
	}

	getWrapper(): HTMLElement
	{
		return this.cache!.remember('wrapper', () => {
			return Tag.render`
				<div class='ui-ears-wrapper ${this.smallSize ? ' ui-ears-wrapper-sm' : ''} ${this.className || ''}'>
					${this.vertical ? this.getTopEar() : this.getLeftEar()}
					${this.vertical ? this.getBottomEar() : this.getRightEar()}
					${this.container}
				</div>
			`;
		});
	}

	getTopEar(): HTMLElement
	{
		return this.cache!.remember('topEar', () => {
			return Tag.render`
				<div class='ui-ear ui-ear-top'></div>
			`;
		});
	}

	getBottomEar(): HTMLElement
	{
		return this.cache!.remember('bottomEar', () => {
			return Tag.render`
				<div class='ui-ear ui-ear-bottom'></div>
			`;
		});
	}

	getLeftEar(): HTMLElement
	{
		return this.cache!.remember('leftEar', () => {
			return Tag.render`
				<div class='ui-ear ui-ear-left'></div>
			`;
		});
	}

	getRightEar(): HTMLElement
	{
		return this.cache!.remember('rightEar', () => {
			return Tag.render`
				<div class='ui-ear ui-ear-right'></div>
			`;
		});
	}

	toggleEars(): void
	{
		if (this.vertical)
		{
			this.toggleTopEar();
			this.toggleBottomEar();
		}
		else
		{
			this.toggleRightEar();
			this.toggleLeftEar();
		}
	}

	toggleTopEar(): void
	{
		if (this.container!.scrollTop > 0)
		{
			Dom.addClass(this.getTopEar(), 'ui-ear-show');
		}
		else
		{
			Dom.removeClass(this.getTopEar(), 'ui-ear-show');
		}
	}

	toggleBottomEar(): void
	{
		const container = this.container!;
		if (
			container.scrollHeight > container.offsetHeight
			&& Math.ceil(container.offsetHeight + container.scrollTop) < container.scrollHeight
		)
		{
			Dom.addClass(this.getBottomEar(), 'ui-ear-show');
		}
		else
		{
			Dom.removeClass(this.getBottomEar(), 'ui-ear-show');
		}
	}

	toggleRightEar(): void
	{
		const container = this.container!;
		if (
			container.scrollWidth > container.offsetWidth
			&& Math.ceil(container.offsetWidth + container.scrollLeft) < container.scrollWidth
		)
		{
			Dom.addClass(this.getRightEar(), 'ui-ear-show');
		}
		else
		{
			Dom.removeClass(this.getRightEar(), 'ui-ear-show');
		}
	}

	toggleLeftEar(): void
	{
		if (this.container!.scrollLeft > 0)
		{
			Dom.addClass(this.getLeftEar(), 'ui-ear-show');
		}
		else
		{
			Dom.removeClass(this.getLeftEar(), 'ui-ear-show');
		}
	}

	scrollTop(): void
	{
		const container = this.container!;
		this.stopScroll('bottom');
		const previous = container.scrollTop;
		container.scrollTop -= 10;
		this.emit('onEarsAreMoved');
		if (container.scrollTop <= 0 && previous > 0)
		{
			this.emit('onEarsAreHidden');
		}

		this.setDelay();
		this.scrollInterval = setInterval(this.scrollTop.bind(this), this.delay);

		this.top = true;
	}

	scrollBottom(): void
	{
		const container = this.container!;
		this.stopScroll('top');
		const previous = container.scrollTop;
		container.scrollTop += 10;
		this.emit('onEarsAreMoved');
		if (container.scrollTop > 0 && previous <= 0)
		{
			this.emit('onEarsAreShown');
		}

		this.setDelay();
		this.scrollInterval = setInterval(this.scrollBottom.bind(this), this.delay);

		this.bottom = true;
	}

	scrollLeft(): void
	{
		const container = this.container!;
		this.stopScroll('right');

		const previous = container.scrollLeft;
		container.scrollLeft -= 10;
		this.emit('onEarsAreMoved');
		if (container.scrollLeft <= 0 && previous > 0)
		{
			this.emit('onEarsAreHidden');
		}

		this.setDelay();
		this.scrollInterval = setInterval(this.scrollLeft.bind(this), this.delay);

		this.left = true;
	}

	scrollRight(): void
	{
		const container = this.container!;
		this.stopScroll('left');

		container.scrollLeft += 10;
		this.emit('onEarsAreMoved');
		if (container.scrollLeft <= 10)
		{
			this.emit('onEarsAreShown');
		}

		this.setDelay();
		this.scrollInterval = setInterval(this.scrollRight.bind(this), this.delay);

		this.right = true;
	}

	setDelay(): void
	{
		const container = this.container!;
		if (container.scrollWidth < container.offsetWidth * 1.6)
		{
			this.delay = 20;

			return;
		}

		const fullScrollLeft = container.scrollWidth - container.offsetWidth;
		const conditionRight = container.scrollLeft > fullScrollLeft / 1.3;
		const conditionLeft = container.scrollLeft < fullScrollLeft / 4;

		if (container.scrollLeft === fullScrollLeft)
		{
			this.delay = 12;
		}

		if (this.left)
		{
			if (conditionLeft)
			{
				this.delay = 25;
			}
			else
			{
				this.delay = 12;
			}
		}

		if (this.right)
		{
			if (conditionRight)
			{
				this.delay = 25;
			}
			else
			{
				this.delay = 12;
			}
		}
	}

	// Also used as an ear listener, so it may receive the DOM event instead of a direction.
	stopScroll(direction?: EarsScrollDirection | globalThis.Event): void
	{
		if (this.scrollInterval)
		{
			clearInterval(this.scrollInterval);
			this.scrollInterval = 0;
		}

		switch (direction)
		{
			case 'right': {
				this.right = false;

				break;
			}

			case 'left': {
				this.left = false;

				break;
			}

			case 'bottom': {
				this.bottom = false;

				break;
			}

			case 'top': {
				this.top = false;

				break;
			}

			default: {
				break;
			}
		}
	}

	initTouchScroll(): void
	{
		this.touchController = new TouchController({
			target: this.container,
		});
	}
}
