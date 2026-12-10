import { ajax as Ajax, Event, Loc, Reflection, Type } from 'main.core';
import { LiveAnnouncer, type AriaLivePoliteness } from 'ui.a11y';
import { sendData } from 'ui.analytics';
import { Center as NotificationCenter } from 'ui.notification';

import { type SubSectionValue } from 'crm.ai.summary-sub-section';

export type SummaryLaunchOptions = {
	entityTypeId: number,
	entityId: number,
	subSection: SubSectionValue,
};

type LaunchResponse = { data?: { chatId?: number } };
type LaunchError = { errors?: Array<{ code?: string }>, code?: string };

type AnalyticsEvent = {
	tool: string,
	category: string,
	event: string,
	c_section: string,
	c_sub_section: string,
	p1: string,
	status: string,
};

// the surfaces of the foreign runtimes: each of them may be missing on the page
type TriggerApi = { openChatInRightPanel: (chatId: number) => void };
type MessengerApi = {
	openChat: (dialogId: string) => Promise<void>,
	openCopilot: (dialogId?: string) => Promise<void>,
};
type RightPanelApi = {
	isExpanded: () => boolean,
	collapse: () => void,
	subscribe: (event: string, handler: () => void) => void,
	unsubscribe: (event: string, handler: () => void) => void,
};
type SiteTemplateApi = { getRightPanelAiChat: () => RightPanelApi | null };
type WidgetChatQuery = (dialogId: string) => boolean;
type StoreApi = { getters?: { [name: string]: WidgetChatQuery } };
type MessengerCoreApi = { getStore: () => StoreApi | null };

const LAUNCH_ACTION = 'crm.v2.AiSummary.Launch.run';
const ACCESS_DENIED_ERROR = 'access_denied';
const SUMMARY_UNAVAILABLE_ERROR = 'summary_unavailable';

/**
 * How long the answer of the launch is waited for, in seconds - the unit the core counts the timeout
 * of a request in. Without one the request waits as long as the browser lets it, and the click is
 * held by the key of the element all that while: the operator hears the summary is coming and is
 * then left with neither it nor a way to ask again.
 */
const LAUNCH_TIMEOUT_SECONDS = 30;

// the form of the event repeats the one the engine of the triggers sends, so both land in one funnel
const ANALYTICS_TOOL = 'ai';
const ANALYTICS_CATEGORY = 'trigger_operations';
const ANALYTICS_EVENT = 'button_click';
const ANALYTICS_SECTION = 'crm';
const ANALYTICS_P1 = 'crm.client-summary';

/**
 * The summary shown in the right panel, remembered on the window of the portal.
 *
 * The panel tells nothing about the chat inside it, so the element of the shown summary and the
 * chat it was opened as are kept here. They are not kept in the scope of this module on purpose:
 * a card opened in a slider and a kanban in the document above it are different documents with
 * one panel for both.
 *
 * Only primitives are put on that window, and the pair is spread over two keys for that: an object
 * built in the document of a slider holds, through its prototype, the whole global object of that
 * document - and the window of the portal outlives every card opened in it.
 */
const SHOWN_SUMMARY_KEY = 'bxCrmAiSummaryShownKey';
const SHOWN_SUMMARY_CHAT_KEY = 'bxCrmAiSummaryShownChatId';
const COLLAPSE_WATCHED_KEY = 'bxCrmAiSummaryCollapseWatched';

type PortalMemory = {
	[SHOWN_SUMMARY_KEY]?: string | null,
	[SHOWN_SUMMARY_CHAT_KEY]?: number | null,
	[COLLAPSE_WATCHED_KEY]?: boolean,
};

const inFlight: Map<string, Promise<void>> = new Map();

/**
 * Opens the chat with the summary of the client of the element, or folds the panel back when that
 * very summary is the one shown in it.
 *
 * Never rejects: every refusal is answered by a notification of its own, so a click that was told
 * to be starting is never left to look as if the summary were still on its way.
 */
export function launchSummary(options: SummaryLaunchOptions): Promise<void>
{
	// the pair of the element is the key: the same client asked twice from two places is one request
	const key = `${options.entityTypeId}:${options.entityId}`;
	const running = inFlight.get(key);

	if (running)
	{
		return running;
	}

	if (collapseShownSummary(key))
	{
		return Promise.resolve();
	}

	const forget = () => {
		inFlight.delete(key);
	};

	const tracked = run(options, key).then(forget, forget);

	inFlight.set(key, tracked);

	return tracked;
}

