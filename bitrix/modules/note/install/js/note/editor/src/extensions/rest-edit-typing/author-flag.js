import { Dom, Tag, Type } from 'main.core';
import { avatarInitialTextColor } from 'note.ui.avatar-stack';
import 'note.ui.ai-chat-avatar';
import { normalizeUserColor } from '../../utils/normalize';

export type AuthorFlagOptions = {
	name: string,
	avatar: ?string,
	color: string,
	variant: 'user' | 'bitrixgpt',
};

// Only an image of the web: a relative address or an http(s) one, of any host - avatars live in cloud storages.
function imageUrl(avatar: ?string): ?string
{
	if (!Type.isStringFilled(avatar))
	{
		return null;
	}

	try
	{
		const url = new URL(avatar, window.location.href);

		return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
	}
	catch
	{
		return null;
	}
}

function renderAvatar({ name, avatar, color, variant }: AuthorFlagOptions): HTMLElement
{
	if (variant === 'bitrixgpt')
	{
		return Tag.render`
			<span class="note-author-flag__avatar aiassistant-marta__avatar-wrapper">
				<span class="aiassistant-marta__avatar"></span>
			</span>
		`;
	}

	const element = Tag.render`<span class="note-author-flag__avatar"></span>`;
	const src = imageUrl(avatar);
	if (src)
	{
		const image = Tag.render`<img class="note-author-flag__image" alt="" draggable="false">`;
		image.src = src;
		Dom.append(image, element);

		return element;
	}

	const background = normalizeUserColor(color);
	const initial = String(name ?? '').trim().charAt(0).toUpperCase() || '?';
	Dom.addClass(element, 'note-author-flag__avatar--initial');
	Dom.style(element, 'background-color', background);
	Dom.style(element, 'color', avatarInitialTextColor(background));
	element.textContent = initial;

	return element;
}

/**
 * The author's flag: avatar (photo, or the initial on the identity color) and name. One look for the
 * caret of a co-author and for the author of a REST edit; BitrixGPT shows its own icon instead of the
 * avatar, the name is still the user's. It is drawn over the text of the article, not a part of it.
 */
export function createAuthorFlag(options: AuthorFlagOptions): HTMLElement
{
	const color = normalizeUserColor(options.color);
	const flag = Tag.render`
		<span class="note-author-flag" aria-hidden="true">
			${renderAvatar(options)}
			<span class="note-author-flag__name">${Tag.safe`${String(options.name ?? '')}`}</span>
		</span>
	`;
	Dom.style(flag, '--note-author-flag-color', color);
	if (options.variant === 'bitrixgpt')
	{
		Dom.addClass(flag, '--bitrixgpt');
	}

	return flag;
}
