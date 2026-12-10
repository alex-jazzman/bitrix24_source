import { Loc, Text } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { mapGetters } from 'ui.vue3.vuex';
import { getDataTypeDescriptions } from '../types/data-types';
import { announceFieldError } from '../lib/field-error-announcer';
import { bindFieldHint } from '../lib/focus-hint';

const MAPPING_HELP_ARTICLE = '24486426';

const NAME_MAX_LENGTH = 32;
const NAME_FORMAT_REGEXP = /^[A-Z][A-Z0-9_]*$/;
const FOCUS_COLUMN_EVENT = 'biconnector:dataset-import-v2:focus-column';
const FOCUS_FIELD_EVENT = 'biconnector:dataset-import-v2:focus-field';

let instanceCounter = 0;

export const FieldRowCard = {
	props: {
		index: {
			type: Number,
			required: true,
		},
	},
	data()
	{
		return {
			typeLabel: Loc.getMessage('DATASET_IMPORT_V2_FIELD_TYPE_LABEL'),
			nameLabel: Loc.getMessage('DATASET_IMPORT_V2_FIELD_NAME_LABEL'),
			descriptionLabel: Loc.getMessage('DATASET_IMPORT_V2_FIELD_DESCRIPTION_LABEL'),
			showHint: Loc.getMessage('DATASET_IMPORT_V2_FIELD_INCLUDE_SHOW'),
			hideHint: Loc.getMessage('DATASET_IMPORT_V2_FIELD_INCLUDE_HIDE'),
			isFocused: false,
			isNameFocused: false,
			nameErrorId: `biconnector-dataset-import-v2-field-name-error-${++instanceCounter}`,
			nameLabelId: `biconnector-dataset-import-v2-field-name-label-${instanceCounter}`,
		};
	},
	computed:
	{
		...mapGetters(['isEditMode', 'isReadOnly', 'isEditingForbidden', 'fieldNameCounts', 'activeFieldIndex', 'connectionProperties']),
		isActive()
		{
			return this.index === this.activeFieldIndex;
		},
		isMetaLocked()
		{
			return Boolean(this.connectionProperties) && this.connectionProperties.connectionIsSupportMapping === false;
		},
		isMetaDisabled()
		{
			return !this.canEditMeta || this.isMetaLocked;
		},
		showLockHint()
		{
			return this.isMetaLocked && this.isVisible;
		},
		lockedShortHint()
		{
			return Loc.getMessage('DATASET_IMPORT_V2_FIELD_NAME_LOCKED_SHORT');
		},
		lockedHintHtml()
		{
			const hintText = Text.encode(this.lockedShortHint);
			const linkLabel = Text.encode(Loc.getMessage('DATASET_IMPORT_V2_FIELD_NAME_LOCKED_MORE'));

			return `${hintText} <a href="javascript:void(0)">${linkLabel}</a>`;
		},
		field()
		{
			return this.$store.state.config.fieldsSettings[this.index];
		},
		typeOptions()
		{
			const map = getDataTypeDescriptions();

			return Object.entries(map).map(([value, descr]) => ({
				value,
				title: descr.title,
				icon: descr.icon,
			}));
		},
		selectedTypeIcon()
		{
			const map = getDataTypeDescriptions();

			return map[this.field?.type]?.icon ?? '--formatting';
		},
		nameValue: {
			get() { return this.field?.name ?? ''; },
			set(value)
			{
				if (!this.showLockHint)
				{
					this.commitField({ name: value });
				}
			},
		},
		typeValue: {
			get() { return this.field?.type ?? 'string'; },
			set(value)
			{
				if (!this.showLockHint)
				{
					this.commitField({ type: value });
				}
			},
		},
		descriptionValue: {
			get() { return this.field?.description ?? ''; },
			set(value) { this.commitField({ description: value }); },
		},
		nameError()
		{
			return this.validateName(this.nameValue);
		},
		visibleNameError()
		{
			return this.nameError && this.isVisible ? this.nameError : '';
		},
		groupLabel()
		{
			return this.field?.name || this.field?.originalName || '';
		},
		includeAriaLabel()
		{
			return Loc.getMessage('DATASET_IMPORT_V2_FIELD_INCLUDE_ARIA', { '#NAME#': this.groupLabel });
		},
		canEditMeta()
		{
			return !this.isReadOnly && this.isVisible;
		},
		canEditDescription()
		{
			return !this.isEditingForbidden && this.isVisible;
		},
		canToggleVisibility()
		{
			return !this.isEditingForbidden;
		},
		isVisible: {
			get()
			{
				return this.field?.visible !== false;
			},
			set(value)
			{
				if (this.field?.visible === value)
				{
					return;
				}
				this.$store.commit('toggleRowVisibility', this.index);
			},
		},
	},
	watch:
	{
		visibleNameError: {
			handler(text)
			{
				announceFieldError(this.nameErrorId, text, this.isNameFocused);
			},
			immediate: true,
		},
		showLockHint()
		{
			this.$nextTick(() => this.syncLockHints());
		},
	},
	mounted()
	{
		this.onFocusFieldEvent = (event) => {
			const data = event?.data ?? event;
			const fieldIndex = Array.isArray(data) ? data[0]?.index : data?.index;
			if (fieldIndex !== this.index)
			{
				return;
			}
			this.$el?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
			const shouldFocus = Array.isArray(data) ? data[0]?.focus : data?.focus;
			if (shouldFocus === true)
			{
				this.focusName();
			}
		};
		EventEmitter.subscribe(FOCUS_FIELD_EVENT, this.onFocusFieldEvent);
		this.syncLockHints();
	},
	beforeUnmount()
	{
		EventEmitter.unsubscribe(FOCUS_FIELD_EVENT, this.onFocusFieldEvent);
		this.unbindLockHints();
		announceFieldError(this.nameErrorId, '', false);
	},
	methods:
	{
		commitField(patch)
		{
			this.$store.commit('setFieldRowSettings', {
				index: this.index,
				settings: patch,
			});
		},
		syncLockHints()
		{
			this.unbindLockHints();
			if (!this.showLockHint || !this.$refs.typeSelect || !this.$refs.nameInput)
			{
				return;
			}

			const onMore = () => this.openMappingHelp();
			this.lockHintUnbinds = [
				bindFieldHint(this.$refs.typeSelect, this.$refs.typeControl, this.lockedHintHtml, onMore),
				bindFieldHint(this.$refs.nameInput, this.$refs.nameControl, this.lockedHintHtml, onMore),
			];
		},
		unbindLockHints()
		{
			(this.lockHintUnbinds ?? []).forEach((unbind) => unbind());
			this.lockHintUnbinds = [];
		},
		openMappingHelp()
		{
			const helper = window.top?.BX?.Helper ?? window.BX?.Helper;
			helper?.show(`redirect=detail&code=${MAPPING_HELP_ARTICLE}`);
		},
		onLockedTypeKeyDown(event)
		{
			// Tab leaves the field, Enter and Esc belong to its hint
			if (this.showLockHint && !['Tab', 'Enter', 'Escape'].includes(event.key))
			{
				event.preventDefault();
			}
		},
		onTypeChange(event)
		{
			if (this.showLockHint)
			{
				const select = event.target;
				select.value = this.typeValue;
			}
		},
		validateName(name)
		{
			if (!name || name.length === 0)
			{
				return Loc.getMessage('DATASET_IMPORT_V2_FIELD_NAME_REQUIRED');
			}

			if (name.length > NAME_MAX_LENGTH)
			{
				return Loc.getMessage('DATASET_IMPORT_V2_FIELD_NAME_TOO_LONG').replace('#MAX#', String(NAME_MAX_LENGTH));
			}

			if (!NAME_FORMAT_REGEXP.test(name))
			{
				return Loc.getMessage('DATASET_IMPORT_V2_FIELD_NAME_BAD_FORMAT');
			}

			if ((this.fieldNameCounts.get(name) ?? 0) > 1)
			{
				return Loc.getMessage('DATASET_IMPORT_V2_FIELD_NAME_DUPLICATE');
			}

			return '';
		},
		focusName()
		{
			// A field held by aria-disabled still takes the focus; a disabled one leaves it to the card.
			const input = this.$refs.nameInput;
			const target = input && !input.disabled ? input : this.$el;
			target?.focus?.({ preventScroll: true });
		},
		onFocusIn()
		{
			if (!this.isVisible)
			{
				return;
			}
			this.$store.commit('setActiveFieldIndex', this.index);
			EventEmitter.emit(FOCUS_COLUMN_EVENT, { index: this.index });
		},
		onFocusOut(event)
		{
			if (event.relatedTarget && this.$el.contains(event.relatedTarget))
			{
				return;
			}
			this.$store.commit('setActiveFieldIndex', -1);
		},
		onCardMouseDown()
		{
			if (!this.isVisible)
			{
				return;
			}
			this.$store.commit('setActiveFieldIndex', this.index);
			EventEmitter.emit(FOCUS_COLUMN_EVENT, { index: this.index });
		},
		onToggleVisibility()
		{
			if (!this.canToggleVisibility)
			{
				return;
			}
			this.$store.commit('toggleRowVisibility', this.index);
		},
	},
	// language=Vue
	template: `
		<div
			v-if="field"
			class="biconnector-dataset-import-v2-field-card"
			role="group"
			:aria-label="groupLabel"
			tabindex="-1"
			:class="{
				'biconnector-dataset-import-v2-field-card--active': isActive,
				'biconnector-dataset-import-v2-field-card--excluded': !isVisible,
			}"
			@focusin="onFocusIn"
			@focusout="onFocusOut"
			@mousedown="onCardMouseDown"
		>
			<button
				v-if="canToggleVisibility"
				type="button"
				class="biconnector-dataset-import-v2-field-card__visibility"
				:class="{ 'biconnector-dataset-import-v2-field-card__visibility--hidden': !isVisible }"
				:title="isVisible ? hideHint : showHint"
				:aria-label="includeAriaLabel"
				:aria-pressed="isVisible ? 'true' : 'false'"
				@mousedown.stop.prevent
				@focusin.stop
				@click.stop="onToggleVisibility"
			>
				<span
					class="biconnector-dataset-import-v2-field-card__visibility-icon ui-icon-set"
					:class="isVisible ? '--o-observer' : '--o-crossed-eye'"
					aria-hidden="true"
				></span>
			</button>

			<div class="biconnector-dataset-import-v2-field-card__row">
				<label
					class="biconnector-dataset-import-v2-field-card__field biconnector-dataset-import-v2-field-card__field--type"
				>
					<span class="biconnector-dataset-import-v2-field-card__field-label">{{ typeLabel }}</span>
					<span
						ref="typeControl"
						class="biconnector-dataset-import-v2-field-card__control"
						data-hint-interactivity
					>
						<select
							ref="typeSelect"
							v-model="typeValue"
							class="biconnector-dataset-import-v2-field-card__select"
							:class="{ 'biconnector-dataset-import-v2-field-card__select--locked': isMetaLocked }"
							:disabled="isMetaDisabled && !showLockHint"
							:aria-disabled="showLockHint ? 'true' : undefined"
							@keydown="onLockedTypeKeyDown"
							@change="onTypeChange"
						>
							<option v-for="opt in typeOptions" :key="opt.value" :value="opt.value">{{ opt.title }}</option>
						</select>
					</span>
				</label>

				<label
					class="biconnector-dataset-import-v2-field-card__field biconnector-dataset-import-v2-field-card__field--name"
				>
					<span
						:id="nameLabelId"
						class="biconnector-dataset-import-v2-field-card__field-label"
					>{{ nameLabel }}</span>
					<span
						ref="nameControl"
						class="biconnector-dataset-import-v2-field-card__control"
						data-hint-interactivity
					>
						<input
							ref="nameInput"
							v-model="nameValue"
							type="text"
							class="biconnector-dataset-import-v2-field-card__input"
							:class="{
								'biconnector-dataset-import-v2-field-card__input--error': nameError && isVisible,
								'biconnector-dataset-import-v2-field-card__input--locked': isMetaLocked,
							}"
							:disabled="isMetaDisabled && !showLockHint"
							:aria-disabled="showLockHint ? 'true' : undefined"
							:readonly="showLockHint"
							:aria-invalid="visibleNameError ? 'true' : undefined"
							:aria-labelledby="nameLabelId"
							:aria-describedby="visibleNameError ? nameErrorId : undefined"
							@focus="isNameFocused = true"
							@blur="isNameFocused = false"
						/>
					</span>
					<span
						v-if="visibleNameError"
						:id="nameErrorId"
						class="biconnector-dataset-import-v2-field-card__field-error"
					>{{ visibleNameError }}</span>
				</label>
			</div>

			<label
				v-if="canEditDescription || descriptionValue"
				class="biconnector-dataset-import-v2-field-card__field biconnector-dataset-import-v2-field-card__field--description"
			>
				<span class="biconnector-dataset-import-v2-field-card__field-label">{{ descriptionLabel }}</span>
				<textarea
					v-model="descriptionValue"
					class="biconnector-dataset-import-v2-field-card__textarea"
					rows="2"
					:disabled="!canEditDescription"
				></textarea>
			</label>
		</div>
	`,
};
