import { Dom, Type } from 'main.core';

export function createSVG(elementName, config)
{
	const element = document.createElementNS('http://www.w3.org/2000/svg', elementName);

	if (Type.isObject(config.attrNS))
	{
		Object.entries(config.attrNS).forEach(([key, value]) => {
			element.setAttributeNS(null, key, String(value));
		});
	}

	Dom.adjust(element, config);

	return element;
}
