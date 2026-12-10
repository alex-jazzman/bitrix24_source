import { type JsonObject } from 'main.core';
import { BIcon, Outline as OutlineIcons } from 'ui.icon-set.api.vue';

import { BaseMenu } from 'im.v2.lib.menu';
import { RecentType, SystemFolderCode } from 'im.v2.const';

import { RecentHeaderMenu } from './classes/recent';
import { TaskHeaderMenu } from './classes/task';
import { CollabHeaderMenu } from './classes/collab/collab';
import { BaseRecentHeaderMenu } from './classes/base';
import { CollabDefaultHeaderMenu } from './classes/collab/default';
import { CollabChatHeaderMenu } from './classes/collab/chat';
import { CollabCalendarHeaderMenu } from './classes/collab/calendar';
import { CollabCopilotHeaderMenu } from './classes/collab/copilot';
import { AllFolderHeaderMenu } from './classes/all-folder';
import { MeetingHeaderMenu } from './classes/meeting';

import './css/header-menu.css';

const MenuClass = {
	[RecentType.taskComments]: TaskHeaderMenu,
	[RecentType.collab]: CollabHeaderMenu,
	[RecentType.default]: RecentHeaderMenu,
	[RecentType.collabDefault]: CollabDefaultHeaderMenu,
	[RecentType.collabChat]: CollabChatHeaderMenu,
	[RecentType.calendar]: CollabCalendarHeaderMenu,
	[RecentType.copilot]: CollabCopilotHeaderMenu,
	[SystemFolderCode.all]: AllFolderHeaderMenu,
	[SystemFolderCode.meeting]: MeetingHeaderMenu,
};

// @vue/component
export const HeaderMenu = {
	name: 'HeaderMenu',
	components: { BIcon },
	props: {
		unreadMode: {
			type: Boolean,
			default: false,
		},
		recentSection: {
			type: String,
			default: null,
		},
		menuKey: {
			type: String,
			default: null,
		},
		parentChatId: {
			type: Number,
			default: 0,
		},
	},
	emits: ['toggleUnreadMode'],
	data(): JsonObject
	{
		return {
			showMenu: false,
		};
	},
	computed: {
		OutlineIcons: () => OutlineIcons,
	},
	created()
	{
		this.contextMenuManager = new MenuClass[this.menuKey ?? this.recentSection]();

		this.contextMenuManager.subscribe(BaseMenu.events.close, this.closeMenu);
		this.contextMenuManager.subscribe(BaseRecentHeaderMenu.events.onToggleUnreadMode, this.onToggleUnreadMode);
	},
	beforeUnmount()
	{
		this.contextMenuManager.destroy();
	},
	methods: {
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
		onToggleUnreadMode()
		{
			this.$emit('toggleUnreadMode');
		},
		openMenu(event: PointerEvent)
		{
			const context = {
				parentChatId: this.parentChatId,
			};

			this.contextMenuManager.openMenu(context, event.currentTarget);

			this.showMenu = true;
		},
		closeMenu()
		{
			this.showMenu = false;
		},
		onClick(event: PointerEvent)
		{
			if (this.unreadMode)
			{
				this.onToggleUnreadMode();

				return;
			}

			if (this.showMenu)
			{
				this.closeMenu();

				return;
			}

			this.openMenu(event);
		},
	},
	template: `
		<button
			class="bx-im-list-container-header-menu__container"
			:class="{'--active': unreadMode, '--menu-opened': showMenu }" 
			:aria-label="loc('IM_LIST_CONTAINER_HEADER_MENU_FILTER_ARIA')"
			:aria-pressed="unreadMode"
			@click="onClick"
		>
			<BIcon
				class="bx-im-list-container-header-menu-icon"
				:name="OutlineIcons.FILTER_FUNNEL"
				:aria-hidden="true"
			/>
		</button>
	`,
};
