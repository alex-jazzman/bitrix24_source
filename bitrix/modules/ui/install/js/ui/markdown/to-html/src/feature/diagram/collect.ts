import { Type } from 'main.core';
import { type HtmlFormatter } from 'ui.bbcode.formatter.html-formatter';

export type DiagramSlot = {
	readonly element: HTMLElement;
	readonly source: string;
};

type CodeNode = {
	getValue(): string;
	getTextContent(): string;
};

type AfterOptions = {
	node: CodeNode;
	element: unknown;
};

type CodeFormatter = {
	runAfter(options: AfterOptions): unknown;
};

const DIAGRAM_LANGUAGE = 'mermaid';

/**
 * Records the code blocks of diagrams this formatter instance produces, leaving no trace in the markup.
 * Returns take(): the slots recorded since the previous call, in document order.
 */
export function trackDiagrams(formatter: HtmlFormatter): () => DiagramSlot[]
{
	let slots: DiagramSlot[] = [];
	const codeFormatter = findCodeFormatter(formatter);
	if (codeFormatter === null)
	{
		// Diagrams are optional: an unexpected html-formatter leaves them as code, Markdown still renders.
		return (): DiagramSlot[] => [];
	}

	// An own property shadows the prototype method on this instance only: other formatters keep theirs.
	const runAfter = codeFormatter.runAfter.bind(codeFormatter);
	codeFormatter.runAfter = (options: AfterOptions): unknown => {
		const element = runAfter(options);
		const language = String(options.node.getValue() ?? '').toLowerCase();
		if (language === DIAGRAM_LANGUAGE && element instanceof HTMLElement)
		{
			slots.push({ element, source: options.node.getTextContent() });
		}

		return element;
	};

	return (): DiagramSlot[] => {
		const taken = slots;
		slots = [];

		return taken;
	};
}

// Guards against a formatter set without the code formatter of html-formatter.
function findCodeFormatter(formatter: HtmlFormatter): CodeFormatter | null
{
	const codeFormatter = formatter.getNodeFormatters().get('code');

	return Type.isFunction(codeFormatter?.runAfter) ? codeFormatter as CodeFormatter : null;
}
