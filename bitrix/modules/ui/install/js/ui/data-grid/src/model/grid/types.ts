import { type Component } from 'ui.vue3';

import { type ActionPanelPositionValue, type CellTypeValue, type GridDensityValue, type GridLayoutValue, type LoadingStateValue, type NodeStatusValue, type PaginationModeValue, type SortDirectionValue } from '../../const/const';

export type RowId = number | string;

/** A piece of the text of a sum: the amount, or the sign of its currency with the space beside it. */
export type MoneyPart = {
	text: string,
	currency?: boolean,
};

export type MoneyValue = {
	amount: number,
	currency?: string,
	text: string,
	/** The text in pieces, so the cell draws the sign of the currency quieter; their texts make the text. */
	parts?: MoneyPart[],
};

export type UserType = 'employee' | 'collaber' | 'extranet';

export type UserValue = {
	id: number,
	name: string,
	avatar?: string,
	/** The profile, opened in the slider. */
	url?: string,
	type?: UserType,
	/** The job title the card view shows under the name. */
	position?: string,
};

export type EnumValue = {
	id: string,
	text: string,
	style: string,
};

export type LinkValue = {
	text: string,
	url?: string,
	/** The id of the entity behind the link, for a filter by it. */
	id?: number | string,
	/** The picture of the entity before the text, such as the image of the project of a task. */
	image?: ImageValue,
	/**
	 * A link of a list quieter than the main one, such as the company under the contact of a client:
	 * smaller, in a quiet colour until hovered.
	 */
	secondary?: boolean,
};

/** How an icon badge is painted: the quiet colour of the marks, or the gradient of a warning. */
export type BadgeTone = 'default' | 'warning';

/**
 * A badge after the name: a label of the style, or, with an icon of ui.icon-set, the icon alone, the text
 * being its hint and its accessible name.
 */
export type BadgeValue = {
	text: string,
	style: string,
	icon?: string,
	tone?: BadgeTone,
};

/**
 * The last line of a name: the value of a field in a chip, with the icon of the field. The caption of the field
 * is not shown: it goes into the hint, before the hint of the source, and is read with the value.
 */
export type TitleNoteValue = {
	caption: string,
	text: string,
	/** A style of ui.system.label, drawn as the chip of the same look (lib/chip-design). */
	style: string,
	hint?: string,
	/** An icon of ui.icon-set outline naming the field, such as Outline.PHONE_UP. */
	icon?: string,
};

export type TitleValue = LinkValue & {
	/** A field of the item under its name, such as the type of a deal; it takes the place of the description. */
	property?: string,
	/** A text of the item under its name, such as the description of a task. */
	description?: string,
	badges?: BadgeValue[],
	note?: TitleNoteValue,
};

export type StageValue = {
	id: string,
};

export type DeadlineState = 'overdue' | 'today' | 'soon' | 'none' | 'done';

/** The tinted colours a source may give its deadline chip, values of LabelStyle of ui.system.label. */
export type DeadlineStyle = 'tinted' | 'tintedSuccess' | 'tintedWarning' | 'tintedAlert' | 'tintedNoAccent';

/** The size of the deadline chip: xs by default, s for the chip a source draws in its own list. */
export type DeadlineSize = 'xs' | 's';

export type DeadlineValue = {
	value: number | null,
	state: DeadlineState,
	withTime?: boolean,
	/** The text as the list of the source writes it; without it the cell formats the date. */
	text?: string,
	/** The colour as the list of the source gives it; without it the state colours the chip. */
	style?: DeadlineStyle,
	size?: DeadlineSize,
};

export type FileValue = {
	name: string,
	size?: number,
	url?: string,
	previewUrl?: string,
	/** The data attributes ui.viewer opens the file by, as the server builds them (GridColumn.viewer). */
	viewer?: { [attribute: string]: string },
};

export type ImageValue = {
	src: string,
	alt?: string,
};

/** The tone of a share: the colour of a progress chip or of the arc of a percent ring. */
export type ProgressStyle = 'default' | 'success' | 'warning' | 'alert';

export type ProgressValue = {
	value: number,
	style?: ProgressStyle,
	/** Items done out of all, such as the checklist of a task: shown as 3/5 in place of the percent. */
	done?: number,
	total?: number,
};

/**
 * A percent with the tone of its share: the source decides what share is good. A plain number is a
 * percent too; the ring view paints it in the default tone.
 */
export type PercentValue = {
	value: number,
	style?: ProgressStyle,
};

/** People in two pills: the heads of a group, each with a crown, then its members. */
export type AvatarsValue = {
	heads?: UserValue[],
	members?: UserValue[],
	/** People of the pill beyond those listed, counted in «+N» with the photos left out. */
	headsMore?: number,
	membersMore?: number,
	/** What a source keeping the rows on the page sorts by, such as the number of people. */
	value?: number,
};

