import { Dom, Type } from 'main.core';

export type NumberCodeLinesOptions = Readonly<{
	isPrinted?: (element: Element) => boolean;
}>;

export const CODE_PRINT_LINES_CLASS = 'note-editor-code-block-print';
export const CODE_PRINT_HAS_LINES_CLASS = 'note-editor-code-block--print-lines';

const CODE_BLOCK_SELECTOR = '.ProseMirror .note-editor-code-block';
const DIAGRAM_MODE_CLASS = 'note-editor-code-block--diagram';
const LINE_CLASS = 'note-editor-code-block-print-line';
const NUMBER_CLASS = 'note-editor-code-block-print-number';
const TEXT_CLASS = 'note-editor-code-block-print-text';
// The decorations drawn into the code, which are not its text: the carets and the names of the collaborators.
const WIDGET_SELECTOR = [
	'[contenteditable="false"]',
	'.collaboration-cursor__caret',
	'.collaboration-cursor__label',
	'.collaboration-carets__caret',
	'.collaboration-carets__label',
	'.ProseMirror-yjs-cursor',
].join(', ');

function shallowCopy(element: Element): Element
{
	const copy = element.cloneNode(false) as Element;
	copy.removeAttribute('id');

	return copy;
}

// An element a split left without text, and one that never had it - the trailing break of the editor.
function pruneEmpty(line: DocumentFragment): void
{
	[...line.querySelectorAll('*')].reverse().forEach((element) => {
		if (element.textContent === '')
		{
			Dom.remove(element);
		}
	});
}

// The code of a block as its logical lines, one part for each number of the gutter. A highlight that a line
// break goes through is copied into both lines, so each part keeps its colors.
export function splitCodeLines(code: Element): Array<DocumentFragment>
{
	const lines: Array<DocumentFragment> = [document.createDocumentFragment()];
	// The open ancestors of the line being filled: its fragment and the copies of the highlights around the text.
	let parents: Array<Node> = [lines[0]];

	const add = (node: Node): void => {
		Dom.append(node, parents.at(-1));
	};

	const startLine = (ancestors: ReadonlyArray<Element>): void => {
		const line = document.createDocumentFragment();
		lines.push(line);
		parents = [line];
		for (const ancestor of ancestors)
		{
			const copy = shallowCopy(ancestor);
			add(copy);
			parents.push(copy);
		}
	};

	const addText = (text: Text, ancestors: ReadonlyArray<Element>): void => {
		const parts = text.data.split('\n');
		for (const [index, part] of parts.entries())
		{
			if (index > 0)
			{
				startLine(ancestors);
			}

			if (part !== '')
			{
				add(document.createTextNode(part));
			}
		}
	};

	const walk = (node: Node, ancestors: ReadonlyArray<Element>): void => {
		for (const child of node.childNodes)
		{
			if (child instanceof Text)
			{
				addText(child, ancestors);
			}
			else if (child instanceof Element && !child.matches(WIDGET_SELECTOR))
			{
				const copy = shallowCopy(child);
				add(copy);
				parents.push(copy);
				walk(child, [...ancestors, child]);
				parents.pop();
			}
		}
	};

	walk(code, []);
	lines.forEach((line) => pruneEmpty(line));

	return lines;
}

function createElement<T extends HTMLElement>(tag: string, className: string, ...children: Array<Node | string>): T
{
	const created = document.createElement(tag) as T;
	created.className = className;
	children.forEach((child) => {
		Dom.append(Type.isString(child) ? document.createTextNode(child) : child, created);
	});

	return created;
}

function buildCopy(code: HTMLElement): HTMLPreElement
{
	const lines = splitCodeLines(code).map((part, index) => createElement(
		'span',
		LINE_CLASS,
		createElement('span', NUMBER_CLASS, String(index + 1)),
		createElement('span', TEXT_CLASS, part),
	));
	const copy = createElement<HTMLPreElement>(
		'pre',
		CODE_PRINT_LINES_CLASS,
		createElement('code', code.className, ...lines),
	);
	Dom.attr(copy, { 'aria-hidden': 'true', contenteditable: 'false' });

	return copy;
}

// The gutter numbers the rows of a block that never wraps, and the sheet wraps a long line. The sheet prints a
// copy of the block line by line instead - a number and its line in one row - and the browser wraps it on the
// actual width of the sheet: the number stays by the first row of its line. The copy stands in the wrapper of the
// node view after the pre, outside the content of the editor, which ignores it.
export function numberCodeLinesForPrint(root: Element, options: NumberCodeLinesOptions = {}): () => void
{
	const isPrinted = options.isPrinted ?? (() => true);
	const copies: Array<HTMLPreElement> = [];
	const blocks: Array<Element> = [];

	root.querySelectorAll(CODE_BLOCK_SELECTOR).forEach((block) => {
		const code = block.querySelector<HTMLElement>(':scope > pre > code');
		if (!code || Dom.hasClass(block, DIAGRAM_MODE_CLASS) || !isPrinted(block))
		{
			return;
		}

		try
		{
			const copy = buildCopy(code);
			Dom.insertAfter(copy, code.parentElement);
			copies.push(copy);
			blocks.push(block);
			Dom.addClass(block, CODE_PRINT_HAS_LINES_CLASS);
		}
		catch
		{
			// The block prints without the copy: its lines wrap, without the numbers.
		}
	});

	return () => {
		copies.forEach((copy) => Dom.remove(copy));
		blocks.forEach((block) => Dom.removeClass(block, CODE_PRINT_HAS_LINES_CLASS));
	};
}
