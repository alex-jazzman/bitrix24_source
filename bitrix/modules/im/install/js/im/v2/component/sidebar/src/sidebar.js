import { type JsonObject } from 'main.core';
import { type BaseEvent, type EventEmitter } from 'main.core.events';

import { ChatType, EventType, LocalStorageKey, SidebarDetailBlock, DialogIdChatPrefix } from 'im.v2.const';
import { LocalStorageManager } from 'im.v2.lib.local-storage';
import { Logger } from 'im.v2.lib.logger';
import { type ImModelChat } from 'im.v2.model';
import { type CalendarDay } from 'im.v2.provider.service.date-navigation';

import { SidebarPanel } from './components/sidebar-panel';

import './css/icons.css';
import './css/sidebar.css';

export { MainMenu } from './classes/context-menu/main/main-menu';
export { MembersMenu } from './classes/context-menu/main/members-menu';

export type { MembersMenuContext } from './classes/context-menu/main/members-menu';

type SidebarPanelType = $Values<typeof SidebarDetailBlock>;
type LocalStorageKeyType = $Values<typeof LocalStorageKey>;

const LocalStorageKeyByChatType: Record<string, LocalStorageKeyType> = {
	[ChatType.taskComments]: LocalStorageKey.taskCommentsSidebarOpened,
	default: LocalStorageKey.sidebarOpened,
};

