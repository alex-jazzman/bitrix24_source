import { Loc } from 'main.core';
import { BitrixVue, defineComponent, type App } from 'ui.vue3';
import { createPinia, type Pinia } from 'ui.vue3.pinia';

import { EmbeddedChatHostRegistry } from 'call.lib.embedded-chat-host';
import { LocPlugin } from 'call.plugin.loc';
import {
	CallParticipantsGatewayKey,
	CallTimeFormatKey,
	ChatPanelHost,
	ChatPanelKey,
	CopilotNameKey,
	PhoneCallStarterKey,
	ScreenReaderAnnouncerKey,
	SyncCallsPage as SyncCallsPageView,
	UserProfileOpenerKey,
	useCallHistoryStore,
	type CallHistoryGateway,
	type CallLogFeed,
	type CallParticipantsGateway,
	type CallSeenGateway,
	type CallTimeFormat,
	type ChatPanel,
	type CopilotName,
	type PhoneCallStarter,
	type ScreenReaderAnnouncer,
	type UserProfileOpener,
} from 'call.component.view.sync-calls-page';

import { observeFeed } from './embedded-chat/observed-feed';
import { createPageChatHost } from './embedded-chat/page-chat-host';
import { formatCallTime } from './formatter/call-time-format';
import { createImChatPanel } from './gateway/im/chat-panel';
import { createSyncCallsApplicationResource } from './gateway/im/im-application';
import { createImPhoneCallStarter } from './gateway/im/phone-call-starter';
import { createImUserProfileOpener } from './gateway/im/user-profile-opener';
import { createPullCallLogFeed } from './gateway/pull/pull-feed';
import { createRestCallParticipantsGateway } from './gateway/rest/participants-gateway';
import { createRestCallHistoryGateway } from './gateway/rest/rest-gateway';
import { createRestCallSeenGateway } from './gateway/rest/seen-gateway';
import { createSidePanelPageCover } from './gateway/side-panel/page-cover';
import { createLiveScreenReaderAnnouncer } from './notification/screen-reader-announcer';

// The composition root of the calls page: the only place that knows which adapters satisfy the ports of the
// view layer. Statically the messenger is reached through its public facade im.public alone. The rest of it is
// loaded lazily, by a name through Runtime.loadExtension(): the embedded chat application on the first chat asked
// for, and the three private extensions of the messenger the phone port takes on the first telephony call.

/** The title a row falls back to; the mapper reads no dictionary of its own. */
const UNTITLED_PHRASE_CODE = 'CALL_SYNC_CALLS_ROW_UNTITLED';

// The settings of the telephony as \CIMMessenger::getPhoneSettings() composes them, under the names the
// phone manager of the messenger reads them by.
export type PhoneSettings = {
	phoneEnabled: boolean;
	deviceActive: boolean;
	defaultLineId: string;
	availableLines: string[];
	canInterceptCall: boolean;
	canPerformCallsByUser: boolean;
	canPerformCallsByLimits: boolean;
	canCallUserNumber: boolean;
	restApps: Record<string, unknown>[];
};

export type SyncCallsPageMountProps = {
	pageTitle: string;
	// the name of the AI assistant of the region, as the server knows it
	copilotName?: CopilotName;
	// absent on a portal without the messenger, and the telephony is then off
	phoneSettings?: PhoneSettings | null;
	// Known to the server alone. A guest sees the faces and the names and has no way into a card; an absent
	// field reads as an employee, the way a page of the product does.
	isGuest?: boolean;
};

export type SyncCallsPageMountResult = {
	unmount: () => void;
};

