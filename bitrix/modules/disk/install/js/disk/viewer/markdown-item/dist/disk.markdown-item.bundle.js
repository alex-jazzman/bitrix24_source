/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
(function (exports, main_core, disk_viewer_markdownDocument) {
	'use strict';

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

	class MarkdownItem extends BX.UI.Viewer.Item {
		constructor(options) {
			const itemOptions = options || {};
			super(itemOptions);
			this.markdownUrl = itemOptions.markdownUrl || null;
			this.html = null;
		}
		setPropertiesByNode(node) {
			super.setPropertiesByNode(node);
			this.markdownUrl = node.dataset.markdownUrl || null;
		}
		listContainerModifiers() {
			return ['ui-viewer-document', 'ui-viewer-document-markdown'];
		}
		loadData() {
			const promise = new BX.Promise();
			if (!this.markdownUrl) {
				promise.reject({
					item: this,
					type: 'error'
				});
				return promise;
			}
			this.fetchAndRender().then(html => {
				this.html = html;
				promise.fulfill(this);
			}).catch(() => {
				promise.reject({
					item: this,
					type: 'error'
				});
			});
			return promise;
		}

		// Rejects only when the document can't be fetched; diagram failures degrade in renderDiagrams().
		fetchAndRender() {
			return disk_viewer_markdownDocument.loadMarkdownDocument(this.markdownUrl);
		}
		renderDiagrams(html, diagrams) {
			return disk_viewer_markdownDocument.renderDiagrams(html, diagrams);
		}
		render() {
			this.contentNode = main_core.Tag.render`<div class="ui-viewer-item-document-content --markdown"></div>`;
			if (this.html) {
				main_core.Dom.append(this.renderFormatted(), this.contentNode);
			}
			return this.contentNode;
		}
		renderFormatted() {
			return disk_viewer_markdownDocument.createMarkdownFrame(this.html, this.getTitle());
		}
	}

	exports.MarkdownItem = MarkdownItem;

})(this.BX.Disk.Viewer = this.BX.Disk.Viewer || {}, BX, BX.Disk.Viewer.MarkdownDocument);
//# sourceMappingURL=disk.markdown-item.bundle.js.map
