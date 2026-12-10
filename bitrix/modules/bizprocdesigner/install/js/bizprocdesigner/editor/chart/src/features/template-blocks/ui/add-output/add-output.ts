import { nextTick, defineComponent } from 'ui.vue3';
import { UI } from 'ui.notification';
import { useHistory } from 'bizprocdesigner.block-diagram';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
// eslint-disable-next-line @bitrix24/bitrix24-rules/need-alias
import { Feature, FeatureCode } from 'bizprocdesigner.feature';

import { diagramStore } from '../../../../entities/blocks';
import { useTemplateBlocksStore } from '../../../../entities/template-blocks/stores/template-blocks.ts';
import { useLoc } from '../../../../shared/composables';
import { reserveContractOutputId } from '../../declare-input.ts';
import '../../../../shared/styles/template-block-visual.css';
import './add-output.css';

// @vue/component
export const AddOutput = defineComponent({
	name: 'TemplateBlockAddOutput',
	components: { UiButton, BIcon },
	props: {
		definitionId: { type: String, required: true },
		innerName: { type: String, required: true },
		returnProperty: { type: Object, required: true },
		isContextCurrent: { type: Function, default: () => true },
	},
	setup()
	{
		return {
			diagram: diagramStore(),
			definitions: useTemplateBlocksStore(),
			history: useHistory(),
			getMessage: useLoc().getMessage,
			AirButtonStyle,
			ButtonSize,
			Outline,
		};
	},
	data: () => ({ isReserving: false }),
	computed: {
		exportedOutput()
		{
			const source = `{=${this.innerName}:${this.returnProperty.Id}}`;

			return Object.values(this.definitions.getDefinition(this.definitionId)?.contract.Outputs ?? {})
				.find((output) => output.Source === source);
		},
		buttonText()
		{
			return this.exportedOutput
				? this.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_OUTPUT_EXPORTED', {
					'#NAME#': this.exportedOutput.Name,
				})
				: this.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_ADD_OUTPUT');
		},
		isAvailable()
		{
			return Feature.instance().isAvailable(FeatureCode.templateBlocks)
				&& this.isContextCurrent()
				&& !this.diagram.isWriteLocked
				&& this.diagram.templateBlockScope?.definitionId === this.definitionId;
		},
	},
	methods: {
		async addOutput()
		{
			const definitionId = this.definitionId;
			const source = this.definitions.getDefinition(definitionId)?.blocks
				.find(({ activity }) => activity?.Name === this.innerName);
			const identity = this.diagram.captureNodeIdentity(definitionId, source?.id, source);
			const isCurrent = () => this.isContextCurrent() && this.diagram.resolveOriginalNode(identity) !== null;
			if (!this.isAvailable || !isCurrent() || this.exportedOutput || this.isReserving)
			{
				return;
			}

			// A saved template accepts only an output identity its registry issued: max+1 may be retired.
			let reservedId = null;
			if (this.diagram.templateId > 0)
			{
				this.isReserving = true;
				try
				{
					reservedId = await reserveContractOutputId(definitionId, isCurrent);
				}
				catch
				{
					UI.Notification.Center.notify({
						content: this.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_SAVE_ERROR'),
						autoHideDelay: 4000,
					});
				}
				finally
				{
					this.isReserving = false;
				}

				if (!reservedId)
				{
					return;
				}
			}

			if (!this.isAvailable || !isCurrent() || this.exportedOutput
				|| !this.definitions.addOutput(definitionId, this.innerName, this.returnProperty, reservedId))
			{
				return;
			}

			this.definitions.syncUsages(this.definitionId, this.diagram.blocks);
			for (const usage of this.diagram.blocks)
			{
				if (usage.activity?.Properties?.DefinitionId === this.definitionId)
				{
					this.diagram.setBlockCurrentTimestamp(usage);
				}
			}
			await nextTick();
			if (!isCurrent())
			{
				return;
			}
			await this.history.makeSnapshot();
			if (isCurrent())
			{
				this.diagram.scheduleDraftSave();
			}
		},
	},
	template: `
		<span v-if="isAvailable" :class="{ '--exported': exportedOutput }" :title="buttonText"
			class="bizprocdesigner-template-block-add-output bizprocdesigner-template-block-visual">
			<BIcon :name="Outline.BOX" :size="16"
				color="var(--bizprocdesigner-template-block-accent)" aria-hidden="true"/>
			<UiButton
				:text="buttonText"
				:style="AirButtonStyle.PLAIN"
				:size="ButtonSize.SMALL"
				:disabled="Boolean(exportedOutput) || isReserving"
				:dataset="{ testid: 'bizprocdesigner-template-block-add-output' }"
				@click="addOutput"
			/>
		</span>
	`,
});
