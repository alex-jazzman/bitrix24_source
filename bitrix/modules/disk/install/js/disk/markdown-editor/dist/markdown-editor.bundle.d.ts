/* eslint-disable */
type MarkdownEditorOptions = {
	text: string;
	lineSeparator: MarkdownEditorLineSeparator;
	theme: EditorThemeName;
	onChange(): void;
	onActivity(): void;
	onSaveShortcut(): void;
	onScroll?(): void;
	onBlocksChanged?(): void;
};

type MarkdownEditorLineSeparator = '\n' | '\r\n' | '\r';

type EditorThemeName = 'light' | 'dark';

interface MarkdownEditor {
	getText(): string;
	setTheme(theme: EditorThemeName): void;
	setReadOnly(isReadOnly: boolean): void;
	focus(): void;
	destroy(): void;
	getTopLevelBlocks(): TopLevelBlocks;
	getFirstVisibleBlock(): BlockPosition | null;
	getFirstVisibleLine(): LinePosition;
	scrollToBlock(position: BlockPosition, offsetPx: number): void;
	scrollToLine(position: LinePosition, offsetPx: number): void;
	getVisibleCursorLine(): number | null;
	placeCursorAtLine(line: number): void;
}

type TopLevelBlocks = {
	blocks: MarkdownBlock[];
	complete: boolean;
	parsedTo: number;
	lineCount: number;
};

type MarkdownBlock = {
	type: MarkdownBlockType;
	from: number;
	to: number;
	fromLine: number;
	toLine: number;
};

type MarkdownBlockType = 'heading' | 'paragraph' | 'list' | 'blockquote' | 'code' | 'diagram' | 'table' | 'rule' | 'html';

type BlockPosition = {
	index: number;
	fraction: number;
};

type LinePosition = {
	line: number;
	fraction: number;
};

declare namespace BX.Disk.MarkdownEditor {
	function createMarkdownEditor(container: HTMLElement, options: MarkdownEditorOptions): MarkdownEditor;
}
