import { Runtime } from 'main.core';

/**
 * Extensions the checklist needs on an action rather than on render: they stay out of the required graph of the field
 * and are fetched on the first call, which is when the user has already earned them. Repeated calls cost nothing:
 * Runtime keeps one promise per extension name.
 */
export function loadMessageBox(): Promise<Object>
{
	return Runtime.loadExtension('ui.dialogs.messagebox');
}

export function loadAutoLaunch(): Promise<Object>
{
	return Runtime.loadExtension('ui.auto-launch');
}

export function loadCheckListEditor(): Promise<{ CheckListEditorAdapter: Function }>
{
	return Runtime.loadExtension('tasks.v2.component.fields.check-list.editor');
}
