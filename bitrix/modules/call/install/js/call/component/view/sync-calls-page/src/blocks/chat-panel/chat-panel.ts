import { defineComponent } from 'ui.vue3';

import { type LocFunction } from 'call.plugin.loc';

import { ChatPanelLoader } from '../../components/chat-panel-loader/chat-panel-loader';
import { Promo } from '../../components/promo/promo';
import { findListArea, findRowButton } from '../../lib/row-node/row-node';
import { useSyncCallsPageStore } from '../../store/sync-calls-page-store';
import { type ChatPanel, ChatPanelKey } from '../../types/chat-panel';

import '../../css/chat-panel.css';

type ChatPanelHostSetup = {
	syncCallsPageStore: ReturnType<typeof useSyncCallsPageStore>;
	// The number of the last show asked for. Nothing on the screen reads it, so it stays out of the reactive
	// state: it only tells whether a late answer still belongs to the choice that is on.
	generation: number;
	// The dialog the column shows or waits for; it decides whether the port is called at all.
	shownDialogId: string | null;
};

type ChatPanelHostState = {
	// between the show asked for and its outcome
	isWaiting: boolean;
	// What the live region says once a chat has opened. A refusal adds no phrase of its own: the port names the
	// reason itself, and a second phrase over it would say less of the same event.
	outcomeAnnouncement: string;
};

