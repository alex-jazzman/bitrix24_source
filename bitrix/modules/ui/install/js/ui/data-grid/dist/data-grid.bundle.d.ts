/* eslint-disable */
declare global {
	namespace BX.UI.DataGrid {
		/**
		 * A cell a module brings for the custom type. The component gets the props `column`,
		 * `value`, `rowId`, `editable` and `lines`; it has to be registered before the grid is mounted.
		 */
		type CustomCellDefinition = {
			component: BX.Vue3.Component;
			align?: CellAlign;
			tall?: boolean;
			skeleton?: (room: number, share: number) => SkeletonShape;
			lines?: number;
			filterValue?: (value: CellValue) => FilterItem | null;
			/**
			 * Runs the quick action of the type. A handler that loads something before it shows it gives
			 * a promise: the button waits until it settles, and a promise that fails says the data did not load.
			 */
			quickAction?: (event: QuickActionEvent) => void | Promise<unknown>;
		};

		type CellAlign = 'left' | 'right' | 'center';

		type SkeletonShape = {
			kind: 'line';
			width: number;
		} | {
			kind: 'user';
			width: number;
		} | {
			kind: 'users';
			count: number;
		} | {
			kind: 'pill';
			width: number;
		} | {
			kind: 'pills';
			width: number;
		} | {
			kind: 'check';
		} | {
			kind: 'square';
			size: number;
		} | {
			kind: 'stage';
			width: number;
		} | {
			kind: 'file';
			width: number;
		};

		type CellValue = string | number | boolean | string[] | MoneyValue | UserValue | UserValue[] | EnumValue | EnumValue[] | TitleValue | LinkValue | LinkValue[] | StageValue | DeadlineValue | FileValue | FileValue[] | ImageValue | ImageValue[] | ProgressValue | PercentValue | AvatarsValue | ButtonValue[] | SwitchValue | TwoLinesValue | {
			[key: string]: unknown;
		} | null;

		type UserValue = {
			id: number;
			name: string;
			avatar?: string;
			/** The profile, opened in the slider. */
			url?: string;
			type?: UserType;
			/** The job title the card view shows under the name. */
			position?: string;
		};

		/** The tone of a share: the colour of a progress chip or of the arc of a percent ring. */
		type ProgressStyle = 'default' | 'success' | 'warning' | 'alert';

		/**
		 * A percent with the tone of its share: the source decides what share is good. A plain number is a
		 * percent too; the ring view paints it in the default tone.
		 */
		type PercentValue = {
			value: number;
			style?: ProgressStyle;
		};

		/** People in two pills: the heads of a group, each with a crown, then its members. */
		type AvatarsValue = {
			heads?: UserValue[];
			members?: UserValue[];
			/** People of the pill beyond those listed, counted in «+N» with the photos left out. */
			headsMore?: number;
			membersMore?: number;
			/** What a source keeping the rows on the page sorts by, such as the number of people. */
			value?: number;
		};

		/** A button of a cell. One with a url opens it in the slider; one without tells the host of the grid. */
		type ButtonValue = {
			text: string;
			id?: string;
			url?: string;
			/** Outlined unless filled is asked for. */
			style?: 'filled' | 'outline';
		};

		/** A state shown by a switch, not changed in the cell: a label beside it and a quieter caption. */
		type SwitchValue = {
			on: boolean;
			text?: string;
			caption?: string;
			value?: number;
		};

		/** A line of text, a quieter one under it and the photos of people before both. */
		type TwoLinesValue = {
			text?: string;
			caption?: string;
			users?: UserValue[];
			/** People beyond those listed, counted in «+N» with the photos left out. */
			more?: number;
			value?: number | string;
		};

		/** One value of a cell the way the filter names it: an id and a label for the filter field. */
		type FilterItem = {
			id: string;
			label: string;
		};

		type QuickActionEvent = {
			row: GridRow;
			column: GridColumn;
			action: QuickAction;
			anchor: HTMLElement;
			/** Asks the data source for the row once more, after the action changed it. */
			refresh: () => Promise<void>;
		};

		type GridRow = {
			id: RowId;
			values: {
				[columnId: string]: CellValue;
			};
			editable?: boolean;
			counters?: {
				[columnId: string]: CellCounter;
			};
			actions?: {
				[columnId: string]: CellAction[];
			};
			/** false takes the quick action of the column away from this row, as when it is not allowed. */
			quickActions?: {
				[columnId: string]: boolean;
			};
			/** false makes a cell read-only in this row, though its column and the row are editable. */
			editableCells?: {
				[columnId: string]: boolean;
			};
			/** The options an editor offers in this row, by id, such as the statuses a task may move to. */
			options?: {
				[columnId: string]: string[];
			};
			/** The rows under this one in the tree, such as the subtasks of a task: they come when it is expanded. */
			childCount?: number;
			/** The row looks switched off, as a line that is turned off: its values are muted, it works as any other. */
			muted?: boolean;
			/**
			 * false leaves the row without a checkbox, as when the user may not change it: a click and the selection of the
			 * page do not take it. The selection of all the rows or of whole groups goes to a group action as a filter, not
			 * as ids: the source skips such rows itself.
			 */
			selectable?: boolean;
			/**
			 * Data of the row no column shows, such as its state and the rights to it for its menu (rowActions): the source
			 * gives it as it is, it is not cut to the columns shown.
			 */
			meta?: {
				[key: string]: unknown;
			};
		};

		type RowId = number | string;

		/** A counter shown in a cell next to its value, whatever the type of the cell is. */
		type CellCounter = {
			value: number;
			style?: string;
			align?: 'left' | 'right';
		};

		/** A toggle of a cell such as pin or mute, answered by the host of the grid. */
		type CellAction = {
			id: string;
			title: string;
			icon?: string;
			active: boolean;
			hoverOnly?: boolean;
			/** The action changes the order of the rows, as pinning does: the grid reloads them after it. */
			reorder?: boolean;
		};

		type GridColumn = {
			id: string;
			title: string;
			type: CellTypeValue;
			width?: number;
			sortable?: boolean;
			editable?: boolean;
			options?: EnumOption[];
			currencies?: CurrencyOption[];
			/** The value is a list of values of the column type. */
			multiple?: boolean;
			/** The field of the page filter the value of the cell can narrow the list by. */
			filter?: ColumnFilter;
			/** How many lines a cell of the column takes, 1 by default. */
			lines?: number;
			/** The lines the column came with, kept while the user wraps it from its menu. */
			defaultLines?: number;
			/** «Wrap text» turned by the user: on, the texts of the column show whole. */
			wrap?: boolean;
			/** One of the looks the column type offers, such as the user views. */
			view?: string;
			/** Left out of the grid until the user turns it on in the column settings, which reset to it. */
			hidden?: boolean;
			/**
			 * Takes the width the container has left, its own width being the least it gets: a table
			 * embedded in a text or a card spans its container. A pinned column does not grow.
			 */
			grow?: boolean;
			/** The group the column settings put the column in, as the sections of a CRM list. */
			section?: ColumnSection;
			/** A shortcut the cells of the column offer, such as adding an activity. */
			quickAction?: QuickAction;
			/** The id a module registered its own cell under, for the custom type. */
			renderer?: string;
			/** Data the module of a custom cell needs, as the server gives it. */
			params?: {
				[key: string]: object | string | number | boolean | null;
			};
			/** The rows can be grouped by the values of the column: its menu offers it, the data source gives the groups. */
			groupable?: boolean;
			/** The name of the group of the rows without a value, such as «No project». */
			emptyGroupTitle?: string;
			/**
			 * The total of the column the header of a group shows under it (GridAggregate). It is for the consumer to ask
			 * for. Sums with different codes of currency have no total, but a sum without a code is added to the others in
			 * their currency: a column in several currencies is given no total, or its totals come from the server.
			 */
			aggregate?: GridAggregate;
			/**
			 * A file of a column of files opens in ui.viewer: by the attributes the server gave it, or else by its address
			 * and name; a picture shows itself in place of the icon of its type. Without it a file is its name and link.
			 */
			viewer?: boolean;
			/** What the sign beside the title tells on hover and on focus: text, shown as it is written. */
			hint?: string;
			/**
			 * The hint is markup of the module itself and is shown as markup. Whatever the module puts in it from users
			 * or other sources it encodes on its own: the grid takes the markup as it is.
			 */
			hintHtml?: boolean;
			/** The user cannot hide the column: it stays in the grid whatever hidden and the settings of the user say. */
			locked?: boolean;
		};

		type ColumnFilter = {
			field: string;
			format: FilterFormat;
			/** Put before the id of an entity, such as CO_ for a company in the CRM client field. */
			prefix?: string;
		};

		/**
		 * A shortcut of a column. An empty cell offers it in place of the value; a filled one
		 * offers it beside the value, as a tool, only when it is marked always.
		 */
		type QuickAction = {
			id: string;
			target: QuickActionTarget;
			/** The editor kind names the action when the column gives no title. */
			title?: string;
			icon?: string;
			always?: boolean;
			/** Shown in an empty cell at all times, not only while the row is hovered. */
			visible?: boolean;
		};

		type DataGridOptions = {
			id: string;
			columns: GridColumn[];
			dataSource: GridDataSource;
			layout?: GridLayoutValue;
			density?: GridDensityValue;
			/** Where the panel of the selected rows stands: under the rows by default, or over the titles of the columns. */
			actionPanelPosition?: ActionPanelPositionValue;
			paginationMode?: PaginationModeValue;
			pageSize?: number;
			pageSizes?: number[];
			pinnedColumnIds?: string[];
			/**
			 * The order the source gives the rows in when it is asked for no sort, by a sortable column: its title shows the
			 * arrow while the user sorts by none, and a click on it turns the order round. The rows are still asked for
			 * without a sort, and a sort the user keeps in the settings comes first.
			 */
			defaultSort?: GridSort | null;
			rowActions?: (row: GridRow) => RowAction[];
			groupActions?: GroupAction[];
			emptyState?: EmptyStateOptions;
			filterId?: string;
			/** The checkboxes and the group actions; true by default. */
			selectable?: boolean;
			/** The gear of the column settings; true by default. */
			columnSettings?: boolean;
			/** The menus of the columns; true by default. */
			columnMenu?: boolean;
			/** Resizing the columns by their edges; true by default. */
			resizable?: boolean;
			/** Moving the columns by dragging their titles and from their menus; true by default. */
			movable?: boolean;
			/** The total and the paging under the rows; true by default. */
			footer?: boolean;
			/** The ears that scroll a wide table sideways; true by default, left out of a table too low for them. */
			scrollEars?: boolean;
			/** A height of its own for the viewport layout, px: a grid in a card or a popup. */
			height?: number;
			/**
			 * Keeps what the user sets up in the grid — the order, the widths, the visibility, the pinning and the wrapping
			 * of the columns, the sort and the page size — by the id of the grid; true by default.
			 */
			saveSettings?: boolean;
			/**
			 * The settings of the user rendered with the page by `\Bitrix\UI\DataGrid\UserSettings::get($id)`, null for
			 * none: the grid shows them at once and does not ask for them.
			 */
			settings?: GridSettings | null;
			/** Where the settings are kept: the user options of the portal by default. */
			settingsStorage?: GridSettingsStorage;
			/**
			 * The grid of main.ui.grid this one takes the place of: as the grid loads the settings of the user, the view
			 * the user had there is carried over once (`\Bitrix\UI\DataGrid\LegacyUserSettings`). Only for the settings
			 * the grid loads itself: a page that renders `settings` carries them over before it reads them, and with
			 * `saveSettings: false` or a `settingsStorage` of its own nothing is carried over.
			 */
			legacyGrid?: LegacyGrid;
			/** The column the rows come grouped by, unless the user changed it; the source gives the groups (fetchGroups). */
			grouping?: GridGrouping | null;
			/**
			 * The rows as a tree, unless the user changed it: true or false for a source that gives a row the count of its
			 * children and the children of a row, which makes the column settings offer the switch; none for a list.
			 */
			tree?: boolean;
			/**
			 * The quick creation of rows in the grid: the composer of a new row takes the text of the column, the source
			 * creates the row (GridDataSource.create). The composer opens by startAdding(), in a group and under a row.
			 */
			quickAdd?: GridQuickAdd;
			/**
			 * The rows change their order by the grips of a column of their own, by the mouse and by the keyboard; a row may
			 * go to another group and under another parent unless told otherwise. The source keeps the order
			 * (GridDataSource.moveRow): without it the rows are not dragged. A sorted list keeps the order of its sort.
			 * The headers of the groups get grips for a source with moveGroup; a ControllerDataSource gets them only with
			 * `groups: true`, for a controller whose source keeps the order of the groups (MovableGroupsDataSource).
			 */
			rowDrag?: boolean | RowDragOptions;
		};

		type GridDataSource = {
			/** The deepest row a page of the source may start at: the pages past it are not offered. None for no limit. */
			readonly maxOffset?: number;
			fetch(query: GridQuery, options?: GridFetchOptions): Promise<GridPage>;
			/**
			 * The groups of the rows by `query.grouping`, a page of them in the order of their values; without it
			 * the rows cannot be grouped.
			 */
			fetchGroups?(query: GridQuery, options?: GridFetchOptions): Promise<GridGroupPage>;
			/** `display` is what the editor shows for the value until the source answers, when it can tell. */
			update?(id: RowId, columnId: string, value: EditValue, display?: CellValue): Promise<GridRow>;
			/** `active` is the state a switch of the cell is to reach; a command, such as a quick action, has none. */
			cellAction?(id: RowId, columnId: string, actionId: string, active?: boolean): Promise<GridRow>;
			fetchRow?(id: RowId): Promise<GridRow>;
			/**
			 * Takes a row the host puts in the grid without a request, as by a pull event, the way the source takes its own
			 * answers, and gives the row the grid is to show: a controller reads it as its rows, a local source keeps it.
			 */
			takeRow?(row: GridRow): GridRow;
			/**
			 * Runs a group action of the schema on the selection: the ids, or all the rows of the current
			 * filter when every page is selected. Called again with the cursor until the step is finished.
			 */
			groupAction?(actionId: string, selection: GridSelection, value: GroupActionValue, cursor: string | number | null): Promise<GroupActionStep>;
			/** Keeps a row added on the page, so that sorting and paging find it, under its parent in the tree if it has one. */
			add?(row: GridRow, parentId?: RowId | null): void;
			/** Creates a row the user started in the grid and tells where it belongs (DataGridOptions.quickAdd). */
			create?(draft: GridDraft): Promise<GridAddResult>;
			remove?(id: RowId): void;
			/**
			 * Keeps the new place of a row or a block of rows dragged (DataGridOptions.rowDrag); answers with the rows that
			 * have changed, none when only their place has.
			 */
			moveRow?(move: GridRowMove): Promise<GridRow[]>;
			/** Keeps the new place of a group dragged by its header (RowDragOptions.groups). */
			moveGroup?(move: GridGroupMove): Promise<void>;
		};

		type GridQuery = {
			page: number;
			pageSize: number;
			sort: GridSort | null;
			/** The columns on screen: a source may leave the values of the others out. */
			columns?: string[];
			/**
			 * false: the grid knows the count of the rows and it cannot have changed, as for the next page; a source
			 * may skip counting them then and tell whether there is more instead. Asked for by default.
			 */
			withTotal?: boolean;
			/** The grouping of the rows, for the groups and for the rows of a group. */
			grouping?: GridGrouping | null;
			/** The key of the group whose rows are asked for. */
			group?: string;
			/**
			 * The rows shown as a tree: the rows at its top, or else the children of `parentId`. A source gives each
			 * row its count of children.
			 */
			tree?: boolean;
			parentId?: RowId;
		};

		type GridSort = {
			columnId: string;
			direction: SortDirectionValue;
		};

		/** The column the rows are grouped by, and the order of the groups by their values. */
		type GridGrouping = {
			columnId: string;
			direction: SortDirectionValue;
		};

		type GridFetchOptions = {
			/** Aborted once the grid has sent a newer load: the rows of this one would be dropped anyway. */
			signal?: AbortSignal;
		};

		type GridPage = {
			rows: GridRow[];
			/** All the rows of the list; a source may leave it out of a page asked for without it. */
			totalCount?: number;
			/** There are rows after the page; without it the grid tells by the count, or by a full page. */
			hasMore?: boolean;
		};

		type GridGroupPage = {
			groups: GridGroup[];
			/** The rows of all the groups. */
			totalCount?: number;
			/** There are groups after these: they come with the next page of the groups. */
			hasMore?: boolean;
		};

		/**
		 * A group of the rows sharing a value of the column they are grouped by. Its rows come apart, page by page,
		 * by the query of the grid narrowed to the group.
		 */
		type GridGroup = {
			/** The value of the group as the source tells it apart, '' for the rows without a value. */
			key: string;
			/** The value as a cell of the column shows it; null for the rows without a value. */
			value: CellValue | null;
			/** The rows of the group. */
			count: number;
			/** The totals of the group under the columns that have them, such as the sum of the deals. */
			aggregates?: {
				[columnId: string]: GroupTotal;
			};
		};

		type GridSelection = {
			ids: RowId[];
			isAll: boolean;
			count: number;
			/** The groups selected whole, by their keys: their rows not loaded yet are selected too. */
			groups?: string[];
			/** The grouping the keys of `groups` are of. */
			grouping?: GridGrouping | null;
		};

		type GroupActionValue = string | number | null;

		/** One step of a server group action: how far it has got and what it changed. */
		type GroupActionStep = GroupActionResult & {
			processed: number;
			total: number;
			finished: boolean;
			/** Handed back with the next step, so that the server goes on where it stopped. */
			cursor?: string | number | null;
			/** Messages about the rows the step failed on; the server may send only the first ones. */
			errors?: string[];
			/** The rows failed by this step and the ones before it, all of them. */
			failed?: number;
			/** The checked rows this step has taken, done or failed: the selection lets them go. */
			ids?: RowId[];
		};

		type GroupActionResult = {
			/** The rows the action changed, put in place as they are until the rows on screen are refreshed. */
			rows?: GridRow[];
			/** The action changed the list itself, as a deletion does: the page is loaded again. */
			reload?: boolean;
			message?: string;
			/**
			 * The selection stays as it is after the action; by default it is let go. With `reload` the rows the load does
			 * not bring again are let go anyway.
			 */
			keepSelection?: boolean;
			/**
			 * Unchecks only these rows, as the ones the action has done, and keeps the rest checked. A selection of all the
			 * rows or of groups whole is let go as a whole: it has no rows to leave out.
			 */
			deselectIds?: RowId[];
		};

		/** A row the user starts in the grid: the values of its fields and where it goes. */
		type GridDraft = {
			values: {
				[columnId: string]: EditValue;
			};
			display?: {
				[columnId: string]: CellValue;
			};
			/** The group it is added to, whose value the source gives the row. */
			group?: {
				columnId: string;
				key: string;
				value: CellValue | null;
			};
			parentId?: RowId;
		};

		type GridAddResult = GridAddPlacement & {
			row: GridRow;
		};

		/**
		 * Where a row added to the grid belongs, as the source knows it: the group of the grouping of the grid, the row it
		 * is a child of in the tree, and whether the filter and the query of the grid find it at all.
		 */
		type GridAddPlacement = {
			/** The key of its group; the grid tells it by the value of the column grouped by when the source does not. */
			group?: string | null;
			parentId?: RowId | null;
			/** false: the filter of the page leaves the row out, it is shown until the rows are loaded anew. */
			matchesFilter?: boolean;
		};

		/**
		 * A row, or a block of rows, put next to another one of the same list: of the list, of a group or of the children of
		 * a parent. Without the neighbour the rows go first in the list of their group or parent, such as a group that has
		 * no rows.
		 */
		type GridRowMove = {
			id: RowId;
			/** The rows moved together, in the order of the list, the row dragged among them; none for that row alone. */
			ids?: RowId[];
			targetId: RowId | null;
			position: RowMovePosition;
			/** The group it goes to when the rows are grouped, and the value the row takes in it, as of GridDraft. */
			group?: {
				columnId: string;
				key: string;
				value: CellValue | null;
			};
			/** Its parent when the rows are a tree; null for the top of the tree. */
			parentId?: RowId | null;
		};

		type RowMovePosition = 'before' | 'after';

		/** A group put before or after another one of the same grouping; without the neighbour it goes first. */
		type GridGroupMove = {
			columnId: string;
			key: string;
			targetKey: string | null;
			position: RowMovePosition;
		};

		type RowAction = {
			id: string;
			title: string;
			icon?: string;
			isDangerous?: boolean;
			onClick: (row: GridRow) => void;
		};

		/**
		 * An action on the selected rows. An action with onClick runs on the page; one without it came
		 * from the schema of the server and goes to the data source, in steps with a progress bar when
		 * the selection is large.
		 */
		type GroupAction = {
			id: string;
			title: string;
			icon?: string;
			isDangerous?: boolean;
			control?: GroupActionControl;
			/** A question to confirm first; true asks the common one. A dangerous action asks by default. */
			confirm?: string | boolean;
			onClick?: (selection: GridSelection, value: GroupActionValue) => void | Promise<GroupActionResult | void>;
		};

		/** What a group action asks for before it runs: a stage to move to, a user to assign, a date. */
		type GroupActionControl = {
			type: 'enum';
			options: {
				id: string;
				text: string;
			}[];
		} | {
			type: 'user';
		} | {
			type: 'date';
			withTime?: boolean;
		};

		/**
		 * No rows: the query found none. `noData` is for a list the filter of the page does not narrow, which has no rows
		 * at all, as «Create the first deal»; without it the grid says the same in both cases.
		 */
		type EmptyStateOptions = EmptyStateView & {
			noData?: EmptyStateView;
			/** The list the filter of the page found nothing in offers to reset the filter; true by default. */
			resetFilter?: boolean;
		};

		/** The quick creation of a row in the grid: the column its text goes to and what the composer says. */
		type GridQuickAdd = {
			columnId: string;
			placeholder?: string;
		};

		/** What a row may change being dragged, and whether the groups are dragged too; all are allowed by default. */
		type RowDragOptions = {
			changeParent?: boolean;
			changeGroup?: boolean;
			/**
			 * The headers of the groups get grips, for a source that keeps the order of the groups (moveGroup); by default for
			 * any such source but a ControllerDataSource, which needs it told.
			 */
			groups?: boolean;
		};

		type GridReloadOptions = {
			/**
			 * Keeps the rows checked that the load brings again, as after a change made outside the grid; the rest are let go,
			 * since the selection is of the rows on screen. A selection of all the rows stays, of groups whole — the groups that
			 * come again. False by default: a reload lets the selection go.
			 */
			keepSelection?: boolean;
		};

		/** How a row is asked for anew (DataGrid.refreshRow). */
		type GridRefreshOptions = {
			/** A row the source has not (the error NOT_FOUND) goes from the table, as by removeRow; else the error goes on. */
			removeMissing?: boolean;
		};

		type RowRefreshOutcomeValue = typeof RowRefreshOutcome[keyof typeof RowRefreshOutcome];

		/**
		 * Where the grid has put a row added: the host decides what to tell the user, the grid only shows the row. A row
		 * of a collapsed group or one out of the rows loaded is not seen; show() opens its group and scrolls to it.
		 */
		type GridAddOutcome = {
			row: GridRow;
			/** The row is shown in the list now, the grid has scrolled to it. */
			visible: boolean;
			/** The group it went to and its title as the header shows it; null for a list not grouped. */
			group: GridGroup | null;
			groupTitle: string | null;
			parentId: RowId | null;
			matchesFilter: boolean;
			/** Shows a row not seen, null when there is no way to: it is out of the rows loaded. */
			show: (() => Promise<void>) | null;
		};

		/** The place of the composer of a new row: on top of the list, of a group or of the children of a row. */
		type GridComposer = {
			group?: string;
			parentId?: RowId;
		};

		type GridHighlightOptions = {
			/** Scrolls the row into sight unless it is seen already. */
			reveal?: boolean;
		};

		/**
		 * What the grid shows, as getQuery() tells it: a copy, which changes nothing in the grid. While a load is under way,
		 * what the load asks for.
		 */
		type GridQueryState = {
			/** The first page of the rows shown; the rows by groups come from the first page of the groups. */
			page: number;
			/** The last page shown: past `page` after «Show more», in a feed, and for the pages of the groups loaded. */
			lastPage: number;
			pageSize: number;
			sort: GridSort | null;
			/** The ids of the columns on screen, in their order. */
			columns: string[];
			grouping: GridGrouping | null;
			tree: boolean;
			/** All the rows of the list, as the last load counted them. */
			totalCount: number;
		};

		type ControllerDataSourceOptions = {
			/** Sent with every request, such as the company whose deals a card lists. */
			params?: {
				[name: string]: string | number | boolean;
			};
			/**
			 * The schema as `<controller>.schema` gives it, rendered with the page: the first fetchSchema answers
			 * with it without a request, so that the grid asks for its first rows at once.
			 */
			schema?: GridSchemaDto;
		};

		type ArrayDataSourceOptions = {
			/** The columns of the grid: an edited value is stored the way its cell shows it, and totals are summed. */
			columns?: GridColumn[];
		};

		type ArrayRow = GridRow & {
			parentId?: RowId | null;
		};

		/** What a cell asks of the grid it is in. */
		type CellHost = {
			/**
			 * A button of the cell pressed: one with a url opens as a link of a cell does, the rest go to the host of
			 * the grid as DataGridEvent.CellButton, as the buttons of the buttons type do.
			 */
			pressButton: (press: CellButtonPress) => void;
			/** Asks the data source for a row once more, after something in the cell changed it. */
			refreshRow: (rowId: RowId) => Promise<void>;
		};

		type CellButtonPress = {
			rowId: RowId;
			column: GridColumn;
			button: ButtonValue;
			/** The id of the button when the button has none, such as its place in the cell. */
			buttonId?: string;
			/** The button pressed, for a popup to stand by. */
			anchor: HTMLElement;
			/** The click, for a link opened with a modifier key to go to a new tab. */
			event?: MouseEvent | null;
		};

		/**
		 * What vHint shows, or nothing; the same shape suits the v-b-tooltip directive of ui.system. With html the content
		 * is markup and is shown as markup: only markup the code itself vouches for goes there.
		 */
		type HintValue = {
			content: string;
			position: 'top' | 'bottom';
			showDelay: number;
			maxWidth: number;
			html?: boolean;
		} | '';

		/** A button of a cell pressed, one without a url: the host of the grid runs it. */
		type CellButtonEvent = {
			row: GridRow;
			column: GridColumn;
			button: ButtonValue;
			/** The id of the button, or its place in the cell when it has none. */
			buttonId: string;
			/** The button pressed, or the «•••» button for one of its menu, for a popup to stand by. */
			anchor: HTMLElement;
			/** Asks the data source for the row once more, after the button changed it. */
			refresh: () => Promise<void>;
		};

		/**
		 * What the grid shows around the rows. A full list keeps everything; a table embedded in
		 * a text, a chat or a card leaves out what it has no use for.
		 */
		type GridFeatures = {
			/** The checkboxes, the selection by a click on a row and the panel of the group actions. */
			selectable: boolean;
			/** The gear of the column settings over the row menus. */
			columnSettings: boolean;
			/** The menu of a column: sorting, pinning, hiding and wrapping. */
			columnMenu: boolean;
			/** The widths of the columns change by dragging their edges. */
			resizable: boolean;
			/** The columns move by dragging their titles and from their menus, each within its part: pinned or not. */
			movable: boolean;
			/** The total and the paging under the rows. */
			footer: boolean;
			/** The rows have menus of their own. */
			rowMenu: boolean;
			/** The ears that scroll a wide table sideways; a table too low for them goes without anyway. */
			scrollEars: boolean;
			/** The source gives the rows as a tree: the column settings offer to show them so. */
			tree: boolean;
		};

		/** The link of a cell clicked: the name of an item or a link to one. */
		type LinkClickEvent = {
			rowId: RowId;
			column: GridColumn;
			url: string;
		};

		class DataGrid extends BX.Event.EventEmitter {
			static registerCellType(renderer: string, definition: CustomCellDefinition): void;
			constructor(options: DataGridOptions);
			mount(container: HTMLElement): void;
			/**
			 * Puts the grid back as the code describes it — the columns, their widths and wrapping, the sort and the page
			 * size — and forgets the settings of the user.
			 */
			resetSettings(): Promise<void>;
			resetFilter(): void;
			/**
			 * A load that fails tells the user itself and leaves the rows as they were. The selection is let go unless
			 * `keepSelection` keeps the rows checked that come again (GridReloadOptions).
			 */
			reload(options?: GridReloadOptions): Promise<void>;
			/**
			 * The rows of another source of the same kind, such as the deals of another company: the grid stays, with
			 * the settings of the user, and its rows stand until the new ones come, from the first page, as after the
			 * filter. A source that can do other things (create, groups) asks for a new grid.
			 */
			setDataSource(dataSource: GridDataSource): Promise<void>;
			/**
			 * Asks the data source for one row once more; a source, or a server, that cannot do it reloads the page. The row
			 * shows it is being asked for, to a screen reader as well. Its answer is dropped when it is older than the row on
			 * screen: the rows were loaded anew after it was asked for, or the row came by a later request — a later refresh of
			 * it, a save of its cell, replaceRow() or setCellValue(). The cells the user is editing or saving keep their values.
			 * A row the source has not is an error unless `removeMissing` takes it from the table.
			 */
			refreshRow(rowId: RowId, options?: GridRefreshOptions): Promise<RowRefreshOutcomeValue>;
			/**
			 * Puts a row in place of the one on screen without asking the source, as one a pull event brings, in the form
			 * Row::toArray() gives it: the source takes it as its own answers (GridDataSource.takeRow). It is newer than any
			 * answer on its way; the cells the user is editing or saving keep their values. False when the row is not on screen.
			 */
			replaceRow(row: GridRow): boolean;
			/** The value of one cell of a row on screen without asking the source, as a counter by a pull event (replaceRow). */
			setCellValue(rowId: RowId, columnId: string, value: CellValue): boolean;
			/** Opens the editor of a cell, as a new row asks for its name. */
			editCell(rowId: RowId, columnId: string): void;
			removeRow(rowId: RowId): void;
			/**
			 * Shows a row added outside the grid, as one made in a slider: on top of its group, of the children of its parent
			 * or of the list, marked until the rows are loaded anew (feature/add-row). `placement` tells where the row
			 * belongs as the source knows it; the group is told by the value of the column grouped by otherwise. The grid
			 * tells nothing to the user itself: the outcome, also sent as the rowAdded event, says whether the row is seen
			 * and shows it if it is not, the host notifies the user as it finds fit.
			 */
			addRow(row: GridRow, placement?: GridAddPlacement): Promise<GridAddOutcome>;
			/** Opens the composer of a new row on top of the list, of a group or of the children of a row (quickAdd). */
			startAdding(composer?: GridComposer): Promise<void>;
			/**
			 * Loads a page of the list in place of the rows, as the pages of the footer do, the page on screen too; the
			 * selection goes. The count of the rows is asked anew: a page past the end gives way to the last one there is,
			 * a number below one is the first page. A feed and the rows by groups have no pages to go to: they stay as they
			 * are. A tree goes through the pages of its top rows. True once the rows of the page are shown; false when there
			 * are no pages, when the load failed, which the grid tells the user itself and leaves the rows as they were, or
			 * when a newer load has taken its place.
			 */
			goToPage(page: number): Promise<boolean>;
			/**
			 * Flashes a row of the table, as the grid flashes a row it has changed itself; `reveal` scrolls it into sight
			 * at once, as a row just added. False for a row the table does not show: one not loaded, or in a collapsed group
			 * or under a collapsed parent (getRowIds).
			 */
			highlightRow(rowId: RowId, options?: GridHighlightOptions): boolean;
			/** The ids of the rows the table shows, in their order: those of collapsed groups and parents aside. */
			getRowIds(): RowId[];
			/** What the rows on screen are asked for by: the pages, the sort, the columns. A copy, it changes nothing. */
			getQuery(): GridQueryState;
			getSelection(): GridSelection;
			clearSelection(): void;
			/**
			 * Unchecks the rows, as the ones an operation of the host has done, and keeps the rest checked. A selection of all
			 * the rows or of groups whole is let go as a whole: it has no rows to leave out.
			 */
			deselectRows(ids: RowId[]): void;
			/**
			 * Makes the group actions unavailable while the host runs an operation of its own, one started in another tab
			 * as well: their buttons are disabled and the panel says why, to the screen reader too. `reason` is plain text in
			 * place of the common one. The selection stays free; an action already under way goes on.
			 */
			setGroupActionsLocked(locked: boolean, reason?: string): void;
			isGroupActionsLocked(): boolean;
			setLayout(layout: GridLayoutValue): void;
			setDensity(density: GridDensityValue): void;
			setActionPanelPosition(position: ActionPanelPositionValue): void;
			/** What the grid shows when it has no rows; it may be changed while the list is empty, too. */
			setEmptyState(emptyState: EmptyStateOptions): void;
			/** Groups the rows by a column, or lists them again with null, and loads them anew. */
			setGrouping(grouping: GridGrouping | null): Promise<void>;
			getGrouping(): GridGrouping | null;
			/** Shows the rows as a tree or as a list, for a source that gives the rows as a tree (the option tree). */
			setTree(isTree: boolean): Promise<void>;
			isTree(): boolean;
			setPaginationMode(mode: PaginationModeValue): Promise<void>;
			/** A group action under way stops after its step, it has no grid to show its progress any more. */
			destroy(): void;
		}

		const CellType: Readonly<{
			Text: "text";
			Title: "title";
			Number: "number";
			Percent: "percent";
			Money: "money";
			Date: "date";
			DateTime: "datetime";
			Boolean: "boolean";
			Enum: "enum";
			User: "user";
			Users: "users";
			Link: "link";
			Tags: "tags";
			Phone: "phone";
			Email: "email";
			Stage: "stage";
			Deadline: "deadline";
			File: "file";
			Image: "image";
			Progress: "progress";
			Avatars: "avatars";
			Buttons: "buttons";
			Switch: "switch";
			TwoLines: "twolines";
			Custom: "custom";
		}>;

		const SortDirection: Readonly<{
			Asc: "asc";
			Desc: "desc";
		}>;

		const GridLayout: Readonly<{
			Viewport: "viewport";
			Inline: "inline";
		}>;

		const GridDensity: Readonly<{
			Large: "l";
			Medium: "m";
		}>;

		/** Where the panel of the selected rows stands: under the rows, or over the titles of the columns. */
		const ActionPanelPosition: Readonly<{
			Bottom: "bottom";
			Top: "top";
		}>;

		const PaginationMode: Readonly<{
			Pages: "pages";
			Infinite: "infinite";
		}>;

		/**
		 * How a refresh of one row ended: the row came anew, it was gone and went from the table, the source could not give
		 * one row and the page came anew instead, or the answer was dropped as older than the row on screen.
		 */
		const RowRefreshOutcome: Readonly<{
			Refreshed: "refreshed";
			Removed: "removed";
			Reloaded: "reloaded";
			Dropped: "dropped";
		}>;

		/**
		 * The grid in a Vue app: a DataGrid of the options, mounted in the element of the component and destroyed with it.
		 * The grid is an app of its own, with a Pinia of its own: the stores and the provides of the host do not reach it.
		 *
		 * The grid takes its options once. A new value of an option makes a new grid, as new columns do; a new object of
		 * the same values makes none, so the options may be written in the template. A new source of the same kind alone,
		 * such as the deals of another company, goes to the grid there is (setDataSource): its rows stand until the new
		 * ones come, with no placeholders of a grid just made; a new empty state goes to the grid there is as well
		 * (setEmptyState). What changes on the go goes through the grid itself:
		 * getGrid() of the component, or the grid the ready event gives.
		 *
		 * The events of the grid come as the grid gives them, a BaseEvent: event.getData(), and event.preventDefault() on
		 * the click of a link the host opens itself.
		 */
		const DataGridComponent: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			options: {
				type: BX.Vue3.PropType<DataGridOptions>;
				required: true;
			};
		}>, {
			instance: {
				grid: DataGrid | null;
			};
		}, {}, {}, {
			getGrid(): DataGrid | null;
			createGrid(): void;
			destroyGrid(): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, string[], string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			options: {
				type: BX.Vue3.PropType<DataGridOptions>;
				required: true;
			};
		}>> & Readonly<{
			[x: `on${Capitalize<string>}`]: ((...args: any[]) => any) | undefined;
		}>, {}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

		/**
		 * Rows of a grid served by a module controller extending Bitrix\UI\DataGrid\Controller\GridController:
		 * `<controller>.schema` gives the columns, `<controller>.list` gives a page of typed rows,
		 * `<controller>.row` gives a single row. A row the source answers with carries the columns
		 * the last page was asked for. Once the source knows the schema, it asks for the rows in the compact
		 * format, where people, options and cell actions repeated over the rows come once, and expands them.
		 */
		class ControllerDataSource implements GridDataSource {
			/** The controller refuses a page that starts deeper (Bitrix\UI\DataGrid\Query::MAX_OFFSET). */
			readonly maxOffset: number;
			constructor(controller: string, options?: ControllerDataSourceOptions);
			fetch(query: GridQuery, options?: GridFetchOptions): Promise<GridPage>;
			/** Creates a row the user started in the grid and tells where it belongs (GridController::createAction). */
			create(draft: GridDraft): Promise<GridAddResult>;
			/**
			 * Keeps the new place of a row or a block of rows dragged (GridController::moveAction); answers with the rows that
			 * have changed.
			 */
			moveRow(move: GridRowMove): Promise<GridRow[]>;
			/** Keeps the new place of a group dragged by its header (GridController::moveGroupAction). */
			moveGroup(move: GridGroupMove): Promise<void>;
			/** The groups of the rows by the grouping of the query, a page of them (GridController::groupsAction). */
			fetchGroups(query: GridQuery, options?: GridFetchOptions): Promise<GridGroupPage>;
			fetchRow(id: RowId): Promise<GridRow>;
			/**
			 * A row the host has, as Row::toArray() gives it, read as the rows of the controller are: the option ids and the
			 * people met in earlier answers are expanded, as in a compact answer.
			 */
			takeRow(row: GridRow): GridRow;
			update(id: RowId, columnId: string, value: EditValue): Promise<GridRow>;
			cellAction(id: RowId, columnId: string, actionId: string, active?: boolean): Promise<GridRow>;
			fetchColumns(): Promise<GridColumn[]>;
			/** The columns and the group actions the server declares for the grid. */
			fetchSchema(): Promise<Schema>;
			groupAction(actionId: string, selection: GridSelection, value: GroupActionValue, cursor: string | number | null): Promise<GroupActionStep>;
		}

		/**
		 * Rows kept on the page: a table embedded in a text or a chat has its data at hand and
		 * needs no controller. Sorting and paging happen here, rows are added and removed here,
		 * and an edited value is stored the way the cell shows it.
		 */
		class ArrayDataSource implements GridDataSource {
			constructor(rows: GridRow[], options?: ArrayDataSourceOptions);
			/** A row added outside the grid; one of the tree keeps its parent, told or of the row itself. */
			add(row: GridRow, parentId?: RowId | null): void;
			remove(id: RowId): void;
			setRows(rows: GridRow[]): void;
			fetch(query: GridQuery): Promise<GridPage>;
			/**
			 * The groups of the rows by the values of a column, in the order of the values; the rows without a value go
			 * last. Shown as a tree, a group counts the rows at the top of the tree.
			 */
			fetchGroups(query: GridQuery): Promise<GridGroupPage>;
			/**
			 * A row out of the fields of the composer: the next id, the value of the group it goes to and its parent. The rows
			 * of the array have no filter of the page, so it is always found.
			 */
			create(draft: GridDraft): Promise<GridAddResult>;
			/**
			 * Puts a row, or a block of rows in the order of their ids, next to the neighbour in the array, or before the first
			 * row of the group and the parent they go to. The rows going to another group take its value, their children keep
			 * their own; the rows changed so are given back.
			 */
			moveRow(move: GridRowMove): Promise<GridRow[]>;
			/**
			 * Puts a group before or after another one of the same column, or first. The order is kept for the column and goes
			 * before the order of the values whatever the direction; the groups that come later go after it.
			 */
			moveGroup(move: GridGroupMove): Promise<void>;
			update(id: RowId, columnId: string, value: EditValue, display?: CellValue): Promise<GridRow>;
			/**
			 * A row it has not is gone, as the controller tells it: NOT_FOUND. Ids match by their text, as the grid finds
			 * the row on screen: a row it has must not be taken for gone and removed for the type of its id.
			 */
			fetchRow(id: RowId): Promise<GridRow>;
			/** Keeps a row the host puts in the grid in place of its own, under the same parent, so that a reload finds it. */
			takeRow(row: GridRow): GridRow;
		}

		/**
		 * The avatar of a user framed by the type: a guest of a collab in green, an extranet user
		 * in orange. Hovering the avatar of a user of the portal shows the profile balloon.
		 */
		const UserAvatar: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			user: {
				type: BX.Vue3.PropType<UserValue>;
				required: true;
			};
			size: {
				type: NumberConstructor;
				default: number;
			};
		}>, {
			PERSON_PATH: string;
			RING_PATH: string;
		}, {}, {
			avatar(): AvatarView;
		}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			user: {
				type: BX.Vue3.PropType<UserValue>;
				required: true;
			};
			size: {
				type: NumberConstructor;
				default: number;
			};
		}>> & Readonly<{}>, {
			size: number;
		}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

		/**
		 * The grid of a cell a module registers (DataGrid.registerCellType), for the setup of its component: the cell tells
		 * the page of its buttons and refreshes its row through it, as the cells of the grid do.
		 */
		function useCellHost(): CellHost;

		/**
		 * A hint of the grid: a short text shown after a pause. The full wording with the value
		 * belongs to the aria-label of the element, the hint only names the action.
		 */
		function hint(content: string, position?: 'top' | 'bottom'): HintValue;

		/**
		 * A hint of the grid, the value of hint(). It waits out the pause of the grid and does not come up
		 * while a menu of the grid is open: the menu the element has just opened would be covered by it.
		 */
		const vHint: BX.Vue3.Directive<HTMLElement, HintValue>;

		/**
		 * The whole text of an element cut by an ellipsis or by its lines, in the native title of the element. The title
		 * is there only while the text is cut: a text that fits has none, and the check runs on the gesture itself, as
		 * the pointer comes or the focus, since a column may be widened at any time.
		 *
		 * The value of the directive is an extra text the title always carries under the cut one, such as the description
		 * of a name that has no line of its own; false takes the title off where another hint of the element shows the
		 * whole text. A chip and a button cut their text inside them: the title measures that part.
		 */
		const vOverflowHint: BX.Vue3.Directive<HTMLElement, string | false | undefined>;

		const DataGridEvent: Readonly<{
			SelectionChange: "selectionChange";
			QuickAction: "quickAction";
			/** A link of a cell is clicked: the default opens it in the slider, a listener may take it instead. */
			LinkClick: "linkClick";
			/** A button of a cell without a url is pressed: the host of the grid runs it. */
			CellButton: "cellButton";
			/** A row is added by addRow() or the composer: the data is GridAddOutcome, the host tells the user if it wants. */
			RowAdded: "rowAdded";
			/** The rows are grouped by another column, or not, or shown as a tree or a list: `{ grouping, tree }`. */
			GroupingChange: "groupingChange";
		}>;

		/** The looks of a percent column: the number alone, or a ring of the share before it. */
		const PercentView: Readonly<{
			Text: "text";
			Ring: "ring";
		}>;

		/**
		 * The looks of a user cell: the name next to the avatar, a pill that narrows the list
		 * by the user as in the old CRM grid, the avatar alone and a card with the job title.
		 */
		const UserView: Readonly<{
			Name: "name";
			Pill: "pill";
			Avatar: "avatar";
			Card: "card";
		}>;
	}
}

