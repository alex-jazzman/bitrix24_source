import { ajax, Dom, Loc, Runtime, Tag, Type } from 'main.core';
import { Alert } from 'ui.alerts';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import './css/style.css';

/** Where the stored state of the connection is read from: the mailbox itself is never asked. */
const CONNECTION_COMPONENT = 'bitrix:mail.client.message.list';
const CONNECTION_ACTION = 'getMailboxCachedConnectionStatus';

/**
 * The alert leaves the page without a word once the mailbox syncs again: a removed node says nothing
 * to a screen reader, while the state it stood for has changed (WCAG 4.1.3). `ui.a11y` is asked for
 * at that very moment - a page where the mailbox works carries it for nothing.
 */
function announceRecovery(): void
{
	const message = Loc.getMessage('MAIL_ERROR_BOX_MAILBOX_CONNECTION_RESTORED');
	if (!Type.isStringFilled(message))
	{
		return;
	}

	void Runtime
		.loadExtension('ui.a11y')
		.then(({ LiveAnnouncer }) => {
			LiveAnnouncer.announce(message);
		})
		// A page that cannot bring `ui.a11y` stays as silent as it was before
		.catch(() => {})
	;
}

export class ErrorBox
{
	#wrapper;
	#errorLink;
	#mailboxId;
	#alert: Alert | null = null;

	constructor(config)
	{
		const {
			wrapper = [],
			errorLink = '',
			currentMailboxId = null,
			mailboxConnected = true,
		} = config;

		if (currentMailboxId !== null)
		{
			this.#mailboxId = Number(currentMailboxId);
		}

		this.#wrapper = wrapper;
		this.#errorLink = errorLink;

		top.BX.addCustomEvent('MailClient:syncWasSuccessful', (data) => {
			this.#onSyncEvent(data, true);
		});

		top.BX.addCustomEvent('MailClient:syncFailedWithErrors', (data) => {
			this.#onSyncEvent(data, false);
		});

		/*
			The state of the connection comes with the page, so the alert of a mailbox that fell off long
			ago is here from the first render on and no longer waits for a synchronization that never
			starts (ERR-007). No request is made on this way in.
		*/
		this.#applyConnectionState(mailboxConnected);
	}

	destroy()
	{
		if (this.#alert === null)
		{
			return;
		}

		this.#alert.destroy();
		this.#alert = null;
	}

	build()
	{
		if (this.#alert !== null)
		{
			return;
		}

		// No close button: the alert leaves on its own once the mailbox syncs again (AC-032).
		this.#alert = new Alert({
			text: Loc.getMessage('MAIL_ERROR_BOX_MAILBOX_CONNECTION_ERROR'),
			color: Alert.Color.DANGER,
			icon: Alert.Icon.DANGER,
			size: Alert.Size.MD,
			// Air colours are read from the context of the surface, and this card is a light one. Without
			// the class the buttons take their colours from the branded background of the portal behind
			// the section, and a plain button hovers in colours drawn for another surface.
			customClass: 'ui-alert-mail-error-box --ui-context-content-light',
			afterMessageHtml: this.#renderActions(),
		});

		const container = this.#alert.render();
		Dom.attr(container, {
			'data-testid': 'mail-error-box',
			// The alert also comes up on a failed synchronization, long after the page was read: it is
			// a status message and has to reach a screen reader as one (WCAG 4.1.3).
			role: 'alert',
		});

		Dom.prepend(container, this.#wrapper);
	}

	/** One rule for both ways in: the alert lives while the mailbox does not connect. */
	#applyConnectionState(isConnected: boolean)
	{
		if (isConnected)
		{
			const wasShown = this.#alert !== null;
			this.destroy();

			if (wasShown)
			{
				announceRecovery();
			}

			return;
		}

		this.build();
	}

	#onSyncEvent(data, isConnected: boolean)
	{
		const {
			mailboxId,
		} = data;

		if (mailboxId === undefined || this.#mailboxId !== Number(mailboxId))
		{
			return;
		}

		// A synchronization that went through says by itself that the mailbox connects
		if (isConnected)
		{
			this.#applyConnectionState(true);

			return;
		}

		void this.#askConnectionState();
	}

	/**
	 * A synchronization request that did not go through is not a mailbox that does not connect: the
	 * same event carries the plain network error of the browser, and the alert states that the mailbox
	 * itself is broken. Only the server knows which of the two happened, so it is asked.
	 *
	 * The first render asks nothing: the state comes with the page (ERR-007). This way is the event,
	 * where no state comes at all.
	 */
	async #askConnectionState(): Promise<void>
	{
		try
		{
			const { data } = await ajax.runComponentAction(CONNECTION_COMPONENT, CONNECTION_ACTION, {
				mode: 'class',
				data: { mailboxId: this.#mailboxId },
			});

			// The server answers nothing at all when it cannot tell, and then nothing is claimed either
			if (Type.isBoolean(data))
			{
				this.#applyConnectionState(data);
			}
		}
		catch
		{
			// A request of ours failed, not the mailbox: the alert stays as it was
		}
	}

	#renderActions(): HTMLElement
	{
		const actions = Tag.render`<div class="mail-error-box__actions"></div>`;

		this.#getButtons().forEach((button) => button.renderTo(actions));

		return actions;
	}

	/** The settings action belongs to the connection alert. */
	#getButtons(): Button[]
	{
		// The settings of the mailbox are a page of this portal, and a page of the portal opens in place:

		const settingsButton = new Button({
			text: Loc.getMessage('MAIL_ERROR_BOX_SETTINGS_BUTTON'),
			link: this.#errorLink,
			dataset: { testid: 'mail-error-box-settings-btn' },
			className: 'mail-error-box__action',
			size: ButtonSize.SMALL,
			useAirDesign: true,
			style: AirButtonStyle.FILLED,
		});

		return [settingsButton];
	}
}
