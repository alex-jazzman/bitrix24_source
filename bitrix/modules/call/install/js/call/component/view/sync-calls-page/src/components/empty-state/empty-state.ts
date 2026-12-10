import { defineComponent, useId } from 'ui.vue3';

import { type LocFunction } from 'call.plugin.loc';

import '../../css/empty-state.css';

export const EmptyState = defineComponent({
	name: 'CallSyncCallsEmptyState',
	inject: {
		loc: {
			default:
				(): LocFunction => (key: string): string => key,
		},
	},
	// Without props the block is the one of an empty journal. A caller drawing another wording passes
	// its own marks as well: one mark on two states hides them from a test.
	props: {
		title: {
			type: String,
			default: undefined,
		},
		description: {
			type: String,
			default: undefined,
		},
		// the base of the marks of the block, its title and its description alike
		testId: {
			type: String,
			default: 'call-sync-calls-empty-state',
		},
	},
	// The region is named by the title it draws. The id comes from useId(): a literal would be
	// duplicated the moment a second copy of the block appears on the page.
	setup(): { titleId: string }
	{
		return { titleId: useId() };
	},
	computed: {
		shownTitle(): string
		{
			return this.title ?? this.getMessage('CALL_SYNC_CALLS_EMPTY_STATE_TITLE');
		},
		shownDescription(): string
		{
			return this.description ?? this.getMessage('CALL_SYNC_CALLS_EMPTY_STATE_DESCRIPTION');
		},
	},
	methods: {
		getMessage(messageId: string): string
		{
			return (this.loc as LocFunction)(messageId);
		},
	},
	// tabindex -1 keeps the block out of the Tab walk: nothing inside it acts, and the scrolling area
	// of the list around it is the stop. The list moves the focus here from code alone, when a retry
	// ends in an empty journal and the button that held the focus is gone.
	template: /* HTML */ `
		<div
			class="call-sync-calls-empty-state"
			:data-testid="testId"
			role="region"
			:aria-labelledby="titleId"
			tabindex="-1"
		>
			<div class="call-sync-calls-empty-state__content">
				<div class="call-sync-calls-empty-state__image"/>
				<p
					:id="titleId"
					class="call-sync-calls-empty-state__title"
					:data-testid="testId + '-title'"
				>{{ shownTitle }}</p>
				<p
					class="call-sync-calls-empty-state__description"
					:data-testid="testId + '-description'"
				>{{ shownDescription }}</p>
			</div>
		</div>
	`,
});