/** A button of a cell. One with a url opens it in the slider; one without tells the host of the grid. */
export type ButtonValue = {
	text: string,
	id?: string,
	url?: string,
	/** Outlined unless filled is asked for. */
	style?: 'filled' | 'outline',
};

/** A state shown by a switch, not changed in the cell: a label beside it and a quieter caption. */
export type SwitchValue = {
	on: boolean,
	text?: string,
	caption?: string,
	value?: number,
};

/** A line of text, a quieter one under it and the photos of people before both. */
export type TwoLinesValue = {
	text?: string,
	caption?: string,
	users?: UserValue[],
	/** People beyond those listed, counted in «+N» with the photos left out. */
	more?: number,
	value?: number | string,
};

/** A counter shown in a cell next to its value, whatever the type of the cell is. */
export type CellCounter = {
	value: number,
	style?: string,
	align?: 'left' | 'right',
};

/** A toggle of a cell such as pin or mute, answered by the host of the grid. */
export type CellAction = {
	id: string,
	title: string,
	icon?: string,
	active: boolean,
	hoverOnly?: boolean,
	/** The action changes the order of the rows, as pinning does: the grid reloads them after it. */
	reorder?: boolean,
};

export type CellValue = string
	| number
	| boolean
	| string[]
	| MoneyValue
	| UserValue
	| UserValue[]
	| EnumValue
	| EnumValue[]
	| TitleValue
	| LinkValue
	| LinkValue[]
	| StageValue
	| DeadlineValue
	| FileValue
	| FileValue[]
	| ImageValue
	| ImageValue[]
	| ProgressValue
	| PercentValue
	| AvatarsValue
	| ButtonValue[]
	| SwitchValue
	| TwoLinesValue
	| { [key: string]: unknown }
	| null;

/**
 * What an editor sends to the data source: the raw value, not the formatted one. A date goes as the noon
 * of its day in the server zone, a date with time as its moment, both in unix seconds.
 */
export type EditValue = string | number | boolean | { amount: number, currency: string } | null;

export type EnumOption = {
	id: string,
	text: string,
	style: string,
	semantics?: 'process' | 'success' | 'failure',
	/** #RRGGBB of the option itself, such as a CRM stage colour. */
	color?: string,
};

export type CurrencyOption = {
	id: string,
	title: string,
};

export type GridColumn = {
	id: string,
	title: string,
	type: CellTypeValue,
	width?: number,
	sortable?: boolean,
	editable?: boolean,
	options?: EnumOption[],
	currencies?: CurrencyOption[],
	/** The value is a list of values of the column type. */
	multiple?: boolean,
	/** The field of the page filter the value of the cell can narrow the list by. */
	filter?: ColumnFilter,
	/** How many lines a cell of the column takes, 1 by default. */
	lines?: number,
	/** The lines the column came with, kept while the user wraps it from its menu. */
	defaultLines?: number,
	/** «Wrap text» turned by the user: on, the texts of the column show whole. */
	wrap?: boolean,
	/** One of the looks the column type offers, such as the user views. */
	view?: string,
	/** Left out of the grid until the user turns it on in the column settings, which reset to it. */
	hidden?: boolean,
	/**
	 * Takes the width the container has left, its own width being the least it gets: a table
	 * embedded in a text or a card spans its container. A pinned column does not grow.
	 */
	grow?: boolean,
	/** The group the column settings put the column in, as the sections of a CRM list. */
	section?: ColumnSection,
	/** A shortcut the cells of the column offer, such as adding an activity. */
	quickAction?: QuickAction,
	/** The id a module registered its own cell under, for the custom type. */
	renderer?: string,
	/** Data the module of a custom cell needs, as the server gives it. */
	params?: { [key: string]: object | string | number | boolean | null },
	/** The rows can be grouped by the values of the column: its menu offers it, the data source gives the groups. */
	groupable?: boolean,
	/** The name of the group of the rows without a value, such as «No project». */
	emptyGroupTitle?: string,
	/**
	 * The total of the column the header of a group shows under it (GridAggregate). It is for the consumer to ask
	 * for. Sums with different codes of currency have no total, but a sum without a code is added to the others in
	 * their currency: a column in several currencies is given no total, or its totals come from the server.
	 */
	aggregate?: GridAggregate,
	/**
	 * A file of a column of files opens in ui.viewer: by the attributes the server gave it, or else by its address
	 * and name; a picture shows itself in place of the icon of its type. Without it a file is its name and link.
	 */
	viewer?: boolean,
	/** What the sign beside the title tells on hover and on focus: text, shown as it is written. */
	hint?: string,
	/**
	 * The hint is markup of the module itself and is shown as markup. Whatever the module puts in it from users
	 * or other sources it encodes on its own: the grid takes the markup as it is.
	 */
	hintHtml?: boolean,
	/** The user cannot hide the column: it stays in the grid whatever hidden and the settings of the user say. */
	locked?: boolean,
};

