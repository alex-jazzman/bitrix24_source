import { Runtime, Text } from 'main.core';
import { UI } from 'ui.notification';
import { useHistory } from 'bizprocdesigner.block-diagram';
import { nextTick, ref } from 'ui.vue3';

// eslint-disable-next-line @bitrix24/bitrix24-rules/need-alias
import { FeatureCode } from 'bizprocdesigner.feature';

import { diagramStore } from '../../../entities/blocks';
import { templateBlocksApi } from '../../../entities/template-blocks/api.ts';
import { useFeature, useLoc } from '../../../shared/composables';
import { getTemplateBlockEditSnapshot, notifyTemplateBlockChanged } from './use-collapse-selection.ts';

export function useExpandUsage()
{
	const diagram = diagramStore();
	const history = useHistory();
	const { getMessage } = useLoc();
	const { isFeatureAvailable } = useFeature();
	const pending = ref(false);
	const canExpand = () => !diagram.isWriteLocked && !pending.value
		&& isFeatureAvailable(FeatureCode.templateBlocks);

	async function expand(usageId)
	{
		if (!canExpand())
		{
			return false;
		}

		const snapshot = getTemplateBlockEditSnapshot(diagram);
		pending.value = true;
		try
		{
			const result = await templateBlocksApi.prepareExpand(Runtime.clone({
				templateId: diagram.templateId,
				documentTypeSigned: diagram.documentTypeSigned,
				blocks: diagram.blocks,
				connections: diagram.connections,
				templateBlocks: diagram.diagramData.templateBlocks,
				usageId,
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
			});
			diagram.markRebuiltGraphTimestamps(previousBlocks, previousConnections);
			await nextTick();
			await history.makeSnapshot();
			diagram.scheduleDraftSave();

			return true;
		}
		catch
		{
			UI.Notification.Center.notify({
				content: Text.encode(getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_EXPAND_FAILED') ?? ''),
			});

			return false;
		}
		finally
		{
			pending.value = false;
		}
	}

	return { expand, canExpand, pending };
}
