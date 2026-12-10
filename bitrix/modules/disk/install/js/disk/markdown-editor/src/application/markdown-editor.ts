import { Event, Loc } from 'main.core';
import { syntaxTree } from '@codemirror/language';
import { SearchQuery, setSearchQuery } from '@codemirror/search';
import { Compartment, EditorState, type Extension, Prec } from '@codemirror/state';
import { EditorView, keymap, type ViewUpdate } from '@codemirror/view';

import {
	type BlockPosition,
	type LinePosition,
	type MarkdownBlock,
	readTopLevelBlocks,
	type TopLevelBlocks,
} from '../lib/blocks/blocks';
import { IdleParse } from '../lib/idle-parse/idle-parse';
import { markdownLanguage } from '../lib/language/language';
import { basicSetup } from '../lib/setup/setup';
import { editorTheme, type EditorThemeName } from '../lib/theme/theme';

export type MarkdownEditorLineSeparator = '\n' | '\r\n' | '\r';

export type MarkdownEditorOptions = {
	text: string,
	lineSeparator: MarkdownEditorLineSeparator,
	theme: EditorThemeName,
	onChange(): void,
	onActivity(): void,
	onSaveShortcut(): void,
	// the editor scroller has scrolled, by the user or by the code
	onScroll?(): void,
	// the top-level blocks may differ: the parsed tree has grown or the text has changed;
	// the whole document is parsed in the background only when this callback is given
	onBlocksChanged?(): void,
};

export interface MarkdownEditor
{
	getText(): string;
	setTheme(theme: EditorThemeName): void;
	// the text cannot be changed while the page writes it for the last time
	setReadOnly(isReadOnly: boolean): void;
	focus(): void;
	destroy(): void;
	// top-level blocks of the already parsed tree; parsing is not forced
	getTopLevelBlocks(): TopLevelBlocks;
	getFirstVisibleBlock(): BlockPosition | null;
	getFirstVisibleLine(): LinePosition;
	// these change the scroll position only: the selection and the focus stay as they are
	scrollToBlock(position: BlockPosition, offsetPx: number): void;
	scrollToLine(position: LinePosition, offsetPx: number): void;
	// the line of the selection head (from 1) when it is in the visible area of the scroller, otherwise null
	getVisibleCursorLine(): number | null;
	// puts the cursor at the start of the line: the scroll position and the focus stay as they are
	placeCursorAtLine(line: number): void;
}

let hintCounter = 0;

/**
 * The search panel of CodeMirror takes its fields on `keyup` and `change` only: a text pasted with the
 * mouse or put in by the input method would mark nothing until the next key. Every input applies at once.
 */
function commitSearchInput(view: EditorView, event: { target: EventTarget | null }): void
{
	const field = event.target;
	if (!(field instanceof HTMLInputElement) || !['search', 'replace'].includes(field.name))
	{
		return;
	}

	const panel = field.closest('.cm-search');
	if (panel === null)
	{
		return;
	}

	const read = (name: string): HTMLInputElement | null => panel.querySelector(`input[name="${name}"]`);
	const query = new SearchQuery({
		search: read('search')?.value ?? '',
		replace: read('replace')?.value ?? '',
		caseSensitive: read('case')?.checked ?? false,
		regexp: read('re')?.checked ?? false,
		wholeWord: read('word')?.checked ?? false,
	});

	view.dispatch({ effects: setSearchQuery.of(query) });
}

function createExitHint(): HTMLElement
{
	hintCounter++;

	const hint = document.createElement('div');
	hint.id = `disk-md-editor-exit-hint-${hintCounter}`;
	hint.textContent = Loc.getMessage('DISK_MD_EDITOR_FOCUS_EXIT_HINT_ARIA') ?? '';
	hint.hidden = true;

	return hint;
}

function clampFraction(value: number): number
{
	if (!Number.isFinite(value))
	{
		return 0;
	}

	return Math.min(1, Math.max(0, value));
}

function readOnlyExtension(isReadOnly: boolean): Extension
{
	return [EditorState.readOnly.of(isReadOnly), EditorView.editable.of(!isReadOnly)];
}

