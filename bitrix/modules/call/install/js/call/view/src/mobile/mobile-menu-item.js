import { Dom } from 'main.core';

import { Utils } from 'im.v2.lib.utils';

import { Util } from 'call.core';

export class MobileMenuItem
{
	#userChangeHandler = null;

	constructor(config)
	{
		this.id = BX.prop.getString(config, 'id', Util.getUuidv4());
		this.icon = BX.prop.getString(config, 'icon', '');
		this.iconClass = BX.prop.getString(config, 'iconClass', '');
		this.text = BX.prop.getString(config, 'text', '');
		this.showSubMenu = BX.prop.getBoolean(config, 'showSubMenu', false);
		this.separator = BX.prop.getBoolean(config, 'separator', false);
		this.enabled = BX.prop.getBoolean(config, 'enabled', true);
		this.userModel = BX.prop.get(config, 'userModel', null);
		this.avatarBackground = Util.getAvatarBackground();

		if (this.userModel)
		{
			this.#userChangeHandler = this.#onUserChange.bind(this);
			this.subscribeUserEvents();
			this.text = this.userModel.name;
			this.icon = this.userModel.avatar;
			this.iconClass = 'user-avatar';
			this.iconText = Utils.text.getFirstLetters(this.userModel.name);
			this.iconBackground = Util.getAvatarBackground();
		}

		this.elements = {
			root: null,
			icon: null,
			content: null,
			submenu: null,
			separator: null,
			mic: null,
			cam: null,
		};

		this.callbacks = {
			click: BX.prop.getFunction(config, 'onClick', BX.DoNothing),
			clickSubMenu: BX.prop.getFunction(config, 'onClickSubMenu', BX.DoNothing),
		};
	}

	render()
	{
		if (this.elements.root)
		{
			return this.elements.root;
		}

		this.elements.root = this.separator ? this.#renderSeparator() : this.#renderItem();

		return this.elements.root;
	}

	#renderSeparator()
	{
		return Dom.create('hr', {
			props: {
				className: 'bx-videocall-mobile-menu-item-separator',
			},
		});
	}

	#renderItem()
	{
		const root = Dom.create('div', {
			props: {
				className: `bx-videocall-mobile-menu-item${this.enabled ? '' : ' disabled'}`,
			},
			children: [
				this.elements.icon = Dom.create('div', {
					props: {
						className: `bx-videocall-mobile-menu-item-icon ${this.iconClass}`,
					},
				}),
				this.elements.content = Dom.create('div', {
					props: {
						className: 'bx-videocall-mobile-menu-item-content',
					},
					children: [
						Dom.create('span', {
							text: this.text,
						}),
					],
				}),
			],
			events: {
				click: this.callbacks.click,
			},
		});

		if (this.icon !== '')
		{
			Dom.style(this.elements.icon, 'backgroundImage', `url("${this.icon}")`);
			this.elements.icon.innerText = '';
		}
		else if (this.iconText)
		{
			this.elements.icon.innerText = this.iconText;
			Dom.style(root, '--avatar-background', this.avatarBackground);
		}

		if (this.showSubMenu)
		{
			this.elements.submenu = Dom.create('div', {
				props: {
					className: 'bx-videocall-mobile-menu-item-submenu-icon',
				},
			});
			Dom.append(this.elements.submenu, root);
		}

		if (this.userModel)
		{
			this.#renderUserIcons();
		}

		return root;
	}

	#renderUserIcons()
	{
		this.elements.mic = Dom.create('div', {
			props: {
				className: 'bx-videocall-mobile-menu-icon-user bx-call-view-icon-red-microphone-off',
			},
		});
		this.elements.cam = Dom.create('div', {
			props: {
				className: 'bx-videocall-mobile-menu-icon-user bx-call-view-icon-red-camera-off',
			},
		});
		if (!this.userModel.cameraState)
		{
			this.elements.content.prepend(this.elements.cam);
		}

		if (!this.userModel.microphoneState)
		{
			this.elements.content.prepend(this.elements.mic);
		}
	}

	updateUserIcons()
	{
		if (!this.userModel)
		{
			return;
		}

		if (this.userModel.microphoneState)
		{
			Dom.remove(this.elements.mic);
		}
		else
		{
			this.elements.content.prepend(this.elements.mic);
		}

		if (this.userModel.cameraState)
		{
			Dom.remove(this.elements.cam);
		}
		else
		{
			this.elements.content.prepend(this.elements.cam);
		}
	}

	subscribeUserEvents()
	{
		this.userModel.subscribe('changed', this.#userChangeHandler);
	}

	#onUserChange()
	{
		this.updateUserIcons();
	}

	destroy()
	{
		if (this.userModel)
		{
			this.userModel.unsubscribe('changed', this.#userChangeHandler);
			this.userModel = null;
		}
		this.callbacks = null;
		this.elements = null;
	}
}