/**
 * editor opens the editor of the cell, server asks the data source through cellAction,
 * handler leaves it to the module of the cell type or to whoever listens to the grid.
 */
export type QuickActionTarget = 'editor' | 'server' | 'handler';

/**
 * A shortcut of a column. An empty cell offers it in place of the value; a filled one
 * offers it beside the value, as a tool, only when it is marked always.
 */
export type QuickAction = {
	id: string,
	target: QuickActionTarget,
	/** The editor kind names the action when the column gives no title. */
	title?: string,
	icon?: string,
	always?: boolean,
	/** Shown in an empty cell at all times, not only while the row is hovered. */
	visible?: boolean,
};

export type QuickActionEvent = {
	row: GridRow,
	column: GridColumn,
	action: QuickAction,
	anchor: HTMLElement,
	/** Asks the data source for the row once more, after the action changed it. */
	refresh: () => Promise<void>,
};

/** A button of a cell pressed, one without a url: the host of the grid runs it. */
export type CellButtonEvent = {
	row: GridRow,
	column: GridColumn,
	button: ButtonValue,
	/** The id of the button, or its place in the cell when it has none. */
	buttonId: string,
	/** The button pressed, or the «•••» button for one of its menu, for a popup to stand by. */
	anchor: HTMLElement,
	/** Asks the data source for the row once more, after the button changed it. */
	refresh: () => Promise<void>,
};

/** The link of a cell clicked: the name of an item or a link to one. */
export type LinkClickEvent = {
	rowId: RowId,
	column: GridColumn,
	url: string,
};

export type ColumnSection = {
	id: string,
	title: string,
};

export type FilterFormat = 'user' | 'enum' | 'select' | 'string' | 'boolean' | 'entity';

export type ColumnFilter = {
	field: string,
	format: FilterFormat,
	/** Put before the id of an entity, such as CO_ for a company in the CRM client field. */
	prefix?: string,
};

/** One value of a cell the way the filter names it: an id and a label for the filter field. */
export type FilterItem = {
	id: string,
	label: string,
};

export type GridRow = {
	id: RowId,
	values: { [columnId: string]: CellValue },
	editable?: boolean,
	counters?: { [columnId: string]: CellCounter },
	actions?: { [columnId: string]: CellAction[] },
	/** false takes the quick action of the column away from this row, as when it is not allowed. */
	quickActions?: { [columnId: string]: boolean },
	/** false makes a cell read-only in this row, though its column and the row are editable. */
	editableCells?: { [columnId: string]: boolean },
	/** The options an editor offers in this row, by id, such as the statuses a task may move to. */
	options?: { [columnId: string]: string[] },
	/** The rows under this one in the tree, such as the subtasks of a task: they come when it is expanded. */
	childCount?: number,
	/** The row looks switched off, as a line that is turned off: its values are muted, it works as any other. */
	muted?: boolean,
	/**
	 * false leaves the row without a checkbox, as when the user may not change it: a click and the selection of the
	 * page do not take it. The selection of all the rows or of whole groups goes to a group action as a filter, not
	 * as ids: the source skips such rows itself.
	 */
	selectable?: boolean,
	/**
	 * Data of the row no column shows, such as its state and the rights to it for its menu (rowActions): the source
	 * gives it as it is, it is not cut to the columns shown.
	 */
	meta?: { [key: string]: unknown },
};

export type GridSort = {
	columnId: string,
	direction: SortDirectionValue,
};

/** The column the rows are grouped by, and the order of the groups by their values. */
export type GridGrouping = {
	columnId: string,
	direction: SortDirectionValue,
};

/**
 * How the header of a group totals a column: sum, the sum of the numbers or the sums, shown at all times; people,
 * the people of a column of users, their photos in the header of a collapsed group; distribution, the rows by the
 * values of a list column, a bar in the header of a collapsed group.
 */
export type GridAggregate = 'sum' | 'people' | 'distribution';

/**
 * The people of a group in a column of users: the busiest of them first, as many as the header of the group shows,
 * and how many different people its rows have in all.
 */
export type PeopleTotal = {
	users: UserValue[],
	count: number,
};

/** A value of a list column and the rows of the group that have it. */
export type DistributionItem = EnumValue & { count: number };

/** The rows of a group by the values of a list column, in the order of its options. */
export type DistributionTotal = {
	items: DistributionItem[],
};

/** A total of a group under its column: a sum as a cell shows it, the people, or the rows by the values. */
export type GroupTotal = CellValue | PeopleTotal | DistributionTotal;

/**
 * A group of the rows sharing a value of the column they are grouped by. Its rows come apart, page by page,
 * by the query of the grid narrowed to the group.
 */
export type GridGroup = {
	/** The value of the group as the source tells it apart, '' for the rows without a value. */
	key: string,
	/** The value as a cell of the column shows it; null for the rows without a value. */
	value: CellValue | null,
	/** The rows of the group. */
	count: number,
	/** The totals of the group under the columns that have them, such as the sum of the deals. */
	aggregates?: { [columnId: string]: GroupTotal },
};

