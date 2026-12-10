/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.Viewer = this.BX.Disk.Viewer || {};
(function (exports, main_core) {
	'use strict';

	class MarkdownDocumentError extends Error {
		code;
		constructor(code, message = 'Markdown document is not available') {
			super(message);
			this.name = 'MarkdownDocumentError';
			this.code = code;
		}
	}

	function mapErrorCode(response) {
		const code = response?.errors?.[0]?.code;
		return main_core.Type.isStringFilled(code) ? code : null;
	}
	function mapPayload(response) {
		const data = response?.data ?? null;
		const html = data?.html;
		if (data === null || !main_core.Type.isStringFilled(html)) {
			return null;
		}
		const diagrams = data.diagrams;
		return {
			html,
			diagrams: main_core.Type.isArray(diagrams) ? diagrams.filter(source => main_core.Type.isString(source)) : []
		};
	}

	async function fetchMarkdownDocument(url) {
		let response = null;
		try {
			response = await main_core.ajax.promise({
				url,
				method: 'GET',
				dataType: 'json'
			});
		} catch (failure) {
			throw new MarkdownDocumentError(mapErrorCode(parseFailureBody(failure)));
		}
		if (response?.status === 'error') {
			throw new MarkdownDocumentError(mapErrorCode(response));
		}
		const payload = mapPayload(response);
		if (payload === null) {
			throw new MarkdownDocumentError(null, 'Empty markdown render response');
		}
		return payload;
	}
	function parseFailureBody(failure) {
		const body = failure?.xhr?.responseText;
		if (!main_core.Type.isStringFilled(body)) {
			return null;
		}
		try {
			return JSON.parse(body);
		} catch {
			return null;
		}
	}

	function getMessage(code, replacements = {}) {
		const message = main_core.Loc.getMessage(code, replacements);
		return main_core.Type.isStringFilled(message) ? message : '';
	}

	const MERMAID_PLACEHOLDER_PREFIX = '[[DISK_MERMAID_PLACEHOLDER::';
	const MERMAID_PLACEHOLDER_SUFFIX = ']]';

	function substitute(html, index, replacement) {
		const token = `${MERMAID_PLACEHOLDER_PREFIX}${index}${MERMAID_PLACEHOLDER_SUFFIX}`;
		return html.replaceAll(token, () => replacement);
	}

	const VISUALLY_HIDDEN_STYLE = 'position:absolute;width:1px;height:1px;padding:0;margin:-1px;' + 'overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0';
	async function renderDiagrams(html, diagrams, cache) {
		if (diagrams.length === 0) {
			return html;
		}
		return applyDiagramBlocks(html, await renderDiagramBlocks(diagrams, cache));
	}
	function applyDiagramBlocks(html, blocks) {
		return blocks.reduce((acc, block, index) => substitute(acc, index, block), html);
	}
	async function renderDiagramBlocks(diagrams, cache) {
		if (diagrams.length === 0) {
			return [];
		}
		const cached = source => cache?.get(source) ?? null;
		const known = diagrams.map(source => cached(source));
		if (!known.includes(null)) {
			return known;
		}
		const mermaid = await loadMermaid();
		if (mermaid === null) {
			return diagrams.map(source => cached(source) ?? errorBlock(source));
		}
		const blocks = [];
		for (const [index, source] of diagrams.entries()) {
			let block = cached(source);
			if (block === null) {
				block = errorBlock(source);
				try {
					const {
						svg
					} = await mermaid.render(`disk-md-diagram-${index}`, source);
					block = diagramBlock(svg, source, index + 1);
				} catch {
				}
				cache?.set(source, block);
			}
			blocks.push(block);
		}
		return blocks;
	}
	async function loadMermaid() {
		try {
			const {
				mermaid
			} = await main_core.Runtime.loadExtension('ui.mermaid');
			mermaid.initialize({
				startOnLoad: false,
				securityLevel: 'strict',
				theme: 'default'
			});
			return mermaid;
		} catch {
			return null;
		}
	}
	function diagramBlock(svg, source, number) {
		const name = main_core.Text.encode(diagramName(svg, number));
		const label = main_core.Text.encode(getMessage('DISK_VIEWER_MARKDOWN_DIAGRAM_SOURCE'));
		return `<div class="disk-markdown-diagram" role="img" aria-label="${name}">${svg}</div>` + `<div style="${VISUALLY_HIDDEN_STYLE}">` + `<p>${label}</p>` + `<pre>${main_core.Text.encode(source)}</pre>` + '</div>';
	}
	function diagramName(svg, number) {
		const title = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement?.querySelector(':scope > title');
		const name = (title?.textContent ?? '').trim();
		return name === '' ? getMessage('DISK_VIEWER_MARKDOWN_DIAGRAM_NAME', {
			'#NUMBER#': String(number)
		}) : name;
	}
	function errorBlock(source) {
		return `<pre class="disk-markdown-diagram--error">${main_core.Text.encode(source)}</pre>`;
	}

	async function loadMarkdownDocument(url) {
		const {
			html,
			diagrams
		} = await loadMarkdownRender(url);
		return renderDiagrams(html, diagrams);
	}
	function loadMarkdownRender(url) {
		return fetchMarkdownDocument(url);
	}

	function createMarkdownFrame(html, title) {
		const frame = main_core.Tag.render`
		<iframe
			class="disk-viewer-markdown-frame"
			sandbox="allow-popups allow-popups-to-escape-sandbox"
			referrerpolicy="no-referrer"
		></iframe>
	`;
		frame.title = main_core.Type.isStringFilled(title) ? title : getMessage('DISK_VIEWER_MARKDOWN_FRAME_TITLE');
		frame.srcdoc = html;
		return frame;
	}

	exports.MarkdownDocumentError = MarkdownDocumentError;
	exports.applyDiagramBlocks = applyDiagramBlocks;
	exports.createMarkdownFrame = createMarkdownFrame;
	exports.loadMarkdownDocument = loadMarkdownDocument;
	exports.loadMarkdownRender = loadMarkdownRender;
	exports.renderDiagramBlocks = renderDiagramBlocks;
	exports.renderDiagrams = renderDiagrams;

})(this.BX.Disk.Viewer.MarkdownDocument = this.BX.Disk.Viewer.MarkdownDocument || {}, BX);
//# sourceMappingURL=markdown-document.bundle.js.map
