import { Text } from 'main.core';

import { SidebarDetailBlock } from 'im.v2.const';

import { MainPanel } from './panels/main/main-panel';
import { TaskPanel } from './panels/task/task-panel';
import { FilePanel } from './panels/file/file-panel';
import { FileUnsortedPanel } from './panels/file-unsorted/file-unsorted-panel';
import { LinkPanel } from './panels/info/link-panel';
import { MarketPanel } from './panels/market/detail';
import { MeetingPanel } from './panels/meeting/meeting-panel';
import { MembersPanel } from './panels/members/members-panel';
import { FavoritePanel } from './panels/info/favorite-panel';
import { MessageSearchPanel } from './panels/message-search/message-search-panel';
import { ChatsWithUserPanel } from './panels/chats-with-user/chats-with-user-panel';
import { MultidialogPanel } from './panels/multidialog/multidialog-panel';
import { ScheduledPanel } from './panels/scheduled/scheduled-panel';
import { ThreadPanel } from './panels/thread/thread-panel';
import { ThreadDetailPanel } from './panels/thread/thread-detail-panel';

import '../css/sidebar-panel.css';
import '../css/detail.css';

// @vue/component
export const SidebarPanel = {
	name: 'SidebarPanel',
	components: {
		MainPanel,
		ChatsWithUserPanel,
		MembersPanel,
		FavoritePanel,
		LinkPanel,
		FilePanel,
		TaskPanel,
		MeetingPanel,
		MarketPanel,
		MessageSearchPanel,
		FileUnsortedPanel,
		MultidialogPanel,
		ScheduledPanel,
		ThreadPanel,
		ThreadDetailPanel,
	},
	props:
	{
		dialogId: {
			type: String,
			required: true,
		},
		panel: {
			type: String,
			required: true,
		},
		secondLevel: {
			type: Boolean,
			default: false,
		},
		entityId: {
			type: String,
			default: '',
		},
		/**
		 * The transition between two panels of one slot. A slot keeps its own element across the change
		 * of panel - only the component inside it is swapped - so the transition of the slot itself says
		 * nothing about that change, and without one here the panel that leaves is gone in the very frame
		 * the next one appears. Named by the sidebar, which is the one that knows which change deserves
		 * movement; empty means the swap is instant, as it was.
		 */
		innerTransition: {
			type: String,
			default: '',
		},
	},
	computed:
	{
		panelComponentName(): string
		{
			return `${Text.capitalize(this.panel)}Panel`;
		},
		/**
		 * The panel of a thread is the one laid out of the flow: it travels over the feed to take the
		 * width of the whole content area. The rest of the panels keep their column, and the modifier is
		 * what separates them - without it the layout of the thread reached the panel underneath it, and
		 * that panel jerked sideways when the thread left.
		 */
		isThreadDetail(): boolean
		{
			return this.panel === SidebarDetailBlock.threadDetail;
		},
		/**
		 * A swap with no transition named still goes through one: with an empty name the classes match
		 * no rule, the panel that leaves waits a frame for a duration nobody gave it, and the cache is
		 * deactivated over that wait. Turned off, the transition removes the leaving panel at once. The
		 * element itself stays mounted across the change - a slot that appears and disappears would take
		 * the cache of the panels down with it, and the arriving panel would then never animate.
		 */
		hasInnerTransition(): boolean
		{
			return this.innerTransition.length > 0;
		},
	},
	template: `
		<div class="bx-im-sidebar-panel__container" :class="{'--second-level': secondLevel, '--thread': isThreadDetail}">
			<Transition :name="innerTransition" :css="hasInnerTransition">
				<KeepAlive>
					<component
						:is="panelComponentName"
						:dialogId="dialogId"
						:entityId="entityId"
						:secondLevel="secondLevel"
						class="bx-im-sidebar-panel__component"
					/>
				</KeepAlive>
			</Transition>
		</div>
	`,
};
