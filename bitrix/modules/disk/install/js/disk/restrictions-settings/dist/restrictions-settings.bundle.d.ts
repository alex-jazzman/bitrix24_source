/* eslint-disable */
type RestrictionsSettingsOptions = {
	container: HTMLElement;
	sections: string[];
	initialSection: string | null;
	quotaFilter?: QuotaFilterOptions | null;
	quotaGrid?: QuotaGridOptions | null;
	showRailTitle?: boolean;
};

/**
 * The filter of the list as the page hands it over. The page draws the standard filter hidden next
 * to the application, and the section moves that node into its own toolbar: the presets, the saved
 * conditions and the search of the filter stay those of main.ui.filter.
 *
 * Without the departments of the portal (no intranet) the fields of departments are hidden in the
 * filter by the page and in the wizard by the section.
 */
type QuotaFilterOptions = {
	id: string;
	containerId: string;
	departmentsAvailable: boolean;
};

/**
 * The grid of the list as the page hands it over: the page draws the standard grid hidden next to
 * the application, and the section moves that node into its own markup before the grid is built.
 */
type QuotaGridOptions = {
	id: string;
	hostId: string;
};

declare namespace BX.Disk {
	/**
	 * Page application of the Disk restrictions section. The page shell owns the container
	 * and the access check; the application owns everything inside the container.
	 */
	class RestrictionsSettings {
		constructor(options: RestrictionsSettingsOptions);
		destroy(): void;
	}
}