export type GridGroupPage = {
	groups: GridGroup[],
	/** The rows of all the groups. */
	totalCount?: number,
	/** There are groups after these: they come with the next page of the groups. */
	hasMore?: boolean,
};

/**
 * What a user has set up in a grid, as overrides of the grid the code describes: only what the user changed is
 * there. A column the code adds later comes in as the code has it.
 */
export type GridSettings = {
	/** The ids of the columns in the order the user put them in. */
	order?: string[],
	pinned?: string[],
	/** Shown or hidden, for the columns the user turned on or off. */
	visible?: { [columnId: string]: boolean },
	/** «Wrap text», for the columns the user turned it for. */
	wrap?: { [columnId: string]: boolean },
	widths?: { [columnId: string]: number },
	/** Null for the sort the user took away. */
	sort?: GridSort | null,
	pageSize?: number,
	/** Null for the grouping the user took away. */
	grouping?: GridGrouping | null,
	/** The keys of the groups the user collapsed, of the grouping they are of. */
	collapsed?: string[],
	/** The rows shown as a tree, or as a list, against what the code has. */
	tree?: boolean,
};

/** The grid of main.ui.grid a grid takes the place of, to carry the view of the user over from. */
export type LegacyGrid = {
	id: string,
	/** Ids and sort keys of the old columns => ids of the columns; a column of the same id needs none. */
	columnMap?: { [legacyId: string]: string },
};

/** Where a grid keeps the settings of the user, by the id of the grid. */
export type GridSettingsStorage = {
	load: (gridId: string) => Promise<GridSettings | null>,
	save: (gridId: string, settings: GridSettings) => Promise<void>,
	/** Saves as the page is left, when a request would be cut short; save does it otherwise. */
	saveOnLeave?: (gridId: string, settings: GridSettings) => void,
	reset: (gridId: string) => Promise<void>,
};

export type GridQuery = {
	page: number,
	pageSize: number,
	sort: GridSort | null,
	/** The columns on screen: a source may leave the values of the others out. */
	columns?: string[],
	/**
	 * false: the grid knows the count of the rows and it cannot have changed, as for the next page; a source
	 * may skip counting them then and tell whether there is more instead. Asked for by default.
	 */
	withTotal?: boolean,
	/** The grouping of the rows, for the groups and for the rows of a group. */
	grouping?: GridGrouping | null,
	/** The key of the group whose rows are asked for. */
	group?: string,
	/**
	 * The rows shown as a tree: the rows at its top, or else the children of `parentId`. A source gives each
	 * row its count of children.
	 */
	tree?: boolean,
	parentId?: RowId,
};

export type GridPage = {
	rows: GridRow[],
	/** All the rows of the list; a source may leave it out of a page asked for without it. */
	totalCount?: number,
	/** There are rows after the page; without it the grid tells by the count, or by a full page. */
	hasMore?: boolean,
};

/**
 * Where a row added to the grid belongs, as the source knows it: the group of the grouping of the grid, the row it
 * is a child of in the tree, and whether the filter and the query of the grid find it at all.
 */
export type GridAddPlacement = {
	/** The key of its group; the grid tells it by the value of the column grouped by when the source does not. */
	group?: string | null,
	parentId?: RowId | null,
	/** false: the filter of the page leaves the row out, it is shown until the rows are loaded anew. */
	matchesFilter?: boolean,
};

/** The fields of a row the user starts in the grid: their values and what the cells show for them. */
export type GridDraftFields = {
	values: { [columnId: string]: EditValue },
	/**
	 * What the cells of the new row showed for the values, as `optimistic` of a save: a source kept on the page
	 * stores it, a server one answers with its own row.
	 */
	display: { [columnId: string]: CellValue },
};

/** A row the user starts in the grid: the values of its fields and where it goes. */
export type GridDraft = {
	values: { [columnId: string]: EditValue },
	display?: { [columnId: string]: CellValue },
	/** The group it is added to, whose value the source gives the row. */
	group?: { columnId: string, key: string, value: CellValue | null },
	parentId?: RowId,
};

export type GridAddResult = GridAddPlacement & {
	row: GridRow,
};

/**
 * Where the grid has put a row added: the host decides what to tell the user, the grid only shows the row. A row
 * of a collapsed group or one out of the rows loaded is not seen; show() opens its group and scrolls to it.
 */
export type GridAddOutcome = {
	row: GridRow,
	/** The row is shown in the list now, the grid has scrolled to it. */
	visible: boolean,
	/** The group it went to and its title as the header shows it; null for a list not grouped. */
	group: GridGroup | null,
	groupTitle: string | null,
	parentId: RowId | null,
	matchesFilter: boolean,
	/** Shows a row not seen, null when there is no way to: it is out of the rows loaded. */
	show: (() => Promise<void>) | null,
};

