import { Dom, Event, Tag, Type } from 'main.core';

type UserAvatarOptions = {
	name: string;
	photo: string;
	className: string;
};

export function renderUserAvatar(options: UserAvatarOptions): HTMLElement
{
	const avatar = Tag.render`
		<span class="sign-user-avatar ui-icon ui-icon-common-user">
			<i></i>
		</span>
	`;
	const placeholder = avatar.querySelector('i');
	if (!(placeholder instanceof HTMLElement))
	{
		throw new TypeError('User avatar placeholder was not rendered');
	}

	Dom.addClass(avatar, options.className);
	avatar.title = options.name;

	if (!Type.isStringFilled(options.photo))
	{
		return avatar;
	}

	const image = document.createElement('img');
	image.className = 'sign-user-avatar__image';
	image.alt = '';
	Event.bind(image, 'load', () => {
		Dom.style(image, 'display', 'block');
		Dom.style(placeholder, 'display', 'none');
	});
	Event.bind(image, 'error', () => {
		Dom.style(image, 'display', 'none');
		Dom.style(placeholder, 'display', '');
	});
	image.src = options.photo;
	Dom.append(image, avatar);

	return avatar;
}
