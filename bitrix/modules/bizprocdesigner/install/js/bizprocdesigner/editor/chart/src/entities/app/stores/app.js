import { defineStore } from 'ui.vue3.pinia';
import { useNodeDataInspectorStore } from '../../../shared/stores/node-data-inspector-store';
import { useDataViewDefinitionStore } from '../../../features/data-view-editor';

type AppState = {
	isShowRightPanel: boolean;
	isShownPreviewPanel: boolean;
	isShownDebugBar: boolean;
	isDataInspectorPanelShown: boolean;
};

export const useAppStore = defineStore('bizprocdesigner-app-store', {
	state: (): AppState => ({
		isShownRightPanel: false,
		isShownPreviewPanel: false,
		isShownDebugBar: false,
		isDataInspectorPanelShown: true,
	}),
	actions:
	{
		showRightPanel(): void
		{
			this.isShownRightPanel = true;
		},
		hideRightPanel(): void
		{
			this.isShownRightPanel = false;
			this.isShownPreviewPanel = false;
			useNodeDataInspectorStore().resetDataInspector();

			useDataViewDefinitionStore().close();
		},
		setShowPreviewPanel(isShow: boolean): void
		{
			this.isShownPreviewPanel = isShow;
			if (isShow)
			{
				// Both panels live in the same slot left of the settings, and the data one is above:
				// an opened preview would stay covered by it.
				this.isDataInspectorPanelShown = false;
			}
		},
		showPreviewPanel(): void
		{
			this.setShowPreviewPanel(true);
		},
		showDebugBar(): void
		{
			this.isShownDebugBar = true;
		},
		hideDebugBar(): void
		{
			this.isShownDebugBar = false;
		},
		toggleDebugBar(): void
		{
			this.isShownDebugBar = !this.isShownDebugBar;
		},
		tryShowDataInspectorPanel(): boolean
		{
			const tableSettings = useDataViewDefinitionStore();
			if (tableSettings.isOpen && tableSettings.isDirty)
			{
				return false;
			}

			if (tableSettings.isOpen)
			{
				tableSettings.close();
			}

			this.isShownPreviewPanel = false;
			this.isDataInspectorPanelShown = true;

			return true;
		},
		toggleDataInspectorPanel(): void
		{
			this.isDataInspectorPanelShown = !this.isDataInspectorPanelShown;
		},
		setDebugEnabled(value): void
		{
			this.isShownDebugBar = value;
		},
	},
});