type MoneyValue = {
	amount: number;
	currency?: string;
	text: string;
	/** The text in pieces, so the cell draws the sign of the currency quieter; their texts make the text. */
	parts?: MoneyPart[];
};

/** A piece of the text of a sum: the amount, or the sign of its currency with the space beside it. */
type MoneyPart = {
	text: string;
	currency?: boolean;
};

type UserType = 'employee' | 'collaber' | 'extranet';

type EnumValue = {
	id: string;
	text: string;
	style: string;
};

type TitleValue = LinkValue & {
	/** A field of the item under its name, such as the type of a deal; it takes the place of the description. */
	property?: string;
	/** A text of the item under its name, such as the description of a task. */
	description?: string;
	badges?: BadgeValue[];
	note?: TitleNoteValue;
};

type LinkValue = {
	text: string;
	url?: string;
	/** The id of the entity behind the link, for a filter by it. */
	id?: number | string;
	/** The picture of the entity before the text, such as the image of the project of a task. */
	image?: ImageValue;
	/**
	 * A link of a list quieter than the main one, such as the company under the contact of a client:
	 * smaller, in a quiet colour until hovered.
	 */
	secondary?: boolean;
};

type ImageValue = {
	src: string;
	alt?: string;
};

/**
 * A badge after the name: a label of the style, or, with an icon of ui.icon-set, the icon alone, the text
 * being its hint and its accessible name.
 */
