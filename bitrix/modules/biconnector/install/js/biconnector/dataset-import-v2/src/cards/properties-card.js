import { Loc } from 'main.core';
import { mapGetters } from 'ui.vue3.vuex';
import { CollapsibleCard } from '../card/collapsible-card';
import { TableGroupField } from './table-group-field';
import { TableGroupView } from './table-group-view';
import { DATASET_NAME_MAX_LENGTH, getDatasetNameError } from '../lib/dataset-name-validation';
import { announceFieldError } from '../lib/field-error-announcer';

let instanceCounter = 0;

export const PropertiesCard = {
	components: { CollapsibleCard, TableGroupField, TableGroupView },
	inject: ['appParams'],
	setup()
	{
		return {
			DATASET_NAME_MAX_LENGTH,
		};
	},
	data()
	{
		return {
			titleMessage: Loc.getMessage('DATASET_IMPORT_V2_CARD_PROPERTIES_TITLE'),
			hintMessage: Loc.getMessage('DATASET_IMPORT_V2_CARD_PROPERTIES_HINT_MSGVER_1'),
			nameLabel: Loc.getMessage('DATASET_IMPORT_V2_CARD_PROPERTIES_NAME_LABEL_MSGVER_1'),
			verboseNameLabel: Loc.getMessage('DATASET_IMPORT_V2_CARD_PROPERTIES_VERBOSE_NAME_LABEL'),
			descriptionLabel: Loc.getMessage('DATASET_IMPORT_V2_CARD_PROPERTIES_DESCRIPTION_LABEL'),
			nameError: '',
			isNameFocused: false,
			nameErrorId: `biconnector-dataset-import-v2-table-code-error-${++instanceCounter}`,
			nameLabelId: `biconnector-dataset-import-v2-table-code-label-${instanceCounter}`,
		};
	},
	computed:
	{
		...mapGetters(['isEditMode', 'isReadOnly', 'datasetProperties', 'hasPreview']),
		hint()
		{
			return this.isReadOnly ? '' : this.hintMessage;
		},
		reservedNames()
		{
			return this.appParams?.reservedNames ?? [];
		},
		name: {
			get()
			{
				return this.datasetProperties.name ?? '';
			},
			set(value)
			{
				this.$store.commit('setDatasetProperties', { name: value });
				this.refreshNameError();
			},
		},
		verboseName: {
			get()
			{
				return this.datasetProperties.verboseName ?? '';
			},
			set(value)
			{
				this.$store.commit('setDatasetProperties', { verboseName: value });
			},
		},
		description: {
			get()
			{
				return this.datasetProperties.description ?? '';
			},
			set(value)
			{
				this.$store.commit('setDatasetProperties', { description: value });
			},
		},
	},
	watch:
	{
		name:
		{
			immediate: true,
			handler()
			{
				this.refreshNameError();
			},
		},
		hasPreview()
		{
			this.refreshNameError();
		},
		reservedNames()
		{
			this.refreshNameError();
		},
		nameError:
		{
			immediate: true,
			handler(text)
			{
				announceFieldError(this.nameErrorId, text, this.isNameFocused);
			},
		},
	},
	beforeUnmount()
	{
		announceFieldError(this.nameErrorId, '', false);
	},
	methods:
	{
		refreshNameError()
		{
			if (this.isReadOnly || !this.hasPreview)
			{
				this.nameError = '';

				return;
			}

			this.nameError = this.validateName(this.name);
		},
		validateName(value)
		{
			const error = getDatasetNameError(value, this.reservedNames);
			if (error === 'required')
			{
				return Loc.getMessage('DATASET_IMPORT_V2_CARD_PROPERTIES_NAME_REQUIRED_MSGVER_1');
			}
			if (error === 'tooLong')
			{
				return Loc.getMessage('DATASET_IMPORT_V2_CARD_PROPERTIES_NAME_TOO_LONG')
					.replace('#MAX#', String(DATASET_NAME_MAX_LENGTH));
			}
			if (error === 'badFormat')
			{
				return Loc.getMessage('DATASET_IMPORT_V2_CARD_PROPERTIES_NAME_BAD_FORMAT');
			}
			if (error === 'reserved')
			{
				return Loc.getMessage('DATASET_IMPORT_V2_CARD_PROPERTIES_NAME_RESERVED_MSGVER_1');
			}

			return '';
		},
	},
	// language=Vue
	template: `
		<CollapsibleCard
			id="properties"
			:title="titleMessage"
			:hint="hint"
			icon-class="--graphs-settings"
			:disabled="!hasPreview"
		>
			<label class="biconnector-dataset-import-v2-card__field">
				<span :id="nameLabelId" class="biconnector-dataset-import-v2-card__field-label">{{ nameLabel }}</span>
				<input
					type="text"
					class="biconnector-dataset-import-v2-card__input"
					:class="{ 'biconnector-dataset-import-v2-card__input--error': !!nameError }"
					v-model.trim="name"
					:disabled="isReadOnly"
					:maxlength="DATASET_NAME_MAX_LENGTH"
					autocomplete="off"
					:aria-invalid="nameError ? 'true' : undefined"
					:aria-labelledby="nameLabelId"
					:aria-describedby="nameError ? nameErrorId : undefined"
					@focus="isNameFocused = true"
					@blur="isNameFocused = false"
				/>
				<span v-if="nameError" :id="nameErrorId" class="biconnector-dataset-import-v2-card__field-error">
					{{ nameError }}
				</span>
			</label>
			<label class="biconnector-dataset-import-v2-card__field">
				<span class="biconnector-dataset-import-v2-card__field-label">{{ verboseNameLabel }}</span>
				<input
					type="text"
					class="biconnector-dataset-import-v2-card__input"
					v-model.trim="verboseName"
					:disabled="isReadOnly"
					maxlength="255"
					autocomplete="off"
				/>
			</label>
			<TableGroupField/>
			<TableGroupView/>
			<label class="biconnector-dataset-import-v2-card__field">
				<span class="biconnector-dataset-import-v2-card__field-label">{{ descriptionLabel }}</span>
				<textarea
					class="biconnector-dataset-import-v2-card__textarea"
					v-model="description"
					rows="3"
					:disabled="isReadOnly"
				></textarea>
			</label>
		</CollapsibleCard>
	`,
};
