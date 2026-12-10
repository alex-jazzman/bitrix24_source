type LegacyValue = any;

type DataCodec = {
	escapeHtml: (html: LegacyValue) => string;
	escapeText: (text: LegacyValue) => string;
	escapeAttributeValue: (value: LegacyValue) => string;
	setTextContent: (element: LegacyValue, text: LegacyValue, classForTextNode?: LegacyValue) => void;
	encodeDataValue: (value: LegacyValue) => string;
	decodeDataValue: (value: LegacyValue) => LegacyValue;
	data: (element: LegacyValue, name?: LegacyValue, value?: LegacyValue) => LegacyValue;
	attr: (element: LegacyValue, attrs: LegacyValue, value?: LegacyValue) => LegacyValue;
};

export const dataCodec = {} as DataCodec;

// Preserve legacy coercion, lookup order and function scope.
/* eslint-disable no-implicit-coercion, prefer-template */
dataCodec.escapeHtml = function(html: LegacyValue)
{
	return (BX as LegacyValue).util.htmlspecialchars(
		(BX as LegacyValue).util.htmlspecialcharsback('' + html),
	);
};

/* eslint-enable no-implicit-coercion, prefer-template */
// Preserve legacy coercion, lookup order and function scope.
/* eslint-disable @bitrix24/bitrix24-rules/no-typeof, no-implicit-coercion, no-var, prefer-template */
dataCodec.escapeText = function(text: LegacyValue)
{
	var result = text;

	if (typeof text === 'number' || typeof text === 'boolean')
	{
		result = '' + text;
	}
	else if (!!text && typeof text === 'object')
	{
		result = JSON.stringify(text);
	}

	return BX.Landing.Utils.escapeHtml(result);
};

/* eslint-enable @bitrix24/bitrix24-rules/no-typeof, no-implicit-coercion, no-var, prefer-template */
// Preserve legacy coercion, lookup order and function scope.
/* eslint-disable no-implicit-coercion, no-param-reassign, prefer-template */
dataCodec.escapeAttributeValue = function(value: LegacyValue)
{
	if (BX.Landing.Utils.isPlainObject(value) || BX.Landing.Utils.isArray(value))
	{
		value = JSON.stringify(value);
	}

	return (BX as LegacyValue).util.jsencode('' + value);
};

/* eslint-enable no-implicit-coercion, no-param-reassign, prefer-template */
// Preserve legacy coercion, lookup order and function scope.
/* eslint-disable @bitrix24/bitrix24-rules/no-typeof, block-scoped-var, no-param-reassign, no-var */
dataCodec.setTextContent = function(element: LegacyValue, text: LegacyValue, classForTextNode: LegacyValue = '')
{
	var addClass = BX.Landing.Utils.addClass;
	if (typeof text === 'string')
	{
		var firstNode = element.firstChild;
		var textNode: LegacyValue = document.createElement('div');

		if (firstNode
			&& firstNode === element.lastChild
			&& firstNode.nodeType === Node.TEXT_NODE)
		{
			firstNode.nodeValue = text;
			if (classForTextNode.length > 0)
			{
				addClass(textNode, classForTextNode);
				textNode.textContent = element.innerText;
				element.innerText = '';
				(BX as LegacyValue).Dom.append(textNode, element);
			}

			return;
		}
	}

	element.textContent = text;
	if (classForTextNode.length > 0)
	{
		addClass(textNode, classForTextNode);
		textNode.textContent = element.innerText;
		element.innerText = '';
		(BX as LegacyValue).Dom.append(textNode, element);
	}
};

/* eslint-enable @bitrix24/bitrix24-rules/no-typeof, block-scoped-var, no-param-reassign, no-var */
// Preserve legacy coercion, lookup order and function scope.
/* eslint-disable no-implicit-coercion, no-lonely-if, no-param-reassign, prefer-template */
dataCodec.encodeDataValue = function(value: LegacyValue)
{
	if (BX.Landing.Utils.isPlainObject(value) || BX.Landing.Utils.isArray(value))
	{
		value = JSON.stringify(value);
	}
	else
	{
		if (BX.Landing.Utils.isString(value))
		{
			value = BX.Landing.Utils.escapeHtml(value);
		}
	}

	return '' + value;
};

