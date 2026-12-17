import { Event, Loc, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { BitrixVue } from 'ui.vue3';

import { DesktopApi } from 'im.v2.lib.desktop-api';
import { PhoneManager } from 'im.v2.lib.phone';

import { SummaryTab } from './component/summary-tab';
import { subscribeToStateChanges } from './pull-handler';
import { getState, SummaryApiError, type SummaryState } from './service/summary-api';

export const TAB_ID = 'crm_client_summary';

/**
 * `currentTabName` of the call window keeps the identifier of a custom tab with a prefix, while the
 * registry `customTabs` keeps it bare. Both spellings are needed, so both are named here.
 */
export const OWN_TAB = `custom${TAB_ID}`;

export const MEMO_KEY = 'crmAiClientSummaryMemo';

/**
 * The closing of the call window, announced by the window itself.
 *
 * It is `AfterClose` and not `BeforeClose` on purpose: the latter is announced by a window that goes
 * on living, when the operator is left writing the comment of the call
 * (`voximplant/install/js/voximplant/phone-calls/src/view/view.js`, `autoClose()`), while this one is
 * announced by every way the window really closes.
 */
const CALL_WINDOW_CLOSED = 'CallCard::AfterClose';

/**
 * The options the legacy custom events of the page are addressed by, the ones `BX.addCustomEvent()`
 * puts on a subscription to `window`: the name of such an event belongs to nobody and is resolved
 * globally.
 */
const GLOBAL_EVENT = { useGlobalNaming: true };

/**
 * The node the panel of the tabs is rebuilt inside of. A rebuild replaces the two children of it -
 * the row of the headers and the row of the bodies behind them - and keeps the node itself
 * (`createSidebarLayout()` in `voximplant/install/js/voximplant/phone-calls/src/view/view.js`).
 */
const PANEL_ROOT = '.im-phone-sidebar-wrap';

/**
 * The refusals that a repeated question cannot turn into an answer: the measure of the feature, the
 * client of the call and the right to read that client are all settled before the window is built,
 * and no redraw of the card changes any of them; a malformed request is built from the very same
 * identifier every pass.
 *
 * `call_not_found` is deliberately not one of them: at the start of a call there is no row of it
 * yet, and the next pass is then the useful retry.
 */
const PERMANENT_REFUSALS: Set<string> = new Set([
	'invalid_request',
	'summary_unavailable',
	'no_client',
	'access_denied',
]);

type MountedTab = {
	container: Element,
	remove: () => void,
	unmount: () => void,
};

/**
 * What one pass of the integration has to tell the next one. It lives on the call window: the window
 * is created anew for every call, so the memory of the previous call never reaches the next one.
 *
 * The application of the tab is kept here for the same reason. Nothing on the side of the call
 * window unmounts what was put into a custom tab, so the dropping of it is ours to do - and the one
 * window it may be dropped for is the window it was mounted in. A call coming in while the operator
 * is still writing the comment of the previous one leaves the old window on the screen: an
 * application dropped there would empty a tab that is being read, and the window keeps its record of
 * that tab, so no later pass would build it again.
 */
type TabMemo = {
	previousTabId: string | null,
	openedByUser: boolean,
	integrating: boolean,
	permanentlyRefused: boolean,
	watchedDocument: Document | null,
	stopWatchingChoice: (() => void) | null,
	mounted: MountedTab | null,
};

type SummaryTabInstance = {
	applyState: (state: SummaryState) => void,
};

type CallView = {
	callId: string,
	currentTabName: string | null,
	customTabs: { [tabId: string]: Object },
	elements: {
		tabs: { [tabName: string]: HTMLElement },
		tabsBody: { [tabName: string]: HTMLElement },
	},
	addTab: (title: string, tabId: string) => Promise<{ getContentContainerId: () => Element, remove: () => void }>,
	moreTabsMenu?: { close: () => void } | null,
	checkMoreButton?: () => void,
	setActiveTab: (options: Object) => void,
	[MEMO_KEY]?: TabMemo,
};

/**
 * ALG-01. The card calls this on every load, and several cards of one browser tab call it at once, so
 * a pass is safe to repeat and to overlap: the registry of the window tells an added tab from a
 * missing one, and the flag of the memo tells a pass that is still running.
 */
export async function integrate(): Promise<void>
{
	const callView = findCallView();
	if (!callView || !Type.isStringFilled(callView.callId))
	{
		return;
	}

	const memo = resolveMemo(callView);

	dropDetachedTab(callView);
	rememberActiveTab(callView);

	if (!callView.customTabs?.[TAB_ID] && !memo.integrating && !memo.permanentlyRefused)
	{
		memo.integrating = true;

		try
		{
			memo.permanentlyRefused = await openTab(callView);
		}
		finally
		{
			memo.integrating = false;
		}
	}

	watchTabChoice(callView);
	placeOwnTabLast(callView);
	restoreActiveTab(callView);
}

/**
 * The call window of the desktop application and the one of the browser are the same object under
 * two different roofs, and only this side of it is used here - nothing of it is changed.
 */
function findCallView(): CallView | null
{
	const view = DesktopApi.isDesktop()
		? (window as { PCW?: unknown }).PCW
		: PhoneManager.getInstance().getPhoneCallView();

	return (view ?? null) as CallView | null;
}

function resolveMemo(callView: CallView): TabMemo
{
	const holder = callView as { [MEMO_KEY]?: TabMemo };
	const memo = holder[MEMO_KEY] ?? {
		previousTabId: null,
		openedByUser: false,
		integrating: false,
		permanentlyRefused: false,
		watchedDocument: null,
		stopWatchingChoice: null,
		mounted: null,
	};

	holder[MEMO_KEY] = memo;

	return memo;
}

function dropMountedTab(callView: CallView): void
{
	const memo = resolveMemo(callView);
	const tab = memo.mounted;

	memo.mounted = null;

	// the listener of the choice outlives the panel it was bound for, so it goes with the window
	memo.stopWatchingChoice?.();

	// unmounting takes the subscription to the signal away with it
	tab?.unmount();
}

function removeRefusedTab(callView: CallView): void
{
	const memo = resolveMemo(callView);
	const tab = memo.mounted;
	memo.permanentlyRefused = true;
	memo.openedByUser = false;
	restoreActiveTab(callView);
	callView.moreTabsMenu?.close();
	dropMountedTab(callView);
	tab?.remove();
	callView.checkMoreButton?.();
}

/**
 * The application of a window whose tab has left the document, dropped. A tab still in the document
 * belongs to a window that is still on the screen, whatever else has happened on the page.
 */
function dropDetachedTab(callView: CallView): void
{
	const memo = resolveMemo(callView);

	if (memo.mounted !== null && !memo.mounted.container.isConnected)
	{
		dropMountedTab(callView);
	}
}

/**
 * The state is asked for before the tab is added: a refusal means the tab has no business in this
 * window at all, and the operator is told nothing.
 *
 * The tab is left listening to the signal of a finished generation, and the subscription goes when
 * the application does: a listener of a window that is gone would read the state of a call nobody is
 * in any more.
 *
 * @return whether the refusal is one that no repeated question can change
 */
async function openTab(callView: CallView): Promise<boolean>
{
	const { state, permanentlyRefused } = await readState(callView.callId);

	if (state === null)
	{
		return permanentlyRefused;
	}

	// the operator may have moved to another tab while the state was on the wire, and it is that
	// last choice of theirs the panel has to be given back to
	rememberActiveTab(callView);

	const title = Loc.getMessage('CRM_AI_CALL_CARD_SUMMARY_TAB_TITLE') ?? '';
	const tab = await callView.addTab(title, TAB_ID);
	const container = tab.getContentContainerId();

	// a tab put back into this window is given the very node of the removed one, so that one goes first
	dropMountedTab(callView);

	// what the tab shows now, kept for the handler of the signal: the tab tells of every state it takes
	let known: SummaryState = state;

	const application = BitrixVue.createApp(SummaryTab, {
		callId: callView.callId,
		onStateChange: (next: SummaryState) => {
			known = next;
		},
	});
	const tabComponent = application.mount(container) as unknown as SummaryTabInstance;

	tabComponent.applyState(state);

	application.onUnmount(subscribeToStateChanges({
		callId: callView.callId,
		known: () => known,
		apply: (next: SummaryState) => tabComponent.applyState(next),
		refuse: (error: SummaryApiError) => {
			if (PERMANENT_REFUSALS.has(error.code))
			{
				removeRefusedTab(callView);
			}
		},

		// the window of a call that ended takes the node of the tab with it and unmounts nothing, so
		// the first signal after that is where the application left behind is dropped
		isAlive: () => {
			if (container.isConnected)
			{
				return true;
			}

			dropDetachedTab(callView);

			return false;
		},
	}));

	const stopKeepingTheTabLast = keepOwnTabLast(callView);
	const stopWatchingTheWindow = watchWindowClose(callView);

	resolveMemo(callView).mounted = {
		container,
		remove: () => tab.remove(),
		unmount: () => {
			stopKeepingTheTabLast();
			stopWatchingTheWindow();
			application.unmount();
		},
	};

	return false;
}

/**
 * Puts the tab at the end of the panel and keeps it there.
 *
 * A tab has no say about the place it takes: the panel draws the custom tabs in the order they were
 * added and ahead of the list of the call, the form and the applications. Ours is added from the card
 * of the client - the earliest thing the window has - so it comes out leftmost, in front of
 * everything the operator opened the window for.
 *
 * So the place is taken by the node: the last header of the row is the rightmost tab. Every tab added
 * while the call goes on builds the panel anew and draws the headers again from the same registry, so
 * the placing is repeated at every rebuild - watched for on the node a rebuild keeps.
 *
 * The same rebuild hands the activity to the first custom tab of the registry, which is ours, so the
 * activity is given back from here too: the pass of the integration is long over by the time somebody
 * else adds a tab, and this is the only place that hears of it.
 *
 * @return the call that stops watching
 */
function keepOwnTabLast(callView: CallView): () => void
{
	placeOwnTabLast(callView);

	const panel = findPanel(callView);
	if (!panel)
	{
		return () => {};
	}

	const watch = new MutationObserver(() => {
		placeOwnTabLast(callView);
		restoreActiveTab(callView);
	});

	watch.observe(panel, { childList: true });

	return () => watch.disconnect();
}

/**
 * The node the panel is rebuilt inside of, reached through the header of our own tab: it is the one
 * header whose place in the window is known here.
 */
function findPanel(callView: CallView): HTMLElement | null
{
	return callView.elements?.tabs?.[OWN_TAB]?.closest(PANEL_ROOT) ?? null;
}

/**
 * The header of the tab and the body behind it, moved past everything they stand among. Both rows are
 * given the same order, so that the tab standing last is last wherever the panel is read.
 */
function placeOwnTabLast(callView: CallView): void
{
	putLast(callView.elements?.tabs?.[OWN_TAB]);
	putLast(callView.elements?.tabsBody?.[OWN_TAB]);
}

function putLast(node: HTMLElement | null | undefined): void
{
	const row = node?.parentElement;

	if (row && row.lastElementChild !== node)
	{
		row.append(node);
	}
}

/**
 * Drops the tab as soon as the window it lives in has closed.
 *
 * Nothing on the side of the call window unmounts what was put into a custom tab, and the window
 * takes the node of the tab away with it. Without this the application and its subscription to the
 * signal would stay in memory beside a node that has left the document - until the next call mounted
 * its own tab or the next signal about this client arrived, and neither is bound to happen at all.
 *
 * The signal names no window, and the page may hold more than one: a call coming in while the
 * operator is still writing the comment of the previous one leaves the old window on the screen. So
 * the closing is answered by the document and not by the signal alone - the window that closed is
 * the one whose node is gone, because a window destroys its own popup with everything in it before
 * it announces the closing (`dispose()` in `view.js`). A tab still in the document belongs to a
 * window that is still open: dropping it would empty a tab the operator is looking at, and the
 * window keeps its record of that tab, so no later pass would build it again.
 *
 * Every window on the page hears every closing, so a window whose own tab outlives the signal - a
 * popup hidden before it is destroyed - is asked again at the next one.
 *
 * @return the call that stops listening
 */
function watchWindowClose(callView: CallView): () => void
{
	const handleClose = (): void => dropDetachedTab(callView);

	EventEmitter.subscribe(EventEmitter.GLOBAL_TARGET, CALL_WINDOW_CLOSED, handleClose, GLOBAL_EVENT);

	return () => {
		EventEmitter.unsubscribe(EventEmitter.GLOBAL_TARGET, CALL_WINDOW_CLOSED, handleClose, GLOBAL_EVENT);
	};
}

/**
 * The state, together with the answer to whether asking for it again is worth anything.
 */
async function readState(callId: string): Promise<{ state: SummaryState | null, permanentlyRefused: boolean }>
{
	try
	{
		return { state: await getState(callId), permanentlyRefused: false };
	}
	catch (error)
	{
		return {
			state: null,
			permanentlyRefused: error instanceof SummaryApiError && PERMANENT_REFUSALS.has(error.code),
		};
	}
}

/**
 * The tab the activity is given back to. Our own tab is never remembered as that one: it is the tab
 * the operator was looking at instead of ours that the pass is about to take the activity from.
 */
function rememberActiveTab(callView: CallView): void
{
	if (callView.currentTabName === OWN_TAB)
	{
		return;
	}

	resolveMemo(callView).previousTabId = callView.currentTabName;
}

/**
 * The choice of the operator, read from the window once the window has answered the click.
 *
 * It is listened for on the whole document of the window and not on the node of the panel: a panel
 * too narrow for all its headers hides the rest behind "More", and those are chosen from a menu the
 * window raises in the body of the document (`_onTabMoreClick()` in `view.js`). A click on an item of
 * that menu never reaches the panel, and ours is the first tab to go under "More" - it is kept last
 * on purpose - so the panel alone would hear nothing of the very way our tab is opened in a narrow
 * window.
 *
 * The listener outlives every rebuild of the panel, and the document already listened to is
 * remembered, so one window never ends up with the same listener twice.
 *
 * The choice is read and not guessed from the node that was clicked: the window names the tab it has
 * made active, whether the click came from a header or from an item of the menu, and a click that
 * opened no tab at all leaves that name as it was.
 */
function watchTabChoice(callView: CallView): void
{
	const owner = findPanel(callView)?.ownerDocument;
	if (!owner)
	{
		return;
	}

	const memo = resolveMemo(callView);

	if (memo.watchedDocument === owner)
	{
		return;
	}

	memo.watchedDocument = owner;

	const handleClick = (): void => {
		memo.openedByUser = callView.currentTabName === OWN_TAB;

		rememberActiveTab(callView);
	};

	Event.bind(owner, 'click', handleClick);

	// the document outlives the window of the call, so the listener of a closed window is taken off it
	memo.stopWatchingChoice = () => {
		Event.unbind(owner, 'click', handleClick);

		memo.watchedDocument = null;
		memo.stopWatchingChoice = null;
	};
}

/**
 * A rebuild of the panel makes the first custom tab of the registry active, and ours is the one
 * registered earliest, so every rebuild - our own and anyone else's - lands on it.
 *
 * The activity is handed on to the tab the rebuild really meant, and a tab the operator opened
 * themselves is left where it is.
 */
function restoreActiveTab(callView: CallView): void
{
	const memo = resolveMemo(callView);

	if (callView.currentTabName !== OWN_TAB || memo.openedByUser)
	{
		return;
	}

	// the registry of the window is never cleaned, so a remembered header may be a node of a tab that
	// is no longer in the panel: showing its body would leave the panel empty
	const header = candidateTabs(callView, memo)
		.map((tabId: string) => callView.elements?.tabs?.[tabId])
		.find((node: HTMLElement | null | undefined) => node?.isConnected === true)
	;

	if (!header)
	{
		return;
	}

	callView.setActiveTab({
		tabId: header.dataset.tabId,
		tabBodyId: header.dataset.tabBodyId,
		restAppId: header.dataset.restAppId || '',
		hidden: false,
	});
}

/**
 * The tabs the activity may be handed on to, the likeliest first: the custom tab the panel would have
 * made active without us - the first one registered that is not ours - and then the tab the operator
 * was looking at, for a window where ours is the only custom tab there is.
 */
function candidateTabs(callView: CallView, memo: TabMemo): string[]
{
	const candidates: string[] = [];
	const foreign = Object.keys(callView.customTabs ?? {}).find((tabId: string) => tabId !== TAB_ID);

	if (foreign !== undefined)
	{
		candidates.push(`custom${foreign}`);
	}

	if (Type.isStringFilled(memo.previousTabId) && memo.previousTabId !== OWN_TAB)
	{
		candidates.push(memo.previousTabId);
	}

	return candidates;
}