/**
 * The answer of the action, taken over by a native promise.
 *
 * `runAction()` answers with the promise of the core, where a handler that returns nothing leaves
 * the next link of the chain unsettled forever. `Promise.resolve()` is no idle wrapping here: it
 * adopts that promise once, and the whole chain below settles by the rules of a native one.
 */
function callLaunchAction(entityTypeId: number, entityId: number): Promise<LaunchResponse>
{
	return Promise.resolve(Ajax.runAction(LAUNCH_ACTION, {
		data: { entityTypeId, entityId },
		timeout: LAUNCH_TIMEOUT_SECONDS,
	}));
}

function run({ entityTypeId, entityId, subSection }: SummaryLaunchOptions, key: string): Promise<void>
{
	announce(Loc.getMessage('CRM_AI_SUMMARY_LAUNCH_STARTED'));

	return callLaunchAction(entityTypeId, entityId)
		.then(
			(response: LaunchResponse) => {
				sendClickAnalytics('success', subSection);

				return openChat(Number(response?.data?.chatId), key);
			},

			// the refusal of the request alone: the handler stands beside the one above and not behind
			// it, so a failure of the opening is never counted and told about as a refusal of the launch
			(error: LaunchError) => {
				const code = resolveErrorCode(error);

				sendClickAnalytics(`error_${code}`, subSection);

				// no refusal is left silent: a chat opened instead would be read as the summary coming
				notify(refusalText(code));
			},
		)
		.catch((error) => {
			console.error('Crm: AI: SummaryLaunch: open chat error:', error);
		});
}

/**
 * What the operator is told about a refusal.
 *
 * A summary the portal does not offer any more is told apart from a failure of the run: the button
 * belongs to a state of the portal that is gone, no repeated click changes that, and asking for one
 * would leave the operator pressing until the page is reloaded.
 */
function refusalText(code: string): string | null | undefined
{
	if (code === ACCESS_DENIED_ERROR)
	{
		return Loc.getMessage('CRM_AI_SUMMARY_LAUNCH_ACCESS_DENIED');
	}

	if (code === SUMMARY_UNAVAILABLE_ERROR)
	{
		return Loc.getMessage('CRM_AI_SUMMARY_LAUNCH_UNAVAILABLE');
	}

	return Loc.getMessage('CRM_AI_SUMMARY_LAUNCH_FAILED');
}

/**
 * The section and the sub-section are told, not read from the address of the page: one and the same
 * page opens the summary from several places, and the address knows nothing about which one it was.
 *
 * A refusal is marked `error_<code>`, the very form the engine of the triggers sends into this
 * funnel, while the options of ui.analytics declare `status` as a closed set of four words. The
 * event is built by the type of this file and handed over as it is; widening that set, if the
 * funnel is worth it, belongs to the owners of ui.analytics.
 */
function sendClickAnalytics(status: string, subSection: string): void
{
	const event: AnalyticsEvent = {
		tool: ANALYTICS_TOOL,
		category: ANALYTICS_CATEGORY,
		event: ANALYTICS_EVENT,
		c_section: ANALYTICS_SECTION,
		c_sub_section: subSection,
		p1: ANALYTICS_P1,
		status,
	};

	try
	{
		sendData(event as Parameters<typeof sendData>[0]);
	}
	catch (error)
	{
		// analytics is not a part of the scenario: a failure here must not hold the chat back
		console.error('Crm: AI: SummaryLaunch: analytics send error:', error);
	}
}

function resolveErrorCode(error: LaunchError): string
{
	const code = error?.errors?.[0]?.code ?? error?.code ?? '';

	return Type.isStringFilled(code) ? code : 'unknown';
}

function getGlobal<Api>(path: string): Api | null
{
	return Reflection.getClass(path) as unknown as Api | null;
}

/**
 * The same class, but looked for in the window of the portal first.
 *
 * A card of an element is opened in a slider, and a slider is an iframe: the messenger and the
 * engine of the triggers are running in the document above it and not in the one of the card. Both
 * are of one origin, so the window above is reachable; a window that is not, and a page that is no
 * iframe at all, leave the class of the current document.
 */