type BadgeValue = {
	text: string;
	style: string;
	icon?: string;
	tone?: BadgeTone;
};

/** How an icon badge is painted: the quiet colour of the marks, or the gradient of a warning. */
type BadgeTone = 'default' | 'warning';

/**
 * The last line of a name: the value of a field in a chip, with the icon of the field. The caption of the field
 * is not shown: it goes into the hint, before the hint of the source, and is read with the value.
 */
type TitleNoteValue = {
	caption: string;
	text: string;
	/** A style of ui.system.label, drawn as the chip of the same look (lib/chip-design). */
	style: string;
	hint?: string;
	/** An icon of ui.icon-set outline naming the field, such as Outline.PHONE_UP. */
	icon?: string;
};

type StageValue = {
	id: string;
};

type DeadlineValue = {
	value: number | null;
	state: DeadlineState;
	withTime?: boolean;
	/** The text as the list of the source writes it; without it the cell formats the date. */
	text?: string;
	/** The colour as the list of the source gives it; without it the state colours the chip. */
	style?: DeadlineStyle;
	size?: DeadlineSize;
};

type DeadlineState = 'overdue' | 'today' | 'soon' | 'none' | 'done';

/** The tinted colours a source may give its deadline chip, values of LabelStyle of ui.system.label. */
type DeadlineStyle = 'tinted' | 'tintedSuccess' | 'tintedWarning' | 'tintedAlert' | 'tintedNoAccent';

