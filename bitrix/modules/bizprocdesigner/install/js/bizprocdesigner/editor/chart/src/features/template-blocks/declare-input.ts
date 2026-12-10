import { Dom, Loc, Runtime, Type } from 'main.core';
import { BitrixVue, defineComponent } from 'ui.vue3';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { TextSm } from 'ui.system.typography.vue';

import { editorAPI } from '../../shared/api';
import { diagramStore } from '../../entities/blocks';
import { useTemplateBlocksStore } from '../../entities/template-blocks/stores/template-blocks.ts';
import { inputsForPort } from '../../entities/template-blocks/lib/input-rules.ts';
import { hasDefaultValue } from '../../entities/template-blocks/lib/type-compatibility.ts';
import { inputPortsReachingActivity } from '../../entities/template-blocks/lib/input-availability.ts';
import { addInput, makeInputRulesExplicit } from './lib/contract-draft.ts';
import { DataTypeLabelMap } from '../../entities/node-data-inspector';
import { prepareEdit, applyEdit } from './edit.ts';

export function inputFieldCapability(field)
{
	const capability = field?.meta?.templateBlockInput;
	const property = field?.property;
	if (!capability || capability.canDeclareInput !== true || !Type.isStringFilled(capability.adapterId)
		|| capability.fieldName !== field.fieldName || capability.fieldName !== property?.FieldName
		|| property.ReadOnly || property.Hidden || property.Type === 'rules'
		|| property.AllowSelection === false || capability.descriptor?.Type !== property.Type)
	{
		return null;
	}

	return capability;
}

export const reserveContractInputId = (definitionId, isCurrent) => reserveContractId(definitionId, 'In', isCurrent);
export const reserveContractOutputId = (definitionId, isCurrent) => reserveContractId(definitionId, 'Out', isCurrent);

async function reserveContractId(definitionId, family, isCurrent)
{
	const diagram = diagramStore();
	const definitions = useTemplateBlocksStore();
	const before = Runtime.clone(definitions.getDefinition(definitionId));
	const scope = diagram.templateBlockScope;
	const templateId = diagram.templateId;
	if (!before || diagram.isWriteLocked || scope?.definitionId !== definitionId || templateId <= 0 || !isCurrent())
	{
		return null;
	}

	const result = await editorAPI.reserveTemplateBlockId({
		templateId,
		documentTypeSigned: diagram.documentTypeSigned,
		definitionId,
		family,
	});
	const kind = family === 'In' ? 'Inputs' : 'Outputs';
	if (!isCurrent() || diagram.isWriteLocked || diagram.templateId !== templateId
		|| diagram.templateBlockScope !== scope
		|| JSON.stringify(before) !== JSON.stringify(definitions.getDefinition(definitionId))
		|| !Type.isString(result?.id) || !new RegExp(`^${family}_[1-9]\\d*$`).test(result.id)
		|| Object.hasOwn(before.contract[kind] ?? {}, result.id))
	{
		return null;
	}

	return result.id;
}

function declarationPorts(contract, portIds)
{
	const ports = contract.ControlInputs ?? [];
	if (portIds === undefined)
	{
		return ports.map(({ Id }) => Id);
	}

	if (!Array.isArray(portIds) || portIds.some((id) => !ports.some((port) => port.Id === id)))
	{
		throw new TypeError('Invalid template block input port selection');
	}

	return [...new Set(portIds)];
}

/** Build the catalog entry and its assignments on a copy, including the legacy-to-explicit transition. */
export function addDeclaredInput(draft, id, descriptor, options = {})
{
	const candidate = Runtime.clone(draft);
	const portIds = declarationPorts(candidate, options.portIds);
	makeInputRulesExplicit(candidate);
	if (!addInput(candidate, id, descriptor))
	{
		return false;
	}

	const settings = {};
	if (Object.hasOwn(descriptor, 'Required'))
	{
		settings.Required = descriptor.Required;
	}

	if (hasDefaultValue(descriptor) && descriptor.Default !== undefined)
	{
		settings.Default = Runtime.clone(descriptor.Default);
	}

	for (const port of candidate.ControlInputs)
	{
		if (portIds.includes(port.Id))
		{
			port.Inputs[id] = Runtime.clone(settings);
			inputsForPort(candidate, port.Id);
		}
	}

	Object.assign(draft, candidate);

	return true;
}

