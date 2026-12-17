import { Dom, Event, Loc, Text, Type } from 'main.core';
import { Menu } from 'main.popup';

const CHANNEL_PHONE = 'phone';
const CHANNEL_EMAIL = 'email';
const CHANNEL_IM = 'im';
const CHANNEL_WEB = 'web';

const CLIENT_TYPES = {
	contact: 'CRM_CONTACT',
	company: 'CRM_COMPANY',
};

const CHANNEL_HREF_PREFIXES = {
	[CHANNEL_PHONE]: 'tel:',
	[CHANNEL_EMAIL]: 'mailto:',
};

/**
 * @typedef {{value: string, title: string, href?: string}} KanbanRelatedFieldValue
 * @typedef {{
 *     owner: 'contact'|'company'|'parent',
 *     ownerEntityTypeId: number,
 *     ownerId: number,
 *     ownerTitle: string,
 *     fieldTitle: string,
 *     label: string,
 *     channel: 'phone'|'email'|'im'|'web'|null,
 *     values: KanbanRelatedFieldValue[],
 * }} KanbanRelatedFieldData
 */

/**
 * Draws the values of a related field of a kanban card: the first value and "more N" with a menu of the rest.
 * Values are plain text and are never put into markup.
 *
 * @param {KanbanRelatedFieldData} related
 * @param {Function} onChannelClick
 * @returns {HTMLElement}
 */
export function renderRelatedValues(related, onChannelClick)
{
	const values = Type.isArray(related?.values) ? related.values : [];
	const container = Dom.create('div', {
		props: {
			className: 'crm-kanban-item-fields-item-value --related',
		},
	});

	if (values.length === 0)
	{
		return container;
	}

	Dom.append(renderValue(related, values[0], onChannelClick), container);

	const restValues = values.slice(1);
	if (restValues.length > 0)
	{
		Dom.append(renderMoreButton(related, restValues, onChannelClick), container);
	}

	return container;
}

function renderValue(related, item, onChannelClick)
{
	const value = String(item.value ?? '');
	const className = 'crm-kanban-item-fields-item-related-value';

	const itemHref = getItemHref(related, item, value);
	if (related.channel === CHANNEL_WEB || itemHref !== null)
	{
		const href = itemHref;
		if (href === null)
		{
			return createText(value, className);
		}

		return Dom.create('a', {
			props: {
				className: `${className} --link`,
				title: value,
			},
			attrs: {
				href,
				target: '_blank',
				rel: 'noopener noreferrer',
			},
			text: value,
		});
	}

	const channelItem = getChannelItem(related, item);
	if (channelItem === null)
	{
		return createText(value, className);
	}

	const hrefPrefix = CHANNEL_HREF_PREFIXES[channelItem.type] ?? null;
	const element = hrefPrefix === null
		? Dom.create('button', {
			props: {
				className: `${className} --link --button`,
				title: value,
			},
			attrs: {
				type: 'button',
			},
			text: value,
		})
		: Dom.create('a', {
			props: {
				className: `${className} --link`,
				title: value,
			},
			attrs: {
				href: `${hrefPrefix}${value}`,
			},
			text: value,
		})
	;

	Event.bind(element, 'click', (event) => {
		event.preventDefault();
		event.stopPropagation();

		onChannelClick(channelItem);
	});

	return element;
}

function renderMoreButton(related, restValues, onChannelClick)
{
	const button = Dom.create('button', {
		props: {
			className: 'crm-kanban-item-fields-item-related-more',
		},
		attrs: {
			type: 'button',
			'aria-haspopup': 'menu',
			'aria-expanded': 'false',
		},
		text: Loc.getMessage('CRM_KANBAN_ITEM_RELATED_FIELD_MORE', {
			'#COUNT#': restValues.length,
		}),
	});

	Event.bind(button, 'click', (event) => {
		event.preventDefault();
		event.stopPropagation();

		showRestMenu(related, restValues, onChannelClick, button);
	});

	return button;
}

