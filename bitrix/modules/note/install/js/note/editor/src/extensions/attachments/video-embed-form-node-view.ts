import { Dom, Loc, Type } from 'main.core';
import { BitrixVue } from 'ui.vue3';
import { resolveVideoEmbed } from './video-embed-resolver.ts';
import { showErrorToast } from '../../utils/show-error-toast';

const INTERACTIVE_SELECTOR = 'input, textarea, button, a, [role="button"]';

/**
 * @param {EventTarget|null} target
 * @return {boolean}
 */
function isCardControl(target)
{
	return target instanceof Element && Boolean(target.closest(INTERACTIVE_SELECTOR));
}

/**
 * Deletes card ranges in one transaction and leaves a paragraph behind when a card is all the
 * document has left: a document with no block in it is not one ProseMirror accepts, and a delete
 * it cannot apply would leave the card sitting there.
 *
 * @param {Editor} editor
 * @param {Array<{ from: number, to: number }>} ranges Ascending by position.
 * @return {Array<{ from: number, to: number }>} The ranges that left the document - the caller
 *   answers for the cards it was given one by one, so a delete the schema refused must not read as
 *   a card removed.
 */
export function deleteVideoEmbedForms(editor, ranges)
{
	const removed = [];
	if (ranges.length === 0)
	{
		return removed;
	}

	const tr = editor.state.tr;
	// Back to front: deleting an earlier card would shift every position after it.
	[...ranges].reverse().forEach((range) => {
		const stepCount = tr.steps.length;
		tr.delete(range.from, range.to);
		if (tr.steps.length === stepCount)
		{
			tr.replaceRangeWith(range.from, range.to, editor.state.schema.nodes.paragraph.create());
		}

		if (tr.steps.length > stepCount)
		{
			removed.push(range);
		}
	});

	if (removed.length === 0)
	{
		return removed;
	}

	editor.view.dispatch(tr);

	return removed;
}

/**
 * Node view of the video-link card: mounts the form and turns its three outcomes into document
 * changes - a player in place of the card, or no card at all.
 */
export class VideoEmbedFormNodeView
{
	constructor({ node, editor, getPos, extension })
	{
		this.node = node;
		this.editor = editor;
		this.getPos = getPos;
		this.extension = extension;
		this.app = null;
		this.vm = null;
		this.pendingChange = null;
		this.lastEditable = Boolean(this.editor?.isEditable);

		this.dom = document.createElement('div');
		this.dom.setAttribute('data-type', node.type.name);
		this.dom.className = 'note-editor-video-link-card';
		this.dom.contentEditable = 'false';
		this.applyVisibility(this.lastEditable);

		this.handleEditorUpdate = () => this.syncCardState();
		this.editor?.on('update', this.handleEditorUpdate);

		this.mountVue();
	}

	applyVisibility(editable)
	{
		Dom.style(this.dom, 'display', editable ? '' : 'none');
	}

	syncCardState()
	{
		this.syncEditableState();
		this.syncOwnership();
	}

	/**
	 * The card belongs to editing: leaving edit mode takes this session's own card out of the
	 * document, while a co-author's card is only hidden - removing it is not this session's call.
	 *
	 * @return {void}
	 */
	syncEditableState()
	{
		const editable = Boolean(this.editor?.isEditable);
		if (editable === this.lastEditable)
		{
			return;
		}

		this.lastEditable = editable;
		this.applyVisibility(editable);

		if (!editable)
		{
			this.unmountVue();
			if (this.isOwnCard())
			{
				this.discard({ focusEditor: false });
			}

			return;
		}

		if (!this.vm)
		{
			this.mountVue();
		}
	}

	/**
	 * Whose card this is is read off the token set on every document change, not once at mount: the
	 * form is live exactly while this session is the one answering for the card under it.
	 *
	 * @return {void}
	 */
	syncOwnership()
	{
		if (this.vm)
		{
			this.vm.interactive = this.isOwnCard();
		}
	}

