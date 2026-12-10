import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { SearchSpinner } from './search-spinner';

/**
 * A press anywhere in the frame of a field, but on its own controls, puts the caret at the end of the text:
 * the field is one target, not the input alone.
 */
export function focusFieldFrom(event: MouseEvent, input: ?HTMLInputElement): void
{
	if (!input || event.button !== 0 || event.target.closest?.('input, button, [role="button"]'))
	{
		return;
	}

	event.preventDefault();
	input.focus({ preventScroll: true });
	const end = input.value.length;
	input.setSelectionRange?.(end, end);
}

export const SearchInput = {
	name: 'NoteSearchInput',
	components: { BIcon, SearchSpinner },
	props: {
		modelValue: { type: String, default: '' },
		loading: { type: Boolean, default: false },
		placeholder: { type: String, default: '' },
		ariaLabel: { type: String, default: '' },
		// The field with a name for its clear button shows the button while it is not empty.
		clearLabel: { type: String, default: '' },
		enterKeyHint: { type: String, default: '' },
	},
	emits: ['update:modelValue'],
	setup()
	{
		return { Outline };
	},
	methods: {
		focus(options = undefined)
		{
			this.$refs.input.focus(options);
		},
		hasFocus(): boolean
		{
			return Boolean(this.$refs.input) && document.activeElement === this.$refs.input;
		},
		focusFrom(event)
		{
			focusFieldFrom(event, this.$refs.input);
		},
		select()
		{
			this.$refs.input.select();
		},
		clear()
		{
			this.$emit('update:modelValue', '');
			this.focus();
		},
		input(event)
		{
			if (event.target.value !== this.modelValue)
			{
				this.$emit('update:modelValue', event.target.value);
			}
		},
	},
	template: `
		<div class="note-search-input">
			<SearchSpinner v-if="loading"/>
			<BIcon v-else :name="Outline.SEARCH" :size="18" aria-hidden="true"/>
			<input ref="input" type="search" autocomplete="off" spellcheck="false" :value="modelValue"
				:placeholder="placeholder" :aria-label="ariaLabel" :enterkeyhint="enterKeyHint || null"
				@input="input" @compositionend="input" @change="input"/>
			<button v-if="clearLabel && modelValue" type="button" class="note-search-input__clear"
				data-testid="note-search-clear" :aria-label="clearLabel" @mousedown.prevent @click.stop="clear">
				<span class="ui-icon-set --o-circle-cross note-search-input__clear-icon" aria-hidden="true"></span>
			</button>
		</div>
	`,
};
