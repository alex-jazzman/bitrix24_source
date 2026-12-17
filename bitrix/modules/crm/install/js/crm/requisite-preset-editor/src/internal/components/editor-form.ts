import { Loc } from 'main.core';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { Vue as RadioButtonVue } from 'ui.system.radiobutton';
import { Vue as CheckboxVue } from 'ui.system.checkbox';
import { AirButtonStyle, Button, ButtonSize } from 'ui.vue3.components.button';
import { TextSm } from 'ui.system.typography.vue';
import { Dialog } from 'ui.entity-selector';

import { type EditorData, type EditorMode, type SaveValues, type SampleGroup, type SampleItem } from '../../types';
import { validate } from '../validation';
import './editor-form.css';

const KEY = 'CRM_REQUISITE_PRESET_EDITOR_';

export const EditorForm = {
	name: 'RequisitePresetEditorForm',
	components: {
		BInput,
		RadioButton: RadioButtonVue.RadioButton,
		Checkbox: CheckboxVue.Checkbox,
		Button,
		TextSm,
	},
	props: {
		mode: { type: String, required: true },
		data: { type: Object, required: true },
		pending: { type: Boolean, default: false },
		instanceId: { type: String, required: true },
	},
	emits: ['submit'],
	data(this: { mode: EditorMode, data: EditorData }): Object
	{
		const preset = this.mode === 'edit' ? this.data.preset : null;

		return {
			AirButtonStyle,
			ButtonSize,
			InputDesign,
			InputSize,
			name: preset?.name ?? this.data.defaults.name,
			active: (preset?.active ?? this.data.defaults.active) === 'Y',
			sort: String(preset?.sort ?? this.data.defaults.sort),
			source: 'blank',
			sampleId: 0,
			sampleTitle: '',
			errors: {},
		};
	},
	computed: {
		sampleGroups(this: { data: EditorData }): SampleGroup[]
		{
			return this.data.sampleGroups;
		},
	},
	mounted(this: any): void
	{
		this.syncAccessibility();
	},
	updated(this: any): void
	{
		this.syncAccessibility();
	},
	beforeUnmount(this: any): void
	{
		this.dialog?.destroy();
	},
	methods: {
		syncAccessibility(this: any): void
		{
			for (const field of ['name', 'sort'])
			{
				const input = this.$refs[field]?.$el?.querySelector('input');
				if (!input)
				{
					continue;
				}
				input.id = `${this.instanceId}-${field}-input`;
				if (field === 'name')
				{
					input.setAttribute('aria-required', 'true');
				}
				input.setAttribute('aria-invalid', this.errors[field] ? 'true' : 'false');
				if (this.errors[field])
				{
					const error = this.$refs[field].$el.querySelector('.ui-system-input-label.--error');
					error.id = `${this.instanceId}-${field}-error`;
					error.setAttribute('role', 'alert');
					input.setAttribute('aria-describedby', `${this.instanceId}-${field}-error`);
				}
				else
				{
					input.removeAttribute('aria-describedby');
				}
			}
			this.syncSampleAccessibility();
		},
		syncSampleAccessibility(this: any): void
		{
			const sampleButton = this.$refs.sampleControl?.querySelector('button');
			if (sampleButton)
			{
				sampleButton.setAttribute('aria-label', this.sampleTitle
					? Loc.getMessage(`${KEY}ARIA_SAMPLE_SELECTED`, { '#NAME#': this.sampleTitle }) ?? ''
					: this.loc('ARIA_SAMPLE'));
				sampleButton.setAttribute('aria-haspopup', 'dialog');
				sampleButton.setAttribute('aria-expanded', this.dialog?.isOpen() ? 'true' : 'false');
			}
		},
		loc(key: string): string
		{
			return Loc.getMessage(`${KEY}${key}`) ?? '';
		},
		focusName(this: any): void
		{
			this.$refs.name?.focus();
		},
		selectSample(this: any): void
		{
			if (this.pending)
			{
				return;
			}

			if (!this.dialog)
			{
				const sampleButton = this.$refs.sampleControl?.querySelector('button');
				if (!sampleButton)
				{
					return;
				}
				const groups = this.sampleGroups;
				this.dialog = new Dialog({
					targetNode: sampleButton,
					multiple: false,
					dropdownMode: true,
					enableSearch: true,
					showAvatars: false,
					width: 400,
					height: 360,
					items: groups.map((group: SampleGroup, index: number) => ({
						id: group.countryId,
						entityId: 'crm-requisite-preset-sample-country',
						tabs: 'recents',
						title: group.title,
						searchable: false,
						saveable: false,
						nodeOptions: { open: index === 0 },
						children: group.items.map((item: SampleItem) => ({
							id: item.id,
							entityId: 'crm-requisite-preset-sample',
							title: item.title,
							saveable: false,
						})),
					})),
					events: {
						onShow: () => sampleButton.setAttribute('aria-expanded', 'true'),
						onHide: () => sampleButton.setAttribute('aria-expanded', 'false'),
						'Item:onSelect': (event) => {
							const item = event.getData().item;
							this.sampleId = Number(item.getId());
							this.sampleTitle = item.getTitle();
							this.name = item.getTitle();
							this.errors.name = '';
						},
					},
				});
			}
			this.dialog.show();
		},
		clearSample(this: any): void
		{
			this.sampleId = 0;
			this.sampleTitle = '';
			this.name = '';
			this.dialog?.deselectAll();
			this.$nextTick(() => this.focusName());
		},
		submit(this: any): void
		{
			if (this.pending)
			{
				return;
			}
			const values: SaveValues = {
				name: this.name.trim(),
				active: this.active,
				sort: this.sort.trim(),
				source: this.source,
				sampleId: this.source === 'sample' ? this.sampleId : 0,
			};
			this.errors = validate(values);
			const firstError = Object.keys(this.errors)[0];
			if (firstError)
			{
				this.$nextTick(() => this.$refs[firstError]?.focus());

				return;
			}
			this.$emit('submit', values);
		},
	},
	template: `
		<form class="crm-requisite-preset-editor" @submit.prevent="submit">
			<div v-if="mode === 'create'" class="crm-requisite-preset-editor__source">
				<div class="crm-requisite-preset-editor__choice">
					<RadioButton :id="instanceId + '-blank'" :model-value="source === 'blank'"
					:group="instanceId + '-source'" :disabled="pending"
					data-testid="crm-config-preset-dialog-create-new"
					@update:model-value="source = 'blank'" />
					<TextSm tag="label" :for="instanceId + '-blank'">{{ loc('BLANK') }}</TextSm>
				</div>
				<div class="crm-requisite-preset-editor__choice">
					<RadioButton :id="instanceId + '-sample-source'" :model-value="source === 'sample'"
					:group="instanceId + '-source'" :disabled="pending"
					data-testid="crm-config-preset-dialog-from-sample"
					@update:model-value="source = 'sample'" />
					<TextSm tag="label" :for="instanceId + '-sample-source'">{{ loc('SAMPLE') }}</TextSm>
				</div>
				<div v-if="source === 'sample'" class="crm-requisite-preset-editor__sample">
					<TextSm tag="label" :for="instanceId + '-sample'">{{ loc('SAMPLE_LABEL') }}</TextSm>
					<div class="crm-requisite-preset-editor__sample-actions" ref="sampleControl">
						<Button :id="instanceId + '-sample'" :text="sampleTitle || loc('SAMPLE_PLACEHOLDER')"
							:size="ButtonSize.MEDIUM" :style="AirButtonStyle.OUTLINE" :disabled="pending"
							:dataset="{ testid: 'crm-config-preset-dialog-sample-select' }"
							@click="selectSample" />
						<Button v-if="sampleId" :text="loc('CLEAR_SAMPLE')" :size="ButtonSize.MEDIUM"
							:style="AirButtonStyle.PLAIN_ACCENT" :disabled="pending" @click="clearSample" />
					</div>
				</div>
			</div>
			<BInput ref="name" v-model="name"
				:label="loc('NAME')" :aria-label="loc('NAME')" required stretched
				:size="InputSize.Lg" :design="InputDesign.Grey"
				:error="errors.name || ''" :readonly="pending"
				@input="errors.name = ''"
				data-testid="crm-config-preset-dialog-name" />
			<BInput ref="sort" v-model="sort" type="text"
				:label="loc('SORT')" :aria-label="loc('SORT')" stretched
				:size="InputSize.Lg" :design="InputDesign.Grey"
				:error="errors.sort || ''" :readonly="pending"
				@input="errors.sort = ''"
				data-testid="crm-config-preset-dialog-sort" />
			<div class="crm-requisite-preset-editor__choice">
				<Checkbox :id="instanceId + '-active'" ref="active" v-model="active" :disabled="pending"
					data-testid="crm-config-preset-dialog-active" />
				<TextSm tag="label" :for="instanceId + '-active'">{{ loc('ACTIVE') }}</TextSm>
			</div>
		</form>
	`,
};
