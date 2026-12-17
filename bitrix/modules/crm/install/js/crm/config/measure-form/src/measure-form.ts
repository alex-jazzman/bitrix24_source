import { Loc } from 'main.core';
import { type BaseEvent, EventEmitter } from 'main.core.events';
import { SidePanel } from 'main.sidepanel';
import { BitrixVue, defineComponent, markRaw, nextTick } from 'ui.vue3';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { Vue as CheckboxVue, CheckboxSize } from 'ui.system.checkbox';
import { Vue as AlertVue, AlertDesign } from 'ui.system.alert';
import { HeadlineSm, TextSm } from 'ui.system.typography.vue';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import 'ui.design-tokens.air';
import 'ui.design-tokens';
import { saveMeasure, type MeasureFields, type MeasureFormBootstrap, type MeasureField } from './measure-form-client';
import './measure-form.css';

type Slider = ReturnType<typeof SidePanel.Instance.getSliderByWindow>;
type CloseEvent = { getSlider: () => Slider, denyAction: () => void };
type FieldErrors = Partial<Record<MeasureField, string>>;

const TEXT_FIELDS: MeasureField[] = [
	'CODE', 'MEASURE_TITLE', 'SYMBOL_RUS', 'SYMBOL_INTL', 'SYMBOL_LETTER_INTL',
];
const INPUT_TEST_IDS: Record<MeasureField, string> = {
	CODE: 'crm-measure-air-code-input',
	MEASURE_TITLE: 'crm-measure-air-title-input',
	SYMBOL_RUS: 'crm-measure-air-symbol-rus-input',
	SYMBOL_INTL: 'crm-measure-air-symbol-intl-input',
	SYMBOL_LETTER_INTL: 'crm-measure-air-symbol-letter-intl-input',
};

function loc(key: string): string
{
	return Loc.getMessage(`CRM_MEASURE_FORM_${key}`) ?? '';
}

function validate(fields: MeasureFields): FieldErrors
{
	const errors: FieldErrors = {};
	if (!/^\d+$/.test(fields.CODE.trim()))
	{
		errors.CODE = loc(fields.CODE.trim() === '' ? 'ERROR_REQUIRED' : 'ERROR_CODE');
	}

	if (fields.MEASURE_TITLE.trim() === '')
	{
		errors.MEASURE_TITLE = loc('ERROR_REQUIRED');
	}
	else if ([...fields.MEASURE_TITLE.trim()].length > 500)
	{
		errors.MEASURE_TITLE = loc('ERROR_TITLE_LENGTH');
	}

	for (const field of ['SYMBOL_RUS', 'SYMBOL_INTL', 'SYMBOL_LETTER_INTL'] as MeasureField[])
	{
		if ([...fields[field]].length > 20)
		{
			errors[field] = loc('ERROR_SYMBOL_LENGTH');
		}
	}

	return errors;
}

