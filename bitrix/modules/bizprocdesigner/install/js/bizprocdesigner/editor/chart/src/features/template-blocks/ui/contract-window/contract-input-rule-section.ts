import { ajax, Dom, Loc, Runtime } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { defineComponent, markRaw, nextTick } from 'ui.vue3';
import { TextSm } from 'ui.system.typography.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize, ButtonState } from 'ui.vue3.components.button';

import { diagramStore } from '../../../../entities/blocks/stores/diagram';
import { inputsForPort } from '../../../../entities/template-blocks/lib/input-rules.ts';
import {
	hasDefaultValue, isRequiredInput, isValidInputValue,
} from '../../../../entities/template-blocks/lib/type-compatibility.ts';
import { BxControl } from '../../../../shared/directives/bx-control';
import { createUniqueId } from '../../../../shared/utils/create-unique-id';
import { lockReadOnlySurface, releaseReadOnlySurface } from '../../../../shared/utils/read-only-surface';
import { removePortInput, setPortInput } from '../../lib/contract-draft.ts';

const PREFIX = 'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_';
const CONTRACT_PREFIX = `${PREFIX}CONTRACT_`;
const SCALAR_TYPES = new Set(['string', 'text', 'int', 'double', 'bool']);
const VALUE_CONTROLS = 'input:not([type="hidden"]), select, textarea, button';
const NATIVE_DEFAULT_RENDER = Symbol('nativeDefaultRender');
const COLLECTION_FINISHED = 'BX.Bizproc.FieldType.onCollectionRenderControlFinished';
// A failed native chunk completes its collection before any other pending chunk finishes.
const NATIVE_COLLECTION_LIMIT = 100;

function loc(code, replacements = null)
{
	return Loc.getMessage(`${PREFIX}${code}`, replacements) ?? '';
}

function renderNativeCollection(jobs)
{
	let controls = null;
	const earlyCompletions = new Set();
	const release = () => EventEmitter.unsubscribe(COLLECTION_FINISHED, handleFinished);
	const finish = () => {
		release();
		void nextTick(() => jobs.filter((job) => job.active).forEach((job) => job.ready()));
	};

	const handleFinished = (event) => {
		const finished = event.getData()?.controls;
		if (controls === null)
		{
			earlyCompletions.add(finished);
		}
		else if (finished === controls)
		{
			finish();
		}
	};

	EventEmitter.subscribe(COLLECTION_FINISHED, handleFinished);
	try
	{
		controls = BX.Bizproc.FieldType.renderControlCollection(jobs[0].request.documentType, jobs.map((job) => ({
			...job.request, controlId: job.request.fieldName,
		})), 'designer');
		jobs.forEach((job) => {
			if (job.active)
			{
				job.rendered(controls[job.request.fieldName]);
			}
		});
		if (earlyCompletions.has(controls))
		{
			finish();
		}
	}
	catch (error)
	{
		release();
		throw error;
	}

	return release;
}

function createNativeRenderQueue()
{
	const pending = new Set();
	const batches = new Set();
	let scheduled = false;
	let disposed = false;
	const flush = () => {
		scheduled = false;
		const pendingJobs = [...pending];
		pending.clear();
		if (disposed || pendingJobs.length === 0)
		{
			return;
		}

		for (let offset = 0; offset < pendingJobs.length; offset += NATIVE_COLLECTION_LIMIT)
		{
			const jobs = pendingJobs.slice(offset, offset + NATIVE_COLLECTION_LIMIT);
			const release = renderNativeCollection(jobs);
			let activeJobs = jobs.length;
			const cancel = () => {
				for (const job of jobs)
				{
					job.active = false;
				}

				release();
				batches.delete(cancel);
			};

			const cancelJob = () => {
				activeJobs--;
				if (activeJobs === 0)
				{
					cancel();
				}
			};

			batches.add(cancel);
			for (const job of jobs)
			{
				job.cancelBatch = cancelJob;
			}
		}
	};

	return {
		request(request, rendered, ready)
		{
			const job = { request, rendered, ready, active: true };
			pending.add(job);
			if (!scheduled)
			{
				scheduled = true;
				void nextTick(flush);
			}

			return () => {
				if (!job.active)
				{
					return;
				}

				job.active = false;
				pending.delete(job);
				job.cancelBatch?.();
			};
		},
		dispose()
		{
			disposed = true;
			pending.clear();
			batches.forEach((cancel) => cancel());
		},
	};
}

