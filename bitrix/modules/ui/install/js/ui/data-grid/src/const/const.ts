export const GridLayout = Object.freeze({
	Viewport: 'viewport',
	Inline: 'inline',
});

export type GridLayoutValue = typeof GridLayout[keyof typeof GridLayout];

export const GridDensity = Object.freeze({
	Large: 'l',
	Medium: 'm',
});

export type GridDensityValue = typeof GridDensity[keyof typeof GridDensity];

/** Where the panel of the selected rows stands: under the rows, or over the titles of the columns. */
export const ActionPanelPosition = Object.freeze({
	Bottom: 'bottom',
	Top: 'top',
});

export type ActionPanelPositionValue = typeof ActionPanelPosition[keyof typeof ActionPanelPosition];

export const CellType = Object.freeze({
	Text: 'text',
	Title: 'title',
	Number: 'number',
	Percent: 'percent',
	Money: 'money',
	Date: 'date',
	DateTime: 'datetime',
	Boolean: 'boolean',
	Enum: 'enum',
	User: 'user',
	Users: 'users',
	Link: 'link',
	Tags: 'tags',
	Phone: 'phone',
	Email: 'email',
	Stage: 'stage',
	Deadline: 'deadline',
	File: 'file',
	Image: 'image',
	Progress: 'progress',
	Avatars: 'avatars',
	Buttons: 'buttons',
	Switch: 'switch',
	TwoLines: 'twolines',
	Custom: 'custom',
});

export type CellTypeValue = typeof CellType[keyof typeof CellType];

export const SortDirection = Object.freeze({
	Asc: 'asc',
	Desc: 'desc',
});

export type SortDirectionValue = typeof SortDirection[keyof typeof SortDirection];

export const PaginationMode = Object.freeze({
	Pages: 'pages',
	Infinite: 'infinite',
});

export type PaginationModeValue = typeof PaginationMode[keyof typeof PaginationMode];

export const LoadingState = Object.freeze({
	Idle: 'idle',
	Replace: 'replace',
	Append: 'append',
});

export type LoadingStateValue = typeof LoadingState[keyof typeof LoadingState];

/** The load of the rows of a group or of the children of a row. */
export const NodeStatus = Object.freeze({
	Idle: 'idle',
	Loading: 'loading',
	Failed: 'failed',
});

export type NodeStatusValue = typeof NodeStatus[keyof typeof NodeStatus];

/** How a load of rows ended: dropped when a newer request was sent before its answer came. */
export const LoadOutcome = Object.freeze({
	Loaded: 'loaded',
	Failed: 'failed',
	Dropped: 'dropped',
});

export type LoadOutcomeValue = typeof LoadOutcome[keyof typeof LoadOutcome];

/**
 * How a refresh of one row ended: the row came anew, it was gone and went from the table, the source could not give
 * one row and the page came anew instead, or the answer was dropped as older than the row on screen.
 */
export const RowRefreshOutcome = Object.freeze({
	Refreshed: 'refreshed',
	Removed: 'removed',
	Reloaded: 'reloaded',
	Dropped: 'dropped',
});

export type RowRefreshOutcomeValue = typeof RowRefreshOutcome[keyof typeof RowRefreshOutcome];

export const ServiceColumnWidth = Object.freeze({
	Checkbox: 44,
	Actions: 40,
	Drag: 24,
});

export const ColumnWidth = Object.freeze({
	Default: 160,
	Min: 72,
});

export const DataGridEvent = Object.freeze({
	SelectionChange: 'selectionChange',
	QuickAction: 'quickAction',
	/** A link of a cell is clicked: the default opens it in the slider, a listener may take it instead. */
	LinkClick: 'linkClick',
	/** A button of a cell without a url is pressed: the host of the grid runs it. */
	CellButton: 'cellButton',
	/** A row is added by addRow() or the composer: the data is GridAddOutcome, the host tells the user if it wants. */
	RowAdded: 'rowAdded',
	/** The rows are grouped by another column, or not, or shown as a tree or a list: `{ grouping, tree }`. */
	GroupingChange: 'groupingChange',
});

/**
 * The looks of a user cell: the name next to the avatar, a pill that narrows the list
 * by the user as in the old CRM grid, the avatar alone and a card with the job title.
 */
export const UserView = Object.freeze({
	Name: 'name',
	Pill: 'pill',
	Avatar: 'avatar',
	Card: 'card',
});

export type UserViewValue = typeof UserView[keyof typeof UserView];

/** The looks of a percent column: the number alone, or a ring of the share before it. */
export const PercentView = Object.freeze({
	Text: 'text',
	Ring: 'ring',
});

export type PercentViewValue = typeof PercentView[keyof typeof PercentView];

export const GRID_CONTEXT_KEY = 'uiDataGridContext';

/** What the frame of the rows tells the parts of the grid around it (GridView). */
export const GRID_VIEW_KEY = 'uiDataGridView';