	/**
	 * A co-author's card is shown, not operated: the form is mounted with its controls out of reach,
	 * so it neither takes the focus from whatever that co-author is writing nor removes, on a focus
	 * that was never theirs, a card with somebody's link half typed into it.
	 *
	 * @return {void}
	 */
	mountVue()
	{
		const component = this.extension.options.nodeViewComponent;
		if (!component || !this.editor?.isEditable)
		{
			return;
		}

		this.app = BitrixVue.createApp({
			components: {
				VideoEmbedFormCard: component,
			},
			data: () => ({
				interactive: this.isOwnCard(),
			}),
			methods: {
				handleSubmit: (url) => this.submit(url),
				// Cancelling is deliberate, so the caret goes back into the document; walking away is
				// not, and stealing the focus back would take it from whatever the author clicked.
				handleCancel: () => this.discard({ focusEditor: true }),
				handleAbandon: () => this.discard({ focusEditor: false }),
			},
			// language=Vue
			template: `
				<VideoEmbedFormCard
					:interactive="interactive"
					:on-submit="handleSubmit"
					:on-cancel="handleCancel"
					:on-abandon="handleAbandon"
				/>
			`,
		});
		this.vm = this.app.mount(this.dom);
	}

	unmountVue()
	{
		this.app?.unmount();
		this.app = null;
		this.vm = null;
		this.dom.innerHTML = '';
	}

	update(node)
	{
		if (node.type !== this.node.type)
		{
			return false;
		}

		this.node = node;
		this.syncCardState();

		return true;
	}

	/**
	 * The two ways this can fail are not the same thing to say. A link no player is known for is the
	 * field's to show: it stays there to be fixed, and false is what the form reads that as. A link
	 * that is fine but could not be turned into a player - the document is no longer being edited,
	 * or the schema refused the block where the card stands - is not about the link at all, so it is
	 * reported on its own and the card stays for a second attempt.
	 *
	 * @param {string} url Raw link the author typed.
	 * @return {boolean} false only when the link resolves to no known player, per the form's
	 *   contract.
	 */
	submit(url)
	{
		if (!resolveVideoEmbed(url))
		{
			return false;
		}

		this.scheduleDocumentChange((range) => {
			const inserted = Boolean(this.editor?.isEditable)
				&& this.editor.chain().insertVideoEmbed({ url, range }).focus().run()
			;

			if (!inserted)
			{
				showErrorToast(Loc.getMessage('NOTE_EDITOR_VIDEO_LINK_INSERT_ERROR'));
			}
		});

		return true;
	}

	discard({ focusEditor })
	{
		this.scheduleDocumentChange((range) => {
			const removed = deleteVideoEmbedForms(this.editor, [range]).length > 0;
			if (removed && focusEditor)
			{
				this.editor.commands.focus();
			}
		});
	}

	/**
	 * Every outcome of the form destroys this node view and the Vue app whose handler asked for it,
	 * so the transaction waits for that handler to return.
	 *
	 * The card leaving the document does not end this session's claim on it: the player that
	 * replaced it and the removal that dropped it are both undoable, and the card comes back with
	 * the token it had. The token is given up only where the card is gone for good - the session
	 * teardown, which forgets every token no node of the document carries.
	 *
	 * @param {function({ from: number, to: number }): void} change
	 * @return {void}
	 */
	scheduleDocumentChange(change)
	{
		if (this.pendingChange !== null)
		{
			return;
		}

		this.pendingChange = setTimeout(() => {
			this.pendingChange = null;
			const range = this.resolveRange();
			if (range === null || !this.editor?.view || this.editor.view.isDestroyed)
			{
				return;
			}

			change(range);
		}, 0);
	}

	resolveRange()
	{
		if (!Type.isFunction(this.getPos))
		{
			return null;
		}

		const pos = this.getPos();
		if (!Number.isInteger(pos) || pos < 0)
		{
			return null;
		}

		return { from: pos, to: pos + this.node.nodeSize };
	}

	isOwnCard()
	{
		return this.extension.storage.ownerTokens.has(this.node.attrs.ownerToken);
	}

	stopEvent(event)
	{
		if (!(event.target instanceof Element) || !this.dom.contains(event.target))
		{
			return false;
		}

		// Only the form's own controls keep their events to themselves; a click on the card around
		// them still reaches ProseMirror, which is how the block gets selected and deleted.
		return isCardControl(event.target);
	}

	ignoreMutation()
	{
		return true;
	}

	destroy()
	{
		if (this.pendingChange !== null)
		{
			clearTimeout(this.pendingChange);
			this.pendingChange = null;
		}

		if (this.handleEditorUpdate)
		{
			this.editor?.off('update', this.handleEditorUpdate);
			this.handleEditorUpdate = null;
		}

		this.unmountVue();
	}
}