export const ChatPanelHost = defineComponent({
	name: 'CallSyncCallsChatPanel',
	components: { ChatPanelLoader, Promo },
	inject: {
		loc: {
			default:
				(): LocFunction => (key: string): string => key,
		},
		// A page assembled without the messenger gets no port: the column keeps the promo of the section.
		chatPanel: {
			from: ChatPanelKey,
			default: null,
		},
	},
	setup(): ChatPanelHostSetup
	{
		return {
			syncCallsPageStore: useSyncCallsPageStore(),
			generation: 0,
			shownDialogId: null,
		};
	},
	data(): ChatPanelHostState
	{
		return {
			isWaiting: false,
			outcomeAnnouncement: '',
		};
	},
	computed: {
		panel(): ChatPanel | null
		{
			return this.chatPanel as ChatPanel | null;
		},
		selectedRowId(): number | null
		{
			return this.syncCallsPageStore.selectedRowId;
		},
		showsPromo(): boolean
		{
			const hasSelection = this.selectedRowId !== null;

			return !hasSelection || this.panel === null;
		},
		// The wait reaches the accessibility tree through aria-busy as well, but that is a state and not a
		// message. The phrase of the opened chat leaves with the chat, after a refusal too (it clears the choice):
		// left over the promo, it would tell of a chat that is not there.
		announcement(): string
		{
			return this.isWaiting ? this.getMessage('CALL_SYNC_CALLS_CHAT_LOADING') : this.outcomeAnnouncement;
		},
	},
	// The watcher does not fire on a value the field already holds: pressing the chosen row again does nothing.
	watch: {
		selectedRowId(rowId: number | null, previousRowId: number | null): void
		{
			this.applySelection(rowId, previousRowId);
		},
	},
	// Whatever is in flight goes stale with the host: a mount resolving later must not reach a store left behind.
	unmounted(): void
	{
		this.generation += 1;
		this.shownDialogId = null;
		void (this.chatPanel as ChatPanel | null)?.unmount();
	},
	methods: {
		getMessage(messageId: string): string
		{
			return (this.loc as LocFunction)(messageId);
		},
		applySelection(rowId: number | null, previousRowId: number | null): void
		{
			const panel = this.panel;

			if (panel === null)
			{
				return;
			}

			if (rowId === null)
			{
				this.takeChatDown(panel, previousRowId);

				return;
			}

			// Two records of the journal about one chat: the highlight moves over, the chat stays. A row with no
			// dialog is never compared: it has to reach the port to be told it carries no chat.
			const dialogId = this.syncCallsPageStore.selectedDialogId;
			const isShownDialog = dialogId !== null && dialogId === this.shownDialogId;

			if (isShownDialog)
			{
				return;
			}

			// read before the port is asked: the chat drawn anew takes away the node the reader stands on
			const isFocusInColumn = this.hasFocusInColumn();

			this.showChat(panel, dialogId);

			if (isFocusInColumn)
			{
				this.focusRowAfterSwitch(rowId);
			}
		},
		showChat(panel: ChatPanel, dialogId: string | null): void
		{
			this.generation += 1;

			const generation = this.generation;
			// The port resolves the mount behind a refusal as well: without the mark the resolution would say a
			// chat opened that never did.
			let isRefused = false;

			this.shownDialogId = dialogId;
			this.isWaiting = true;

			// The port never rejects (rule 4 of ChatPanel), so the promise carries no handler of a failure.
			void panel.mount({
				container: this.$refs.content as HTMLElement,
				dialogId,
				onUnavailable: (): void => {
					// a refusal of a chat nobody waits for any more must not drop the choice that replaced it
					if (generation !== this.generation)
					{
						return;
					}

					isRefused = true;
					// the highlight means "this chat is open on the right"; the watcher takes the rest down
					this.syncCallsPageStore.clearSelection();
				},
			}).then((): void => {
				const isStale = generation !== this.generation;

				if (isStale || isRefused)
				{
					return;
				}

				this.isWaiting = false;
				this.outcomeAnnouncement = this.getMessage('CALL_SYNC_CALLS_CHAT_OPENED');
			});
		},
		takeChatDown(panel: ChatPanel, previousRowId: number | null): void
		{
			// stands above the unmount: the node holding the focus has to be in the document still
			this.returnFocus(previousRowId);

			this.generation += 1;
			this.isWaiting = false;
			this.outcomeAnnouncement = '';
			this.shownDialogId = null;
			void panel.unmount();
		},
		// The chat leaves together with the node the reader may stand on, and the browser would drop the focus
		// on the body. It goes back to the row the chat was opened from; a row the window no longer holds is
		// not there to go back to, and the area of the list takes the focus instead. A reader standing
		// anywhere else is owed nothing.
		returnFocus(rowId: number | null): void
		{
			if (rowId === null || !this.hasFocusInColumn())
			{
				return;
			}

			this.focusRow(rowId);
		},
		// The column went over to another chat while the reader stood in it: the page follows a call there with no
		// move of theirs. The focus goes to the row of the new chat once the list has drawn the change, so a row
		// that came together with the choice is found too.
		focusRowAfterSwitch(rowId: number): void
		{
			const generation = this.generation;

			void this.$nextTick((): void => {
				// stale: a later change of the column has the say over the focus, its leaving too
				if (generation !== this.generation)
				{
					return;
				}

				this.focusRow(rowId);
			});
		},
		hasFocusInColumn(): boolean
		{
			const host = this.$refs.host as HTMLElement | undefined;

			return host !== undefined && host.contains(document.activeElement);
		},
		focusRow(rowId: number): void
		{
			const host = this.$refs.host as HTMLElement;
			const target = findRowButton(host, rowId) ?? findListArea(host);

			target?.focus();
		},
	},
	// The node of the chat lives as long as the host and is never taken away by a condition: the chat is
	// mounted straight into it. It carries no binding -- what ends up inside belongs to the messenger, and
	// a patch of Vue must not walk a foreign subtree.
	//
	// The live region stands beside the column and not inside it: the column carries aria-busy, and a busy
	// container silences the regions under it. The region itself is never taken away -- one that turns up
	// together with its text says nothing -- so only its text changes.
	template: /* HTML */ `
		<div
			ref="host"
			class="call-sync-calls-chat-panel"
			data-testid="call-sync-calls-chat-panel"
			:aria-busy="isWaiting ? 'true' : null"
		>
			<Promo v-if="showsPromo"/>
			<ChatPanelLoader v-else-if="isWaiting"/>
			<div
				ref="content"
				class="call-sync-calls-chat-panel__content"
				data-testid="call-sync-calls-chat-panel-content"
			/>
		</div>
		<span class="call-sync-calls-visually-hidden" role="status">{{ announcement }}</span>
	`,
});