function assertDeclarationScope(definition, id, descriptor, portIds, activityName)
{
	const reaching = activityName ? inputPortsReachingActivity(definition, activityName) : null;
	if (activityName && reaching === null)
	{
		throw Object.assign(new Error(Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_STALE') ?? ''), {
			code: 'TemplateBlockInputScope',
			definitionId: definition.id,
			portId: '',
			fieldId: id,
			activityName,
			parameter: 'Properties',
			reason: 'UNKNOWN_ACTIVITY',
		});
	}

	const required = reaching ?? definition.contract.ControlInputs.map(({ Id }) => Id);
	const portId = required.find((port) => !portIds.includes(port));
	if (portId === undefined)
	{
		return;
	}

	const port = definition.contract.ControlInputs.find(({ Id }) => Id === portId);
	throw Object.assign(new Error(Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_INPUT_RULE_DECLARE_SCOPE_ERROR', {
		'#FIELD#': descriptor.Name || id,
		'#PORT#': port?.Title || portId,
	}) ?? ''), {
		code: 'TemplateBlockInputScope',
		definitionId: definition.id,
		portId,
		fieldId: id,
		activityName: activityName ?? '',
		parameter: `ControlInputs.${portId}.Inputs.${id}`,
	});
}

// makeSnapshot is the history of the editor itself: the shortcut is an application of its own, where
// useHistory() would start a separate, empty history.
export async function declareInput(
	definitionId,
	descriptor,
	isCurrent = () => true,
	writer = null,
	makeSnapshot = null,
	options = {},
)
{
	const diagram = diagramStore();
	const definitions = useTemplateBlocksStore();
	const before = Runtime.clone(definitions.getDefinition(definitionId));
	if (!before || diagram.isWriteLocked || diagram.templateBlockScope?.definitionId !== definitionId
		|| !isCurrent() || diagram.templateId <= 0)
	{
		return null;
	}

	const templateId = diagram.templateId;
	const oldValue = writer ? Runtime.clone(writer.read()) : null;
	const portIds = declarationPorts(before.contract, options.portIds);
	const activityName = options.activityName;
	const result = await editorAPI.reserveTemplateBlockId({
		templateId,
		documentTypeSigned: diagram.documentTypeSigned,
		definitionId,
		family: 'In',
	});
	if (!isCurrent() || diagram.isWriteLocked || diagram.templateId !== templateId
		|| diagram.templateBlockScope?.definitionId !== definitionId
		|| JSON.stringify(before) !== JSON.stringify(definitions.getDefinition(definitionId))
		|| (writer && JSON.stringify(oldValue) !== JSON.stringify(writer.read()))
		|| !/^In_[1-9]\d*$/.test(result?.id) || Object.hasOwn(before.contract.Inputs ?? {}, result.id))
	{
		return null;
	}

	if (writer)
	{
		assertDeclarationScope(before, result.id, descriptor, portIds, activityName);
	}

	const candidate = prepareEdit(definitionId, (after) => {
		addDeclaredInput(after.contract, result.id, descriptor, { portIds });
	});
	if (!candidate || candidate.issues.length > 0)
	{
		return null;
	}

	const marker = `{=TemplateBlockInput:${result.id}}`;
	if (writer && !writer.write(marker))
	{
		return null;
	}

	if (!applyEdit(candidate))
	{
		writer?.write(oldValue);

		return null;
	}

	await makeSnapshot?.();

	return { id: result.id, descriptor: Runtime.clone(descriptor) };
}