/** The size of the deadline chip: xs by default, s for the chip a source draws in its own list. */
type DeadlineSize = 'xs' | 's';

type FileValue = {
	name: string;
	size?: number;
	url?: string;
	previewUrl?: string;
	/** The data attributes ui.viewer opens the file by, as the server builds them (GridColumn.viewer). */
	viewer?: {
		[attribute: string]: string;
	};
};

type ProgressValue = {
	value: number;
	style?: BX.UI.DataGrid.ProgressStyle;
	/** Items done out of all, such as the checklist of a task: shown as 3/5 in place of the percent. */
	done?: number;
	total?: number;
};

type CellTypeValue = typeof BX.UI.DataGrid.CellType[keyof typeof BX.UI.DataGrid.CellType];

type EnumOption = {
	id: string;
	text: string;
	style: string;
	semantics?: 'process' | 'success' | 'failure';
	/** #RRGGBB of the option itself, such as a CRM stage colour. */
	color?: string;
};

type CurrencyOption = {
	id: string;
	title: string;
};

type FilterFormat = 'user' | 'enum' | 'select' | 'string' | 'boolean' | 'entity';

type ColumnSection = {
	id: string;
	title: string;
};

/**
 * editor opens the editor of the cell, server asks the data source through cellAction,
 * handler leaves it to the module of the cell type or to whoever listens to the grid.
 */
