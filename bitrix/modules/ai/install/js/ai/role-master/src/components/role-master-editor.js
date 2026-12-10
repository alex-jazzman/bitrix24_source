import { Text } from 'main.core';

import { countRoleText, normalizeRoleText } from '../lib/role-text.ts';

import '../css/role-master-editor.css';

export const RoleMasterEditor = {
	props: {
		text: String,
		maxTextLength: Number,
		minTextLength: {
			type: Number,
			required: false,
			default: 5,
		},
		placeholder: String,
		unicodeLength: {
			type: Boolean,
			default: false,
		},
		errorText: String,
		ariaLabel: String,
	},
	emits: ['update:text'],
	data(): { errorId: string } {
		return {
			errorId: `role-master-text-error-${Text.getRandom()}`,
		};
	},
	computed: {
		textLength(): number {
			if (this.unicodeLength)
			{
				return countRoleText(this.text || '');
			}

			return this.text?.length || 0;
		},
		isTextLengthValid(): boolean {
			return this.textLength >= this.minTextLength && this.textLength <= this.maxTextLength;
		},
	},
	methods: {
		handleInput(e: InputEvent) {
			const text = e.target.value;
			this.$emit('update:text', this.unicodeLength ? normalizeRoleText(text) : text);
		},
	},
	mounted() {
		requestAnimationFrame(() => {
			this.$refs.textField.focus();
		});
	},
	template: `
		<div class="ai__role-master_editor ui-ctl-textarea">
			<textarea
				ref="textField"
				:value="text"
				:maxlength="unicodeLength ? null : maxTextLength"
				:minlength="unicodeLength ? null : minTextLength"
				:aria-label="ariaLabel"
				:aria-invalid="unicodeLength ? !isTextLengthValid : null"
				:aria-describedby="unicodeLength && errorText ? errorId : null"
				:placeholder="placeholder"
				@input="handleInput"
				class="ai__role-master_editor-text-field ui-ctl-element"
			></textarea>
			<div class="ai__role-master_editor-character-counter">
				{{ textLength }}/{{ maxTextLength }}
			</div>
			<div v-if="unicodeLength && errorText" :id="errorId" role="alert">
				{{ errorText }}
			</div>
		</div>
	`,
};