// @vue/component
export const InputDeclaration = defineComponent({
	name: 'BizprocdesignerTemplateBlockInputDeclaration',
	components: { UiButton, TextSm },
	props: {
		descriptor: { type: Object, default: () => ({ Type: 'string' }) },
		confirm: { type: Function, required: true },
		allowedTypes: { type: Array, default: null },
		ports: { type: Array, default: null },
	},
	emits: ['close'],
	setup: () => ({ AirButtonStyle, ButtonSize, DataTypeLabelMap }),
	data()
	{
		const defaultPresent = this.allowedTypes !== null && Object.hasOwn(this.descriptor, 'Default');

		return {
			name: '',
			description: '',
			inputType: this.descriptor.Type,
			defaultValue: defaultPresent ? Runtime.clone(this.descriptor.Default) : '',
			defaultPresent,
			pending: false,
			error: '',
			active: true,
			selectedPortIds: (this.ports ?? []).map(({ Id }) => Id),
		};
	},
	computed: {
		/** Whether closing the form would drop anything the person has typed or asked for. */
		hasInput()
		{
			return this.pending || this.name.trim() !== '' || this.description.trim() !== ''
				|| String(this.defaultValue) !== '' || this.inputType !== this.descriptor.Type
				|| (this.ports !== null && this.selectedPortIds.length !== this.ports.length);
		},
	},
	beforeUnmount()
	{
		this.active = false;
	},
	methods: {
		message(key, replacements = null)
		{
			return Loc.getMessage(key, replacements);
		},
		setDefault(event)
		{
			this.defaultValue = event.target.value;
			this.defaultPresent = true;
		},
		unsetDefault()
		{
			this.defaultPresent = false;
			this.defaultValue = '';
		},
		/**
		 * @returns {Promise<boolean>} whether the input is declared and the form is closed
		 */
		async submit()
		{
			if (this.pending || !this.name.trim())
			{
				return false;
			}

			if (this.allowedTypes !== null && !this.allowedTypes.includes(this.inputType))
			{
				this.error = this.message('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_SAVE_ERROR');

				return false;
			}

			this.pending = true;
			this.error = '';
			try
			{
				const descriptor = {
					...Runtime.clone(this.descriptor),
					Name: this.name.trim(),
					Description: this.description,
				};
				if (this.allowedTypes !== null)
				{
					descriptor.Type = this.inputType;
				}
				delete descriptor.Default;
				if (this.allowedTypes === null ? this.defaultValue !== '' : this.defaultPresent)
				{
					descriptor.Default = this.defaultValue;
				}

				const argumentsToConfirm = [descriptor, () => this.active];
				if (this.ports !== null)
				{
					argumentsToConfirm.push([...this.selectedPortIds]);
				}

				if (await this.confirm(...argumentsToConfirm))
				{
					this.$emit('close');

					return true;
				}

				this.error = this.message('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_STALE');
			}
			catch (error)
			{
				this.error = error?.code === 'TemplateBlockInputScope' ? error.message
					: this.message('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_SAVE_ERROR');
			}
			finally
			{
				this.pending = false;
			}

			return false;
		},
		cancel()
		{
			this.active = false;
			this.$emit('close');
		},
	},
	template: `
		<section data-testid="bizprocdesigner-template-block-contract-declaration"
			class="bizprocdesigner-template-block-settings__card">
			<label><TextSm>{{ message('BIZPROCDESIGNER_EDITOR_FRAGMENT_LIBRARY_SAVE_DIALOG_NAME_LABEL') }}</TextSm>
				<div class="ui-ctl ui-ctl-textbox"><input v-model="name" class="ui-ctl-element" :disabled="pending"
					data-testid="bizprocdesigner-template-block-contract-name" /></div></label>
			<label v-if="allowedTypes !== null">
				<TextSm>{{ message('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_TYPE') }}</TextSm>
				<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown">
					<select v-model="inputType" class="ui-ctl-element" :disabled="pending"
						data-testid="bizprocdesigner-template-block-contract-type">
						<option v-for="type in allowedTypes" :key="type" :value="type">
							{{ DataTypeLabelMap[type] || type }}
						</option>
					</select>
				</div>
			</label>
			<TextSm v-else>{{ message('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_TYPE') }}:
				{{ DataTypeLabelMap[descriptor.Type] || descriptor.Type }}</TextSm>
			<label><TextSm>{{ message('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_DESCRIPTION') }}</TextSm>
				<div class="ui-ctl ui-ctl-textbox"><input v-model="description" class="ui-ctl-element" :disabled="pending"
					data-testid="bizprocdesigner-template-block-contract-description" /></div></label>
			<label><TextSm>{{ message('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_DEFAULT') }}</TextSm>
				<div class="ui-ctl ui-ctl-textbox"><input :value="defaultValue" @input="setDefault"
					class="ui-ctl-element" :disabled="pending"
					data-testid="bizprocdesigner-template-block-contract-default" /></div></label>
			<UiButton v-if="allowedTypes !== null"
				:text="message('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_UNSET_DEFAULT')" :disabled="pending"
				:style="AirButtonStyle.PLAIN" :size="ButtonSize.SMALL" @click="unsetDefault"/>
			<fieldset v-if="ports !== null">
				<legend><TextSm>{{ message('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_WINDOW_NAV_INPUTS') }}</TextSm></legend>
				<label v-for="port in ports" :key="port.Id" class="bizprocdesigner-template-block-contract-section__check">
					<input v-model="selectedPortIds" type="checkbox" :value="port.Id" :disabled="pending"
						:data-declare-input-port="port.Id" :aria-label="message('BIZPROCDESIGNER_EDITOR_A11Y_SCOPE_INPUT_ARIA_LABEL', {
							'#TITLE#': port.Title || port.Id,
						})"/>
					<TextSm>{{ port.Title || port.Id }}</TextSm>
				</label>
			</fieldset>
			<TextSm v-if="error" role="alert">{{ error }}</TextSm>
			<UiButton :text="message('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_SAVE')" :disabled="pending || !name.trim()"
				:size="ButtonSize.SMALL" :dataset="{ testid: 'bizprocdesigner-template-block-contract-confirm' }" @click="submit"/>
			<UiButton :text="message('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_DISCARD')"
				:style="AirButtonStyle.PLAIN" :size="ButtonSize.SMALL"
				:dataset="{ testid: 'bizprocdesigner-template-block-contract-cancel' }" @click="cancel"/>
		</section>
	`,
});

