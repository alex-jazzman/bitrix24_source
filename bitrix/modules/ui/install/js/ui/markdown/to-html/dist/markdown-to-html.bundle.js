/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
this.BX.UI.Markdown = this.BX.UI.Markdown || {};
(function (exports, main_core, ui_markdown_parser, ui_markdown_toBbcode, ui_bbcode_formatter_htmlFormatter) {
	'use strict';

	const renderTags = ['p', 'b', 'i', 's', 'u', 'url', 'img', 'quote', 'code', 'icode', 'spoiler', 'list', '*', 'table', 'tr', 'th', 'td', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr'];

	const defaultRenderLimits = {
		maxSourceLength: 100_000,
		maxNodes: 10000,
		maxDepth: 64,
		maxOutputNodes: 10000
	};

	function settings(options) {
		if (!main_core.Type.isPlainObject(options)) {
			throw new TypeError('Expected render options');
		}
		const lossPolicy = main_core.Type.isUndefined(options.lossPolicy) ? 'simplify' : options.lossPolicy;
		if (!main_core.Type.isString(lossPolicy)) {
			throw new TypeError('Expected a loss policy string');
		}
		if (lossPolicy !== 'simplify' && lossPolicy !== 'reject') {
			throw new RangeError('Unknown loss policy');
		}
		const diagrams = main_core.Type.isUndefined(options.diagrams) ? true : options.diagrams;
		if (!main_core.Type.isBoolean(diagrams)) {
			throw new TypeError('Expected a diagrams boolean');
		}
		return {
			limits: ui_markdown_parser.mergeLimits(defaultRenderLimits, options.limits),
			lossPolicy,
			diagrams
		};
	}
	function parserOptions(limits) {
		return {
			limits: {
				maxSourceLength: limits.maxSourceLength,
				maxNodes: limits.maxNodes,
				maxDepth: limits.maxDepth
			},
			relaxedOrderedNesting: true
		};
	}
	function converterOptions(renderSettings) {
		const {
			limits,
			lossPolicy
		} = renderSettings;
		return {
			lossPolicy,
			limits: {
				maxSourceLength: limits.maxSourceLength,
				maxMarkdownNodes: limits.maxNodes,
				maxDepth: limits.maxDepth,
				maxBBCodeNodes: limits.maxOutputNodes
			}
		};
	}

	const parserLimitCodes = new Set(['source-length', 'node-count', 'depth']);
	function refused(status, code) {
		return {
			kind: 'refused',
			result: {
				status,
				fragment: null,
				lossy: false,
				diagnostics: [{
					code,
					range: null,
					nodeName: null,
					count: 1
				}]
			}
		};
	}
	function limitCode(diagnostics) {
		const code = main_core.Type.isArray(diagnostics) && main_core.Type.isPlainObject(diagnostics[0]) ? diagnostics[0].code : null;
		return parserLimitCodes.has(code) ? code : null;
	}
	function readSource(source, parser) {
		if (source === '' || main_core.Type.isPlainObject(source) && source.status === 'ok' && source.source === '') {
			return {
				kind: 'empty'
			};
		}
		const parsed = main_core.Type.isString(source) ? parser.parse(source) : source;
		if (!main_core.Type.isPlainObject(parsed) || !main_core.Type.isString(parsed.source)) {
			return refused('invalid-source', 'invalid-source');
		}
		if (parsed.status === 'ok') {
			return {
				kind: 'parsed',
				parsed: parsed
			};
		}
		const code = parsed.status === 'limit-exceeded' ? limitCode(parsed.diagnostics) : null;
		return code === null ? refused('invalid-source', 'invalid-source') : refused('limit-exceeded', code);
	}

	function copyDiagnostics(list) {
		return list.map(entry => {
			const {
				code,
				range,
				nodeName,
				count
			} = entry;
			if (code === 'missing-tags' || code === 'invalid-context') {
				throw new Error(`Markdown to HTML integration defect: ${code}`);
			}
			return {
				code,
				range: range === null ? null : {
					start: range.start,
					end: range.end
				},
				nodeName: nodeName,
				count
			};
		});
	}

	const DIAGRAM_LANGUAGE = 'mermaid';
	function trackDiagrams(formatter) {
		let slots = [];
		const codeFormatter = findCodeFormatter(formatter);
		if (codeFormatter === null) {
			return () => [];
		}
		const runAfter = codeFormatter.runAfter.bind(codeFormatter);
		codeFormatter.runAfter = options => {
			const element = runAfter(options);
			const language = String(options.node.getValue() ?? '').toLowerCase();
			if (language === DIAGRAM_LANGUAGE && element instanceof HTMLElement) {
				slots.push({
					element,
					source: options.node.getTextContent()
				});
			}
			return element;
		};
		return () => {
			const taken = slots;
			slots = [];
			return taken;
		};
	}
	function findCodeFormatter(formatter) {
		const codeFormatter = formatter.getNodeFormatters().get('code');
		return main_core.Type.isFunction(codeFormatter?.runAfter) ? codeFormatter : null;
	}

	const DIAGRAM_TYPES = Object.freeze(['flowchart', 'flowchart-v2', 'sequence', 'class', 'classDiagram', 'state', 'stateDiagram', 'er', 'gantt', 'pie']);
	const DRAWN_TYPE = /(?:^|%%)\s*(?:graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie)/m;
	const MAX_DIAGRAM_SOURCE_LENGTH = 20000;
	const DRAW_TIMEOUT = 10000;
	const DRAW_WAIT = 2 * DRAW_TIMEOUT;
	const BUSY = Symbol('busy');
	const SHAPE_DATA = /@\s*\{/;
	const IMAGE = /\bimg\b/i;
	const ESCAPE = /\\/;
	const CSS_FETCH = /(?<![\w\u0080-\uFFFF])(?:url|src|image|image-set|cross-fade)\(|@import/i;
	const CSS_ESCAPE = /\\(?:([\da-f]{1,6})\s?|([^\da-f]))/gi;
	const MAX_CODE_POINT = 0x10FFFF;
	const YAML_ANCHOR_OR_ALIAS = /(?:^|[^\p{L}\p{N}])[&*]\S/u;
	const GANTT = /gantt/i;
	const GANTT_EXCLUDES = /excludes\s/i;
	const GANTT_WIDTH = 800;
	const DIAGRAM_CONFIG = Object.freeze({
		startOnLoad: false,
		securityLevel: 'strict',
		theme: 'default',
		suppressErrorRendering: true,
		htmlLabels: false,
		flowchart: {
			htmlLabels: false
		},
		class: {
			htmlLabels: false
		},
		state: {
			htmlLabels: false
		},
		sequence: {
			textPlacement: 'tspan'
		},
		gantt: {
			useWidth: GANTT_WIDTH
		},
		dompurifyConfig: {
			FORBID_TAGS: ['style', 'img', 'image', 'picture', 'source', 'video', 'audio', 'track', 'input', 'iframe', 'object', 'embed', 'link', 'feImage'],
			FORBID_ATTR: ['src', 'srcset', 'poster', 'background', 'href', 'xlink:href', 'style']
		},
		secure: ['secure', 'securityLevel', 'startOnLoad', 'maxTextSize', 'suppressErrorRendering', 'maxEdges', 'theme', 'htmlLabels', 'textPlacement', 'useWidth',
		'themeCSS', 'themeVariables', 'fontFamily', 'altFontFamily',
		'arrowMarkerAbsolute', 'dompurifyConfig']
	});
	const ID_PREFIX = 'ui-markdown-diagram-';
	let loading = null;
	let queue = Promise.resolve();
	let counter = 0;
	const holding = new WeakSet();
	function loadMermaid() {
		if (loading === null) {
			const attempt = load();
			loading = attempt;
			void attempt.then(mermaid => {
				if (mermaid === null && loading === attempt) {
					loading = null;
				}
			});
		}
		return loading;
	}
	async function load() {
		try {
			const exports = await main_core.Runtime.loadExtension('ui.mermaid');
			if (main_core.Type.isFunction(exports?.renderDiagram)) {
				return exports;
			}
		} catch {
		}
		return null;
	}
	function drawDiagram(mermaid, source) {
		if (holding.has(mermaid)) {
			return Promise.resolve(BUSY);
		}
		const drawing = mermaid.renderDiagram(`${ID_PREFIX}${counter++}`, source, {
			...DIAGRAM_CONFIG
		}, {
			timeout: DRAW_TIMEOUT,
			types: DIAGRAM_TYPES,
			accepts
		}).then(({
			svg
		}) => svg, () => null);
		return new Promise(resolve => {
			const timer = setTimeout(() => {
				holding.add(mermaid);
				resolve(BUSY);
			}, DRAW_WAIT);
			void drawing.then(svg => {
				clearTimeout(timer);
				holding.delete(mermaid);
				resolve(svg);
			});
		});
	}
	function isDrawable(source) {
		return source.length <= MAX_DIAGRAM_SOURCE_LENGTH && DRAWN_TYPE.test(source) && passesChecks(source);
	}
	function accepts({
		code,
		frontMatter
	}) {
		return passesChecks(code) && !(frontMatter !== null && YAML_ANCHOR_OR_ALIAS.test(frontMatter));
	}
	function passesChecks(text) {
		return !loadsImage(text) && !loadsRemoteCss(text) && !excludesGanttDays(text);
	}
	function excludesGanttDays(text) {
		return GANTT.test(text) && GANTT_EXCLUDES.test(text);
	}
	function loadsRemoteCss(source) {
		return CSS_FETCH.test(cssUnescaped(source));
	}
	function cssUnescaped(source) {
		return source.replaceAll(CSS_ESCAPE, (escape, hex, char) => {
			if (hex === undefined) {
				return char ?? '';
			}
			const code = Number.parseInt(hex, 16);
			return code === 0 || code > MAX_CODE_POINT ? '\uFFFD' : String.fromCodePoint(code);
		});
	}
	function loadsImage(source) {
		return SHAPE_DATA.test(source) && (IMAGE.test(source) || ESCAPE.test(source));
	}
	function enqueue(job) {
		const run = queue.then(job);
		queue = run.catch(() => {});
		return run;
	}

	const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
	const MIN_SCALE = 0.75;
	function createDiagramBlock(svg, source, number) {
		const parsed = parseSvg(svg);
		if (parsed === null) {
			return null;
		}
		const {
			root,
			strict
		} = parsed;
		const size = readSize(root);
		if (size !== null) {
			root.setAttribute('width', String(size.exactWidth));
			root.setAttribute('height', String(size.exactHeight));
		}
		const markup = new XMLSerializer().serializeToString(root);
		if (!strict && !isValidImage(markup)) {
			return null;
		}
		const image = main_core.Dom.create({
			tag: 'img',
			attrs: {
				className: 'ui-typography-diagram__image',
				src: `data:image/svg+xml;charset=utf-8,${encodeDataUrl(markup)}`
			}
		});
		image.alt = diagramName(root, number);
		if (size !== null) {
			main_core.Dom.attr(image, {
				width: String(size.width),
				height: String(size.height)
			});
			main_core.Dom.style(image, 'min-width', `${Math.round(size.width * MIN_SCALE)}px`);
		}
		const description = (root.querySelector(':scope > desc')?.textContent ?? '').trim();
		return main_core.Dom.create({
			tag: 'div',
			attrs: {
				className: 'ui-typography-diagram',
				tabindex: '0'
			},
			children: [image, main_core.Dom.create({
				tag: 'div',
				attrs: {
					className: 'ui-typography-diagram__source'
				},
				children: [
				...(description === '' ? [] : [main_core.Dom.create({
					tag: 'p',
					text: description
				})]), main_core.Dom.create({
					tag: 'p',
					text: main_core.Loc.getMessage('UI_MARKDOWN_TO_HTML_DIAGRAM_SOURCE') ?? ''
				}), main_core.Dom.create({
					tag: 'pre',
					text: source
				})]
			})]
		});
	}
	function watchTabStop(block) {
		if (typeof ResizeObserver === 'undefined') {
			return;
		}
		const observer = new ResizeObserver(() => {
			if (block.isConnected) {
				main_core.Dom.attr(block, 'tabindex', block.scrollWidth > block.clientWidth ? '0' : '-1');
			}
		});
		observer.observe(block);
	}
	function parseSvg(svg) {
		const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
		if (xml.querySelector('parsererror') === null) {
			const root = xml.documentElement;
			return root.namespaceURI === SVG_NAMESPACE && root.localName === 'svg' ? {
				root,
				strict: true
			} : null;
		}
		const {
			body
		} = new DOMParser().parseFromString(svg, 'text/html');
		const nodes = [...body.childNodes].filter(node => {
			return node.nodeType !== Node.TEXT_NODE || (node.textContent ?? '').trim() !== '';
		});
		const root = nodes.length === 1 ? nodes[0] : null;
		return root instanceof Element && root.namespaceURI === SVG_NAMESPACE && root.localName === 'svg' ? {
			root,
			strict: false
		} : null;
	}
	function isValidImage(markup) {
		const parsed = new DOMParser().parseFromString(markup, 'image/svg+xml');
		return parsed.querySelector('parsererror') === null;
	}
	function encodeDataUrl(markup) {
		return markup.replaceAll(/[%#\t\n\r]/g, char => encodeURIComponent(char));
	}
	function readSize(root) {
		const viewBox = (root.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
		const width = viewBox[2];
		const height = viewBox[3];
		if (viewBox.length !== 4 || !isPositive(width) || !isPositive(height)) {
			return null;
		}
		return {
			width: Math.ceil(width),
			height: Math.ceil(height),
			exactWidth: width,
			exactHeight: height
		};
	}
	function isPositive(value) {
		return Number.isFinite(value) && value > 0;
	}
	function diagramName(root, number) {
		const title = (root.querySelector(':scope > title')?.textContent ?? '').trim();
		return title === '' ? main_core.Loc.getMessage('UI_MARKDOWN_TO_HTML_DIAGRAM_NAME', {
			'#NUMBER#': String(number)
		}) ?? '' : title;
	}

	const MAX_DIAGRAMS = 50;
	function renderDiagrams(slots, signal = null) {
		if (slots.length === 0) {
			return Promise.resolve();
		}
		const rendered = renderedNodes(slots);
		const isDropped = element => {
			return signal?.aborted === true || isOutOfRender(element, rendered);
		};
		return enqueue(async () => {
			const drawable = slots.slice(0, MAX_DIAGRAMS).map((slot, index) => ({
				slot,
				number: index + 1
			})).filter(({
				slot
			}) => isDrawable(slot.source));
			if (drawable.every(({
				slot
			}) => isDropped(slot.element))) {
				return;
			}
			const mermaid = await loadMermaid();
			if (mermaid === null) {
				return;
			}
			for (const {
				slot,
				number
			} of drawable) {
				if (signal?.aborted) {
					break;
				}
				if (!(await drawSlot(mermaid, slot, number, isDropped))) {
					break;
				}
			}
		}).catch(() => {});
	}
	async function drawSlot(mermaid, slot, number, isDropped) {
		try {
			await nextTask();
			if (isDropped(slot.element)) {
				return true;
			}
			const svg = await drawDiagram(mermaid, slot.source);
			if (svg === BUSY) {
				return false;
			}
			const block = svg === null ? null : createDiagramBlock(svg, slot.source, number);
			if (block !== null && (await decodes(block)) && !isDropped(slot.element)) {
				replace(slot.element, block);
			}
		} catch {
		}
		return true;
	}
	function nextTask() {
		return new Promise(resolve => {
			const channel = new MessageChannel();
			channel.port1.onmessage = () => {
				channel.port1.close();
				resolve();
			};
			channel.port2.postMessage(null);
		});
	}
	function decodes(block) {
		const image = block.querySelector('img');
		if (image === null) {
			return Promise.resolve(false);
		}
		return new Promise(resolve => {
			main_core.Event.bindOnce(image, 'load', () => resolve(true));
			main_core.Event.bindOnce(image, 'error', () => resolve(false));
			if (image.complete) {
				resolve(image.naturalWidth > 0);
			}
		});
	}
	function replace(element, block) {
		const hadFocus = element.contains(document.activeElement);
		element.replaceWith(block);
		watchTabStop(block);
		if (hadFocus) {
			block.focus({
				preventScroll: true
			});
		}
	}
	function renderedNodes(slots) {
		const nodes = new WeakSet();
		slots.forEach(({
			element
		}) => {
			let node = element;
			while (node !== null && !(node instanceof DocumentFragment) && !nodes.has(node)) {
				nodes.add(node);
				node = node.parentNode;
			}
		});
		return nodes;
	}
	function isOutOfRender(element, rendered) {
		return rendered.has(element.getRootNode());
	}

	class MarkdownToHtmlRenderer {
		#parser;
		#converter;
		#formatter;
		#takeDiagrams;
		constructor(options = {}) {
			const configured = settings(options);
			this.#parser = new ui_markdown_parser.MarkdownParser(parserOptions(configured.limits));
			this.#converter = new ui_markdown_toBbcode.MarkdownToBBCodeConverter(converterOptions(configured));
			const formatterOptions = {
				linkSettings: {
					attributes: {
						rel: 'noopener noreferrer'
					}
				}
			};
			this.#formatter = new ui_bbcode_formatter_htmlFormatter.HtmlFormatter(formatterOptions);
			this.#takeDiagrams = configured.diagrams ? trackDiagrams(this.#formatter) : () => [];
		}
		render(source, options = {}) {
			const signal = renderSignal(options);
			const checked = readSource(source, this.#parser);
			if (checked.kind === 'empty') {
				return {
					status: 'rendered',
					fragment: document.createDocumentFragment(),
					lossy: false,
					diagnostics: [],
					diagramsReady: Promise.resolve()
				};
			}
			if (checked.kind === 'refused') {
				return checked.result;
			}
			const converted = this.#converter.convert({
				parsed: checked.parsed,
				supportedTags: renderTags,
				targetTag: '#root',
				allowBlocks: true
			});
			const diagnostics = copyDiagnostics(converted.diagnostics);
			if (converted.status === 'converted') {
				this.#takeDiagrams();
				const fragment = this.#formatter.format({
					source: converted.root
				});
				const diagramsReady = renderDiagrams(this.#takeDiagrams(), signal);
				return {
					status: 'rendered',
					fragment,
					lossy: converted.lossy,
					diagnostics,
					diagramsReady
				};
			}
			return {
				status: converted.status,
				fragment: null,
				lossy: converted.lossy,
				diagnostics
			};
		}
	}
	function renderSignal(options) {
		if (!main_core.Type.isPlainObject(options)) {
			throw new TypeError('Expected render call options');
		}
		if (main_core.Type.isUndefined(options.signal)) {
			return null;
		}
		if (Object.prototype.toString.call(options.signal) !== '[object AbortSignal]') {
			throw new TypeError('Expected an AbortSignal');
		}
		return options.signal;
	}

	exports.MarkdownToHtmlRenderer = MarkdownToHtmlRenderer;

})(this.BX.UI.Markdown.ToHtml = this.BX.UI.Markdown.ToHtml || {}, BX, BX.UI.Markdown.Parser, BX.UI.Markdown.ToBBCode, BX.UI.BBCode.Formatter);
//# sourceMappingURL=markdown-to-html.bundle.js.map
