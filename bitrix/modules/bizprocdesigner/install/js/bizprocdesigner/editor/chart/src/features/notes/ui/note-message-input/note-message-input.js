/**
 * The field a reply in a note is written in. The mentions of it are answered by the provider of
 * the template editors (TPL-01), and the value is sent exactly as the editor serialises it: the markup
 * a message may keep is decided by the server (DTO-03), and a second opinion on the client would only
 * disagree with it.
 *
 * The same field edits a message already written: the text of it arrives here, the sending saves it
 * back, and the cross beside the sending gives the edit up. An edit is written where a reply is
 * written because they are the same work - and the message being edited is not a field of its own in
 * the middle of the conversation.
 *
 * The text written here survives every refusal - of the server, of the connection and of the limits
 * (ERR-002, ERR-011): the field is cleared by a saved message alone. A message that was saved while its
 * notifications were not is told apart from a refusal, because the two ask for different things from
 * the person at the keyboard (ERR-003, ERR-004).
 */

import { Avatar } from 'ui.vue3.components.avatar';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { Dom, Loc, Text, Type } from 'main.core';
import { TextEditor } from 'ui.text-editor';
import { Text3Xs, TextXs } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';
import { hint } from 'ui.vue3.directives.hint';

import { useNotesStore, type WrittenMessageOutcome } from '../../../../entities/notes';
import { useCurrentEditorUser, useLoc } from '../../../../shared/composables';
import { createNoteEditorOptions } from '../../lib/editor-options';

import './note-message-input.css';

const INPUT_TEST_ID = 'bizprocdesigner-note-message-input';
const EDITOR_TEST_ID = 'bizprocdesigner-note-message-input-editor';
const SEND_TEST_ID = 'bizprocdesigner-note-message-input-send';
const CANCEL_TEST_ID = 'bizprocdesigner-note-message-input-cancel';
const STATUS_TEST_ID = 'bizprocdesigner-note-message-input-status';
const COUNTER_TEST_ID = 'bizprocdesigner-note-message-input-counter';

const MENTION_HINT_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_INPUT_MENTION_HINT';
const EDIT_ARIA_LABEL_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_EDIT_ARIA_LABEL';
const EDIT_SAVE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_EDIT_SAVE';
const EDIT_CANCEL_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_EDIT_CANCEL';
const REVISION_MISMATCH_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_ERROR_REVISION_MISMATCH';
const EDIT_FAILED_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_ERROR_SAVE_COMMON';
const PLACEHOLDER_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_INPUT_PLACEHOLDER';
const ARIA_LABEL_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_INPUT_ARIA_LABEL';
const SEND_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_INPUT_SEND';
const COUNTER_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_INPUT_COUNTER';
const EMPTY_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_INPUT_ERROR_EMPTY';
const TOO_LONG_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_INPUT_ERROR_TOO_LONG';
const MENTION_LIMIT_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_INPUT_ERROR_MENTION_LIMIT';
const MESSAGE_LIMIT_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_INPUT_ERROR_MESSAGE_LIMIT';
const ACCESS_DENIED_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_INPUT_ERROR_ACCESS_DENIED';
const FEATURE_DISABLED_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_INPUT_ERROR_FEATURE_DISABLED';
const COMMON_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_INPUT_ERROR_COMMON';
const UNAVAILABLE_MENTIONS_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_INPUT_NOTICE_MENTIONS';
const NOTIFY_FAILED_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_NOTE_MESSAGE_INPUT_NOTICE_NOTIFY_FAILED';

const AVATAR_SIZE = 24;
const SEND_ICON_SIZE = 20;
/* White on a colour stays white in every theme, which the ordinary white of a surface does not. */
const SEND_ICON_COLOR = 'var(--ui-color-base-white-fixed)';
const CANCEL_ICON_COLOR = 'var(--ui-color-base-3)';
const HINT_TIMEOUT_MS = 2000;

/**
 * The field is a pill of its own, so the editor inside it is drawn without a frame and without a
 * ground: both belong to the pill. The room above and below the line is what centres it against the
 * button beside it.
 */
