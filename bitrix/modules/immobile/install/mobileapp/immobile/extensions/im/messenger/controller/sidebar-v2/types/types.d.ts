/* eslint-disable no-unused-vars */

import { DialogId } from '../../../types/common';

type SidebarWidgetHeaderButton = {
	type: string,
	id: string,
	testId: string,
};

type SidebarMenuItem = {
	id: string,
	title: string,
	icon: object, // @see assets/icons/src/main
	testId: string,
	sectionCode?: string,
	isDestructive?: boolean,
	// an item that only opens a submenu has no action of its own
	onItemSelected?: () => {},
}

type SidebarContextMenuItem = SidebarMenuItem & {
	sort: number,
};

type SidebarPrimaryActionButton = {
	id: string,
	title: string,
	icon: object, // @see assets/icons/src/main
	onClick: () => {},
	selected?: boolean,
	disabled?: boolean,
	counter?: number | string,
	/** show the counter as it came, without folding everything above 99 into '99+' */
	showRawValue?: boolean,
	testIdSuffix?: string,
	renderCustomContent?: () => {},
	ahaMoment?: string,
	separatorAfter?: boolean,
};

type SidebarViewDefaultProps = {
	dialogId: DialogId,
	primaryActionButtons: SidebarPrimaryActionButton[],
	tabs: SidebarBaseTab[],
	widget: LayoutWidget,
	widgetNavigator: SidebarWidgetNavigator,
	widgetTitle: string,
	chatTitle: ChatTitle,
	isMessagesAutoDeleteDelayEnabled: boolean,
	callbacks?: {
		callUserProfile?: () => any,
	}
};

type SidebarPermissionManagerDefaultProps = {
	dialogId: DialogId,
	dialogHelper: object,
};

type SidebarControllerProps = {
	dialogId: DialogId;
	dialogLocator: Object;
	config?: SidebarHeaderIntegrationConfigParams | {};
	view: SidebarBaseView,
};

type SidebarViewTheme = {
	titleGap?: number,
};

type SidebarWidgetNavigator = {
	backToChat: () => Promise<any>,
	backToChatMessage: (number) => Promise<any>,
	backToDialogs: () => Promise<any>,
};

type SidebarTabProps = SidebarControllerProps

/** How the tab switcher addresses a tab: only the id is guaranteed to be there. */
type SidebarTabDescriptor = {
	id: string,
	title?: string,
};

/**
 * Handed to the tab content that has just taken the screen. `selectedByUser` is true for a tap on
 * the title of the tab and false when the tab was reached by a swipe, which walks through every tab
 * on the way and cannot tell a stop from a pass.
 */
type SidebarTabSelectedParams = {
	tab: SidebarTabDescriptor,
	selectedByUser: boolean,
};

/** Handed to the tab content that has just left the screen. */
type SidebarTabDeselectedParams = {
	tabId: string,
};

/**
 * What the list reports to its content while scrolling: indexes of the rows it
 * shows, grouped by section. Sidebar tabs render a single section, so the payload
 * always carries one entry.
 */
type SidebarViewableRowsPayload = Array<{ items: Array<number> }>;

type UserActionProps = {
	dialogId: DialogId;
	store: Object;
}

type UserActionRestServicePropsType = UserActionProps
