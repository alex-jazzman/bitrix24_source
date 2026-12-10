import { Tag, Text } from 'main.core';
import { Circle } from 'ui.system.skeleton';

import { Core } from 'im.v2.application.core';
import { type ImModelUser } from 'im.v2.model';

import './css/avatar-stack.css';

export const MAX_STACK_AVATARS = 3;

const AVATAR_SIZE = 20;

export function buildMessageAudienceAvatarStack(userIds: number[]): ?HTMLElement
{
	const users = userIds
		.map((userId: number): ?ImModelUser => Core.getStore().getters['users/get'](userId))
		.filter((user: ?ImModelUser) => Boolean(user))
		.slice(0, MAX_STACK_AVATARS);

	if (users.length === 0)
	{
		return null;
	}

	const stack = Tag.render`
		<div class="bx-im-menu-message-audience-avatars"></div>
	`;

	users.forEach((user: ImModelUser) => {
		stack.append(renderAvatar(user));
	});

	return stack;
}

// same stack layout, but with shimmering circles while the avatars are being loaded
export function buildMessageAudienceAvatarStackSkeleton(knownMinimumCount: number): HTMLElement
{
	const count = Math.min(Math.max(knownMinimumCount, 1), MAX_STACK_AVATARS);

	const stack = Tag.render`
		<div class="bx-im-menu-message-audience-avatars"></div>
	`;

	for (let index = 0; index < count; index++)
	{
		const item = Tag.render`
			<div class="bx-im-menu-message-audience-avatars__item"></div>
		`;
		item.append(Circle(AVATAR_SIZE));
		stack.append(item);
	}

	return stack;
}

function renderAvatar(user: ImModelUser): HTMLElement
{
	if (user.avatar)
	{
		return Tag.render`
			<div class="bx-im-menu-message-audience-avatars__item">
				<img src="${Text.encode(user.avatar)}" alt="${Text.encode(user.name)}">
			</div>
		`;
	}

	const initial = [...user.name.trim()][0] ?? '';

	return Tag.render`
		<div class="bx-im-menu-message-audience-avatars__item" style="background-color: ${Text.encode(user.color)}">
			<span>${Text.encode(initial.toUpperCase())}</span>
		</div>
	`;
}
