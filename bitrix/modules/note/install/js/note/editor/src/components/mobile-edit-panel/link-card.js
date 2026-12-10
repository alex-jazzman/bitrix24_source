import { Loc } from 'main.core';
import { reactive } from 'vue';
import { getEditHistory } from '../../services/edit-history';
import { captureLinkSelection, findLinkMarkRangeAtPos } from '../../services/link-editing';
import { LinkEditingState } from '../../services/link-editing-state';
import { LinkEditFormComponent } from '../toolbar/link-edit-form';

/**
 * The address of a link on the phone: the form of the toolbar in a card over the panel. Closing it
 * lands what was typed the way closing the popover of the toolbar does.
 */
export const MobileLinkCard = {
	name: 'NoteMobileLinkCard',
	components: { LinkEditForm: LinkEditFormComponent },
	props: {
		editor: {
			type: Object,
			default: null,
		},
		editorTick: {
			type: Number,
			default: 0,
		},
	},
	emits: ['close'],
	computed: {
		label(): string
		{
			return Loc.getMessage('NOTE_EDITOR_TOOLBAR_LINK') ?? '';
		},
		linkValue(): string
		{
			return this.linkState.linkValue;
		},
		linkIsActive(): boolean
		{
			const editorTick = this.editorTick;
			void editorTick;

			return Boolean(this.editor?.isActive('link') || this.linkRangeAtCaret());
		},
	},
	created(): void
	{
		this.linkState = reactive(new LinkEditingState({ getEditor: () => this.editor }));
		this.linkState.open(this.linkRangeAtCaret());
		this.openedDoc = this.editor?.state?.doc ?? null;
		this.discarded = false;
	},
	beforeUnmount(): void
	{
		// Leaving the document destroys the editor before the card goes: there is nothing left to apply to.
		if (!this.editor || this.editor.isDestroyed)
		{
			return;
		}

		if (this.discarded)
		{
			this.linkState.close();

			return;
		}

		if (this.linkState.hasChanges())
		{
			getEditHistory(this.editor)?.label('link');
		}
		this.followDocument();
		this.linkState.commit();
		this.linkState.close();
	},
	methods: {
		// "↶" and "↷" close the card over a step of the history: what was typed is dropped, not landed after it.
		discard(): void
		{
			this.discarded = true;
		},
		// The range is kept in numbers, and an edit of a co-author moves the text under them. The selection of the
		// editor is carried along by the sync: the card lands on it then.
		followDocument(): void
		{
			const doc = this.editor?.state?.doc;
			if (!doc || doc === this.openedDoc)
			{
				return;
			}

			this.openedDoc = doc;
			const range = this.linkRangeAtCaret() ?? captureLinkSelection(this.editor);
			if (range)
			{
				this.linkState.updateRange(range);
			}
		},
		linkRangeAtCaret(): ?Object
		{
			const selection = this.editor?.state?.selection;

			return selection?.empty ? findLinkMarkRangeAtPos(this.editor, selection.from) : null;
		},
		setLinkValue(value: string): void
		{
			this.linkState.setLinkValue(value);
		},
		apply(): void
		{
			getEditHistory(this.editor)?.label('link');
			this.followDocument();
			if (this.linkState.apply())
			{
				this.editor?.commands?.focus();
				this.$emit('close');
			}
		},
		unset(): void
		{
			getEditHistory(this.editor)?.label('link');
			this.followDocument();
			this.linkState.unset();
			this.editor?.commands?.focus();
			this.$emit('close');
		},
	},
	// language=Vue
	template: `
		<div
			class="note-mobile-edit-panel__card note-editor-popover-card"
			data-testid="note-mobile-edit-panel-link"
			role="group"
			:aria-label="label"
		>
			<LinkEditForm
				:editor="editor"
				:editor-tick="editorTick"
				:link-value="linkValue"
				:link-is-active="linkIsActive"
				:autofocus="true"
				:show-apply="true"
				@update:linkValue="setLinkValue"
				@apply="apply"
				@unset="unset"
			/>
		</div>
	`,
};
