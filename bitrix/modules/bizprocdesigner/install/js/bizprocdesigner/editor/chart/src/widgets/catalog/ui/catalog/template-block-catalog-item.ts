import { defineComponent, nextTick } from 'ui.vue3';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { TextSm, Text2Xs } from 'ui.system.typography.vue';
import { AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';

import { CatalogItem, getDragItemSlotName } from '../../../../entities/catalog';
import { diagramStore } from '../../../../entities/blocks';
import { useTemplateBlocksStore } from '../../../../entities/template-blocks/stores/template-blocks.ts';
import { useLoc } from '../../../../shared/composables';
import { IconButton, MenuButton } from '../../../../shared/ui';
import { formatTemplateBlockCount, templateBlockCountMessage } from '../../../../shared/utils/template-block-count.ts';
import '../../../../shared/styles/template-block-visual.css';
import './template-block-catalog.css';

export const TemplateBlockCatalogItem = defineComponent({
	name: 'TemplateBlockCatalogItem',
	components: { CatalogItem, BIcon, TextSm, Text2Xs, IconButton, MenuButton },
	props: {
		item: { type: Object, required: true },
		active: { type: Boolean, default: false },
		dragDisabled: { type: Boolean, default: false },
		canEdit: { type: Boolean, default: false },
	},
	emits: ['rename', 'delete', 'addNode'],
	setup()
	{
		return {
			diagram: diagramStore(),
			definitions: useTemplateBlocksStore(),
			getMessage: useLoc().getMessage,
			Outline,
			AirButtonStyle,
			ButtonSize,
			getDragItemSlotName,
		};
	},
	data: () => ({ editing: false }),
	computed: {
		menuOptions()
		{
			const id = this.item.properties.DefinitionId;

			return {
				items: [
					{
						title: this.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_RENAME'),
						dataset: { testid: `bizprocdesigner-template-block-start-rename-${id}` },
						onClick: () => this.startRename(),
					},
					{
						title: this.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_DELETE'),
						dataset: { testid: `bizprocdesigner-template-block-delete-${id}` },
						onClick: () => this.$emit('delete', this.item),
					},
				],
			};
		},
		definition()
		{
			return this.definitions.getDefinition(this.item.properties.DefinitionId);
		},
		usageCountText()
		{
			return templateBlockCountMessage(
				this.getMessage,
				'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_USE_COUNT',

				this.definitions.usageCount(this.item.properties.DefinitionId, this.diagram.blocks),
			);
		},
		controlCountText()
		{
			return this.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTROL_COUNT', {
				'#INPUTS#': formatTemplateBlockCount(this.definition?.contract.ControlInputs?.length ?? 0),
				'#OUTPUTS#': formatTemplateBlockCount(this.definition?.contract.ControlOutputs?.length ?? 0),
			});
		},
		nodeCountText()
		{
			return templateBlockCountMessage(
				this.getMessage,
				'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_NODE_COUNT',

				this.definition?.blocks.length ?? 0,
			);
		},
		dataCountText()
		{
			return this.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_DATA_COUNT', {
				'#INPUTS#': formatTemplateBlockCount(Object.keys(this.definition?.contract.Inputs ?? {}).length),
				'#OUTPUTS#': formatTemplateBlockCount(Object.keys(this.definition?.contract.Outputs ?? {}).length),
			});
		},
	},
	methods: {
		open()
		{
			const usage = this.diagram.blocks.find(
				(block) => block.activity?.Properties?.DefinitionId === this.definition?.id,
			);
			if (this.definition)
			{
				this.diagram.enterTemplateBlockScope(this.definition.id, usage?.id ?? null);
			}
		},
		async startRename()
		{
			this.editing = true;
			await nextTick();
			this.$refs.title?.focus();
		},
	},
	template: `
		<article class="bizprocdesigner-template-block-catalog-item bizprocdesigner-template-block-visual"
			:class="{ '--current': diagram.templateBlockScope?.definitionId === item.properties.DefinitionId }">
			<CatalogItem :item="item" :active="active" :dragDisabled="dragDisabled"
				class="bizprocdesigner-template-block-catalog-item__drag"
				@keydown.enter.stop.prevent="$emit('addNode', item)">
				<template #[getDragItemSlotName(item.type)]="{ item }">
					<slot :name="getDragItemSlotName(item.type)" :item="item"/>
				</template>
			</CatalogItem>
			<div class="bizprocdesigner-template-block-catalog-item__content">
				<div class="bizprocdesigner-template-block-catalog-item__icon">
					<BIcon :name="Outline.BOX" :size="22" color="var(--bizprocdesigner-template-block-accent)"/>
				</div>
				<div class="bizprocdesigner-template-block-catalog-item__text">
					<TextSm accent wrap="truncate" :title="item.title">{{ item.title }}</TextSm>
					<Text2Xs className="bizprocdesigner-template-block-visual__muted">
						{{ nodeCountText }} · {{ controlCountText }}
					</Text2Xs>
					<Text2Xs className="bizprocdesigner-template-block-visual__muted">
						{{ dataCountText }} · {{ usageCountText }}
					</Text2Xs>
				</div>
			</div>
			<Text2Xs v-if="item.description" tag="div"
				className="bizprocdesigner-template-block-catalog-item__description"
				:data-testid="'bizprocdesigner-template-block-catalog-description-' + item.properties.DefinitionId"
				v-text="item.description"/>
			<div class="bizprocdesigner-template-block-catalog-item__actions" @mousedown.stop @mouseup.stop @click.stop>
				<IconButton :iconName="Outline.ARROW_RIGHT_S" :size="20" type="button"
					color="var(--bizprocdesigner-template-block-accent)"
					:aria-label="getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_OPEN')"
					:title="getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_OPEN')"
					:data-testid="'bizprocdesigner-template-block-catalog-open-' + item.properties.DefinitionId"
					@click="open"/>
				<MenuButton v-if="canEdit" :icon="Outline.MORE_M" :options="menuOptions"
					:buttonStyle="AirButtonStyle.PLAIN" :size="ButtonSize.EXTRA_SMALL"
					:ariaLabel="getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_ACTIONS')"
					:dataset="{ testid: 'bizprocdesigner-template-block-catalog-actions-' + item.properties.DefinitionId }"/>
			</div>
			<div v-if="editing" class="bizprocdesigner-template-block-catalog-item__rename">
				<input ref="title" :value="item.title" class="ui-ctl-element" :disabled="!canEdit"
					:aria-label="getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_TITLE')"
					:data-testid="'bizprocdesigner-template-block-rename-' + item.properties.DefinitionId"
					@change="$emit('rename', item, $event.target.value); editing = false" @keydown.esc="editing = false"/>
			</div>
		</article>
	`,
});
