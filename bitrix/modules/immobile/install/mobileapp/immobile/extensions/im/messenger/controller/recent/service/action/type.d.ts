import {RecentWidgetItemAction} from "../../../../../messenger/lib/element/recent/types/base";
import {RecentWidgetItem} from "../../../../../messenger/view/recent/types/recent-item";

export interface IActionService {
	onItemAction: (itemActionData: ItemActionEventData) => void;
}

export type ItemActionEventData = {
	action: RecentWidgetItemAction,
	item: RecentWidgetItem
}

export type RecentOperatorActionDeps = {
	store: MessengerCoreStore,
	logger: Logger,
	recentLocator: RecentLocator,
};

export type RecentOperatorAction = (deps: RecentOperatorActionDeps, itemId: string) => Promise<void>;

export type RecentOperatorActions = {
	answer: RecentOperatorAction,
	skip: RecentOperatorAction,
	spam: RecentOperatorAction,
	finish: RecentOperatorAction,
};
