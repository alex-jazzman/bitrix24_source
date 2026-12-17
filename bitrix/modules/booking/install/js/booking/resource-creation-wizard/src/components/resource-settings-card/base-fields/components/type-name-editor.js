import { ErrorCode } from 'booking.const';
import { resourceTypeFeature } from 'booking.feature.resource-type';
import { UiErrorMessage } from 'booking.component.ui-error-message';

const NAME_MAX_LENGTH = 255;

// The server is the only owner of the checks of the name, so the phrase under the input is picked
// by the code it answers with.
const ErrorPhrase = {
	[ErrorCode.ResourceTypeNameTaken]: 'BRCW_TYPE_NAME_ERROR_TAKEN',
	[ErrorCode.ResourceTypeNameEmpty]: 'BRCW_TYPE_NAME_ERROR_REQUIRED',
	[ErrorCode.ResourceTypeNameTooLong]: 'BRCW_TYPE_NAME_ERROR_TOO_LONG',
};

// @vue/component
export const TypeNameEditor = {
	name: 'TypeNameEditor',
	components: {
		UiErrorMessage,
	},
	props: {
		resourceType: {
			type: Object,
			required: true,
		},
	},
	emits: ['save', 'cancel'],
	data(): Object
	{
		return {
			name: this.resourceType.name,
			errorPhrase: '',
			isSaving: false,
			isFinished: false,
		};
	},
	computed: {
		maxLength(): number
		{
			return NAME_MAX_LENGTH;
		},
	},
	methods: {
		focusInput(): void
		{
			this.$refs.input?.focus();
			this.$refs.input?.select();
		},
		async save(): Promise<void>
		{
			if (this.isSaving || this.isFinished)
			{
				return;
			}

			const name = this.name.trim();

			if (name.length === 0)
			{
				this.errorPhrase = ErrorPhrase[ErrorCode.ResourceTypeNameEmpty];

				return;
			}

			if (name === this.resourceType.name)
			{
				this.finish('cancel', { id: this.resourceType.id, byEscape: false });

				return;
			}

			this.errorPhrase = '';
			this.isSaving = true;

			const error = await resourceTypeFeature.rename(this.resourceType.id, name);

			this.isSaving = false;

			if (error !== null)
			{
				// The typed text stays in the input: the user fixes the name instead of typing it anew.
				this.errorPhrase = this.getErrorPhrase(error);

				return;
			}

			this.finish('save', { id: this.resourceType.id, name });
		},
		cancel(): void
		{
			this.name = this.resourceType.name;
			this.errorPhrase = '';
			this.finish('cancel', { id: this.resourceType.id, byEscape: true });
		},
		finish(event: string, payload: Object): void
		{
			if (this.isFinished)
			{
				return;
			}

			this.isFinished = true;
			this.$emit(event, payload);
		},
		getErrorPhrase(error: Object): string
		{
			const code = error?.errors?.[0]?.code;

			return ErrorPhrase[code] ?? 'BRCW_TYPE_NAME_ERROR_SAVE_FAILED';
		},
	},
	template: `
		<div class="booking--rcw--type-name-editor" data-element="brcw-type-name-editor">
			<div class="ui-ctl ui-ctl-textbox ui-ctl-xs ui-ctl-w100">
				<input
					ref="input"
					v-model="name"
					type="text"
					class="ui-ctl-element"
					data-element="brcw-type-name-editor-input"
					:maxlength="maxLength"
					:class="{ '--error': errorPhrase !== '' }"
					@click.stop
					@blur="save"
					@keydown.enter.stop.prevent="save"
					@keydown.esc.stop.prevent="cancel"
				/>
			</div>
			<UiErrorMessage
				v-if="errorPhrase !== ''"
				:message="loc(errorPhrase)"
			/>
			<div v-else class="booking--rcw--type-name-editor-hint">
				{{ loc('BRCW_TYPE_NAME_HINT') }}
			</div>
		</div>
	`,
};
