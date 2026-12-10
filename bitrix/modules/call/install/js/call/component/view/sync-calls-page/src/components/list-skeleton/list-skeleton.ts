import { defineComponent } from 'ui.vue3';

import '../../css/list-skeleton.css';

export const ListSkeleton = defineComponent({
	name: 'CallSyncCallsListSkeleton',
	props: {
		// The first load and an appended page are two states of the list, and each gets a mark of
		// its own from the place that draws it.
		testId: {
			type: String,
			required: true,
		},
	},
	// Nothing to read inside: the fact of the loading is said by the list, not by this node. The
	// height comes from the outside -- the whole column on the first load, a row or two under an
	// appended page.
	template: /* HTML */ `
		<div class="call-sync-calls-list-skeleton" :data-testid="testId" aria-hidden="true"/>
	`,
});
