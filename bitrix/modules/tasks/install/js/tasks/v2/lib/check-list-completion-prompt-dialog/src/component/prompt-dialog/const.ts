import { type CompletionVariant } from 'tasks.v2.lib.check-list-completion-prompt';

// The runner loads the dialog lazily, so the dialog takes only types from it: the values mirror its CompletionVariants
export const Variant: Readonly<{ Checklist: CompletionVariant, AsIs: CompletionVariant }> = Object.freeze({
	Checklist: 'checklist',
	AsIs: 'asIs',
});

export const TestId = Object.freeze({
	DialogRoot: 'tasks-checklist-on-complete-dialog',
	Title: 'tasks-checklist-on-complete-title',
	TitleLink: 'tasks-checklist-on-complete-title-link',
	Subtitle: 'tasks-checklist-on-complete-subtitle',
	List: 'tasks-checklist-on-complete-list',
	ScrollArea: 'tasks-checklist-on-complete-scroll-area',
	GroupPrefix: 'tasks-checklist-on-complete-group',
	ProgressPrefix: 'tasks-checklist-on-complete-progress',
	ProgressBarPrefix: 'tasks-checklist-on-complete-progress-bar',
	ItemPrefix: 'tasks-checklist-on-complete-item',
	CloseButton: 'tasks-checklist-on-complete-close-btn',
	MarkRemainingCheckbox: 'tasks-checklist-on-complete-mark-remaining-checkbox',
	CompleteButton: 'tasks-checklist-on-complete-complete-btn',
	ReturnButton: 'tasks-checklist-on-complete-return-btn',
	ErrorAlert: 'tasks-checklist-on-complete-error-alert',
} as const);