// @vue/component
export const ChatSidebar = {
	name: 'ChatSidebar',
	components: { SidebarPanel },
	props:
	{
		originDialogId: {
			type: String,
			required: true,
		},
		isActive: {
			type: Boolean,
			default: true,
		},
	},
	emits: ['changePanel'],
	data(): JsonObject
	{
		return {
			needTopLevelTransition: true,
			needSecondLevelTransition: true,
			threadOpensColumn: false,
			secondLevelInnerTransition: '',
			threadLeaveHeld: false,
			threadLeaveHeldWide: false,

			topLevelPanelType: '',
			topLevelPanelDialogId: '',
			topLevelPanelEntityId: '',
			topLevelPanelStandalone: false,

			secondLevelPanelType: '',
			secondLevelPanelDialogId: '',
			secondLevelPanelEntityId: '',
			secondLevelPanelStandalone: false,
		};
	},
	computed:
	{
		SidebarDetailBlock: () => SidebarDetailBlock,
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.originDialogId, true);
		},
		sidebarOpenedStorageKey(): LocalStorageKeyType
		{
			return LocalStorageKeyByChatType[this.dialog.type] ?? LocalStorageKeyByChatType.default;
		},
		topLevelTransitionName(): string
		{
			return this.needTopLevelTransition ? 'top-level-panel' : '';
		},
		secondLevelTransitionName(): string
		{
			return this.needSecondLevelTransition ? 'second-level-panel' : '';
		},
		canShowTopPanel(): boolean
		{
			const membersPanel = this.topLevelPanelType === SidebarDetailBlock.members;
			const personalChat = !this.originDialogId.startsWith(DialogIdChatPrefix);
			if (membersPanel && personalChat)
			{
				return false;
			}

			const messageSearchPanel = this.topLevelPanelType === SidebarDetailBlock.messageSearch;

			return !messageSearchPanel;
		},
		sidebarOpened(): boolean
		{
			return this.topLevelPanelType || this.secondLevelPanelType;
		},
		isMessageSearchOpened(): boolean
		{
			return this.topLevelPanelType === SidebarDetailBlock.messageSearch
				|| this.secondLevelPanelType === SidebarDetailBlock.messageSearch;
		},
		// the panel the user is actually looking at: the second level covers the first one whole
		topmostPanelType(): SidebarPanelType
		{
			return this.secondLevelPanelType || this.topLevelPanelType;
		},
		/**
		 * The panel of a thread has a second width - the whole content area of the chat - and it takes it
		 * by travelling over the feed, not by widening its own column: the row of the chat stays as it
		 * is, so no message of the feed is rewrapped while the width changes. The panel says so through
		 * the store, because the layout of the chat marks its row by the same state.
		 */
		threadExpanded(): boolean
		{
			return this.$store.getters['messages/comments/isThreadPanelExpandedForParent'](this.originDialogId);
		},
		/**
		 * Whether the panel on top is the panel of a thread. Only that panel travels over the feed, and
		 * it is laid out for the trip from the moment it opens - both widths of it are positions of one
		 * box, so the way between them is a transition and not a remount.
		 */
		threadPanelShown(): boolean
		{
			return this.topmostPanelType === SidebarDetailBlock.threadDetail;
		},
		// the panel of a thread is on its way out of a sidebar that closes with it; a panel that arrives
		// before the ride is over takes the column, and the hold ends with it
		threadPanelLeaving(): boolean
		{
			return this.threadLeaveHeld && !this.sidebarOpened;
		},
		// the layout of the trip belongs both to the thread on top and to the thread riding out
		threadPanelLaidOut(): boolean
		{
			return this.threadPanelShown || this.threadPanelLeaving;
		},
		threadPanelWide(): boolean
		{
			return this.threadExpanded || (this.threadPanelLeaving && this.threadLeaveHeldWide);
		},
		/**
		 * A thread that came into an empty sidebar brings the column with it: the column unfolds with its
		 * arrival, so the seam of the sidebar has to travel with the panel instead of waiting for it at
		 * the edge (`css/sidebar.css`). Over a panel already standing the seam belongs to that panel and
		 * stays where it is. The ride out counts as the same case - the column leaves with the thread.
		 */
		threadOwnsColumn(): boolean
		{
			return this.topLevelPanelType === SidebarDetailBlock.threadDetail || this.threadPanelLeaving;
		},
	},
	watch:
	{
		originDialogId(newValue: string, oldValue: string)
		{
			const chatSwitched = Boolean(newValue && oldValue);
			if (chatSwitched)
			{
				this.needTopLevelTransition = false;
			}

			// the panel of the second level is bound to the chat it was opened from, and it goes before
			// the thread below: a thread leaving the top level would otherwise leave it standing alone,
			// with the data of the chat that is gone and nothing under it to go back to
			const isSecondLevelPanelOpened = this.secondLevelPanelType.length > 0;
			if (isSecondLevelPanelOpened && !this.secondLevelPanelStandalone)
			{
				this.closeSecondLevelPanel();
			}

			// A thread hangs on a message of its own chat and cannot travel to another one. The second
			// level above closes for the same reason; a thread on the top level is closed here because
			// the panels of the top level otherwise follow the chat.
			if (chatSwitched && this.topLevelPanelType === SidebarDetailBlock.threadDetail)
			{
				this.closeTopPanel();

				return;
			}

			if (!this.topLevelPanelStandalone)
			{
				this.updateTopPanelOriginDialogId(newValue);
			}

			if (!this.canShowTopPanel)
			{
				this.closeTopPanel();
			}
		},
		topLevelPanelType(newValue: SidebarPanelType, oldValue: SidebarPanelType)
		{
			this.needTopLevelTransition = oldValue.length === 0 || newValue.length === 0;

			this.updateSidebarOpenedState(newValue, oldValue);
			this.updateThreadColumnOpening(newValue, oldValue);
		},
		secondLevelPanelType(newValue: SidebarPanelType, oldValue: SidebarPanelType)
		{
			this.needSecondLevelTransition = !(newValue && oldValue);

			this.updateSecondLevelInnerTransition(newValue, oldValue);
		},
		// no panel but the one of a thread has a second width, so a thread that stops being the panel
		// on top gives the extra column back to the feed before anything is drawn over it
		topmostPanelType(newValue: SidebarPanelType)
		{
			if (newValue === SidebarDetailBlock.threadDetail || !this.threadExpanded)
			{
				return;
			}

			void this.$store.dispatch('messages/comments/setThreadPanelExpanded', false);
		},
	},
	created()
	{
		Logger.warn('ChatSidebar: created');
		this.restoreOpenState();
	},
	mounted()
	{
		this.getEmitter().subscribe(EventType.sidebar.open, this.onSidebarOpen);
		this.getEmitter().subscribe(EventType.sidebar.close, this.onSidebarClose);
		this.getEmitter().subscribe(EventType.sidebar.openDateNavigation, this.onDateNavigationRequest);
	},
	beforeUnmount()
	{
		clearTimeout(this.threadColumnOpenTimeout);
		clearTimeout(this.threadLeaveTimeout);
		this.getEmitter().unsubscribe(EventType.sidebar.open, this.onSidebarOpen);
		this.getEmitter().unsubscribe(EventType.sidebar.close, this.onSidebarClose);
		this.getEmitter().unsubscribe(EventType.sidebar.openDateNavigation, this.onDateNavigationRequest);
	},
	methods:
	{
		onSidebarOpen(event: BaseEvent<{panel: SidebarPanelType, standalone: boolean, dialogId: string}>)
		{
			if (!this.isActive)
			{
				return;
			}
			const {
				panel = '',
				standalone = false,
				dialogId,
				entityId = '',
				overCurrentPanel = false,
			} = event.getData();

			// The entity is part of the address of a panel: the panels of the threads all share a type
			// and differ by the post they show, so a request naming another one switches the panel
			// instead of closing it.
			const needToCloseSecondLevelPanel = !standalone
				&& panel
				&& this.secondLevelPanelType === panel
				&& this.secondLevelPanelEntityId === entityId;
			if (needToCloseSecondLevelPanel)
			{
				this.closeSecondLevelPanel();

				return;
			}

			// A thread opened from a message, from the menu of one or by a link is the sidebar itself: it
			// takes the column whatever stood there, and the cross of its header closes the sidebar with
			// it. Only the list of threads opens a thread over a panel that stays underneath - that panel
			// is where the chevron of such a thread goes back to - and only the list asks for it.
			const threadTakesSidebar = panel === SidebarDetailBlock.threadDetail && !overCurrentPanel;
			if (threadTakesSidebar)
			{
				// the panel of the second level belongs to the sidebar being replaced: left standing it
				// would cover the thread that has just arrived
				if (this.secondLevelPanelType)
				{
					this.closeSecondLevelPanel();
				}

				this.openTopPanel(panel, dialogId, standalone, entityId);

				return;
			}

			const needToOpenSecondLevelPanel = this.topLevelPanelType && this.topLevelPanelType !== panel;
			if (needToOpenSecondLevelPanel)
			{
				this.openSecondLevelPanel(panel, dialogId, standalone, entityId);
			}
			else
			{
				this.openTopPanel(panel, dialogId, standalone, entityId);
			}
		},
		onSidebarClose(event: BaseEvent<{panel: SidebarPanelType}>)
		{
			if (!this.isActive)
			{
				return;
			}

			const { panel = '' } = event.getData();

			this.needTopLevelTransition = true;

			const needToCloseSecondLevelPanel = panel && this.secondLevelPanelType === panel;
			if (needToCloseSecondLevelPanel)
			{
				this.closeSecondLevelPanel();
			}
			else
			{
				this.holdThreadLeave();
				this.closeSecondLevelPanel();
				this.closeTopPanel();
			}
		},
		// A path of its own instead of the usual request to open a panel: that request closes a search
		// already standing on the second level, and this entry never closes anything.
		async onDateNavigationRequest(event: BaseEvent<{ dialogId: string, date: CalendarDay }>): Promise<void>
		{
			if (!this.isActive)
			{
				return;
			}

			const { dialogId, date } = event.getData();
			if (this.isMessageSearchOpened)
			{
				this.openDateNavigationCalendar(dialogId, date);

				return;
			}

			if (this.topLevelPanelType)
			{
				this.openSecondLevelPanel(SidebarDetailBlock.messageSearch, dialogId);
			}
			else
			{
				this.openTopPanel(SidebarDetailBlock.messageSearch, dialogId);
			}

			await this.$nextTick();
			this.openDateNavigationCalendar(dialogId, date);
		},
		openDateNavigationCalendar(dialogId: string, date: CalendarDay)
		{
			this.getEmitter().emit(EventType.sidebar.openDateNavigationCalendar, { dialogId, date });
		},
		restoreOpenState()
		{
			const sidebarOpenState = LocalStorageManager.getInstance().get(this.sidebarOpenedStorageKey);
			if (!sidebarOpenState)
			{
				return;
			}

			this.openTopPanel(SidebarDetailBlock.main, this.originDialogId, false);
		},
		/**
		 * The stored state belongs to the sidebar itself - the one the user opens and closes and
		 * expects back in the next chat - and not to the panel that happens to be on top. A thread
		 * takes the column for as long as it is read and gives it back, so neither its arrival nor its
		 * leave is an answer about the sidebar: told from the type of the top panel alone, one look
		 * into a thread turned the setting off for every chat.
		 */
		updateSidebarOpenedState(newPanel: SidebarPanelType, previousPanel: SidebarPanelType)
		{
			const threadOnEitherSide = newPanel === SidebarDetailBlock.threadDetail
				|| previousPanel === SidebarDetailBlock.threadDetail;
			if (threadOnEitherSide)
			{
				return;
			}

			this.saveSidebarOpenedState(newPanel === SidebarDetailBlock.main);
		},
		saveSidebarOpenedState(sidebarOpened: boolean)
		{
			const WRITE_TO_STORAGE_TIMEOUT = 200;
			clearTimeout(this.saveSidebarStateTimeout);
			this.saveSidebarStateTimeout = setTimeout(() => {
				LocalStorageManager.getInstance().set(this.sidebarOpenedStorageKey, sidebarOpened);
			}, WRITE_TO_STORAGE_TIMEOUT);
		},
		openTopPanel(type, dialogId, standalone = false, entityId = '')
		{
			this.releaseThreadLeaveHold();
			this.topLevelPanelType = type;
			this.topLevelPanelDialogId = dialogId;
			this.topLevelPanelEntityId = entityId;
			this.topLevelPanelStandalone = standalone;
			this.$emit('changePanel', { panel: this.topLevelPanelType });
		},
		updateTopPanelOriginDialogId(dialogId: string)
		{
			this.topLevelPanelDialogId = dialogId;
		},
		openSecondLevelPanel(type, dialogId, standalone = false, entityId = '')
		{
			this.releaseThreadLeaveHold();
			this.secondLevelPanelType = type;
			this.secondLevelPanelDialogId = dialogId;
			this.secondLevelPanelStandalone = standalone;
			this.secondLevelPanelEntityId = entityId;
			this.$emit('changePanel', { panel: this.secondLevelPanelType });
		},
		closeTopPanel()
		{
			this.topLevelPanelType = '';
			this.topLevelPanelDialogId = '';
			this.topLevelPanelEntityId = '';
			this.topLevelPanelStandalone = false;
			this.$emit('changePanel', { panel: '' });
		},
		closeSecondLevelPanel()
		{
			this.secondLevelPanelType = '';
			this.secondLevelPanelDialogId = '';
			this.secondLevelPanelEntityId = '';
			this.secondLevelPanelStandalone = false;
			this.$emit('changePanel', { panel: this.topLevelPanelType });
		},
		/**
		 * The panel of a thread rides out laid out the way it lived: out of the flow, at the width it
		 * has. Told from the state of the panels alone that layout was dropped in the very frame the
		 * leave transition started - a wide panel snapped from the content area to the column of the
		 * sidebar, its content caught up with the new width for the rest of the ride, and only then did
		 * it leave. So the modifiers of the thread are held for the length of the ride, and the column
		 * they hold is given back to the feed by a transition of the container (`css/sidebar.css`).
		 * Only the ride that empties the sidebar is held: a thread of the second level leaves a panel
		 * standing below, and the column of that panel stays where it is.
		 */
		holdThreadLeave()
		{
			if (!this.threadPanelShown)
			{
				return;
			}

			// the ride of the panel (`css/sidebar.css`) with a frame to spare: the layout must not be
			// dropped while the panel is still on screen
			const LEAVE_HOLD_DURATION = 350;

			clearTimeout(this.threadLeaveTimeout);

			this.threadLeaveHeld = true;
			this.threadLeaveHeldWide = this.threadExpanded;
			this.threadLeaveTimeout = setTimeout(() => {
				this.threadLeaveHeld = false;
				this.threadLeaveHeldWide = false;
			}, LEAVE_HOLD_DURATION);
		},
		/**
		 * The hold belongs to the ride it was raised for, and a panel that arrives ends it: the column
		 * is taken by that panel. Left standing, the flag outlives its ride and lays the trip of a
		 * thread out over the next, ordinary leave - the container of the sidebar would then go from
		 * `auto` to nothing in a single frame instead of the transition it was given.
		 */
		releaseThreadLeaveHold()
		{
			clearTimeout(this.threadLeaveTimeout);

			this.threadLeaveHeld = false;
			this.threadLeaveHeldWide = false;
		},
		/**
		 * The column of a thread opens once, at the moment the panel arrives into an empty sidebar: the
		 * panel lies out of the flow and cannot widen anything, so the column unfolds by an animation of
		 * its own. Read off the state of the panels instead, the flag went off and on again on every
		 * change of that state - closing a panel of the second level over the thread replayed the
		 * keyframes and collapsed the standing column to nothing before unfolding it again, dragging the
		 * feed of the parent with it. A thread that comes over a panel already there needs no opening at
		 * all: its column stands.
		 */
		updateThreadColumnOpening(newPanel: SidebarPanelType, previousPanel: SidebarPanelType)
		{
			// the duration of the keyframes of the column (`css/sidebar.css`)
			const COLUMN_OPEN_DURATION = 300;

			clearTimeout(this.threadColumnOpenTimeout);

			const threadArrives = newPanel === SidebarDetailBlock.threadDetail
				&& previousPanel.length === 0
				&& this.secondLevelPanelType.length === 0;
			if (!threadArrives)
			{
				this.threadOpensColumn = false;

				return;
			}

			this.threadOpensColumn = true;
			this.threadColumnOpenTimeout = setTimeout(() => {
				this.threadOpensColumn = false;
			}, COLUMN_OPEN_DURATION);
		},
		/**
		 * A thread reached through the list of threads takes the place of that list, and the list has to
		 * stay under it for the length of the ride: dropped in the frame the thread starts moving, it
		 * leaves the thread arriving over the panel of the top level, which the user did not ask for and
		 * which reads as the list disappearing from under them.
		 *
		 * The slot of the second level cannot carry that: both panels are one element with the component
		 * swapped inside, so the transition of the slot never runs. It is the swap itself that is given a
		 * transition (`components/sidebar-panel.js`), and the two panels then live side by side while it
		 * lasts. Only the ride between a thread and the panel it came from is worth the movement - the
		 * rest of the swaps stay instant, as they were.
		 */
		updateSecondLevelInnerTransition(newPanel: SidebarPanelType, previousPanel: SidebarPanelType)
		{
			const swapInsideTheSlot = newPanel.length > 0 && previousPanel.length > 0;
			const threadOnEitherSide = newPanel === SidebarDetailBlock.threadDetail
				|| previousPanel === SidebarDetailBlock.threadDetail;

			this.secondLevelInnerTransition = swapInsideTheSlot && threadOnEitherSide ? 'thread-layer' : '';
		},
		getEmitter(): EventEmitter
		{
			return this.$Bitrix.eventEmitter;
		},
	},
	template: `
		<div
			class="bx-im-sidebar__container"
			:class="{
				'--opened': sidebarOpened,
				'--active': isActive,
				'--thread-panel': threadPanelLaidOut,
				'--thread-opens-column': threadOpensColumn,
				'--thread-owns-column': threadOwnsColumn,
				'--thread-leaving': threadPanelLeaving,
				'--thread-expanded': threadPanelWide,
			}"
		>
			<Transition :name="topLevelTransitionName">
				<SidebarPanel
					v-if="topLevelPanelType"
					:dialogId="topLevelPanelDialogId"
					:panel="topLevelPanelType"
					:entityId="topLevelPanelEntityId"
				/>
			</Transition>
			<Transition :name="secondLevelTransitionName">
				<SidebarPanel
					v-if="secondLevelPanelType"
					:dialogId="secondLevelPanelDialogId" 
					:panel="secondLevelPanelType"
					:entityId="secondLevelPanelEntityId"
					:secondLevel="true"
					:innerTransition="secondLevelInnerTransition"
				/>
			</Transition>
		</div>
	`,
};
