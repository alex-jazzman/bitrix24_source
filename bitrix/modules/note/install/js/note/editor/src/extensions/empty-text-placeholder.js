import { Loc } from 'main.core';
import { type Extension } from '@tiptap/core';
import { Placeholder } from '@tiptap/extensions';
import { isDocumentTextEmpty } from '../utils/is-document-text-empty';

// The hint is a decoration only: it never reaches the document, its markdown or versions.
// It follows the caret rather than sitting on the first block: the plugin rescans only the blocks a
// change touched, so a hint pinned to another block would outlive the text typed elsewhere.
export function createEmptyTextPlaceholder(): Extension
{
	return Placeholder.configure({
		showOnlyWhenEditable: true,
		showOnlyCurrent: true,
		includeChildren: false,
		placeholder: ({ editor }) => (
			isDocumentTextEmpty(editor.state.doc) ? (Loc.getMessage('NOTE_EDITOR_BODY_PLACEHOLDER') || '') : ''
		),
	});
}
