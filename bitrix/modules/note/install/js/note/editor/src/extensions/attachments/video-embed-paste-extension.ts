import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { matchBareUrlLine } from './video-embed-parser';

const VIDEO_EMBED_PASTE_KEY = new PluginKey('noteVideoEmbedPaste');

/**
 * Whether the caret sits in an empty paragraph of its own at the top level of the document - the
 * only place where a pasted URL may take over its block. Any nesting (list, table, code block,
 * callout), a paragraph that already has content and a non-empty selection all keep the ordinary
 * paste path, so nothing the author wrote is replaced by a player.
 *
 * @param {Selection} selection ProseMirror selection to test.
 * @return {boolean}
 */
export function isEmptyTopLevelParagraph(selection)
{
	if (!selection.empty)
	{
		return false;
	}

	const { $from } = selection;

	return $from.depth === 1
		&& $from.parent.type.name === 'paragraph'
		&& $from.parent.content.size === 0;
}

/**
 * Turns a bare video URL pasted on its own into an inline player.
 *
 * Has to outrank MarkdownPasteExtension (1001) and Link (1000): Link's paste path autolinks the raw
 * URL, so with a lower priority the player would never be reached. Every refusal returns false and
 * the paste falls back to that ordinary chain (markdown parsing, then autolink) - the player is the
 * exception, an unrecognised URL still becomes a link.
 */
export const VideoEmbedPasteExtension = Extension.create({
	name: 'videoEmbedPaste',
	priority: 1002,

	addProseMirrorPlugins()
	{
		const { editor } = this;

		return [
			new Plugin({
				key: VIDEO_EMBED_PASTE_KEY,
				props: {
					handlePaste(view, event)
					{
						// text/plain only, as in the markdown paste path: a URL copied as an HTML
						// fragment with no text representation keeps its ordinary route.
						const text = (event.clipboardData?.getData('text/plain') ?? '').trim();
						if (text === '' || /[\n\r]/.test(text))
						{
							return false;
						}

						const line = matchBareUrlLine(`${text}\n`);
						if (!line || line.url !== text)
						{
							return false;
						}

						const { selection } = view.state;
						if (!isEmptyTopLevelParagraph(selection))
						{
							return false;
						}

						// The paragraph itself, so the player replaces it in one transaction: a single
						// undo brings back the empty paragraph, never the URL as text.
						const { $from } = selection;

						return editor.commands.insertVideoEmbed({
							url: text,
							range: { from: $from.before(1), to: $from.after(1) },
						});
					},
				},
			}),
		];
	},
});