type QuickActionTarget = 'editor' | 'server' | 'handler';

/**
 * How the header of a group totals a column: sum, the sum of the numbers or the sums, shown at all times; people,
 * the people of a column of users, their photos in the header of a collapsed group; distribution, the rows by the
 * values of a list column, a bar in the header of a collapsed group.
 */
type GridAggregate = 'sum' | 'people' | 'distribution';

type SortDirectionValue = typeof BX.UI.DataGrid.SortDirection[keyof typeof BX.UI.DataGrid.SortDirection];

/** A total of a group under its column: a sum as a cell shows it, the people, or the rows by the values. */
type GroupTotal = BX.UI.DataGrid.CellValue | PeopleTotal | DistributionTotal;

/**
 * The people of a group in a column of users: the busiest of them first, as many as the header of the group shows,
 * and how many different people its rows have in all.
 */
type PeopleTotal = {
	users: BX.UI.DataGrid.UserValue[];
	count: number;
};

/** The rows of a group by the values of a list column, in the order of its options. */
type DistributionTotal = {
	items: DistributionItem[];
};

/** A value of a list column and the rows of the group that have it. */
type DistributionItem = EnumValue & {
	count: number;
};

/**
 * What an editor sends to the data source: the raw value, not the formatted one. A date goes as the noon
 * of its day in the server zone, a date with time as its moment, both in unix seconds.
 */