// A native field keeps its descriptor (including document type) separate from the value it edits.
const NativeDefaultControl = defineComponent({
	name: 'TemplateBlockNativeDefaultControl',
	directives: { BxControl },
	inject: { requestNativeRender: { from: NATIVE_DEFAULT_RENDER } },
	props: {
		descriptor: { type: Object, required: true },
		modelValue: { default: undefined },
		name: { type: String, required: true },
		errorId: { type: String, default: null },
		isReadonly: { type: Boolean, default: false },
		session: { type: Object, required: true },
		portId: { type: String, required: true },
		fieldId: { type: String, required: true },
	},
	emits: ['update:modelValue'],
	setup()
	{
		return { diagram: diagramStore() };
	},
	data: () => ({ node: null, generation: 0, valueKey: null, fieldName: `rule_default_${createUniqueId()}` }),
	computed: {
		isDate()
		{
			return ['date', 'datetime'].includes(this.descriptor.Type);
		},
		pending()
		{
			return this.session.pendingNativeDefault?.(this.portId, this.fieldId);
		},
		propertyKey()
		{
			const property = { ...this.descriptor };
			Reflect.deleteProperty(property, 'ValueDefault');
			if (property.Type !== 'document')
			{
				Reflect.deleteProperty(property, 'Default');
			}

			return JSON.stringify(property);
		},
	},
	watch: {
		pending(value, previous)
		{
			if (!value && previous && !Object.hasOwn(previous, 'canonicalKey') && !this.isReadonly)
			{
				this.render();
			}
		},
		propertyKey: 'render',
		isReadonly(value)
		{
			if (value)
			{
				this.prepareControls();
			}
			else
			{
				releaseReadOnlySurface(this.$el);
				this.render();
			}
		},
		name: 'prepareControls',
		errorId: 'prepareControls',
		modelValue(value)
		{
			const retainsForm = this.nativeJobNode === this.node || this.restoredNode === this.node;
			if (this.nativeJob && Object.hasOwn(this.nativeJob, 'canonicalKey')
				&& this.nativeJob.canonicalKey === JSON.stringify(value) && retainsForm)
			{
				this.valueKey = this.nativeJob.canonicalKey;
			}

			if (JSON.stringify(value) !== this.valueKey)
			{
				this.render();
			}
		},
	},
	created()
	{
		this.disposed = false;
		this.nativeJob = this.session.pendingNativeDefault?.(this.portId, this.fieldId);
		if (this.nativeJob)
		{
			this.fieldName = this.nativeJob.fieldName;
		}
	},
	mounted()
	{
		this.render();
	},
	beforeUnmount()
	{
		this.disposed = true;
		this.cancelRender?.();
		releaseReadOnlySurface(this.$el);
	},
	methods: {
		renderValue()
		{
			if (this.isDate && [true, 1, '1', 'Y'].includes(this.descriptor.Multiple) && this.pending)
			{
				const values = this.pending.formData[this.fieldName];
				const count = Array.isArray(values) ? values.length : Number(values !== undefined);

				// Empty native rows carry only the form shape; the full pending companions restore their contents.
				return Array.from({ length: count }, () => '');
			}

			return Runtime.clone(this.modelValue ?? '');
		},
		render()
		{
			this.cancelRender?.();
			this.valueKey = JSON.stringify(this.modelValue);
			const property = JSON.parse(this.propertyKey);
			property.Required = false;
			this.cancelRender = this.requestNativeRender({
				documentType: this.diagram.documentType,
				property,
				fieldName: this.fieldName,
				value: this.renderValue(),
			}, (node) => {
				this.node = markRaw(node);
				this.generation++;
				void nextTick(() => {
					if (!this.disposed && node === this.node)
					{
						this.prepareControls();
					}
				});
			}, () => this.prepareControls());
		},
		prepareControls()
		{
			this.restoreDateForm();
			this.$el.querySelectorAll(VALUE_CONTROLS).forEach((control) => {
				Dom.attr(control, {
					'aria-label': this.name,
					'aria-invalid': this.errorId ? 'true' : null,
					'aria-describedby': this.errorId,
				});
			});
			if (this.isReadonly)
			{
				lockReadOnlySurface(this.$el);
			}
			else
			{
				releaseReadOnlySurface(this.$el);
			}
		},
		restoreDateForm()
		{
			const pending = this.session.pendingNativeDefault?.(this.portId, this.fieldId);
			if (!pending || this.restoredNode === this.node)
			{
				return;
			}
			const counts = new Map();
			for (const control of this.$el.elements)
			{
				const name = control.name.endsWith('[]') ? control.name.slice(0, -2) : control.name;
				if (Object.hasOwn(pending.formData, name))
				{
					const value = pending.formData[name];
					const index = counts.get(name) ?? 0;
					control.value = Array.isArray(value) ? value[index] ?? '' : value;
					counts.set(name, index + 1);
				}
			}

			if (this.$el.elements.namedItem(this.fieldName) || this.$el.elements.namedItem(`${this.fieldName}[]`))
			{
				this.restoredNode = this.node;
			}
		},
		change(event)
		{
			if (this.isReadonly)
			{
				return;
			}

			const data = ajax.prepareForm(this.$el).data;
			const expression = data[`${this.fieldName}_text`];
			const value = expression === undefined || expression === '' ? data[this.fieldName] : expression;
			const empty = [true, 1, '1', 'Y'].includes(this.descriptor.Multiple) ? [] : '';
			this.valueKey = JSON.stringify(value ?? empty);
			if (this.isDate)
			{
				this.nativeJob = this.session.captureNativeDefault(
					this.portId,
					this.fieldId,
					this.fieldName,
					{ ...JSON.parse(this.propertyKey), Required: false },
					data,
				);
				this.nativeJobNode = this.node;
				if (event.type === 'change' && this.nativeJob)
				{
					void this.session.completeNativeDefault(this.nativeJob);
				}
			}
			else
			{
				this.$emit('update:modelValue', value ?? empty);
			}
		},
	},
	template: `
		<form class="field-row" @submit.prevent @input="change" @change="change">
			<div :key="generation" v-bx-control="node"></div>
		</form>
	`,
});