/** How a row is asked for anew (DataGrid.refreshRow). */
export type GridRefreshOptions = {
	/** A row the source has not (the error NOT_FOUND) goes from the table, as by removeRow; else the error goes on. */
	removeMissing?: boolean,
};

export type RowMovePosition = 'before' | 'after';

/** Where a row dragged over another one goes: above it, below it, or under it as its child in the tree. */
export type RowDropZone = 'before' | 'after' | 'inside';

/**
 * A row, or a block of rows, put next to another one of the same list: of the list, of a group or of the children of
 * a parent. Without the neighbour the rows go first in the list of their group or parent, such as a group that has
 * no rows.
 */
export type GridRowMove = {
	id: RowId,
	/** The rows moved together, in the order of the list, the row dragged among them; none for that row alone. */
	ids?: RowId[],
	targetId: RowId | null,
	position: RowMovePosition,
	/** The group it goes to when the rows are grouped, and the value the row takes in it, as of GridDraft. */
	group?: { columnId: string, key: string, value: CellValue | null },
	/** Its parent when the rows are a tree; null for the top of the tree. */
	parentId?: RowId | null,
};

/** A group put before or after another one of the same grouping; without the neighbour it goes first. */
export type GridGroupMove = {
	columnId: string,
	key: string,
	targetKey: string | null,
	position: RowMovePosition,
};

/** What a row may change being dragged, and whether the groups are dragged too; all are allowed by default. */
export type RowDragOptions = {
	changeParent?: boolean,
	changeGroup?: boolean,
	/**
	 * The headers of the groups get grips, for a source that keeps the order of the groups (moveGroup); by default for
	 * any such source but a ControllerDataSource, which needs it told.
	 */
	groups?: boolean,
};

/** What a row may change being dragged, as the grid has taken DataGridOptions.rowDrag. */
export type RowDragRules = {
	changeParent: boolean,
	changeGroup: boolean,
	groups: boolean,
};

export type GridFetchOptions = {
	/** Aborted once the grid has sent a newer load: the rows of this one would be dropped anyway. */
	signal?: AbortSignal,
};

export type GridDataSource = {
	/** The deepest row a page of the source may start at: the pages past it are not offered. None for no limit. */
	readonly maxOffset?: number,
	fetch(query: GridQuery, options?: GridFetchOptions): Promise<GridPage>,
	/**
	 * The groups of the rows by `query.grouping`, a page of them in the order of their values; without it
	 * the rows cannot be grouped.
	 */
	fetchGroups?(query: GridQuery, options?: GridFetchOptions): Promise<GridGroupPage>,
	/** `display` is what the editor shows for the value until the source answers, when it can tell. */
	update?(id: RowId, columnId: string, value: EditValue, display?: CellValue): Promise<GridRow>,
	/** `active` is the state a switch of the cell is to reach; a command, such as a quick action, has none. */
	cellAction?(id: RowId, columnId: string, actionId: string, active?: boolean): Promise<GridRow>,
	fetchRow?(id: RowId): Promise<GridRow>,
	/**
	 * Takes a row the host puts in the grid without a request, as by a pull event, the way the source takes its own
	 * answers, and gives the row the grid is to show: a controller reads it as its rows, a local source keeps it.
	 */
	takeRow?(row: GridRow): GridRow,
	/**
	 * Runs a group action of the schema on the selection: the ids, or all the rows of the current
	 * filter when every page is selected. Called again with the cursor until the step is finished.
	 */
	groupAction?(
		actionId: string,
		selection: GridSelection,
		value: GroupActionValue,
		cursor: string | number | null,
	): Promise<GroupActionStep>,
	/** Keeps a row added on the page, so that sorting and paging find it, under its parent in the tree if it has one. */
	add?(row: GridRow, parentId?: RowId | null): void,
	/** Creates a row the user started in the grid and tells where it belongs (DataGridOptions.quickAdd). */
	create?(draft: GridDraft): Promise<GridAddResult>,
	remove?(id: RowId): void,
	/**
	 * Keeps the new place of a row or a block of rows dragged (DataGridOptions.rowDrag); answers with the rows that
	 * have changed, none when only their place has.
	 */
	moveRow?(move: GridRowMove): Promise<GridRow[]>,
	/** Keeps the new place of a group dragged by its header (RowDragOptions.groups). */
	moveGroup?(move: GridGroupMove): Promise<void>,
};

export type EditingCell = {
	rowId: RowId,
	columnId: string,
	/** Opened from the keyboard: the focus comes back to the cell when the editor closes. */
	byKeyboard?: boolean,
};

export type GridSelection = {
	ids: RowId[],
	isAll: boolean,
	count: number,
	/** The groups selected whole, by their keys: their rows not loaded yet are selected too. */
	groups?: string[],
	/** The grouping the keys of `groups` are of. */
	grouping?: GridGrouping | null,
};

