import { BInput, InputSize, InputDesign, PasswordField } from 'ui.system.input.vue';
import { TextSm, Text2Xs } from 'ui.system.typography.vue';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { Loc, Text } from 'main.core';

// @vue/component
export const PublicAccessPassword = {
	name: 'PublicAccessPassword',
	components: { BInput, TextSm, Text2Xs, PasswordField, UiButton },
	props: {
		isPassword: { type: Boolean, required: true },
		hasSavedPassword: { type: Boolean, default: false },
		password: { type: String, default: '' },
		isSaving: { type: Boolean, default: false },
	},
	emits: ['update:isPassword', 'update:password', 'save'],
	data()
	{
		return {
			isPasswordStubCleared: false,
			passwordFieldKey: 0,
			passwordCheckboxId: `disk-sharing-public-password-checkbox-${Text.getRandom()}`,
			passwordWarningId: `disk-sharing-public-password-warning-${Text.getRandom()}`,
		};
	},
	computed: {
		InputDesign: () => InputDesign,
		InputSize: () => InputSize,
		AirButtonStyle: () => AirButtonStyle,
		ButtonSize: () => ButtonSize,
		passwordPlaceholder: () => Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_PASSWORD_PLACEHOLDER'),
		passwordAriaLabel: () => Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_PASSWORD_FIELD'),
		hasPasswordWarning()
		{
			return this.password.length > 0;
		},
		isSaveDisabled()
		{
			return this.isSaving || this.password.trim().length < 8;
		},
		showPasswordStub()
		{
			return this.hasSavedPassword && this.password.length === 0 && !this.isPasswordStubCleared;
		},
	},
	watch: {
		showPasswordStub(next)
		{
			if (next)
			{
				// recreate the field to reset its inner "password visible" state
				this.passwordFieldKey++;
			}
		},
		hasSavedPassword(next)
		{
			if (next)
			{
				this.isPasswordStubCleared = false;
			}
		},
		isPassword(next)
		{
			if (!next)
			{
				this.isPasswordStubCleared = false;
			}
		},
		isSaving(next, prev)
		{
			if (!prev || next || !this.hasSavedPassword || this.password.length > 0)
			{
				return;
			}

			this.isPasswordStubCleared = false;
		},
	},
	mounted()
	{
		this.syncPasswordDescription();
		this.syncPasswordToggle();
	},
	updated()
	{
		this.syncPasswordDescription();
		this.syncPasswordToggle();
	},
	methods: {
		syncPasswordToggle()
		{
			// PasswordField has no prop to disable its show/hide button alone
			const toggle = this.$refs.passwordInputWrap?.querySelector('button');
			if (toggle)
			{
				toggle.disabled = this.showPasswordStub;
			}
		},
		syncPasswordDescription()
		{
			// PasswordField has no prop for aria-describedby of its inner input
			const input = this.$refs.passwordInputWrap?.querySelector('input');
			if (!input)
			{
				return;
			}

			if (this.hasPasswordWarning)
			{
				input.setAttribute('aria-describedby', this.passwordWarningId);
			}
			else
			{
				input.removeAttribute('aria-describedby');
			}
		},
		onToggle(event)
		{
			if (this.isSaving)
			{
				return;
			}

			this.$emit('update:isPassword', event.target.checked);
		},
		onPasswordChange(value)
		{
			this.isPasswordStubCleared = true;
			this.$emit('update:password', value);
		},
		onPasswordFocus()
		{
			this.isPasswordStubCleared = true;
		},
		onSave()
		{
			if (this.isSaveDisabled)
			{
				return;
			}

			this.$emit('save');
		},
	},
	template: `
		<div class="access-public-block__password-wrapper">
			<div class="ui-ctl ui-ctl-checkbox ui-ctl-xs access-public-block__password-checkbox">
				<input
					class="ui-ctl-element"
					type="checkbox"
					:id="passwordCheckboxId"
					:checked="isPassword"
					:disabled="isSaving"
					data-testid="disk-sharing-access-public-password-toggle"
					@change="onToggle"
				>
				<TextSm
					tag="label"
					:for="passwordCheckboxId"
					data-testid="disk-sharing-access-public-password-label"
					className="access-public-block__password-label"
				>
					${Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_SET_PASSWORD')}
				</TextSm>
			</div>
			<div class="access-public-block__save-wrapper" v-if="isPassword">
				<div class="access-public-block__save-container">
					<div class="access-public-block__password-unput-wrapper" ref="passwordInputWrap">
						<span
							v-if="showPasswordStub"
							class="access-public-block__password-stub"
							aria-hidden="true"
						>
							••••••••
						</span>
						<PasswordField
							:key="passwordFieldKey"
							:modelValue="password"
							@update:modelValue="onPasswordChange"
							@focus="onPasswordFocus"
							type="password"
							:size="InputSize.Md"
							:design="InputDesign.Primary"
							:stretched="true"
							:disabled="isSaving"
							:placeholder="showPasswordStub ? '' : passwordPlaceholder"
							:ariaLabel="passwordAriaLabel"
							data-testid="disk-sharing-access-public-password-input"
						/>
					</div>
					<UiButton
						text="${Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_PASSWORD_SAVE_BUTTON')}"
						:dataset="{ testid: 'disk-sharing-access-public-password-save' }"
						:disabled="isSaveDisabled"
						:loading="isSaving"
						:size="ButtonSize.MEDIUM"
						:style="AirButtonStyle.OUTLINE_ACCENT_2"
						@click="onSave"
					/>
				</div>
				<Text2Xs
					tag="span"
					:id="passwordWarningId"
					className="access-public-block__password-warning"
					v-if="hasPasswordWarning"
				>
					${Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_PASSWORD_LABEL')}
				</Text2Xs>
			</div>
		</div>
	`,
};