// @vue/component
export const ContractInputRuleSection = defineComponent({
	name: 'BizprocdesignerTemplateBlockContractInputRuleSection',
	components: { NativeDefaultControl, TextSm, UiButton },
	provide()
	{
		this.nativeRenderQueue = createNativeRenderQueue();

		return { [NATIVE_DEFAULT_RENDER]: this.nativeRenderQueue.request };
	},
	props: {
		port: { type: Object, required: true },
		catalog: { type: Object, required: true },
		session: { type: Object, required: true },
	},
	setup()
	{
		return { loc, isRequiredInput, hasDefaultValue, AirButtonStyle, ButtonSize };
	},
	data: () => ({ domId: `rule-${createUniqueId()}` }),
	computed: {
		inputs()
		{
			return inputsForPort(this.session.draft, this.port.Id);
		},
		unsetDatasets()
		{
			return Object.fromEntries(Object.keys(this.catalog).map((id) => [id, { inputRuleAction: 'unset' }]));
		},

		portName()
		{
			return this.port.Title || this.port.Id;
		},
		isReadonly()
		{
			return this.session.isReadonly;
		},
	},
	mounted()
	{
		this.nameActions();
	},
	beforeUnmount()
	{
		this.nativeRenderQueue.dispose();
	},
	updated()
	{
		this.nameActions();
	},

	methods: {
		nameActions()
		{
			this.$el.querySelectorAll('[data-input-rule-action="unset"]').forEach((button) => {
				const id = button.closest('[data-input-rule-field]').dataset.inputRuleField;
				const isUnset = !hasDefaultValue(this.inputs[id]) && !this.session.pendingNativeDefault?.(this.port.Id, id);
				Dom.attr(button, {
					'aria-label': this.label('UNSET_DEFAULT', id),
					'aria-disabled': isUnset ? 'true' : null,
				});
				Dom.toggleClass(button, ButtonState.DISABLED, isUnset && !this.isReadonly);
			});
		},
		invalidDefault(id)
		{
			if (this.session.nativeDefaultError?.(this.port.Id, id))
			{
				return true;
			}
			const field = this.inputs[id];
			if (!hasDefaultValue(field))
			{
				return false;
			}

			const value = this.defaultValue(id);
			const isEmpty = value === null || value === '' || (Array.isArray(value) && value.length === 0);
			// Unknown native types are checked by the native parser on publication.
			const knownType = SCALAR_TYPES.has(field.Type) || ['date', 'datetime', 'select'].includes(field.Type);

			return knownType && !isEmpty && !isValidInputValue(field, value);
		},
		errorId(id)
		{
			return this.invalidDefault(id) ? `${this.domId}-${id}-default-error` : null;
		},

		label(code, id)
		{
			return loc(`INPUT_RULE_${code}_ARIA`, {
				'#FIELD#': this.catalog[id]?.Name || id,
				'#PORT#': this.portName,
			});
		},
		contractLabel(code)
		{
			return Loc.getMessage(`${CONTRACT_PREFIX}${code}`) ?? '';
		},
		isScalar(field)
		{
			return SCALAR_TYPES.has(field.Type) && ![true, 1, '1', 'Y'].includes(field.Multiple);
		},
		defaultValue(id)
		{
			const input = this.inputs[id];

			return Object.hasOwn(input, 'ValueDefault') ? input.ValueDefault : input.Default;
		},
		scalarText(id)
		{
			return hasDefaultValue(this.inputs[id]) ? String(this.defaultValue(id) ?? '') : '';
		},
		settings(id)
		{
			const input = this.inputs[id];
			const settings = { Required: input.Required ?? false };
			if (hasDefaultValue(input))
			{
				settings.Default = Runtime.clone(this.defaultValue(id));
			}

			return settings;
		},
		include(id, included)
		{
			if (this.isReadonly)
			{
				return;
			}

			if (included)
			{
				setPortInput(this.session.draft, this.port.Id, id, {});
			}
			else
			{
				removePortInput(this.session.draft, this.port.Id, id);
			}
		},
		setRequired(id, required)
		{
			this.update(id, { ...this.settings(id), Required: required });
		},
		setDefault(id, value)
		{
			this.update(id, { ...this.settings(id), Default: value });
		},
		unsetDefault(id)
		{
			if (this.isReadonly)
			{
				return;
			}
			this.session.discardNativeDefault?.(this.port.Id, id);
			if (!hasDefaultValue(this.inputs[id]))
			{
				return;
			}

			const settings = this.settings(id);
			Reflect.deleteProperty(settings, 'Default');
			this.update(id, settings);
		},
		update(id, settings)
		{
			if (!this.isReadonly)
			{
				setPortInput(this.session.draft, this.port.Id, id, settings);
			}
		},
	},
	template: `
		<div class="bizprocdesigner-template-block-contract-section__rules" :data-input-rule-port="port.Id">
			<TextSm accent tag="h4">{{ loc('INPUT_RULE_TITLE') }}</TextSm>
			<div class="bizprocdesigner-template-block-contract-section__rule-caption">
				<TextSm>{{ loc('INPUT_RULE_FIELDS') }}</TextSm>
				<TextSm size="xs">
					{{ loc('INPUT_DEFAULTS_BY_PORT') }}
				</TextSm>
			</div>
			<TextSm v-if="Object.keys(inputs).length === 0" data-input-rule-empty>{{ loc('INPUT_RULE_EMPTY') }}</TextSm>
			<ul class="bizprocdesigner-template-block-contract-section__rows">
				<li v-for="(field, id) in catalog" :key="id"
					class="bizprocdesigner-template-block-contract-section__rule" :data-input-rule-field="id">
					<div class="bizprocdesigner-template-block-contract-section__rule-head">
						<label class="bizprocdesigner-template-block-contract-section__check">
							<input type="checkbox" :checked="Object.hasOwn(inputs, id)" :disabled="isReadonly"
								:data-contract-field="id" data-input-rule-action="include"
								:aria-label="label('INCLUDE_FIELD', id)" @change="include(id, $event.target.checked)"/>
							<TextSm>{{ field.Name || id }}</TextSm>
						</label>
						<label v-if="Object.hasOwn(inputs, id)" class="bizprocdesigner-template-block-contract-section__check">
							<input type="checkbox" :checked="isRequiredInput(inputs[id].Required)" :disabled="isReadonly"
								data-input-rule-action="required" :aria-label="label('REQUIRED', id)"
								@change="setRequired(id, $event.target.checked)"/>
							<TextSm>{{ contractLabel('REQUIRED') }}</TextSm>
						</label>
					</div>
					<div v-if="Object.hasOwn(inputs, id)" class="bizprocdesigner-template-block-contract-section__rule-settings">
						<div class="bizprocdesigner-template-block-contract-section__field">
							<TextSm>{{ contractLabel('DEFAULT') }}</TextSm>
							<span v-if="isScalar(field)"
								class="ui-ctl ui-ctl-textbox ui-ctl-sm ui-ctl-w100"
								:class="'bizprocdesigner-template-block-contract-section__default-control'">
								<input class="ui-ctl-element" :value="scalarText(id)" :disabled="isReadonly"
									data-input-rule-action="default" :aria-label="label('DEFAULT', id)"
									:aria-invalid="invalidDefault(id) ? 'true' : null"
									:aria-describedby="errorId(id)" @input="setDefault(id, $event.target.value)"/>
							</span>
							<NativeDefaultControl v-else :descriptor="field"
								class="bizprocdesigner-template-block-contract-section__default-control"
								:modelValue="hasDefaultValue(inputs[id]) ? defaultValue(id) : undefined"
								:session="session" :portId="port.Id" :fieldId="id"
								:name="label('DEFAULT', id)" :errorId="errorId(id)" :isReadonly="isReadonly"
								@update:modelValue="setDefault(id, $event)"/>
						</div>
						<UiButton :text="contractLabel('UNSET_DEFAULT')" :disabled="isReadonly"
							class="bizprocdesigner-template-block-contract-section__unset-default"
							:style="AirButtonStyle.PLAIN" :size="ButtonSize.EXTRA_SMALL"
							:dataset="unsetDatasets[id]" @click="unsetDefault(id)"/>
						<TextSm v-if="invalidDefault(id)" :id="errorId(id)" tag="p"
							class="bizprocdesigner-template-block-contract-section__default-warning">
							{{ loc('INPUT_RULE_DEFAULT_INVALID', { '#FIELD#': field.Name || id, '#PORT#': portName }) }}
						</TextSm>
					</div>
				</li>
			</ul>
		</div>
	`,
});
