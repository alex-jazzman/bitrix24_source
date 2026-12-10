import { createTypographyElement } from './utils';

import { type DisplayTitleOptions } from './types';

export class Headline
{
	static #render(text: string, options: DisplayTitleOptions): HTMLElement
	{
		const tag = options.tag || 'div';
		const size = options.size ?? 'md';

		return createTypographyElement(tag, text, 'ui-headline', size, options);
	}

	static render(text: string, options: DisplayTitleOptions = {}): HTMLElement
	{
		return Headline.#render(text, options);
	}
}
