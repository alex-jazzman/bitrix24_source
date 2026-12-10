import {ajax as Ajax, Dom, Loc, Type} from "main.core";
import {PULL} from "pull.client";
import type {WaitingOptions, DocumentSession, BaseObject} from "./types";
import { submitShortLinkContinuation } from './short-link-continuation';
import type { ShortLinkContinuation } from './short-link-continuation';

export default class Waiting
{
	documentSession: DocumentSession = null;
	object: BaseObject = null;
	unifiedLinkMode: boolean = false;
	shortLinkContinuation: ?ShortLinkContinuation = null;

	constructor(waitingOptions: WaitingOptions)
	{
		const options = Type.isPlainObject(waitingOptions) ? waitingOptions : {};

		this.documentSession = options.documentSession;
		this.object = options.object;

		this.unifiedLinkMode = options.unifiedLinkMode;
		this.shortLinkContinuation = options.shortLinkContinuation ?? null;

		const loader = new BX.Loader({
			target: options.targetNode,
		});
		loader.show();
		if (loader.layout)
		{
			Dom.attr(loader.layout, 'aria-hidden', 'true');
		}

		this.announceTitle();

		this.bindEvents();

		this.handleSavedDocument({});
	}

	announceTitle(): void
	{
		// ui.a11y is loaded by the page (saving.php), not imported, so the bundle does not depend on it
		BX.UI?.Accessibility?.LiveAnnouncer?.announce(
			Loc.getMessage('DISK_FILE_EDITOR_ONLYOFFICE_WAITING_NEW_VERSION_TITLE'),
		);
	}

	bindEvents(): void
	{
		PULL.subscribe({
			type: BX.PullClient.SubscriptionType.Server,
			moduleId: 'disk',
			command: 'onlyoffice',
			callback: this.handleSavedDocument.bind(this),
		});
	}

	handleSavedDocument(data): void
	{
		console.log('handleSavedDocument', data);

		Ajax.runAction('disk.api.onlyoffice.continueWithNewSession', {
			mode: 'ajax',
			json: {
				sessionId: this.documentSession.id,
				documentSessionHash: this.documentSession.hash,
			},
		}).then((response) => {
			if (response.status === 'success')
			{
				// A short opening goes on at its own address, which resolves the link again.
				if (submitShortLinkContinuation(this.shortLinkContinuation))
				{
					return;
				}

				if (this.unifiedLinkMode)
				{
					window.location.reload();
				}
				else
				{
					document.location.href = response.data.documentSession.link;
				}
			}
		});
	}
}
