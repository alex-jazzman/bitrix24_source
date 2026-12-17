import { Dom, Type } from 'main.core';

export function removeElement(el: any): void
{
	if (Type.isDomNode(el))
	{
		Dom.remove(el);
	}
}
