import { ajax, Type } from 'main.core';

export type EmbedLayout = { html: string, origin: string };

export function loadEmbedLayout(view: string, initialPrompt?: string): Promise<EmbedLayout>
{
	const data: { view: string, initialPrompt?: string } = { view };
	if (Type.isStringFilled(initialPrompt) && initialPrompt.trim() !== '')
	{
		data.initialPrompt = initialPrompt;
	}

	return Promise.resolve(ajax.runAction('vibecodeconnector.Embed.openLayout', { data }))
		.then((response) => {
			const html = response?.data?.html;
			if (!Type.isStringFilled(html))
			{
				throw new Error('Embed layout is empty');
			}

			const origin = response?.data?.origin;

			return { html, origin: Type.isStringFilled(origin) ? origin : '' };
		});
}
