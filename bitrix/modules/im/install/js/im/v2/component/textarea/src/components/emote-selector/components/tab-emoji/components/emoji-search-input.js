import { BIcon, Outline } from 'ui.icon-set.api.vue';

// @vue/component
export const EmojiSearchInput = {
	name: 'EmojiSearchInput',
	components: { BIcon },
	props: {
		modelValue: {
			type: String,
			required: true,
		},
		resultsId: {
			type: String,
			required: true,
		},
		// Whether the block carrying `resultsId` is in the document at all. Not the same question as
		// `expanded`: an empty outcome collapses the combobox but still renders a block with that id.
		resultsRendered: {
			type: Boolean,
			required: true,
		},
		activeDescendant: {
			type: String,
			default: '',
		},
		expanded: {
			type: Boolean,
			required: true,
		},
		loading: {
			type: Boolean,
			default: false,
		},
		placeholder: {
			type: String,
			required: true,
		},
		clearLabel: {
			type: String,
			required: true,
		},
	},
	emits: ['update:modelValue', 'clear', 'keydown'],
	computed: {
		Outline: () => Outline,
	},
	methods: {
		focus(): void
		{
			this.$refs.input.focus();
		},
	},
	template: `
		<div class="bx-im-emoji-search-input__container">
			<input
				ref="input"
				type="search"
				role="combobox"
				class="bx-im-emoji-search-input__field"
				:value="modelValue"
				:placeholder="placeholder"
				:aria-label="placeholder"
				:readonly="loading"
				:aria-busy="loading ? 'true' : null"
				:aria-controls="resultsRendered ? resultsId : null"
				:aria-expanded="expanded"
				:aria-activedescendant="activeDescendant || undefined"
				aria-autocomplete="list"
				@input="$emit('update:modelValue', $event.target.value)"
				@keydown="$emit('keydown', $event)"
			>
			<button
				v-if="modelValue"
				type="button"
				class="bx-im-emoji-search-input__clear"
				:aria-label="clearLabel"
				@click="$emit('clear')"
			>
				<BIcon :name="Outline.CROSS_L" />
			</button>
		</div>
	`,
};
