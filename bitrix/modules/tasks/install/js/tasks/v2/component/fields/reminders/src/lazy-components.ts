import { Runtime } from 'main.core';
import { defineAsyncComponent, type Component } from 'ui.vue3';

import { type ReminderMutationScope } from 'tasks.v2.provider.service.reminders-service';

import { type ScopeDialogOptions } from './scope-dialog-options';

type ReminderEditorExtension = {
	ReminderSheet: Component,
	showScopeDialog: (options: ScopeDialogOptions) => Promise<ReminderMutationScope | null>,
};

type ReminderListExtension = {
	RemindersSheet: Component,
};

const editorExtensionName = 'tasks.v2.component.fields.reminders.editor';
const listExtensionName = 'tasks.v2.component.fields.reminders.list';

export function loadReminderEditorExtension(): Promise<ReminderEditorExtension>
{
	return Runtime.loadExtension(editorExtensionName) as unknown as Promise<ReminderEditorExtension>;
}

export function loadReminderListExtension(): Promise<ReminderListExtension>
{
	return Runtime.loadExtension(listExtensionName) as unknown as Promise<ReminderListExtension>;
}

export const AsyncReminderSheet: Component = defineAsyncComponent(async (): Promise<Component> => {
	const { ReminderSheet } = await loadReminderEditorExtension();

	return ReminderSheet;
});

export const AsyncRemindersSheet: Component = defineAsyncComponent(async (): Promise<Component> => {
	const { RemindersSheet } = await loadReminderListExtension();

	return RemindersSheet;
});

export async function showLazyScopeDialog(
	options: ScopeDialogOptions,
): Promise<ReminderMutationScope | null>
{
	const { showScopeDialog } = await loadReminderEditorExtension();

	return showScopeDialog(options);
}
