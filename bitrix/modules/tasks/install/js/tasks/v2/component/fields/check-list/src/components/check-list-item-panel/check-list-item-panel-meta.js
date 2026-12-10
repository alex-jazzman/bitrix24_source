import { Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

export const PanelSection = Object.freeze({
	Important: 'important',
	Attachments: 'attachments',
	Formatting: 'formatting',
	Movement: 'movement',
	Accomplice: 'accomplice',
	Auditor: 'auditor',
	LinkedTask: 'linkedTask',
	Forward: 'forward',
	Delete: 'delete',
	Cancel: 'cancel',
});

export const PanelAction = {
	Bold: 'bold',
	Italic: 'italic',
	Underline: 'underline',
	Strikethrough: 'strikethrough',
	Link: 'link',
	SetImportant: 'setImportant',
	AttachFile: 'attachFile',
	MoveRight: 'moveRight',
	MoveLeft: 'moveLeft',
	MoveItemUp: 'moveItemUp',
	MoveItemDown: 'moveItemDown',
	AssignAccomplice: 'assignAccomplice',
	AssignAuditor: 'assignAuditor',
	CreateTask: 'createTask',
	DeleteTask: 'deleteTask',
	Forward: 'forward',
	Delete: 'delete',
	Cancel: 'cancel',
};

export const PanelMeta = {
	defaultSections: [
		{
			name: PanelSection.Important,
			items: [
				{
					icon: Outline.FIRE,
					activeIcon: Outline.FIRE_SOLID,
					activeIconColor: 'var(--tasks-check-list-important-icon-color)',
					action: PanelAction.SetImportant,
					hint: 'TASKS_V2_CHECK_LIST_ITEM_IMPORTANT_HINT',
					className: '--important',
					hoverable: false,
				},
			],
		},
		{
			name: PanelSection.Attachments,
			items: [
				{
					icon: Outline.ATTACH,
					action: PanelAction.AttachFile,
					hint: 'TASKS_V2_CHECK_LIST_ITEM_ATTACH_HINT',
				},
			],
		},
		{
			name: PanelSection.Formatting,
			items: [
				{
					icon: Outline.BOLD,
					iconSize: 20,
					action: PanelAction.Bold,
					hint: 'TASKS_V2_CHECK_LIST_ITEM_FORMAT_BOLD_HINT',
				},
				{
					icon: Outline.ITALIC,
					iconSize: 20,
					action: PanelAction.Italic,
					hint: 'TASKS_V2_CHECK_LIST_ITEM_FORMAT_ITALIC_HINT',
				},
				{
					icon: Outline.UNDERLINE,
					iconSize: 20,
					action: PanelAction.Underline,
					hint: 'TASKS_V2_CHECK_LIST_ITEM_FORMAT_UNDERLINE_HINT',
				},
				{
					icon: Outline.STRIKETHROUGH,
					iconSize: 20,
					action: PanelAction.Strikethrough,
					hint: 'TASKS_V2_CHECK_LIST_ITEM_FORMAT_STRIKETHROUGH_HINT',
				},
				{
					icon: Outline.LINK,
					iconSize: 20,
					action: PanelAction.Link,
					hint: 'TASKS_V2_CHECK_LIST_ITEM_FORMAT_LINK_HINT',
					separatorBefore: true,
				},
			],
		},
		{
			name: PanelSection.Movement,
			items: [
				{
					icon: Outline.POINT_RIGHT,
					action: PanelAction.MoveRight,
					hint: 'TASKS_V2_CHECK_LIST_ITEM_MOVE_RIGHT_HINT',
				},
				{
					icon: Outline.POINT_LEFT,
					action: PanelAction.MoveLeft,
					hint: 'TASKS_V2_CHECK_LIST_ITEM_MOVE_LEFT_HINT',
				},
			],
		},
		{
			name: PanelSection.Accomplice,
			items: [
				{
					icon: Outline.PERSON,
					iconSize: 20,
					action: PanelAction.AssignAccomplice,
					hint: 'TASKS_V2_CHECK_LIST_ITEM_ACCOMPLICE_HINT',
				},
			],
		},
		{
			name: PanelSection.Auditor,
			items: [
				{
					icon: Outline.OBSERVER,
					iconSize: 20,
					action: PanelAction.AssignAuditor,
					hint: 'TASKS_V2_CHECK_LIST_ITEM_AUDITOR_HINT',
				},
			],
		},
		{
			name: PanelSection.LinkedTask,
			items: [
				{
					icon: Outline.LIST_TASKS_ADD,
					action: PanelAction.CreateTask,
					hint: 'TASKS_V2_CHECK_LIST_ITEM_CREATE_TASK_HINT',
				},
				{
					icon: Outline.TASK,
					iconColor: 'var(--ui-color-accent-main-alert)',
					action: PanelAction.DeleteTask,
					hint: 'TASKS_V2_CHECK_LIST_ITEM_DELETE_TASK_HINT',
				},
			],
		},
		{
			name: PanelSection.Forward,
			items: [
				{
					icon: Outline.FORWARD,
					action: PanelAction.Forward,
					hint: 'TASKS_V2_CHECK_LIST_ITEM_FORWARD_HINT',
				},
			],
		},
		{
			name: PanelSection.Delete,
			items: [
				{
					icon: Outline.TRASHCAN,
					iconColor: 'var(--ui-color-accent-main-alert)',
					action: PanelAction.Delete,
					hint: 'TASKS_V2_CHECK_LIST_ITEM_REMOVE_HINT',
				},
			],
		},
		{
			name: PanelSection.Cancel,
			items: [
				{
					icon: Outline.CROSS_L,
					action: PanelAction.Cancel,
					hint: 'TASKS_V2_CHECK_LIST_ITEM_CANCEL_HINT',
				},
			],
		},
	].filter(Boolean),
};

export type Section = {
	name: string,
	items: Item[],
};

export type Item = {
	icon: string,
	activeIcon?: string,
	iconColor?: string,
	activeIconColor?: string,
	iconSize?: number,
	action: string,
	label?: string,
	hint?: string,
	active?: boolean,
	hoverable?: boolean,
	disabled?: boolean,
	className?: string,
	separatorBefore?: boolean,
};

export type VisibleSections = Section[];
export type VisibleActions = string[];
export type ActiveActions = string[];
