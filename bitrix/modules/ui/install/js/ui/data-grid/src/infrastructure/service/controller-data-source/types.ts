import {
	type CellAction,
	type CellCounter,
	type CellValue,
	type ColumnFilter,
	type ColumnSection,
	type CurrencyOption,
	type EnumOption,
	type GridAggregate,
	type GroupActionControl,
	type GroupTotal,
	type QuickAction,
	type UserValue,
} from '../../../model/grid/types';

export type GridColumnDto = {
	id: string,
	title: string,
	type: string,
	sortable?: boolean,
	width?: number,
	editable?: boolean,
	options?: EnumOption[],
	currencies?: CurrencyOption[],
	multiple?: boolean,
	filter?: ColumnFilter,
	lines?: number,
	view?: string,
	hidden?: boolean,
	section?: ColumnSection,
	quickAction?: QuickAction,
	renderer?: string,
	params?: { [key: string]: object | string | number | boolean | null },
	groupable?: boolean,
	emptyGroupTitle?: string,
	aggregate?: GridAggregate,
	viewer?: boolean,
	hint?: string,
	hintHtml?: boolean,
	locked?: boolean,
};

export type GroupActionDto = {
	id: string,
	title: string,
	icon?: string,
	dangerous?: boolean,
	control?: GroupActionControl,
	confirm?: string | boolean,
};

export type GridSchemaDto = {
	columns: GridColumnDto[],
	groupActions?: GroupActionDto[],
};

/** A cell action of the dictionary of an answer in format 2: the state is the row's own. */
export type CellActionDto = Omit<CellAction, 'active'>;

/** A cell action of a row in format 2: the place of the action in `cellActions` and its state. */
export type CompactCellAction = CellAction | [number, boolean];

/** The dictionaries of an answer in format 2 (Bitrix\UI\DataGrid\CompactFormat), the rows refer to by id. */
export type CompactDictionariesDto = {
	format?: number,
	users?: UserValue[],
	/** The options of enum columns the schema does not have, by column. */
	options?: { [columnId: string]: EnumOption[] },
	cellActions?: CellActionDto[],
};

export type GroupActionStepDto = CompactDictionariesDto & {
	processed: number,
	total: number,
	finished: boolean,
	cursor?: string | number | null,
	rows?: GridRowDto[],
	reload?: boolean,
	message?: string,
	errors?: string[],
	failed?: number,
	ids?: (number | string)[],
};

export type GridRowDto = {
	id: number | string,
	values: { [columnId: string]: CellValue },
	editable?: boolean,
	counters?: { [columnId: string]: CellCounter },
	actions?: { [columnId: string]: CompactCellAction[] },
	quickActions?: { [columnId: string]: boolean },
	editableCells?: { [columnId: string]: boolean },
	options?: { [columnId: string]: string[] },
	childCount?: number,
	muted?: boolean,
	selectable?: boolean,
	meta?: { [key: string]: unknown },
};

export type GridUpdateResultDto = CompactDictionariesDto & {
	row: GridRowDto,
};

/** The rows a move has changed, none when only their places have. */
export type GridMoveResultDto = CompactDictionariesDto & {
	rows: GridRowDto[],
};

export type GridAddResultDto = GridUpdateResultDto & {
	matchesFilter?: boolean,
	group?: string | number | null,
	parentId?: number | string | null,
};

export type GridPageDto = CompactDictionariesDto & {
	rows: GridRowDto[],
	totalCount?: number,
	hasMore?: boolean,
};

export type GridQueryDto = {
	page: number,
	pageSize: number,
	columns?: string[],
	/** N spares the server the count of the rows; it is Y by default. */
	withTotal?: 'Y' | 'N',
	sort?: {
		columnId: string,
		direction: string,
	},
	grouping?: {
		columnId: string,
		direction: string,
	},
	group?: string,
	tree?: 'Y',
	parentId?: number | string,
};

/** The rows of a group action: all of them, or the ids with the keys of the groups selected whole. */
export type GridSelectionDto = {
	all?: 'Y',
	ids?: Array<number | string>,
	groups?: string[],
	/** The column the keys of the groups are of. */
	grouping?: string,
};

export type GridGroupDto = {
	key: string,
	value: CellValue | null,
	count: number,
	aggregates?: { [columnId: string]: GroupTotal },
};

export type GridGroupPageDto = {
	groups: GridGroupDto[],
	totalCount?: number,
	hasMore?: boolean,
};