function getPortalGlobal<Api>(path: string): Api | null
{
	const above = portalWindow();

	return (above === window ? null : resolveIn(above, path)) ?? getGlobal<Api>(path);
}

function portalWindow(): Window
{
	try
	{
		return window.top ?? window;
	}
	catch
	{
		return window;
	}
}

function resolveIn<Api>(root: Window, path: string): Api | null
{
	const holder = path.split('.').reduce(
		(current: any, name: string) => current?.[name],
		root as any,
	);

	return (holder ?? null) as Api | null;
}

function rightPanel(): RightPanelApi | null
{
	const template = getPortalGlobal<SiteTemplateApi>('BX.Intranet.Bitrix24.Template');

	if (!Type.isFunction(template?.getRightPanelAiChat))
	{
		return null;
	}

	return template.getRightPanelAiChat() ?? null;
}

function portalMemory(): PortalMemory
{
	return portalWindow() as unknown as PortalMemory;
}

/**
 * A repeated click on the button of the summary already shown folds the panel back.
 *
 * A panel showing anything else is left alone: the summary of another element and a chat the user
 * has taken the widget to are both brought back by the click below.
 */
function collapseShownSummary(key: string): boolean
{
	const panel = rightPanel();

	if (!Type.isFunction(panel?.isExpanded) || !Type.isFunction(panel.collapse))
	{
		return false;
	}

	const memory = portalMemory();
	const shownChatId = memory[SHOWN_SUMMARY_CHAT_KEY];

	if (
		!panel.isExpanded()
		|| memory[SHOWN_SUMMARY_KEY] !== key
		|| !Type.isNumber(shownChatId)
		|| panelShowsChat(shownChatId) === false
	)
	{
		return false;
	}

	panel.collapse();
	forgetShownSummary();

	return true;
}

function forgetShownSummary(): void
{
	const memory = portalMemory();

	memory[SHOWN_SUMMARY_KEY] = null;
	memory[SHOWN_SUMMARY_CHAT_KEY] = null;
}

/**
 * Whether the widget in the panel still shows this very chat.
 *
 * The chat inside the panel is led by the user: one created in the widget, or picked in its list,
 * leaves the summary behind while the panel stays open. Only the messenger knows which chat that
 * is, so a messenger that cannot answer - its application is not running in the window of the
 * portal - leaves the question open, and the memory of the shown summary decides alone.
 *
 * The getter below is internal to im: the module publishes no contract for the chat its widget
 * shows, so an answer of any other shape - a missing getter, a renamed one, a throw - is read as
 * "the messenger tells nothing" and never as "another chat". A published point for this question
 * has to be asked of the owners of im; until there is one, this is the only way to ask it.
 */
function panelShowsChat(chatId: number): boolean | null
{
	const core = getPortalGlobal<MessengerCoreApi>('BX.Messenger.v2.Application.Core');

	if (!Type.isFunction(core?.getStore))
	{
		return null;
	}

	try
	{
		const shownInWidget = core.getStore()?.getters?.['copilot/isChatOpenedInWidget'];

		return Type.isFunction(shownInWidget) ? shownInWidget(`chat${chatId}`) === true : null;
	}
	catch (error)
	{
		console.error('Crm: AI: SummaryLaunch: shown chat error:', error);

		return null;
	}
}

/**
 * The summary is remembered only for the chat opened in the right panel: the messenger below opens
 * a slider of its own, which the button has nothing to fold.
 */
function rememberShownSummary(key: string, chatId: number): void
{
	const panel = rightPanel();

	if (!panel)
	{
		return;
	}

	const memory = portalMemory();

	watchCollapse(panel);
	memory[SHOWN_SUMMARY_KEY] = key;
	memory[SHOWN_SUMMARY_CHAT_KEY] = chatId;
}

/**
 * The panel folded by anything but the button leaves the memory of the shown summary behind.
 *
 * The handler belongs to the document it is built in, and a card of an element is a document of a
 * slider: it is closed far more often than the portal above it, while the panel of the portal lives
 * on. So the subscription is dropped together with the document that made it - a panel holding a
 * handler of a closed document holds that whole document with it - and the panel that cannot be
 * unsubscribed from is left alone: the memory of the shown summary is then answered by the state of
 * the panel and of the widget alone.
 */
