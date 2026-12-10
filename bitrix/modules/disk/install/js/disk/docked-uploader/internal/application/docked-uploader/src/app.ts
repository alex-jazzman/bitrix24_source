import { defineComponent } from 'ui.vue3';
import { mapState } from 'ui.vue3.pinia';

import { useQueueStore } from 'disk.docked-uploader.internal.model';
import { DockedWidget } from 'disk.docked-uploader.internal.component.docked-widget';

import './app.css';

/**
 * Root component of the widget app. The widget is hidden until there is at least
 * one restored (actionable) queue - or a dropped folder being traversed, whose row
 * is shown before any queue exists (AC-013).
 */
export const App = defineComponent({
	name: 'DiskDockedUploaderApp',
	components: {
		DockedWidget,
	},
	computed: {
		...mapState(useQueueStore, ['hasQueues', 'isAnalyzing']),
		isVisible(): boolean
		{
			return this.hasQueues || this.isAnalyzing;
		},
	},
	template: `
		<DockedWidget v-if="isVisible"/>
	`,
});