export type SyncCallsPageDependencies = {
	pageTitle: string;
	gateway: CallHistoryGateway;
	// The live feed of the journal; null and an absent field alike mean a page assembled without one: the list lives
	// on the pages it asked for and no event reaches it.
	feed?: CallLogFeed | null;
	// The write command of the journal; null and an absent field alike mean a page assembled without one: the
	// circle of a row goes off the screen and nothing is sent anywhere.
	seenGateway?: CallSeenGateway | null;
	timeFormat: CallTimeFormat;
	// The voice of the page; null and an absent field alike mean a page assembled without one, and the
	// list then says nothing: whoever sees the screen is told the very same things by the screen itself.
	screenReaderAnnouncer?: ScreenReaderAnnouncer | null;
	// An absent or empty name leaves the view to its generic one: the label never goes out with a gap.
	copilotName?: CopilotName;
	// The ports of the messenger; null and an absent field alike mean a page assembled without the port, and
	// the view keeps the state it already knows: the promo in the column, a row of telephony that does
	// nothing, the faces the row carries, names drawn as text.
	chatPanel?: ChatPanel | null;
	phoneCallStarter?: PhoneCallStarter | null;
	participantsGateway?: CallParticipantsGateway | null;
	userProfileOpener?: UserProfileOpener | null;
};

// The phone manager of the messenger is built out of the settings, and an absent value would turn "may a
// call be made" into an exception instead of a "no".
function disabledPhoneSettings(): PhoneSettings
{
	return {
		phoneEnabled: false,
		deviceActive: false,
		defaultLineId: '',
		availableLines: [],
		canInterceptCall: false,
		canPerformCallsByUser: false,
		canPerformCallsByLimits: false,
		canCallUserNumber: false,
		restApps: [],
	};
}

export function toPhoneSettings(settings: PhoneSettings | null | undefined): PhoneSettings
{
	return settings ?? disabledPhoneSettings();
}

/**
 * The port of the card of a participant, or none for a guest. The rule of the guest lives here and nowhere
 * else: the layer sees a port or no port, and no model or store carries a sign of a guest.
 */
export function createUserProfileOpener(isGuest: boolean): UserProfileOpener | null
{
	return isGuest ? null : createImUserProfileOpener();
}

// The detail column of the view is a slot; the application fills it with the host of the chat.
const rootComponent = defineComponent({
	name: 'CallSyncCallsPageApplication',
	components: { ChatPanelHost, SyncCallsPageView },
	props: {
		pageTitle: {
			type: String,
			required: true,
		},
	},
	template: /* HTML */ `
		<SyncCallsPageView :page-title="pageTitle">
			<template #detail>
				<ChatPanelHost/>
			</template>
		</SyncCallsPageView>
	`,
});

type MountedApplication = {
	application: App;
	// takes the host of the embedded chat of the page off the registry and refuses its watches
	removeHost: () => void;
};

// the page template mounts into a node it queried itself, so a second load of the same container has
// to replace what is already there instead of leaving an orphaned application behind
const mountedApplications: WeakMap<HTMLElement, MountedApplication> = new WeakMap();

// The counter behind useId() is private to an application and starts over, so two applications on one
// page would name their parts alike and a label of one would point into the other.
let applicationCount = 0;

// The host goes first: the call manager must not reach the stores of a page that is being taken down.
function unmountAt(container: HTMLElement): void
{
	const mounted = mountedApplications.get(container);

	if (!mounted)
	{
		return;
	}

	mounted.removeHost();
	mounted.application.unmount();
	mountedApplications.delete(container);
}

// a port that was not given is not put in at all, and the view sees the state it already knows
function provideGiven(application: App, key: string, port: unknown): void
{
	if (port)
	{
		application.provide(key, port);
	}
}

