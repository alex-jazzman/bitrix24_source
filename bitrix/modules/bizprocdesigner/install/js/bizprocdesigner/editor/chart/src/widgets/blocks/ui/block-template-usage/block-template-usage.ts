import { MoveableBlock, PORT_POSITION } from 'bizprocdesigner.block-diagram';
import { provide } from 'ui.vue3';
import { TextLg, Text2Xs, Text3Xs } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { IconButton } from '../../../../shared/ui';

// eslint-disable-next-line @bitrix24/bitrix24-rules/need-alias
import { FeatureCode } from 'bizprocdesigner.feature';

import { BlockContainer, BlockContent, PortsGrid, PortInout, diagramStore } from '../../../../entities/blocks';
import { useTemplateBlocksStore } from '../../../../entities/template-blocks/stores/template-blocks.ts';
import { projectUsageInputs } from '../../../../entities/template-blocks/lib/input-rules.ts';
import { missingRequiredInputs } from '../../../../entities/template-blocks/lib/usage-sync.ts';
import { useDiagramA11yStore } from '../../../../features/diagram-a11y';
import { NODE_CARD_DUPLICATE_TEXT_HIDDEN, PORT_TYPES } from '../../../../shared/constants';
import { getCanvasFocusReturn } from '../../../../shared/utils/canvas-action-focus';
import { useFeature, useLoc } from '../../../../shared/composables';
import { UpdatePublishedStatusLabel } from '../../../../features/blocks';
import { useExpandUsage } from '../../../../features/template-blocks/index.ts';
import { BlockMediator, getContextMenuItemHtml } from '../../lib';
import { BlockLayoutWidget } from '../block-layout/block-layout';
import { formatTemplateBlockCount, templateBlockCountMessage } from '../../../../shared/utils/template-block-count.ts';
import '../../../../shared/styles/template-block-visual.css';
import './block-template-usage.css';

