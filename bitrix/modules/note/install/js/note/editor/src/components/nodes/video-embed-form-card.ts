import { Loc } from 'main.core';
import { defineComponent } from 'ui.vue3';
import { BInput, InputDesign } from 'ui.system.input.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { HeadlineXs, TextSm } from 'ui.system.typography.vue';

// Every card ties its field to its own error by id: two cards can be open side by side.
let cardSequence = 0;

/**
 * The form the author types a video link into. Knows nothing about players, resolving or the
 * document: it reports a confirmed link, a cancellation and a card walked away from, and shows the
 * error when the link it reported turns out to be one no player is known for.
 *
 * Serves both the card that inserts a player and the panel that repoints one already in the
 * document; the caller supplies the link to start from, the two texts that name the operation and
 * the prefix its own handles are built from.
 */
export const VideoEmbedFormCardComponent = defineComponent({
	name: 'NoteEditorVideoEmbedFormCard',
	components: {
		BInput,
		HeadlineXs,
		TextSm,
		UiButton,
	},
	props: {
		// The link the field opens on: empty for a new player, the current one for a player being
		// repointed - an author changing a link fixes what is there rather than retyping it.
		initialUrl: {
			type: String,
			default: '',
		},
		titleText: {
			type: String,
			default: () => Loc.getMessage('NOTE_EDITOR_VIDEO_LINK_TITLE'),
		},
		submitText: {
			type: String,
			default: () => Loc.getMessage('NOTE_EDITOR_VIDEO_LINK_SUBMIT'),
		},
		// An insert card and a source panel can be open over the same document, so each form needs
		// handles of its own for the tests to tell them apart.
		testIdPrefix: {
			type: String,
			default: 'note-editor-video-link',
		},
		// A card of a collaborative document is shown to everyone editing it, but only the session
		// that put it there fills it in: for anybody else the form is on display, not in use.
		interactive: {
			type: Boolean,
			default: true,
		},
		/**
		 * @type {function(string): boolean} false when no player is known for the link.
		 */
		onSubmit: {
			type: Function,
			required: true,
		},
		onCancel: {
			type: Function,
			required: true,
		},
		onAbandon: {
			type: Function,
			required: true,
		},
	},
	setup()
	{
		cardSequence += 1;

		return {
			AirButtonStyle,
			ButtonSize,
			errorId: `note-editor-video-link-error-${cardSequence}`,
		};
	},
	data()
	{
		return {
			url: this.initialUrl,
			rejectedUrl: '',
		};
	},
	computed: {
		testIds()
		{
			return {
				card: `${this.testIdPrefix}-card`,
				input: `${this.testIdPrefix}-input`,
				submit: `${this.testIdPrefix}-submit`,
				cancel: `${this.testIdPrefix}-cancel`,
				error: `${this.testIdPrefix}-error`,
			};
		},
		trimmedUrl()
		{
			return this.url.trim();
		},
		isEmpty()
		{
			return this.trimmedUrl === '';
		},
		// The error belongs to the link that was refused, so editing the field clears it by itself.
		errorMessage()
		{
			return !this.isEmpty && this.trimmedUrl === this.rejectedUrl
				? Loc.getMessage('NOTE_EDITOR_VIDEO_LINK_ERROR')
				: ''
			;
		},
		fieldDesign()
		{
			return this.interactive ? InputDesign.Grey : InputDesign.Disabled;
		},
	},
	watch: {
		// The error is put on the field and taken off it again while the author types, and it is the
		// field that carries the state: the mark that the value was refused, and the description it
		// is read out with. The DOM the error node lives in is written by the same change, so this
		// waits for it.
		errorMessage: {
			handler()
			{
				this.describeFieldState();
			},
			flush: 'post',
		},
	},
	mounted()
	{
		const input = this.fieldInput();
		if (input)
		{
			// BInput has no prop for the handle the e2e types into, and it belongs on the control
			// itself.
			input.dataset.testid = this.testIds.input;
		}

		this.describeFieldState();

		if (!this.interactive)
		{
			return;
		}

		// The card mounts from inside the ProseMirror update that inserted it, and the editor syncs
		// the document selection to the DOM right afterwards - taking the focus back from anything
		// that claimed it earlier than the next tick.
		void this.$nextTick(() => {
			this.$refs.field?.focus();
			// Focus alone leaves the caret where the browser likes; the end of the link is where
			// editing an existing one starts.
			if (input && this.url !== '')
			{
				input.setSelectionRange(this.url.length, this.url.length);
			}
		});
	},
	methods: {
		fieldInput()
		{
			return this.$refs.field?.$el?.querySelector('input') ?? null;
		},
		/**
		 * BInput has a prop for neither, and both describe the state of the control itself: the
		 * refused value a screen reader announces on the field, and the error node it is read out
		 * with. The error is the only thing the field is described by, so with no error there is
		 * nothing to point at - and a description left pointing at a node the template took out is
		 * worse than none.
		 *
		 * @return {void}
		 */
		describeFieldState()
		{
			const input = this.fieldInput();
			if (!input)
			{
				return;
			}

			// The same condition the error node is rendered on, so the description never points at a
			// node the template left out.
			const hasError = Boolean(this.errorMessage);

			if (hasError)
			{
				input.setAttribute('aria-describedby', this.errorId);
				input.setAttribute('aria-invalid', 'true');
			}
			else
			{
				input.removeAttribute('aria-describedby');
				input.removeAttribute('aria-invalid');
			}
		},
		handleSubmit()
		{
			if (this.isEmpty || !this.interactive)
			{
				return;
			}

			if (!this.onSubmit(this.trimmedUrl))
			{
				this.rejectedUrl = this.trimmedUrl;
			}
		},
		handleCancel()
		{
			if (this.interactive)
			{
				this.onCancel();
			}
		},
		// Focus moving between the field and the card's own buttons is not leaving the card, and a
		// card with a link half typed into it stays until the author says otherwise. Walking away
		// from a card that is not this session's is not walking away from anything: the card is the
		// author's to keep or drop, whatever anyone else clicks on.
		handleFocusOut(event)
		{
			const staysInsideCard = event.relatedTarget instanceof Node
				&& this.$el.contains(event.relatedTarget)
			;

			if (staysInsideCard || !this.isEmpty || !this.interactive)
			{
				return;
			}

			this.onAbandon();
		},
	},
	// language=Vue
	template: `
		<div
			class="note-editor-video-link-card__inner"
			:data-testid="testIds.card"
			@focusout="handleFocusOut"
			@keydown.esc.prevent.stop="handleCancel"
		>
			<HeadlineXs class-name="note-editor-video-link-card__title">{{ titleText }}</HeadlineXs>
			<BInput
				ref="field"
				v-model="url"
				type="url"
				stretched
				:design="fieldDesign"
				:aria-label="$Bitrix.Loc.getMessage('NOTE_EDITOR_VIDEO_LINK_INPUT_LABEL')"
				:placeholder="$Bitrix.Loc.getMessage('NOTE_EDITOR_VIDEO_LINK_PLACEHOLDER')"
				@keydown.enter.prevent="handleSubmit"
			/>
			<TextSm
				v-if="errorMessage"
				:id="errorId"
				tag="div"
				role="alert"
				class-name="note-editor-video-link-card__error"
				:data-testid="testIds.error"
			>{{ errorMessage }}</TextSm>
			<div class="note-editor-video-link-card__actions">
				<UiButton
					:text="submitText"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.FILLED"
					:disabled="isEmpty || !interactive"
					:dataset="{ testid: testIds.submit }"
					@click="handleSubmit"
				/>
				<UiButton
					:text="$Bitrix.Loc.getMessage('NOTE_EDITOR_VIDEO_LINK_CANCEL')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.PLAIN"
					:disabled="!interactive"
					:dataset="{ testid: testIds.cancel }"
					@click="handleCancel"
				/>
			</div>
		</div>
	`,
});