/**
 * What the grid shows, as getQuery() tells it: a copy, which changes nothing in the grid. While a load is under way,
 * what the load asks for.
 */
export type GridQueryState = {
	/** The first page of the rows shown; the rows by groups come from the first page of the groups. */
	page: number,
	/** The last page shown: past `page` after «Show more», in a feed, and for the pages of the groups loaded. */
	lastPage: number,
	pageSize: number,
	sort: GridSort | null,
	/** The ids of the columns on screen, in their order. */
	columns: string[],
	grouping: GridGrouping | null,
	tree: boolean,
	/** All the rows of the list, as the last load counted them. */
	totalCount: number,
};

export type GridHighlightOptions = {
	/** Scrolls the row into sight unless it is seen already. */
	reveal?: boolean,
};

export type RowAction = {
	id: string,
	title: string,
	icon?: string,
	isDangerous?: boolean,
	onClick: (row: GridRow) => void,
};

/** What a group action asks for before it runs: a stage to move to, a user to assign, a date. */
export type GroupActionControl = { type: 'enum', options: { id: string, text: string }[] }
	| { type: 'user' }
	| { type: 'date', withTime?: boolean };

export type GroupActionValue = string | number | null;

export type GroupActionResult = {
	/** The rows the action changed, put in place as they are until the rows on screen are refreshed. */
	rows?: GridRow[],
	/** The action changed the list itself, as a deletion does: the page is loaded again. */
	reload?: boolean,
	message?: string,
	/**
	 * The selection stays as it is after the action; by default it is let go. With `reload` the rows the load does
	 * not bring again are let go anyway.
	 */
	keepSelection?: boolean,
	/**
	 * Unchecks only these rows, as the ones the action has done, and keeps the rest checked. A selection of all the
	 * rows or of groups whole is let go as a whole: it has no rows to leave out.
	 */
	deselectIds?: RowId[],
};

/**
 * An action on the selected rows. An action with onClick runs on the page; one without it came
 * from the schema of the server and goes to the data source, in steps with a progress bar when
 * the selection is large.
 */
export type GroupAction = {
	id: string,
	title: string,
	icon?: string,
	isDangerous?: boolean,
	control?: GroupActionControl,
	/** A question to confirm first; true asks the common one. A dangerous action asks by default. */
	confirm?: string | boolean,
	onClick?: (selection: GridSelection, value: GroupActionValue) => void | Promise<GroupActionResult | void>,
};

/** One step of a server group action: how far it has got and what it changed. */
export type GroupActionStep = GroupActionResult & {
	processed: number,
	total: number,
	finished: boolean,
	/** Handed back with the next step, so that the server goes on where it stopped. */
	cursor?: string | number | null,
	/** Messages about the rows the step failed on; the server may send only the first ones. */
	errors?: string[],
	/** The rows failed by this step and the ones before it, all of them. */
	failed?: number,
	/** The checked rows this step has taken, done or failed: the selection lets them go. */
	ids?: RowId[],
};

/** What the grid shows in place of the rows it has none of. */
export type EmptyStateView = {
	title?: string,
	description?: string,
	/** A name of ui.system.illustration; the empty search by default. */
	illustration?: string,
	actionText?: string,
	onAction?: () => void,
	/**
	 * A Vue component in place of the illustration, the texts and the button. It gets the prop `filtered`: the
	 * filter of the page narrows the list.
	 */
	component?: Component,
};

/**
 * No rows: the query found none. `noData` is for a list the filter of the page does not narrow, which has no rows
 * at all, as «Create the first deal»; without it the grid says the same in both cases.
 */
export type EmptyStateOptions = EmptyStateView & {
	noData?: EmptyStateView,
	/** The list the filter of the page found nothing in offers to reset the filter; true by default. */
	resetFilter?: boolean,
};