type EditValue = string | number | boolean | {
	amount: number;
	currency: string;
} | null;

type GridLayoutValue = typeof BX.UI.DataGrid.GridLayout[keyof typeof BX.UI.DataGrid.GridLayout];

type GridDensityValue = typeof BX.UI.DataGrid.GridDensity[keyof typeof BX.UI.DataGrid.GridDensity];

type ActionPanelPositionValue = typeof BX.UI.DataGrid.ActionPanelPosition[keyof typeof BX.UI.DataGrid.ActionPanelPosition];

type PaginationModeValue = typeof BX.UI.DataGrid.PaginationMode[keyof typeof BX.UI.DataGrid.PaginationMode];

/** What the grid shows in place of the rows it has none of. */
type EmptyStateView = {
	title?: string;
	description?: string;
	/** A name of ui.system.illustration; the empty search by default. */
	illustration?: string;
	actionText?: string;
	onAction?: () => void;
	/**
	 * A Vue component in place of the illustration, the texts and the button. It gets the prop `filtered`: the
	 * filter of the page narrows the list.
	 */
	component?: BX.Vue3.Component;
};

/**
 * What a user has set up in a grid, as overrides of the grid the code describes: only what the user changed is
 * there. A column the code adds later comes in as the code has it.
 */
type GridSettings = {
	/** The ids of the columns in the order the user put them in. */
	order?: string[];
	pinned?: string[];
	/** Shown or hidden, for the columns the user turned on or off. */
	visible?: {
		[columnId: string]: boolean;
	};
	/** «Wrap text», for the columns the user turned it for. */
	wrap?: {
		[columnId: string]: boolean;
	};
	widths?: {
		[columnId: string]: number;
	};
	/** Null for the sort the user took away. */
	sort?: BX.UI.DataGrid.GridSort | null;
	pageSize?: number;
	/** Null for the grouping the user took away. */
	grouping?: BX.UI.DataGrid.GridGrouping | null;
	/** The keys of the groups the user collapsed, of the grouping they are of. */
	collapsed?: string[];
	/** The rows shown as a tree, or as a list, against what the code has. */
	tree?: boolean;
};

