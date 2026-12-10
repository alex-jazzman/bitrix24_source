import { Node, mergeAttributes } from '@tiptap/core';
import { Plugin, NodeSelection, Selection } from '@tiptap/pm/state';
import { closeHistory } from '@tiptap/pm/history';
import { yUndoPluginKey } from '@tiptap/y-tiptap';
import {
	isAllowedEmbedSrc,
	findBareUrlLineStart,
	matchBareUrlLine,
	rememberBareUrlRun,
} from './video-embed-parser';
import { resolveVideoEmbed } from './video-embed-resolver.ts';
import {
	buildVideoEmbedAsset,
	matchVideoEmbedAsset,
	findVideoEmbedAssetStart,
	rememberVideoEmbedAssetRun,
} from './video-embed-asset-parser';
import { VueAttachmentNodeView } from './node-view';
import { VideoEmbedNodeViewComponent } from '../../components/nodes/video-embed-card';

type MarkdownToken = {
	type: 'videoEmbed',
	raw: string,
	// The resolver's pair, verbatim (see video-embed-resolver.ts).
	attrs: { source: string, src: string },
};

// Iframe permissions mirror what ui.video-service / landing grant their players. No `sandbox`: the
// security boundary is isAllowedEmbedSrc, re-checked wherever a stored src becomes an iframe, and
// video players need scripts + same-origin to run, which a meaningful sandbox forbids.
const IFRAME_ALLOW = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';

// Marks a transaction that owns a player's undo step - an inserted player, or one pointed at another
// link. The boundary on the far side of that step can only be closed once the transaction has been
// applied.
const PLAYER_STEP = 'noteVideoEmbedStep';

// Undo in a collaborative session belongs to the Yjs UndoManager of @tiptap/extension-collaboration;
// without a provider there is none and the native UndoRedo extension owns undo instead.
function getCollaborativeUndoManager(editor: Object): Object | null
{
	return yUndoPluginKey.getState(editor.state)?.undoManager ?? null;
}

/**
 * Position right after the content the transaction's last step inserted.
 *
 * Replacing a range with a block node is no plain splice - an emptied parent block is given up, a
 * caret inside written text moves to the nearest block boundary - so the step, not the caller's
 * range, says where the node ended up.
 */
function insertedContentEnd(tr: Object): number
{
	let end = 0;
	tr.mapping.maps[tr.mapping.maps.length - 1].forEach((fromA, toA, fromB, toB) => {
		end = end === 0 ? toB : end;
	});

	return end;
}

// Normalizes a width attr to a percentage (>0..100, fractional allowed) or null.
function normalizeWidth(value: mixed): number | null
{
	const width = Number(value);

	return (Number.isFinite(width) && width > 0) ? Math.min(width, 100) : null;
}

// Normalizes an align attr to a float direction; center is the default and stored as null.
function normalizeAlign(value: mixed): string | null
{
	return (value === 'left' || value === 'right') ? value : null;
}

/**
 * Turns a standalone whitelisted video URL (YouTube/Vimeo/RuTube/VK/...) into an inline player.
 *
 * A bare video URL on its own line becomes a `videoEmbed` block that renders a responsive iframe,
 * using ui.video-service (the same resolver ui.text-editor uses) to map the URL to its embed src.
 * The player can be resized (width %) and aligned (left/right float) exactly like an image; those
 * settings round-trip through the `[[video-embed ...]]` markdown form (see renderMarkdown). URLs that
 * ui.video-service does not recognise are left untouched and stay ordinary links.
 */
