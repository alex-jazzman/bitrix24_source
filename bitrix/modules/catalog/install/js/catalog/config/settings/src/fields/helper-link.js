import { Event, Text } from 'main.core';

const ATTRIBUTE = 'data-catalog-settings-helper';
const boundDocuments: WeakSet<Document> = new WeakSet();

/**
 * The opening tag of a link to a helpdesk article. A link without href gets no focus, so the link
 * keeps href="#" and the delegated handler of bindHelperLinks() opens the article instead.
 * An explicit tabindex also includes the link in WebKit's default Tab navigation.
 * The markup is a string because it goes into texts that ui components render themselves.
 */
export function helperLinkOpenTag(redirect: string, className: string = 'ui-section__link'): string
{
	return `<a href="#" tabindex="0" class="${className} catalog-store-a11y-focusable" `
		+ `${ATTRIBUTE}="${Text.encode(redirect)}">`;
}

export function helperLink(redirect: string, text: string, className: string = 'ui-section__link'): string
{
	return `${helperLinkOpenTag(redirect, className)}${text}</a>`;
}

/**
 * Opens the helpdesk for every helper link of the document, wherever it is rendered: hints and
 * alerts of the page, and the warnings added later.
 */
export function bindHelperLinks(targetDocument: Document): void
{
	if (!targetDocument || boundDocuments.has(targetDocument))
	{
		return;
	}
	boundDocuments.add(targetDocument);

	Event.bind(targetDocument, 'click', (event: MouseEvent) => {
		const link = event.target instanceof Element ? event.target.closest(`a[${ATTRIBUTE}]`) : null;
		if (!link)
		{
			return;
		}

		event.preventDefault();
		top.BX?.Helper?.show(link.getAttribute(ATTRIBUTE));
	});
}
