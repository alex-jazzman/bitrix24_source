import { IBaseRecentService } from '../base/type';
import { RecentModelState } from '../../../../model/recent/src/types';
import { RecentCallData } from '../../../../../messenger/lib/element/recent/types/call';
import { RecentWidgetItemButton } from '../../../../lib/element/recent/types/base';

export interface IRenderService extends IBaseRecentService
{
	hasItemRendered(id: string): boolean;
	hasItemPending(id: string): boolean;
	getItemCollectionSize(): number;
	// leaves out the call rows and the empty state row
	getItemCollectionSizeWithoutCallRows(): number;
	getCallRowCount(): number;
	getSections(): Array<string>;
	showLoader(section?: string):void;
	hideLoader(section?: string): void;
	renderInstant(options?: RenderInstantOptions): Promise<void>;
	beginCoalescingScope(scopeId: string): void;
	endCoalescingScope(scopeId: string): void;
	isCoalescing(): boolean;
	markCompositionChanged(): void;
	getItemList(): Array<RecentItem>;
	setItems(itemList: Array<RecentModelState>, options?: object): void;
	upsertItems(itemList: Array<RecentModelState>, options?: UpsertOptions): void;
	deleteItems(itemList: Array<RecentModelState | CallItemData | {id: string}>, options?: DeleteItemsOptions): void;

	setPreparedItems(itemList: Array<RecentItem>, options?: object): void;
	upsertPreparedItems(itemList: Array<RecentItem>, options?: UpsertOptions): void;

	registerSelfInjectedRowProvider(provider: SelfInjectedRowProvider): void;
	unregisterSelfInjectedRowProvider(provider: SelfInjectedRowProvider): void;

	executeAfterRender(callback: Function): void;

	getRenderStats(): RenderStats;
	resetRenderStats(): void;
}

export type RenderStats = {
	setItemsToNative: number,
	addItemsToNative: number,
	updateItemsToNative: number,
	removeFromNative: number,
	queuePasses: number,
	forcedPasses: number,
	compositionForcedPasses: number,
	scopeFinalPasses: number,
	markedPasses: number,
	skippedIdenticalSetItems: number,
	compositionSignals: number,
};

export type UpsertOptions = {
	findItemMethod?: 'findInCollection' | 'findInNative',
	skipCheckEquality?: boolean,
};

export type RenderInstantOptions = {
	// marks the call as coming from a direct user action or a live external event:
	// such a call goes through an active coalescing scope
	force?: boolean,
};

// the self-injected rows the owner wants on the screen right now: a full replace sends them to the native list
// in the same call as the content
export type SelfInjectedRowProvider = () => Array<RecentItem>;

export type DeleteItemsOptions = {
	// a service row (pagination loader, parent pseudo row, active call banner, empty state row)
	// is not part of the composition, so its removal does not push the accumulated batch out
	isServiceRow?: boolean,
};

declare type CommonRenderServiceProps = {
	sections: Array<string>,
	defaultSection: string,
	// overrides the idle limit of the coalescing scope; used by tests
	coalescingIdleLimitMs?: number,
	convertorExtension: (items: Array<RecentItem | object>) => Array<RecentWidgetItem | object>,
	// the folder the list of the tab shows, when the layout of folders has one for it
	folderId?: number,
	// Every field is optional on purpose: a tab config passes only the options it overrides,
	// the render service defaults the rest (`this.props.itemOptions ?? {}`).
	itemOptions?: {
		showCounter?: boolean,
		showActions?: boolean,
		showDraft?: boolean,
		showPin?: boolean,
		getOrder?: (item: RecentItem) => number,
		getDisplayedDate?: (item: RecentItem) => string,
		getRecentItemButton?: (itemId: string) => RecentWidgetItemButton | null,
		// present while the list of the tab has a folder-scoped source of the pin; its absence
		// leaves a row reading its general pin flag
		isPinnedInFolder?: (itemId: string) => boolean,
		// MuteRuleSet of lib/mute: the rules of the muted folders, taken once per batch; a row takes
		// it out of its options
		muteRuleSet?: { chatIds: Set<number>, recentSections: Map<string, Set<number | null>> },
	},
}

// Events the render service sends through the emitter of its own tab. Declared globally: the
// subscribing services reference the payloads from JSDoc, without importing the file.
declare type RecentRenderEvents = {
	itemCollectionSizeChanged: [number],
	// leaves out the call rows and the empty state row. Tracked apart from the raw size: one pass
	// may add a call row and remove the last chat, leaving the raw size as it was
	itemCollectionSizeWithoutCallRowsChanged: [number],
	// the empty state service picks between the overlay and its row by it: the native list keeps
	// no overlay over rows
	callRowCountChanged: [number],
	// a pass that replaced the native set whole has just ended, so the self-injected rows no provider
	// brought with it are gone from the screen. Empty payload: a subscriber reads its own state itself
	fullReplaceCompleted: [],
};

declare type CallItemData = {
	type: 'call',
	id: string,
	call: RecentCallData,
	callStatus: string
};