/* eslint-enable no-implicit-coercion, no-lonely-if, no-param-reassign, prefer-template */
// Preserve legacy coercion, lookup order and function scope.
/* eslint-disable no-var, unicorn/prefer-optional-catch-binding */
dataCodec.decodeDataValue = function(value: LegacyValue)
{
	var result = value;

	try
	{
		result = JSON.parse(value);
	}
	catch (e)
	{
		result = value;
	}

	if (BX.Landing.Utils.isString(result))
	{
		result = (BX as LegacyValue).util.htmlspecialcharsback(result);
	}

	return result;
};

/* eslint-enable no-var, unicorn/prefer-optional-catch-binding */
// Preserve legacy coercion, lookup order and function scope.
/* eslint-disable
	consistent-return,
	no-param-reassign,
	no-var,
	prefer-arrow-callback,
	prefer-regex-literals,
	prefer-template,
	unicorn/no-negated-condition
*/
dataCodec.data = function(element: LegacyValue, name: LegacyValue, value: LegacyValue)
{
	var decodeDataValue = BX.Landing.Utils.decodeDataValue;
	var encodeDataValue = BX.Landing.Utils.encodeDataValue;
	var isPlainObject = BX.Landing.Utils.isPlainObject;
	var isString = BX.Landing.Utils.isString;
	var dataRegExp = new RegExp('^data-');

	if (!element)
	{
		throw new TypeError('Element is required');
	}

	// Get all data attributes if name not set
	if (!name)
	{
		var result: Record<string, LegacyValue> = {};

		[].forEach.call(element.attributes, function(attr: LegacyValue) {
			if (dataRegExp.test(attr.name))
			{
				result[attr.name] = decodeDataValue(attr.value);
			}
		});

		return result;
	}

	if (isString(name))
	{
		name = !dataRegExp.test(name) ? 'data-' + name : name;

		// Get single value
		if (value === undefined)
		{
			return decodeDataValue(element.getAttribute(name));
		}

		// Remove attribute
		if (value === null)
		{
			return element.removeAttribute(name);
		}

		// Sets single value
		return element.setAttribute(name, encodeDataValue(value));
	}

	if (isPlainObject(name))
	{
		// Sets attributes values from object
		Object.keys(name).forEach(function(attr: LegacyValue) {
			BX.Landing.Utils.data(element, attr, name[attr]);
		});
	}
};

/* eslint-enable
	consistent-return,
	no-param-reassign,
	no-var,
	prefer-arrow-callback,
	prefer-regex-literals,
	prefer-template,
	unicorn/no-negated-condition
*/
// Preserve legacy coercion, lookup order and function scope.
/* eslint-disable @bitrix24/bitrix24-rules/no-typeof, consistent-return, prefer-arrow-callback */
dataCodec.attr = function(element: LegacyValue, attrs: LegacyValue, value: LegacyValue)
{
	if (BX.Landing.Utils.isString(attrs))
	{
		if (typeof value === 'undefined')
		{
			return element.getAttribute(attrs);
		}

		element.setAttribute(attrs, BX.Landing.Utils.encodeDataValue(value));
	}

	if (BX.Landing.Utils.isPlainObject(attrs))
	{
		Object.keys(attrs).forEach(function(key: string) {
			if (attrs[key] === null)
			{
				element.removeAttribute(key);
			}
			else
			{
				element.setAttribute(key, BX.Landing.Utils.encodeDataValue(attrs[key]));
			}
		});
	}
};

/* eslint-enable @bitrix24/bitrix24-rules/no-typeof, consistent-return, prefer-arrow-callback */