export const VideoEmbed: Object = Node.create({
	name: 'videoEmbed',
	group: 'block',
	atom: true,
	selectable: true,
	draggable: true,

	addAttributes()
	{
		return {
			// Original URL as written in markdown - the round-trip source of truth.
			source: {
				default: null,
			},
			// Resolved iframe URL (derived from `source` via ui.video-service at parse time).
			src: {
				default: null,
			},
			// Rendered width as a percentage of the container (>0..100, fractional). null = default size.
			// Persisted in markdown via the `[[video-embed ... width=N]]` form.
			width: {
				default: null,
			},
			// Float alignment: 'left' | 'right'. null = center (default, no float).
			align: {
				default: null,
			},
		};
	},

	addOptions()
	{
		return {
			// Vue component the node-view mounts (renders the iframe + resize/align controls).
			nodeViewComponent: VideoEmbedNodeViewComponent,
			// Enables resize/align/float-stacking via the shared VueAttachmentNodeView.
			resizable: true,
			// No file-replace for an external embed.
			uploadService: null,
			// The link behind the player is editable in place; the shared node-view knows only that
			// a source can be edited and which command does it.
			sourceEditCommand: 'setVideoEmbedSource',
			defaultTypeMessage: 'NOTE_EDITOR_FILE_ATTACHMENT_TYPE_VIDEO',
		};
	},

	parseHTML()
	{
		return [{
			tag: 'div[data-type="videoEmbed"]',
			getAttrs: (dom) => {
				// Re-resolve the embed src from the declared source URL rather than trusting the
				// pasted `<iframe src>`. A crafted HTML paste that points the iframe at an arbitrary
				// host is thus ignored - only a source resolving to a known player host yields a src
				// (anything else leaves src null -> renders nothing).
				//
				// The link itself comes from the resolver too, like at every other point a player is
				// supplied: a declared source the resolver refuses is not one a player could ever be
				// built from again, and keeping it would leave the node with a link it cannot use.
				const declared = dom.getAttribute('data-source') || null;
				const embed = declared ? resolveVideoEmbed(declared) : null;

				return {
					source: embed ? embed.source : null,
					src: embed ? embed.src : null,
					width: normalizeWidth(dom.getAttribute('data-width')),
					align: normalizeAlign(dom.getAttribute('data-align')),
				};
			},
		}];
	},

	renderHTML({ HTMLAttributes, node })
	{
		const safeSrc = isAllowedEmbedSrc(node.attrs.src) ? node.attrs.src : '';
		const source = typeof node.attrs.source === 'string' ? node.attrs.source : '';
		const width = normalizeWidth(node.attrs.width);
		const align = normalizeAlign(node.attrs.align);

		// Width/align mirrored onto the exported element so copy/paste and non-editor HTML keep sizing.
		const alignClass = `note-editor-media--align-${align || 'center'}`;
		const style = width !== null ? `width:${width}%` : '';

		return [
			'div',
			mergeAttributes(HTMLAttributes, {
				'data-type': 'videoEmbed',
				'data-source': source,
				'data-width': width !== null ? String(width) : '',
				'data-align': align || '',
				class: `note-editor-video-embed note-editor-media ${alignClass}`,
				style,
				contenteditable: 'false',
			}),
			['div', { class: 'note-editor-video-embed__frame' },
				['iframe', {
					src: safeSrc,
					class: 'note-editor-video-embed__iframe',
					frameborder: '0',
					allow: IFRAME_ALLOW,
					allowfullscreen: 'true',
					loading: 'lazy',
					referrerpolicy: 'strict-origin-when-cross-origin',
				}],
			],
		];
	},

	addNodeView()
	{
		return ({ node, editor, getPos }) => new VueAttachmentNodeView({
			node,
			editor,
			getPos,
			extension: this,
			dataType: 'videoEmbed',
			className: 'note-editor-video-embed',
			inline: false,
			uploadService: null,
		});
	},

	addProseMirrorPlugins()
	{
		const nodeName = this.name;

		return [
			new Plugin({
				props: {
					// Click on the frame chrome (around the iframe) selects the node so it can be
					// deleted/dragged; clicks on the resize handles drive their own UI.
					handleClickOn(view, pos, node, nodePos, event, direct)
					{
						if (!direct || node.type.name !== nodeName || !view.editable)
						{
							return false;
						}

						if (event.target instanceof Element
							&& event.target.closest('.note-editor-media-resize-handle'))
						{
							return false;
						}

						const { selection } = view.state;
						if (selection instanceof NodeSelection && selection.from === nodePos)
						{
							return false;
						}

						view.dispatch(view.state.tr.setSelection(
							NodeSelection.create(view.state.doc, nodePos),
						));

						return true;
					},
				},
			}),
			new Plugin({
				// End of the player's undo step without a collaboration provider. The next keystroke
				// touches the range an insert changed, so within the 500 ms group delay the native
				// history would put it in the same event and one undo would take the player too.
				appendTransaction: (transactions, oldState, newState) => {
					const ownsStep = transactions.some((tr) => tr.getMeta(PLAYER_STEP) === true);

					return ownsStep ? closeHistory(newState.tr) : null;
				},
			}),
		];
	},

	addCommands()
	{
		const nodeName = this.name;

		return {
			// The only way to create a player while editing; markdown parsing is the second,
			// independent path. Callers pass a URL and a document range - never a resolved src.
			insertVideoEmbed: ({ url, range = null }) => ({ tr, state, dispatch, editor }) => {
				const embed = resolveVideoEmbed(url);
				if (!embed)
				{
					return false;
				}

				// A can() probe knows the answer already and must touch neither undo nor the document.
				if (!dispatch)
				{
					return true;
				}

				const { from, to } = range ?? state.selection;
				const player = state.schema.nodes[nodeName].create({
					source: embed.source,
					src: embed.src,
					// Empty width/align keep renderMarkdown on the bare-URL form, as after an import.
					width: null,
					align: null,
				});

				// Start of the player's own undo step: what was typed before the insert must not be
				// rolled back with it (the far side is closed once the transaction has been applied).
				closeHistory(tr);
				getCollaborativeUndoManager(editor)?.stopCapturing();

				const stepCount = tr.steps.length;
				tr.replaceRangeWith(from, to, player);
				// The schema can refuse a block player where the caller pointed; no step means no
				// player, and the document is left exactly as it was.
				if (tr.steps.length === stepCount)
				{
					return false;
				}

				const afterPlayer = insertedContentEnd(tr);
				const $afterPlayer = tr.doc.resolve(afterPlayer);
				if (!$afterPlayer.parent.inlineContent && !$afterPlayer.nodeAfter)
				{
					// An atomic block last in its parent would leave the user with a gap cursor alone:
					// the editor has no trailing-node extension (see core-extensions.js).
					tr.insert(afterPlayer, state.schema.nodes.paragraph.create());
				}

				const caret = Selection.findFrom(tr.doc.resolve(afterPlayer), 1, true);
				if (caret)
				{
					tr.setSelection(caret);
				}

				tr.setMeta(PLAYER_STEP, true);

				return true;
			},

			// Points a player already in the document at another link. `pos` comes from the node
			// view, not from the selection: a collaborator's transaction can move the selection off
			// the node while its panel is open.
			setVideoEmbedSource: ({ url, pos }) => ({ tr, state, dispatch, editor }) => {
				// A position handed over by a node view can outlive the node it pointed at, and
				// nodeAt throws past the end of the document.
				const inDoc = Number.isInteger(pos) && pos >= 0 && pos < state.doc.content.size;
				const node = inDoc ? state.doc.nodeAt(pos) : null;
				if (node?.type.name !== nodeName)
				{
					return false;
				}

				const embed = resolveVideoEmbed(url);
				// The link already in place is no edit: a step that changes nothing must not become
				// something to undo.
				if (!embed || embed.source === node.attrs.source)
				{
					return false;
				}

				// A can() probe knows the answer already and must touch neither undo nor the document.
				if (!dispatch)
				{
					return true;
				}

				// Start of the edit's own undo step: a change made just before it (text typed above the
				// player, a resize of the player itself) must not be rolled back together with the
				// link (the far side is closed once the transaction has been applied).
				closeHistory(tr);
				getCollaborativeUndoManager(editor)?.stopCapturing();

				// Width and align are the author's settings, not the link's - they stay as they are.
				tr.setNodeMarkup(pos, null, { ...node.attrs, source: embed.source, src: embed.src });
				// setNodeMarkup recreates the node and drops the NodeSelection - restore it so the
				// player stays selected, as after a resize or an align change.
				tr.setSelection(NodeSelection.create(tr.doc, pos));
				tr.setMeta(PLAYER_STEP, true);

				return true;
			},
		};
	},

	onTransaction({ editor, transaction })
	{
		if (transaction.getMeta(PLAYER_STEP) !== true)
		{
			return;
		}

		// End of the player's undo step under a collaboration provider. This hook runs after the view
		// update that pushed the change into the Yjs document (Editor.dispatchTransaction), which is
		// the earliest moment the fresh change time on the undo item can be dropped - without it a
		// keystroke within the 500 ms captureTimeout is undone together with the player. Same double
		// stopCapturing() as in feature/import/apply-imported-content.js.
		getCollaborativeUndoManager(editor)?.stopCapturing();
	},

	markdownTokenizer: {
		name: 'videoEmbed',
		level: 'block',
		start(src: string): number
		{
			return findBareUrlLineStart(src);
		},
		tokenize(src: string, tokens: Array<Object>): MarkdownToken | null
		{
			rememberBareUrlRun(src, tokens);
			const line = matchBareUrlLine(src);
			if (!line)
			{
				return null;
			}

			const embed = resolveVideoEmbed(line.url);
			if (!embed)
			{
				return null;
			}

			return {
				type: 'videoEmbed',
				raw: line.raw,
				attrs: embed,
			};
		},
		childTokens: [],
	},

	parseMarkdown(token: MarkdownToken): Object
	{
		return {
			type: 'videoEmbed',
			attrs: {
				source: token.attrs.source,
				src: token.attrs.src,
				width: normalizeWidth(token.attrs.width),
				align: normalizeAlign(token.attrs.align),
			},
		};
	},

	renderMarkdown(node): string
	{
		const source = typeof node?.attrs?.source === 'string' ? node.attrs.source : '';
		if (source === '')
		{
			return '';
		}

		const width = normalizeWidth(node?.attrs?.width);
		const align = normalizeAlign(node?.attrs?.align);

		// No sizing/positioning -> keep the clean bare-URL form (imported docs stay idempotent).
		// Any width/align -> the richer [[video-embed ...]] token that can carry them.
		if (width === null && align === null)
		{
			return source;
		}

		return buildVideoEmbedAsset(source, width, align);
	},
});

