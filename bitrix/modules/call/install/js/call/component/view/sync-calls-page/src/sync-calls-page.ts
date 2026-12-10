import 'ui.design-tokens';
import 'ui.design-tokens.air';
import { defineComponent } from 'ui.vue3';

import { type LocFunction } from 'call.plugin.loc';

import { CallList } from './blocks/call-list/call-list';
import { CallListHeader } from './blocks/call-list-header/call-list-header';
import { Promo } from './components/promo/promo';

import './css/sync-calls-page.css';

export { CallListFilter } from './types/call-list-enums';
export type { CallListFilterType } from './types/call-list-enums';
export { CallOutcome } from './types/call-list-row';
export type { CallListRow, CallOutcomeType } from './types/call-list-row';
export type {
	CallHistoryCursor,
	CallHistoryGateway,
	CallHistoryPage,
	CallHistoryQuery,
} from './types/call-history-gateway';
export { CallTimeFormatKey } from './types/call-time-format';
export type { CallTimeFormat } from './types/call-time-format';
export { CopilotNameKey } from './types/copilot-name';
export type { CopilotName } from './types/copilot-name';
export { ScreenReaderAnnouncerKey } from './types/screen-reader-announcer';
export type { ScreenReaderAnnouncer } from './types/screen-reader-announcer';
export type { CallHistoryQuerySnapshot } from './store/call-history-query';
export { useCallHistoryStore } from './store/call-history-store';
export { CallList };

export const SyncCallsPage = defineComponent({
	name: 'CallSyncCallsPage',
	components: { CallList, CallListHeader, Promo },
	inject: {
		loc: {
			default:
				(): LocFunction => (key: string): string => key,
		},
	},
	props: {
		pageTitle: {
			type: String,
			required: true,
		},
	},
	methods: {
		getMessage(messageId: string): string
		{
			return (this.loc as LocFunction)(messageId);
		},
	},
	// Both columns are pinned to the light context: with no-background the page sits in the edge context,
	// where the text tokens resolve to white -- unreadable on the light surface.
	//
	// The list has two roots and inherits no attributes: it stands in the column as it is, under the header.
	//
	// The detail column is a slot the caller leaves empty, so it shows the promo of the section.
	template: /* HTML */ `
		<div class="call-sync-calls-layout" data-testid="call-sync-calls-layout">
			<h1 class="call-sync-calls-layout__title" data-testid="call-sync-calls-layout-title">{{ pageTitle }}</h1>
			<section
				class="call-sync-calls-layout__column --list --ui-context-content-light"
				data-testid="call-sync-calls-list-column"
				:aria-label="getMessage('CALL_SYNC_CALLS_LIST_COLUMN_ARIA')"
			>
				<CallListHeader/>
				<CallList/>
			</section>
			<section
				class="call-sync-calls-layout__column --detail --ui-context-content-light"
				data-testid="call-sync-calls-detail-column"
				:aria-label="getMessage('CALL_SYNC_CALLS_DETAIL_COLUMN_ARIA')"
			>
				<slot name="detail">
					<Promo/>
				</slot>
			</section>
		</div>
	`,
});
