import { diagramStore } from '../../entities/blocks/stores/diagram';

export function prepareEdit(definitionId, change)
{
	return diagramStore().prepareTemplateBlockEdit(definitionId, change);
}

export function applyEdit(candidate)
{
	return diagramStore().applyTemplateBlockEdit(candidate);
}

export function saveEditSnapshot(snapshot)
{
	return diagramStore().saveDraftWithStatus(snapshot);
}
