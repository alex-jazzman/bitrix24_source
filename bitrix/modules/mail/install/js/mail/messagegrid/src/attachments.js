import { Text, Type } from 'main.core';

// mirrors Bitrix\Mail\Internal\Service\Attachment\FileIcon::FALLBACK for an answer without an icon
const FALLBACK_ICON = 'empty';
const VIEWER_ATTRIBUTE_PREFIX = 'data-';

export function buildAttachmentMenuItems(attachments)
{
	if (!Array.isArray(attachments))
	{
		return [];
	}

	return attachments.map((attachment) => {
		const url = attachment && attachment.url ? attachment.url : null;

		return {
			name: attachment && attachment.name ? String(attachment.name) : '',
			size: attachment && attachment.size ? String(attachment.size) : '',
			url,
			viewerAttrs: attachment && attachment.viewerAttrs && typeof attachment.viewerAttrs === 'object'
				? attachment.viewerAttrs
				: null,
			// the server resolves the file icon so the row and this window name the type the same way
			icon: attachment && attachment.icon ? String(attachment.icon) : FALLBACK_ICON,
			downloadable: url !== null,
		};
	});
}

/**
 * The server encodes the viewer attributes for markup, while an attribute set from a script keeps its
 * value as is: decoded here, a file named with & or " keeps its name in the title of the viewer.
 */
export function prepareViewerAttributes(attrs)
{
	const prepared = {};
	if (!Type.isObjectLike(attrs))
	{
		return prepared;
	}

	Object.entries(attrs).forEach(([name, value]) => {
		if (!name.startsWith(VIEWER_ATTRIBUTE_PREFIX))
		{
			return;
		}

		if (Type.isNil(value))
		{
			prepared[name] = '';

			return;
		}

		if (Type.isString(value) || Type.isNumber(value) || Type.isBoolean(value))
		{
			prepared[name] = Text.decode(String(value));
		}
	});

	return prepared;
}
