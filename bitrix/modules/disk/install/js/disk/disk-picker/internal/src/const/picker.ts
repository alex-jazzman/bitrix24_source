import { type OrderDirectionValue, type SortableTableField } from './types';

export const StageType = Object.freeze({
	Recent: 'recent',
	Folder: 'folder',
	Sources: 'sources',
});

export const ObjectTypeFilter = Object.freeze({
	All: 'all',
	Files: 'files',
	Folders: 'folders',
});

export const FileTypeFilter = Object.freeze({
	Document: 'document',
	Spreadsheet: 'spreadsheet',
	Presentation: 'presentation',
	Board: 'board',
	Image: 'image',
	Audio: 'audio',
	Video: 'video',
	Other: 'other',
});

export const StorageType = Object.freeze({
	User: 'user',
	Common: 'common',
	Group: 'group',
	Project: 'project',
	Collab: 'collab',
	Im: 'im',
});

export const OrderField = Object.freeze({
	Name: 'name',
	CreateTime: 'createTime',
	UpdateTime: 'updateTime',
	Size: 'size',
});

export const OrderDirection = Object.freeze({
	Asc: 'asc',
	Desc: 'desc',
});

export const DEFAULT_ORDER = Object.freeze({
	field: OrderField.Name,
	direction: OrderDirection.Asc,
});

// Columns of the folder table whose header changes the server order.
export const SORTABLE_TABLE_FIELDS: readonly SortableTableField[] = Object.freeze([
	OrderField.Name,
	OrderField.Size,
	OrderField.CreateTime,
]);

// Direction of the first click on a header that is not the active one.
export const FIRST_CLICK_DIRECTION: Readonly<Record<SortableTableField, OrderDirectionValue>> = Object.freeze({
	name: OrderDirection.Asc,
	size: OrderDirection.Desc,
	createTime: OrderDirection.Desc,
});

export const EmptyReason = Object.freeze({
	Empty: 'empty',
});

export const FilePickerAction = Object.freeze({
	GetInitialStage: 'disk.api.FilePicker.getInitialStage',
	ListChildren: 'disk.api.FilePicker.listChildren',
	Search: 'disk.api.FilePicker.search',
	ResolveSelection: 'disk.api.FilePicker.resolveSelection',
	GetViewerAttributes: 'disk.api.FilePicker.getViewerAttributes',
	ListSources: 'disk.api.FilePicker.listSources',
});

// Sidebar groups of listSources, in the server order (SourceCatalogueQuery::GROUPS).
export const SourceGroupId = Object.freeze({
	Personal: 'personal',
	Common: 'common',
	Groups: 'groups',
	Collabs: 'collabs',
});

// The overview shows the first five disks of a group; "More" adds twenty at a time.
export const SourceListLimit = Object.freeze({
	Head: 5,
	Step: 20,
});

// Server accepts a disk search query of up to 255 Unicode code points after trim.
export const SourceQueryLength = Object.freeze({
	Max: 255,
});

export const CloudAction = Object.freeze({
	GetSources: 'disk.api.FilePicker.getCloudSources',
	ListFolder: 'disk.api.FilePicker.listCloudFolder',
});

// The feed of an external drive. Kept out of StageType and STAGE_TYPES on purpose:
// the host cannot request it through initialStage, only the cloud sources param opens it.
export const CLOUD_STAGE = 'cloud';

// Server-side page-size envelope (Provider::DEFAULT_PAGE_SIZE / MAX_PAGE_SIZE).
// `recent` is a bounded start selection of up to a hundred files without paging.
export const PageSize = Object.freeze({
	Default: 50,
	Max: 100,
	Recent: 100,
});

// Server accepts search queries of 3..255 Unicode code points after trim.
export const SearchQueryLength = Object.freeze({
	Min: 3,
	Max: 255,
});

export const ViewMode = Object.freeze({
	List: 'list',
	Table: 'table',
});

// Debounce for the standard filter search input, so a fast typist fires a single
// request; the actuality token still guards against races the debounce cannot.
export const SEARCH_DEBOUNCE_MS = 300;

export const SelectionMode = Object.freeze({
	Single: 'single',
	Multiple: 'multiple',
});

export const ErrorCode = Object.freeze({
	InvalidContext: 'invalid_context',
	InvalidFilter: 'invalid_filter',
	InvalidOrder: 'invalid_order',
	InvalidQuery: 'invalid_query',
	NotFound: 'not_found',
	TotalUnavailable: 'total_unavailable',
	TooManyItems: 'too_many_items',
	NotSelectable: 'not_selectable',
	AuthRequired: 'auth_required',
	ServiceError: 'service_error',
	AccessDenied: 'access_denied',
	ServiceNotConfigured: 'service_not_configured',
});

export const STAGE_TYPES: readonly string[] = Object.freeze(Object.values(StageType));
export const OBJECT_TYPE_FILTERS: readonly string[] = Object.freeze(Object.values(ObjectTypeFilter));
export const FILE_TYPE_ALIASES: readonly string[] = Object.freeze(Object.values(FileTypeFilter));
export const STORAGE_TYPES: readonly string[] = Object.freeze(Object.values(StorageType));
export const SOURCE_GROUP_IDS: readonly string[] = Object.freeze(Object.values(SourceGroupId));
