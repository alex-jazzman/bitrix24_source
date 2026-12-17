/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
this.BX.UI.Markdown = this.BX.UI.Markdown || {};
(function (exports, main_core, ui_markdown_parser, ui_bbcode_parser, ui_bbcode_model, ui_linkParser) {
	'use strict';

	const defaultConversionLimits = {
		maxSourceLength: ui_bbcode_parser.conversionBudget.maxCharactersRead,
		maxMarkdownNodes: ui_bbcode_parser.conversionBudget.maxTreeNodes,
		maxBBCodeNodes: ui_bbcode_parser.conversionBudget.maxTreeNodes,
		maxDepth: ui_bbcode_parser.conversionBudget.maxNestingLevels,
		maxBBCodeLength: ui_bbcode_parser.conversionBudget.maxCharactersWritten
	};
	const documentScale = 5;
	const documentConversionLimits = {
		maxSourceLength: defaultConversionLimits.maxSourceLength * documentScale,
		maxMarkdownNodes: defaultConversionLimits.maxMarkdownNodes * documentScale,
		maxBBCodeNodes: defaultConversionLimits.maxBBCodeNodes * documentScale,
		maxDepth: defaultConversionLimits.maxDepth,
		maxBBCodeLength: defaultConversionLimits.maxBBCodeLength * documentScale
	};
	const conversionBudgets = {
		default: defaultConversionLimits,
		document: documentConversionLimits
	};
	const planDepthHeadroom = 1;

	class ConversionRefusal extends Error {
		code;
		status;
		reason;
		constructor(code, status, reason = null) {
			super(code);
			this.code = code;
			this.status = status;
			this.reason = reason;
		}
	}
	function settings(options) {
		if (!main_core.Type.isPlainObject(options)) {
			throw new TypeError('Expected conversion options');
		}
		if (options.lossPolicy !== undefined && !main_core.Type.isString(options.lossPolicy)) {
			throw new TypeError('Expected a loss policy string');
		}
		if (options.lossPolicy !== undefined && !['simplify', 'reject'].includes(options.lossPolicy)) {
			throw new RangeError('Unknown loss policy');
		}
		if (options.imageAlt !== undefined && !main_core.Type.isString(options.imageAlt)) {
			throw new TypeError('Expected an image alt string');
		}
		if (options.imageAlt !== undefined && !['text', 'attribute'].includes(options.imageAlt)) {
			throw new RangeError('Unknown image alt');
		}
		const limits = ui_markdown_parser.mergeLimits(conversionBudgets[budgetName(options.budget)], options.limits);
		return {
			limits,
			rejectLoss: options.lossPolicy === 'reject',
			altAttribute: options.imageAlt === 'attribute'
		};
	}
	function budgetName(budget) {
		if (budget === undefined) {
			return 'default';
		}
		if (!main_core.Type.isString(budget)) {
			throw new TypeError('Expected a budget string');
		}
		if (budget !== 'default' && budget !== 'document') {
			throw new RangeError('Unknown budget');
		}
		return budget;
	}
	const blocks = ['paragraph', 'heading', 'blockquote', 'list', 'codeBlock', 'htmlBlock', 'thematicBreak', 'table'];
	const inlines = ['text', 'softBreak', 'hardBreak', 'strong', 'emphasis', 'strikethrough', 'inlineCode', 'link', 'image', 'htmlInline'];
	const childTypes = {
		root: blocks,
		blockquote: blocks,
		listItem: blocks,
		paragraph: inlines,
		heading: inlines,
		strong: inlines,
		emphasis: inlines,
		strikethrough: inlines,
		link: inlines,
		list: ['listItem'],
		table: ['tableRow'],
		tableRow: ['tableCell'],
		tableCell: inlines
	};
	const valueTypes = new Set(['text', 'inlineCode', 'codeBlock', 'htmlBlock', 'htmlInline']);
	function invalid() {
		throw new ConversionRefusal('invalid-source', 'invalid-source');
	}
	function record(value) {
		if (!main_core.Type.isPlainObject(value)) {
			invalid();
		}
		return value;
	}
	function integer(value, minimum, maximum) {
		return main_core.Type.isNumber(value) && Number.isInteger(value) && value >= minimum && value <= maximum;
	}
	function validateContext(input, limits) {
		if (!main_core.Type.isPlainObject(input)) {
			throw new TypeError('Expected input');
		}
		if (!main_core.Type.isArray(input.supportedTags) || input.supportedTags.some(tag => !main_core.Type.isString(tag)) || !main_core.Type.isString(input.targetTag) || !main_core.Type.isBoolean(input.allowBlocks) || !main_core.Type.isPlainObject(input.parsed)) {
			throw new TypeError('Invalid conversion context');
		}
		const parsed = input.parsed;
		if (!main_core.Type.isString(parsed.source)) {
			throw new TypeError('Expected source');
		}
		if (parsed.status !== 'ok' || parsed.schemaVersion !== 1 || parsed.dialect !== 'gfm') {
			invalid();
		}
		if (parsed.source.length > limits.maxSourceLength) {
			throw new ConversionRefusal('source-length', 'limit-exceeded');
		}
	}
	function validateFields(node, type) {
		if (valueTypes.has(type) && !main_core.Type.isString(node.value)) {
			invalid();
		}
		if (type === 'heading' && !integer(node.level, 1, 6)) {
			invalid();
		}
		validateList(node, type);
		if (type === 'codeBlock' && (!main_core.Type.isString(node.info) || !main_core.Type.isNull(node.language) && !main_core.Type.isString(node.language))) {
			invalid();
		}
		validateLink(node, type);
		if (type === 'tableRow' && !main_core.Type.isBoolean(node.header)) {
			invalid();
		}
	}
	function validateList(node, type) {
		if (type === 'list' && (!main_core.Type.isBoolean(node.ordered) || !main_core.Type.isBoolean(node.tight) || (node.ordered ? !integer(node.start, 0, 999_999_999) : !main_core.Type.isNull(node.start)))) {
			invalid();
		}
		if (type === 'listItem' && !main_core.Type.isNull(node.checked) && !main_core.Type.isBoolean(node.checked)) {
			invalid();
		}
	}
	function validateLink(node, type) {
		if (type === 'link' || type === 'image') {
			if (!main_core.Type.isString(node.destination) || !main_core.Type.isNull(node.title) && !main_core.Type.isString(node.title) || !main_core.Type.isNull(node.referenceId) && !main_core.Type.isString(node.referenceId)) {
				invalid();
			}
			if (type === 'image' && !main_core.Type.isString(node.alt)) {
				invalid();
			}
		}
	}
	function validateTable(node) {
		if (!main_core.Type.isArray(node.align) || node.align.length === 0 || !main_core.Type.isArray(node.children) || node.children.length === 0 || node.align.some(align => !main_core.Type.isNull(align) && (!main_core.Type.isString(align) || !['left', 'center', 'right'].includes(align)))) {
			invalid();
		}
		for (const [index, row] of node.children.entries()) {
			const entry = record(row);
			if (!main_core.Type.isArray(entry.children) || entry.children.length !== node.align.length || entry.header !== (index === 0)) {
				invalid();
			}
		}
	}
	const textBudgetFactor = 8;
	function createBudget(limits) {
		const maxTextLength = limits.maxSourceLength * textBudgetFactor;
		const seen = new Set();
		let count = 0;
		let textLength = 0;
		return (node, depth, start, end) => {
			if (seen.has(node)) {
				invalid();
			}
			seen.add(node);
			if (++count > limits.maxMarkdownNodes) {
				throw new ConversionRefusal('node-count', 'limit-exceeded');
			}
			if (depth > limits.maxDepth) {
				throw new ConversionRefusal('depth', 'limit-exceeded');
			}
			const range = record(node.range);
			if (!integer(range.start, start, end) || !integer(range.end, range.start, end)) {
				invalid();
			}
			for (const [key, value] of Object.entries(node)) {
				if (key !== 'type' && main_core.Type.isString(value)) {
					textLength += value.length;
				}
			}
			if (textLength > maxTextLength) {
				throw new ConversionRefusal('source-length', 'limit-exceeded');
			}
		};
	}
	function queueChildren(node, type, depth, stack, limits) {
		const expected = childTypes[type];
		if (expected) {
			if (!main_core.Type.isArray(node.children)) {
				invalid();
			}
			if (node.children.length + stack.length > limits.maxMarkdownNodes) {
				throw new ConversionRefusal('node-count', 'limit-exceeded');
			}
			const parentRange = record(node.range);
			let previous = parentRange.start;
			for (const child of node.children) {
				const childNode = record(child);
				const childRange = record(childNode.range);
				if (!integer(childRange.start, previous, parentRange.end) || !integer(childRange.end, childRange.start, parentRange.end)) {
					invalid();
				}
				previous = childRange.end;
				stack.push({
					node: childNode,
					depth: depth + 1,
					start: parentRange.start,
					end: parentRange.end,
					allowed: expected
				});
			}
			if (type === 'table') {
				validateTable(node);
			}
		} else if ('children' in node) {
			invalid();
		}
	}
	function validate(input, limits) {
		validateContext(input, limits);
		const parsed = input.parsed;
		const root = record(parsed.root);
		if (root.type !== 'root' || !main_core.Type.isArray(root.definitions)) {
			invalid();
		}
		const stack = [{
			node: root,
			depth: 0,
			start: 0,
			end: parsed.source.length,
			allowed: ['root']
		}];
		const visitValue = createBudget(limits);
		for (const item of root.definitions) {
			const definition = record(item);
			visitValue(definition, 1, 0, parsed.source.length);
			if (!main_core.Type.isString(definition.identifier) || !main_core.Type.isString(definition.destination) || !main_core.Type.isNull(definition.title) && !main_core.Type.isString(definition.title)) {
				invalid();
			}
		}
		while (stack.length > 0) {
			const frame = stack.pop();
			const {
				node,
				depth,
				start,
				end,
				allowed
			} = frame;
			visitValue(node, depth, start, end);
			if (!main_core.Type.isString(node.type) || !allowed.includes(node.type)) {
				invalid();
			}
			const type = node.type;
			validateFields(node, type);
			queueChildren(node, type, depth, stack, limits);
		}
		const range = record(root.range);
		if (range.start !== 0 || range.end !== parsed.source.length) {
			invalid();
		}
	}

	const cellSeparator = ' | ';
	function createScheme() {
		return new ui_bbcode_model.DefaultBBCodeScheme({
			fileTag: 'none'
		});
	}
	const defaultScheme = createScheme();
	function isBlockPlan(name) {
		return defaultScheme.getTagScheme(name)?.hasGroup('#block') ?? false;
	}
	function decodeText(value) {
		return defaultScheme.getEncoder().decodeText(value);
	}
	function fit(plans, target, degradation) {
		return fitAll(plans, target, createScheme(), degradation, null);
	}
	function fitAll(plans, parent, scheme, degradation, lifted) {
		const result = [];
		for (const plan of plans) {
			if (scheme.isChildAllowed(parent, plan.name)) {
				result.push(...fitAllowed(plan, parent, scheme, degradation, lifted));
				continue;
			}
			degradation.loss(plan);
			if (plan.name === 'img' && !main_core.Type.isNull(lifted)) {
				lifted.push({
					...plan,
					children: fitAll(plan.children, plan.name, scheme, degradation, null)
				});
				continue;
			}
			if (plan.name.startsWith('#') && !scheme.isChildAllowed(parent, '#text')) {
				continue;
			}
			const content = fitAll(unwrap(plan, parent, scheme, degradation), parent, scheme, degradation, lifted);
			if (content.length === 0) {
				continue;
			}
			if (result.length > 0 && isBlockPlan(plan.name)) {
				result.push(...separator(parent, scheme, degradation));
			}
			result.push(...content);
		}
		return result;
	}
	function fitAllowed(plan, parent, scheme, degradation, lifted) {
		const own = [];
		const inner = scheme.isChildAllowed(parent, 'img') ? own : lifted;
		const children = fitAll(plan.children, plan.name, scheme, degradation, inner);
		return [...own, {
			...plan,
			children
		}];
	}
	function unwrap(plan, parent, scheme, degradation) {
		if (plan.name.startsWith('#')) {
			return degradation.text(' ');
		}
		if (plan.name === 'table') {
			const rows = plan.children.filter(row => row.name === 'tr').map(row => row.children.map(cell => cell.children));
			return tableLines(rows, () => separator(parent, scheme, degradation), degradation.text);
		}
		const children = joined(plan, parent, scheme, degradation);
		if (plan.name === 'spoiler' && plan.value.length > 0) {
			return [...degradation.text(`${plan.value} `), ...children];
		}
		if (plan.name === 'url' && plan.value.length > 0) {
			return children.length > 0 ? [...children, ...degradation.text(` (${plan.value})`)] : degradation.text(plan.value);
		}
		return children;
	}
	function joined(plan, parent, scheme, degradation) {
		if (plan.name !== 'list') {
			return plan.children;
		}
		return plan.children.flatMap((child, index) => index === 0 ? [child] : [...separator(parent, scheme, degradation), child]);
	}
	function tableLines(rows, gap, text) {
		return rows.flatMap((cells, row) => [...(row === 0 ? [] : gap()), ...cells.flatMap((cell, index) => index === 0 ? [...cell] : [...text(cellSeparator), ...cell])]);
	}
	function separator(parent, scheme, degradation) {
		if (scheme.isChildAllowed(parent, '#linebreak')) {
			return degradation.linebreak();
		}
		return scheme.isChildAllowed(parent, '#text') ? degradation.text(' ') : [];
	}
	function build(plans, target, limits) {
		const scheme = createScheme();
		const stack = plans.map(node => ({
			node,
			parent: target,
			depth: 1
		}));
		while (stack.length > 0) {
			const frame = stack.pop();
			if (frame.depth > limits.maxDepth + planDepthHeadroom) {
				throw new ConversionRefusal('depth', 'limit-exceeded');
			}
			if (!scheme.isChildAllowed(frame.parent, frame.node.name)) {
				throw new ConversionRefusal('invalid-context', 'unsupported', 'context');
			}
			for (const child of frame.node.children) {
				stack.push({
					node: child,
					parent: frame.node.name,
					depth: frame.depth + 1
				});
			}
		}
		const create = plan => {
			if (plan.name === '#text') {
				return scheme.createText({
					content: plan.value,
					scheme
				});
			}
			if (plan.name === '#linebreak') {
				return scheme.createNewLine();
			}
			if (plan.name === '#tab') {
				return scheme.createTab();
			}
			const element = scheme.createElement({
				name: plan.name,
				value: plan.value,
				attributes: plan.attributes,
				scheme
			});
			const children = plan.children.map(child => create(child));
			element.appendChild(...children);
			const actual = element.getChildren();
			if (actual.length !== children.length || actual.some((child, index) => child !== children[index])) {
				throw new Error('BBCode scheme changed the validated plan');
			}
			return element;
		};
		const root = scheme.createRoot();
		const children = plans.map(child => create(child));
		root.appendChild(...children);
		if (root.getChildren().some((child, index) => child !== children[index]) || root.getChildren().length !== children.length) {
			throw new Error('BBCode scheme changed root children');
		}
		return root;
	}

	function imagePlans(source, alt, title, context, size = {}) {
		const extraTitle = title.length > 0 && title !== alt ? title : '';
		const holdsImages = context.supportedTags.has('img');
		const allowed = context.url(source, holdsImages);
		if (allowed && holdsImages) {
			const altAttribute = context.altAttribute && alt.length > 0;
			const attributes = altAttribute ? {
				...size,
				alt
			} : size;
			const image = context.plan('img', context.text(ui_bbcode_parser.encodeTagValue(source)), '', attributes);
			const metadata = [altAttribute ? '' : alt, extraTitle].filter(value => value.length > 0);
			if (metadata.length === 0) {
				return [image];
			}
			context.loss('structure-simplified');
			return [image, ...context.text(` (${metadata.join('; ')})`)];
		}
		context.loss('structure-simplified');
		const label = alt.length > 0 || !allowed ? alt : source;
		const result = allowed && context.supportedTags.has('url') ? [context.plan('url', context.text(label), ui_bbcode_parser.encodeTagValue(source))] : context.text(allowed && label !== source ? `${label} (${source})` : label);
		return extraTitle.length > 0 ? [...result, ...context.text(` (${extraTitle})`)] : result;
	}

	const SUMMARY_PLAN = '#summary';
	const supportedElements = new Set(['table', 'thead', 'tbody', 'tr', 'th', 'td', 'p', 'br', 'strong', 'b', 'em', 'i', 'del', 's', 'ins', 'u', 'code', 'pre', 'blockquote', 'img', 'details', 'summary']);
	const allowedAttributes = {
		img: ['src', 'alt', 'title', 'width', 'height'],
		td: ['colspan', 'rowspan'],
		th: ['colspan', 'rowspan']
	};
	const transparentElements = new Set(['thead', 'tbody', 'summary']);
	const hiddenTextElements = new Set(['script', 'style', 'textarea']);
	const htmlWhitespace = /[\t\n\f\r ]+/g;
	const lineBoundaries = new Set(['table', 'thead', 'tbody', 'tr', 'th', 'td', 'p', 'blockquote', 'details', 'summary', 'pre', 'br']);
	const tableLayoutParents = new Set(['table', 'thead', 'tbody', 'tr']);
	const tableCells = new Set(['td', 'th']);
	const inlineElements = {
		strong: 'b',
		b: 'b',
		em: 'i',
		i: 'i',
		del: 's',
		s: 's',
		ins: 'u',
		u: 'u'
	};
	const tableParents = {
		thead: ['table'],
		tbody: ['table'],
		tr: ['table', 'thead', 'tbody'],
		th: ['tr'],
		td: ['tr']
	};
	const blockElements = {
		table: 'table',
		tr: 'tr',
		th: 'th',
		td: 'td',
		p: 'p',
		blockquote: 'quote'
	};
	function convertHtmlFragment(source, parent, context) {
		if (main_core.Type.isUndefined(globalThis.document)) {
			context.loss('literal-fallback');
			return context.text(source);
		}
		const template = document.createElement('template');
		template.innerHTML = source;
		new WhitespaceCollapser().collapse(template.content);
		const nodes = [...template.content.childNodes];
		let spelled = null;
		let instructions = null;
		const fragment = {
			...context,
			source,
			spelledComments: () => {
				spelled ??= spelledComments(template.content, source);
				return spelled;
			},
			instructions: () => {
				instructions ??= instructionSpellings(source);
				return instructions;
			}
		};
		const kept = nodes.filter(node => !isLayoutBesideBlock(node));
		const plans = parent === 'details' && !context.supportedTags.has('spoiler') ? unwrappedDetailsBody(kept, fragment) : kept.flatMap(node => parent === 'details' && isSummary(node) ? [summaryPlan(node, fragment)] : convertNode(node, fragment, parent));
		if (plans.length === 0 && source.length > 0 && !nodes.some(node => main_core.Type.isElementNode(node))) {
			context.loss('literal-fallback');
			return [context.plan('p', context.text(source.replace(/\n+$/, '')))];
		}
		return plans;
	}
	function isBlank(value) {
		return /^[\t\n\f\r ]*$/.test(value);
	}
	class WhitespaceCollapser {
		#lastText = null;
		#atLineStart = true;
		collapse(root) {
			this.#collapseChildren(root);
			this.#endLine();
		}
		#collapseChildren(parent) {
			for (let node = parent.firstChild; !main_core.Type.isNull(node); node = node.nextSibling) {
				if (main_core.Type.isTextNode(node)) {
					const value = node.data.replaceAll(htmlWhitespace, ' ');
					const edge = this.#atLineStart || this.#lastText?.data.endsWith(' ');
					node.data = edge ? value.replace(/^ /, '') : value;
					if (node.data.length > 0) {
						this.#lastText = node;
						this.#atLineStart = false;
					}
					continue;
				}
				if (main_core.Type.isElementNode(node)) {
					this.#collapseElement(node);
				}
			}
		}
		#collapseElement(element) {
			const name = element.localName.toLowerCase();
			if (name === 'img') {
				this.#lastText = null;
				this.#atLineStart = false;
				return;
			}
			const boundary = lineBoundaries.has(name);
			if (boundary) {
				this.#endLine();
			}
			if (name !== 'pre' && !hiddenTextElements.has(name)) {
				this.#collapseChildren(element);
			}
			if (boundary) {
				this.#endLine();
			}
		}
		#endLine() {
			if (this.#lastText?.data.endsWith(' ')) {
				this.#lastText.data = this.#lastText.data.slice(0, -1);
			}
			this.#lastText = null;
			this.#atLineStart = true;
		}
	}
	function isBlockElement(node) {
		return !main_core.Type.isNull(node) && main_core.Type.isElementNode(node) && Object.hasOwn(blockElements, node.localName.toLowerCase());
	}
	function isLayoutBesideBlock(node) {
		return main_core.Type.isTextNode(node) && isBlank(node.textContent ?? '') && (isBlockElement(node.previousSibling) || isBlockElement(node.nextSibling));
	}
	function convertNode(node, context, parentTag) {
		if (main_core.Type.isTextNode(node)) {
			if (isBlank(node.textContent ?? '') && tableLayoutParents.has(parentTag ?? '')) {
				return [];
			}
			return context.text(node.textContent ?? '');
		}
		if (node.nodeType === Node.PROCESSING_INSTRUCTION_NODE) {
			context.loss('literal-fallback');
			return context.text(processingInstructionSpelling(node, context.instructions()));
		}
		if (node.nodeType === Node.COMMENT_NODE) {
			context.loss('literal-fallback');
			return context.text(commentSpelling(node.textContent ?? '', context.spelledComments()));
		}
		if (node.nodeType === Node.PROCESSING_INSTRUCTION_NODE) {
			context.loss('literal-fallback');
			return context.text(new XMLSerializer().serializeToString(node));
		}
		if (!main_core.Type.isElementNode(node)) {
			context.loss('literal-fallback');
			return context.text(node.textContent ?? '');
		}
		return convertElement(node, context, parentTag);
	}
	function processingInstructionSpelling(node, spellings) {
		const name = node.nodeName;
		const data = node.textContent ?? '';
		const found = /^[\t\n\f\r ]/.test(data) ? [] : [spellings.joined.get(`${name}${data}`), spellings.spaced.get(`${name}\n${data}`)].filter(index => !main_core.Type.isUndefined(index));
		return found.length > 0 ? spellings.values[Math.min(...found)] : `<?${name} ${data}?>`;
	}
	function instructionSpellings(source) {
		const values = [];
		const joined = new Map();
		const spaced = new Map();
		for (let start = source.indexOf('<?'); start !== -1;) {
			const end = source.indexOf('?>', start + 2);
			if (end === -1) {
				break;
			}
			const body = source.slice(start + 2, end);
			const index = values.push(source.slice(start, end + 2)) - 1;
			if (!joined.has(body)) {
				joined.set(body, index);
			}
			const space = /[\t\n\f\r ]+/.exec(body);
			const key = space ? `${body.slice(0, space.index)}\n${body.slice(space.index + space[0].length)}` : null;
			if (!main_core.Type.isNull(key) && !spaced.has(key)) {
				spaced.set(key, index);
			}
			start = source.indexOf('<?', end + 2);
		}
		return {
			values,
			joined,
			spaced
		};
	}
	function commentSpelling(data, spelled) {
		if (spelled.has(data)) {
			return `<!--${data}-->`;
		}
		return data.startsWith('?') ? `<${data}>` : `<!${data}>`;
	}
	function spelledComments(root, source) {
		const texts = new Set();
		const lengths = new Set();
		const walker = document.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
		for (let node = walker.nextNode(); !main_core.Type.isNull(node); node = walker.nextNode()) {
			const text = node.textContent ?? '';
			texts.add(text);
			lengths.add(text.length);
		}
		const spelled = new Set();
		let end = -1;
		for (let opening = source.indexOf('<!--'); opening !== -1; opening = source.indexOf('<!--', opening + 1)) {
			const start = opening + 4;
			if (end < start) {
				end = source.indexOf('-->', start);
				if (end === -1) {
					break;
				}
			}
			if (lengths.has(end - start)) {
				const text = source.slice(start, end);
				if (texts.has(text)) {
					spelled.add(text);
				}
			}
		}
		return spelled;
	}
	function convertElement(element, context, parentTag) {
		const name = element.localName.toLowerCase();
		const isTableCell = tableCells.has(parentTag ?? '');
		if (!supportedElements.has(name)) {
			context.loss('literal-fallback');
			return convertUnsupportedElement(name, element, context, parentTag);
		}
		const attributes = allowedAttributes[name] ?? [];
		for (const attribute of element.attributes) {
			if (!attributes.includes(attribute.name.toLowerCase())) {
				context.loss('metadata-dropped');
			}
		}
		const special = convertSpecialElement(name, element, context, parentTag);
		if (!main_core.Type.isNull(special)) {
			return special;
		}
		if (transparentElements.has(name)) {
			return [...element.childNodes].flatMap(child => convertNode(child, context, name));
		}
		const tag = inlineElements[name] ?? blockElements[name];
		if (!context.supportedTags.has(tag)) {
			return convertWithoutTag(name, element, context, parentTag);
		}
		const spans = cellSpans(name, element, context);
		const content = tableCells.has(name) ? cellContent(element, context) : [...element.childNodes].flatMap(child => convertNode(child, context, name));
		const children = name === 'p' ? withoutClosingBreak(content) : content;
		if (name === 'p' && isTableCell && isOnlyContent(element)) {
			return children;
		}
		return [context.plan(tag, children, '', spans)];
	}
	function convertWithoutTag(name, element, context, parentTag) {
		const inline = tableCells.has(parentTag ?? '') || Object.hasOwn(inlineElements, parentTag ?? '');
		if (name === 'table' || name === 'tr') {
			context.loss('structure-simplified');
			const rows = (name === 'table' ? tableRows(element) : [element]).map(row => childElements(row, tableCells).map(cell => cellContent(cell, context)));
			const lines = tableLines(rows, () => [context.plan('#linebreak')], context.text);
			return inline ? lines : asBlocks(lines, context);
		}
		if (tableCells.has(name)) {
			context.loss('structure-simplified');
			return cellContent(element, context);
		}
		if (Object.hasOwn(inlineElements, name) || name === 'blockquote') {
			context.loss('formatting-dropped');
			const children = [...element.childNodes].flatMap(child => convertNode(child, context, name));
			return name === 'blockquote' && !inline ? asBlocks(children, context) : children;
		}
		context.loss('literal-fallback');
		return context.text(element.outerHTML);
	}
	function childElements(parent, names) {
		return [...parent.children].filter(child => names.has(child.localName.toLowerCase()));
	}
	function tableRows(table) {
		return childElements(table, new Set(['tr', 'thead', 'tbody'])).flatMap(child => child.localName.toLowerCase() === 'tr' ? [child] : childElements(child, new Set(['tr'])));
	}
	function cellContent(cell, context) {
		const name = cell.localName.toLowerCase();
		return withoutClosingBreak([...cell.childNodes].filter(child => !isLayoutBesideBlock(child)).flatMap(child => convertNode(child, context, name)));
	}
	function withoutClosingBreak(plans) {
		return plans.at(-1)?.name === '#linebreak' ? plans.slice(0, -1) : plans;
	}
	function isOnlyContent(element) {
		return areBlank(element.previousSibling, node => node.previousSibling) && areBlank(element.nextSibling, node => node.nextSibling);
	}
	function areBlank(first, next) {
		for (let sibling = first; !main_core.Type.isNull(sibling); sibling = next(sibling)) {
			if (!main_core.Type.isTextNode(sibling) || !isBlank(sibling.textContent ?? '')) {
				return false;
			}
		}
		return true;
	}
	function cellSpans(name, element, context) {
		if (!tableCells.has(name)) {
			return {};
		}
		const spans = {};
		for (const attribute of allowedAttributes[name] ?? []) {
			const value = element.getAttribute(attribute);
			if (main_core.Type.isNull(value)) {
				continue;
			}
			if (!ui_bbcode_parser.CELL_SPAN_REGEX.test(value)) {
				context.loss('metadata-dropped');
			} else if (Number(value) > 1) {
				spans[attribute] = value;
				context.loss('structure-simplified');
			}
		}
		return spans;
	}
	function expandCellSpans(plans, plan) {
		return plans.map(node => expandPlan(node, plan));
	}
	function expandPlan(node, plan) {
		if (node.name === 'table') {
			return {
				...node,
				children: expandRows(node.children, plan)
			};
		}
		return {
			...node,
			attributes: tableCells.has(node.name) ? {} : node.attributes,
			children: expandCellSpans(node.children, plan)
		};
	}
	function expandRows(rows, plan) {
		const covered = [];
		return rows.map(row => {
			if (row.name !== 'tr') {
				return expandPlan(row, plan);
			}
			const cells = [];
			let column = 0;
			const fillCovered = last => {
				for (; column <= last; column++) {
					const slot = covered[column];
					if (slot === undefined || slot.rows === 0) {
						cells.push(plan('td'));
						continue;
					}
					slot.rows -= 1;
					cells.push(plan(slot.name));
				}
			};
			for (const cell of row.children) {
				if (!tableCells.has(cell.name)) {
					cells.push(expandPlan(cell, plan));
					continue;
				}
				fillCovered(firstFreeColumn(covered, column) - 1);
				const colSpan = Number(cell.attributes.colspan ?? 1);
				const rowSpan = Number(cell.attributes.rowspan ?? 1);
				cells.push(expandPlan(cell, plan));
				for (let offset = 0; offset < colSpan; offset++) {
					if (offset > 0) {
						cells.push(plan(cell.name));
					}
					covered[column] = {
						rows: rowSpan - 1,
						name: cell.name
					};
					column += 1;
				}
			}
			fillCovered(lastCoveredColumn(covered, column));
			return {
				...row,
				children: cells
			};
		});
	}
	function firstFreeColumn(covered, from) {
		let column = from;
		while ((covered[column]?.rows ?? 0) > 0) {
			column += 1;
		}
		return column;
	}
	function lastCoveredColumn(covered, from) {
		let column = covered.length - 1;
		while (column >= from && (covered[column]?.rows ?? 0) === 0) {
			column -= 1;
		}
		return column;
	}
	function convertUnsupportedElement(name, element, context, parentTag) {
		if (!hiddenTextElements.has(name)) {
			return context.text(element.outerHTML);
		}
		const text = context.text(`<${name}>${element.textContent ?? ''}</${name}>`);
		return inlineElements[parentTag ?? ''] === undefined ? [context.plan('p', text)] : text;
	}
	function convertSpecialElement(name, element, context, parentTag) {
		const parents = tableParents[name];
		if (parents !== undefined && !parents.includes(parentTag ?? '')) {
			context.loss('literal-fallback');
			return context.text(element.outerHTML);
		}
		if (name === 'br') {
			return [context.plan('#linebreak')];
		}
		if (name === 'img') {
			return convertImage(element, context);
		}
		if (name === 'pre') {
			return convertPre(element, context, parentTag);
		}
		if (name === 'code') {
			context.loss('literal-fallback');
			return context.literal(element.textContent ?? '');
		}
		if (name === 'details') {
			return convertDetails(element, context);
		}
		return null;
	}
	function convertPre(element, context, parentTag) {
		const code = loneCode(element);
		const language = main_core.Type.isNull(code) ? '' : languageOf(code, context);
		const value = preformattedText(code ?? element, context).replace(/\n$/, '');
		if (!context.supportedTags.has('code') || tableCells.has(parentTag ?? '')) {
			context.loss('literal-fallback');
			return context.literal(value);
		}
		return [context.plan('code', context.text(value), language)];
	}
	function loneCode(element) {
		const [only, ...rest] = element.childNodes;
		const isCode = only !== undefined && main_core.Type.isElementNode(only) && only.localName.toLowerCase() === 'code';
		return rest.length === 0 && isCode ? only : null;
	}
	function languageOf(code, context) {
		const classes = code.getAttribute('class');
		const language = classes?.startsWith('language-') ? classes.slice('language-'.length) : '';
		const known = ui_bbcode_parser.CODE_LANGUAGE_REGEX.test(language);
		if (code.attributes.length > (known ? 1 : 0)) {
			context.loss('metadata-dropped');
		}
		return known ? language : '';
	}
	function preformattedText(element, context) {
		let text = '';
		for (const node of element.childNodes) {
			if (main_core.Type.isTextNode(node)) {
				text += node.textContent ?? '';
				continue;
			}
			const name = main_core.Type.isElementNode(node) ? node.localName.toLowerCase() : '';
			if (name === 'br') {
				text += '\n';
				continue;
			}
			context.loss('formatting-dropped');
			if (main_core.Type.isElementNode(node) && !hiddenTextElements.has(name)) {
				text += preformattedText(node, context);
			}
		}
		return text;
	}
	function convertImage(element, context) {
		const attribute = name => element.getAttribute(name) ?? '';
		const size = {};
		for (const name of ['width', 'height']) {
			if (!element.hasAttribute(name)) {
				continue;
			}
			if (ui_bbcode_parser.IMAGE_SIZE_REGEX.test(attribute(name))) {
				size[name] = attribute(name);
			} else {
				context.loss('metadata-dropped');
			}
		}
		return imagePlans(attribute('src'), attribute('alt'), attribute('title'), context, size);
	}
	function asBlocks(children, context) {
		const inline = children.length > 0 && children.every(plan => !isBlockPlan(plan.name));
		return inline && context.supportedTags.has('p') ? [context.plan('p', children)] : children;
	}
	function isBlankPlan(plan) {
		return plan.name === '#linebreak' || plan.name === '#tab' || plan.name === '#text' && isBlank(plan.value);
	}
	function trimBlankEdges(plans) {
		let start = 0;
		let end = plans.length;
		while (start < end && isBlankPlan(plans[start])) {
			start++;
		}
		while (end > start && isBlankPlan(plans[end - 1])) {
			end--;
		}
		return plans.slice(start, end);
	}
	const titleLayout = new Set(['#text', '#tab', 'p']);
	const titleInline = new Set(['#inline', ...Object.values(inlineElements), 'url', 'img']);
	function spoilerTitle(plans) {
		const plain = children => children.every(plan => titleLayout.has(plan.name) && plain(plan.children));
		const text = children => children.map(plan => {
			if (plan.name === '#text') {
				return plan.value;
			}
			if (plan.name === '#linebreak' || plan.name === '#tab') {
				return ' ';
			}
			const inner = plan.name === 'img' ? '' : text(plan.children);
			return titleInline.has(plan.name) ? inner : ` ${inner} `;
		}).join('');
		return {
			title: text(plans).replaceAll(htmlWhitespace, ' ').replace(/^ /, '').replace(/ $/, ''),
			plain: plain(plans)
		};
	}
	function summaryTitle(summary, context) {
		if (summary.attributes.length > 0) {
			context.loss('metadata-dropped');
		}
		const {
			title,
			plain
		} = spoilerTitle(titlePlans(summary));
		if (!plain) {
			context.loss('formatting-dropped');
		}
		return title;
	}
	function titlePlans(element) {
		return [...element.childNodes].map(node => {
			if (main_core.Type.isTextNode(node)) {
				return {
					name: '#text',
					value: node.data,
					attributes: {},
					children: []
				};
			}
			const name = main_core.Type.isElementNode(node) ? node.localName.toLowerCase() : '';
			if (name === 'br') {
				return {
					name: '#linebreak',
					value: '',
					attributes: {},
					children: []
				};
			}
			const children = main_core.Type.isElementNode(node) && !hiddenTextElements.has(name) ? titlePlans(node) : [];
			const block = name === 'p' ? 'p' : '#block';
			return {
				name: lineBoundaries.has(name) ? block : '#inline',
				value: '',
				attributes: {},
				children
			};
		});
	}
	function isSummary(node) {
		return main_core.Type.isElementNode(node) && node.localName.toLowerCase() === 'summary';
	}
	function summaryPlan(summary, context) {
		const children = [...summary.childNodes].flatMap(child => convertNode(child, context, 'summary'));
		return context.plan(SUMMARY_PLAN, children, summaryTitle(summary, context));
	}
	function convertDetails(element, context) {
		const summary = [...element.children].find(child => child.localName.toLowerCase() === 'summary');
		const children = [...element.childNodes].filter(child => child !== summary).flatMap(child => convertNode(child, context, 'details'));
		const title = summary === undefined ? '' : summaryTitle(summary, context);
		if (context.supportedTags.has('spoiler')) {
			return [context.plan('spoiler', trimBlankEdges(children), title)];
		}
		context.loss('structure-simplified');
		context.unwrapped();
		return titled(title, children, context);
	}
	function unwrappedDetailsBody(nodes, context) {
		const summary = nodes.find(node => isSummary(node));
		const children = nodes.filter(node => node !== summary).flatMap(node => convertNode(node, context, 'details'));
		return summary === undefined ? children : titled(summaryTitle(summary, context), children, context);
	}
	function titled(title, children, context) {
		if (title.length === 0) {
			return children;
		}
		if (context.supportedTags.has('p')) {
			return [context.plan('p', context.text(title)), ...asBlocks(children, context)];
		}
		return children.length > 0 ? [...context.text(title), context.plan('#linebreak'), ...children] : context.text(title);
	}

	const linklessTexts = new WeakMap();
	const linkParser = new ui_linkParser.LinkParser();
	const SPELLED_SCHEMES = new Set(['ftp', 'bitrix24', 'skype', 'callto', 'magnet']);
	const SCHEME = /^([a-z][\d+.a-z-]*):/i;
	function linkify(plans, target, planner, release, linkless) {
		const scheme = new ui_bbcode_model.DefaultBBCodeScheme({
			fileTag: 'none'
		});
		return linkifyChildren(plans, target, scheme, {
			planner,
			release,
			linkless
		});
	}
	function linkifyChildren(plans, parent, scheme, planning) {
		const result = [];
		let run = [];
		const flush = () => {
			result.push(...linkifyRun(run, parent, scheme, planning));
			run = [];
		};
		for (const plan of plans) {
			if (plan.name === '#text') {
				run.push(plan);
				continue;
			}
			flush();
			const linked = ui_bbcode_parser.UNLINKED_TAGS.has(plan.name) || plan.children.length === 0 ? plan : {
				...plan,
				children: linkifyChildren(plan.children, plan.name, scheme, planning)
			};
			result.push(linked);
		}
		flush();
		return result;
	}
	function linkifyRun(run, parent, scheme, {
		planner,
		release,
		linkless
	}) {
		if (run.length === 0 || !scheme.isChildAllowed(parent, 'url')) {
			return run;
		}
		const joined = run.map(plan => plan.value).join('');
		const tokens = tokenize(joined);
		if (!tokens.some(token => !main_core.Type.isNull(hrefOf(token)))) {
			linkless.add(joined);
			return run;
		}
		release(run.length);
		const literals = literalRanges(run);
		let literal = 0;
		const isLiteral = (start, end) => {
			while (literal < literals.length && literals[literal][1] <= start) {
				literal++;
			}
			return literal < literals.length && literals[literal][0] < end;
		};
		const result = [];
		let text = '';
		let offset = 0;
		for (const token of tokens) {
			const value = token.value;
			const start = offset;
			const end = start + value.length;
			offset = end;
			const href = tagValueOf(token);
			if (main_core.Type.isNull(href) || !ui_bbcode_parser.isAllowedUrl(href) || isLiteral(start, end)) {
				text += value;
				continue;
			}
			if (text.length > 0) {
				result.push(planner('#text', [], text));
				text = '';
			}
			result.push(planner('url', [planner('#text', [], value)], href));
		}
		if (text.length > 0) {
			result.push(planner('#text', [], text));
		}
		return result;
	}
	function literalRanges(run) {
		const ranges = [];
		let offset = 0;
		for (const plan of run) {
			if (plan.literal) {
				ranges.push([offset, offset + plan.value.length]);
			}
			offset += plan.value.length;
		}
		return ranges;
	}
	function holdsLink(text) {
		return tokenize(text).some(token => !main_core.Type.isNull(hrefOf(token)));
	}
	function tokenize(text) {
		return linkParser.parse(text);
	}
	function tagValueOf(token) {
		const href = hrefOf(token);
		return main_core.Type.isNull(href) ? null : ui_bbcode_parser.encodeTagValue(href);
	}
	function hrefOf(token) {
		if (token.type === 'text') {
			return null;
		}
		const scheme = SCHEME.exec(token.href)?.[1]?.toLowerCase() ?? '';
		if (SPELLED_SCHEMES.has(scheme) && token.href !== token.value) {
			return null;
		}
		return token.href;
	}

	const splitContainerPlans = {
		details: 'spoiler',
		summary: null,
		blockquote: 'quote',
		table: 'table',
		thead: null,
		tbody: null,
		tr: 'tr',
		td: 'td',
		th: 'th',
		div: null,
		center: null,
		p: null
	};
	const splitContainers = Object.keys(splitContainerPlans).join('|');
	const splitContainerMarkers = new RegExp(`<(?:${splitContainers})[\\s>]|</(?:${splitContainers})\\s*>`, 'gi');
	const opaqueMarkup = new RegExp([String.raw`<!--[\s\S]*?(?:-->|$)`, String.raw`<\?[\s\S]*?(?:>|$)`, String.raw`<!\[CDATA\[[\s\S]*?(?:]]>|$)`, String.raw`<(script|style|textarea)[\s>][\s\S]*?(?:<\/\1\s*>|$)`].join('|'), 'gi');
	function readSplitContainerTags(text) {
		const markup = text.replaceAll(opaqueMarkup, match => ' '.repeat(match.length));
		const tags = [];
		for (const match of markup.matchAll(splitContainerMarkers)) {
			const close = match[0].startsWith('</');
			tags.push({
				tag: match[0].replaceAll(/[^a-z]/gi, '').toLowerCase(),
				close
			});
		}
		return tags;
	}

	const underlineTag = /^<(\/?)(ins|u)\s*>$/i;
	function underlinePairs(nodes) {
		const pairs = new Map();
		const open = new Map();
		for (const [index, node] of nodes.entries()) {
			const match = node.type === 'htmlInline' ? underlineTag.exec(node.value) : null;
			if (main_core.Type.isNull(match)) {
				continue;
			}
			const name = match[2].toLowerCase();
			const stack = open.get(name) ?? [];
			open.set(name, stack);
			if (match[1] === '') {
				stack.push(index);
			} else if (stack.length > 0) {
				pairs.set(stack.pop(), index);
			}
		}
		return pairs;
	}

	const layoutWrappers = new Set(['div', 'center', 'p']);
	const openTag = /<[a-z]+(?:\s(?:[^"'>]|"[^"]*"|'[^']*')*)?\/?>/iy;
	const voidElement = /^<(?:br|img)[\s/>]/i;
	const lineBreakElement = /^<br[\s/>]/i;
	const formattingTags = new Set(['b', 'i', 's', 'u', 'url', 'img', 'list', 'quote', 'code', 'icode', 'table', 'spoiler', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
	const headingHosts = new Set(['#root', 'quote', 'spoiler']);
	const visibleValueTags = new Set(['spoiler', 'url']);
	const bracketEntity = /&#9[13];/;
	function lastOpenOf(open, tag) {
		for (let position = open.length - 1; position >= 0; position--) {
			if (open[position].tag === tag) {
				return position;
			}
		}
		return -1;
	}
	function lastContainerOf(plans, from, tag) {
		for (let index = plans.length - 1; index >= from; index--) {
			if (plans[index].name === splitContainerPlans[tag]) {
				return index;
			}
		}
		return -1;
	}
	function markerOf(node, match) {
		const text = match[0];
		return {
			node,
			offset: match.index ?? 0,
			length: text.length,
			tag: text.replaceAll(/[^a-z]/gi, '').toLowerCase(),
			close: text[1] === '/'
		};
	}
	function keepMarker(paired, marker) {
		const list = paired.get(marker.node);
		if (list === undefined) {
			paired.set(marker.node, [marker]);
			return;
		}
		list.push(marker);
	}
	function pairClose(pairing, marker) {
		if ((pairing.opened.get(marker.tag) ?? 0) === 0) {
			return;
		}
		const dropped = pairing.open.splice(lastOpenOf(pairing.open, marker.tag));
		for (const entry of dropped) {
			pairing.opened.set(entry.tag, (pairing.opened.get(entry.tag) ?? 0) - 1);
		}
		if (dropped[0].node !== marker.node) {
			keepMarker(pairing.paired, dropped[0]);
			keepMarker(pairing.paired, marker);
		}
	}
	function containerMarkers(nodes) {
		const pairing = {
			paired: new Map(),
			open: [],
			opened: new Map()
		};
		for (const [node, block] of nodes.entries()) {
			if (block.type !== 'htmlBlock') {
				continue;
			}
			const markup = block.value.replaceAll(opaqueMarkup, text => ' '.repeat(text.length));
			for (const match of markup.matchAll(splitContainerMarkers)) {
				const marker = markerOf(node, match);
				if (marker.close) {
					pairClose(pairing, marker);
					continue;
				}
				pairing.open.push(marker);
				pairing.opened.set(marker.tag, (pairing.opened.get(marker.tag) ?? 0) + 1);
			}
		}
		for (const marker of pairing.open) {
			keepMarker(pairing.paired, marker);
		}
		for (const list of pairing.paired.values()) {
			list.sort((first, second) => first.offset - second.offset);
		}
		return pairing.paired;
	}
	const blankPlans = new Set(['#linebreak', '#tab']);
	function trimmedEdge(plan, trim) {
		if (blankPlans.has(plan.name)) {
			return null;
		}
		if (plan.name !== '#text') {
			return plan;
		}
		const value = trim(plan.value);
		return value.length > 0 ? {
			...plan,
			value
		} : null;
	}
	function trimLeading(plans, trim) {
		for (const [index, plan] of plans.entries()) {
			const edge = trimmedEdge(plan, trim);
			if (!main_core.Type.isNull(edge)) {
				return [edge, ...plans.slice(index + 1)];
			}
		}
		return [];
	}
	function trimEdges(plans) {
		const leading = trimLeading(plans, value => value.trimStart());
		return trimLeading(leading.reverse(), value => value.trimEnd()).reverse();
	}
	function isLineBreakTag(node) {
		return node.type === 'htmlInline' && lineBreakElement.test(node.value);
	}
	function endsWithLineBreak(plans, before) {
		if (plans.length === 0) {
			return before;
		}
		let last = plans.at(-1);
		while (last !== undefined && last.children.length > 0) {
			last = last.children.at(-1);
		}
		return last?.name === '#linebreak';
	}
	const simplifiedPlans = new Set(['table', 'list', 'img', 'url', 'spoiler']);
	function degradationCode(plan) {
		if (simplifiedPlans.has(plan.name)) {
			return 'structure-simplified';
		}
		return plan.name === 'code' ? 'literal-fallback' : 'formatting-dropped';
	}
	class Conversion {
		#input;
		#limits;
		#tags = new Set();
		#rejectLoss;
		#altAttribute;
		#diagnostics = [];
		#lossy = false;
		#created = 1;
		#references = new Set();
		#unwrapped = false;
		#headingHost = true;
		constructor(input, limits, rejectLoss, altAttribute) {
			this.#input = input;
			this.#limits = limits;
			this.#rejectLoss = rejectLoss;
			this.#altAttribute = altAttribute;
		}
		run() {
			try {
				validate(this.#input, this.#limits);
				this.#tags = new Set(this.#input.supportedTags.map(tag => tag.toLowerCase()));
				const {
					parsed
				} = this.#input;
				const nodes = parsed.root.children;
				const {
					kind,
					target
				} = this.#context();
				this.#headingHost = headingHosts.has(target);
				const planned = expandCellSpans(kind === 'inline' && nodes[0]?.type === 'paragraph' ? this.#inlines(nodes[0].children) : this.#blocks(nodes), name => this.#plan(name));
				this.#unusedDefinitions();
				if (nodes.length === 0 && parsed.source.length > 0) {
					this.#lossy = true;
					throw new ConversionRefusal('metadata-dropped', 'unsupported', 'lossy-content');
				}
				const plans = fit(planned, target, {
					text: value => this.#text(value),
					linebreak: () => [this.#plan('#linebreak')],
					loss: plan => this.#loss(degradationCode(plan), null, null)
				});
				const linkless = new Set();
				const linked = this.#tags.has('url') ? linkify(plans, target, (name, children, value) => this.#plan(name, children, value), count => {
					this.#created -= count;
				}, linkless) : plans;
				const root = build(linked, target, this.#limits);
				linklessTexts.set(root, linkless);
				return {
					status: 'converted',
					root,
					kind,
					hasFormatting: this.#hasFormatting(plans),
					lossy: this.#lossy,
					reason: null,
					diagnostics: this.#diagnostics
				};
			} catch (error) {
				if (!(error instanceof ConversionRefusal)) {
					throw error;
				}
				this.#refused(error.code);
				const base = {
					root: null,
					kind: null,
					hasFormatting: false,
					lossy: this.#lossy,
					diagnostics: this.#diagnostics
				};
				if (error.status === 'unsupported') {
					return {
						...base,
						status: 'unsupported',
						reason: error.reason ?? 'capabilities'
					};
				}
				return {
					...base,
					status: error.status,
					reason: null
				};
			}
		}
		#context() {
			const {
				parsed,
				allowBlocks,
				targetTag
			} = this.#input;
			const target = targetTag.toLowerCase();
			if (!['#root', '*', 'quote', 'spoiler', 'td', 'th'].includes(target) || ['td', 'th'].includes(target) && allowBlocks) {
				throw new ConversionRefusal('invalid-context', 'unsupported', 'context');
			}
			const nodes = parsed.root.children;
			const kind = nodes.length === 0 || nodes.length === 1 && nodes[0].type === 'paragraph' ? 'inline' : 'block';
			if (!allowBlocks && kind === 'block') {
				throw new ConversionRefusal('invalid-context', 'unsupported', 'context');
			}
			return {
				kind,
				target
			};
		}
		#hasFormatting(plans) {
			const pending = plans.map(node => ({
				node,
				formatted: this.#unwrapped
			}));
			while (pending.length > 0) {
				const frame = pending.pop();
				const {
					node
				} = frame;
				const formatted = frame.formatted || formattingTags.has(node.name);
				const visible = node.name.startsWith('#') || visibleValueTags.has(node.name);
				const content = node.value.length > 0 || ['#linebreak', '#tab'].includes(node.name);
				if (node.name === 'hr' || formatted && visible && content) {
					return true;
				}
				for (const child of node.children) {
					pending.push({
						node: child,
						formatted
					});
				}
			}
			return false;
		}
		#refused(code) {
			if (!this.#diagnostics.some(diagnostic => diagnostic.code === code)) {
				this.#diagnostics.push({
					code,
					range: null,
					nodeName: null,
					count: 1
				});
			}
		}
		#diagnostic(code, range, nodeName) {
			const index = this.#diagnostics.findIndex(diagnostic => diagnostic.code === code);
			if (index === -1) {
				this.#diagnostics.push({
					code,
					range,
					nodeName,
					count: 1
				});
			} else {
				const reported = this.#diagnostics[index];
				this.#diagnostics[index] = {
					...reported,
					range: reported.range ?? range,
					nodeName: reported.nodeName ?? nodeName,
					count: reported.count + 1
				};
			}
		}
		#loss(code, range, nodeName, reason = 'lossy-content') {
			this.#lossy = true;
			this.#diagnostic(code, range, nodeName);
			if (this.#rejectLoss) {
				throw new ConversionRefusal(code, 'unsupported', reason);
			}
		}
		#plan(name, children = [], value = '', attributes = {}) {
			if (++this.#created > this.#limits.maxBBCodeNodes) {
				throw new ConversionRefusal('output-nodes', 'limit-exceeded');
			}
			if (!name.startsWith('#') && !this.#tags.has(name)) {
				throw new ConversionRefusal('missing-tags', 'unsupported', 'capabilities');
			}
			return {
				name,
				value,
				children,
				attributes
			};
		}
		#text(value) {
			const parts = value.split(/(\t|\r\n?|[\n\u2028\u2029])/);
			return parts.filter(part => part.length > 0).map(part => {
				if (/^[\n\r\u2028\u2029]/.test(part)) {
					return this.#plan('#linebreak');
				}
				if (part === '\t') {
					return this.#plan('#tab');
				}
				return this.#plan('#text', [], this.#bracketed(part));
			});
		}
		#bracketed(value) {
			if (!bracketEntity.test(value)) {
				return value;
			}
			this.#loss('literal-fallback', null, null);
			return decodeText(value);
		}
		#literal(value) {
			return this.#text(value).map(plan => this.#toLiteral(plan));
		}
		#toLiteral(plan) {
			return plan.name === '#text' ? {
				...plan,
				literal: true
			} : plan;
		}
		#inlines(nodes, afterBreak = false) {
			return this.#inlineRun(nodes, underlinePairs(nodes), 0, nodes.length, 0, afterBreak);
		}
		#blockInlines(nodes) {
			const plans = this.#inlines(nodes);
			const last = nodes.at(-1);
			return last !== undefined && isLineBreakTag(last) ? withoutClosingBreak(plans) : plans;
		}
		#inlineRun(nodes, pairs, from, to, depth, afterBreak) {
			const plans = [];
			for (let index = from; index < to; index++) {
				const lineStart = endsWithLineBreak(plans, afterBreak);
				if (nodes[index].type === 'softBreak' && lineStart) {
					continue;
				}
				const close = pairs.get(index) ?? to;
				if (close >= to) {
					plans.push(...this.#inline(nodes[index], lineStart));
					continue;
				}
				if (depth >= this.#limits.maxDepth) {
					throw new ConversionRefusal('depth', 'limit-exceeded');
				}
				const children = this.#inlineRun(nodes, pairs, index + 1, close, depth + 1, lineStart);
				if (this.#tags.has('u')) {
					plans.push(this.#plan('u', children));
				} else {
					this.#loss('formatting-dropped', nodes[index].range, nodes[index].type);
					plans.push(...children);
				}
				index = close;
			}
			return plans;
		}
		#inline(node, lineStart) {
			switch (node.type) {
				case 'text':
					return this.#text(node.value);
				case 'softBreak':
					return this.#text(' ');
				case 'hardBreak':
					return [this.#plan('#linebreak')];
				case 'htmlInline':
					if (voidElement.test(node.value)) {
						return this.#html(node.value, node.range, node.type);
					}
					this.#loss('literal-fallback', node.range, node.type);
					return this.#text(node.value);
				case 'strong':
				case 'emphasis':
				case 'strikethrough':
					return this.#emphasis(node, lineStart);
				case 'inlineCode':
					return this.#inlineCode(node);
				case 'link':
					return this.#link(node, lineStart);
				case 'image':
					return this.#image(node);
				default:
					throw new ConversionRefusal('invalid-source', 'invalid-source');
			}
		}
		#emphasis(node, lineStart) {
			if (node.type === 'strikethrough' && !this.#input.parsed.source.startsWith('~~', node.range.start)) {
				return [...this.#text('~'), ...this.#inlines(node.children), ...this.#text('~')];
			}
			const tag = {
				strong: 'b',
				emphasis: 'i',
				strikethrough: 's'
			}[node.type];
			if (!this.#tags.has(tag)) {
				this.#loss('formatting-dropped', node.range, node.type);
				return this.#inlines(node.children, lineStart);
			}
			return [this.#plan(tag, this.#inlines(node.children, lineStart))];
		}
		#inlineCode(node) {
			if (this.#tags.has('icode')) {
				return [this.#plan('icode', this.#text(node.value))];
			}
			this.#loss('literal-fallback', node.range, node.type);
			let length = 1;
			for (const run of node.value.match(/`+/g) ?? []) {
				length = Math.max(length, run.length + 1);
			}
			const fence = '`'.repeat(length);
			const padding = node.value.startsWith('`') || node.value.endsWith('`') || node.value.startsWith(' ') && node.value.endsWith(' ') && /[^ ]/.test(node.value) ? ' ' : '';
			return this.#literal(`${fence}${padding}${node.value}${padding}${fence}`);
		}
		#unusedDefinitions() {
			const resolved = new Set();
			for (const definition of this.#input.parsed.root.definitions) {
				if (resolved.has(definition.identifier) || !this.#references.has(definition.identifier)) {
					this.#loss('metadata-dropped', definition.range, 'definition');
				}
				resolved.add(definition.identifier);
			}
		}
		#link(node, lineStart) {
			if (!/[<[]/.test(this.#input.parsed.source[node.range.start])) {
				return this.#inlines(node.children);
			}
			this.#reference(node);
			const allowed = this.#url(node.destination, false, node.range, node.type);
			const label = this.#inlines(node.children, lineStart);
			const plain = this.#plain(node.children);
			let result = [];
			if (allowed && this.#tags.has('url')) {
				result = [this.#plan('url', label, ui_bbcode_parser.encodeTagValue(node.destination))];
			} else {
				this.#loss('structure-simplified', node.range, node.type);
				const kept = !allowed && plain === node.destination ? label.map(plan => this.#toLiteral(plan)) : label;
				result = [...kept, ...this.#text(this.#address(allowed, plain, node.destination))];
			}
			if (node.title && node.title !== plain) {
				this.#loss('structure-simplified', node.range, node.type);
				result.push(...this.#text(` (${node.title})`));
			}
			return result;
		}
		#reference(node) {
			if (!main_core.Type.isNull(node.referenceId)) {
				this.#references.add(node.referenceId);
			}
		}
		#image(node) {
			this.#reference(node);
			return imagePlans(node.destination, node.alt, node.title ?? '', this.#fragmentContext(node.range, node.type));
		}
		#address(allowed, label, destination) {
			return allowed && label !== destination ? ` (${destination})` : '';
		}
		#url(destination, image, range, nodeName) {
			if (ui_bbcode_parser.isAllowedUrl(ui_bbcode_parser.encodeTagValue(destination), image)) {
				return true;
			}
			this.#loss('unsafe-url', range, nodeName, 'unsafe-url');
			return false;
		}
		#plain(nodes) {
			return nodes.map(node => {
				if ('value' in node) {
					return node.value;
				}
				if (node.type === 'image') {
					return node.alt;
				}
				if ('children' in node) {
					return this.#plain(node.children);
				}
				return ' ';
			}).join('');
		}
		#blocks(nodes) {
			const root = [];
			const markers = containerMarkers(nodes);
			const stack = [{
				plans: root,
				tag: null,
				depth: 0,
				spoiler: null,
				summary: false
			}];
			for (const [index, node] of nodes.entries()) {
				const frame = stack[stack.length - 1];
				const nodeMarkers = markers.get(index);
				if (node.type !== 'htmlBlock' || nodeMarkers === undefined) {
					this.#place(frame, this.#block(node, frame.tag));
					continue;
				}
				this.#splitBlock(node, nodeMarkers, stack);
			}
			while (stack.length > 1) {
				this.#closeFrame(stack, null);
			}
			return root;
		}
		#splitBlock(node, markers, stack) {
			let cursor = 0;
			let opens = [];
			for (const marker of markers) {
				if (!marker.close && marker.tag !== 'summary') {
					opens.push(marker);
					continue;
				}
				const shell = this.#containerShell(node, this.#piece(node, cursor, marker.offset, opens), stack);
				this.#openContainers(stack, shell, opens);
				opens = [];
				if (!marker.close) {
					const {
						depth
					} = stack[stack.length - 1];
					stack.push({
						plans: [],
						tag: 'summary',
						depth,
						spoiler: null,
						summary: true
					});
					cursor = marker.offset;
					continue;
				}
				if (stack.length > 1) {
					this.#closeFrame(stack, node.range);
				}
				cursor = marker.offset + marker.length;
			}
			const rest = this.#piece(node, cursor, node.value.length, opens);
			this.#openContainers(stack, this.#containerShell(node, rest, stack), opens);
		}
		#piece(node, from, to, opens) {
			let piece = '';
			let cursor = from;
			for (const marker of opens) {
				if (!layoutWrappers.has(marker.tag)) {
					continue;
				}
				openTag.lastIndex = marker.offset;
				const tag = openTag.exec(node.value)?.[0] ?? '';
				if (marker.tag === 'center' || /^<[a-z]+\s+[^\s/>]/i.test(tag)) {
					this.#loss('metadata-dropped', node.range, node.type);
				}
				piece += node.value.slice(cursor, marker.offset);
				cursor = marker.offset + tag.length;
			}
			return piece + node.value.slice(cursor, to);
		}
		#openContainers(stack, shell, markers) {
			const top = stack[stack.length - 1];
			let {
				plans,
				tag,
				depth
			} = top;
			let from = plans.length;
			this.#place(top, shell);
			for (const marker of markers) {
				const index = lastContainerOf(plans, from, marker.tag);
				let spoiler = null;
				if (index !== -1) {
					const children = [...plans[index].children];
					plans[index] = {
						...plans[index],
						children
					};
					if (marker.tag === 'details') {
						spoiler = {
							plans,
							index,
							titled: plans[index].value.length > 0
						};
					}
					plans = children;
					from = 0;
					tag = marker.tag;
					depth++;
				} else if (this.#unwrapsContainer(marker.tag)) {
					tag = marker.tag;
				}
				stack.push({
					plans,
					tag,
					depth,
					spoiler,
					summary: false
				});
				if (depth > this.#limits.maxDepth) {
					throw new ConversionRefusal('depth', 'limit-exceeded');
				}
			}
		}
		#unwrapsContainer(tag) {
			const plan = splitContainerPlans[tag];
			return main_core.Type.isNull(plan) || !this.#tags.has(plan);
		}
		#place(frame, plans) {
			for (const plan of plans) {
				if (plan.name !== SUMMARY_PLAN) {
					frame.plans.push(plan);
					continue;
				}
				const {
					spoiler
				} = frame;
				if (main_core.Type.isNull(spoiler) || spoiler.titled) {
					frame.plans.push(...plan.children);
					continue;
				}
				spoiler.plans[spoiler.index] = {
					...spoiler.plans[spoiler.index],
					value: plan.value
				};
				spoiler.titled = true;
			}
		}
		#closeFrame(stack, range) {
			const frame = stack.pop();
			if (!frame.summary) {
				return;
			}
			const parent = stack[stack.length - 1];
			const {
				spoiler
			} = parent;
			if (main_core.Type.isNull(spoiler) || spoiler.titled) {
				this.#place(parent, frame.plans);
				return;
			}
			const {
				title,
				plain
			} = spoilerTitle(frame.plans);
			if (!plain) {
				this.#loss('formatting-dropped', range, 'htmlBlock');
			}
			spoiler.plans[spoiler.index] = {
				...spoiler.plans[spoiler.index],
				value: title
			};
			spoiler.titled = true;
		}
		#containerShell(node, piece, stack) {
			const source = piece.trimEnd();
			return source.length === 0 ? [] : this.#html(source, node.range, node.type, stack[stack.length - 1].tag);
		}
		#html(source, range, nodeName, parent = null) {
			return convertHtmlFragment(source, parent, this.#fragmentContext(range, nodeName));
		}
		#fragmentContext(range, nodeName) {
			return {
				supportedTags: this.#tags,
				altAttribute: this.#altAttribute,
				plan: (name, children, value, attributes) => this.#plan(name, children, value, attributes),
				text: value => this.#text(value),
				literal: value => this.#literal(value),
				loss: code => this.#loss(code, range, nodeName),
				url: (value, image) => this.#url(value, image, range, nodeName),
				unwrapped: () => {
					this.#unwrapped = true;
				}
			};
		}
		#block(node, htmlParent = null) {
			switch (node.type) {
				case 'paragraph':
					return [this.#plan('p', this.#blockInlines(node.children))];
				case 'heading':
					return this.#heading(node);
				case 'blockquote':
					if (!this.#tags.has('quote')) {
						this.#loss('formatting-dropped', node.range, node.type);
						return this.#blocks(node.children);
					}
					return [this.#plan('quote', this.#hosting(true, () => this.#blocks(node.children)))];
				case 'codeBlock':
					{
						const supported = this.#tags.has('code');
						const language = supported && ui_bbcode_parser.CODE_LANGUAGE_REGEX.test(node.language ?? '') ? node.language : '';
						if (node.info.trim() !== language) {
							this.#loss('metadata-dropped', node.range, node.type);
						}
						const value = this.#literal(node.value.replace(/\n$/, ''));
						if (!supported) {
							this.#loss('literal-fallback', node.range, node.type);
							return [this.#plan('p', value)];
						}
						return [this.#plan('code', value, language)];
					}
				case 'htmlBlock':
					return this.#html(node.value, node.range, node.type, htmlParent);
				case 'thematicBreak':
					if (this.#tags.has('hr')) {
						return [this.#plan('hr')];
					}
					this.#loss('literal-fallback', node.range, node.type);
					return [this.#plan('p', this.#text('---'))];
				case 'list':
					return this.#list(node);
				case 'table':
					return this.#table(node);
				default:
					throw new ConversionRefusal('invalid-source', 'invalid-source');
			}
		}
		#heading(node) {
			const tag = `h${node.level}`;
			if (this.#headingHost && this.#tags.has(tag)) {
				return [this.#plan(tag, this.#blockInlines(node.children))];
			}
			this.#loss('structure-simplified', node.range, node.type);
			const content = this.#blockInlines(node.children);
			if (this.#tags.has(tag)) {
				return [this.#plan('p', content)];
			}
			if (this.#tags.has('b')) {
				return [this.#plan('p', [this.#plan('b', content)])];
			}
			this.#loss('formatting-dropped', node.range, node.type);
			return [this.#plan('p', content)];
		}
		#hosting(host, convert) {
			const outer = this.#headingHost;
			this.#headingHost = host;
			try {
				return convert();
			} finally {
				this.#headingHost = outer;
			}
		}
		#table(node) {
			if (node.align.some(align => !main_core.Type.isNull(align))) {
				this.#loss('metadata-dropped', node.range, node.type);
			}
			if (!['table', 'tr', 'th', 'td'].every(tag => this.#tags.has(tag))) {
				this.#loss('structure-simplified', node.range, node.type);
				const rows = node.children.map(row => row.children.map(cell => this.#blockInlines(cell.children)));
				return [this.#plan('p', tableLines(rows, () => [this.#plan('#linebreak')], value => this.#text(value)))];
			}
			return [this.#plan('table', node.children.map(row => this.#plan('tr', row.children.map(cell => this.#plan(row.header ? 'th' : 'td', this.#blockInlines(cell.children))))))];
		}
		#list(node) {
			const native = this.#tags.has('list') && this.#tags.has('*') && (!node.ordered || node.start === 1);
			if (!native) {
				this.#loss('structure-simplified', node.range, node.type);
			}
			const items = node.children.flatMap((item, index) => {
				const task = main_core.Type.isNull(item.checked) ? '' : `[${item.checked ? 'x' : ' '}] `;
				if (task) {
					this.#loss('literal-fallback', item.range, 'listItem');
				}
				const blocks = this.#hosting(false, () => this.#blocks(item.children));
				if (!native) {
					const prefix = node.ordered ? `${(node.start ?? 1) + index}. ` : '- ';
					return this.#marked(blocks, this.#text(prefix + task));
				}
				const children = blocks[0]?.name === 'p' ? [...blocks[0].children, ...blocks.slice(1)] : [...blocks];
				if (task) {
					children.unshift(...this.#text(task));
				}
				return [this.#plan('*', trimEdges(children))];
			});
			return native ? [this.#plan('list', items, node.ordered ? '1' : '')] : items;
		}
		#marked(blocks, marker) {
			if (blocks[0]?.name === 'p') {
				return [this.#plan('p', [...marker, ...blocks[0].children]), ...blocks.slice(1)];
			}
			return [this.#plan('p', marker), ...blocks];
		}
	}

	class MarkdownToBBCodeConverter {
		#limits;
		#rejectLoss;
		#altAttribute;
		constructor(options = {}) {
			const configured = settings(options);
			this.#limits = configured.limits;
			this.#rejectLoss = configured.rejectLoss;
			this.#altAttribute = configured.altAttribute;
		}
		getLimits() {
			return this.#limits;
		}
		convert(input) {
			return new Conversion(input, this.#limits, this.#rejectLoss, this.#altAttribute).run();
		}
	}

	function hasContent(node) {
		if ('value' in node) {
			return node.value.length > 0;
		}
		if (node.type === 'image') {
			return node.destination.length > 0 || node.alt.length > 0;
		}
		return 'children' in node && node.children.some(child => hasContent(child));
	}
	const HTML_EVIDENCE = /<(?:\/[a-z][^\t\n />]*|img)[\t\n />]/i;
	const INLINE_IMAGE_EVIDENCE = /^<img[\t\n ]/i;
	const INLINE_MARKER = /[&*<[\\_`|~]/;
	const BLOCK_MARKER = /^(?: {0,3}(?:[#+=>-]|\d{1,9}[).](?=[\t ]|$))| {0,3}\t| {4})/m;
	const ESCAPED = /[*\\_`{|}~]/;
	const BRACKET = /[[\]]/;
	const REFERENCE = /^&(?:#\d{1,7}|#[Xx][\dA-Fa-f]{1,6}|[A-Za-z][\dA-Za-z]{1,31});/;
	const WRITTEN_REFERENCE = /^&(?:lt|gt|amp|#9|#32);$/;
	const MAX_REFERENCE_LENGTH = 34;
	function hasMarkdownMarker(source) {
		return INLINE_MARKER.test(source) || BLOCK_MARKER.test(source);
	}
	function hasMarkdownEvidence(root, source, supportedTags = new Set()) {
		return hasFormattingEvidence(root, source, supportedTags) || hasTextSyntax(root, source);
	}
	function lineBefore(source, position) {
		return source.slice(source.lastIndexOf('\n', position - 1) + 1, position);
	}
	function isBlankBefore(source, position) {
		for (let index = position - 1; index >= 0; index--) {
			const character = source[index];
			if (character === '\n') {
				return true;
			}
			if (character !== ' ' && character !== '\t') {
				return false;
			}
		}
		return true;
	}
	const DASH_LINE_CHARACTER = /[\t :\\-]/;
	const EQUALS_LINE_CHARACTER = /[\t =\\]/;
	class LinePrefix {
		#source = '';
		#end = 0;
		#contentStart = -1;
		#onlyDashes = true;
		#onlyEquals = true;
		read(source, position) {
			if (source !== this.#source || position < this.#end) {
				this.#source = source;
				this.#startLine(source.lastIndexOf('\n', position - 1) + 1);
			}
			while (this.#end < position) {
				const character = source[this.#end];
				this.#end += 1;
				if (character === '\n') {
					this.#startLine(this.#end);
					continue;
				}
				if (this.#contentStart === -1 && character !== ' ' && character !== '\t') {
					this.#contentStart = this.#end - 1;
				}
				this.#onlyDashes = this.#onlyDashes && DASH_LINE_CHARACTER.test(character);
				this.#onlyEquals = this.#onlyEquals && EQUALS_LINE_CHARACTER.test(character);
			}
			return this;
		}
		isBlank() {
			return this.#contentStart === -1;
		}
		opensWithEscapedSign() {
			const start = this.#contentStart;
			return start !== -1 && start + 2 <= this.#end && this.#source[start] === '\\' && /[+-]/.test(this.#source[start + 1]);
		}
		hasOnlyDashes() {
			return this.#onlyDashes;
		}
		hasOnlyEquals() {
			return this.#onlyEquals;
		}
		#startLine(start) {
			this.#end = start;
			this.#contentStart = -1;
			this.#onlyDashes = true;
			this.#onlyEquals = true;
		}
	}
	const linePrefix = new LinePrefix();
	function isWrittenEscape(character, source, position) {
		if (ESCAPED.test(character) || BRACKET.test(character)) {
			return true;
		}
		switch (character) {
			case '#':
			case '!':
				return isBlankBefore(source, position);
			case '+':
			case '-':
				{
					const line = linePrefix.read(source, position);
					return line.isBlank() || line.opensWithEscapedSign() || character === '-' && line.hasOnlyDashes();
				}
			case '=':
				return linePrefix.read(source, position).hasOnlyEquals();
			case '.':
			case ')':
				return /^[\t ]*\d+$/.test(lineBefore(source, position));
			default:
				return false;
		}
	}
	function isNeededReference(reference, source, end) {
		switch (reference) {
			case '&amp;':
				return REFERENCE.test(`&${source.slice(end, end + MAX_REFERENCE_LENGTH - 1)}`);
			case '&lt;':
				return /^[!/?A-Za-z]/.test(source.charAt(end));
			case '&gt;':
				return isBlankBefore(source, end - reference.length);
			default:
				return true;
		}
	}
	function pieceAt(source, position, end) {
		const character = source[position];
		if (character === '\\') {
			const written = position + 1 < end && isWrittenEscape(source[position + 1], source, position);
			return [2, written ? 'escaped' : 'foreign'];
		}
		if (character === '&') {
			const reference = REFERENCE.exec(source.slice(position, Math.min(end, position + MAX_REFERENCE_LENGTH)))?.[0] ?? '';
			if (!WRITTEN_REFERENCE.test(reference)) {
				return [1, 'foreign'];
			}
			const needed = isNeededReference(reference, source, position + reference.length);
			return [reference.length, needed ? 'escaped' : 'plain'];
		}
		return [1, ESCAPED.test(character) || character === '<' || character === '>' ? 'foreign' : 'plain'];
	}
	function textSpelling(source, start, end) {
		let spelling = 'plain';
		for (let position = start; position < end;) {
			const [length, piece] = pieceAt(source, position, end);
			if (piece === 'foreign') {
				return piece;
			}
			spelling = piece === 'escaped' ? piece : spelling;
			position += length;
		}
		return spelling;
	}
	function nodeSpelling(node, source) {
		switch (node.type) {
			case 'text':
				return textSpelling(source, node.range.start, node.range.end);
			case 'hardBreak':
				if (source[node.range.start] !== '\\') {
					return 'plain';
				}
				return /^[\t ]/.test(source.slice(node.range.end)) ? 'foreign' : 'escaped';
			case 'inlineCode':
			case 'htmlInline':
				return 'foreign';
			case 'link':
				{
					const opening = source[node.range.start];
					if (opening === '[') {
						return null;
					}
					const address = source.slice(node.range.start + 1, node.range.end - 1);
					return opening === '<' && /["'*[\\\]_`{|}~]/.test(address) ? 'escaped' : 'plain';
				}
			default:
				return null;
		}
	}
	function hasTextSyntax(root, source) {
		let escaped = false;
		const pending = [root];
		while (pending.length > 0) {
			const node = pending.pop();
			const spelling = nodeSpelling(node, source);
			if (spelling === 'foreign') {
				return false;
			}
			escaped ||= spelling === 'escaped';
			if (main_core.Type.isNull(spelling) && 'children' in node) {
				pending.push(...node.children);
			}
		}
		return escaped;
	}
	function hasFormattingEvidence(root, source, supportedTags) {
		const inlineCode = supportedTags.has('icode');
		const pending = [root];
		while (pending.length > 0) {
			const node = pending.pop();
			if (inlineCode && node.type === 'inlineCode' && hasContent(node) || supportedTags.has('hr') && node.type === 'thematicBreak' || isNodeEvidence(node, source) || hasUnderlinePair(node)) {
				return true;
			}
			if ('children' in node) {
				pending.push(...node.children);
			}
		}
		return false;
	}
	function hasUnderlinePair(node) {
		if (!('children' in node)) {
			return false;
		}
		const children = node.children;
		return [...underlinePairs(children)].some(([open, close]) => close > open + 1);
	}
	function isNodeEvidence(node, source) {
		if (node.type === 'strikethrough' && !source.startsWith('~~', node.range.start)) {
			return false;
		}
		if (['heading', 'strong', 'emphasis', 'strikethrough', 'blockquote', 'codeBlock'].includes(node.type)) {
			return hasContent(node);
		}
		if (node.type === 'htmlBlock') {
			return HTML_EVIDENCE.test(node.value);
		}
		if (node.type === 'htmlInline') {
			return INLINE_IMAGE_EVIDENCE.test(node.value);
		}
		if (node.type === 'list') {
			return isListEvidence(node);
		}
		if (node.type === 'table') {
			return hasContent(node);
		}
		return ['link', 'image'].includes(node.type) && /^[![]/.test(source.slice(node.range.start, node.range.end));
	}
	function hasNestedList(item) {
		return item.children.some(child => child.type === 'list' && hasContent(child));
	}
	function isListEvidence(node) {
		let filled = 0;
		for (const item of node.children) {
			if (!main_core.Type.isNull(item.checked) || hasNestedList(item)) {
				return true;
			}
			if (hasContent(item) && ++filled >= 2) {
				return true;
			}
		}
		return false;
	}

	function loss() {
		throw new ConversionRefusal('metadata-dropped', 'unsupported', 'lossy-content');
	}
	function inspect(root, limits) {
		const result = [];
		const stack = [{
			nodes: root.getChildren(),
			target: result,
			depth: 1
		}];
		let count = 1;
		while (stack.length > 0) {
			const frame = stack.pop();
			for (const [index, node] of frame.nodes.entries()) {
				if (isBlockSeparator(frame.nodes, index)) {
					continue;
				}
				const name = node.getName();
				const value = readValue(node);
				const previous = frame.target.at(-1);
				if (name === '#text' && previous?.name === '#text') {
					previous.value += value;
					continue;
				}
				checkStructure(++count, frame.depth, limits);
				const comparable = {
					name,
					value,
					attributes: readAttributes(node),
					children: []
				};
				frame.target.push(comparable);
				stack.push({
					nodes: node.getChildren(),
					target: comparable.children,
					depth: frame.depth + 1
				});
			}
		}
		return result;
	}
	function isBlockSeparator(nodes, index) {
		if (nodes[index].getName() !== '#linebreak') {
			return false;
		}
		return isBlockPlan(nodes[index - 1]?.getName() ?? '') || isBlockPlan(nodes[index + 1]?.getName() ?? '');
	}
	function checkStructure(count, depth, limits) {
		if (count > limits.maxBBCodeNodes) {
			throw new ConversionRefusal('output-nodes', 'limit-exceeded');
		}
		if (depth > limits.maxDepth + planDepthHeadroom) {
			throw new ConversionRefusal('depth', 'limit-exceeded');
		}
	}
	function readAttributes(node) {
		if (!('getAttributes' in node)) {
			return '';
		}
		return Object.entries(node.getAttributes()).map(([key, value]) => `${key}=${String(value)}`).sort().join(' ');
	}
	function readValue(node) {
		if (node.getName() === '#text') {
			return String(node.getContent());
		}
		if ('getValue' in node) {
			return String(node.getValue());
		}
		return '';
	}
	function quoteValues(root) {
		const written = [];
		const stack = [...root.getChildren()];
		while (stack.length > 0) {
			const node = stack.pop();
			stack.push(...node.getChildren());
			if (node.getName().startsWith('#') || !('setValue' in node)) {
				continue;
			}
			const value = String(node.getValue());
			if (!ui_bbcode_parser.WRAPPING_QUOTES_REGEX.test(value)) {
				continue;
			}
			written.push({
				node,
				value
			});
			node.setValue(`"${value}"`);
		}
		return written;
	}
	function stringify(root, limits) {
		const fragments = [];
		let length = 0;
		for (const node of root.getChildren()) {
			const fragment = node.toString();
			length += fragment.length;
			if (length > limits.maxBBCodeLength) {
				throw new ConversionRefusal('output-length', 'limit-exceeded');
			}
			fragments.push(fragment);
		}
		return fragments.join('');
	}
	function isSameTree(before, after) {
		return before.length === after.length && before.every((node, index) => node.name === after[index].name && node.value === after[index].value && node.attributes === after[index].attributes && isSameTree(node.children, after[index].children));
	}
	function holdsReaderLink(root, linkless) {
		const stack = [...root.getChildren()];
		while (stack.length > 0) {
			const node = stack.pop();
			if (node.getName() === '#text') {
				const text = String(node.getContent());
				if (!linkless.has(text) && holdsLink(text)) {
					return true;
				}
				continue;
			}
			if (!ui_bbcode_parser.UNLINKED_TAGS.has(node.getName())) {
				stack.push(...node.getChildren());
			}
		}
		return false;
	}
	function serialize(root, limits, linkify) {
		const before = inspect(root, limits);
		const written = quoteValues(root);
		try {
			const bbcode = stringify(root, limits);
			const scheme = new ui_bbcode_model.DefaultBBCodeScheme({
				fileTag: 'none'
			});
			const parsed = new ui_bbcode_parser.BBCodeParser({
				scheme,
				linkify: false
			}).parse(bbcode);
			const linkless = linklessTexts.get(root) ?? new Set();
			if (!isSameTree(before, inspect(parsed, limits)) || linkify && holdsReaderLink(parsed, linkless)) {
				loss();
			}
			return bbcode;
		} finally {
			for (const {
				node,
				value
			} of written) {
				node.setValue(value);
			}
		}
	}

	function lowerCased(tags) {
		return new Set(main_core.Type.isArray(tags) ? tags.filter(tag => main_core.Type.isString(tag)).map(tag => tag.toLowerCase()) : []);
	}
	class MarkdownPasteConversionProvider {
		#converter;
		#parser;
		constructor(options = {}) {
			this.#converter = new MarkdownToBBCodeConverter(options);
			const limits = this.#converter.getLimits();
			this.#parser = new ui_markdown_parser.MarkdownParser({
				limits: {
					maxSourceLength: limits.maxSourceLength,
					maxNodes: limits.maxMarkdownNodes
				},
				relaxedOrderedNesting: true
			});
		}
		convert(input) {
			const {
				source,
				supportedTags,
				targetTag,
				allowBlocks
			} = input;
			if (!main_core.Type.isString(source)) {
				throw new TypeError('Invalid source');
			}
			if (!hasMarkdownMarker(source)) {
				return {
					status: 'unsupported',
					reason: 'no-evidence'
				};
			}
			const parsed = this.#parser.parse(source);
			if (parsed.status !== 'ok') {
				return {
					status: 'limit-exceeded'
				};
			}
			if (!hasMarkdownEvidence(parsed.root, source, lowerCased(supportedTags))) {
				return {
					status: 'unsupported',
					reason: 'no-evidence'
				};
			}
			const result = this.#converter.convert({
				parsed,
				supportedTags,
				targetTag,
				allowBlocks
			});
			if (result.status === 'converted') {
				return this.#written(result, supportedTags, result.hasFormatting || hasTextSyntax(parsed.root, source));
			}
			if (result.status === 'unsupported') {
				return {
					status: 'unsupported',
					reason: result.reason
				};
			}
			return {
				status: result.status
			};
		}
		#written(result, supportedTags, formatted) {
			if (!formatted) {
				return {
					status: 'unsupported',
					reason: 'no-evidence'
				};
			}
			try {
				const linkify = supportedTags.some(tag => tag.toLowerCase() === 'url');
				return {
					status: 'converted',
					bbcode: serialize(result.root, this.#converter.getLimits(), linkify),
					kind: result.kind,
					hasFormatting: true,
					lossy: result.lossy,
					diagnostics: result.diagnostics
				};
			} catch (error) {
				if (!(error instanceof ConversionRefusal)) {
					throw error;
				}
				return error.status === 'unsupported' ? {
					status: 'unsupported',
					reason: 'lossy-content'
				} : {
					status: 'limit-exceeded'
				};
			}
		}
	}

	exports.MarkdownPasteConversionProvider = MarkdownPasteConversionProvider;
	exports.MarkdownToBBCodeConverter = MarkdownToBBCodeConverter;
	exports.readSplitContainerTags = readSplitContainerTags;

})(this.BX.UI.Markdown.ToBBCode = this.BX.UI.Markdown.ToBBCode || {}, BX, BX.UI.Markdown.Parser, BX.UI.BBCode, BX.UI.BBCode, BX.UI.LinkParser);
//# sourceMappingURL=markdown-to-bbcode.bundle.js.map
