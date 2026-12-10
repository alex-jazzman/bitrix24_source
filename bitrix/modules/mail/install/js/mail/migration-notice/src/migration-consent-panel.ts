import { Dom, Runtime, Tag, Text, Type } from 'main.core';
import 'ui.alerts';
import { type AirButtonStyle, type Button, type ButtonSize } from 'ui.buttons';

import { openMigrationControlPanel } from './control-panel';
import { runMigrationAction } from './migration-action';
import { type NoticeAction } from './types';

const TRANSFER_MAIL = 'transfer_mail';

export type MigrationConsentPanelOptions = {
	container: HTMLElement,
	title: string,
	text: string,
	actions: NoticeAction[],
	onConsentGranted?: () => void,
};

type ConsentPanelUi = {
	AirButtonStyle: typeof AirButtonStyle,
	Button: typeof Button,
	ButtonSize: typeof ButtonSize,
};

/** A persistent consent offer on the mailbox settings page. */
export class MigrationConsentPanel
{
	#panel: HTMLElement | null = null;

	static async create(options: MigrationConsentPanelOptions): Promise<MigrationConsentPanel>
	{
		const ui = await Runtime
			.loadExtension('ui.buttons')
			.then((exports: unknown): ConsentPanelUi => exports as ConsentPanelUi)
		;

		return new MigrationConsentPanel(options, ui);
	}

	constructor(
		private readonly options: MigrationConsentPanelOptions,
		private readonly ui: ConsentPanelUi,
	)
	{}

	show(): void
	{
		if (this.#panel !== null)
		{
			return;
		}

		const titleId = 'mail-migration-consent-panel-title';
		this.#panel = Tag.render`
			<div
				class="ui-alert ui-alert-primary ui-alert-md ui-alert-icon-info
					mail-migration-consent-panel --ui-context-content-light"
				data-testid="mail-migration-consent-panel"
				role="region"
				aria-labelledby="${titleId}"
			>
				<span class="ui-alert-message">
				<span id="${titleId}" class="mail-migration-consent-panel__title">
					${Text.encode(this.options.title)}
				</span>
				${Text.encode(this.options.text)}
				${this.#renderActions()}
				</span>
			</div>
		`;

		Dom.append(this.#panel, this.options.container);
	}

	destroy(): void
	{
		Dom.remove(this.#panel);
		this.#panel = null;
	}

	#renderActions(): HTMLElement
	{
		const actions = Tag.render`<div class="mail-migration-consent-panel__actions"></div>`;

		this.options.actions.forEach((action: NoticeAction): void => {
			const isTransfer = action.id === TRANSFER_MAIL;
			const button = new this.ui.Button({
				text: action.label,
				link: isTransfer ? '' : action.url,
				props: !isTransfer && Type.isStringFilled(action.url) ? { target: '_blank' } : {},
				dataset: { testid: `mail-migration-consent-panel-${action.id}` },
				className: 'mail-migration-consent-panel__action',
				size: this.ui.ButtonSize.SMALL,
				useAirDesign: true,
				style: isTransfer ? this.ui.AirButtonStyle.FILLED : this.ui.AirButtonStyle.OUTLINE,
				onclick: (): {} => {
					if (isTransfer && Type.isStringFilled(action.migrationToken))
					{
						void runMigrationAction(
							button,
							(): ReturnType<typeof openMigrationControlPanel> => openMigrationControlPanel(
								action.migrationToken,
							),
						).then((outcome): void => {
							if (outcome === 'success' || outcome === 'sso_refused')
							{
								this.destroy();
								this.options.onConsentGranted?.();
							}
						});
					}

					return {};
				},
			} as ConstructorParameters<typeof Button>[0]);

			button.renderTo(actions);
		});

		return actions;
	}
}
