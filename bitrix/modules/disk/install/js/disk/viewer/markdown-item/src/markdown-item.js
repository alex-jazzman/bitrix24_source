import { Dom, Tag } from 'main.core';
import { createMarkdownFrame, loadMarkdownDocument, renderDiagrams } from 'disk.viewer.markdown-document';

/**
 * Markdown viewer item: shows server-sanitized HTML in a sandboxed iframe.
 * Used only when a formatted-render url is available; otherwise the file is
 * served by the generic viewer (see Disk\Ui\FileAttributes).
 *
 * Follows the standard viewer flow: loadData() fetches the rendered html through
 * the engine action, so a failure rejects into the controller's processError
 * (standard error block + download fallback). The request, the Mermaid rendering and
 * the sandboxed frame are shared with the Markdown page (disk.viewer.markdown-document).
 */

export default class MarkdownItem extends BX.UI.Viewer.Item
{
	constructor(options)
	{
		const itemOptions = options || {};
		super(itemOptions);

		this.markdownUrl = itemOptions.markdownUrl || null;
		this.html = null;
	}

	setPropertiesByNode(node)
	{
		super.setPropertiesByNode(node);

		this.markdownUrl = node.dataset.markdownUrl || null;
	}

	listContainerModifiers()
	{
		return [
			'ui-viewer-document',
			'ui-viewer-document-markdown',
		];
	}

	loadData()
	{
		const promise = new BX.Promise();

		if (!this.markdownUrl)
		{
			promise.reject({ item: this, type: 'error' });

			return promise;
		}

		this.fetchAndRender()
			.then((html) => {
				this.html = html;
				promise.fulfill(this);
			})
			.catch(() => {
				promise.reject({ item: this, type: 'error' });
			});

		return promise;
	}

	// Rejects only when the document can't be fetched; diagram failures degrade in renderDiagrams().
	fetchAndRender()
	{
		return loadMarkdownDocument(this.markdownUrl);
	}

	renderDiagrams(html, diagrams)
	{
		return renderDiagrams(html, diagrams);
	}

	render()
	{
		this.contentNode = Tag.render`<div class="ui-viewer-item-document-content --markdown"></div>`;

		if (this.html)
		{
			Dom.append(this.renderFormatted(), this.contentNode);
		}

		return this.contentNode;
	}

	renderFormatted()
	{
		return createMarkdownFrame(this.html, this.getTitle());
	}
}
