import { Dom, Event } from 'main.core';

export class MobileSlider
{
	constructor(config)
	{
		this.parent = config.parent || null;
		this.content = config.content || null;

		this.elements = {
			background: null,
			root: null,
			handle: null,
			body: null,
		};

		this.callbacks = {
			onClose: BX.prop.getFunction(config, 'onClose', BX.DoNothing),
			onDestroy: BX.prop.getFunction(config, 'onDestroy', BX.DoNothing),
		};

		this.touchStartY = 0;
		this.processedTouchId = 0;
	}

	render()
	{
		if (this.elements.root)
		{
			return this.elements.root;
		}

		this.elements.background = Dom.create('div', {
			props: {
				className: 'bx-videocall-mobile-menu-background',
			},
			events: {
				click: this.#onBackgroundClick.bind(this),
			},
		});
		this.elements.root = Dom.create('div', {
			props: {
				className: 'bx-videocall-mobile-menu-container',
			},
			children: [
				this.elements.handle = Dom.create('div', {
					props: {
						className: 'bx-videocall-mobile-menu-handle',
					},
				}),
				this.elements.body = Dom.create('div', {
					props: {
						className: 'bx-videocall-mobile-menu',
					},
					children: [
						this.content,
					],
				}),
			],
			events: {
				touchstart: this.#onTouchStart.bind(this),
				touchmove: this.#onTouchMove.bind(this),
				touchend: this.#onTouchEnd.bind(this),
			},
		});

		return this.elements.root;
	}

	show()
	{
		if (this.parent)
		{
			this.render();
			Dom.append(this.elements.root, this.parent);
			Dom.append(this.elements.background, this.parent);
		}
	}

	close()
	{
		Dom.remove(this.elements.root);
		Dom.remove(this.elements.background);
		this.callbacks.onClose();
	}

	closeWithAnimation()
	{
		if (!this.elements.root)
		{
			return;
		}

		Dom.addClass(this.elements.root, 'closing');
		Dom.addClass(this.elements.background, 'closing');
		Event.bind(this.elements.root, 'animationend', () => {
			this.close();
		});
	}

	#onTouchStart(e)
	{
		this.touchStartY = e.pageY;
		if (this.processedTouchId || e.touches.length > 1)
		{
			return;
		}

		if (e.target === this.elements.header || e.target === this.elements.root || this.elements.body.scrollTop === 0)
		{
			this.processedTouchId = e.touches[0].identifier;
		}
	}

	#onTouchMove(e)
	{
		if (e.touches.length > 1)
		{
			return;
		}

		if (e.touches[0].identifier !== this.processedTouchId)
		{
			return;
		}
		let delta = this.touchStartY - e.pageY;
		if (delta > 0)
		{
			delta = 0;
		}
		Dom.style(this.elements.root, 'bottom', `${delta}px`);
		if (delta)
		{
			e.preventDefault();
		}
	}

	#onTouchEnd(e)
	{
		let allowProcessing = false;
		for (let i = 0; i < e.changedTouches.length; i++)
		{
			if (e.changedTouches[i].identifier === this.processedTouchId)
			{
				allowProcessing = true;
				break;
			}
		}

		if (!allowProcessing)
		{
			return;
		}

		const delta = e.pageY - this.touchStartY;
		if (delta > 100)
		{
			this.closeWithAnimation();
			e.preventDefault();
		}
		else
		{
			Dom.style(this.elements.root, 'bottom', null);
		}

		this.processedTouchId = 0;
		this.touchStartY = 0;
	}

	destroy()
	{
		this.callbacks.onDestroy();
		this.elements = {};
		this.callbacks = {};
		this.parent = null;
	}

	#onBackgroundClick()
	{
		this.closeWithAnimation();
	}
}
