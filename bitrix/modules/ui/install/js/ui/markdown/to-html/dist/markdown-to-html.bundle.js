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
	const documentRenderLimits = {
		maxSourceLength: 500_000,
		maxNodes: 50000,
		maxDepth: 64,
		maxOutputNodes: 50000
	};
	const maxHighlightedCodeLength = defaultRenderLimits.maxSourceLength;
	const chunkTargetLength = 64_000;
	const maxDocumentLength = 2_097_152;
	const renderBudgets = {
		default: defaultRenderLimits,
		document: documentRenderLimits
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
		const budget = main_core.Type.isUndefined(options.budget) ? 'default' : options.budget;
		if (!main_core.Type.isString(budget)) {
			throw new TypeError('Expected a budget string');
		}
		if (budget !== 'default' && budget !== 'document') {
			throw new RangeError('Unknown budget');
		}
		const diagrams = main_core.Type.isUndefined(options.diagrams) ? true : options.diagrams;
		if (!main_core.Type.isBoolean(diagrams)) {
			throw new TypeError('Expected a diagrams boolean');
		}
		const smileys = main_core.Type.isUndefined(options.smileys) ? true : options.smileys;
		if (!main_core.Type.isBoolean(smileys)) {
			throw new TypeError('Expected a smileys boolean');
		}
		return {
			limits: ui_markdown_parser.mergeLimits(renderBudgets[budget], options.limits),
			budget,
			lossPolicy,
			diagrams,
			smileys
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
			budget,
			lossPolicy
		} = renderSettings;
		return {
			lossPolicy,
			budget,
			imageAlt: 'attribute',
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

	const MAX_DIAGRAMS = 50;
	function renderDiagrams(slots, signal = null) {
		if (slots.length === 0) {
			return Promise.resolve(true);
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
				return signal?.aborted !== true;
			}
			const mermaid = await loadMermaid();
			if (mermaid === null) {
				return false;
			}
			for (const {
				slot,
				number
			} of drawable) {
				if (signal?.aborted) {
					return false;
				}
				if (!(await drawSlot(mermaid, slot, number, isDropped))) {
					return false;
				}
			}
			return signal?.aborted !== true;
		}).catch(() => false);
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

	function leaveSmileysAsText(formatter) {
		const textFormatter = formatter.getNodeFormatters().get('#text');
		if (main_core.Type.isFunction(textFormatter?.setConvert)) {
			textFormatter.setConvert(({
				node
			}) => document.createTextNode(node.toString({
				encode: false
			})));
		}
	}

	function limitHighlighting(formatter, maxLength) {
		let highlighted = 0;
		const codeFormatter = formatter.getNodeFormatters().get('code');
		if (main_core.Type.isFunction(codeFormatter?.setHighlightFilter)) {
			codeFormatter.setHighlightFilter(content => {
				if (highlighted + content.length > maxLength) {
					return false;
				}
				highlighted += content.length;
				return true;
			});
		}
		return () => {
			highlighted = 0;
		};
	}

	const blankLine = /^[\t ]*$/;
	const fenceOpening = /^(`{3,}|~{3,})([^\n\r]*)$/;
	const fenceClosing = /^(`{3,}|~{3,})[ \t]*$/;
	const listMarker = /^(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)/;
	const itemMarker = /^([\t ]*)([-*+]|\d{1,9}[.)])(?=[\t ]|$)([\t ]*)/;
	const interruptingMarker = /^(?:[-*+]|0*1[.)])$/;
	const leadingSpace = /^[\t ]*/;
	const quoteStart = /^ {0,3}>/;
	const lineBreak = /\r\n|\r|\n/g;
	const blockNames = ['address', 'article', 'aside', 'base', 'basefont', 'blockquote', 'body', 'caption', 'center', 'col', 'colgroup', 'dd', 'details', 'dialog', 'dir', 'div', 'dl', 'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'frame', 'frameset', 'h[1-6]', 'head', 'header', 'hr', 'html', 'iframe', 'legend', 'li', 'link', 'main', 'menu', 'menuitem', 'nav', 'noframes', 'ol', 'optgroup', 'option', 'p', 'param', 'search', 'section', 'summary', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'title', 'tr', 'track', 'ul'].join('|');
	const blockTag = new RegExp(`^ {0,3}</?(?:${blockNames})(?=[\\s/>]|$)`, 'i');
	const attribute = String.raw`[:A-Z_a-z][\w.:-]*(?:[\t ]*=[\t ]*(?:"[^"]*"|'[^']*'|[^\s"'<=>\x60]+))?`;
	const lonelyTag = new RegExp(String.raw`^ {0,3}(?:<[A-Za-z][\dA-Za-z-]*(?:[\t ]+${attribute})*[\t ]*/?>|</[A-Za-z][\dA-Za-z-]*[\t ]*>)[\t ]*$`);
	const headingOrBreak = /^ {0,3}(?:#{1,6}(?:[\t ]|$)|(?:\*[\t ]*){3,}$|(?:-[\t ]*){3,}$|(?:_[\t ]*){3,}$)/;
	const conditionEnded = [[/^ {0,3}<(?:pre|script|style|textarea)(?:[\s>]|$)/i, /<\/(?:pre|script|style|textarea)>/i], [/^ {0,3}<!--/, /-->/], [/^ {0,3}<\?/, /\?>/], [/^ {0,3}<!\[CDATA\[/, /]]>/], [/^ {0,3}<![A-Z]/, />/]];
	class SplitScanner {
		#fence = null;
		#itemFence = null;
		#items = [];
		#emptyItem = false;
		#block = null;
		#open = new Map();
		#openCount = 0;
		#certain = true;
		#uncertain = null;
		isClean() {
			return this.#fence === null && this.#itemFence === null && this.#block === null && this.#openCount === 0;
		}
		feed(line) {
			const blank = blankLine.test(line);
			if (this.#fence !== null) {
				this.#closeFence(line);
			} else if (this.#block !== null && !this.#endsItemBlock(this.#block, line, blank)) {
				this.#continueBlock(this.#block, line, blank);
			} else if (this.#itemFence === null || !this.#continueItemFence(this.#itemFence, line, blank)) {
				this.#start(line, blank);
			}
		}
		#start(line, blank) {
			if (blank && this.#emptyItem) {
				this.#items.pop();
			}
			this.#emptyItem = false;
			const listLine = blank ? 'other' : this.#readList(line);
			if (listLine === 'fence') {
				return;
			}
			const fence = readFence(line.replace(/^ {0,3}/, ''));
			if (fence !== null) {
				this.#endUncertain();
				this.#fence = fence;
				this.#certain = false;
				return;
			}
			for (const [start, end] of conditionEnded) {
				if (start.test(line)) {
					const block = this.#openBlock(line, end);
					if (end.test(line.replace(start, ''))) {
						this.#closeBlock(block);
					}
					return;
				}
			}
			if (blockTag.test(line) || this.#certain && lonelyTag.test(line)) {
				this.#openBlock(line, null);
				return;
			}
			if (blank) {
				this.#endUncertain();
			} else if (this.#uncertain !== null) {
				this.#uncertain.push(line);
			} else if (lonelyTag.test(line)) {
				this.#uncertain = [line];
			}
			this.#certain = blank || listLine === 'bare' || headingOrBreak.test(line);
		}
		#readList(line) {
			const item = readListItem(line);
			if (item !== null && this.#startsItem(item)) {
				this.#leaveItems(item.indent);
				this.#items.push(item.content);
				this.#emptyItem = item.empty;
				if (item.fence !== null) {
					this.#openItemFence(item.fence, item.content);
					return 'fence';
				}
				return item.paragraph ? 'other' : 'bare';
			}
			const content = this.#items.at(-1);
			if (content === undefined) {
				return 'other';
			}
			const space = leadingSpace.exec(line)?.[0] ?? '';
			const indent = columnAfter(0, space);
			if (indent < content) {
				if (!this.#certain && isLazyLine(line)) {
					return 'other';
				}
				this.#leaveItems(indent);
			}
			const itemContent = this.#items.at(-1);
			if (itemContent === undefined || indent - itemContent > 3) {
				return 'other';
			}
			const fence = readFence(line.slice(space.length));
			if (fence !== null) {
				this.#openItemFence(fence, itemContent);
				return 'fence';
			}
			return 'other';
		}
		#startsItem(item) {
			const content = this.#items.at(-1);
			if (item.indent > (content === undefined ? 3 : content + 3)) {
				return false;
			}
			return this.#certain || content !== undefined && item.indent < content || item.interrupts;
		}
		#leaveItems(column) {
			while (this.#items.length > 0 && (this.#items.at(-1) ?? 0) > column) {
				this.#items.pop();
			}
		}
		#openItemFence(fence, content) {
			this.#endUncertain();
			this.#itemFence = {
				...fence,
				content
			};
			this.#certain = false;
		}
		#continueItemFence(fence, line, blank) {
			if (blank) {
				return true;
			}
			const space = leadingSpace.exec(line)?.[0] ?? '';
			const indent = columnAfter(0, space);
			if (indent < fence.content) {
				this.#itemFence = null;
				this.#certain = true;
				return false;
			}
			const closing = fenceClosing.exec(line.slice(space.length));
			if (closing !== null && indent - fence.content <= 3 && closing[1][0] === fence.char && closing[1].length >= fence.length) {
				this.#itemFence = null;
				this.#certain = true;
			}
			return true;
		}
		#openBlock(line, end) {
			this.#endUncertain();
			this.#certain = false;
			const content = this.#items.at(-1);
			this.#block = {
				end,
				lines: [line],
				content: content !== undefined && lineIndent(line) >= content ? content : null
			};
			return this.#block;
		}
		#continueBlock(block, line, blank) {
			if (block.end === null) {
				if (blank) {
					this.#closeBlock(block);
				} else {
					block.lines.push(line);
				}
				return;
			}
			block.lines.push(line);
			if (block.end.test(line)) {
				this.#closeBlock(block);
			}
		}
		#endsItemBlock(block, line, blank) {
			if (blank || block.content === null || lineIndent(line) >= block.content) {
				return false;
			}
			this.#closeBlock(block);
			return true;
		}
		#closeBlock(block) {
			this.#block = null;
			this.#certain = true;
			if (block.content === null) {
				this.#count(block.lines.join('\n'), false);
			}
		}
		#endUncertain() {
			if (this.#uncertain !== null) {
				this.#count(this.#uncertain.join('\n'), true);
				this.#uncertain = null;
			}
		}
		#closeFence(line) {
			const fence = this.#fence;
			const closing = fenceClosing.exec(line.replace(/^ {0,3}/, ''));
			if (fence !== null && closing !== null && closing[1][0] === fence.char && closing[1].length >= fence.length) {
				this.#fence = null;
				this.#certain = true;
			}
		}
		#count(text, opensOnly) {
			for (const {
				tag,
				close
			} of ui_markdown_toBbcode.readSplitContainerTags(text)) {
				if (close && opensOnly) {
					continue;
				}
				const count = this.#open.get(tag) ?? 0;
				if (!close) {
					this.#open.set(tag, count + 1);
					this.#openCount++;
				} else if (count > 0) {
					this.#open.set(tag, count - 1);
					this.#openCount--;
				}
			}
		}
	}
	function splitDocument(source, targetLength) {
		const chunks = [];
		const scanner = new SplitScanner();
		let chunkStart = 0;
		let previousBlank = false;
		let offset = 0;
		const consume = (line, next) => {
			if (previousBlank && offset - chunkStart >= targetLength && scanner.isClean() && canStartChunk(line)) {
				chunks.push({
					start: chunkStart,
					text: source.slice(chunkStart, offset)
				});
				chunkStart = offset;
			}
			scanner.feed(line);
			previousBlank = blankLine.test(line);
			offset = next;
		};
		for (const match of source.matchAll(lineBreak)) {
			consume(source.slice(offset, match.index), match.index + match[0].length);
		}
		if (offset < source.length) {
			consume(source.slice(offset), source.length);
		}
		if (chunkStart < source.length) {
			chunks.push({
				start: chunkStart,
				text: source.slice(chunkStart)
			});
		}
		return chunks;
	}
	function readFence(text) {
		const match = fenceOpening.exec(text);
		if (match === null || match[1][0] === '`' && match[2].includes('`')) {
			return null;
		}
		return {
			char: match[1][0],
			length: match[1].length
		};
	}
	function columnAfter(column, whitespace) {
		let result = column;
		for (const character of whitespace) {
			result += character === '\t' ? 4 - result % 4 : 1;
		}
		return result;
	}
	function lineIndent(line) {
		return columnAfter(0, leadingSpace.exec(line)?.[0] ?? '');
	}
	function readListItem(line) {
		const match = itemMarker.exec(line);
		if (match === null || headingOrBreak.test(line)) {
			return null;
		}
		const [whole, space, marker, spacing] = match;
		const indent = columnAfter(0, space);
		const markerEnd = indent + marker.length;
		const rest = line.slice(whole.length);
		const padding = columnAfter(markerEnd, spacing) - markerEnd;
		const code = rest !== '' && padding > 4;
		const fence = rest === '' || code ? null : readFence(rest);
		return {
			indent,
			content: rest === '' || code ? markerEnd + 1 : markerEnd + padding,
			fence,
			paragraph: rest !== '' && !code && fence === null,
			interrupts: rest !== '' && interruptingMarker.test(marker),
			empty: rest === ''
		};
	}
	function isLazyLine(line) {
		return !headingOrBreak.test(line) && !quoteStart.test(line) && readFence(line.replace(/^ {0,3}/, '')) === null && !blockTag.test(line) && !conditionEnded.some(([start]) => start.test(line));
	}
	function canStartChunk(line) {
		return !blankLine.test(line) && !/^[ \t]/.test(line) && !listMarker.test(line) && !/^[>|]/.test(line);
	}

	const definitionEnd = ']:';
	const definitionStart = /^[\t ]*(?:(?:>|[-*+]|\d{1,9}[.)])[\t ]*)*\[(?:[^\\[\]\r\n]|\\.)*(?:\]:|$)/m;
	const containerMarkers = /(\r\n|\r|\n)[\t ]*(?:>[\t ]?)*/g;
	const labelSpace = /[\p{Zs}\t\n\r\f]+/gu;
	function mentionedLabel(label) {
		return ui_markdown_parser.normalizeReference(label.replaceAll(containerMarkers, '$1'));
	}
	function bracketLabels(text) {
		const labels = [];
		let start = text.indexOf('[');
		while (start !== -1) {
			let index = start + 1;
			while (index < text.length && text[index] !== '[' && text[index] !== ']') {
				index += text[index] === '\\' ? 2 : 1;
			}
			if (index >= text.length) {
				break;
			}
			if (text[index] === '[') {
				start = index;
				continue;
			}
			if (index > start + 1) {
				labels.push(text.slice(start + 1, index));
			}
			start = text.indexOf('[', index + 1);
		}
		return labels;
	}
	function escapeValue(value, special) {
		return value.replaceAll(special, character => {
			if (character === '\n' || character === '\r') {
				return character === '\n' ? '&#10;' : '&#13;';
			}
			return `\\${character}`;
		});
	}
	function serializeDefinition(definition) {
		const label = definition.label.replaceAll(labelSpace, ' ');
		const destination = escapeValue(definition.destination, /[\\<>&\n\r]/g);
		const title = definition.title === null ? '' : ` "${escapeValue(definition.title, /[\\"&\n\r]/g)}"`;
		return `[${label}]: <${destination}>${title}`;
	}
	function hasDefinitionLines(source) {
		return source.includes(definitionEnd) && definitionStart.test(source);
	}
	function addDefinitions(chunk, parsed, definitions) {
		if (parsed.status !== 'ok') {
			return;
		}
		for (const definition of parsed.root.definitions) {
			if (!definitions.has(definition.identifier)) {
				definitions.set(definition.identifier, {
					text: serializeDefinition(definition),
					chunkStart: chunk.start
				});
			}
		}
	}
	function definitionPrefix(chunk, definitions) {
		if (definitions.size === 0) {
			return '';
		}
		const mentioned = new Set();
		for (const label of bracketLabels(chunk.text)) {
			mentioned.add(mentionedLabel(label));
		}
		const lines = [];
		for (const [identifier, definition] of definitions) {
			if (definition.chunkStart !== chunk.start && mentioned.has(identifier)) {
				lines.push(definition.text);
			}
		}
		return lines.length > 0 ? `${lines.join('\n')}\n\n` : '';
	}

	const refusalCodes = new Set(['source-length', 'node-count', 'depth', 'output-nodes', 'output-length', 'invalid-source']);
	class DocumentAssembly {
		#parts = [];
		#slots = [];
		#diagnostics = [];
		#rendered = false;
		#lossy = false;
		#refusal = null;
		#refusedLossy = false;
		add(chunk, prefixLength, rendition, slots, renderRefused) {
			if (rendition.status === 'unsupported') {
				this.#report(shiftDiagnostics(rendition.diagnostics, chunk, prefixLength));
				return {
					status: 'unsupported',
					fragment: null,
					lossy: this.#lossy || rendition.lossy,
					diagnostics: this.#diagnostics
				};
			}
			if (rendition.status === 'rendered') {
				this.#report(shiftDiagnostics(rendition.diagnostics, chunk, prefixLength));
				this.#lossy ||= rendition.lossy;
				this.#rendered = true;
				this.#parts.push(rendition.fragment);
				this.#slots.push(...slots);
				return null;
			}
			this.#refusal ??= rendition.status;
			this.#refusedLossy ||= rendition.lossy;
			this.#lossy = true;
			this.#parts.push(renderRefused(chunk.text));
			this.#report([{
				code: refusalCode(rendition.diagnostics),
				range: {
					start: chunk.start,
					end: chunk.start + chunk.text.length
				},
				nodeName: null,
				count: 1
			}]);
			return null;
		}
		finish(signal) {
			if (!this.#rendered && this.#refusal !== null) {
				return {
					status: this.#refusal,
					fragment: null,
					lossy: this.#refusedLossy,
					diagnostics: this.#diagnostics
				};
			}
			const diagramsReady = renderDiagrams(this.#slots, signal);
			const fragment = document.createDocumentFragment();
			fragment.append(...this.#parts);
			return {
				status: 'rendered',
				fragment,
				lossy: this.#lossy,
				diagnostics: this.#diagnostics,
				diagramsReady
			};
		}
		#report(list) {
			for (const diagnostic of list) {
				const index = this.#diagnostics.findIndex(({
					code
				}) => code === diagnostic.code);
				if (index === -1) {
					this.#diagnostics.push(diagnostic);
					continue;
				}
				const reported = this.#diagnostics[index];
				this.#diagnostics[index] = {
					...reported,
					range: reported.range ?? diagnostic.range,
					nodeName: reported.nodeName ?? diagnostic.nodeName,
					count: reported.count + diagnostic.count
				};
			}
		}
	}
	function shiftDiagnostics(list, chunk, prefixLength) {
		const shift = chunk.start - prefixLength;
		return list.map(diagnostic => {
			const {
				range
			} = diagnostic;
			return {
				...diagnostic,
				range: range === null || range.start < prefixLength ? null : {
					start: range.start + shift,
					end: range.end + shift
				}
			};
		});
	}
	function refusalCode(diagnostics) {
		const codes = diagnostics.map(({
			code
		}) => code).filter(code => refusalCodes.has(code));
		return codes.length > 0 ? codes[codes.length - 1] : 'invalid-source';
	}

	class MarkdownToHtmlRenderer {
		#parser;
		#converter;
		#formatter;
		#takeDiagrams;
		#resetHighlighting;
		#budget;
		constructor(options = {}) {
			const configured = settings(options);
			this.#budget = configured.budget;
			this.#parser = new ui_markdown_parser.MarkdownParser(parserOptions(configured.limits));
			this.#converter = new ui_markdown_toBbcode.MarkdownToBBCodeConverter(converterOptions(configured));
			const formatterOptions = {
				linkSettings: {
					attributes: {
						rel: 'noopener noreferrer'
					}
				},
				markEveryListItem: true
			};
			this.#formatter = new ui_bbcode_formatter_htmlFormatter.HtmlFormatter(formatterOptions);
			this.#resetHighlighting = limitHighlighting(this.#formatter, maxHighlightedCodeLength);
			this.#takeDiagrams = configured.diagrams ? trackDiagrams(this.#formatter) : () => [];
			if (!configured.smileys) {
				leaveSmileysAsText(this.#formatter);
			}
		}
		render(source, options = {}) {
			const signal = renderSignal(options);
			this.#startDocument();
			const checked = readSource(source, this.#parser);
			if (checked.kind === 'empty') {
				return {
					...emptyRendition(),
					diagramsReady: Promise.resolve(true)
				};
			}
			if (checked.kind === 'refused') {
				return checked.result;
			}
			const rendition = this.#renderParsed(checked.parsed);
			if (rendition.status !== 'rendered') {
				return rendition;
			}
			return {
				...rendition,
				diagramsReady: renderDiagrams(this.#takeDiagrams(), signal)
			};
		}
		async renderDocument(source, options = {}) {
			const {
				signal,
				renderRefused,
				imageReferrerPolicy
			} = documentOptions(options);
			if (this.#budget !== 'document') {
				throw new RangeError('Expected a renderer with the document budget');
			}
			if (!main_core.Type.isString(source)) {
				throw new TypeError('Expected a Markdown string');
			}
			throwIfAborted(signal);
			if (source === '') {
				return this.render(source);
			}
			if (source.length > maxDocumentLength) {
				return {
					status: 'limit-exceeded',
					fragment: null,
					lossy: false,
					diagnostics: [{
						code: 'source-length',
						range: null,
						nodeName: null,
						count: 1
					}]
				};
			}
			const chunks = splitDocument(source, chunkTargetLength);
			const definitions = new Map();
			const parses = await this.#collectDefinitions(chunks, definitions, signal);
			this.#startDocument();
			const assembly = new DocumentAssembly();
			for (const [index, chunk] of chunks.entries()) {
				if (index > 0) {
					await pause(signal);
				}
				const prefix = definitionPrefix(chunk, definitions);
				const parsed = prefix === '' ? parses.get(chunk) : undefined;
				parses.delete(chunk);
				const rendition = this.#renderChunk(parsed ?? prefix + chunk.text);
				if (imageReferrerPolicy !== null && rendition.status === 'rendered') {
					for (const image of rendition.fragment.querySelectorAll('img')) {
						image.referrerPolicy = imageReferrerPolicy;
					}
				}
				const unsupported = assembly.add(chunk, prefix.length, rendition, this.#takeDiagrams(), renderRefused);
				if (unsupported !== null) {
					return unsupported;
				}
			}
			return assembly.finish(signal);
		}
		#startDocument() {
			this.#takeDiagrams();
			this.#resetHighlighting();
		}
		#renderChunk(source) {
			const checked = readSource(source, this.#parser);
			if (checked.kind === 'refused') {
				return checked.result;
			}
			if (checked.kind === 'empty' || checked.parsed.root.children.length === 0) {
				return emptyRendition();
			}
			return this.#renderParsed(checked.parsed);
		}
		#renderParsed(parsed) {
			const converted = this.#converter.convert({
				parsed,
				supportedTags: renderTags,
				targetTag: '#root',
				allowBlocks: true
			});
			const diagnostics = copyDiagnostics(converted.diagnostics);
			if (converted.status !== 'converted') {
				return {
					status: converted.status,
					fragment: null,
					lossy: converted.lossy,
					diagnostics
				};
			}
			const fragment = this.#formatter.format({
				source: converted.root
			});
			return {
				status: 'rendered',
				fragment,
				lossy: converted.lossy,
				diagnostics
			};
		}
		async #collectDefinitions(chunks, definitions, signal) {
			const parses = new Map();
			for (const chunk of chunks) {
				if (hasDefinitionLines(chunk.text)) {
					if (parses.size > 0) {
						await pause(signal);
					}
					const parsed = this.#parser.parse(chunk.text);
					addDefinitions(chunk, parsed, definitions);
					parses.set(chunk, parsed);
				}
			}
			if (parses.size > 0) {
				await pause(signal);
			}
			return parses;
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
	const referrerPolicies = new Set(['', 'no-referrer', 'no-referrer-when-downgrade', 'origin', 'origin-when-cross-origin', 'same-origin', 'strict-origin', 'strict-origin-when-cross-origin', 'unsafe-url']);
	function documentOptions(options) {
		const signal = renderSignal(options);
		const {
			renderRefused,
			imageReferrerPolicy
		} = options;
		if (!main_core.Type.isUndefined(renderRefused) && !main_core.Type.isFunction(renderRefused)) {
			throw new TypeError('Expected a renderRefused function');
		}
		if (!main_core.Type.isUndefined(imageReferrerPolicy) && !referrerPolicies.has(imageReferrerPolicy)) {
			throw new TypeError('Expected an imageReferrerPolicy of the referrer policies');
		}
		return {
			signal,
			renderRefused: main_core.Type.isUndefined(renderRefused) ? sourceBlock : renderRefused,
			imageReferrerPolicy: main_core.Type.isUndefined(imageReferrerPolicy) ? null : imageReferrerPolicy
		};
	}
	function sourceBlock(source) {
		const block = document.createElement('pre');
		block.textContent = source;
		return block;
	}
	function emptyRendition() {
		return {
			status: 'rendered',
			fragment: document.createDocumentFragment(),
			lossy: false,
			diagnostics: []
		};
	}
	function throwIfAborted(signal) {
		if (signal?.aborted) {
			throw main_core.Type.isUndefined(signal.reason) ? new DOMException('Aborted', 'AbortError') : signal.reason;
		}
	}
	async function pause(signal) {
		await nextTask();
		throwIfAborted(signal);
	}

	exports.MarkdownToHtmlRenderer = MarkdownToHtmlRenderer;

})(this.BX.UI.Markdown.ToHtml = this.BX.UI.Markdown.ToHtml || {}, BX, BX.UI.Markdown.Parser, BX.UI.Markdown.ToBBCode, BX.UI.BBCode.Formatter);
//# sourceMappingURL=markdown-to-html.bundle.js.map