function assembleApp(dependencies: SyncCallsPageDependencies, pinia: Pinia): App
{
	const application: App = BitrixVue.createApp(rootComponent, { pageTitle: dependencies.pageTitle });

	applicationCount += 1;
	application.config.idPrefix = `call-sync-calls-${applicationCount}`;

	application.use(LocPlugin, {
		getMessage: (messageId: string, replacements?: Record<string, string>): string => {
			return Loc.getMessage(messageId, replacements) || messageId;
		},
		languageId: Loc.getMessage('LANGUAGE_ID') || 'en',
	});

	application.use(pinia);
	// the view layer is built with skip_core and has no date library, so the label is formatted here
	application.provide(CallTimeFormatKey, dependencies.timeFormat);

	provideGiven(application, ScreenReaderAnnouncerKey, dependencies.screenReaderAnnouncer);
	provideGiven(application, CopilotNameKey, dependencies.copilotName);
	provideGiven(application, ChatPanelKey, dependencies.chatPanel);
	provideGiven(application, PhoneCallStarterKey, dependencies.phoneCallStarter);
	provideGiven(application, CallParticipantsGatewayKey, dependencies.participantsGateway);
	provideGiven(application, UserProfileOpenerKey, dependencies.userProfileOpener);

	const callHistoryStore = useCallHistoryStore(pinia);

	callHistoryStore.setGateway(dependencies.gateway);
	// the store owns the subscription, the list decides how long it lives
	callHistoryStore.setFeed(dependencies.feed ?? null);
	callHistoryStore.setSeenGateway(dependencies.seenGateway ?? null);

	return application;
}

export class SyncCallsPage
{
	/**
	 * Assembles the application out of the parts it was given. Nothing is mounted here: what the page is
	 * made of and where it lives are two decisions, and only the first one has a source of data in it.
	 * No host of the embedded chat is registered: the call manager meets a page mounted by mount() only.
	 */
	static createApp(dependencies: SyncCallsPageDependencies): App
	{
		// a store of its own per application: a pinia shared by two mounts would carry the state of the
		// page that was taken down into the one that replaced it
		return assembleApp(dependencies, createPinia());
	}

	static mount(container: HTMLElement | null, props: SyncCallsPageMountProps): SyncCallsPageMountResult
	{
		// the container comes from a query in the page template: a page rendered without it has nothing
		// to mount into, which is not an error of the caller
		if (!container)
		{
			return {
				unmount: (): void => {},
			};
		}

		unmountAt(container);

		const untitledPhrase = Loc.getMessage(UNTITLED_PHRASE_CODE) || UNTITLED_PHRASE_CODE;
		const pinia = createPinia();
		const host = createPageChatHost(pinia, { isPageCovered: createSidePanelPageCover() });

		// the working set is assembled here and nowhere else: the page template passes no parts
		const application: App = assembleApp({
			pageTitle: props.pageTitle,
			gateway: createRestCallHistoryGateway({ untitledPhrase }),
			// the host reads a record of the journal once the store has taken it
			feed: observeFeed(createPullCallLogFeed({ untitledPhrase }), host.onRecord),
			seenGateway: createRestCallSeenGateway(),
			timeFormat: formatCallTime,
			screenReaderAnnouncer: createLiveScreenReaderAnnouncer(),
			copilotName: props.copilotName,
			// a resource of its own per page: the application of the messenger it raises is taken down by the
			// port of this page alone
			chatPanel: createImChatPanel({ loadApplication: createSyncCallsApplicationResource() }),
			phoneCallStarter: createImPhoneCallStarter({ phoneSettings: toPhoneSettings(props.phoneSettings) }),
			participantsGateway: createRestCallParticipantsGateway(),
			userProfileOpener: createUserProfileOpener(props.isGuest ?? false),
		}, pinia);

		application.mount(container);

		const unregisterHost = EmbeddedChatHostRegistry.register(host.port);

		mountedApplications.set(container, {
			application,
			removeHost: (): void => {
				unregisterHost();
				host.dispose();
			},
		});

		return {
			// the handle takes down the application it was issued for: once a later mount replaced it,
			// the newer one is not this handle's to take down
			unmount: (): void => {
				if (mountedApplications.get(container)?.application === application)
				{
					unmountAt(container);
				}
			},
		};
	}
}