// @vue/component
export const BlockTemplateUsage = {
	name: 'BlockTemplateUsage',
	components: {
		MoveableBlock,
		BlockContainer,
		BlockContent,
		BlockLayoutWidget,
		UpdatePublishedStatusLabel,
		PortsGrid,
		PortInout,
		TextLg,
		Text2Xs,
		Text3Xs,
		BIcon,
		IconButton,
	},
	props: {
		block: {
			type: Object,
			required: true,
		},
	},
	setup()
	{
		// The card has no accessible name of a node yet, so its publish labels repeat nothing and stay readable.
		provide(NODE_CARD_DUPLICATE_TEXT_HIDDEN, false);
		const { getMessage } = useLoc();
		const { expand, canExpand } = useExpandUsage();
		const { isFeatureAvailable } = useFeature();

		return {
			getMessage,
			diagram: diagramStore(),
			diagramA11y: useDiagramA11yStore(),
			isFeatureAvailable,
			FeatureCode,
			expand,
			canExpand,
			definitions: useTemplateBlocksStore(),
			blockMediator: new BlockMediator(),
			portTypes: PORT_TYPES,
			portPosition: PORT_POSITION,
			Outline,
		};
	},
	computed: {
		definition()
		{
			return this.definitions.getDefinition(this.block.activity?.Properties?.DefinitionId);
		},
		hasMissingInputs()
		{
			return this.definition !== null
				&& missingRequiredInputs(this.block, this.definition, this.diagram.connections).length > 0;
		},
		usageCount()
		{
			return this.definition ? this.definitions.usageCount(this.definition.id, this.diagram.blocks) : 0;
		},
		formattedUsageCount()
		{
			return formatTemplateBlockCount(this.usageCount);
		},
		nodeCountText()
		{
			return templateBlockCountMessage(
				this.getMessage,
				'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_NODE_COUNT',

				this.definition?.blocks.length ?? 0,
			);
		},
		inputSummary()
		{
			const missing = this.definition
				? missingRequiredInputs(this.block, this.definition, this.diagram.connections).length : 0;

			return missing > 0 ? templateBlockCountMessage(
				this.getMessage,
				'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_MISSING_COUNT',

				missing,
			)
				: this.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_DATA_COUNT', {
					'#INPUTS#': formatTemplateBlockCount(this.definition ? projectUsageInputs(this.block, this.definition, this.diagram.connections).length : 0),
					'#OUTPUTS#': formatTemplateBlockCount(Object.keys(this.definition?.contract.Outputs ?? {}).length),
				});
		},
		title()
		{
			return this.block.activity?.Properties?.Title ?? this.definition?.title ?? this.block.node?.title;
		},
		contextMenuItems()
		{
			const items = this.blockMediator.getCommonBlockMenuOptions(this.block).map((item) => {
				return item.id === 'showSettings' && this.isFeatureAvailable(this.FeatureCode.templateBlocks)
					? {
						...item,
						text: this.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_OPEN'),
						onclick: this.openBlock,
					}
					: item;
			});
			if (this.canExpand())
			{
				items.push({
					id: 'expand-template-block',
					html: getContextMenuItemHtml(
						this.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_EXPAND'),
					),
					dataset: { testid: 'bizprocdesigner-usage-menu-expand-template-block' },
					onclick: async () => {
						const focusReturn = getCanvasFocusReturn();
						const expanded = await this.expand(this.block.id);
						focusReturn?.complete({ removed: expanded });
					},
				});
			}

			return items;
		},
	},
	unmounted()
	{
		this.blockMediator.destroy();
	},
	methods: {
		openBlock()
		{
			if (this.definition && this.isFeatureAvailable(this.FeatureCode.templateBlocks))
			{
				this.diagram.enterTemplateBlockScope(this.definition.id, this.block.id);
				getCanvasFocusReturn()?.complete({ removed: true });
			}
		},
		handleMouseUp(event)
		{
			this.blockMediator.handleMouseUp(event, this.block, {
				showSettings: true,
			});
		},
	},
	template: `
		<MoveableBlock
			:block="block"
			v-bind="diagramA11y.nodeAttrs(block.id)"
			:aria-label="title || getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_LABEL')"
		>
			<template #default="{ isHighlighted, isDragged, isDisabled, isMakeNewConnection }">
				<BlockContainer
					class="bizprocdesigner-template-block-card bizprocdesigner-template-block-visual"
					:block="block"
					:width="block.dimensions?.width ?? 260"
					:borderColor="hasMissingInputs ? 'var(--ui-color-accent-main-alert)' : null"
					:highlighted="isHighlighted && !isDragged"
					:disabled="isDisabled"
					:hoverable="!isMakeNewConnection"
					:contextMenuItems="contextMenuItems"
					@mouseup="handleMouseUp"
					@dblclick.stop="openBlock"
					@mousedown="blockMediator.handleMouseDown($event)"
				>
					<template #default="{ isBlockActivated }">
						<BlockLayoutWidget
							:block="block"
							:moreMenuItems="contextMenuItems"
							:dragged="isDragged"
							:disabled="isDisabled"
							:hoverable="!isMakeNewConnection"
						>
							<template #status>
								<UpdatePublishedStatusLabel :block="block"/>
							</template>
							<template #header>
								<div class="bizprocdesigner-template-block-card__header">
									<div class="bizprocdesigner-template-block-card__icon">
										<BIcon :name="Outline.BOX" :size="24"
											color="var(--bizprocdesigner-template-block-accent)" aria-hidden="true"/>
									</div>
									<div class="bizprocdesigner-template-block-card__titles">
										<TextLg accent wrap="truncate" :title="title">{{ title }}</TextLg>
										<div data-testid="bizprocdesigner-template-block-card-summary"
											class="bizprocdesigner-template-block-card__summary">
											<Text2Xs className="bizprocdesigner-template-block-visual__muted">
												{{ getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_LABEL') }}
												· {{ nodeCountText }}</Text2Xs>
											<Text3Xs v-if="usageCount > 1"
												className="bizprocdesigner-template-block-card__uses"
												data-testid="bizprocdesigner-template-block-card-uses">×{{ formattedUsageCount }}</Text3Xs>
										</div>
									</div>
									<span class="bizprocdesigner-template-block-card__open"
										@mousedown.stop @mouseup.stop @dblclick.stop @click.stop>
									<IconButton :iconName="Outline.ARROW_RIGHT_S" :size="20" type="button"
										color="var(--bizprocdesigner-template-block-accent)"
										:disabled="!definition"
										:aria-label="getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_OPEN')"
										:title="getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_OPEN')"
										:data-testid="'bizprocdesigner-template-block-card-open-' + block.id"
										@click="openBlock"/>
									</span>
								</div>
							</template>
							<BlockContent :deactivated="!isBlockActivated">
								<PortsGrid :block="block" :leftTypes="portTypes.input" :rightTypes="portTypes.output">
									<template #portLeft="{ port, index }">
										<PortInout :block="block" :port="port" :index="index"
											:disabled="isDisabled" :position="portPosition.LEFT"/>
									</template>
									<template #portRight="{ port, index }">
										<PortInout :block="block" :port="port" :index="index"
											:disabled="isDisabled" :position="portPosition.RIGHT"/>
									</template>
								</PortsGrid>
								<div class="bizprocdesigner-template-block-card__data" :class="{ '--warning': hasMissingInputs }"
									:title="inputSummary" data-testid="bizprocdesigner-template-block-card-inputs">
									<BIcon :name="hasMissingInputs ? Outline.ALERT : Outline.ARROW_RIGHT_S" :size="14"
										:color="hasMissingInputs ? 'var(--ui-color-accent-soft-element-orange)' :
											'var(--bizprocdesigner-template-block-accent)'" aria-hidden="true"/>
									<Text2Xs className="bizprocdesigner-template-block-card__data-text">
										{{ inputSummary }}</Text2Xs>
								</div>
							</BlockContent>
						</BlockLayoutWidget>
					</template>
				</BlockContainer>
			</template>
		</MoveableBlock>
	`,
};
