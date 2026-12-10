import { Runtime, Text } from 'main.core';
import { UI } from 'ui.notification';
import { useHistory, useHighlightedBlocks } from 'bizprocdesigner.block-diagram';
import { nextTick, ref } from 'ui.vue3';
import { Icon, Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';

// eslint-disable-next-line @bitrix24/bitrix24-rules/need-alias
import { FeatureCode } from 'bizprocdesigner.feature';

import { diagramStore } from '../../../entities/blocks';
import { templateBlocksApi } from '../../../entities/template-blocks/api.ts';
import { useTemplateBlocksStore } from '../../../entities/template-blocks/stores/template-blocks.ts';
import { useFeature, useLoc } from '../../../shared/composables';
import { formatTemplateBlockCount } from '../../../shared/utils/template-block-count.ts';
import '../../../shared/styles/template-block-visual.css';
import '../ui/collapse-feedback/collapse-feedback.css';

export const COLLAPSE_REASON_KEYS = Object.freeze({
	Empty: 'EMPTY',
	Hole: 'HOLE',
	Trigger: 'TRIGGER',
	NestedBlock: 'NESTED_BLOCK',
	Merge: 'MERGE',
	Pool: 'POOL',
	Frame: 'FRAME',
	State: 'STATE',
	NameTooLong: 'NAME_TOO_LONG',
	DataView: 'DATA_VIEW',
	AuxAcrossBoundary: 'AUX_ACROSS_BOUNDARY',
	ForkToDifferentExits: 'FORK_TO_DIFFERENT_EXITS',
	UnresolvedReference: 'UNRESOLVED_REFERENCE',
});

export function getTemplateBlockEditSnapshot(diagram)
{
	return JSON.stringify({
		templateId: diagram.templateId,
		draftId: diagram.draftId,
		documentTypeSigned: diagram.documentTypeSigned,
		template: diagram.template,
		scope: diagram.templateBlockScope,
		graphRevision: diagram.graphRevision,
		blocks: diagram.blocks,
		connections: diagram.connections,
		templateBlocks: diagram.diagramData.templateBlocks,
	});
}

export function notifyTemplateBlockChanged(getMessage)
{
	UI.Notification.Center.notify({
		content: Text.encode(getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CHANGED') ?? ''),
	});
}

function notifyCollapseSuccess(result, definitions, diagram, getMessage, isFeatureAvailable)
{
	const definition = definitions.getDefinition(result.definition.id);
	const templateId = diagram.templateId;
	const icon = new Icon({
		icon: Outline.BOX,
		size: 20,
		color: 'var(--bizprocdesigner-template-block-accent)',
	}).render();
	const summary = getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_COLLAPSE_SUCCESS', {
		'#NAME#': '#NAME#',
		'#NODES#': '#NODES#',
		'#CONTROL_INPUTS#': formatTemplateBlockCount(definition.contract.ControlInputs.length),
		'#CONTROL_OUTPUTS#': formatTemplateBlockCount(definition.contract.ControlOutputs.length),
		'#INPUTS#': formatTemplateBlockCount(Object.keys(definition.contract.Inputs).length),
		'#OUTPUTS#': formatTemplateBlockCount(Object.keys(definition.contract.Outputs).length),
	}) ?? '';
	UI.Notification.Center.notify({
		content: '<span class="bizprocdesigner-template-block-collapse-feedback'
			+ ' bizprocdesigner-template-block-visual">'
			+ `<span aria-hidden="true">${icon.outerHTML}</span>`
			+ `<span class="bizprocdesigner-template-block-collapse-feedback__summary">${
				Text.encode(summary)
				.replace('#NODES#', () => '<strong class="bizprocdesigner-template-block-collapse-feedback__count">'
					+ `${Text.encode(formatTemplateBlockCount(definition.blocks.length))}</strong>`)
				.replace('#NAME#', () => '<strong class="bizprocdesigner-template-block-collapse-feedback__title">'
					+ `${Text.encode(definition.title)}</strong>`)
				.replaceAll(' → ', '\u00A0→\u00A0')
			}</span></span>`,
		testId: 'bizprocdesigner-template-block-collapse-success',
		actions: [{
			title: getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_OPEN'),
			testId: 'bizprocdesigner-template-block-collapse-open',
			events: {
				click: (event, balloon) => {
					balloon.close();
					const usage = diagram.blocks.find(({ id, activity }) => id === result.usage.id
						&& activity?.Properties?.DefinitionId === result.definition.id);
					if (diagram.templateId === templateId && !diagram.isWriteLocked
						&& isFeatureAvailable(FeatureCode.templateBlocks)
						&& definitions.getDefinition(result.definition.id) && usage)
					{
						diagram.enterTemplateBlockScope(result.definition.id, usage.id);
					}
				},
			},
		}],
	});
}

export function useCollapseSelection()
{
	const diagram = diagramStore();
	const definitions = useTemplateBlocksStore();
	const history = useHistory();
	const highlighted = useHighlightedBlocks();
	const { getMessage } = useLoc();
	const { isFeatureAvailable } = useFeature();
	const pending = ref(false);
	const canCollapse = () => !diagram.isWriteLocked && !pending.value
		&& isFeatureAvailable(FeatureCode.templateBlocks);

	function nextTitle()
	{
		const titles = new Set(Object.values(definitions.definitions).map((definition) => definition.title));
		let number = 1;
		let title = null;
		do
		{
			title = getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_DEFAULT_TITLE', { '#NUMBER#': number });
			number++;
		}
		while (titles.has(title));

		return title;
	}

	async function collapse(selectedIds)
	{
		if (!canCollapse() || selectedIds.length === 0)
		{
			return false;
		}

		const snapshot = getTemplateBlockEditSnapshot(diagram);
		pending.value = true;
		try
		{
			const result = await templateBlocksApi.prepareCollapse(Runtime.clone({
				templateId: diagram.templateId,
				documentTypeSigned: diagram.documentTypeSigned,
				blocks: diagram.blocks,
				connections: diagram.connections,
				templateBlocks: definitions.definitions,
				selectedIds,
				title: nextTitle(),
			}));
			if (diagram.isWriteLocked)
			{
				return false;
			}

			if (getTemplateBlockEditSnapshot(diagram) !== snapshot)
			{
				notifyTemplateBlockChanged(getMessage);

				return false;
			}

			const { blocks: previousBlocks, connections: previousConnections, diagramData } = diagram;
			diagram.setDiagramData({
				...diagramData,
				blocks: Runtime.clone(result.blocks),
				connections: Runtime.clone(result.connections),
				templateBlocks: { ...definitions.definitions, [result.definition.id]: result.definition },
			});
			diagram.markRebuiltGraphTimestamps(previousBlocks, previousConnections);
			highlighted.replace([result.usage.id]);
			await nextTick();
			await history.makeSnapshot();
			diagram.scheduleDraftSave();
			notifyCollapseSuccess(result, definitions, diagram, getMessage, isFeatureAvailable);

			return true;
		}
		catch (error)
		{
			const reason = error.errors?.[0];
			const key = COLLAPSE_REASON_KEYS[reason?.code];
			UI.Notification.Center.notify({
				content: Text.encode(getMessage(key
					? `BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_COLLAPSE_${key}`
					: 'BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_COLLAPSE_FAILED') ?? ''),
			});
			if (Array.isArray(reason?.customData?.blockIds))
			{
				highlighted.replace(reason.customData.blockIds);
			}

			return false;
		}
		finally
		{
			pending.value = false;
		}
	}

	return { collapse, canCollapse, pending };
}
