import { Loc } from 'main.core';
import { BitrixVue, type App } from 'ui.vue3';
import { createPinia } from 'ui.vue3.pinia';

import { LocPlugin } from 'call.plugin.loc';
import {
	CallTimeFormatKey,
	CopilotNameKey,
	ScreenReaderAnnouncerKey,
	SyncCallsPage as SyncCallsPageView,
	useCallHistoryStore,
	type CallHistoryGateway,
	type CallTimeFormat,
	type CopilotName,
	type ScreenReaderAnnouncer,
} from 'call.component.view.sync-calls-page';

import { formatCallTime } from './formatter/call-time-format';
import { createRestCallHistoryGateway } from './gateway/rest/rest-gateway';
import { createLiveScreenReaderAnnouncer } from './notification/screen-reader-announcer';

// The composition root of the calls page: the only place that knows which adapters satisfy the ports
// of the view layer. The page stands without the messenger, so nothing here reaches it.

/** The title a row falls back to; the mapper reads no dictionary of its own. */
const UNTITLED_PHRASE_CODE = 'CALL_SYNC_CALLS_ROW_UNTITLED';

export type SyncCallsPageMountProps = {
	pageTitle: string;
	// the name of the AI assistant of the region, as the server knows it
	copilotName?: CopilotName;
};

export type SyncCallsPageMountResult = {
	unmount: () => void;
};

export type SyncCallsPageDependencies = {
	pageTitle: string;
	gateway: CallHistoryGateway;
	timeFormat: CallTimeFormat;
	// The voice of the page; null and an absent field alike mean a page assembled without one, and the
	// list then says nothing: whoever sees the screen is told the very same things by the screen itself.
	screenReaderAnnouncer?: ScreenReaderAnnouncer | null;
	// An absent or empty name leaves the view to its generic one: the label never goes out with a gap.
	copilotName?: CopilotName;
};

// the page template mounts into a node it queried itself, so a second load of the same container has
// to replace what is already there instead of leaving an orphaned application behind
const mountedApplications: WeakMap<HTMLElement, App> = new WeakMap();

// The counter behind useId() is private to an application and starts over, so two applications on one
// page would name their parts alike and a label of one would point into the other.
let applicationCount = 0;

function unmountAt(container: HTMLElement): void
{
	const application = mountedApplications.get(container);

	if (!application)
	{
		return;
	}

	application.unmount();
	mountedApplications.delete(container);
}

export class SyncCallsPage
{
	/**
	 * Assembles the application out of the parts it was given. Nothing is mounted here: what the page is
	 * made of and where it lives are two decisions, and only the first one has a source of data in it.
	 */
	static createApp(dependencies: SyncCallsPageDependencies): App
	{
		const application: App = BitrixVue.createApp(SyncCallsPageView, { pageTitle: dependencies.pageTitle });

		applicationCount += 1;
		application.config.idPrefix = `call-sync-calls-${applicationCount}`;

		application.use(LocPlugin, {
			getMessage: (messageId: string, replacements?: Record<string, string>): string => {
				return Loc.getMessage(messageId, replacements) || messageId;
			},
			languageId: Loc.getMessage('LANGUAGE_ID') || 'en',
		});

		// a store of its own per application: a pinia shared by two mounts would carry the state of the
		// page that was taken down into the one that replaced it
		const pinia = createPinia();

		application.use(pinia);
		// the view layer is built with skip_core and has no date library, so the label is formatted here
		application.provide(CallTimeFormatKey, dependencies.timeFormat);

		// a port that was not given is not put in at all, and the list sees the state it already knows
		if (dependencies.screenReaderAnnouncer)
		{
			application.provide(ScreenReaderAnnouncerKey, dependencies.screenReaderAnnouncer);
		}

		if (dependencies.copilotName)
		{
			application.provide(CopilotNameKey, dependencies.copilotName);
		}

		useCallHistoryStore(pinia).setGateway(dependencies.gateway);

		return application;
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

		// the working set is assembled here and nowhere else: the page template passes no parts
		const application: App = SyncCallsPage.createApp({
			pageTitle: props.pageTitle,
			gateway: createRestCallHistoryGateway({ untitledPhrase }),
			timeFormat: formatCallTime,
			screenReaderAnnouncer: createLiveScreenReaderAnnouncer(),
			copilotName: props.copilotName,
		});

		application.mount(container);
		mountedApplications.set(container, application);

		return {
			// the handle takes down the application it was issued for: once a later mount replaced it,
			// the newer one is not this handle's to take down
			unmount: (): void => {
				if (mountedApplications.get(container) === application)
				{
					unmountAt(container);
				}
			},
		};
	}
}
