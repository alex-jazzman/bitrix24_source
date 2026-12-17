import { Dom, Loc } from 'main.core';

import { Utils } from 'im.v2.lib.utils';

import { Util } from 'call.core';

export class CallUserMobile
{
	#onUserFieldChangeHandler = null;

	constructor(config)
	{
		this.userModel = config.userModel;

		this.elements = {
			root: null,
			avatar: null,
			avatarOutline: null,
			userName: null,
			userStatus: null,
			menuArrow: null,
			floorRequest: null,
			mic: null,
			cam: null,
		};

		this.#onUserFieldChangeHandler = this.#onUserFieldChange.bind(this);
		this.userModel.subscribe('changed', this.#onUserFieldChangeHandler);

		this.callbacks = {
			onClick: BX.prop.getFunction(config, 'onClick', BX.DoNothing),
		};

		this.avatarBackground = Util.getAvatarBackground();
	}

	render()
	{
		if (this.elements.root)
		{
			return this.elements.root;
		}

		this.elements.root = Dom.create('div', {
			props: {
				className: 'bx-messenger-videocall-user-mobile',
			},
			children: [
				this.elements.avatar = Dom.create('div', {
					props: {
						className: `bx-messenger-videocall-user-mobile-avatar${this.userModel.talking ? ' talking' : ''}`,
					},
					children: [
						this.elements.floorRequest = Dom.create('div', {
							props: {
								className: 'bx-messenger-videocall-user-mobile-floor-request bx-messenger-videocall-floor-request-icon',
							},
						}),
					],
				}),
				Dom.create('div', {
					props: {
						className: 'bx-messenger-videocall-user-mobile-body',
					},
					children: [
						Dom.create('div', {
							props: {
								className: 'bx-messenger-videocall-user-mobile-text',
							},
							children: [
								this.elements.mic = Dom.create('div', {
									props: {
										className: `bx-messenger-videocall-user-mobile-icon${this.userModel.microphoneState ? '' : ' bx-call-view-icon-red-microphone-off'}`,
									},
								}),
								this.elements.cam = Dom.create('div', {
									props: {
										className: `bx-messenger-videocall-user-mobile-icon${this.userModel.cameraState ? '' : ' bx-call-view-icon-red-camera-off'}`,
									},
								}),
								this.elements.userName = Dom.create('div', {
									props: {
										className: 'bx-messenger-videocall-user-mobile-username',
									},
									text: this.userModel.name,
								}),
								Dom.create('div', {
									props: {
										className: 'bx-messenger-videocall-user-mobile-menu-arrow',
									},
								}),
							],
						}),
						this.elements.userStatus = Dom.create('div', {
							props: {
								className: 'bx-messenger-videocall-user-mobile-user-status',
							},
							text: this.#getUserStatusText(),
						}),
					],
				}),

			],
			events: {
				click: this.callbacks.onClick,
			},
		});

		return this.elements.root;
	}

	update()
	{
		if (!this.elements.root)
		{
			return;
		}

		this.elements.userName.innerText = this.userModel.name;

		if (this.userModel.avatar === '')
		{
			Dom.style(this.elements.root, '--avatar', null);
			Dom.style(this.elements.root, '--avatar-background', this.avatarBackground);
			this.elements.avatar.innerText = Utils.text.getFirstLetters(this.userModel.name).toUpperCase();
		}
		else
		{
			Dom.style(this.elements.root, '--avatar', `url('${this.userModel.avatar}')`);
			this.elements.avatar.innerText = '';
			Dom.style(this.elements.root, '--avatar-background', null);
		}
		Dom.toggleClass(this.elements.avatar, 'talking', this.userModel.talking);
		Dom.toggleClass(this.elements.floorRequest, 'active', this.userModel.floorRequestState);
		Dom.toggleClass(this.elements.mic, 'bx-call-view-icon-red-microphone-off', !this.userModel.microphoneState);
		Dom.toggleClass(this.elements.cam, 'bx-call-view-icon-red-camera-off', !this.userModel.cameraState);

		this.elements.userStatus.innerText = this.#getUserStatusText();
	}

	#getUserStatusText()
	{
		if (this.userModel.pinned)
		{
			return Loc.getMessage('IM_M_CALL_PINNED_USER');
		}

		return Loc.getMessage('IM_M_CALL_CURRENT_PRESENTER');
	}

	mount(parentElement)
	{
		Dom.append(this.render(), parentElement);
	}

	dismount()
	{
		Dom.remove(this.elements.root);
	}

	setUserModel(userModel)
	{
		this.userModel.unsubscribe('changed', this.#onUserFieldChangeHandler);
		this.userModel = userModel;
		this.userModel.subscribe('changed', this.#onUserFieldChangeHandler);
		this.update();
	}

	#onUserFieldChange()
	{
		this.update();
	}
}