/** Where a grid keeps the settings of the user, by the id of the grid. */
type GridSettingsStorage = {
	load: (gridId: string) => Promise<GridSettings | null>;
	save: (gridId: string, settings: GridSettings) => Promise<void>;
	/** Saves as the page is left, when a request would be cut short; save does it otherwise. */
	saveOnLeave?: (gridId: string, settings: GridSettings) => void;
	reset: (gridId: string) => Promise<void>;
};

/** The grid of main.ui.grid a grid takes the place of, to carry the view of the user over from. */
type LegacyGrid = {
	id: string;
	/** Ids and sort keys of the old columns => ids of the columns; a column of the same id needs none. */
	columnMap?: {
		[legacyId: string]: string;
	};
};

type GridSchemaDto = {
	columns: GridColumnDto[];
	groupActions?: GroupActionDto[];
};

type GridColumnDto = {
	id: string;
	title: string;
	type: string;
	sortable?: boolean;
	width?: number;
	editable?: boolean;
	options?: EnumOption[];
	currencies?: CurrencyOption[];
	multiple?: boolean;
	filter?: BX.UI.DataGrid.ColumnFilter;
	lines?: number;
	view?: string;
	hidden?: boolean;
	section?: ColumnSection;
	quickAction?: BX.UI.DataGrid.QuickAction;
	renderer?: string;
	params?: {
		[key: string]: object | string | number | boolean | null;
	};
	groupable?: boolean;
	emptyGroupTitle?: string;
	aggregate?: GridAggregate;
	viewer?: boolean;
	hint?: string;
	hintHtml?: boolean;
	locked?: boolean;
};

type GroupActionDto = {
	id: string;
	title: string;
	icon?: string;
	dangerous?: boolean;
	control?: BX.UI.DataGrid.GroupActionControl;
	confirm?: string | boolean;
};

type Schema = {
	columns: BX.UI.DataGrid.GridColumn[];
	groupActions: BX.UI.DataGrid.GroupAction[];
};

/** An avatar as the template draws it, worked out of the user once. */
type AvatarView = {
	user: BX.UI.DataGrid.UserValue;
	classes: string[];
	style: {
		[property: string]: string;
	};
	/** A guest of a collab and an extranet user are drawn smaller inside a ring of their colour. */
	isFramed: boolean;
	photo: string;
	initials: string;
	/** The mask cutting the photo round, unique on the page. */
	maskId: string;
};

export {};
