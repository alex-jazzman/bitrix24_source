// Pure keymap-building logic for the note editor hotkeys, split out from the TipTap extension so
// it can be unit-tested without importing the `note.ui.hotkeys` bundle (the unit harness can't
// resolve Bitrix extension namespaces). The extension (hotkeys-extension.js) feeds the descriptor
// in; this module owns the command -> editor-call mapping and returns the {combo: handler} map.

import { comboFor } from '../../../ui/hotkeys/src/descriptor';

// Maps a descriptor `command` to the editor call its toolbar button makes. Each returns true when
// the key was consumed (ProseMirror preventDefault), false to let the event fall through the keymap
// chain / to the browser. Parity target: the matching button in
// note/install/js/note/editor/src/components/toolbar/*.
const EDITOR_COMMANDS = {
	// heading-group: reset to paragraph (editor.commands.setParagraph()).
	setParagraph: (editor) => {
		editor.chain().focus().setParagraph().run();

		return true;
	},

	// align-group: editor.commands.setTextAlign(<value>). Mod-Shift-R / Mod-Shift-J also trigger
	// browser reload / DevTools, so consume the key only where the alignment can actually apply;
	// otherwise return false and let the browser default run (don't swallow the key for nothing).
	setTextAlign: (editor, value) => {
		if (!editor.can().setTextAlign(value))
		{
			return false;
		}

		editor.chain().focus().setTextAlign(value).run();

		return true;
	},

	// callout-group. A single on/off toggle, like every other block formatting: inside any callout the
	// hotkey removes it, outside it wraps the block with the default type — regardless of the current
	// callout's type. (The per-type toolbar buttons switch type instead; the hotkey has just one type,
	// so switching-then-removing on a non-default callout would feel wrong.)
	toggleCallout: (editor, type) => {
		if (editor.isActive('callout'))
		{
			editor.chain().focus().unsetCallout().run();
		}
		else
		{
			editor.chain().focus().toggleCallout({ type }).run();
		}

		return true;
	},

	// The link popup and the attachment menu are host-owned UI (editor-toolbar.js openMenu state /
	// the system file dialog), not editor commands — the keymap can't open them directly. It emits
	// an intent on the shared editor event bus that the host layer turns into the same UI the button
	// opens. Mod-K also focuses the browser address bar: consume it only where a link is applicable
	// (the link mark is excluded inside code), otherwise pass the key through.
	openLinkPopup: (editor) => {
		if (!editor.can().setLink({ href: 'https://example.com' }))
		{
			return false;
		}

		editor.emit('note:hotkey', { action: 'openLinkPopup' });

		return true;
	},

	// Unlike the link popup, attachments no longer open the toolbar menu: the hotkey drops a file
	// upload tile at the caret (handled by note-editor.js, which owns the document/collection
	// context) and selects it — click to browse, arrow away to skip. A direct edit, not a menu.
	insertFileNode: (editor) => {
		editor.emit('note:hotkey', { action: 'insertFileNode' });

		return true;
	},

	// The Disk picker is host-owned UI as well: the intent goes to note-editor.js, which opens the very
	// picker its toolbar button opens. The combo is bound only where the feature is on (see
	// buildHotkeyShortcuts), so consuming the key here always leads to a picker.
	pickDiskFile: (editor) => {
		editor.emit('note:hotkey', { action: 'pickDiskFile' });

		return true;
	},

	// The table menu is host-owned UI too (table-context-menu.js), so the intent goes to
	// note-editor.js, which opens the very menu the right click opens. Outside a table there is
	// nothing to open: return false and leave Mod+Alt+T to the browser rather than swallow it.
	openTableMenu: (editor) => {
		if (!editor.isActive('table'))
		{
			return false;
		}

		editor.emit('note:hotkey', { action: 'openTableMenu' });

		return true;
	},

	// block handle (block-handle-extension.js). Each command says itself whether it took the key: outside
	// a block the handle can act on (read mode, a collapsed heading) it returns false and the key goes on.
	focusBlockHandle: (editor) => editor.commands.focusBlockHandle(),
	moveBlockUp: (editor) => editor.commands.moveBlockUp(),
	moveBlockDown: (editor) => editor.commands.moveBlockDown(),

	// date node (note-date-node.js): a plain toggle, entirely owned by the extension's own
	// `toggleDate` command - no host intent needed, unlike the two entries above. The calendar
	// itself only opens by a click on the node, never by this hotkey.
	toggleDate: (editor) => {
		editor.chain().focus().toggleDate().run();

		return true;
	},
};

// Builtin combos are bound by the official TipTap packages; only the extra aliases the descriptor
// adds need binding here. A builtin entry's `command` is null (the package owns it), so alias-bearing
// builtin ids are mapped to their editor call explicitly.
const BUILTIN_ALIAS_COMMANDS = {
	strike: (editor) => editor.chain().focus().toggleStrike().run(),
	redo: (editor) => editor.chain().focus().redo().run(),
};

function resolveHandler(command: string | null): Function | null
{
	const [name, arg] = String(command).split(':');
	const run = EDITOR_COMMANDS[name];
	if (!run)
	{
		return null;
	}

	return ({ editor }) => run(editor, arg);
}

// Builds the TipTap keyboard-shortcuts map from the hotkey descriptor (single source of truth).
// `editorHotkeys` are the note-added `binding:'new'` editor-scoped entries; `descriptor` is the
// full list, used only to pick up the extra aliases on builtin entries. Builtin primary combos are
// intentionally NOT rebound here (one keymap per key) — the TipTap packages own them.
//
// `features` are the features this portal has switched on. An entry tied to one that is off is not
// bound at all, by the same rule the help panel lists them: a bound combo is consumed, so binding an
// action nothing will perform would take the key away from the browser and give nothing back —
// Ctrl+Shift+D would stop bookmarking and start doing nothing.
export function buildHotkeyShortcuts({ editorHotkeys, descriptor, features = [], isMac = false }: {
	editorHotkeys: Array<Object>,
	descriptor: Array<Object>,
	features?: Array<string>,
	isMac?: boolean,
}): Object
{
	const isAvailable = (entry) => entry.feature === null || features.includes(entry.feature);
	const shortcuts = {};

	for (const entry of editorHotkeys)
	{
		if (!isAvailable(entry))
		{
			continue;
		}

		const handler = resolveHandler(entry.command);
		if (handler)
		{
			shortcuts[comboFor(entry, isMac)] = handler;
		}
	}

	for (const entry of descriptor)
	{
		const run = BUILTIN_ALIAS_COMMANDS[entry.id];
		if (entry.binding !== 'builtin' || !run || entry.aliases.length === 0 || !isAvailable(entry))
		{
			continue;
		}

		for (const alias of entry.aliases)
		{
			shortcuts[alias] = ({ editor }) => {
				run(editor);

				return true;
			};
		}
	}

	return shortcuts;
}