export type GridState = {
	columns: GridColumn[],
	hiddenColumnIds: string[],
	/** The columns the user cannot hide, as the one of the name of the composer of a new row (quickAdd). */
	lockedColumnIds: string[],
	pinnedColumnIds: string[],
	columnWidths: { [columnId: string]: number },
	rows: GridRow[],
	totalCount: number,
	page: number,
	lastLoadedPage: number,
	/**
	 * The rows moved to the top of the list (plus) or from it (minus), as under a parent and back, since its pages were
	 * loaded: the next page starts that far from where the pages loaded end.
	 */
	topShift: number,
	pageSize: number,
	pageSizes: number[],
	/** The deepest row a page may start at, as the data source has it; null for no limit. */
	maxOffset: number | null,
	sort: GridSort | null,
	/** The order the source gives the rows in without a sort, shown by the column while the user sorts by none. */
	defaultSort: GridSort | null,
	selectedIds: RowId[],
	selectionAnchorId: RowId | null,
	isAllSelected: boolean,
	highlightedIds: RowId[],
	loading: LoadingStateValue,
	/** The load that failed last, until one succeeds: a feed does not ask for the page again by itself. */
	loadError: LoadingStateValue | null,
	layout: GridLayoutValue,
	density: GridDensityValue,
	actionPanelPosition: ActionPanelPositionValue,
	paginationMode: PaginationModeValue,
	visiblePage: number,
	editingCell: EditingCell | null,
	savingCells: string[],
	/** The rows asked for anew one by one (DataGrid.refreshRow), by the id of the row as a string. */
	refreshingRowIds: string[],
	/** The columns turned on whose values the rows are being asked for: a row without them shows placeholders. */
	loadingColumnIds: string[],
	/** The values the page filter has applied, by field. */
	filterValues: { [field: string]: unknown },
	features: GridFeatures,
	/** The group action running now, and how far it has got. */
	groupProgress: GroupProgress | null,
	/** The group actions are not to be run now, as while the host runs an operation of its own; null for free. */
	groupActionsLock: GroupActionsLock | null,
	/** A height of its own for the viewport layout, px, in place of the room down to the bottom of the window. */
	height: number | null,
	grouping: GridGrouping | null,
	/** The groups of the rows loaded so far, in their order. */
	groups: GridGroup[],
	/** There are groups after the loaded ones. */
	hasMoreGroups: boolean,
	collapsedGroupKeys: string[],
	/** The groups selected whole, by their keys. */
	selectedGroupKeys: string[],
	/** The rows are shown as a tree: a row with children expands to them. */
	isTree: boolean,
	expandedRowIds: RowId[],
	/** The rows of the groups and the children of the rows loaded so far, by the node they belong to. */
	nodes: { [nodeKey: string]: GridNode },
	/** The node each row of a group or a child row belongs to, by the id of the row as a string. */
	rowNodes: { [rowId: string]: string },
	/** Changes whenever the groups and the nodes are forgotten: the pages asked for before are dropped. */
	structureVersion: number,
	/**
	 * The rows added on the page since the rows were loaded: they stay on top of their list until the rows are loaded
	 * anew, and a row the filter leaves out is shown so, by the id of the row as a string.
	 */
	addedRows: { [rowId: string]: { outside: boolean } },
	/** The groups a row was added to while they were collapsed: their headers flash. */
	highlightedGroupKeys: string[],
	/** The groups the user has just expanded: the rows rendered for them now come in as a cascade. */
	cascadeGroupKeys: string[],
	/** The row the grid scrolls to, as one added out of sight that the user asked to see. */
	revealRowId: RowId | null,
	/**
	 * The header of a group the grid scrolls to: one collapsed from where it stuck over its rows, picked in the list
	 * of the groups or reached by the keyboard.
	 */
	groupReveal: GroupReveal | null,
	/** Where the composer of a new row stands, null while none is open. */
	composer: GridComposer | null,
	emptyState: EmptyStateOptions,
	/** The user has narrowed the list by the filter of the page: its fields or its search are filled. */
	isFiltered: boolean,
	/** What a dragged row may change; null while the rows are not dragged (DataGridOptions.rowDrag). */
	rowDrag: RowDragRules | null,
	/** The row dragged now: it stays rendered out of the window of rows, as the focused one. */
	draggingRowId: RowId | null,
	/** The group dragged by its header now: the header stays rendered out of the window of rows. */
	draggingGroupKey: string | null,
	/** The row whose move the source is saving: no other move starts until it ends. */
	movingRowId: RowId | null,
	/** The group whose new place the source is saving: no other move starts until it ends. */
	movingGroupKey: string | null,
	/** Changes with every move of rows or groups and every move taken back: an answer older than it is stale. */
	moveVersion: number,
};

/** Where a moved row came from, for the source refusing the move: the row goes back there alone. */
export type RowMoveSnapshot = {
	/** The row as it was, with the value of its group. */
	row: GridRow,
	from: string | null,
	fromIndex: number,
	/** The row it stood before in its list, null for the last. */
	nextId: RowId | null,
	to: string | null,
	/** The column of the group whose value the move gave the row; null when it kept its group. */
	groupColumnId: string | null,
};

/**
 * How the grid brings the header of a group into sight: to the top of the rows seen, under the header of the table,
 * or only as far as it takes; gliding or at once; then it may flash and take the focus.
 */
export type GroupReveal = {
	key: string,
	align: 'top' | 'nearest',
	smooth: boolean,
	focus: boolean,
	highlight: boolean,
};

/** The place of the composer of a new row: on top of the list, of a group or of the children of a row. */
export type GridComposer = {
	group?: string,
	parentId?: RowId,
};

/**
 * The rows of a group or the children of a row, which come page by page apart from the other rows: the ids of
 * those loaded, in their order, and how many there are.
 */