function watchCollapse(panel: RightPanelApi): void
{
	const memory = portalMemory();

	if (
		memory[COLLAPSE_WATCHED_KEY] === true
		|| !Type.isFunction(panel.subscribe)
		|| !Type.isFunction(panel.unsubscribe)
	)
	{
		return;
	}

	memory[COLLAPSE_WATCHED_KEY] = true;

	panel.subscribe('onCollapse', forgetShownSummary);

	Event.bindOnce(window, 'pagehide', () => {
		panel.unsubscribe('onCollapse', forgetShownSummary);

		// the next launch subscribes again, from the document it is made in
		memory[COLLAPSE_WATCHED_KEY] = false;
	});
}

/**
 * A click that has been told to be starting ends in a chat, whichever way the answer turned out.
 *
 * An answer carrying no chat to open, a page carrying neither the engine of the triggers nor the
 * messenger, and a messenger that refused to open the answered chat all mean one and the same thing:
 * the summary is running and only the way to its chat is missing. The plain chat is the deliberate
 * fallback for all three, and the operator is told exactly that.
 *
 * @return the promise of the opening, settled once the chat is there - it never rejects
 */
function openChat(chatId: number, key: string): Promise<void>
{
	// Number() of a missing chat is not a number, and a chat of zero is no chat either
	if (!Number.isInteger(chatId) || chatId <= 0)
	{
		return openPlainChat();
	}

	const trigger = getPortalGlobal<TriggerApi>('BX.AiAssistant.Trigger');

	if (Type.isFunction(trigger?.openChatInRightPanel))
	{
		trigger.openChatInRightPanel(chatId);
		rememberShownSummary(key, chatId);

		return Promise.resolve();
	}

	// the engine of the triggers is not on the page: the messenger opens the same chat
	const messenger = getPortalGlobal<MessengerApi>('BX.Messenger.Public');

	if (Type.isFunction(messenger?.openChat))
	{
		// the messenger answers with a promise and refuses through it - the chat of a summary that is
		// being written right then would otherwise go missing without a word
		return Promise.resolve()
			.then(() => messenger.openChat(`chat${chatId}`))
			.catch((error) => {
				console.error('Crm: AI: SummaryLaunch: summary chat error:', error);

				return openPlainChat();
			});
	}

	return openPlainChat();
}

/**
 * The chat of BitrixGPT is opened by the messenger itself, and the operator is told what happened:
 * the summary is being written and only its own chat could not be opened from here.
 *
 * It is not built here on purpose: creating a copilot chat writes into the store of the messenger,
 * and the store is raised by the messenger application. A card of an element is a document of its
 * own where that application was never started, so a chat built from there fails on an empty store.
 * `openCopilot()` is the published point of the messenger for this, and it is asked of the window
 * the messenger is actually running in.
 */
function openPlainChat(): Promise<void>
{
	const messenger = getPortalGlobal<MessengerApi>('BX.Messenger.Public');

	if (!Type.isFunction(messenger?.openCopilot))
	{
		notify(Loc.getMessage('CRM_AI_SUMMARY_LAUNCH_FAILED'));

		return Promise.resolve();
	}

	// the chat is spoken of only once it is open: a messenger that refused would leave the operator
	// with neither the summary nor the chat they were just promised
	return Promise.resolve()
		.then(() => messenger.openCopilot())
		.then(() => {
			notify(Loc.getMessage('CRM_AI_SUMMARY_LAUNCH_PLAIN_CHAT'));
		})
		.catch((error) => {
			console.error('Crm: AI: SummaryLaunch: plain chat error:', error);

			notify(Loc.getMessage('CRM_AI_SUMMARY_LAUNCH_FAILED'));
		});
}

function notify(text: string | null | undefined): void
{
	if (!Type.isStringFilled(text))
	{
		return;
	}

	NotificationCenter.notify({ content: text });

	// the balloon of the notification carries no live region, so the refusal is announced here
	announce(text, 'assertive');
}

/**
 * The run of the summary takes seconds and draws nothing until it ends, so its course is told to the
 * reader of the screen. The announcement belongs to the document the click was made in: a card opened
 * in a slider keeps its own live region, and the portal above it is not asked for one.
 */
function announce(message: string | null | undefined, politeness: AriaLivePoliteness = 'polite'): void
{
	if (Type.isStringFilled(message))
	{
		LiveAnnouncer.announce(message, politeness);
	}
}
