import { Extension } from '@tiptap/core';
import { NodeSelection, Plugin, PluginKey } from '@tiptap/pm/state';
import { indentListItem, outdentListItem, resolveListItemType } from '../utils/editor-commands';

const TAB_INDENT_PLUGIN_KEY = new PluginKey('noteTabIndent');

const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta']);

// 4 non-breaking spaces — survives markdown roundtrip; plain spaces collapse or
// trigger indented-code-block in marked(gfm).
const INDENT = '\u00a0\u00a0\u00a0\u00a0';

const FOCUSABLE_SELECTOR = [
	'a[href]',
	'button:not([disabled])',
	'input:not([disabled])',
	'select:not([disabled])',
	'textarea:not([disabled])',
	'[tabindex]:not([tabindex="-1"])',
	'[contenteditable="true"]',
	'audio[controls]',
	'video[controls]',
	'summary',
].join(',');

// Skip visibility:hidden / inert / aria-hidden elements — browsers won't focus them,
// so target.focus() would be a no-op and the focus trap would persist.
function isReachable(el)
{
	if (el.getClientRects().length === 0 || el.closest('[hidden], [inert], [aria-hidden="true"]'))
	{
		return false;
	}

	return window.getComputedStyle(el).visibility !== 'hidden';
}

// DOM-order approximation of tab sequence; positive tabindex reordering not accounted for
// (none expected in this UI by a11y convention).
function focusableOutsideEditor(root, direction)
{
	const all = Array.from(document.querySelectorAll(FOCUSABLE_SELECTOR));
	const visible = all.filter((el) => !root.contains(el) && isReachable(el));

	if (direction === 'forward')
	{
		return visible.find(
			(el) => root.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING,
		) ?? null;
	}

	// backward: last element preceding the root in DOM order
	let result = null;
	for (const el of visible)
	{
		if (root.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING)
		{
			result = el;
		}
	}

	return result;
}

function selectedNodeHasFocusableContent(editor)
{
	const { selection } = editor.state;
	if (!(selection instanceof NodeSelection))
	{
		return false;
	}

	const selectedNode = editor.view.nodeDOM(selection.from);

	return selectedNode instanceof HTMLElement && selectedNode.querySelector(FOCUSABLE_SELECTOR) !== null;
}

// The step back from the text is a step inside the editor: the title of the article and the toolbar
// stand between the text and the rest of the page, and a walk that jumps over them to the page behind
// leaves the editor's own controls reachable only by going out and coming back the long way.
function focusableBeforeEditable(root, editable)
{
	const inside = Array.from(root.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
		(el) => el !== editable
			&& !editable.contains(el)
			&& Boolean(editable.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING)
			&& isReachable(el),
	);

	return inside.length > 0 ? inside[inside.length - 1] : null;
}

export function findLeaveTarget(root, editable, direction)
{
	if (direction === 'backward')
	{
		const inside = focusableBeforeEditable(root, editable);
		if (inside !== null)
		{
			return inside;
		}
	}

	return focusableOutsideEditor(root, direction);
}

function leaveEditor(editor, direction)
{
	const editable = editor.view.dom;
	const root = editable.closest('.note-editor-root') || editable;
	const target = findLeaveTarget(root, editable, direction);
	if (target)
	{
		target.focus();
	}
	else
	{
		editor.view.dom.blur();
	}
}

export const TabIndent = Extension.create({
	name: 'tabIndent',

	addStorage()
	{
		return {
			armed: false,
		};
	},

	addKeyboardShortcuts()
	{
		return {
			Tab: ({ editor }) => {
				// armed check FIRST: Esc in list/table/code should still escape the editor (D-3).
				if (this.storage.armed)
				{
					this.storage.armed = false;
					leaveEditor(editor, 'forward');

					return true; // preventDefault — prevents browser/PM from navigating inside
				}

				if (selectedNodeHasFocusableContent(editor))
				{
					return false;
				}

				// Tab must never move focus out of editable content; always consume in lists.
				if (resolveListItemType(editor))
				{
					indentListItem(editor);

					return true;
				}
				if (editor.isActive('codeBlock') || editor.isActive('tableCell') || editor.isActive('tableHeader'))
				{
					// Delegate to code-block / table-next-cell handling (these don't leak focus).
					return false;
				}

				const { selection } = editor.state;
				if (!selection.empty)
				{
					return true; // no-op on non-collapsed selection (D-2)
				}

				editor.commands.insertContent(INDENT);

				return true;
			},

			'Shift-Tab': ({ editor }) => {
				// armed check FIRST: Esc in list/table/code should still escape the editor (D-3).
				if (this.storage.armed)
				{
					this.storage.armed = false;
					leaveEditor(editor, 'backward');

					return true; // preventDefault — prevents browser/PM from navigating inside
				}

				if (selectedNodeHasFocusableContent(editor))
				{
					return false;
				}

				// Shift-Tab must never move focus out of editable content; always consume in lists.
				if (resolveListItemType(editor))
				{
					outdentListItem(editor);

					return true;
				}
				if (editor.isActive('codeBlock') || editor.isActive('tableCell') || editor.isActive('tableHeader'))
				{
					// Delegate to code-block dedent / table-prev-cell handling (these don't leak focus).
					return false;
				}

				const { selection } = editor.state;
				if (!selection.empty)
				{
					return true; // no-op on non-collapsed selection (D-2)
				}

				const { $from } = selection;
				const textBefore = $from.parent.textBetween(0, $from.parentOffset, null, '￼');

				// Count trailing nbsp run, capped at 4.
				let n = 0;
				for (let i = textBefore.length - 1; i >= 0 && n < 4; i--)
				{
					if (textBefore[i] === '\u00a0')
					{
						n++;
					}
					else
					{
						break;
					}
				}

				if (n > 0)
				{
					const absPos = $from.pos;
					editor.commands.deleteRange({ from: absPos - n, to: absPos });
				}

				// Always return true (D-1): no leading nbsp => swallow, keep focus.
				return true;
			},
		};
	},

	onCreate()
	{
		// Named handler so it can be removed in onDestroy (D-3 one-shot reset).
		// Also wired to pointerdown: clicking inside an already-focused editor
		// does not re-fire focus, so armed would survive until the next Tab.
		this._resetArmed = () => {
			this.storage.armed = false;
		};

		this.editor.on('focus', this._resetArmed);
		this.editor.on('blur', this._resetArmed);
		this.editor.view.dom.addEventListener('pointerdown', this._resetArmed);
	},

	onDestroy()
	{
		this.editor.off('focus', this._resetArmed);
		this.editor.off('blur', this._resetArmed);
		this.editor.view.dom.removeEventListener('pointerdown', this._resetArmed);
	},

	addProseMirrorPlugins()
	{
		const storage = this.storage;

		return [
			new Plugin({
				key: TAB_INDENT_PLUGIN_KEY,
				props: {
					handleKeyDown(_view, event)
					{
						if (event.key === 'Escape')
						{
							// Skip if a popup already handled this (preventDefault in capture).
							if (event.defaultPrevented)
							{
								return false;
							}

							if (storage.armed)
							{
								return false;
							}

							storage.armed = true;

							// Prevent default so the editor doesn't do anything else on Esc.
							event.preventDefault();

							return true;
						}

						// Modifier keydown precedes Tab in Shift+Tab, so exclude modifiers from disarming.
						if (event.key !== 'Tab' && event.key !== 'Escape' && !MODIFIER_KEYS.has(event.key))
						{
							storage.armed = false;
						}

						return false;
					},
				},
			}),
		];
	},
});