const VISUAL_OPTIONS = Object.freeze({
	borderWidth: '0',
	colorBackground: 'transparent',
	blockSpaceInline: '0',
	blockSpaceStack: '2px',
});

/**
 * How close to the limit the counter starts to be shown. A field that counts every character of every
 * reply says nothing for most of them: the limit is five hundred times longer than a note is written.
 */
const COUNTER_THRESHOLD = 100;

/**
 * The refusals whose whole explanation is one phrase. The two that name a number of their own - the
 * length of a message and the count of its mentions - are built apart, because a limit that has not
 * arrived from the server cannot be named.
 *
 * The quota of the notes of a template and the revision of a message answer a creation and an edit;
 * a reply creates no note and overwrites no message, and neither code reaches here.
 */
const REFUSAL_MESSAGE_IDS: { +[string]: string } = Object.freeze({
	EMPTY_MESSAGE: EMPTY_MESSAGE_ID,
	MESSAGE_LIMIT_REACHED: MESSAGE_LIMIT_MESSAGE_ID,
	ACCESS_DENIED: ACCESS_DENIED_MESSAGE_ID,
	FEATURE_DISABLED: FEATURE_DISABLED_MESSAGE_ID,
	// answered to an edit alone: a reply overwrites no message and never meets it
	REVISION_MISMATCH: REVISION_MISMATCH_MESSAGE_ID,
});

