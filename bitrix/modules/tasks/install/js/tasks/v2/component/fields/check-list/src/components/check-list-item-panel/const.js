import { PanelAction } from './check-list-item-panel-meta';

export const FormattingActions = Object.freeze([
	PanelAction.Bold,
	PanelAction.Italic,
	PanelAction.Underline,
	PanelAction.Strikethrough,
	PanelAction.Link,
]);

export const DefaultActions = [
	PanelAction.SetImportant,
	PanelAction.MoveRight,
	PanelAction.MoveLeft,
	PanelAction.AssignAccomplice,
	PanelAction.AssignAuditor,
	PanelAction.CreateTask,
	PanelAction.DeleteTask,
	PanelAction.Forward,
	PanelAction.Delete,
];

export const RootItemActions = Object.freeze([
	PanelAction.AssignAccomplice,
	PanelAction.AssignAuditor,
]);

export const StakeholderActions = Object.freeze([
	PanelAction.AssignAccomplice,
	PanelAction.AssignAuditor,
]);

export const LinkActionFlags = {
	[PanelAction.CreateTask]: { flag: 'createTask', link: false },
	[PanelAction.DeleteTask]: { flag: 'deleteTask', link: true },
};

// The panel keeps the icon color in a CSS variable so hover can darken it: BIcon writes the color prop inline.
export const DefaultIconColor = 'var(--tasks-check-list-panel-icon-color, var(--ui-color-design-plain-content-icon))';
