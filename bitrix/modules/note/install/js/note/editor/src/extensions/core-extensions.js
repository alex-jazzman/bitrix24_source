import { Document } from '@tiptap/extension-document';
import { Paragraph } from '@tiptap/extension-paragraph';
import { Text } from '@tiptap/extension-text';
import { HardBreak } from '@tiptap/extension-hard-break';
import { Dropcursor } from '@tiptap/extension-dropcursor';
import { UndoRedo } from '@tiptap/extensions';
import { NoteGapcursor } from './note-gapcursor';
import { HeadingAnchor } from './heading-anchor-extension';
import { HeadingCollapseEnter } from './heading-enter-command';

export function createCoreExtensions({ hasCollaborationProvider, documentId = null }: {
	hasCollaborationProvider: boolean,
	documentId?: number | string | null,
}): Object[]
{
	return [
		Document,
		Paragraph,
		Text,
		HardBreak,
		HeadingAnchor.configure({ levels: [1, 2, 3, 4], documentId }),
		HeadingCollapseEnter,
		// The color comes from editor.css, the same as the line of a drag by the block handle.
		Dropcursor.configure({ color: false, width: 2, class: 'note-editor-dropcursor' }),
		NoteGapcursor,
		...(hasCollaborationProvider ? [] : [UndoRedo]),
	];
}
