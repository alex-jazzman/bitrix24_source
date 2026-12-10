import { Node, mergeAttributes } from '@tiptap/core';
import { Event } from 'main.core';
import { VideoEmbedFormNodeView, deleteVideoEmbedForms } from './video-embed-form-node-view.ts';
import { VideoEmbedFormCardComponent } from '../../components/nodes/video-embed-form-card.ts';

export const VIDEO_EMBED_FORM_NODE = 'videoEmbedForm';

// Every extension hook gets its own bound context object, so onCreate cannot hand the listener over
// to onDestroy through `this`; and the extension storage is shared by every editor built from this
// same extension, so it is no place for a per-editor value either.
const pageHideHandlers = new WeakMap();

/**
 * @return {string}
 */
function createOwnerToken()
{
	return `video-link-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Takes out every card this session owns in a single transaction, leaving co-authors' cards alone.
 *
 * The card is not content: it lives in the collaborative state only, and a document rebuilt from
 * markdown never carries one. So an abandoned card has to be removed by the session that put it
 * there - for anybody else it is indistinguishable from a card someone is typing into right now.
 *
 * @param {Editor} editor
 * @param {Set<string>} ownerTokens Every token this session has handed out. The set is left holding
 *   the cards this session still has in the document, and nothing else.
 * @return {void}
 */
export function removeOwnedVideoEmbedForms(editor, ownerTokens)
{
	if (ownerTokens.size === 0 || !editor?.view || editor.view.isDestroyed)
	{
		return;
	}

	const owned = [];
	const standing = new Set();
	editor.state.doc.descendants((node, pos) => {
		if (node.type.name === VIDEO_EMBED_FORM_NODE && ownerTokens.has(node.attrs.ownerToken))
		{
			owned.push({ from: pos, to: pos + node.nodeSize, ownerToken: node.attrs.ownerToken });
			standing.add(node.attrs.ownerToken);
		}
	});

	// A card that is no longer in the document - deleted by a co-author, or replaced by the player
	// it asked for - leaves its token behind, and a token with no card is a card this session keeps
	// looking for on every teardown it goes through.
	ownerTokens.forEach((ownerToken) => {
		if (!standing.has(ownerToken))
		{
			ownerTokens.delete(ownerToken);
		}
	});

	deleteVideoEmbedForms(editor, owned).forEach(({ ownerToken }) => ownerTokens.delete(ownerToken));
}

/**
 * The same removal for a caller that has an editor and nothing else: the collaboration teardown,
 * which has to take the cards out while the transport that carries the removal is still up, and has
 * no business knowing where this extension keeps its tokens. An editor built without the extension
 * has no tokens and nothing to do here.
 *
 * @param {Editor|null} editor
 * @return {void}
 */
export function releaseOwnedVideoEmbedForms(editor)
{
	const ownerTokens = editor?.storage?.[VIDEO_EMBED_FORM_NODE]?.ownerTokens;
	if (ownerTokens)
	{
		removeOwnedVideoEmbedForms(editor, ownerTokens);
	}
}

/**
 * Transient card the author types a video link into. Never part of the document's content: it has
 * no markdown form at all, so export, versions and import know nothing about it, and the player
 * that replaces it comes from the single insert command in `video-embed.js`.
 */
export const VideoEmbedForm = Node.create({
	name: VIDEO_EMBED_FORM_NODE,
	group: 'block',
	atom: true,
	selectable: true,
	// Nothing worth carrying around: the card lives for as long as one link is being typed.
	draggable: false,
	addOptions()
	{
		return {
			nodeViewComponent: VideoEmbedFormCardComponent,
		};
	},
	addStorage()
	{
		return {
			// Tokens of the cards this session inserted - the only way to tell them from a co-author's.
			// A token is kept for as long as the session lasts, not for as long as its card stands in
			// the document: undo puts a card back with the token it had, and a card this session no
			// longer has anywhere is forgotten by removeOwnedVideoEmbedForms.
			ownerTokens: new Set(),
		};
	},
	addAttributes()
	{
		return {
			ownerToken: {
				default: null,
				// Kept out of the rendered HTML: for any other session the value means nothing, and
				// the card has no serialised form to travel in anyway.
				renderHTML: () => ({}),
			},
		};
	},
	parseHTML()
	{
		return [{ tag: `div[data-type="${VIDEO_EMBED_FORM_NODE}"]`, ignore: true }];
	},
	renderHTML({ HTMLAttributes })
	{
		return [
			'div',
			mergeAttributes(HTMLAttributes, {
				'data-type': VIDEO_EMBED_FORM_NODE,
				class: 'note-editor-video-link-card',
				contenteditable: 'false',
			}),
		];
	},
	addCommands()
	{
		return {
			// Puts a card at the caret and remembers it as this session's, so the session can take it
			// back out if the author walks away from it.
			insertVideoEmbedForm: () => ({ commands, editor }) => {
				const ownerToken = createOwnerToken();
				const { ownerTokens } = editor.storage[VIDEO_EMBED_FORM_NODE];
				// Registered before the card exists, not after: insertContent builds the node view
				// inside itself, and the first thing the view asks is whose card this is.
				ownerTokens.add(ownerToken);

				const inserted = commands.insertContent({
					type: VIDEO_EMBED_FORM_NODE,
					attrs: { ownerToken },
				});

				if (!inserted)
				{
					ownerTokens.delete(ownerToken);
				}

				return inserted;
			},
		};
	},
	addNodeView()
	{
		return ({ node, editor, getPos }) => new VideoEmbedFormNodeView({
			node,
			editor,
			getPos,
			extension: this,
		});
	},
	onCreate()
	{
		const handler = () => removeOwnedVideoEmbedForms(this.editor, this.storage.ownerTokens);
		pageHideHandlers.set(this.editor, handler);
		// pagehide, not unload: it is the one that still fires when a mobile tab goes away, and the
		// collaboration flush manager rides the same class of event to push out what is left.
		Event.bind(window, 'pagehide', handler);
	},
	onDestroy()
	{
		const handler = pageHideHandlers.get(this.editor);
		if (handler)
		{
			Event.unbind(window, 'pagehide', handler);
			pageHideHandlers.delete(this.editor);
		}

		removeOwnedVideoEmbedForms(this.editor, this.storage.ownerTokens);
	},
});
