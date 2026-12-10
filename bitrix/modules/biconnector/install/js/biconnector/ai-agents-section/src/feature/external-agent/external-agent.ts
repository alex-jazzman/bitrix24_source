import { Dom, Loc, Runtime, Tag, Type } from 'main.core';
import { AirButtonStyle, Button, ButtonSize, type ButtonOptions } from 'ui.buttons';
import { Chip, ChipDesign, ChipSize } from 'ui.system.chip';
import {
	formatValidity,
	readConnectionStatus,
	type ConnectionStatus,
} from 'biconnector.ai-agent-connection-status';

const EXTENSION_NAME = 'biconnector.ai-agent-connection';

const STATUS_CLASS = 'biconnector-ai-agents-external-agent__status';

const BUTTON_TEST_ID = 'ai-agents-connect-agent';
const STATUS_ROLE = 'external-agent-status';

type Connection = {
	show: () => void,
	destroy: () => void,
};

type ConnectionParams = {
	anchor: HTMLElement,
	onStatusChange: (status: ConnectionStatus) => void,
};

type ConnectionModule = {
	AiAgentConnection: new (params: ConnectionParams) => Connection,
};

export type ConnectionLoader = () => Promise<unknown>;

/** How the control learns the status before the popup is loaded, and how it prints the end of the connection. */
export type StatusSource = {
	read: () => Promise<ConnectionStatus>,
	format: (value: string | null) => string | null,
};

const defaultLoader: ConnectionLoader = (): Promise<unknown> => Runtime.loadExtension(EXTENSION_NAME);

const defaultStatusSource: StatusSource = { read: readConnectionStatus, format: formatValidity };

/**
 * The control of the external agent: the button opens the popup of biconnector.ai-agent-connection, and the chip
 * next to it tells how long the connection is valid. The status is read by a light request at once; the popup and
 * everything it needs are loaded at the first press only.
 */
export class ExternalAgent
{
	#slot: HTMLElement;
	#loader: ConnectionLoader;
	#button: Button;
	#statusNode: HTMLElement;
	#statusSource: StatusSource;

	#connection: Connection | null = null;
	// Once the popup has told the status, it is newer than the one read at the opening.
	#hasPopupStatus: boolean = false;
	#connectionPromise: Promise<Connection | null> | null = null;
	#isDestroyed: boolean = false;

	static mount(
		slot: HTMLElement | null,
		loader: ConnectionLoader = defaultLoader,
		statusSource: StatusSource = defaultStatusSource,
	): ExternalAgent | null
	{
		if (!Type.isElementNode(slot))
		{
			return null;
		}

		const agent = new ExternalAgent(slot as HTMLElement, loader, statusSource);
		void agent.#readStatus();

		return agent;
	}

	constructor(slot: HTMLElement, loader: ConnectionLoader, statusSource: StatusSource = defaultStatusSource)
	{
		this.#slot = slot;
		this.#loader = loader;
		this.#statusSource = statusSource;
		this.#statusNode = Tag.render`<span class="${STATUS_CLASS}" data-role="${STATUS_ROLE}"></span>`;
		this.#button = this.#createButton();

		Dom.clean(this.#slot);
		Dom.append(this.#button.render(), this.#slot);
	}

	destroy(): void
	{
		this.#isDestroyed = true;
		this.#connection?.destroy();
		this.#connection = null;
		Dom.clean(this.#slot);
	}

	#createButton(): Button
	{
		const options: Partial<ButtonOptions> = {
			text: Loc.getMessage('BICONNECTOR_AI_AGENTS_SECTION_CONNECT_AGENT') as string,
			useAirDesign: true,
			style: AirButtonStyle.FILLED_WHITE,
			size: ButtonSize.MEDIUM,
			dataset: { testid: BUTTON_TEST_ID },
			onclick: (): {} => {
				void this.#open();

				return {};
			},
		};

		return new Button(options as ButtonOptions);
	}

	#ensureConnection(): Promise<Connection | null>
	{
		this.#connectionPromise ??= this.#loadConnection();

		return this.#connectionPromise;
	}

	async #loadConnection(): Promise<Connection | null>
	{
		try
		{
			const module = await this.#loader() as ConnectionModule;
			if (this.#isDestroyed || !Type.isFunction(module?.AiAgentConnection))
			{
				return null;
			}

			this.#connection = new module.AiAgentConnection({
				anchor: this.#button.getContainer(),
				onStatusChange: (status: ConnectionStatus): void => {
					this.#hasPopupStatus = true;
					this.#showStatus(status);
				},
			});

			return this.#connection;
		}
		catch
		{
			// A failed load is retried at the next press.
			this.#connectionPromise = null;

			return null;
		}
	}

	async #readStatus(): Promise<void>
	{
		let status: ConnectionStatus;
		try
		{
			status = await this.#statusSource.read();
		}
		catch
		{
			return;
		}

		if (!this.#hasPopupStatus)
		{
			this.#showStatus(status);
		}
	}

	async #open(): Promise<void>
	{
		(await this.#ensureConnection())?.show();
	}

	#showStatus(status: ConnectionStatus): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		const phraseId = status.connected
			? 'BICONNECTOR_AI_AGENTS_SECTION_MANAGE_AGENT'
			: 'BICONNECTOR_AI_AGENTS_SECTION_CONNECT_AGENT';
		this.#button.setText(Loc.getMessage(phraseId) as string);

		this.#renderValidity(status.connected ? this.#formatValidity(status.expiresAt) : null);
	}

	#formatValidity(expiresAt: string | null): string | null
	{
		try
		{
			return this.#statusSource.format(expiresAt);
		}
		catch
		{
			return null;
		}
	}

	#renderValidity(date: string | null): void
	{
		Dom.clean(this.#statusNode);
		if (!Type.isStringFilled(date))
		{
			Dom.remove(this.#statusNode);

			return;
		}

		const chip: HTMLElement = new Chip({
			text: Loc.getMessage('BICONNECTOR_AI_AGENTS_SECTION_AGENT_CONNECTED_UNTIL', { '#DATE#': date }) as string,
			design: ChipDesign.FilledSuccess,
			size: ChipSize.Sm,
			rounded: true,
		}).render();
		// The chip tells a state and takes no action, so it stays out of the tab order.
		Dom.attr(chip, 'tabindex', null);

		Dom.append(chip, this.#statusNode);
		Dom.prepend(this.#statusNode, this.#slot);
	}
}