export const NoteMessageInput = defineComponent({
	name: 'BizprocdesignerNoteMessageInput',
	components: { Avatar, BIcon, Text3Xs, TextXs },
	directives: { hint },
	props: {
		noteId: {
			type: Number,
			required: true,
		},
		// the hint of the mentions answers with the editors of this template and with nobody else
		templateId: {
			type: Number,
			required: true,
		},
		// The message being edited, or nothing while a reply is being written: the field is the one
		// place a note is written in, and an edit is written in it as a reply is.
		editedMessage: {
			/** @type TemplateNoteMessage */
			type: Object,
			default: null,
		},
		// The notes are read-only: the field stays where it is, holding whatever was typed into it,
		// and nothing is written or sent from it. It is not taken off the screen, because a field that
		// comes and goes takes the reply typed into it along (AC-037d).
		readonly: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['sent', 'edited', 'cancel-edit', 'resized'],
	setup(): Object
	{
		const { getMessage } = useLoc();
		const { currentUser, loadCurrentUser } = useCurrentEditorUser();

		return {
			getMessage,
			currentUser,
			loadCurrentUser,
			notesStore: useNotesStore(),
			sendIcon: Outline.ARROW_TOP_M,
			saveIcon: Outline.CHECK_M,
			cancelIcon: Outline.CROSS_M,
			sendIconSize: SEND_ICON_SIZE,
			sendIconColor: SEND_ICON_COLOR,
			cancelIconColor: CANCEL_ICON_COLOR,
		};
	},
	data(): Object
	{
		return {
			// the value as the editor serialises it, kept here so the length and the button follow it
			text: '',
			refusal: '',
			notices: [],
			isSending: false,
			statusId: `editor-chart-note-message-input-status-${Text.getRandom().toLowerCase()}`,
		};
	},
	computed: {
		// The length is measured the way the server measures it: on the value as it is sent, trimmed.
		length(): number
		{
			return this.text.trim().length;
		},
		// A limit that has not arrived with the list of the notes holds nothing back.
		messageLimit(): number
		{
			return this.notesStore.limits.messageLength;
		},
		mentionLimit(): number
		{
			return this.notesStore.limits.mentionsPerMessage;
		},
		isTooLong(): boolean
		{
			return this.messageLimit > 0 && this.length > this.messageLimit;
		},
		isEmpty(): boolean
		{
			return this.length === 0;
		},
		canSend(): boolean
		{
			return !this.readonly && !this.isSending && !this.isEmpty && !this.isTooLong;
		},
		// An edit is written in this field, and while it is, the field answers for the message it came
		// from: what is sent goes back into that message instead of starting a new one.
		isEditing(): boolean
		{
			return this.editedMessage !== null;
		},
		// The limit is told before the server is called; its refusal by the same reason is a backstop.
		errorText(): string
		{
			return this.isTooLong ? this.tooLongText() : this.refusal;
		},
		// The counter keeps out of the way until the limit is within reach of what is being written.
		hasCounter(): boolean
		{
			return this.messageLimit > 0 && (this.messageLimit - this.length) < COUNTER_THRESHOLD;
		},
		counterText(): string
		{
			return this.getMessage(COUNTER_MESSAGE_ID, {
				'#LENGTH#': String(this.length),
				'#LIMIT#': String(this.messageLimit),
			});
		},
		counterClasses(): string[]
		{
			const classes = ['editor-chart-note-message-input__counter'];

			return this.isTooLong ? [...classes, '--over'] : classes;
		},
		sendText(): string
		{
			return this.getMessage(this.isEditing ? EDIT_SAVE_MESSAGE_ID : SEND_MESSAGE_ID);
		},
		sendIconName(): string
		{
			return this.isEditing ? this.saveIcon : this.sendIcon;
		},
		cancelText(): string
		{
			return this.getMessage(EDIT_CANCEL_MESSAGE_ID);
		},
		cancelHint(): { text: string, timeout: number, popupOptions: Object }
		{
			return {
				text: this.cancelText,
				timeout: HINT_TIMEOUT_MS,
				popupOptions: { closeByEsc: true, ariaLabel: this.cancelText, role: 'tooltip' },
			};
		},
		cancelTestId(): string
		{
			return this.$testId(CANCEL_TEST_ID);
		},
		sendHint(): { text: string, timeout: number, popupOptions: Object }
		{
			return {
				text: this.sendText,
				timeout: HINT_TIMEOUT_MS,
				popupOptions: { closeByEsc: true, ariaLabel: this.sendText, role: 'tooltip' },
			};
		},
		sendClasses(): { [string]: boolean }
		{
			return { '--ready': this.canSend };
		},
		/**
		 * The mention is no longer written into the prompt of the field - the pill holds one short line
		 * - so it is told under the text it applies to, and only while there is text to apply it to.
		 */
		hasMentionHint(): boolean
		{
			return !this.isEmpty && this.errorText === '';
		},
		mentionHintText(): string
		{
			return this.getMessage(MENTION_HINT_MESSAGE_ID);
		},
		// The reply is written by whoever is signed in, so the photo beside the field is theirs - and
		// the initials of their name where there is no photo, as everywhere else in the notes.
		avatarOptions(): { size: number, title: string, picPath: string | null }
		{
			return {
				size: AVATAR_SIZE,
				title: this.currentUser?.name ?? '',
				picPath: this.currentUser?.avatarUrl ?? null,
			};
		},
		// The avatar is redrawn by its own class and not by Vue, so a photo that arrived later needs
		// the component built anew.
		avatarKey(): string
		{
			return `${this.currentUser?.name ?? ''}:${this.currentUser?.avatarUrl ?? ''}`;
		},
		inputTestId(): string
		{
			return this.$testId(INPUT_TEST_ID);
		},
		// ui.text-editor renders the area a reply is typed into as a child of this node, so the label
		// of the area is the one of its host: the editor owns everything below it.
		editorTestId(): string
		{
			return this.$testId(EDITOR_TEST_ID);
		},
		statusTestId(): string
		{
			return this.$testId(STATUS_TEST_ID);
		},
		counterTestId(): string
		{
			return this.$testId(COUNTER_TEST_ID);
		},
		sendTestId(): string
		{
			return this.$testId(SEND_TEST_ID);
		},
	},
	watch: {
		// The right may be taken away while the field stands open, and given back with a restore of
		// the template: what was typed stays either way, and only the typing itself is turned off.
		readonly(isReadonly: boolean): void
		{
			this.editor?.setEditable(!isReadonly);
			this.applyReadonlyState(isReadonly);
		},
		// The refusal is written onto the field as well as beside it, and it is taken off together
		// with the text of it.
		errorText(text: string): void
		{
			this.applyInvalidState(text !== '');
		},
		/**
		 * An edit begins and ends by what the thread hands over. Beginning it puts the message into
		 * the field and the caret after it; ending it gives the field back to the reply that was
		 * being written in it, whichever way the edit ended - saved, given up, or the message
		 * deleted from under it.
		 */
		editedMessage(message: Object | null, previous: Object | null): void
		{
			// The conversation is read anew on every live signal, so the very message being edited
			// comes back here as another object of the same edit. Nothing began or ended by that, and
			// what stands in the field is the edit itself: the message as the server has it now is put
			// in by the refusal by the revision and by nothing else (ERR-007).
			if (message !== null && previous !== null && message.id === previous.id)
			{
				return;
			}

			this.refusal = '';
			this.notices = [];

			// One field writes both, so the reply begun and not sent is put aside for as long as the
			// edit holds the field. An edit started over another edit takes nothing aside: the reply
			// was put away by the first of them and is waiting there still.
			if (message !== null && previous === null)
			{
				this.replyDraft = this.text;
			}

			const text = message === null ? this.replyDraft : (message.text ?? '');

			if (message === null)
			{
				this.replyDraft = '';
			}

			this.applyText(text);
			// What the editor made of the message is the unedited form of it, and an edit is
			// anything that differs from that form.
			this.editedInitialText = this.text;
			this.applyTextFieldSemantics();

			if (message !== null)
			{
				this.editor?.focus(null, { defaultSelection: 'rootEnd' });
			}
		},
	},
	created(): void
	{
		// Off data() on purpose: the editor keeps private fields and drops its own prototype in
		// destroy(), neither of which survives a reactive proxy, and nothing renders it.
		this.editor = null;
		// The text of the message being edited as the editor serialises it: what is written is
		// compared with this and not with the stored markup, which is the same text in another form.
		this.editedInitialText = '';
		// The reply written and not sent while the field is taken by an edit of a message. Off
		// data() for the same reason: nothing renders it, and the field draws what it holds now.
		this.replyDraft = '';
		// Off data() for the same reason: a flag of one call, and nothing renders it.
		this.isApplyingText = false;
		// The height the field was last seen at, and the watch over it. Off data() for the same
		// reason: the height is told to the thread and drawn by nobody.
		this.editorHeight = null;
		this.sizeObserver = null;
	},
	mounted(): void
	{
		this.editor = new TextEditor({
			...createNoteEditorOptions({
				templateId: this.templateId,
				placeholder: this.getMessage(PLACEHOLDER_MESSAGE_ID),
			}),
			visualOptions: { ...VISUAL_OPTIONS },
			editable: !this.readonly,
			events: {
				onChange: this.handleChange,
				onMetaEnter: this.handleSend,
			},
		});

		this.editor.renderTo(this.$refs.container);
		this.applyTextFieldSemantics();
		this.observeEditorSize();
		void this.loadCurrentUser();
	},
	beforeUnmount(): void
	{
		this.sizeObserver?.disconnect();
		this.sizeObserver = null;
		this.editor?.destroy();
		this.editor = null;
	},
	methods: {
		/**
		 * Whether a reply is written here and not sent: the thread asks before closing over it. A
		 * reply put aside by an edit counts as well - it is out of sight, not given up.
		 *
		 * An edit holds the field with the message it began from, so what counts there is the
		 * departure from that message and not the text of it: an edit nobody touched has nothing to
		 * lose, and the same comparison ends it in `saveEdit`.
		 */
		hasUnsentText(): boolean
		{
			const isFieldDirty = this.isEditing
				? this.text !== this.editedInitialText
				: this.length > 0
			;

			return isFieldDirty || this.replyDraft.trim() !== '';
		},
		/**
		 * Whether a reply is on its way to the server: the field keeps the text until the answer comes,
		 * so until then a written reply and a reply being sent look the same from the outside.
		 */
		isSendingMessage(): boolean
		{
			return this.isSending;
		},
		/**
		 * The editor reports its own rendering as a change too - of the empty initial state, and of the
		 * emptying that follows a sent message. Neither is an edit, and the answer of the server about
		 * the message just sent has to outlive the second one.
		 */
		handleChange(): void
		{
			const text = this.editor?.getText() ?? '';
			if (text === this.text)
			{
				return;
			}

			this.text = text;

			// The text put into the field by the component itself - a message taken up for editing,
			// the one the server answered a refusal with - is not written by anybody: the
			// explanation standing beside the field belongs to what was there before it.
			if (this.isApplyingText)
			{
				return;
			}

			// What the server said about the previous message no longer describes the one being written.
			this.refusal = '';
			this.notices = [];
		},
		/**
		 * The field grows with what is written into it and takes that height from the conversation
		 * above it, so whoever reads the conversation at its end is told to stay there. It is the
		 * height that is watched and not the typing: a line of text is written in many keystrokes and
		 * grows the field once, while the thread answers every one of them by laying out every
		 * message it draws.
		 */
		observeEditorSize(): void
		{
			if (!Type.isFunction(ResizeObserver) || !Type.isDomNode(this.$refs.container))
			{
				return;
			}

			this.sizeObserver = new ResizeObserver((entries: ResizeObserverEntry[]) => {
				this.reportEditorHeight(entries[entries.length - 1]?.contentRect?.height ?? 0);
			});
			this.sizeObserver.observe(this.$refs.container);
		},
		reportEditorHeight(height: number): void
		{
			if (this.editorHeight === height)
			{
				return;
			}

			// The field as it was drawn is the height everything else is a change of.
			const isGrowth = this.editorHeight !== null;
			this.editorHeight = height;

			if (isGrowth)
			{
				this.$emit('resized');
			}
		},
		/**
		 * Puts a text into the field and takes back the form the editor serialises it into: it is
		 * that form a written edit is compared with. The commit is asked for at once, because a
		 * batched one reaches the field a turn later and a text already in the very form the editor
		 * keeps reports no change at all - the form would then never be read back.
		 */
		applyText(text: string): void
		{
			this.isApplyingText = true;
			try
			{
				this.editor?.setText(text, { discrete: true });
				this.text = this.editor?.getText() ?? text;
			}
			finally
			{
				this.isApplyingText = false;
			}
		},
		tooLongText(): string
		{
			return this.getMessage(TOO_LONG_MESSAGE_ID, { '#LIMIT#': String(this.messageLimit) });
		},
		/**
		 * The code of the refusal is the whole contract of the server, so every one of them is named
		 * here. The two limits are told with their number only when the number is known; without it the
		 * plain refusal is left.
		 */
		refusalText(error: mixed): string
		{
			const code: string | null = error?.code ?? null;
			const commonMessageId = this.isEditing ? EDIT_FAILED_MESSAGE_ID : COMMON_MESSAGE_ID;

			if (code === 'MESSAGE_TOO_LONG')
			{
				return this.messageLimit > 0 ? this.tooLongText() : this.getMessage(commonMessageId);
			}

			if (code === 'MENTION_LIMIT_REACHED')
			{
				return this.mentionLimit > 0
					? this.getMessage(MENTION_LIMIT_MESSAGE_ID, { '#LIMIT#': String(this.mentionLimit) })
					: this.getMessage(commonMessageId)
				;
			}

			const isNamed = code !== null && Object.hasOwn(REFUSAL_MESSAGE_IDS, code);

			return this.getMessage(isNamed ? REFUSAL_MESSAGE_IDS[code] : commonMessageId);
		},
		/**
		 * The message is saved either way, so what became of its notifications is told beside it and not
		 * as a failure of the sending (ERR-003, ERR-004).
		 */
		noticesOf(outcome: WrittenMessageOutcome): string[]
		{
			const notices = [];
			const unavailableCount = outcome.unavailableMentions.length;

			if (unavailableCount > 0)
			{
				// The count governs the agreement of the phrase, and one mention out of reach is the
				// usual case, so the phrase is taken in the form of the number and not written once.
				notices.push(Loc.getMessagePlural(UNAVAILABLE_MENTIONS_MESSAGE_ID, unavailableCount, {
					'#COUNT#': String(unavailableCount),
				}));
			}

			if (outcome.notifyFailed)
			{
				notices.push(this.getMessage(NOTIFY_FAILED_MESSAGE_ID));
			}

			return notices;
		},
		async handleSend(): Promise<void>
		{
			// Ctrl+Enter reaches this the same way the button does, so the write lock stops it here too.
			if (this.readonly || this.isSending || this.isTooLong)
			{
				return;
			}

			// An empty message is refused where it was written: the field stays as it is and says what
			// it is waiting for (ERR-001).
			if (this.isEmpty)
			{
				this.refusal = this.getMessage(EMPTY_MESSAGE_ID);

				return;
			}

			if (this.isEditing)
			{
				await this.saveEdit();

				return;
			}

			await this.sendReply();
		},
		async sendReply(): Promise<void>
		{
			this.isSending = true;
			this.refusal = '';
			this.notices = [];
			try
			{
				const outcome: WrittenMessageOutcome = await this.notesStore.replyToNote(
					this.noteId,
					this.text,
				);

				// Only a saved message empties the field; everything else leaves what was written in it.
				// The text is dropped here as well so the change the emptying reports is not read as one.
				this.editor?.clear(false);
				this.text = '';
				this.notices = this.noticesOf(outcome);
				this.$emit('sent', outcome);
			}
			catch (error)
			{
				this.refusal = this.refusalText(error);
			}
			finally
			{
				this.isSending = false;
			}
		},
		/**
		 * The revision the edit was written over travels with it, so an edit made meanwhile is refused
		 * instead of overwritten. The answer of the refusal carries the message as it stands now: it is
		 * put into the field right here, and the edit is made over it knowingly (ERR-007).
		 *
		 * A message whose text was not changed is not sent at all: there is nothing to save, and the
		 * edit simply ends.
		 */
		async saveEdit(): Promise<void>
		{
			if (this.text === this.editedInitialText)
			{
				this.$emit('cancel-edit');

				return;
			}

			this.isSending = true;
			this.refusal = '';
			this.notices = [];
			try
			{
				const outcome: WrittenMessageOutcome = await this.notesStore.updateMessage(
					this.editedMessage.id,
					this.text,
					this.editedMessage.revision,
				);

				this.notices = this.noticesOf(outcome);
				this.$emit('edited', outcome);
			}
			catch (error)
			{
				this.refusal = this.refusalText(error);
				if (error?.code === 'REVISION_MISMATCH')
				{
					this.showActualText(error?.data?.actual ?? null);
				}
			}
			finally
			{
				this.isSending = false;
			}
		},
		/**
		 * The message as the server has it now, taken from the refusal by the revision itself. The
		 * field keeps the edit open over it: nothing was applied, and it is this text the edit has to
		 * be made again.
		 */
		showActualText(actual: Object | null): void
		{
			if (!Type.isStringFilled(actual?.text))
			{
				return;
			}

			this.applyText(actual.text);
			this.editedInitialText = this.text;
		},
		handleCancelEdit(): void
		{
			this.$emit('cancel-edit');
		},
		/**
		 * Escape gives the edit up and stops there: the thread closes by the same key, and a card
		 * closing under an edit would take the edit with it without a word. With nothing being edited
		 * the key travels on and closes the card, as it did before.
		 *
		 * An edit already on its way to the server is not given up either: the answer to it is still
		 * to be put into this field - the actual text of a refusal by the revision - and a field given
		 * back to the reply would take that instead of the edit. The key travels on to the card, which
		 * holds the asking until the sending has been answered for and closes then, the way it does
		 * over a reply being sent (A11Y-14).
		 */
		handleEscape(event: KeyboardEvent): void
		{
			if (!this.isEditing || this.isSending)
			{
				return;
			}

			event.stopPropagation();
			this.handleCancelEdit();
		},
		/**
		 * ui.text-editor renders the input area as a bare contenteditable div and puts its placeholder in
		 * a node of its own, so the area reaches the accessibility tree without the role and without the
		 * name a textarea used to give it. The status line is pointed at once and for good: it is a live
		 * region, and an announcement of it is a change of its text rather than a change of the link.
		 */
		applyTextFieldSemantics(): void
		{
			Dom.attr(this.editor?.getEditableContainer() ?? null, {
				role: 'textbox',
				'aria-multiline': 'true',
				'aria-label': this.getMessage(
					this.isEditing ? EDIT_ARIA_LABEL_MESSAGE_ID : ARIA_LABEL_MESSAGE_ID,
				),
				'aria-describedby': this.statusId,
			});
			this.applyReadonlyState(this.readonly);
			this.applyInvalidState(this.errorText !== '');
		},
		/**
		 * The field says for itself that what stands in it was refused (WCAG 3.3.1): the text of the
		 * refusal is read out of the live region beside it, and without this the field it speaks of
		 * is announced as one with nothing wrong.
		 */
		applyInvalidState(isInvalid: boolean): void
		{
			Dom.attr(
				this.editor?.getEditableContainer() ?? null,
				'aria-invalid',
				isInvalid ? 'true' : null,
			);
		},
		/**
		 * The field stays on the screen under the write lock and holds whatever was typed into it
		 * (AC-037d), so it has to say for itself that nothing more is written here: a field announced
		 * as one that takes text while it takes none says the opposite of what is true.
		 */
		applyReadonlyState(isReadonly: boolean): void
		{
			Dom.attr(
				this.editor?.getEditableContainer() ?? null,
				'aria-readonly',
				isReadonly ? 'true' : null,
			);
		},
	},
	template: `
		<div
			class="editor-chart-note-message-input"
			:data-testid="inputTestId"
			@keydown.esc="handleEscape"
		>
			<div class="editor-chart-note-message-input__row">
				<Avatar
					:key="avatarKey"
					class="editor-chart-note-message-input__photo"
					:options="avatarOptions"
					aria-hidden="true"
				/>
				<div class="editor-chart-note-message-input__field">
					<!-- ui.text-editor owns the children of this node; anything Vue renders stays its sibling -->
					<div
						class="editor-chart-note-message-input__editor"
						:data-testid="editorTestId"
						ref="container"
					></div>
					<button
						type="button"
						class="editor-chart-note-message-input__send"
						:class="sendClasses"
						:disabled="!canSend"
						:aria-label="sendText"
						:data-testid="sendTestId"
						v-hint="sendHint"
						@click="handleSend"
					>
						<BIcon :name="sendIconName" :size="sendIconSize" :color="sendIconColor"/>
					</button>
					<button
						v-if="isEditing"
						type="button"
						class="editor-chart-note-message-input__cancel"
						:aria-label="cancelText"
						:data-testid="cancelTestId"
						:disabled="isSending"
						v-hint="cancelHint"
						@click="handleCancelEdit"
					>
						<BIcon :name="cancelIcon" :size="sendIconSize" :color="cancelIconColor"/>
					</button>
				</div>
			</div>
			<div
				v-if="hasMentionHint || hasCounter"
				class="editor-chart-note-message-input__footer"
			>
				<TextXs
					v-if="hasMentionHint"
					className="editor-chart-note-message-input__mention-hint"
				>{{ mentionHintText }}</TextXs>
				<Text3Xs
					v-if="hasCounter"
					:className="counterClasses"
					:data-testid="counterTestId"
				>{{ counterText }}</Text3Xs>
			</div>
			<div
				:id="statusId"
				class="editor-chart-note-message-input__status"
				:data-testid="statusTestId"
				aria-live="polite"
			>
				<TextXs
					v-if="errorText !== ''"
					className="editor-chart-note-message-input__error"
				>{{ errorText }}</TextXs>
				<TextXs
					v-for="notice in notices"
					:key="notice"
					className="editor-chart-note-message-input__notice"
				>{{ notice }}</TextXs>
			</div>
		</div>
	`,
});