export function mountInputShortcuts(fields, render, definitionId, isCurrent, makeSnapshot = null, options = {})
{
	const releases = [];
	for (const field of fields)
	{
		const capability = inputFieldCapability(field);
		const control = render.controls?.[field.controlId];
		if (!capability || !control || !definitionId || !isCurrent())
		{
			continue;
		}

		let writer = null;
		if (render.canWriteFieldValue?.(field.fieldName))
		{
			writer = {
				read: () => render.readFieldValue(field.fieldName),
				write: (value) => render.writeFieldValue(field.fieldName, value),
			};
		}
		else if (!render.writeFieldValue && ['string', 'int'].includes(capability.descriptor.Type))
		{
			const target = control.querySelector(`[name="${CSS.escape(capability.fieldName)}"]`);
			if (target && target.matches('input:not([type="hidden"]), textarea'))
			{
				writer = {
					read: () => target.value,
					write: (value) => {
						if (!isCurrent() || !target.isConnected || target.readOnly || target.disabled)
						{
							return false;
						}
						target.value = value;
						target.dispatchEvent(new window.Event('input', { bubbles: true }));

						return true;
					},
				};
			}
		}

		if (!writer)
		{
			continue;
		}

		const container = Dom.create('div');
		Dom.append(container, control.parentElement);
		const app = BitrixVue.createApp({
			components: { UiButton, InputDeclaration },
			data: () => ({ open: false }),
			setup: () => ({
				capability,
				definitionId,
				definitions: useTemplateBlocksStore(),
				AirButtonStyle,
				ButtonSize,
				text: Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_DECLARE_INPUT'),
				confirm: (descriptor, active, portIds) => declareInput(
					definitionId,
					descriptor,
					() => active() && isCurrent(),
					writer,
					makeSnapshot,
					{ ...options, portIds },
				),
			}),
			template: `
				<UiButton :text="text" :style="AirButtonStyle.PLAIN" :size="ButtonSize.SMALL"
					:dataset="{ testid: 'bizprocdesigner-template-block-field-declare-' + capability.fieldName }"
					@click="open = true"/>
				<InputDeclaration v-if="open" :descriptor="capability.descriptor" :confirm="confirm"
					:ports="definitions.getDefinition(definitionId)?.contract.ControlInputs ?? []"
					@close="open = false"/>
			`,
		});
		app.mount(container);
		releases.push(() => {
			app.unmount();
			Dom.remove(container);
		});
	}

	return () => releases.forEach((release) => release());
}
