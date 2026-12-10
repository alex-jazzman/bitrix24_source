/**
 * One of the two filters of the project list, as the screen asks it. Both answer the same five
 * questions; where the conditions come from - a saved preset of the web or the values of the unified
 * form - is the whole difference between them.
 */
export interface ProjectListFilterMode {
	/** What the mode needs before the first request of the list. */
	load(): void;
	/** Buttons of the navigation bar, the "---" menu apart. */
	getButtons(): ProjectListNavigationButton[];
	/** Conditions of the list request. */
	getRequestFilter(): ProjectListRequestFilter;
	getRequestPresetId(): string;
	/** The answer is the list nothing narrows - the one worth caching. */
	isPlainList(): boolean;
}

/** Conditions of a project list request, as the list action takes them. */
export type ProjectListRequestFilter = Record<string, string | number | Array<string | number>>;

/** Button of the navigation bar as the native layer takes it. */
export type ProjectListNavigationButton = {
	id?: string,
	type?: string,
	badgeCode?: string,
	badgeValue?: string,
	accent?: boolean,
	callback: () => void,
};

/**
 * The legacy filter of the screen (the `Filter` of the component), typed by what the mode of presets
 * calls of it. The screen owns it in both modes, because the counters of the "---" menu live in it.
 */
export type ProjectListLegacyFilter = {
	get: () => ProjectListRequestFilter,
	getPreset: () => string,
	setPreset: (presetId: string) => void,
	getSearchText: () => string,
	setSearchText: (text: string) => void,
	setCounter: (counter: string) => void,
	isDefaultPreset: () => boolean,
};

/** What the mode of saved presets needs from the screen. */
export type ProjectListPresetFilterModeParams = {
	layout: PageManager,
	filter: ProjectListLegacyFilter,
	/** `ProjectListMode`: whose list is shown, the projects or the scrums. */
	mode: string,
	/** Runs when the conditions change: the screen asks for the list again. */
	onApply: () => void,
};

/** What the mode of the unified drawer needs from the screen. */
export type ProjectListUnifiedFilterModeParams = {
	layout: PageManager,
	/** `ProjectListMode`. */
	mode: string,
	userId: number,
	/** The counter of the "---" menu as a condition; it narrows the list next to the filter. */
	getCounterFilter: () => ProjectListRequestFilter,
	onApply: () => void,
};

/** What the configuration of the drawer needs to know about this list. */
export type ProjectListFilterConfigParams = {
	/** `ProjectListMode`. */
	mode: string,
	onApply: () => void,
	/** Hands the screen the filter itself once the drawer graph is loaded, see ListFilterEntry. */
	onResolve: (filter: ListFilterInstance) => void,
};
