import { defineStore } from 'ui.vue3.pinia';

// The choice of the reader lives apart from the journal: the two change for different reasons. The
// dialog is kept beside the row and never looked up in the journal, so the chat open on the right
// outlives the row leaving the window, a change of the filter and a reload.
//
// The ports of the messenger are injected by the composition root and never pass through here: a
// store holding them would turn into a container of services, a second way of injection in one layer.
type SyncCallsPageStoreState = {
	selectedRowId: number | null;
	selectedDialogId: string | null;
};

export const useSyncCallsPageStore = defineStore('call-sync-calls-page', {
	state: (): SyncCallsPageStoreState => ({
		selectedRowId: null,
		selectedDialogId: null,
	}),
	actions: {
		selectRow(rowId: number, dialogId: string | null): void
		{
			this.selectedRowId = rowId;
			this.selectedDialogId = dialogId;
		},
		clearSelection(): void
		{
			this.selectedRowId = null;
			this.selectedDialogId = null;
		},
	},
});
