type LegacyValue = any;

type DomPrimitives = {
	isValidElementId: (id: LegacyValue) => boolean;
	appendHTML: (element: LegacyValue, html: LegacyValue) => void;
	getCSSSelector: (element: LegacyValue) => string;
	htmlToElement: (html: LegacyValue) => Element | null;
	htmlToFragment: (html: LegacyValue) => DocumentFragment;
	insert: (container: LegacyValue, element: LegacyValue, position: LegacyValue) => void;
	HTMLToElement: (html: LegacyValue) => Element | null;
	insertBefore: (element: LegacyValue, targetElement: LegacyValue) => void;
	removePanels: (element: LegacyValue) => LegacyValue;
};

export const domPrimitives = {} as DomPrimitives;

domPrimitives.isValidElementId = function(id: LegacyValue)
{
	// Preserve per-call RegExp construction.
	// eslint-disable-next-line prefer-regex-literals
	const re = new RegExp('^[A-Za-z]+[\\w\\-\\:\\.]*$');

	return re.test(id);
};

domPrimitives.appendHTML = function(element: LegacyValue, html: LegacyValue)
{
	// Preserve the legacy read, coercion and write sequence.
	// eslint-disable-next-line no-param-reassign, operator-assignment
	element.innerHTML = element.innerHTML + html;
};

// Preserve raw ID coercion and the function-scoped sibling traversal.
/* eslint-disable
	block-scoped-var,
	no-empty,
	no-param-reassign,
	no-var,
	prefer-template,
	unicorn/empty-brace-spaces
*/
domPrimitives.getCSSSelector = function(element: LegacyValue)
{
	var names: string[] = [];

	while (element.parentNode)
	{
		if (element.id)
		{
			names.unshift('#' + element.id);
			break;
		}
		else
		{
			if (element === element.ownerDocument.documentElement)
			{
				names.unshift(element.tagName.toLowerCase());
			}
			else
			{
				for (var c = 1, e = element; e.previousElementSibling; e = e.previousElementSibling, c++)
				{
				}
				names.unshift(element.tagName.toLowerCase() + ':nth-child(' + c + ')');
			}

			element = element.parentNode;
		}
	}

	return names.join(' > ');
};
/* eslint-enable
	block-scoped-var,
	no-empty,
	no-param-reassign,
	no-var,
	prefer-template,
	unicorn/empty-brace-spaces
*/

domPrimitives.htmlToElement = function(html: LegacyValue)
{
	return (BX as LegacyValue).create('div', { html }).firstElementChild;
};

domPrimitives.htmlToFragment = function(html: LegacyValue)
{
	const tmpElement = (BX as LegacyValue).create('div', { html });
	const fragment = document.createDocumentFragment();

	// Preserve the element snapshot and native fragment insertion.
	// eslint-disable-next-line prefer-arrow-callback
	[].slice.call(tmpElement.children).forEach(function(element: Element) {
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods
		fragment.appendChild(element);
	});

	return fragment;
};

domPrimitives.insert = function(container: LegacyValue, element: LegacyValue, position: LegacyValue)
{
	if (position === 0)
	{
		(BX as LegacyValue).prepend(element, container);
	}
	else if (position > 0 && position <= container.children.length - 1)
	{
		// Preserve native index coercion and errors.
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods
		container.insertBefore(element, container.children[position]);
	}
	else
	{
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods
		container.appendChild(element);
	}
};

domPrimitives.HTMLToElement = function(html: LegacyValue)
{
	return (BX as LegacyValue).create('div', { html }).firstElementChild;
};

domPrimitives.insertBefore = function(element: LegacyValue, targetElement: LegacyValue)
{
	// Preserve parentElement access and native errors.
	// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods
	targetElement.parentElement.insertBefore(element, targetElement);
};

domPrimitives.removePanels = function(element: LegacyValue)
{
	[].slice.call(element.querySelectorAll('.landing-ui-panel'))
		// Preserve snapshot callback semantics and per-iteration BX lookup.
		// eslint-disable-next-line prefer-arrow-callback
		.forEach(function(panel: Element) {
			(BX as LegacyValue).remove(panel);
		})
	;

	return element;
};
