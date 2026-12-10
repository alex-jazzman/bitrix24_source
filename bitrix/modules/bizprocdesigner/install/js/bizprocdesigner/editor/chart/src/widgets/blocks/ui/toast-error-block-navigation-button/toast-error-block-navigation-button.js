import { Type } from 'main.core';
import { Outline } from 'ui.icon-set.api.core';
import { BIcon } from 'ui.icon-set.api.vue';
import { mapState } from 'ui.vue3.pinia';

import { useCanvas, useHighlightedBlocks, type UseCanvas, type UseHighlightedBlocks } from 'bizprocdesigner.block-diagram';

import { useLoc, type UseLoc } from '../../../../shared/composables';

import { diagramStore as useDiagramStore } from '../../../../entities/blocks';

import { useTemplateBlocksStore } from '../../../../entities/template-blocks/stores/template-blocks.ts';
import { BlockMediator } from '../../lib/block-mediator';
import { useContractWindowStore } from '../../../../features/template-blocks/model/contract-window-store.ts';
import { publicationIssueTarget } from '../../../../features/template-blocks/lib/contract-issues.ts';
import { focusUsageInput } from '../../../../features/template-blocks/ui/usage-settings/usage-settings.ts';

import './style.css';

type ToastErrorBlockNavigationButtonSetup = {
	goToBlockById: UseCanvas['goToBlockById'],
	highlightedBlocks: UseHighlightedBlocks,
	getMessage: UseLoc['getMessage'],
	blockMediator: BlockMediator,
}

// @vue/component
export const ToastErrorBlockNavigationButton = {
	name: 'ToastErrorBlockNavigationButton',
	components: {
		BIcon,
	},
	setup(): ToastErrorBlockNavigationButtonSetup
	{
		const highlightedBlocks = useHighlightedBlocks();
		const { goToBlockById } = useCanvas();
		const { getMessage } = useLoc();

		return {
			blockMediator: new BlockMediator(),
			goToBlockById,
			highlightedBlocks,
			getMessage,
		};
	},
	data(): { currentIdx: number }
	{
		return {
			currentIdx: 0,
		};
	},
	computed: {
		...mapState(useDiagramStore, ['blockCurrentPublishErrors']),
		blockId(): string | null
		{
			return Object.keys(this.blockCurrentPublishErrors)[this.currentIdx] ?? null;
		},
		contractErrorTitle(): string
		{
			const issue = this.blockCurrentPublishErrors[this.blockId];
			if (!issue || Type.isStringFilled(issue.activityName))
			{
				return '';
			}

			const definition = useTemplateBlocksStore().getDefinition(issue.definitionId);

			return definition?.title || definition?.id || '';
		},
		hasPublishErrors(): boolean
		{
			return this.errorBlocksCount > 0;
		},
		errorBlocksCount(): number
		{
			return Object.keys(this.blockCurrentPublishErrors).length;
		},
		currentStateTitle(): string
		{
			return `${this.currentIdx + 1} / ${this.errorBlocksCount}`;
		},
		isPrevAvailable(): boolean
		{
			return this.currentIdx > 0;
		},
		isNextAvailable(): boolean
		{
			return this.currentIdx + 1 < this.errorBlocksCount;
		},
		Outline: (): typeof Outline => Outline,
	},
	watch: {
		currentIdx(newIdx: number): void
		{
			if (!this.blockId)
			{
				return;
			}

			this.tryGoToBlockById(this.blockId);
		},
		errorBlocksCount(count: number): void
		{
			this.currentIdx = Math.max(0, Math.min(count - 1, this.currentIdx));
		},
	},
	beforeUnmount()
	{
		this.blockMediator.destroy();
	},
	methods: {
		onPrev(): void
		{
			this.currentIdx = Math.max(this.currentIdx - 1, 0);
		},
		onNext(): void
		{
			this.currentIdx = Math.min(this.currentIdx + 1, Math.max(this.errorBlocksCount - 1, 0));
		},
		onCurrent(): void
		{
			this.tryGoToBlockById(this.blockId);
		},
		async tryGoToBlockById(blockId: string | null): Promise<void>
		{
			if (!blockId)
			{
				return;
			}

			const error = this.blockCurrentPublishErrors[blockId];
			const issue = (error?.errors ?? [error]).find((entry) => entry && publicationIssueTarget(entry));
			const target = issue ? publicationIssueTarget(issue) : null;
			const diagram = useDiagramStore();
			const usageId = issue?.usageId ?? issue?.activityName ?? blockId;
			const usage = diagram.blocks.find((block) => block.id === usageId
				&& block.activity?.Type === 'NodeSubWorkflowActivity');
			if (target?.kind === 'contract')
			{
				const definitionId = issue.definitionId ?? issue.templateBlockId ?? usage?.activity.Properties.DefinitionId;
				if (definitionId)
				{
					useContractWindowStore().open({
						definitionId,
						usageId: usage?.id,
						selection: target.target,
						focusTarget: target.target,
					});
				}

				return;
			}

			this.highlightedBlocks.clear();
			this.highlightedBlocks.add(blockId);
			this.goToBlockById(blockId);
			if (target?.kind === 'usage' && usage && await this.blockMediator.showNodeSettings(usage))
			{
				await focusUsageInput(usage.id, target.fieldId);
			}
		},
	},
	template: `
		<div v-if="hasPublishErrors"
			 class="editor-chart-toast-block-navigation-button"
			 data-testid="bizprocdesigner-editor-publication-error-navigation"
			 @click="onCurrent"
		>
			<div class="editor-chart-toast-block-navigation-button__title">
				{{ contractErrorTitle || $Bitrix.Loc.getMessage('BIZPROC_DESIGNER_TOAST_ERROR_BLOCK_NAVIGATION_BUTTON_TEXT') }}
			</div>

			<div class="editor-chart-toast-block-navigation-button__controls">
				<button 
					class="editor-chart-toast-block-navigation-button__controls__button"
					:class="{ '--disabled': !isPrevAvailable }"
				>
					<BIcon
						:name="Outline.CHEVRON_LEFT_L"
						:size="18"
						@click.stop="onPrev"
					/>
				</button>
				<div class="editor-chart-toast-block-navigation-button__controls__state-title">
					{{ currentStateTitle }}
				</div>
				<button 
					class="editor-chart-toast-block-navigation-button__controls__button"
					:class="{ '--disabled': !isNextAvailable }"
				>
					<BIcon
					   :name="Outline.CHEVRON_RIGHT_L"
					   :size="18"
					   @click.stop="onNext"
					/>
				</button>
			</div>
		</div>
	`,
};
