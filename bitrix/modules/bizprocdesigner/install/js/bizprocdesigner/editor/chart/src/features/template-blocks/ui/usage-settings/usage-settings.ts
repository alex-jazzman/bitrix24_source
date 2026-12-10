import { Dom, Runtime, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { defineComponent, nextTick, markRaw } from 'ui.vue3';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { TextSm, TextLg, Text2Xs, TextXs, HeadlineSm } from 'ui.system.typography.vue';
import { useHistory } from 'bizprocdesigner.block-diagram';
import { Dialog } from 'ui.entity-selector';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { BInput, InputDesign } from 'ui.system.input.vue';
// eslint-disable-next-line @bitrix24/bitrix24-rules/need-alias
import { Feature, FeatureCode } from 'bizprocdesigner.feature';

import { diagramStore, BlockIcon } from '../../../../entities/blocks';
import { useTemplateBlocksStore, isCompatible, hasDefaultValue } from '../../../../entities/template-blocks/index.ts';
import { ValueSelector } from '../../../../entities/common-node-settings/ui/common-settings-form/value-selector';
import { useLoc } from '../../../../shared/composables';
import { IconButton } from '../../../../shared/ui';
import { DOCUMENT_FIELDS_ENTITY_ID } from '../../../../shared/constants';
import { useExpandUsage } from '../../composables/use-expand-usage.ts';
import { projectUsageInputs } from '../../../../entities/template-blocks/lib/input-rules.ts';
import { inputValueFieldId } from '../../lib/contract-issues.ts';
import { effectiveInputValue, missingRequiredInputIssues } from '../../../../entities/template-blocks/lib/usage-sync.ts';
import { useShowUsage } from '../../composables/use-show-usage.ts';
import { templateBlockCountMessage } from '../../../../shared/utils/template-block-count.ts';
import { createUniqueId } from '../../../../shared/utils/create-unique-id';
import { parseSegments } from '../../../../shared/utils/expression-parser';
import { isValidInputValue } from '../../../../entities/template-blocks/lib/type-compatibility.ts';
import '../../../../shared/styles/template-block-visual.css';
import './usage-settings.css';

const FOCUS_INPUT_EVENT = 'bizprocdesigner:template-block-usage:focus-input';

export async function focusUsageInput(usageId, fieldId)
{
	await nextTick();
	const results = await EventEmitter.emitAsync(FOCUS_INPUT_EVENT, { usageId, fieldId });

	return results.some(Boolean);
}

// @vue/component
export const UsageSettings = defineComponent({
	name: 'TemplateBlockUsageSettings',
	components: { UiButton, BIcon, BInput, TextSm, TextLg, Text2Xs, TextXs, HeadlineSm, IconButton, BlockIcon },
	props: { block: { type: Object, required: true } },
	emits: ['close'],
	setup()
	{
		const { expand, canExpand } = useExpandUsage();
		const { showUsage } = useShowUsage();

		return {
			expand,
			canExpand,
			Outline,
			showUsage,
			hasDefaultValue,
			diagram: diagramStore(),
			definitions: useTemplateBlocksStore(),
			history: useHistory(),
			getMessage: useLoc().getMessage,
			AirButtonStyle,
			ButtonSize,
			InputDesign,
		};
	},
	data: () => ({
		title: '',
		description: '',
		values: {},
		dialog: null,
		openInputId: null,
		inputDomPrefix: `template-block-input-${createUniqueId()}`,
	}),
	computed: {
		currentUsage()
		{
			return this.diagram.blocks.find(({ id }) => id === this.block.id) ?? null;
		},
		inputRows()
		{
			return this.currentUsage && this.definition
				? projectUsageInputs(this.currentUsage, this.definition, this.diagram.connections) : [];
		},
		inputs()
		{
			return Object.fromEntries(this.inputRows.map(({ id, descriptor }) => [id, descriptor]));
		},
		inputRowsById()
		{
			return Object.fromEntries(this.inputRows.map((row) => [row.id, row]));
		},

		sourceLabelMap()
		{
			const labels = new Map();
			if (!this.currentUsage)
			{
				return labels;
			}

			for (const entry of this.diagram.getAllBlockAncestors(this.currentUsage))
			{
				const { activity } = entry.block ?? entry;
				for (const property of activity?.ReturnProperties ?? [])
				{
					labels.set(
					`${activity.Name}:${property.Id}`,
						`${activity.Properties.Title || activity.Name} › ${property.Name || property.Id}`,
					);
				}
			}

			return labels;
		},
		definition()
		{
			return this.definitions.getDefinition(this.currentUsage?.activity?.Properties?.DefinitionId);
		},
		usages()
		{
			return this.diagram.blocks.filter((block) => block.activity?.Type === 'NodeSubWorkflowActivity'
				&& block.activity.Properties?.DefinitionId === this.definition?.id);
		},
		usageCountText()
		{
			return templateBlockCountMessage(
				this.getMessage,
				'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_USE_COUNT',
				this.usages.length,
			);
		},
		nodeCountText()
		{
			return templateBlockCountMessage(
				this.getMessage,
				'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_NODE_COUNT',
				this.definition?.blocks.length ?? 0,
			);
		},
		inputErrors()
		{
			const error = this.diagram.blockCurrentPublishErrors[this.block.id];
			const grouped = {};
			for (const entry of error?.errors ?? (error ? [error] : []))
			{
				const fieldId = inputValueFieldId(entry);
				if (fieldId)
				{
					(grouped[`InputValues.${fieldId}`] ??= []).push(entry);
				}
			}

			return grouped;
		},
		inputIssues()
		{
			const grouped = { ...this.inputErrors };
			if (!this.currentUsage || !this.definition)
			{
				return grouped;
			}

			const usage = {
				...this.currentUsage,
				activity: {
					...this.currentUsage.activity,
					Properties: { ...this.currentUsage.activity.Properties, InputValues: this.values },
				},
			};
			for (const { fieldId, portId } of missingRequiredInputIssues(usage, this.definition, this.diagram.connections))
			{
				const key = `InputValues.${fieldId}`;
				if (!this.inputErrors[key]?.length)
				{
					(grouped[key] ??= []).push({
						portId,
						fieldId,
						code: 'TEMPLATE_BLOCK_REQUIRED_INPUT_EMPTY',
						message: this.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_WINDOW_ISSUE_REQUIRED_EMPTY', {
							'#NAME#': this.inputs[fieldId]?.Name || fieldId, '#USAGE#': this.title,
						}),
					});
				}
			}

			return grouped;
		},

		isReadonly()
		{
			return this.diagram.isWriteLocked || !Feature.instance().isAvailable(FeatureCode.templateBlocks);
		},
	},
	watch: {
		currentUsage: {
			immediate: true,
			handler()
			{
				this.dialog?.destroy();
				this.dialog = null;
				this.title = this.definition?.title ?? '';
				this.description = this.definition?.description ?? '';
				this.values = Runtime.clone({ ...this.currentUsage?.activity?.Properties?.InputValues });
			},
		},
		inputRows()
		{
			if (this.openInputId && !this.inputRowsById[this.openInputId])
			{
				this.dialog?.destroy();
				this.dialog = null;
				this.openInputId = null;
			}
		},

		// The catalog renames the definition in place, so the field follows it unless it is being edited:
		// a save would otherwise write the previous title back.
		'definition.title': function(title, previousTitle)
		{
			if (this.title === (previousTitle ?? ''))
			{
				this.title = title ?? '';
			}
		},
		'definition.description': function(description, previousDescription)
		{
			if (this.description === (previousDescription ?? ''))
			{
				this.description = description ?? '';
			}
		},
	},
	mounted()
	{
		this.setActionNames();
		EventEmitter.subscribe(FOCUS_INPUT_EVENT, this.focusRequestedInput);
	},
	updated()
	{
		this.setActionNames();
	},
	beforeUnmount()
	{
		EventEmitter.unsubscribe(FOCUS_INPUT_EVENT, this.focusRequestedInput);
		this.dialog?.destroy();
	},
	methods: {
		async focusRequestedInput(event)
		{
			const { usageId, fieldId } = event.getData();
			if (this.currentUsage?.id !== usageId || !this.inputRowsById[fieldId])
			{
				return false;
			}

			await nextTick();
			const button = this.$el.querySelector(`[data-input-action="select-${CSS.escape(fieldId)}"]`);
			button?.focus();

			return document.activeElement === button;
		},
		portTitle(portId)
		{
			const port = this.definition.contract.ControlInputs.find(({ Id }) => Id === portId);

			return port?.Title || portId;
		},
		issueText(issue)
		{
			return issue.portId ? this.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_INPUT_ERROR_BY_PORT', {
				'#PORT#': this.portTitle(issue.portId), '#MESSAGE#': issue.message,
			}) : issue.message;
		},
		hasInputDefault(id)
		{
			return Object.values(this.inputRowsById[id]?.portDescriptors ?? {}).some((input) => hasDefaultValue(input));
		},
		defaultDetails(id)
		{
			const row = this.inputRowsById[id];
			if (!row?.hasMixedDefaults || !this.isInherited(id))
			{
				return [];
			}

			return Object.entries(row.portDescriptors).map(([portId, input]) => {
				const value = effectiveInputValue({}, id, input);
				const isEmpty = value === null || value === '' || (Array.isArray(value) && value.length === 0);
				const label = hasDefaultValue(input)
					? (isEmpty ? this.getMessage('BIZPROCDESIGNER_EDITOR_HISTORY_VALUE_EMPTY')
						: this.defaultSummaryLabel(input, value))
					: this.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_INPUT_DEFAULT_UNSET');

				return this.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_INPUT_DEFAULT_BY_PORT', {
					'#PORT#': this.portTitle(portId), '#VALUE#': label,
				});
			});
		},

		usageButtonId(targetId)
		{
			return `bizprocdesigner-template-block-show-${encodeURIComponent(JSON.stringify([this.block.id, targetId]))}`;
		},
		inputDomId(id, part)
		{
			return `${this.inputDomPrefix}-${id}-${part}`;
		},
		setActionNames()
		{
			for (const [id, input] of Object.entries(this.inputs))
			{
				for (const [action, key] of [
					['default', 'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_INPUT_ARIA_USE_DEFAULT'],
					['clear', 'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_INPUT_ARIA_CLEAR'],
				])
				{
					const actionId = `${action}-${id}`;
					const selector = `[data-input-action="${CSS.escape(actionId)}"]`;
					const button = this.$el.querySelector(selector);
					if (button)
					{
						Dom.attr(button, 'aria-label', this.getMessage(key, { '#NAME#': input.Name || id }));
					}
				}
				this.setInputName(id, input);
			}
		},
		setInputName(id, input)
		{
			const selector = `[data-input-action="select-${CSS.escape(id)}"]`;
			const button = this.$el.querySelector(selector);
			if (!button)
			{
				return;
			}

			const required = this.isRequired(input.Required);
			const error = this.inputIssues[`InputValues.${id}`]?.length > 0;
			const names = [this.inputDomId(id, 'name'), this.inputDomId(id, 'value')];
			if (required)
			{
				names.push(this.inputDomId(id, 'required'));
			}

			const descriptions = [this.inputDomId('', 'hint')];
			if (this.isInherited(id))
			{
				descriptions.push(this.inputDomId(id, 'inherited'));
				if (this.inputRowsById[id].hasMixedDefaults)
				{
					descriptions.push(this.inputDomId(id, 'defaults'));
				}
			}

			if (error)
			{
				descriptions.push(this.inputDomId(id, 'error'));
			}

			Dom.attr(button, {
				'aria-labelledby': names.join(' '),
				'aria-describedby': descriptions.join(' '),
				'aria-required': required ? 'true' : null,
				'aria-invalid': error ? 'true' : null,
			});
		},
		compositionTitle(node)
		{
			const title = node.activity?.Properties?.Title || node.activity?.Name;
			const match = Type.isString(title) ? /^{=TemplateBlockInput:([^}]+)}$/.exec(title) : null;

			return match ? (this.definition.contract.Inputs?.[match[1]]?.Name || title) : title;
		},
		inputLabel(id)
		{
			const row = this.inputRowsById[id];
			if (!row)
			{
				return '';
			}

			if (!Object.hasOwn(this.values, id) && row.hasMixedDefaults)
			{
				return this.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_INPUT_DEFAULTS_MIXED');
			}

			return this.valueLabel(effectiveInputValue(this.values, id, row.descriptor));
		},
		defaultSummaryLabel(input, value)
		{
			const values = Array.isArray(value) ? value : [value];
			const isLiteralDate = ['date', 'datetime'].includes(input.Type) && values.length > 0
				&& values.every((item) => Type.isString(item) && !item.trimStart().startsWith('=')
					&& parseSegments(item).every(({ kind }) => kind === 'text')
					&& isValidInputValue({ ...input, Multiple: false }, item));
			const fieldType = window.BX?.Bizproc?.FieldType;

			return isLiteralDate && Type.isFunction(fieldType?.formatValuePrintable)
				? String(fieldType.formatValuePrintable(input, value)) : this.valueLabel(value);
		},
		valueLabel(value)
		{
			const match = Type.isString(value) ? /^{=([^:]+):([^}]+)}$/.exec(value) : null;
			if (match)
			{
				const label = this.sourceLabelMap.get(`${match[1]}:${match[2]}`);
				if (label)
				{
					return label;
				}
			}

			if (value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0))
			{
				return this.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_INPUT_SOURCE');
			}

			return String(value);
		},
		useDefault(id)
		{
			if (!this.isReadonly && this.inputRowsById[id] && this.hasInputDefault(id))
			{
				delete this.values[id];
			}
		},
		clearInput(id)
		{
			if (!this.isReadonly && this.inputs[id])
			{
				this.values[id] = [true, 1, '1', 'Y'].includes(this.inputs[id].Multiple) ? [] : '';
			}
		},
		isInherited(id)
		{
			return !Object.hasOwn(this.values, id) && this.hasInputDefault(id);
		},
		isRequired(value)
		{
			return value === true || value === 1 || value === '1' || value === 'Y';
		},
		openInput(id)
		{
			if (this.isReadonly || !this.definition || !this.inputs[id])
			{
				return;
			}

			this.dialog?.destroy();
			const input = this.inputs[id];
			this.openInputId = id;
			const filterActivity = (activity) => ({
				...activity,
				ReturnProperties: (activity.ReturnProperties ?? []).filter((property) => isCompatible(input, property)),
				Children: (activity.Children ?? []).map((child) => filterActivity(child)),
			});
			// The selector reads the ancestors of a block itself unless it is given the source context.
			const ancestors = this.diagram.getAllBlockAncestors(this.currentUsage).map((entry) => ({
				...entry,
				block: { ...entry.block, activity: filterActivity(entry.block.activity) },
			}));
			const selector = new ValueSelector(this.diagram, this.currentUsage, null, null, undefined, {
				ancestors,
				localBlocks: [],
			});
			let dialog = null;
			dialog = markRaw(new Dialog({
				targetNode: this.$el.querySelector(`[data-testid="bizprocdesigner-template-block-input-select-${id}"]`),
				width: 500,
				height: 300,
				multiple: false,
				dropdownMode: true,
				enableSearch: true,
				cacheable: false,
				showAvatars: false,
				items: selector.getReturnItems().map((item) => (item.entityId === DOCUMENT_FIELDS_ENTITY_ID
					? { ...item, nodeOptions: { ...item.nodeOptions, dynamic: false } }
					: item)),
				tabs: [{
					id: input.Type === 'document' ? 'documents' : 'returns',
					title: this.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_INPUT_SOURCE'),
				}],
				entities: [{ id: 'block-node' }, { id: 'block-node-property' }, { id: DOCUMENT_FIELDS_ENTITY_ID }],
				events: {
					onDestroy: () => {
						if (this.dialog === dialog)
						{
							this.dialog = null;
							this.openInputId = null;
						}
					},
					'Item:onSelect': (event) => {
						const item = event.getData().item;
						const entity = input.Type === 'document' ? DOCUMENT_FIELDS_ENTITY_ID : 'block-node-property';
						if (item.getEntityId() === entity && !this.isReadonly && this.inputs[id])
						{
							this.values[id] = item.getId();
							this.dialog.hide();
						}
					},
				},
			}));
			this.dialog = dialog;
			dialog.show();
		},
		openBlock()
		{
			this.diagram.enterTemplateBlockScope(this.definition.id, this.block.id);
		},
		async save()
		{
			if (this.isReadonly || !this.definition || this.title.trim() === '')
			{
				return;
			}

			const title = this.title.trim();
			const oldValues = this.currentUsage.activity.Properties.InputValues ?? {};
			const nextValues = Object.fromEntries(Object.entries(this.values)
				.filter(([id]) => Object.hasOwn(this.definition.contract.Inputs ?? {}, id)));
			if (this.definition.title === title && (this.definition.description ?? '') === this.description
				&& JSON.stringify(oldValues) === JSON.stringify(nextValues))
			{
				return;
			}
			const renamed = this.definition.title !== title;
			if (JSON.stringify(oldValues) !== JSON.stringify(nextValues))
			{
				this.diagram.removePublishErrorEntries(
					[this.block.id],
					(entry) => inputValueFieldId(entry) !== null,
				);
			}
			this.definition.title = title;
			this.definition.description = this.description;
			this.currentUsage.activity.Properties.InputValues = Runtime.clone(nextValues);
			for (const usage of this.diagram.blocks)
			{
				if (usage.activity?.Type === 'NodeSubWorkflowActivity'
					&& usage.activity.Properties?.DefinitionId === this.definition.id)
				{
					usage.activity.Properties.Title = title;
					if (renamed || usage.id === this.block.id)
					{
						this.diagram.setBlockCurrentTimestamp(usage);
					}
				}
			}
			await nextTick();
			await this.history.makeSnapshot();
			this.diagram.scheduleDraftSave();
		},
	},
	template: `
		<div v-if="definition" class="bizprocdesigner-template-block-settings bizprocdesigner-template-block-visual">
			<div class="bizprocdesigner-template-block-settings__header">
				<div class="bizprocdesigner-template-block-settings__icon">
					<BIcon :name="Outline.BOX" :size="28" color="var(--bizprocdesigner-template-block-accent)"/>
				</div>
				<div class="bizprocdesigner-template-block-settings__header-text">
					<HeadlineSm accent wrap="truncate" tag="h2">{{ definition.title }}</HeadlineSm>
					<Text2Xs className="bizprocdesigner-template-block-visual__muted">
						{{ getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_LABEL') }} · {{ usageCountText }}
					</Text2Xs>
				</div>
				<IconButton :iconName="Outline.CROSS_L" :size="20" type="button"
					:aria-label="getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_DISCARD')"
					:title="getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_DISCARD')"
					data-testid="bizprocdesigner-template-block-usage-close" @click="$emit('close')"/>
			</div>
			<div class="bizprocdesigner-template-block-settings__content">
				<section class="bizprocdesigner-template-block-settings__card">
					<div class="bizprocdesigner-template-block-settings__section-heading">
						<BIcon :name="Outline.EDIT_M" :size="20" color="var(--ui-color-base-2)" aria-hidden="true"/>
						<TextLg accent tag="h3" className="bizprocdesigner-template-block-settings__section-title">
							{{ getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_COMMON_SETTINGS') }}
						</TextLg>
					</div>
					<Text2Xs className="bizprocdesigner-template-block-visual__muted">
						{{ getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_COMMON_SETTINGS_HINT') }}
					</Text2Xs>
					<label>
						<TextSm>{{ getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_TITLE') }}</TextSm>
						<div class="ui-ctl ui-ctl-textbox">
							<input v-model="title" class="ui-ctl-element" :disabled="isReadonly"
								data-testid="bizprocdesigner-template-block-usage-title" />
						</div>
					</label>
					<label>
						<TextSm>{{ getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_DESCRIPTION') }}</TextSm>
						<BInput class="bizprocdesigner-template-block-settings__description"
							v-model="description" :rowsQuantity="4" resize="vertical" stretched
							:design="isReadonly ? InputDesign.Disabled : InputDesign.Grey"
							data-testid="bizprocdesigner-template-block-usage-description"/>
					</label>
				</section>
				<section class="bizprocdesigner-template-block-settings__card">
					<div class="bizprocdesigner-template-block-settings__section-heading">
						<BIcon :name="Outline.IMPORT" :size="20" color="var(--ui-color-base-2)" aria-hidden="true"/>
						<TextLg accent tag="h3" className="bizprocdesigner-template-block-settings__section-title">
							{{ getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_OWN_INPUTS') }}
						</TextLg>
					</div>
					<Text2Xs :id="inputDomId('', 'hint')" className="bizprocdesigner-template-block-visual__muted">
						{{ getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_OWN_INPUTS_HINT') }}
					</Text2Xs>
					<Text2Xs v-if="inputRows.length === 0"
						className="bizprocdesigner-template-block-visual__muted">
						{{ getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_OWN_INPUTS_EMPTY') }}
					</Text2Xs>
					<label v-for="(input, id) in inputs" :key="id"
						:data-testid="'bizprocdesigner-template-block-input-' + id"
						:aria-invalid="inputIssues['InputValues.' + id] ? 'true' : null">
						<TextSm :id="inputDomId(id, 'name')">{{ input.Name }}</TextSm>
						<span v-if="isRequired(input.Required)" class="bizprocdesigner-template-block-settings__required"
							aria-hidden="true"
							:data-testid="'bizprocdesigner-template-block-input-required-' + id">*</span>
						<visually-hidden v-if="isRequired(input.Required)" :id="inputDomId(id, 'required')">
							{{ getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_REQUIRED') }}
						</visually-hidden>
						<visually-hidden :id="inputDomId(id, 'value')">{{ inputLabel(id) }}</visually-hidden>
						<UiButton :text="inputLabel(id)" :title="values[id]"
							:disabled="isReadonly"
							:style="AirButtonStyle.OUTLINE" :size="ButtonSize.SMALL" :rightIcon="Outline.CHEVRON_DOWN_S"
							:dataset="{ testid: 'bizprocdesigner-template-block-input-select-' + id,
								inputAction: 'select-' + id }" @click="openInput(id)"/>
						<TextXs v-if="isInherited(id)" :id="inputDomId(id, 'inherited')">{{ getMessage(
							'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_INPUT_INHERITED') }}</TextXs>
						<TextXs v-if="defaultDetails(id).length" :id="inputDomId(id, 'defaults')"
							:data-testid="'bizprocdesigner-template-block-input-defaults-' + id">
							{{ defaultDetails(id).join('; ') }}</TextXs>
						<UiButton v-if="hasInputDefault(id)"
							:text="getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_INPUT_USE_DEFAULT')"
							:disabled="isReadonly" :style="AirButtonStyle.PLAIN" :size="ButtonSize.SMALL"
							:dataset="{ testid: 'bizprocdesigner-template-block-input-default-' + id,
								inputAction: 'default-' + id }"
							@click="useDefault(id)"/>
						<UiButton :text="getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_INPUT_CLEAR')"
							:disabled="isReadonly" :style="AirButtonStyle.PLAIN" :size="ButtonSize.SMALL"
							:dataset="{ testid: 'bizprocdesigner-template-block-input-clear-' + id,
								inputAction: 'clear-' + id }"
							@click="clearInput(id)"/>
						<div v-if="inputIssues['InputValues.' + id]" role="alert"
							:id="inputDomId(id, 'error')"
							class="bizprocdesigner-template-block-settings__error"
							:data-testid="'bizprocdesigner-template-block-input-error-' + id">
							<TextXs className="bizprocdesigner-template-block-settings__error-text">
								<template v-for="(issue, index) in inputIssues['InputValues.' + id]" :key="index">
									<span>{{ issueText(issue) }}</span><br v-if="index + 1 < inputIssues['InputValues.' + id].length"/>
								</template></TextXs>
						</div>
					</label>
				</section>
				<section class="bizprocdesigner-template-block-settings__card">
					<div class="bizprocdesigner-template-block-settings__section-heading">
						<BIcon :name="Outline.BOX" :size="20" color="var(--ui-color-base-2)" aria-hidden="true"/>
						<TextLg accent tag="h3" className="bizprocdesigner-template-block-settings__section-title">
							{{ getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_COMPOSITION') }} · {{ nodeCountText }}
						</TextLg>
					</div>
					<Text2Xs className="bizprocdesigner-template-block-visual__muted">
						{{ getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_COMPOSITION_HINT') }}
					</Text2Xs>
					<div v-for="node in definition.blocks" :key="node.id"
						class="bizprocdesigner-template-block-settings__row">
						<BlockIcon v-if="node.node?.icon" :iconName="node.node.icon" :iconColorIndex="node.node.colorIndex"
							class="bizprocdesigner-template-block-settings__node-icon" :iconSize="18" :animate="false"/>
						<BIcon v-else :name="Outline.BOX" :size="20" color="var(--bizprocdesigner-template-block-accent)"/>
						<TextSm>{{ compositionTitle(node) }}</TextSm>
					</div>
					<div class="bizprocdesigner-template-block-settings__row">
						<UiButton :text="getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_OPEN')"
							:style="AirButtonStyle.OUTLINE" :size="ButtonSize.SMALL"
							:dataset="{ testid: 'bizprocdesigner-template-block-usage-open' }" @click="openBlock"/>
						<UiButton :text="getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_EXPAND')"
							:disabled="!canExpand()" :style="AirButtonStyle.PLAIN" :size="ButtonSize.SMALL"
							@click="expand(block.id)"/>
					</div>
				</section>
				<section class="bizprocdesigner-template-block-settings__card"
					data-testid="bizprocdesigner-template-block-usage-outputs">
					<div class="bizprocdesigner-template-block-settings__section-heading">
						<BIcon :name="Outline.EXPORT" :size="20" color="var(--ui-color-base-2)" aria-hidden="true"/>
						<TextLg accent tag="h3" className="bizprocdesigner-template-block-settings__section-title">
							{{ getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_OUTPUTS') }}
						</TextLg>
					</div>
					<Text2Xs v-if="Object.keys(definition.contract.Outputs ?? {}).length === 0"
						className="bizprocdesigner-template-block-visual__muted">
						{{ getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_OUTPUTS_EMPTY') }}
					</Text2Xs>
					<TextSm v-for="(output, id) in definition.contract.Outputs" :key="id">{{ output.Name }}</TextSm>
				</section>
				<section class="bizprocdesigner-template-block-settings__card">
					<div class="bizprocdesigner-template-block-settings__section-heading">
						<BIcon :name="Outline.LINK" :size="20" color="var(--ui-color-base-2)" aria-hidden="true"/>
						<TextLg accent tag="h3" className="bizprocdesigner-template-block-settings__section-title">
							{{ getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_USAGES') }} · {{ usageCountText }}
						</TextLg>
					</div>
					<div v-for="(usage, index) in usages" :key="usage.id"
						class="bizprocdesigner-template-block-settings__row">
						<TextSm>{{ usage.activity.Properties.Title }}</TextSm>
						<TextXs v-if="usage.id === block.id" className="bizprocdesigner-template-block-settings__current">
							{{ getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CURRENT_USAGE') }}
						</TextXs>
						<div v-else @pointerdown.stop @mousedown.stop @click.stop @keydown.stop @keyup.stop>
							<label :for="usageButtonId(usage.id)"
								class="bizprocdesigner-template-block-settings__usage-label">
								<TextSm>
									{{ getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_SHOW_USAGE_ARIA', {
										'#TITLE#': usage.activity.Properties.Title, '#NUMBER#': index + 1,
									}) }}
								</TextSm>
							</label>
							<UiButton :key="usageButtonId(usage.id)" :id="usageButtonId(usage.id)" type="button"
								:text="getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_SHOW_USAGE')"
								:style="AirButtonStyle.OUTLINE" :size="ButtonSize.EXTRA_SMALL"
								:dataset="{ testid: 'bizprocdesigner-template-block-show-usage-' + usage.id }"
								@click="showUsage(usage.id, definition.id, block.id)"/>
						</div>
					</div>
				</section>
			</div>
			<div class="bizprocdesigner-template-block-settings__footer">
				<UiButton v-if="!isReadonly" :text="getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_SAVE')"
					:size="ButtonSize.SMALL"
					:dataset="{ testid: 'bizprocdesigner-template-block-usage-save' }" @click="save"/>
				<UiButton :text="getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_DISCARD')"
					:style="AirButtonStyle.PLAIN" :size="ButtonSize.SMALL" @click="$emit('close')"/>
			</div>
		</div>
	`,
});
