import { Type } from 'main.core';
import {
	$getSelection, $isRangeSelection, $isElementNode, $isDecoratorNode, $isTextNode, $isParagraphNode,
	$createParagraphNode,
	$addUpdateTag, $flushSyncAfterUpdate,
	PASTE_COMMAND, UNDO_COMMAND, REDO_COMMAND, CLEAR_HISTORY_COMMAND, BLUR_COMMAND,
	KEY_DOWN_COMMAND, isExactShortcutMatch,
	COMMAND_PRIORITY_NORMAL, COMMAND_PRIORITY_CRITICAL, HISTORY_MERGE_TAG, HISTORY_PUSH_TAG, PASTE_TAG,
	type EditorState, type LexicalNode, type RangeSelection,
} from 'ui.lexical.core';
import { $insertGeneratedNodes } from 'ui.lexical.clipboard';
import { objectKlassEquals } from 'ui.lexical.utils';

import { $importFromBBCode } from '../../bbcode';
import { hasCommandModifier } from '../../helpers/platform-shortcut';
import { BasePlugin } from '../base-plugin';
import { markdownPasteLimits } from './limits';
import { $insertMarkdownSource } from './insert-markdown-source';
import { $getMarkdownPasteContext } from './paste-context';
import { $prepareMarkdownPaste, type PreparedMarkdownPaste } from './prepare-paste';
import { type MarkdownOptions } from './types';
import { MARKDOWN_PASTE_SOURCE_TAG } from './update-tags';

/**
 * How long a plain text paste request stays valid. The paste of the shortcut follows its key-down at
 * once; the window is what keeps a request from outliving a paste that never came -- a context menu
 * paste much later is an ordinary one.
 */
const PLAIN_TEXT_PASTE_WINDOW = 1000;

type PasteOperation = {
	prepared: PreparedMarkdownPaste;
	state: EditorState | null;
	finish: () => boolean;
};

function $collapseSource(operation: PasteOperation): void
{
	const selection = $getSelection();
	if (!$isRangeSelection(selection) || selection.isCollapsed()
		|| selection.getTextContent() !== operation.prepared.source)
	{
		return;
	}

	// the source commit left its text to the conversion, so the transforms it skipped run now
	selection.getNodes().forEach((node: LexicalNode) => {
		if ($isTextNode(node))
		{
			node.markDirty();
		}
	});
	const { key, offset, type } = selection.isBackward() ? selection.anchor : selection.focus;
	selection.anchor.set(key, offset, type);
	selection.focus.set(key, offset, type);
}

export class MarkdownPlugin extends BasePlugin
{
	#operation: PasteOperation | null = null;
	#plainTextPasteAt = 0;

	static getName(): string
	{
		return 'Markdown';
	}

	static getPeerDependencies(): string[]
	{
		return ['Code', 'Spoiler', 'Link', 'History'];
	}

