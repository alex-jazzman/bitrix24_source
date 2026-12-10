import { Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
import { BITRIX_GPT_GRADIENT } from '../../const';

const FORMAT_OTHER = 'other';

/**
 * The BitrixGPT part of the HTML field: a one-line request, sent by its arrow or Enter, and the presets,
 * each sent at once by its chip.
 */
export const InteractiveBlockPrompt = {
	name: 'NoteInteractiveBlockPrompt',
	components: {
		BIcon,
		Chip,
	},
	props: {
		presets: {
			type: Array,
			default: () => [],
		},
		productName: {
			type: String,
			default: '',
		},
		state: {
			type: String,
			default: 'idle',
		},
		initialText: {
			type: String,
			default: '',
		},
	},
	emits: ['submit'],
	data()
	{
		return {
			BITRIX_GPT_GRADIENT,
			ChipDesign,
			ChipSize,
			Outline,
			text: this.isPresetPrompt(this.initialText) ? '' : this.initialText,
		};
	},
	computed: {
		isGenerating(): boolean
		{
			return this.state === 'generating';
		},
		canSend(): boolean
		{
			return !this.isGenerating && this.text.trim() !== '';
		},
		title(): string
		{
			return Loc.getMessage('NOTE_EDITOR_INTERACTIVE_BLOCK_GENERATE_TITLE', { '#COPILOT_NAME#': this.productName });
		},
		placeholder(): string
		{
			return Loc.getMessage('NOTE_EDITOR_INTERACTIVE_BLOCK_PROMPT_PLACEHOLDER_MSGVER_1', {
				'#COPILOT_NAME#': this.productName,
			}) ?? '';
		},
		sendLabel(): string
		{
			return Loc.getMessage('NOTE_EDITOR_INTERACTIVE_BLOCK_SEND_ARIA') ?? '';
		},
		waitingText(): string
		{
			return Loc.getMessage('NOTE_EDITOR_INTERACTIVE_BLOCK_WAITING') ?? '';
		},
		presetsLabel(): string
		{
			return Loc.getMessage('NOTE_EDITOR_INTERACTIVE_BLOCK_PRESETS_ARIA') ?? '';
		},
	},
	watch: {
		// The field given back after a refusal keeps what the author typed; a preset is sent again by its chip
		// and leaves the field as it was.
		initialText(value: string): void
		{
			if (!this.isPresetPrompt(value))
			{
				this.text = value;
			}
		},
		isGenerating(value: boolean): void
		{
			void this.$nextTick(() => {
				if (value)
				{
					this.$refs.status?.focus();
					LiveAnnouncer.announce(this.waitingText);
				}
				else if (this.$el?.contains?.(document.activeElement) || document.activeElement === document.body)
				{
					this.$refs.input?.focus();
				}
			});
		},
	},
	methods: {
		isPresetPrompt(value: string): boolean
		{
			return value !== '' && this.presets.some((preset) => preset.prompt === value);
		},
		// A press on the stroke or the avatar puts the caret in the field, as in the field of the popup.
		focusInput(event: MouseEvent): void
		{
			if (event.target !== this.$refs.input && !event.target.closest?.('button'))
			{
				event.preventDefault();
				this.$refs.input?.focus();
			}
		},
		sendPreset(preset: Object): void
		{
			if (!this.isGenerating)
			{
				this.$emit('submit', String(preset.prompt || preset.title || ''), preset.code);
			}
		},
		// Enter that ends an IME composition confirms the word, it does not send the request.
		sendByEnter(event: KeyboardEvent): void
		{
			if (event.isComposing || event.keyCode === 229)
			{
				return;
			}

			event.preventDefault();
			this.send();
		},
		send(): void
		{
			if (this.canSend)
			{
				this.$emit('submit', this.text.trim(), FORMAT_OTHER);
			}
		},
		presetLabel(preset: Object): string
		{
			return preset.hint ? `${preset.title}: ${preset.hint}` : String(preset.title ?? '');
		},
	},
	// language=Vue
	template: `
		<div class="note-editor-interactive-block-prompt" data-testid="note-editor-interactive-block-prompt">
			<div
				v-if="isGenerating"
				ref="status"
				class="note-editor-interactive-block-prompt__building"
				tabindex="-1"
			>
				<span class="note-editor-interactive-block-prompt__building-text">{{ waitingText }}</span>
				<span class="note-editor-interactive-block-prompt__building-bar"></span>
			</div>
			<div v-show="!isGenerating" class="note-editor-interactive-block-prompt__idle">
				<div class="note-editor-interactive-block-prompt__stack">
					<div
						class="note-editor-interactive-block-prompt__field"
						data-testid="note-editor-interactive-block-input"
						@mousedown="focusInput"
					>
						<span class="note-editor-interactive-block-prompt__avatar" aria-hidden="true">
								<BIcon :name="Outline.BITRIX_GPT" :size="24" :color="BITRIX_GPT_GRADIENT" />
							</span>
						<input
							ref="input"
							v-model="text"
							type="text"
							class="note-editor-interactive-block-prompt__input"
							:placeholder="placeholder"
							:aria-label="title"
							autocomplete="off"
							@keydown.enter="sendByEnter"
						>
						<span class="note-editor-interactive-block-prompt__hotkey" aria-hidden="true">Enter</span>
						<button
							type="button"
							class="note-editor-interactive-block-prompt__send"
							data-testid="note-editor-interactive-block-send"
							:aria-label="sendLabel"
							:title="sendLabel"
							:disabled="!canSend"
							@click="send"
						><BIcon :name="Outline.ARROW_TOP_M" :size="18" /></button>
					</div>
					<div class="note-editor-interactive-block-prompt__presets" role="group" :aria-label="presetsLabel">
						<Chip
							v-for="preset in presets"
							:key="preset.code"
							role="button"
							:aria-label="presetLabel(preset)"
							data-testid="note-editor-interactive-block-preset"
							:text="preset.title"
							:icon="preset.icon"
							:design="ChipDesign.OutlineBitrixGpt"
							:size="ChipSize.Sm"
							rounded
							@click="sendPreset(preset)"
							@keydown.space.prevent="sendPreset(preset)"
						/>
					</div>
				</div>
			</div>
		</div>
	`,
};
