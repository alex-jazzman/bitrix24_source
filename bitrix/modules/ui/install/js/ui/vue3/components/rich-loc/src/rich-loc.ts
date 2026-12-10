import { Type } from 'main.core';
import { h, type FunctionalComponent, type Slots, type VNodeArrayChildren } from 'ui.vue3';

import { getSlotName, getTemplateItems, unfoldTemplate } from './lib';
import { type TemplateItem } from './types';

function makeRichLocChildren(
	text: string,
	templateItems: TemplateItem[],
	context: { slots: Slots },
): VNodeArrayChildren
{
	const children: VNodeArrayChildren = [];
	let index = 0;
	for (const item of templateItems)
	{
		if (item.index > index)
		{
			children.push(text.slice(index, item.index));
			index = item.index;
		}

		if (item.index === index)
		{
			const placeholder = item.placeholder;
			const slotName = getSlotName(placeholder);
			if (Type.isFunction(context.slots[slotName]))
			{
				children.push(context.slots[slotName]({
					text: unfoldTemplate(item.template, placeholder),
				}));
			}

			index += item.template.length;
		}
	}

	if (index < text.length)
	{
		children.push(text.slice(index));
	}

	return children;
}

const RichLoc: FunctionalComponent<RichLocProps> = (props, context) => {
	const templateItems: TemplateItem[] = getTemplateItems(props.text, props.placeholder);
	const children = makeRichLocChildren(props.text, templateItems, context);

	// Vue falls attrs through to the root itself: RichLoc declares props.
	return h(props.tag || 'div', null, children);
};

type RichLocProps = {
	text: string;
	placeholder: string | string[];
	tag?: string | null;
};

const richLocProps: Array<keyof RichLocProps> = ['text', 'placeholder', 'tag'];

RichLoc.props = richLocProps;

export { RichLoc };
export type { RichLocProps };