	afterInit(): void
	{
		const options = this.#getOptions();
		if (!options)
		{
			return;
		}

		const lexical = this.getLexicalEditor();
		this.cleanUpRegister(
			// critical priority so that every key-down is seen: a shortcut of another plugin reports
			// itself as handled, which ends the dispatch and would leave a stale request behind
			lexical.registerCommand(KEY_DOWN_COMMAND, (event) => {
				this.#plainTextPasteAt = this.#isPlainTextPasteShortcut(event) ? Date.now() : 0;

				return false;
			}, COMMAND_PRIORITY_CRITICAL),
			lexical.registerCommand(PASTE_COMMAND, (event) => {
				const plainTextPaste = Date.now() - this.#plainTextPasteAt < PLAIN_TEXT_PASTE_WINDOW;
				this.#plainTextPasteAt = 0;
				// a paste may come before the deferred conversion of the previous one, whose source is
				// still selected and waiting to be replaced: the caret goes back first, so this paste
				// follows that source instead of wiping it
				if (this.#operation)
				{
					this.#releaseSourceWithinPaste(this.#operation);
				}

				this.#cancel();
				// closing the batch publishes onChange, and a subscriber may take the editor apart from
				// inside it: past this point there is nothing left to paste into
				if (this.isDestroyed())
				{
					return false;
				}

				if (plainTextPaste)
				{
					return false;
				}

				if (!objectKlassEquals(event, ClipboardEvent))
				{
					return false;
				}

				let prepared: PreparedMarkdownPaste | null = null;
				try
				{
					prepared = $prepareMarkdownPaste(event, this.getEditor(), options);
				}
				catch (error)
				{
					console.error('TextEditor: MarkdownPlugin: prepare-failed', error);

					return false;
				}

				return prepared ? this.#insert(event, prepared) : false;
			}, COMMAND_PRIORITY_NORMAL),
			lexical.registerUpdateListener(({ editorState, tags, dirtyElements, dirtyLeaves }) => {
				if (this.#operation && tags.has(MARKDOWN_PASTE_SOURCE_TAG))
				{
					this.#operation.state = editorState;
				}
				else if (this.#operation?.state && dirtyElements.size === 0 && dirtyLeaves.size === 0)
				{
					const previous = this.#operation.state.read(() => $getSelection());
					const current = editorState.read(() => $getSelection());
					if (previous && current && previous.is(current))
					{
						this.#operation.state = editorState;
					}
					else
					{
						this.#operation.state = null;
					}
				}
				else if (this.#operation)
				{
					this.#operation.state = null;
				}
			}),
			lexical.registerCommand(BLUR_COMMAND, () => {
				this.#invalidate();

				return false;
			}, COMMAND_PRIORITY_CRITICAL),
			...([UNDO_COMMAND, REDO_COMMAND, CLEAR_HISTORY_COMMAND] as const).map((command) => {
				return lexical.registerCommand(command, () => {
					this.#invalidate();

					return false;
				}, COMMAND_PRIORITY_CRITICAL);
			}),
			() => this.#cancel(),
		);
	}

	/**
	 * Ctrl+Shift+V, Cmd+Shift+V and the Safari spelling of the same request, Opt+Shift+Cmd+V, matched
	 * by the physical key: on a non-Latin layout the very same key reports event.key of that layout,
	 * and isExactShortcutMatch falls back to event.code for it.
	 */
	#isPlainTextPasteShortcut(event: KeyboardEvent): boolean
	{
		return hasCommandModifier(event)
			&& (
				isExactShortcutMatch(event, 'v', { ctrlKey: true, shiftKey: true })
				|| isExactShortcutMatch(event, 'v', { metaKey: true, shiftKey: true })
				|| isExactShortcutMatch(event, 'v', { metaKey: true, shiftKey: true, altKey: true })
			);
	}

	#getOptions(): Required<MarkdownOptions> | null
	{
		const options = this.getEditor().getOption<MarkdownOptions>('markdown', {});
		if (!Type.isPlainObject(options) || options.enabled !== true)
		{
			return null;
		}

		const maxSourceLength = options.maxSourceLength ?? markdownPasteLimits.maxSourceLength;
		if (!Type.isInteger(maxSourceLength) || maxSourceLength < 1
			|| maxSourceLength > markdownPasteLimits.maxSourceLength)
		{
			console.error('TextEditor: MarkdownPlugin: invalid-source-limit');

			return null;
		}

		if (!Type.isFunction(options.converter?.convert) || !this.getEditor().getPlugin('History'))
		{
			console.error('TextEditor: MarkdownPlugin: converter-or-history-missing');

			return null;
		}

		return { enabled: true, maxSourceLength, converter: options.converter! };
	}

	#insert(event: ClipboardEvent, prepared: PreparedMarkdownPaste): boolean
	{
		const finish = this.getEditor().beginContentChangeBatch();
		if (!finish)
		{
			return false;
		}

		if (!this.#commitSource(prepared))
		{
			finish();

			return false;
		}

		const operation: PasteOperation = { prepared, finish, state: null };
		this.#operation = operation;
		event.preventDefault();

		// the operation gets its terminator before anything may throw: every path out of #convert
		// ends in #cancel(), so the batch closes no matter how the commits below end
		//
		// the two phases are the point, not an implementation detail: the source lands in a commit of
		// its own, so Undo first gives back the Markdown the user pasted and only then the document as
		// it was. Anything committed in between belongs to someone else and cancels the conversion
		this.registerTimeout(() => this.#convert(operation), 0);

		return true;
	}

	/**
	 * Commits the pasted source into the update the handler of PASTE_COMMAND already runs inside, and
	 * says whether it landed.
	 *
	 * A nested update would be queued and run only after the handler returns, so its outcome could no
	 * longer be told from a paste the plugin never took -- and the paste would be claimed either way.
	 * Nothing is lost by committing here: lexical merges a nested update into the commit being built
	 * rather than giving it one of its own, tags included. The failure is caught where it happens,
	 * which keeps lexical from discarding the whole commit of the paste.
	 */
	#commitSource(prepared: PreparedMarkdownPaste): boolean
	{
		try
		{
			const selection = $getSelection();
			if (!$isRangeSelection(selection))
			{
				return false;
			}

			$addUpdateTag(PASTE_TAG);
			$addUpdateTag(HISTORY_PUSH_TAG);
			$addUpdateTag(MARKDOWN_PASTE_SOURCE_TAG);
			$flushSyncAfterUpdate();
			$insertMarkdownSource(selection, prepared.source);

			return true;
		}
		catch (error)
		{
			console.error('TextEditor: MarkdownPlugin: insert-failed', error);

			return false;
		}
	}

	#convert(operation: PasteOperation): void
	{
		if (this.#operation !== operation)
		{
			return;
		}

		// a destroyed plugin never gets here: registerTimeout drops the deferred body on destroy, and
		// the cleanup of afterInit cancels the operation, so both guards below are about a live editor
		const editor = this.getEditor();
		const lexical = this.getLexicalEditor();
		if (!editor.isEditable() || editor.isComposing()
			|| lexical.getEditorState() !== operation.state)
		{
			this.#releaseSource(operation);
			this.#cancel();

			return;
		}

		let converted = false;
		try
		{
			lexical.update(() => {
				const selection = $getSelection();
				if (!$isRangeSelection(selection) || selection.getTextContent() !== operation.prepared.source)
				{
					return;
				}

				const context = $getMarkdownPasteContext(selection, editor.getSchemeValidation());
				if (!context)
				{
					return;
				}

				const nodes = $importFromBBCode(operation.prepared.bbcode, editor, operation.prepared.kind === 'block');
				this.#preserveTrailingParagraph(nodes, selection, operation.prepared.source);
				if (this.#acceptNodes(nodes, context.targetTag))
				{
					$insertGeneratedNodes(lexical, nodes, this.#separateHead(nodes, selection, operation.prepared.source));
					converted = true;
				}
			}, {
				discrete: true,
				tag: [PASTE_TAG, HISTORY_PUSH_TAG, 'markdown-paste-converted'],
			});
		}
		catch (error)
		{
			// a listener of the commit may throw past lexical's own onError; the paste fails, the editor does not
			console.error('TextEditor: MarkdownPlugin: convert-failed', error);
		}

		if (!converted)
		{
			this.#releaseSource(operation);
		}

		this.registerTimeout(() => {
			if (this.#operation === operation)
			{
				this.#cancel();
			}
		}, 0);
	}

	/**
	 * $insertMarkdownSource leaves the pasted source selected so that the conversion replaces it. Every
	 * path that refuses the conversion owes the caret back: a range left over the paste is wiped by the
	 * next key the user presses.
	 */
	#releaseSource(operation: PasteOperation): void
	{
		this.getLexicalEditor().update(() => $collapseSource(operation), { tag: HISTORY_MERGE_TAG });
	}

	/**
	 * The same caret return from the handler of PASTE_COMMAND, which already runs inside an active
	 * update: the commit being built is the one to write into, and it takes no tag of its own -- a
	 * history-merge tag would land on the commit of the paste itself, and the editor drops such a
	 * commit whole, text and all. The caret has to be back before the source of this paste is
	 * committed, so the write is direct rather than queued as a nested update.
	 */
	#releaseSourceWithinPaste(operation: PasteOperation): void
	{
		$collapseSource(operation);
	}

	/**
	 * Lexical merges the first inserted block into the block of the caret. A leading blank line of
	 * the source, which the conversion drops, and a leaf block such as code start a block of their
	 * own there instead; a leading single line break starts a line.
	 */
	#separateHead(nodes: LexicalNode[], selection: RangeSelection, source: string): RangeSelection
	{
		const start = selection.isBackward() ? selection.focus : selection.anchor;
		const node = start.getNode();
		const hasHead = $isTextNode(node)
			? start.offset > 0 || Boolean(node.getPreviousSibling())
			: $isElementNode(node) && start.offset > 0;
		if (!hasHead)
		{
			return selection;
		}

		const [first] = nodes;
		const isLeafBlock = $isElementNode(first) && !first.isInline() && !$isParagraphNode(first)
			&& first.getChildren().every((child: LexicalNode) => !$isElementNode(child) || child.isInline());
		if (isLeafBlock || /^(?:[\t ]*\n){2}/.test(source))
		{
			selection.removeText();
			selection.insertParagraph();
		}
		else if (/^[\t ]*\n/.test(source))
		{
			selection.removeText();
			selection.insertLineBreak();
		}

		return $getSelection() as RangeSelection;
	}

	/**
	 * Lexical merges the last inserted block with the text after the caret. A leaf block keeps it
	 * apart in a paragraph of its own, and so does a trailing blank line of the source, which the
	 * conversion drops.
	 */
	#preserveTrailingParagraph(nodes: LexicalNode[], selection: RangeSelection, source: string): void
	{
		const last = nodes[nodes.length - 1];
		const isBlock = ($isElementNode(last) || $isDecoratorNode(last)) && !last.isInline();
		const endsWithBlankLine = /(?:\n[\t ]*){2}$/.test(source);
		if ((!isBlock || $isParagraphNode(last)) && !endsWithBlankLine)
		{
			return;
		}

		const end = selection.isBackward() ? selection.anchor : selection.focus;
		const node = end.getNode();
		const hasTail = $isTextNode(node)
			? end.offset < node.getTextContentSize() || Boolean(node.getNextSibling())
			: $isElementNode(node) && end.offset < node.getChildrenSize();
		if (!hasTail)
		{
			return;
		}

		if (!isBlock)
		{
			nodes.splice(0, nodes.length, $createParagraphNode().append(...nodes));
		}

		nodes.push($createParagraphNode());
	}

	#acceptNodes(nodes: LexicalNode[], targetTag: string): boolean
	{
		const scheme = this.getEditor().getSchemeValidation();
		if (nodes.some((node) => $isElementNode(node) && !node.isInline() && !scheme.isNodeAllowed(targetTag, node)))
		{
			return false;
		}

		const pending = [...nodes];
		let count = 0;
		while (pending.length > 0)
		{
			const node = pending.pop()!;
			if (++count > markdownPasteLimits.maxLexicalNodes)
			{
				return false;
			}

			if ($isElementNode(node))
			{
				const children = node.getChildren();
				if (count + pending.length + children.length > markdownPasteLimits.maxLexicalNodes)
				{
					return false;
				}

				for (const child of children)
				{
					pending.push(child);
				}
			}
		}

		return nodes.length > 0;
	}

	#invalidate(): void
	{
		if (this.#operation)
		{
			this.#operation.state = null;
		}
	}

	/**
	 * Closes the batch of the operation and reads the answer of its terminator: false means the batch
	 * was taken by the watchdog of the editor, which has already published the pasted source the way
	 * it stands -- as Markdown no one has converted yet. The conversion still goes through, but it is
	 * a second change to a subscriber rather than a part of this paste, so a host that saves on
	 * onChange keeps a revision of the raw source. Nothing here can take that revision back; what the
	 * plugin owes is to say so instead of passing the publication of the editor off as its own.
	 *
	 * A destroy of the editor takes the batch the same way, and there it is no mishap: the editor
	 * publishes the source as the last change because it is the last content there will be.
	 */
	#cancel(): void
	{
		const operation = this.#operation;
		this.#operation = null;
		if (operation && !operation.finish() && !this.isDestroyed())
		{
			console.warn(
				'TextEditor: MarkdownPlugin: the batch of the paste was closed by the editor itself; '
				+ 'the unconverted source has been published as a change of its own.',
			);
		}
	}
}
