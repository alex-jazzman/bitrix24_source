import { Loc, Text, Type } from 'main.core';
import { defineComponent } from 'ui.vue3';
import { FeatureCode } from 'bizprocdesigner.feature';

import { diagramStore } from '../../../entities/blocks/stores/diagram';
import {
	TEST_RUN_TARGET_HINT_PHRASES,
	TEST_RUN_TARGET_PHRASES,
	TestRunErrorCode,
	useNodeSettingsStore,
} from '../../../entities/test-run';
import { isPinPortChosen } from '../../../entities/test-run/store/node-settings-store.ts';
import { useFeature } from '../../../shared/composables';
import { NODE_SETTINGS_SESSION_KEY } from '../model/node-settings-session.ts';
import { TestRunForm } from './test-run-form';

import './test-run-node-section.css';

const INTEGER_PATTERN = /^-?\d+$/;

const MODE_PHRASES = {
	skip: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_MODE_SKIP',
	test: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_MODE_TEST',
	pin: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_MODE_PIN',
};

const EXECUTE_MODE = 'execute';

const DERIVED_OUTPUT_IDS = new Set(['SelectedButtonId', 'SelectedButtonTitle']);

const STATUS_PHRASES = {
	dirty: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_STATUS_DIRTY',
	saving: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_STATUS_SAVING',
	saved: 'BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_STATUS_SAVED',
};

const propertyOf = (target) => {
	if (Type.isArray(target.defaultValue))
	{
		return { Type: 'user', Multiple: true, Required: target.source === 'owner' };
	}

	return { Type: Type.isNumber(target.defaultValue) ? 'int' : 'string', Multiple: false, Required: false };
};

const emptyOutputValue = (output) => (output.Multiple ? [] : '');

const toTargetValue = (target, value) => {
	if (Type.isArray(target.defaultValue))
	{
		return [value ?? []].flat();
	}

	if (value === undefined || value === '')
	{
		return target.defaultValue;
	}

	return Type.isNumber(target.defaultValue) && INTEGER_PATTERN.test(value) ? Number(value) : value;
};

