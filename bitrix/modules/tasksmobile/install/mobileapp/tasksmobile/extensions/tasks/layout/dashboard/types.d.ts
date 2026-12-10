/**
 * Why the list of the screen came back empty, as far as the filter can tell. The screen turns the
 * answer into a text and a picture, see `tasks/layout/dashboard/filter-mode/empty-list-case`.
 */
export type DashboardEmptyListCase = {
	id: string,
	/** Name of the preset that found nothing, in the mode of presets. */
	presetName?: string,
};

/** Where in the screen a task is being weighed: the project, the stage and the view of the list. */
export type DashboardTaskPlace = {
	projectId: number | null,
	stageId?: number | null,
	view: string,
	/** Counter of the "---" menu the list is narrowed by, `CounterValue`. */
	counter?: string,
};

/** Half of the list request the filter of the screen fills. */
export type DashboardRequestParams = {
	/** The payload of the unified filter (CONTRACT-API-01). */
	filter?: ListFilterData,
	/** The preset and the search string of the legacy filter. */
	presetId?: string,
	searchString?: string,
};

/** What the magnifier of the screen has just said. */
export type DashboardSearchEvent = {
	text: string,
	/** Named by the search bar of the legacy mode, where the presets live behind the magnifier. */
	presetId?: string,
};

/**
 * The two modes of the filter of a task list, as the screen sees them: saved presets behind the
 * magnifier, or the unified drawer. Everything the two do differently is answered through this
 * interface - what the magnifier is, what the request carries, which buttons the navigation bar
 * shows, who decides whether a task belongs in the list, where the order is picked. The screen
 * chooses a mode once and asks it; removing the flag after the rollout removes one of the two
 * classes and no branch inside the screen.
 *
 * The counters of the "---" menu are not part of this: they narrow the list next to the filter and
 * work the same way in both modes.
 */
export interface DashboardFilterMode {
	/** Props of the magnifier of this mode, as `SearchLayout` takes them. */
	getSearchProps(): DashboardSearchProps;
	applySearch(event: DashboardSearchEvent): void;
	getRequestParams(): DashboardRequestParams;
	/** Reads the search string back out of the params of a request. */
	getRequestSearchString(params: DashboardRequestParams): string | undefined;
	/** Buttons of the navigation bar, the magnifier apart. */
	getMenuButtons(): ListFilterButton[];
	matchTask(task: TaskReduxModel, place: DashboardTaskPlace): boolean;
	/** Role of the user the list is narrowed to, `RoleValue`. */
	getActiveRole(): string;
	/** Reads what the mode answers out of, if anything. */
	readState(): Promise<void>;
	/** The order of the list is picked in the drawer and not in the "---" menu. */
	hasDrawerSorting(): boolean;
	/** Cases of onboarding this mode brings with it. */
	getOnboardingCases(): OnboardingCase[];
	getEmptyListCase(): DashboardEmptyListCase;
}

/** What the mode of saved presets needs from the screen. */
export type DashboardPresetFilterModeParams = {
	/** The filter of the screen, which owns the counters in both modes. */
	filter: TasksDashboardFilterInstance,
	layout: PageManager,
	defaultPresetId: string,
	projectId: number | null,
	handlers: DashboardFilterModeHandlers,
};

/** What the mode of the unified drawer needs from the screen. */
export type DashboardUnifiedFilterModeParams = {
	layout: PageManager,
	projectId: number | null,
	/** Whose list is shown: the tasks of this user are what the roles are counted against. */
	ownerId: number,
	onApply: () => void,
	onResolve?: (filter: ListFilterInstance) => void,
	handlers: DashboardFilterModeHandlers,
	/** The order of the list, handed to the drawer when it opens. */
	getSorting: () => ListSorting | null,
	onboardingCase: OnboardingCase,
};

/** The screen keeps the search of the list and its restrictions to itself. */
export type DashboardFilterModeHandlers = {
	onSearch: (event: DashboardSearchEvent) => void,
	onCheckRestrictions: () => boolean,
};

/**
 * The filter of the screen of the previous generation (`tasks/dashboard/filter`), typed by what the
 * mode of presets calls of it.
 */
export type TasksDashboardFilterInstance = {
	getRole: () => string,
	getPresetId: () => string,
	getPresetName: () => string,
	getSearchString: () => string,
	setPresetId: (presetId: string) => void,
	setSearchString: (text: string) => void,
	isSearchStringEmpty: () => boolean,
	isRoleForAll: () => boolean,
	/** The list is under no preset at all. */
	isEmptyPreset: () => boolean,
	/** The list is under the preset the screen opens with. */
	isDefaultPreset: () => boolean,
	isTaskSuitDashboard: (
		task: TaskReduxModel,
		projectId: number | null,
		stageId?: number | null,
		view?: string,
	) => boolean,
};

/**
 * Props of the magnifier of the screen (`layout/ui/search-bar`). The mode of presets asks the server
 * for the presets it shows behind it; the unified one carries the search string alone.
 */
export type DashboardSearchProps = {
	layout: PageManager,
	id: string,
	cacheId: string,
	badgeCode: string,
	/** The magnifier is search only: the presets moved into the drawer. */
	disablePresets?: boolean,
	presetId?: string,
	searchDataAction?: string,
	searchDataActionParams?: { groupId: number | null },
	useCache: { onSearch: boolean, onCancel: boolean },
	onSearch: (event: DashboardSearchEvent) => void,
	onCancel: (event: DashboardSearchEvent) => void,
	onCheckRestrictions: () => boolean,
};

/** A case of onboarding as `Onboarding.tryToShowCasesBatch()` takes it. */
export type OnboardingCase = {
	id: string,
	context?: { targetRef?: string },
};