function showRestMenu(related, restValues, onChannelClick, bindElement)
{
	const menu = new Menu({
		id: `crm-kanban-related-values-${Text.getRandom()}`,
		bindElement,
		items: restValues.map((item) => getMenuItem(related, item, onChannelClick)),
		autoHide: true,
		closeByEsc: true,
		// Keeps the keyboard inside the menu and returns the focus to "more N" on close.
		focusTrap: {
			initialFocus: 'container',
		},
		angle: true,
		offsetLeft: 20,
		zIndex: 1200,
		events: {
			onPopupClose: () => {
				bindElement.setAttribute('aria-expanded', 'false');
				menu.destroy();
			},
		},
	});

	bindElement.setAttribute('aria-expanded', 'true');
	menu.show();

	return menu;
}

function getMenuItem(related, item, onChannelClick)
{
	const value = String(item.value ?? '');
	const title = String(item.title ?? '');
	const text = (title !== '' && title !== value) ? `${value} (${title})` : value;

	const webHref = getItemHref(related, item, value);
	if (webHref !== null)
	{
		return {
			text,
			onclick: (event, menuItem) => {
				window.open(webHref, '_blank', 'noopener,noreferrer');
				menuItem.getMenuWindow()?.close();
			},
		};
	}

	const channelItem = getChannelItem(related, item);
	if (channelItem === null)
	{
		return { text };
	}

	return {
		text,
		onclick: (event, menuItem) => {
			onChannelClick(channelItem);
			menuItem.getMenuWindow()?.close();
		},
	};
}

/**
 * @returns {{value: string, type: string, clientType: string, clientId: number}|null}
 */
function getChannelItem(related, item)
{
	const value = String(item.value ?? '');
	const type = related.channel;
	const clientType = CLIENT_TYPES[related.owner] ?? null;
	if (
		clientType === null
		|| ![CHANNEL_PHONE, CHANNEL_EMAIL, CHANNEL_IM].includes(type)
		|| value === ''
		|| (type === CHANNEL_IM && !isInternalMessenger(item, value))
	)
	{
		return null;
	}

	return {
		value,
		type,
		clientType,
		clientId: Text.toInteger(related.ownerId),
	};
}

function isInternalMessenger(item, value)
{
	return value.startsWith('imol|') || ['BITRIX24', 'OPENLINE', 'IMOL'].includes(item.valueType);
}

function getItemHref(related, item, value)
{
	if (related.channel === CHANNEL_WEB)
	{
		return getItemWebHref(item, value);
	}

	if (related.channel === CHANNEL_IM && !isInternalMessenger(item, value))
	{
		return /^(https?:\/\/|skype:|viber:\/\/)\S+$/i.test(item.href ?? '') ? item.href : null;
	}

	return null;
}

function createText(value, className)
{
	return Dom.create('span', {
		props: {
			className,
			title: value,
		},
		text: value,
	});
}

/**
 * The server leads a site by the template of its subtype (VK, Facebook and so on); a value of a former response
 * has no href.
 *
 * @returns {string|null}
 */
function getItemWebHref(item, value)
{
	const href = Type.isStringFilled(item.href) ? item.href : '';
	if (/^https?:\/\/\S+$/i.test(href))
	{
		return href;
	}

	return getWebHref(value);
}

/**
 * A site is usually typed without a scheme, so such a value leads to https:// like in CCrmFieldMulti.
 * Any other scheme (javascript:, data:, ftp: and so on) is not a link.
 *
 * @returns {string|null}
 */
function getWebHref(value)
{
	if (/^https?:\/\/\S+$/i.test(value))
	{
		return value;
	}

	// A host with an optional port and path; a colon not followed by a port means a scheme.
	// "@" and "\" in the host lead to another host: bank.com@evil.com, \\evil.com.
	if (/^[^\s#/:?@\\]+(:\d+)?([#/?]\S*)?$/.test(value))
	{
		return `https://${value}`;
	}

	return null;
}