/**
 * Tokenizer-only extension for the `[[video-embed url=.. width=.. align=..]]` markdown form.
 *
 * Mirrors EnrichedAssetTokenizer: it is never inserted as a `videoEmbedAsset` node - its token is
 * re-mapped to a real `videoEmbed` node by parseMarkdown, re-resolving the embed src from the URL.
 */
export const VideoEmbedAssetTokenizer: Object = Node.create({
	name: 'videoEmbedAsset',

	markdownTokenizer: {
		name: 'videoEmbedAsset',
		level: 'block',
		start(src: string): number
		{
			return findVideoEmbedAssetStart(src);
		},
		tokenize(src: string, tokens: Array<Object>): Object | null
		{
			rememberVideoEmbedAssetRun(src, tokens);
			const asset = matchVideoEmbedAsset(src);
			if (!asset)
			{
				return null;
			}

			const embed = resolveVideoEmbed(asset.url);

			return {
				type: 'videoEmbedAsset',
				raw: asset.raw,
				attrs: {
					source: asset.url,
					// Re-resolved src; empty if the host is no longer recognised (rare) - renders blank.
					src: embed ? embed.src : '',
					width: asset.width,
					align: asset.align,
				},
			};
		},
		childTokens: [],
	},

	parseMarkdown(token: Object): Object
	{
		return {
			type: 'videoEmbed',
			attrs: {
				source: token.attrs.source,
				src: token.attrs.src,
				width: normalizeWidth(token.attrs.width),
				align: normalizeAlign(token.attrs.align),
			},
		};
	},
});