export type GridNode = {
	ids: RowId[],
	/** The rows of the node the filter takes: a row added that it leaves out is shown among the ids, not counted. */
	total: number,
	loadedPages: number,
	status: NodeStatusValue,
	/**
	 * The rows moved into the node (plus) or out of it (minus) since its pages were loaded: the next page starts that
	 * far from where the pages loaded end.
	 */
	shift?: number,
};

export type GridReloadOptions = {
	/**
	 * Keeps the rows checked that the load brings again, as after a change made outside the grid; the rest are let go,
	 * since the selection is of the rows on screen. A selection of all the rows stays, of groups whole — the groups that
	 * come again. False by default: a reload lets the selection go.
	 */
	keepSelection?: boolean,
};

export type GroupActionsLock = {
	/** What the panel says instead of the common text: why the actions wait. Plain text. */
	reason: string,
};

export type GroupProgress = {
	actionId: string,
	title: string,
	processed: number,
	total: number,
	/** A server action runs in steps and shows how far it has got; an action of the page does not. */
	stoppable: boolean,
	/** The user asked to stop: the action ends after the step under way. */
	stopped: boolean,
};

/**
 * What the grid shows around the rows. A full list keeps everything; a table embedded in
 * a text, a chat or a card leaves out what it has no use for.
 */
export type GridFeatures = {
	/** The checkboxes, the selection by a click on a row and the panel of the group actions. */
	selectable: boolean,
	/** The gear of the column settings over the row menus. */
	columnSettings: boolean,
	/** The menu of a column: sorting, pinning, hiding and wrapping. */
	columnMenu: boolean,
	/** The widths of the columns change by dragging their edges. */
	resizable: boolean,
	/** The columns move by dragging their titles and from their menus, each within its part: pinned or not. */
	movable: boolean,
	/** The total and the paging under the rows. */
	footer: boolean,
	/** The rows have menus of their own. */
	rowMenu: boolean,
	/** The ears that scroll a wide table sideways; a table too low for them goes without anyway. */
	scrollEars: boolean,
	/** The source gives the rows as a tree: the column settings offer to show them so. */
	tree: boolean,
};

/** What the frame of the rows tells the parts of the grid around it, as the footer: what the user sees of it. */
export type GridView = {
	/** The group of the first row seen under the header of the table, null for none. */
	getSeenGroupKey: () => string | null,
};

export type GridContext = {
	dataSource: GridDataSource,
	filterId: string | null,
	rowActions: (row: GridRow) => RowAction[],
	groupActions: GroupAction[],
	/** Runs a quick action of the handler target; the promise lasts while its handler works. */
	quickAction: (event: QuickActionEvent) => Promise<void> | void,
	/** Tells the host of the grid about a click on a link of a cell; true when the host took it. */
	linkClick: (event: LinkClickEvent) => boolean,
	/** Tells the host of the grid about a button of a cell pressed. */
	cellButton: (event: CellButtonEvent) => void,
	refreshRow: (rowId: RowId) => Promise<void>,
	/** Puts the grid back as the code describes it and forgets the settings of the user. */
	resetSettings: () => Promise<void>,
	/** Resets the filter of the page the grid is in, if it has one. */
	resetFilter: () => void,
	/** The column the user writes a new row into, for a source that creates rows; null for none. */
	quickAdd: GridQuickAdd | null,
	/** Tells the host of the grid about a row the composer added. */
	rowAdded: (outcome: GridAddOutcome) => void,
};

/** The quick creation of a row in the grid: the column its text goes to and what the composer says. */
export type GridQuickAdd = {
	columnId: string,
	placeholder?: string,
};

export type RowEntry = { kind: 'row', key: RowId, row: GridRow, level: number, node: string | null };
export type GroupEntry = { kind: 'group', key: string, group: GridGroup, collapsed: boolean };
/** A row on its way: the first page of a node is asked for when one of them is shown. */
export type PendingEntry = { kind: 'pending', key: string, node: string, level: number, index: number };
/** The rest of a node, which comes with its next page; failed when its page could not be loaded. */
export type MoreEntry = { kind: 'more', key: string, node: string, level: number, rest: number, failed: boolean };
export type MoreGroupsEntry = { kind: 'more-groups', key: string };
/** The note under a row added that the filter leaves out: it goes when the rows are loaded anew. */
export type NoticeEntry = { kind: 'notice', key: string, rowId: RowId, level: number };
/** The composer of a new row, where it is going. */
export type ComposerEntry = { kind: 'composer', key: string, composer: GridComposer, level: number };

/** What the body of the table shows, row by row: the rows, the headers of the groups and what stands for the rest. */
/** What stands for the rows not shown, or with them: the placeholders, the buttons, the notes and the composer. */
export type NodeEntryKind = PendingEntry | MoreEntry | MoreGroupsEntry | NoticeEntry | ComposerEntry;
export type BodyEntry = RowEntry | GroupEntry | NodeEntryKind;
