import { Loc, Type } from 'main.core';
import { BInput } from 'ui.system.input.vue';
import { TextSm } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'ui.vue3';

import { type CardDraft, type CardFieldDefinition, type CardSchema } from '../types/contracts';

const PUBLISHED_LOCKED_FIELDS = new Set([
	'type', 'provider', 'text', 'html', 'label', 'url', 'templateFields', 'languageId',
	'expiryRule', 'validFrom', 'validTo', 'expiryPeriodUnit', 'expiryPeriodAmount', 'expiryDate',
]);

const FIELD_ALIASES: Record<string, string> = {
	responsibleId: 'responsible',
	expiryRule: 'expiry-kind',
	expiryPeriodUnit: 'expiry-unit',
	expiryPeriodAmount: 'expiry-amount',
	documentId: 'id',
};

export const DocumentFields = defineComponent({
	name: 'CrmLegalDocumentFields',
	components: { BInput, TextSm },
	props: {
		schema: { type: Object as PropType<CardSchema>, required: true },
		draft: { type: Object as PropType<CardDraft>, required: true },
		errors: { type: Object as PropType<Record<string, string>>, required: true },
		versionLocked: { type: Boolean, default: false },
		editable: { type: Boolean, default: true },
		idPrefix: { type: String, default: 'crm-legal-document' },
	},
	emits: ['change'],
	computed: {
		visibleKeys(): string[]
		{
			return Object.keys(this.schema).filter((key) => {
				const dependency = this.schema[key].dependency;

				return !dependency || this.draft[dependency.field] === dependency.value;
			});
		},
	},
	mounted(): void
	{
		this.syncAria();
	},
	updated(): void
	{
		this.syncAria();
	},
	methods: {
		fieldName(key: string): string
		{
			return FIELD_ALIASES[key] ?? key.replaceAll(/([A-Z])/g, '-$1').toLowerCase();
		},
		controlMarker(key: string): string
		{
			return key === 'versionId' ? 'crm-legal-version-id' : `${this.idPrefix}-${this.fieldName(key)}`;
		},
		definition(key: string): CardFieldDefinition
		{
			return this.schema[key];
		},
		label(key: string): string
		{
			if (key === 'expiryPeriodAmount')
			{
				const unit = String(this.draft.expiryPeriodUnit ?? 'days').toUpperCase();

				return Loc.getMessage(`CRM_LEGAL_DOCUMENT_FIELD_PERIOD_${unit}`) || key;
			}

			const messageKey = `CRM_LEGAL_DOCUMENT_FIELD_${key.replaceAll(/([A-Z])/g, '_$1').toUpperCase()}`;

			return Loc.getMessage(messageKey) || key;
		},
		optionLabel(key: string | null, option: string): string
		{
			const field = (key ?? '').replaceAll(/([A-Z])/g, '_$1').toUpperCase();
			const suffix = `${field}_${option.toUpperCase()}`;

			return Loc.getMessage(`CRM_LEGAL_DOCUMENT_OPTION_${suffix}`) || '—';
		},
		formatValue(key: string): string
		{
			const value = this.draft[key] ?? this.schema[key].default;
			if (Array.isArray(value))
			{
				return value.join(', ');
			}

			if (Type.isPlainObject(value))
			{
				return JSON.stringify(value);
			}

			return value === null || value === undefined ? '' : String(value);
		},
		isReadonly(key: string): boolean
		{
			return !this.editable || this.schema[key].readonly || (this.versionLocked && PUBLISHED_LOCKED_FIELDS.has(key));
		},
		isRequired(key: string): boolean
		{
			return this.schema[key].required;
		},
		handleInput(key: string, value: string): void
		{
			let result: unknown = value;
			if (key === 'tags')
			{
				result = value.split(',').map((tag) => tag.trim()).filter(Boolean);
			}
			else if (key === 'templateFields')
			{
				try
				{
					result = JSON.parse(value);
				}
				catch
				{
					result = value;
				}
			}
			else if (this.schema[key].type === 'integer' && value !== '')
			{
				result = Number(value);
			}

			this.$emit('change', { field: key, value: result });
		},
		handleBoolean(key: string, event: Event): void
		{
			this.$emit('change', { field: key, value: (event.target as HTMLInputElement).checked });
		},
		focusFirstError(): void
		{
			const key = this.visibleKeys.find((field) => Boolean(this.errors[field]));
			if (key)
			{
				this.$el.querySelector(`[data-field-key="${key}"] input, [data-field-key="${key}"] textarea, `
					+ `[data-field-key="${key}"] select`)
					?.focus();
			}
		},
		syncAria(): void
		{
			for (const wrapper of this.$el.querySelectorAll('[data-field-key]'))
			{
				const key = wrapper.getAttribute('data-field-key');
				const input = wrapper.querySelector('input, textarea, select');
				if (!key || !input)
				{
					continue;
				}

				input.setAttribute('data-testid', this.controlMarker(key));

				if (this.errors[key])
				{
					input.setAttribute('aria-describedby', `${this.idPrefix}-error-${key}`);
					input.setAttribute('aria-invalid', 'true');
				}
				else
				{
					input.removeAttribute('aria-describedby');
					input.removeAttribute('aria-invalid');
				}

				input.setAttribute('aria-required', this.isRequired(key) ? 'true' : 'false');
			}
		},
	},
	template: `
		<div class="crm-legal-document-fields">
			<div
				v-for="key in visibleKeys"
				:key="key"
				class="crm-legal-document-fields__field"
				:data-field-key="key"
				:data-testid="idPrefix + '-field-' + fieldName(key)"
				:data-required="isRequired(key)"
			>
				<template v-if="definition(key).options?.length">
					<TextSm :for="idPrefix + '-control-' + key" tag="label">{{ label(key) }}</TextSm>
					<TextSm tag="select" class="crm-legal-document-fields__select"
						:id="idPrefix + '-control-' + key"
						:value="formatValue(key)"
						:disabled="isReadonly(key)"
						:required="isRequired(key)"
						@change="handleInput(key, $event.target.value)">
						<option v-for="option in definition(key).options" :key="option" :value="option">
							{{ optionLabel(key, option) }}
						</option>
					</TextSm>
				</template>
				<template v-else-if="definition(key).readonly">
					<TextSm tag="label">{{ label(key) }}</TextSm>
					<TextSm tag="div" :data-testid="controlMarker(key)">{{ formatValue(key) }}</TextSm>
				</template>
				<label v-else-if="definition(key).type === 'boolean'">
					<input
						type="checkbox"
						:checked="Boolean(draft[key] ?? definition(key).default)"
						:disabled="isReadonly(key)"
						@change="handleBoolean(key, $event)"
					/>
					{{ label(key) }}
				</label>
				<BInput
					v-else
					:model-value="formatValue(key)"
					:label="label(key)"
					:aria-label="label(key)"
					:required="isRequired(key)"
					:readonly="isReadonly(key)"
					:rows-quantity="['text', 'html', 'templateFields'].includes(key) ? 4 : 1"
					:type="definition(key).type === 'date' ? 'date' : 'text'"
					@update:model-value="handleInput(key, $event)"
				/>
				<TextSm
					v-if="errors[key]"
					:id="idPrefix + '-error-' + key"
					:data-testid="idPrefix + '-' + fieldName(key) + '-error'"
					tag="div"
					role="status"
					class="crm-legal-document-fields__error"
				>{{ errors[key] }}</TextSm>
			</div>
		</div>
	`,
});
