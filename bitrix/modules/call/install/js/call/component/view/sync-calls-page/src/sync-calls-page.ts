import 'ui.design-tokens';
import 'ui.design-tokens.air';
import { defineComponent } from 'ui.vue3';

import { type LocFunction } from 'call.plugin.loc';

import { CallList } from './blocks/call-list/call-list';
import { CallListHeader } from './blocks/call-list-header/call-list-header';
import { ChatPanelHost } from './blocks/chat-panel/chat-panel';
import { Promo } from './components/promo/promo';
import { isTextEntry } from './lib/text-entry/text-entry';
import { useSyncCallsPageStore } from './store/sync-calls-page-store';

import './css/sync-calls-page.css';

export { CallListFilter } from './types/call-list-enums';
export type { CallListFilterType } from './types/call-list-enums';
export { matchesCallListFilter } from './types/call-list-filter';
export { CallDirection, CallKind, CallOutcome } from './types/call-list-row';
export type {
	CallDirectionType,
	CallKindType,
	CallListRow,
	CallOutcomeType,
	CallParticipant,
} from './types/call-list-row';
export type {
	CallHistoryCursor,
	CallHistoryGateway,
	CallHistoryPage,
	CallHistoryQuery,
} from './types/call-history-gateway';
export type { CallLogCounterUpdate, CallLogFeed, CallLogFeedHandlers } from './types/call-log-feed';
export { ChatPanelKey } from './types/chat-panel';
export type { ChatPanel, ChatPanelMountPayload } from './types/chat-panel';
export { CallParticipantsGatewayKey } from './types/call-participants-gateway';
export type { CallParticipantsGateway, CallRosterRequest } from './types/call-participants-gateway';
export type { CallSeenGateway } from './types/call-seen-gateway';
export { CallTimeFormatKey } from './types/call-time-format';
export type { CallTimeFormat } from './types/call-time-format';
export { CopilotNameKey } from './types/copilot-name';
export type { CopilotName } from './types/copilot-name';
export { PhoneCallStarterKey } from './types/phone-call-starter';
export type { PhoneCallStarter } from './types/phone-call-starter';
export { UserProfileOpenerKey } from './types/user-profile-opener';
export type { UserProfileOpener } from './types/user-profile-opener';
export { ScreenReaderAnnouncerKey } from './types/screen-reader-announcer';
export type { ScreenReaderAnnouncer } from './types/screen-reader-announcer';
export type { CallHistoryQuerySnapshot } from './store/call-history-query';
export { useCallHistoryStore } from './store/call-history-store';
export { useSyncCallsPageStore } from './store/sync-calls-page-store';
export { CallList, ChatPanelHost };

type SyncCallsPageSetup = {
	syncCallsPageStore: ReturnType<typeof useSyncCallsPageStore>;
};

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
	setup(): SyncCallsPageSetup
	{
		return { syncCallsPageStore: useSyncCallsPageStore() };
	},
	methods: {
		getMessage(messageId: string): string
		{
			return (this.loc as LocFunction)(messageId);
		},
		// The right column is a sibling of the list and its keys never pass through the list, so Escape is
		// answered here, for both columns. The key is kept only with a choice to drop: otherwise it belongs to
		// whoever draws the page, and the slider closes by it. A layer of the messenger answering Escape itself
		// puts the event out, and a press it lets through drops the choice together with the chat.
		handleLayoutEscape(event: KeyboardEvent): void
		{
			const hasSelection = this.syncCallsPageStore.selectedRowId !== null;

			if (isTextEntry(event) || !hasSelection)
			{
				return;
			}

			event.stopPropagation();

			this.syncCallsPageStore.clearSelection();
		},
	},
	// Both columns are pinned to the light context: with no-background the page sits in the edge context,
	// where the text tokens resolve to white -- unreadable on the light surface.
	//
	// The list has two roots and inherits no attributes: it stands in the column as it is, under the header.
	//
	// The detail column is a slot: the assembly point fills it with the host of the chat (ChatPanelHost), and the
	// promo of the section is only what the slot shows when nothing is put into it.
	template: /* HTML */ `
		<div class="call-sync-calls-layout" data-testid="call-sync-calls-layout" @keydown.esc="handleLayoutEscape">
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
