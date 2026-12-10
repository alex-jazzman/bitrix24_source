import { syntaxTree, syntaxTreeAvailable } from '@codemirror/language';
import { type EditorState } from '@codemirror/state';

type SyntaxNode = ReturnType<typeof syntaxTree>['topNode'];

export type MarkdownBlockType = 'heading' | 'paragraph' | 'list' | 'blockquote' | 'code' | 'diagram'
	| 'table' | 'rule' | 'html';

export type MarkdownBlock = {
	type: MarkdownBlockType,
	from: number,
	to: number,
	fromLine: number,
	toLine: number,
};

export type TopLevelBlocks = {
	blocks: MarkdownBlock[],
	complete: boolean,
	// the document position up to which the syntax tree is parsed
	parsedTo: number,
	lineCount: number,
};

// a position inside a block, the fraction (0..1) is taken by height
export type BlockPosition = {
	index: number,
	fraction: number,
};

// a position inside a line, the fraction (0..1) is taken by height
export type LinePosition = {
	line: number,
	fraction: number,
};

const BLOCK_TYPES: Record<string, MarkdownBlockType> = {
	ATXHeading1: 'heading',
	ATXHeading2: 'heading',
	ATXHeading3: 'heading',
	ATXHeading4: 'heading',
	ATXHeading5: 'heading',
	ATXHeading6: 'heading',
	SetextHeading1: 'heading',
	SetextHeading2: 'heading',
	Paragraph: 'paragraph',
	BulletList: 'list',
	OrderedList: 'list',
	Blockquote: 'blockquote',
	CodeBlock: 'code',
	FencedCode: 'code',
	Table: 'table',
	HorizontalRule: 'rule',
	HTMLBlock: 'html',
	ProcessingInstructionBlock: 'html',
};

function isDiagramFence(state: EditorState, node: SyntaxNode): boolean
{
	const info = node.getChild('CodeInfo');
	if (info === null)
	{
		return false;
	}

	// The server renderer takes the language from the first word of the info string, case-sensitive.
	const language = state.sliceDoc(info.from, info.to).trim().split(/\s/)[0];

	return language === 'mermaid';
}

function blockType(state: EditorState, node: SyntaxNode): MarkdownBlockType | null
{
	const type = BLOCK_TYPES[node.name] ?? null;
	if (type === 'code' && node.name === 'FencedCode' && isDiagramFence(state, node))
	{
		return 'diagram';
	}

	return type;
}

/**
 * Reads the top-level blocks of the already parsed part of the syntax tree, without forcing a parse.
 */
export function readTopLevelBlocks(state: EditorState): TopLevelBlocks
{
	const tree = syntaxTree(state);
	const complete = syntaxTreeAvailable(state, state.doc.length);
	const parsedTo = complete ? state.doc.length : Math.min(tree.length, state.doc.length);
	const blocks: MarkdownBlock[] = [];

	for (let node = tree.topNode.firstChild; node !== null; node = node.nextSibling)
	{
		// the last node of an incomplete tree may continue past the parsed boundary (a list, a quote)
		if (!complete && (node.nextSibling === null || node.to >= parsedTo))
		{
			break;
		}

		const type = blockType(state, node);
		if (type === null)
		{
			continue;
		}

		blocks.push({
			type,
			from: node.from,
			to: node.to,
			fromLine: state.doc.lineAt(node.from).number,
			toLine: state.doc.lineAt(node.to).number,
		});
	}

	return {
		blocks,
		complete,
		parsedTo,
		lineCount: state.doc.lines,
	};
}
