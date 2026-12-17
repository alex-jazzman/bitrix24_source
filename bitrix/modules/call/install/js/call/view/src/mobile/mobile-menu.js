import { Dom, Type } from 'main.core';

import { MobileMenuItem } from './mobile-menu-item';
import { MobileSlider } from './mobile-slider';

export class MobileMenu
{
	constructor(config)
	{
		this.parent = config.parent || null;
		this.header = BX.prop.getString(config, 'header', '');
		this.largeIcons = BX.prop.getBoolean(config, 'largeIcons', false);

		this.slider = null;

		const items = BX.prop.getArray(config, 'items', []);
		if (items.length === 0)
		{
			throw new Error('Items array should not be empty');
		}

		this.items = items
			.filter((item) => Type.isObjectLike(item))
			.map((item) => new MobileMenuItem(item));

		this.elements = {
			root: null,
			header: null,
			body: null,
		};

		this.callbacks = {
			onClose: BX.prop.getFunction(config, 'onClose', BX.DoNothing),
			onDestroy: BX.prop.getFunction(config, 'onDestroy', BX.DoNothing),
		};
	}

	render()
	{
		this.elements.header = Dom.create('div', {
			props: {
				className: 'bx-videocall-mobile-menu-header',
			},
			text: this.header,
		});
		this.elements.body = Dom.create('div', {
			props: {
				className: `bx-videocall-mobile-menu-body${this.largeIcons ? ' bx-videocall-mobile-menu-large' : ''}`,
			},
		});

		this.items.forEach((item) => {
			if (item)
			{
				Dom.append(item.render(), this.elements.body);
			}
		});

		const fragment = document.createDocumentFragment();
		fragment.append(this.elements.header, this.elements.body);

		return fragment;
	}

	setHeader(header)
	{
		this.header = header;
		if (this.elements.header)
		{
			this.elements.header.innerText = header;
		}
	}

	show()
	{
		if (!this.slider)
		{
			this.slider = new MobileSlider({
				parent: this.parent,
				content: this.render(),
				onClose: this.onSliderClose.bind(this),
				onDestroy: this.onSliderDestroy.bind(this),
			});
		}

		this.slider.show();
	}

	close()
	{
		if (this.slider)
		{
			this.slider.close();
		}
	}

	onSliderClose()
	{
		this.slider.destroy();
	}

	onSliderDestroy()
	{
		this.slider = null;
		this.destroy();
	}

	destroy()
	{
		if (this.slider)
		{
			this.slider.destroy();
		}
		this.slider = null;
		this.items.forEach((item) => {
			item.destroy();
		});
		this.items = [];

		this.callbacks.onDestroy();
		this.elements = {};
		this.callbacks = {};
		this.parent = null;
	}
}