const MeasureFormApp = defineComponent({
	name: 'CrmMeasureForm',
	components: {
		BInput,
		Checkbox: CheckboxVue.Checkbox,
		Alert: AlertVue.Alert,
		HeadlineSm,
		TextSm,
		UiButton,
	},
	props: { bootstrap: { type: Object, required: true } },
	data()
	{
		const bootstrap = this.bootstrap as MeasureFormBootstrap;

		return {
			fields: bootstrap.fields ? { ...bootstrap.fields } : null,
			isDefault: bootstrap.fields?.IS_DEFAULT === 'Y',
			pending: false,
			fieldErrors: {} as FieldErrors,
			formErrors: [] as string[],
			loadError: bootstrap.loadError,
			slider: null as Slider,
			InputSize,
			InputDesign,
			CheckboxSize,
			AlertDesign,
			AirButtonStyle,
			ButtonSize,
		};
	},
	computed: {
		canSave(): boolean
		{
			return !this.pending && !this.loadError && this.fields !== null;
		},
	},
	watch: {
		fieldErrors: {
			handler(): void { void this.syncFieldAttributes(); },
			deep: true,
		},
	},
	mounted(): void
	{
		const slider = SidePanel.Instance.getSliderByWindow(window);
		this.slider = slider ? markRaw(slider) : null;
		EventEmitter.subscribe('SidePanel.Slider:onClose', this.onSliderClose);
		void this.syncFieldAttributes();
	},
	beforeUnmount(): void
	{
		EventEmitter.unsubscribe('SidePanel.Slider:onClose', this.onSliderClose);
	},
	methods: {
		loc,
		onSliderClose(event: BaseEvent): void
		{
			const [closeEvent] = event.getData() as CloseEvent[];
			if (this.pending && closeEvent?.getSlider() === this.slider)
			{
				closeEvent.denyAction();
			}
		},
		async syncFieldAttributes(): Promise<void>
		{
			await nextTick();
			for (const field of TEXT_FIELDS)
			{
				const wrapper = this.$refs[field] as { $el?: HTMLElement } | undefined;
				const input = wrapper?.$el?.querySelector('input');
				if (!(input instanceof HTMLInputElement))
				{
					continue;
				}
				input.dataset.testid = INPUT_TEST_IDS[field];
				if (field === 'CODE' || field === 'MEASURE_TITLE')
				{
					input.setAttribute('aria-required', 'true');
				}

				if (field === 'CODE')
				{
					input.setAttribute('inputmode', 'numeric');
				}
				const error = wrapper?.$el?.querySelector('.ui-system-input-label.--error');
				if (error && this.fieldErrors[field])
				{
					const errorId = `crm-measure-air-${field.toLowerCase().replaceAll('_', '-')}-error`;
					error.id = errorId;
					input.setAttribute('aria-invalid', 'true');
					input.setAttribute('aria-describedby', errorId);
				}
				else
				{
					input.removeAttribute('aria-invalid');
					input.removeAttribute('aria-describedby');
				}
			}
		},
		clearError(field: MeasureField): void
		{
			if (this.fieldErrors[field])
			{
				this.fieldErrors = { ...this.fieldErrors, [field]: undefined };
			}
		},
		async focusFirstError(): Promise<void>
		{
			await this.syncFieldAttributes();
			const field = TEXT_FIELDS.find((name) => Boolean(this.fieldErrors[name]));
			if (field)
			{
				(this.$refs[field] as { $el?: HTMLElement } | undefined)?.$el?.querySelector('input')?.focus();
			}
		},
		async save(): Promise<void>
		{
			if (!this.canSave || this.fields === null)
			{
				return;
			}
			const submittedFields: MeasureFields = Object.freeze({
				CODE: this.fields.CODE,
				MEASURE_TITLE: this.fields.MEASURE_TITLE,
				SYMBOL_RUS: this.fields.SYMBOL_RUS,
				SYMBOL_INTL: this.fields.SYMBOL_INTL,
				SYMBOL_LETTER_INTL: this.fields.SYMBOL_LETTER_INTL,
				IS_DEFAULT: this.isDefault ? 'Y' : 'N',
			});
			this.fieldErrors = validate(submittedFields);
			this.formErrors = [];
			if (Object.keys(this.fieldErrors).length > 0)
			{
				await this.focusFirstError();

				return;
			}

			this.pending = true;
			try
			{
				const result = await saveMeasure(this.bootstrap.measureId, submittedFields);
				if (result.success)
				{
					this.pending = false;
					if (this.slider)
					{
						this.slider.getData().set('crmMeasureSaveSucceeded', true);
						this.slider.close();
					}
					else
					{
						window.location.assign(this.bootstrap.listUrl);
					}

					return;
				}

				this.fieldErrors = result.fieldErrors;
				this.formErrors = result.formErrors.length > 0 || Object.keys(result.fieldErrors).length > 0
					? result.formErrors
					: [loc('ERROR_UNKNOWN')]
				;
			}
			finally
			{
				this.pending = false;
			}
			await this.focusFirstError();
		},
		cancel(): void
		{
			if (this.pending)
			{
				return;
			}

			if (this.slider)
			{
				this.slider.close();
			}
			else
			{
				window.location.assign(this.bootstrap.listUrl);
			}
		},
	},
	template: `
		<main class="crm-measure-form --ui-context-content-light" data-testid="crm-measure-air-form-root"
			:aria-busy="pending">
			<div class="crm-measure-form__scroll" ref="content">
				<div class="crm-measure-form__body">
					<div v-if="loadError || formErrors.length"
						class="crm-measure-form__notification"
						data-testid="crm-measure-air-error" role="alert">
						<Alert :design="AlertDesign.tintedAlert">
							<template v-if="loadError">{{ loadError.message }}</template>
							<template v-else>
								<span v-for="(message, index) in formErrors" :key="index"
									class="crm-measure-form__error-line">{{ message }}</span>
							</template>
						</Alert>
					</div>
					<template v-if="fields">
						<section class="crm-measure-form__section" :aria-label="loc('SECTION_MEASURE')">
							<HeadlineSm accent tag="h2">{{ loc('SECTION_MEASURE') }}</HeadlineSm>
							<div class="crm-measure-form__fields crm-measure-form__fields--main">
								<BInput ref="CODE" v-model="fields.CODE" :label="loc('CODE')" :aria-label="loc('CODE')"
									:size="InputSize.Md" :design="pending ? InputDesign.Disabled : InputDesign.Grey"
									:error="fieldErrors.CODE" required @input="clearError('CODE')" />
								<BInput ref="MEASURE_TITLE" v-model="fields.MEASURE_TITLE" :label="loc('TITLE')"
									:aria-label="loc('TITLE')" :size="InputSize.Md"
									:design="pending ? InputDesign.Disabled : InputDesign.Grey"
									:error="fieldErrors.MEASURE_TITLE" required @input="clearError('MEASURE_TITLE')" />
							</div>
						<div class="crm-measure-form__default">
							<Checkbox v-model="isDefault" :size="CheckboxSize.Md" :disabled="pending"
								id="crm-measure-air-default-checkbox" data-testid="crm-measure-air-default-checkbox"
								:aria-label="loc('DEFAULT')" />
							<label for="crm-measure-air-default-checkbox"><TextSm>{{ loc('DEFAULT') }}</TextSm></label>
						</div>
						</section>
						<section class="crm-measure-form__section" :aria-label="loc('SECTION_SYMBOLS')">
							<HeadlineSm accent tag="h2">{{ loc('SECTION_SYMBOLS') }}</HeadlineSm>
							<div class="crm-measure-form__fields">
								<BInput ref="SYMBOL_RUS" v-model="fields.SYMBOL_RUS" :label="loc('SYMBOL_RUS')"
									:aria-label="loc('SYMBOL_RUS')" :size="InputSize.Md"
									:design="pending ? InputDesign.Disabled : InputDesign.Grey"
									:error="fieldErrors.SYMBOL_RUS" @input="clearError('SYMBOL_RUS')" />
								<BInput ref="SYMBOL_INTL" v-model="fields.SYMBOL_INTL" :label="loc('SYMBOL_INTL')"
									:aria-label="loc('SYMBOL_INTL')" :size="InputSize.Md"
									:design="pending ? InputDesign.Disabled : InputDesign.Grey"
									:error="fieldErrors.SYMBOL_INTL" @input="clearError('SYMBOL_INTL')" />
								<BInput ref="SYMBOL_LETTER_INTL" v-model="fields.SYMBOL_LETTER_INTL"
									:label="loc('SYMBOL_LETTER_INTL')" :aria-label="loc('SYMBOL_LETTER_INTL')"
									:size="InputSize.Md" :design="pending ? InputDesign.Disabled : InputDesign.Grey"
									:error="fieldErrors.SYMBOL_LETTER_INTL" @input="clearError('SYMBOL_LETTER_INTL')" />
						</div>
					</section>
				</template>
				</div>
			</div>
			<Teleport to="#crm-measure-form-actions">
				<footer class="crm-measure-form__footer">
					<UiButton :text="loc('SAVE')" :style="AirButtonStyle.FILLED" :size="ButtonSize.MEDIUM"
						:loading="pending" :disabled="!canSave" @click="save" />
					<UiButton :text="loc('CANCEL')" :style="AirButtonStyle.PLAIN" :size="ButtonSize.MEDIUM"
						:disabled="pending" @click="cancel" />
				</footer>
			</Teleport>
		</main>
		<div class="crm-measure-form__status" role="status" aria-live="polite" aria-atomic="true">
			{{ pending ? loc('SAVING') : '' }}
		</div>
	`,
});

export function mountMeasureForm(
	bootstrap: MeasureFormBootstrap,
	root: HTMLElement | null = document.getElementById('crm-measure-form-root'),
): void
{
	if (!root || !document.getElementById('crm-measure-form-actions'))
	{
		throw new Error('Measure form root or action panel is missing.');
	}
	BitrixVue.createApp(MeasureFormApp, { bootstrap }).mount(root);
}
