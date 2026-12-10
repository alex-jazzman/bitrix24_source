/**
 * One message of a note: who wrote it, when, and the text itself. Its own message is the only
 * one that carries the actions of editing and of deletion - the server says so with `canEdit`, and an
 * administrator gets no such right over a message of somebody else (AC-021, AC-025).
 *
 * The text is drawn by the same extension the message was written in, with editing switched off. It is
 * never put into the markup of the page as a string: the stored markup (DTO-03) is parsed into the
 * nodes of a document by the editor itself, which is what keeps a written `<script>` a written one.
 *
 * An edit of this message is written in the field of the thread and not here: a message is read in the
 * conversation, and everything a note is written with stands in one place at the bottom of the card.
 * What is left here is the asking - the menu - and the sign of which message the field is holding.
 *
 * The note is gone with its last message by the word of the server alone (`noteRemoved`): the number of
 * messages of a note is never counted here, because a deletion made in another tab arrives as a live
 * signal and would be counted twice. The conversation is counted for one thing only - whether to ask
 * before deleting the message that would take the whole note with it. That count decides nothing about
 * the note itself: a wrong one asks a question too many or one too few, and the answer of the server
 * still says what became of the note.
 */

import { AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { Avatar } from 'ui.vue3.components.avatar';
import { DateTimeFormat } from 'main.date';
import { Outline } from 'ui.icon-set.api.vue';
import { HeadlineXs, Text3Xs } from 'ui.system.typography.vue';
import { TextEditor } from 'ui.text-editor';
import { Type } from 'main.core';
import { defineComponent } from 'ui.vue3';

import { useNotesStore, type TemplateNoteMessage } from '../../../../entities/notes';
import { useLoc } from '../../../../shared/composables';
import { useToastStore } from '../../../../shared/stores';
import { MenuButton } from '../../../../shared/ui';
import { formatRelativeTime } from '../../../../shared/utils';
import { askNoteAction } from '../../lib/confirm';
import { createNoteEditorOptions } from '../../lib/editor-options';

import './note-message.css';

const MESSAGE_TEST_ID = 'bizprocdesigner-note-message';
const ACTIONS_TEST_ID = 'bizprocdesigner-note-message-actions';
const ACTIONS_BUTTON_TEST_ID = 'bizprocdesigner-note-message-actions-button';
const EDIT_ITEM_TEST_ID = 'bizprocdesigner-note-message-action-edit';
const DELETE_ITEM_TEST_ID = 'bizprocdesigner-note-message-action-delete';
const TEXT_TEST_ID = 'bizprocdesigner-note-message-text';
const AUTHOR_TEST_ID = 'bizprocdesigner-note-message-author';
const TIME_TEST_ID = 'bizprocdesigner-note-message-time';
const EDITED_TEST_ID = 'bizprocdesigner-note-message-edited';

const AVATAR_SIZE = 24;

const AUTHOR_UNKNOWN_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_AUTHOR_UNKNOWN';
const EDITED_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_EDITED';
const ACTIONS_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_ACTIONS_ARIA_LABEL';
const ACTION_EDIT_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_ACTION_EDIT';
const ACTION_DELETE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_ACTION_DELETE';
const DELETE_CONFIRM_TITLE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_DELETE_CONFIRM_TITLE';
const DELETE_CONFIRM_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_DELETE_CONFIRM_MESSAGE';
const DELETE_CONFIRM_OK_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_DELETE_CONFIRM_OK';
const DELETE_CONFIRM_CANCEL_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_DELETE_CONFIRM_CANCEL';
const ACCESS_DENIED_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_ERROR_ACCESS_DENIED';
const FEATURE_DISABLED_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_ERROR_FEATURE_DISABLED';
const DELETE_FAILED_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_ERROR_DELETE_COMMON';

/** The refusals a deletion is answered with; anything else is told by the common phrase. */
const REFUSAL_MESSAGE_IDS: { +[string]: string } = Object.freeze({
	ACCESS_DENIED: ACCESS_DENIED_MESSAGE_ID,
	FEATURE_DISABLED: FEATURE_DISABLED_MESSAGE_ID,
});

/**
 * A saved message is read, not filled in: the frame, the ground and the paddings of a field belong to
 * the editing of one and are drawn around the text by this component instead (`--editing`).
 */
const VISUAL_OPTIONS = Object.freeze({
	borderWidth: '0',
	colorBackground: 'transparent',
	blockSpaceInline: '0',
	blockSpaceStack: '0',
});

export const NoteMessage = defineComponent({
	name: 'BizprocdesignerNoteMessage',
	components: { Avatar, HeadlineXs, MenuButton, Text3Xs },
	props: {
		message: {
			/** @type TemplateNoteMessage */
			type: Object,
			required: true,
		},
		// the hint of the mentions of an edit answers with the editors of this template and nobody else
		templateId: {
			type: Number,
			required: true,
		},
		// The author is resolved for the whole thread at once: DTO-02 carries the identifier alone, and
		// a message asking for a name and a photo of its own would ask once per message.
		author: {
			/** @type EditorUser */
			type: Object,
			default: null,
		},
		// the message is the one the field of the thread is editing right now
		isEditing: {
			type: Boolean,
			default: false,
		},
		// the notes are read-only: the message is read and neither edited nor deleted from here
		readonly: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['edit', 'deleting'],
	setup(): Object
	{
		const { getMessage } = useLoc();

		return {
			getMessage,
			notesStore: useNotesStore(),
			toastStore: useToastStore(),
			AirButtonStyle,
			Outline,
			actionsButtonSize: ButtonSize.SMALL,
		};
	},
	computed: {
		authorText(): string
		{
			return Type.isStringFilled(this.author?.name)
				? this.author.name
				: this.getMessage(AUTHOR_UNKNOWN_MESSAGE_ID)
			;
		},
		/**
		 * The face of the author, the same one the marker of the note carries on the schema: the photo,
		 * the initials of the name where there is no photo, and the faceless avatar of the design
		 * system where the portal said nothing about the employee. The name of the phrase that stands
		 * in for an unknown author is not sent here - initials made of it would name nobody.
		 *
		 * The name reaches the avatar as its title: that is what the initials are worked out from, and
		 * the tooltip it would show is out of reach of the pointer anyway (note-message.css).
		 */
		avatarOptions(): { size: number, title: string, picPath: string | null }
		{
			return {
				size: AVATAR_SIZE,
				title: this.author?.name ?? '',
				picPath: this.author?.avatarUrl ?? null,
			};
		},
		// The avatar is redrawn by its own class and not by Vue, so a photo that arrived later needs
		// the component built anew.
		avatarKey(): string
		{
			return `${this.message.authorId}:${this.author?.name ?? ''}:${this.author?.avatarUrl ?? ''}`;
		},
		writtenAt(): number
		{
			const written = Date.parse(this.message.createdAt);

			return Number.isNaN(written) ? 0 : written;
		},
		timeText(): string
		{
			return formatRelativeTime(this.writtenAt, this.getMessage);
		},
		// The relative label rounds the time off, so the exact one is kept within reach of a pointer.
		exactTime(): string
		{
			return this.writtenAt === 0
				? ''
				: DateTimeFormat.format(
					DateTimeFormat.getFormat('FORMAT_DATETIME'),
					new Date(this.writtenAt),
				)
			;
		},
		isEdited(): boolean
		{
			return Type.isStringFilled(this.message.modifiedAt);
		},
		editedText(): string
		{
			return this.getMessage(EDITED_MESSAGE_ID);
		},
		actionsLabel(): string
		{
			return this.getMessage(ACTIONS_MESSAGE_ID);
		},
		// The actions belong to the author of the message alone (`canEdit`), and to nobody at all while
		// the notes are read-only. Neither is the protection: the server refuses either way (AC-039).
		hasActions(): boolean
		{
			return this.message.canEdit === true && !this.readonly;
		},
		/**
		 * Whether this message is the whole of its note, so that deleting it takes the note off the
		 * schema with everything written in it. The conversation held by the store is what says it: a
		 * thread that is open has been read whole from the server (API-07), and it is the only reading
		 * of the note that is current at the moment of the click. The `messageCount` of the marker is
		 * not that reading - it only ever moves by an answer of the server (ALG-03) and lags behind an
		 * open thread by whatever was written into it since.
		 */
		isLastMessage(): boolean
		{
			const messages: TemplateNoteMessage[] = this.notesStore.messages[this.message.noteId] ?? [];

			return messages.length === 1 && messages[0].id === this.message.id;
		},
		menuOptions(): Object
		{
			return {
				items: [
					{
						title: this.getMessage(ACTION_EDIT_MESSAGE_ID),
						icon: Outline.EDIT_M,
						dataset: { testid: this.$testId(EDIT_ITEM_TEST_ID, String(this.message.id)) },
						onClick: () => this.$emit('edit'),
					},
					{
						title: this.getMessage(ACTION_DELETE_MESSAGE_ID),
						icon: Outline.TRASHCAN,
						design: 'alert',
						dataset: { testid: this.$testId(DELETE_ITEM_TEST_ID, String(this.message.id)) },
						onClick: () => this.handleDeleteClick(),
					},
				],
			};
		},
		messageTestId(): string
		{
			return this.$testId(MESSAGE_TEST_ID, String(this.message.id));
		},
		actionsTestId(): string
		{
			return this.$testId(ACTIONS_TEST_ID, String(this.message.id));
		},
		// The dataset key is lower-case on purpose: `testid` renders as data-testid, the attribute
		// page.getByTestId() looks for, while a camel-cased `testId` would render data-test-id.
		actionsButtonDataset(): { testid: string }
		{
			return { testid: this.$testId(ACTIONS_BUTTON_TEST_ID, String(this.message.id)) };
		},
		// The body of the message, and the field an edit of it is written in: ui.text-editor renders
		// into this node either way, so one label reaches both.
		textTestId(): string
		{
			return this.$testId(TEXT_TEST_ID, String(this.message.id));
		},
		authorTestId(): string
		{
			return this.$testId(AUTHOR_TEST_ID, String(this.message.id));
		},
		timeTestId(): string
		{
			return this.$testId(TIME_TEST_ID, String(this.message.id));
		},
		editedTestId(): string
		{
			return this.$testId(EDITED_TEST_ID, String(this.message.id));
		},
	},
	watch: {
		/**
		 * The text of a message changes under this component whenever it is written elsewhere: an edit
		 * of another tab arrives as a live signal, and an edit of this one is answered by the server.
		 * Either way the message shows what the server has.
		 */
		'message.text': function(text: string): void
		{
			this.editor?.setText(text);
		},
	},
	created(): void
	{
		// Off data() on purpose: the editor keeps private fields and drops its own prototype in
		// destroy(), neither of which survives a reactive proxy, and nothing renders it.
		this.editor = null;
	},
	mounted(): void
	{
		this.editor = new TextEditor({
			...createNoteEditorOptions({
				templateId: this.templateId,
				placeholder: '',
			}),
			// The saved text is parsed into the nodes of a document by the editor; the heights of a
			// field of its own belong to one being typed into and not to a message being read.
			content: this.message.text,
			editable: false,
			minHeight: null,
			maxHeight: null,
			visualOptions: { ...VISUAL_OPTIONS },
		});

		this.editor.renderTo(this.$refs.container);
	},
	beforeUnmount(): void
	{
		this.editor?.destroy();
		this.editor = null;
	},
	methods: {
		/**
		 * A message that is one of several is deleted by the click itself: it takes nothing but itself
		 * away. The last one takes the note and the whole of its conversation, and that is as final as
		 * the completion of a discussion - so the same dialog of the design system asks first, and
		 * closing it without an answer leaves everything as it was.
		 */
		handleDeleteClick(): void
		{
			if (!this.isLastMessage)
			{
				void this.handleDelete();

				return;
			}

			askNoteAction({
				title: this.getMessage(DELETE_CONFIRM_TITLE_MESSAGE_ID),
				text: this.getMessage(DELETE_CONFIRM_MESSAGE_ID),
				confirmText: this.getMessage(DELETE_CONFIRM_OK_MESSAGE_ID),
				cancelText: this.getMessage(DELETE_CONFIRM_CANCEL_MESSAGE_ID),
				onConfirm: () => {
					void this.handleDelete();
				},
			});
		},
		/**
		 * The message leaves the thread with the click and comes back if the server refuses to take it,
		 * so a refusal has to outlive this component: it is told by the editor and not by a row that is
		 * no longer in the document. Whether the note itself is gone with the message is the answer of
		 * the server (`noteRemoved`) and never a count of the messages left here (ERR-012); the store
		 * is the one that acts on that answer, and the thread closes with the note it took away.
		 */
		async handleDelete(): Promise<void>
		{
			// WCAG 2.4.3. The row leaves the thread, and the menu the deletion was asked from leaves
			// before it. Whatever holds the focus at this point is going away either way - the item of
			// the menu, drawn beside the page and not in this row, or the button the menu was opened
			// from - so the focus is handed on without asking where it stands. Taking it now is also
			// what keeps it: a menu closing after the focus has left its own tree leaves it alone.
			this.$emit('deleting');

			try
			{
				await this.notesStore.deleteMessage(this.message.id);
			}
			catch (error)
			{
				const code: string | null = error?.code ?? null;
				const isNamed = code !== null && Object.hasOwn(REFUSAL_MESSAGE_IDS, code);

				this.toastStore.addWarning(
					this.getMessage(isNamed ? REFUSAL_MESSAGE_IDS[code] : DELETE_FAILED_MESSAGE_ID),
				);
			}
		},
	},
	template: `
		<article
			class="editor-chart-note-message"
			:class="{ '--editing': isEditing }"
			:data-testid="messageTestId"
		>
			<Avatar
				:key="avatarKey"
				class="editor-chart-note-message__photo"
				:options="avatarOptions"
				aria-hidden="true"
			/>
			<div class="editor-chart-note-message__body">
				<header class="editor-chart-note-message__head">
					<HeadlineXs
						accent
						className="editor-chart-note-message__author"
						:data-testid="authorTestId"
					>{{ authorText }}</HeadlineXs>
					<Text3Xs
						className="editor-chart-note-message__time"
						:title="exactTime"
						:data-testid="timeTestId"
					>{{ timeText }}</Text3Xs>
					<Text3Xs
						v-if="isEdited"
						className="editor-chart-note-message__edited"
						:data-testid="editedTestId"
					>{{ editedText }}</Text3Xs>
					<span
						v-if="hasActions"
						class="editor-chart-note-message__actions"
						:data-testid="actionsTestId"
					>
						<MenuButton
							:icon="Outline.MORE_M"
							:buttonStyle="AirButtonStyle.PLAIN_NO_ACCENT"
							:size="actionsButtonSize"
							:options="menuOptions"
							:dataset="actionsButtonDataset"
							:ariaLabel="actionsLabel"
						/>
					</span>
				</header>
				<!-- ui.text-editor owns the children of this node; anything Vue renders stays its sibling -->
				<div
					class="editor-chart-note-message__text"
					:data-testid="textTestId"
					ref="container"
				></div>
				</div>
		</article>
	`,
});
