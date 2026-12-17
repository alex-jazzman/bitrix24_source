import { Loc, Type } from 'main.core';
import { BitrixVue } from 'ui.vue3';
import { createPinia, disposePinia, getActivePinia, setActivePinia } from 'ui.vue3.pinia';

import { disposeCloudAuth } from '../feature/cloud-auth/cloud-auth';
import { loadInitialStage } from '../feature/load-initial-stage/load-initial-stage';
import { loadCloudSources, openCloudService } from '../feature/open-cloud/open-cloud';
import { resetRowActivation } from '../feature/row-activation/row-activation';
import { disposeSourceSearch } from '../feature/search-sources/search-sources';
import { resetSelectLimitNotice } from '../feature/toggle-selection/toggle-selection';
import { ObjectTypeFilter } from '../const/picker';
import { type NormalizedFilterValues } from '../const/types';
import { FilterKeyboardBridge } from '../infrastructure/filter/filter-keyboard-bridge';
import { MainUiFilterAdapter } from '../infrastructure/filter/main-ui-filter-adapter';
import { resetPreviews } from '../lib/preview-load-queue/preview-load-queue';
import { useCloudStore } from '../model/cloud/cloud';
import { clearFolderPages } from '../model/item/folder-page-cache';
import { useSessionStore } from '../model/session/session';
import { useSourceStore } from '../model/source/source';
import { type PickerConstraints, type SessionCallbacks } from '../model/session/types';

import { App } from './app';

export type SessionStartOptions = {
	constraints: PickerConstraints,
	restoredFilter: NormalizedFilterValues,
	filterId: string,
	callbacks: SessionCallbacks,
};

export type PickerAppHandle = {
	unmount: () => void,
	start: (options: SessionStartOptions) => void,
	notifyClosing: () => void,
};

// Minimal loc mixin backed by main.core so components get `this.loc()` without
// pulling an extra extension into the dependency surface.
const locMixin = {
	methods: {
		loc(name: string, replacements?: { [key: string]: string }): string
		{
			return Loc.getMessage(name, replacements) ?? '';
		},
	},
};

export function mountPickerApp(container: HTMLElement, props: { [key: string]: any } = {}): PickerAppHandle
{
	const app = BitrixVue.createApp(App, props);
	// A dedicated Pinia keeps session state out of the host page.
	const pinia = createPinia();
	app.use(pinia);
	setActivePinia(pinia);
	app.mixin(locMixin);
	const root = app.mount(container) as { getFilterHost?: () => HTMLElement | null };
	const getFilterHost = (): HTMLElement | null => root.getFilterHost?.() ?? null;

	let filterAdapter: MainUiFilterAdapter | null = null;
	let filterBridge: FilterKeyboardBridge | null = null;

	// Selection ids of drive files and a running sign-in belong to one opening.
	const resetCloud = (): void => {
		disposeCloudAuth();
		useCloudStore().reset();
	};

	return {
		unmount(): void
		{
			// The disposed Pinia drops the drive state; only the sign-in watch outlives it.
			disposeCloudAuth();
			disposeSourceSearch();
			clearFolderPages();
			resetPreviews();
			resetRowActivation();
			resetSelectLimitNotice();
			filterAdapter?.dispose();
			filterAdapter = null;
			filterBridge?.dispose();
			filterBridge = null;
			app.unmount();
			disposePinia(pinia);
			if (getActivePinia() === pinia)
			{
				setActivePinia(undefined);
			}
		},
		start(options: SessionStartOptions): void
		{
			setActivePinia(pinia);
			clearFolderPages();
			resetPreviews();
			resetCloud();

			const adapter = new MainUiFilterAdapter(options.filterId, pinia, options.callbacks, options.restoredFilter);
			filterAdapter = adapter;

			// A restored non-empty query or active type filter means the search is
			// already meaningful, so the header opens expanded rather than collapsed.
			const restored = options.restoredFilter;
			const restoredMeaningful = restored.find !== ''
				|| restored.objectTypeFilter !== ObjectTypeFilter.All
				|| restored.fileTypeFilters.length > 0;
			useSessionStore().setSearchOpen(restoredMeaningful);

			// The adapter owns the programmatic FIND clear and the filter reset so the
			// apply events they generate are suppressed or flow back through one path.
			useSessionStore().setCallbacks({
				...options.callbacks,
				suppressFilterFind: () => adapter.clearFindSuppressed(),
				resetFilters: () => adapter.resetFilters(),
			});

			adapter.subscribe();

			// A repeated start without notifyClosing must not leave a second bridge listening.
			filterBridge?.dispose();
			filterBridge = new FilterKeyboardBridge({
				filterId: options.filterId,
				getFilterHost,
				isSearchOpen: () => useSessionStore(pinia).searchOpen,
			});
			filterBridge.subscribe();

			void loadInitialStage({
				constraints: options.constraints,
				restoredFilter: options.restoredFilter,
				notify: options.callbacks.notify,
				onContextInvalid: options.callbacks.onContextInvalid,
			});

			// Drives load beside the Disk start; a start on a drive opens the main feed on it.
			const cloudSources = options.constraints.cloudSources ?? null;
			if (cloudSources !== null)
			{
				void loadCloudSources();
				if (Type.isStringFilled(cloudSources.initialServiceId))
				{
					void openCloudService(cloudSources.initialServiceId);
				}
			}
		},
		notifyClosing(): void
		{
			setActivePinia(pinia);
			resetCloud();
			// A pending disk search belongs to the closed opening; the next one starts on the overview.
			disposeSourceSearch();
			useSourceStore().clearSearch();
			clearFolderPages();
			resetPreviews();
			resetRowActivation();
			resetSelectLimitNotice();
			filterAdapter?.dispose();
			filterAdapter = null;
			filterBridge?.dispose();
			filterBridge = null;
			const session = useSessionStore();
			session.setNavigationPending(false);
			session.setLoading(false);
			session.invalidateRequests();
		},
	};
}