class CodeMirrorMarkdownEditor implements MarkdownEditor
{
	#view: EditorView | null;
	#hint: HTMLElement;
	#themeCompartment: Compartment = new Compartment();
	#readOnlyCompartment: Compartment = new Compartment();
	#blocks: TopLevelBlocks | null = null;
	#idleParse: IdleParse | null = null;
	#unbindScroll: (() => void) | null = null;

	constructor(container: HTMLElement, options: MarkdownEditorOptions)
	{
		this.#hint = createExitHint();
		container.append(this.#hint);

		const state = EditorState.create({
			// The text is passed as is: line breaks are interpreted by the separator facet only.
			doc: options.text,
			extensions: [
				EditorState.lineSeparator.of(options.lineSeparator),
				Prec.highest(keymap.of([{
					key: 'Mod-s',
					preventDefault: true,
					run: (): boolean => {
						options.onSaveShortcut();

						return true;
					},
				}])),
				basicSetup(),
				markdownLanguage(),
				this.#themeCompartment.of(editorTheme(options.theme)),
				this.#readOnlyCompartment.of(readOnlyExtension(false)),
				EditorView.contentAttributes.of({
					'aria-label': Loc.getMessage('DISK_MD_EDITOR_FIELD_ARIA') ?? '',
					'aria-describedby': this.#hint.id,
				}),
				EditorView.updateListener.of((update: ViewUpdate): void => {
					const isTreeChanged = syntaxTree(update.startState) !== syntaxTree(update.state);
					if (update.docChanged || isTreeChanged)
					{
						this.#blocks = null;
					}

					if (update.docChanged)
					{
						this.#idleParse?.restart();
						options.onChange();
					}

					if (update.docChanged || isTreeChanged)
					{
						options.onBlocksChanged?.();
					}

					if (update.docChanged || update.selectionSet)
					{
						options.onActivity();
					}
				}),
			],
		});

		const view = new EditorView({ state, parent: container });
		Event.bind(view.dom, 'input', (event: InputEvent): void => {
			commitSearchInput(view, event);
		});
		this.#view = view;

		const onScrollOption = options.onScroll;
		if (onScrollOption)
		{
			const onScroll = (): void => onScrollOption();
			Event.bind(view.scrollDOM, 'scroll', onScroll);
			this.#unbindScroll = (): void => Event.unbind(view.scrollDOM, 'scroll', onScroll);
		}

		if (options.onBlocksChanged)
		{
			this.#idleParse = new IdleParse(view);
			this.#idleParse.restart();
		}
	}

	getText(): string
	{
		// sliceDoc joins lines with the configured separator, unlike doc.toString().
		return this.#view?.state.sliceDoc() ?? '';
	}

	setTheme(theme: EditorThemeName): void
	{
		this.#view?.dispatch({
			effects: this.#themeCompartment.reconfigure(editorTheme(theme)),
		});
	}

	setReadOnly(isReadOnly: boolean): void
	{
		this.#view?.dispatch({
			effects: this.#readOnlyCompartment.reconfigure(readOnlyExtension(isReadOnly)),
		});
	}

	focus(): void
	{
		this.#view?.focus();
	}

	getTopLevelBlocks(): TopLevelBlocks
	{
		if (this.#view === null)
		{
			return { blocks: [], complete: true, parsedTo: 0, lineCount: 0 };
		}

		this.#blocks ??= readTopLevelBlocks(this.#view.state);

		return this.#blocks;
	}

	getFirstVisibleBlock(): BlockPosition | null
	{
		const view = this.#view;
		const { blocks } = this.getTopLevelBlocks();
		if (view === null || blocks.length === 0)
		{
			return null;
		}

		const height = this.#getVisibleTopHeight(view);
		// the first block whose bottom is below the top edge, the blocks go down in order
		let low = 0;
		let high = blocks.length;
		while (low < high)
		{
			const middle = Math.floor((low + high) / 2);
			if (this.#getBlockExtent(view, blocks[middle]).bottom <= height)
			{
				low = middle + 1;
			}
			else
			{
				high = middle;
			}
		}

		if (low === blocks.length)
		{
			return { index: blocks.length - 1, fraction: 1 };
		}

		const { top, bottom } = this.#getBlockExtent(view, blocks[low]);

		// the gap between blocks belongs to the start of the next one
		return { index: low, fraction: height < top ? 0 : clampFraction((height - top) / (bottom - top)) };
	}

	getFirstVisibleLine(): LinePosition
	{
		const view = this.#view;
		if (view === null)
		{
			return { line: 1, fraction: 0 };
		}

		const height = this.#getVisibleTopHeight(view);
		const lineBlock = view.lineBlockAtHeight(height);

		return {
			line: view.state.doc.lineAt(lineBlock.from).number,
			fraction: clampFraction((height - lineBlock.top) / lineBlock.height),
		};
	}

	scrollToBlock(position: BlockPosition, offsetPx: number): void
	{
		const view = this.#view;
		const { blocks } = this.getTopLevelBlocks();
		if (view === null || blocks.length === 0)
		{
			return;
		}

		const index = Math.min(blocks.length - 1, Math.max(0, Math.trunc(position.index)));
		const { top, bottom } = this.#getBlockExtent(view, blocks[index]);
		this.#scrollToHeight(view, top + clampFraction(position.fraction) * (bottom - top), offsetPx);
	}

	scrollToLine(position: LinePosition, offsetPx: number): void
	{
		const view = this.#view;
		if (view === null)
		{
			return;
		}

		const { doc } = view.state;
		const lineNumber = Math.min(doc.lines, Math.max(1, Math.trunc(position.line)));
		const lineBlock = view.lineBlockAt(doc.line(lineNumber).from);
		this.#scrollToHeight(view, lineBlock.top + clampFraction(position.fraction) * lineBlock.height, offsetPx);
	}

	getVisibleCursorLine(): number | null
	{
		const view = this.#view;
		if (view === null)
		{
			return null;
		}

		const { head } = view.state.selection.main;
		const lineBlock = view.lineBlockAt(head);
		const scroller = view.scrollDOM;
		const visibleTop = scroller.scrollTop - this.#getDocumentOffset(view);
		const visibleBottom = visibleTop + scroller.clientHeight;
		if (lineBlock.bottom <= visibleTop || lineBlock.top >= visibleBottom)
		{
			return null;
		}

		return view.state.doc.lineAt(head).number;
	}

	placeCursorAtLine(line: number): void
	{
		const view = this.#view;
		if (view === null)
		{
			return;
		}

		const { doc } = view.state;
		const lineNumber = Math.min(doc.lines, Math.max(1, Math.trunc(line) || 1));
		view.dispatch({ selection: { anchor: doc.line(lineNumber).from } });
	}

	// the top of the document in the coordinates of the scrolled content
	#getDocumentOffset(view: EditorView): number
	{
		const scroller = view.scrollDOM;

		return view.documentTop - scroller.getBoundingClientRect().top + scroller.scrollTop;
	}

	// the document height (as used by the height map) at the top edge of the scroller
	#getVisibleTopHeight(view: EditorView): number
	{
		return Math.max(0, view.scrollDOM.scrollTop - this.#getDocumentOffset(view));
	}

	#getBlockExtent(view: EditorView, block: MarkdownBlock): { top: number, bottom: number }
	{
		return {
			top: view.lineBlockAt(block.from).top,
			bottom: view.lineBlockAt(block.to).bottom,
		};
	}

	#scrollToHeight(view: EditorView, height: number, offsetPx: number): void
	{
		const scroller = view.scrollDOM;
		scroller.scrollTop = Math.max(0, this.#getDocumentOffset(view) + height - offsetPx);
	}

	destroy(): void
	{
		if (this.#view === null)
		{
			return;
		}

		this.#idleParse?.destroy();
		this.#idleParse = null;
		this.#unbindScroll?.();
		this.#unbindScroll = null;
		this.#blocks = null;
		this.#view.destroy();
		this.#view = null;
		this.#hint.remove();
	}
}

export function createMarkdownEditor(container: HTMLElement, options: MarkdownEditorOptions): MarkdownEditor
{
	return new CodeMirrorMarkdownEditor(container, options);
}
