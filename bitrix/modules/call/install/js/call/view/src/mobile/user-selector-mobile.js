import { Dom } from 'main.core';

import { UserState } from 'call.core';

import { createSVG } from '../svg';

export class UserSelectorMobile
{
	constructor(config)
	{
		this.userRegistry = config.userRegistry;
		this.userRegistry.subscribe('userAdded', this.#onUserAdded.bind(this));
		this.userRegistry.subscribe('userChanged', this.#onUserChanged.bind(this));

		this.elements = {
			root: null,
			users: {},
		};
	}

	render()
	{
		if (this.elements.root)
		{
			return this.elements.root;
		}

		this.elements.root = Dom.create('div', {
			props: {
				className: 'bx-messenger-videocall-user-selector-mobile',
			},
		});

		this.updateUsers();

		return this.elements.root;
	}

	renderUser(userFields)
	{
		return createSVG('svg', {
			attrNS: {
				width: 14.5, height: 11.6,
			},
			style: {
				order: userFields.order,
			},
			children: [
				createSVG('circle', {
					attrNS: {
						class: `bx-messenger-videocall-user-selector-mobile-border${userFields.talking ? ' talking' : ''}`,
						cx: 7.25,
						cy: 5.8,
						r: 4.6,
					},
				}),
				createSVG('circle', {
					attrNS: {
						class: `bx-messenger-videocall-user-selector-mobile-dot${userFields.centralUser ? ' pinned' : ''}`,
						cx: 7.25,
						cy: 5.8,
						r: 3.3,
					},
				}),
			],
		});
	}

	updateUsers()
	{
		this.userRegistry.users.forEach((userFields) => {
			if (userFields.localUser || userFields.state !== UserState.Connected)
			{
				if (this.elements.users[userFields.id])
				{
					Dom.remove(this.elements.users[userFields.id]);
					this.elements.users[userFields.id] = null;
				}
			}
			else
			{
				const newNode = this.renderUser(userFields);
				if (this.elements.users[userFields.id])
				{
					Dom.replace(this.elements.users[userFields.id], newNode);
				}
				else
				{
					Dom.append(newNode, this.elements.root);
				}
				this.elements.users[userFields.id] = newNode;
			}
		});
	}

	#onUserAdded()
	{
		this.updateUsers();
	}

	#onUserChanged()
	{
		this.updateUsers();
	}

	mount(parentElement)
	{
		Dom.append(this.render(), parentElement);
	}

	dismount()
	{
		Dom.remove(this.elements.root);
	}
}