export const TestRunNodeSection = defineComponent({
	name: 'BizprocdesignerTestRunNodeSection',
	components: { TestRunForm },
	inject: {
		session: { from: NODE_SETTINGS_SESSION_KEY, default: null },
	},
	props: {
		blockId: {
			type: String,
			required: true,
		},
		constructionId: {
			type: String,
			default: '',
		},
	},
	setup()
	{
		return {
			idPrefix: `bizprocdesigner-test-run-node-section-${Text.getRandom().toLowerCase()}`,
			diagram: diagramStore(),
			settingsStore: useNodeSettingsStore(),
			isFeatureOn: useFeature().isFeatureAvailable(FeatureCode.testRunSideEffects),
			statusPhrases: STATUS_PHRASES,
		};
	},
	data()
	{
		return { formKey: 0, pinFormKey: 0 };
	},
	computed: {
		activityRef()
		{
			return this.constructionId === ''
				? { blockId: this.blockId }
				: { blockId: this.blockId, constructionId: this.constructionId };
		},
		isEnabled()
		{
			return this.isFeatureOn && this.session !== null && this.diagram.canPublish;
		},
		refState()
		{
			return this.settingsStore.refStateOf(this.activityRef);
		},
		entry()
		{
			return this.settingsStore.entryOf(this.activityRef);
		},
		isShown()
		{
			return this.isEnabled && this.refState?.error?.code !== TestRunErrorCode.accessDenied;
		},
		state()
		{
			if (this.entry)
			{
				return 'ready';
			}

			if (this.refState?.error)
			{
				return 'loadError';
			}

			return !this.refState || this.refState.loading ? 'loading' : 'unavailable';
		},
		isLocked()
		{
			return this.diagram.isWriteLocked;
		},
		allowedModeOptions()
		{
			return this.entry.form.allowedModes
				.filter((mode) => mode in MODE_PHRASES && (mode !== 'pin' || this.entry.form.pinAvailable))
				.map((mode) => ({ mode, title: this.loc(MODE_PHRASES[mode]) }));
		},
		hasExecuteMode()
		{
			const options = this.allowedModeOptions;

			return options.length > 0 && options.every((option) => option.mode === 'pin');
		},
		modeOptions()
		{
			if (!this.hasExecuteMode)
			{
				return this.allowedModeOptions;
			}

			const title = this.loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_MODE_EXECUTE');

			return [{ mode: EXECUTE_MODE, title }, ...this.allowedModeOptions];
		},
		isSkipOnly()
		{
			return this.modeOptions.length === 1 && this.modeOptions[0].mode === 'skip';
		},
		mode()
		{
			const defaultMode = this.hasExecuteMode ? EXECUTE_MODE : this.entry.form.allowedModes[0];

			return this.entry.values?.mode ?? defaultMode ?? null;
		},
		editableTargets()
		{
			return this.entry.form.targets.filter((target) => target.defaultValue !== null);
		},
		fixedTargets()
		{
			return this.entry.form.targets.filter((target) => target.defaultValue === null);
		},
		fields()
		{
			return this.editableTargets.map((target) => ({
				name: target.id,
				title: this.targetTitle(target),
				property: propertyOf(target),
				value: this.entry.values?.targets?.[target.id] ?? target.defaultValue,
			}));
		},
		fieldsSignature()
		{
			return this.entry ? JSON.stringify(this.fields.map((field) => [field.name, field.value])) : '';
		},
		pinOutputs()
		{
			return this.entry.form.outputs.filter((output) => !DERIVED_OUTPUT_IDS.has(output.Id));
		},
		derivedOutputs()
		{
			return this.entry.form.outputs.filter((output) => DERIVED_OUTPUT_IDS.has(output.Id));
		},
		pinValues()
		{
			const saved = this.entry.values?.pin?.values ?? {};
			const prefill = this.entry.form.prefillValues ?? {};

			return Object.fromEntries(this.pinOutputs.map((output) => [
				output.Id,
				saved[output.Id] ?? prefill[output.Id] ?? emptyOutputValue(output),
			]));
		},
		portId()
		{
			return this.entry.values?.pin?.portId ?? null;
		},
		chosenPortId: {
			get()
			{
				return this.portId ?? '';
			},
			set(portId)
			{
				this.editPin(this.pinValues, portId === '' ? null : portId);
			},
		},
		isPortMissing()
		{
			return this.mode === 'pin' && !isPinPortChosen(this.entry.form, { portId: this.portId });
		},
		pinFields()
		{
			return this.pinOutputs.map((output) => ({
				name: output.Id,
				title: this.outputTitle(output),
				property: {
					Type: output.Type,
					Multiple: output.Multiple ?? false,
					Required: false,
					Options: output.Options,
					Settings: output.Settings,
				},
				value: this.pinValues[output.Id],
			}));
		},
		pinSignature()
		{
			return this.entry ? this.pinSignatureOf(this.pinValues) : '';
		},
		hints()
		{
			return this.entry.form.targets
				.filter((target) => target.id in TEST_RUN_TARGET_HINT_PHRASES)
				.map((target) => this.loc(TEST_RUN_TARGET_HINT_PHRASES[target.id]));
		},
		saveState()
		{
			if (this.entry.saving)
			{
				return 'saving';
			}

			if (this.entry.dirty)
			{
				return 'dirty';
			}

			return this.entry.confirmed === null ? '' : 'saved';
		},
		errorText()
		{
			const error = this.entry.error;
			if (Type.isStringFilled(error?.message))
			{
				return error.message;
			}

			if (error?.code === TestRunErrorCode.settingsChanged)
			{
				return this.loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_SETTINGS_CHANGED');
			}

			return this.isPortMissing
				? this.loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_PIN_PORT_REQUIRED')
				: this.loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_SAVE_ERROR');
		},
		loadErrorText()
		{
			const message = this.refState.error.message;

			return Type.isStringFilled(message) ? message : this.loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_LOAD_ERROR');
		},
		loadKey()
		{
			return this.isEnabled
				? JSON.stringify([this.blockId, this.constructionId, this.diagram.draftRevision])
				: '';
		},
	},
	watch: {
		loadKey: {
			handler(key, previousKey, onCleanup)
			{
				if (key !== '')
				{
					const ref = this.activityRef;
					onCleanup(() => this.session.release(ref));
					this.load();
				}
			},
			immediate: true,
		},
		fieldsSignature(signature)
		{
			if (signature !== this.shownSignature)
			{
				this.shownSignature = signature;
				this.formKey++;
			}
		},
		pinSignature(signature)
		{
			if (signature !== this.shownPinSignature)
			{
				this.shownPinSignature = signature;
				this.pinFormKey++;
			}
		},
	},
	created()
	{
		this.shownSignature = '';
		this.shownPinSignature = '';
	},
	methods: {
		loc(code)
		{
			return Loc.getMessage(code) ?? '';
		},
		targetTitle(target)
		{
			return target.id in TEST_RUN_TARGET_PHRASES ? this.loc(TEST_RUN_TARGET_PHRASES[target.id]) : target.field;
		},
		load()
		{
			void this.session.load(this.activityRef);
		},
		outputTitle(output)
		{
			return Type.isStringFilled(output.Name) ? output.Name : output.Id;
		},
		pinSignatureOf(values)
		{
			return JSON.stringify(this.pinOutputs.map((output) => [output.Id, output.Type, values[output.Id]]));
		},
		selectMode(mode)
		{
			if (mode === EXECUTE_MODE)
			{
				this.session.edit(this.activityRef, null);

				return;
			}

			const pin = { values: this.pinValues, portId: this.portId };
			this.session.edit(this.activityRef, mode === 'pin' ? { mode, pin } : { mode });
		},
		editPin(values, portId)
		{
			this.session.edit(this.activityRef, { pin: { values, portId } });
		},
		onPinChange()
		{
			const collected = this.$refs.pinForm?.collectValues() ?? {};
			const values = Object.fromEntries(this.pinOutputs.map((output) => [
				output.Id,
				collected[output.Id] ?? emptyOutputValue(output),
			]));
			this.shownPinSignature = this.pinSignatureOf(values);
			this.editPin(values, this.portId);
		},
		onTargetsChange()
		{
			const values = this.$refs.form?.collectValues() ?? {};
			const targets = Object.fromEntries(this.editableTargets.map((target) => [
				target.id,
				toTargetValue(target, values[target.id]),
			]));
			this.shownSignature = JSON.stringify(this.editableTargets.map((target) => [target.id, targets[target.id]]));
			this.session.edit(this.activityRef, { targets });
		},
		retrySave()
		{
			this.session.edit(this.activityRef, {});
		},
	},
	template: `
		<section
			v-if="isShown"
			class="bizprocdesigner-test-run-node-section"
			data-testid="bizprocdesigner-editor-test-run-node-section"
			:aria-labelledby="idPrefix + '-title'"
		>
			<div :id="idPrefix + '-title'" class="bizprocdesigner-test-run-node-section__title">
				{{ loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_SECTION_TITLE') }}
			</div>
			<div
				v-if="state === 'loading'"
				class="bizprocdesigner-test-run-node-section__note"
				role="status"
				data-testid="bizprocdesigner-editor-test-run-node-section-loading"
			>{{ loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_LOADING') }}</div>
			<div
				v-else-if="state === 'loadError'"
				class="bizprocdesigner-test-run-node-section__error"
				role="alert"
				data-testid="bizprocdesigner-editor-test-run-node-section-load-error"
			>
				<span>{{ loadErrorText }}</span>
				<button
					type="button"
					class="bizprocdesigner-test-run-node-section__action"
					data-testid="bizprocdesigner-editor-test-run-node-section-reload"
					@click="load"
				>{{ loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_RETRY') }}</button>
			</div>
			<div
				v-else-if="state === 'unavailable'"
				class="bizprocdesigner-test-run-node-section__note"
				data-testid="bizprocdesigner-editor-test-run-node-section-unavailable"
			>{{ loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_UNAVAILABLE') }}</div>
			<div
				v-else-if="modeOptions.length === 0"
				class="bizprocdesigner-test-run-node-section__note"
				data-testid="bizprocdesigner-editor-test-run-node-section-no-side-effects"
			>{{ loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_NO_SIDE_EFFECTS') }}</div>
			<template v-else>
				<div
					class="bizprocdesigner-test-run-node-section__modes"
					role="radiogroup"
					:aria-labelledby="idPrefix + '-modes'"
					data-testid="bizprocdesigner-editor-test-run-node-section-modes"
				>
					<div :id="idPrefix + '-modes'" class="bizprocdesigner-test-run-node-section__label">
						{{ loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_MODE_LABEL') }}
					</div>
					<label
						v-for="option in modeOptions"
						:key="option.mode"
						class="bizprocdesigner-test-run-node-section__mode"
					>
						<input
							type="radio"
							:name="idPrefix + '-mode'"
							:value="option.mode"
							:checked="option.mode === mode"
							:disabled="isLocked"
							:data-testid="'bizprocdesigner-editor-test-run-node-section-mode-' + option.mode"
							@change="selectMode(option.mode)"
						>
						{{ option.title }}
					</label>
				</div>
				<div
					v-if="isSkipOnly"
					class="bizprocdesigner-test-run-node-section__note"
					data-testid="bizprocdesigner-editor-test-run-node-section-skip-only"
				>{{ loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_SKIP_ONLY') }}</div>
				<div
					v-if="mode === 'test'"
					class="bizprocdesigner-test-run-node-section__targets"
					:inert="isLocked || null"
					data-testid="bizprocdesigner-editor-test-run-node-section-targets"
				>
					<TestRunForm
						v-if="fields.length > 0"
						ref="form"
						:key="formKey"
						:fields="fields"
						:document-type="diagram.documentType"
						scope="node-settings-"
						@change="onTargetsChange"
					/>
					<div
						v-for="target in fixedTargets"
						:key="target.id"
						class="bizprocdesigner-test-run-node-section__fixed"
						data-testid="bizprocdesigner-editor-test-run-node-section-fixed"
					>
						<span class="bizprocdesigner-test-run-node-section__label">{{ targetTitle(target) }}</span>
						<span class="bizprocdesigner-test-run-node-section__note">
							{{ loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_TARGET_FIXED') }}
						</span>
					</div>
					<div
						v-for="hint in hints"
						:key="hint"
						class="bizprocdesigner-test-run-node-section__note"
						data-testid="bizprocdesigner-editor-test-run-node-section-hint"
					>{{ hint }}</div>
				</div>
				<div
					v-if="mode === 'pin'"
					class="bizprocdesigner-test-run-node-section__targets"
					:inert="isLocked || null"
					data-testid="bizprocdesigner-editor-test-run-node-section-pin"
				>
					<div
						v-if="entry.form.ports.length > 1"
						class="bizprocdesigner-test-run-node-section__fixed"
						data-testid="bizprocdesigner-editor-test-run-node-section-port"
					>
						<label :for="idPrefix + '-port'" class="bizprocdesigner-test-run-node-section__label">
							{{ loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_PIN_PORT_LABEL') }}<span
								class="bizprocdesigner-test-run__field-required"
								aria-hidden="true"
							>*</span>
						</label>
						<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-w100">
							<div class="ui-ctl-after ui-ctl-icon-angle"></div>
							<select
								:id="idPrefix + '-port'"
								v-model="chosenPortId"
								class="ui-ctl-element"
								aria-required="true"
								:aria-invalid="isPortMissing || null"
								:aria-describedby="isPortMissing ? idPrefix + '-error' : null"
								data-testid="bizprocdesigner-editor-test-run-node-section-port-select"
							>
								<option value="" disabled>
									{{ loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_PIN_PORT_PLACEHOLDER') }}
								</option>
								<option
									v-for="port in entry.form.ports"
									:key="port.id"
									:value="port.id"
								>{{ port.title }}</option>
							</select>
						</div>
					</div>
					<div
						v-if="entry.form.outputs.length === 0"
						class="bizprocdesigner-test-run-node-section__note"
						data-testid="bizprocdesigner-editor-test-run-node-section-no-outputs"
					>{{ loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_PIN_NO_OUTPUTS') }}</div>
					<template v-else>
						<div class="bizprocdesigner-test-run-node-section__label">
							{{ loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_PIN_OUTPUTS_LABEL') }}
						</div>
						<TestRunForm
							v-if="pinFields.length > 0"
							ref="pinForm"
							:key="pinFormKey"
							:fields="pinFields"
							:document-type="diagram.documentType"
							scope="node-settings-pin-"
							@change="onPinChange"
						/>
						<div
							v-for="output in derivedOutputs"
							:key="output.Id"
							class="bizprocdesigner-test-run-node-section__fixed"
							data-testid="bizprocdesigner-editor-test-run-node-section-derived"
						>
							<span class="bizprocdesigner-test-run-node-section__label">{{ outputTitle(output) }}</span>
							<span class="bizprocdesigner-test-run-node-section__note">
								{{ loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_PIN_DERIVED') }}
							</span>
						</div>
					</template>
				</div>
				<div
					v-if="entry.error || isPortMissing"
					:id="idPrefix + '-error'"
					class="bizprocdesigner-test-run-node-section__error"
					role="alert"
					data-testid="bizprocdesigner-editor-test-run-node-section-error"
				>
					<span>{{ errorText }}</span>
					<button
						v-if="!isLocked && !isPortMissing"
						type="button"
						class="bizprocdesigner-test-run-node-section__action"
						data-testid="bizprocdesigner-editor-test-run-node-section-retry"
						@click="retrySave"
					>{{ loc('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_RETRY') }}</button>
				</div>
				<div
					class="bizprocdesigner-test-run-node-section__note"
					role="status"
					:data-state="saveState"
					data-testid="bizprocdesigner-editor-test-run-node-section-status"
				>{{ entry.error || saveState === '' ? '' : loc(statusPhrases[saveState]) }}</div>
			</template>
		</section>
	`,
});
