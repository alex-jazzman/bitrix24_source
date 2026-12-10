import { Loader } from 'ui.loader';
import { defineComponent } from 'ui.vue3';

const LOADER_SIZE = 'M';

/**
 * The waiting indicator of the design system, which is built around a node of its own rather than a
 * template. Kept as a component so that the node lives and dies with the branch that shows it.
 *
 * Nothing of the indicator is read out: the waiting is named by the text beside it, and its course is
 * told to the reader of the screen by the announcements of the tab.
 */
export const SummaryLoader = defineComponent({
	name: 'CrmAiCallCardSummaryLoader',
	mounted(): void
	{
		new Loader({ target: this.$refs.target, type: 'BULLET', size: LOADER_SIZE }).render();
	},
	template: '<div class="crm-ai-call-card-summary__loader" ref="target" aria-hidden="true"></div>',
});
