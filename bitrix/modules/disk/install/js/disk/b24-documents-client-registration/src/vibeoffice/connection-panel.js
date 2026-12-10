import { Dom, Event, Loc, Tag, Type } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { Button, ButtonColor } from 'ui.buttons';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';

import { VibeofficeConnectionApi } from './connection-api';
import { describeError, describeProbe } from './diagnostics';
import { type VibeofficeBoxState } from '../types';

export class VibeofficeConnectionPanel
{
	#container;
	#api;
	#state;
	#servers;
	#manualCredentialsReadable;
	#selectedServer = '';
	#busy = false;
	#confirming = false;
	#stateUncertain = false;
	#restoreRequired = false;
	#description = null;

	constructor({ container, api, initialState, servers = [], manualCredentialsReadable = false })
	{
		this.#container = container;
		this.#api = api ?? new VibeofficeConnectionApi();
		this.#state = initialState;
		this.#servers = servers;
		this.#manualCredentialsReadable = manualCredentialsReadable === true;
		this.#selectedServer = servers[0]?.proxy ?? '';
	}

	render(): void
	{
		Dom.clean(this.#container);
		const state = this.#state;
		if (!state.box)
		{
			return;
		}

		Dom.append(this.#region(), this.#container);
		if (this.#needsServer())
		{
			Dom.append(this.#serverSelector(), this.#container);
		}

		const actions = Tag.render`<div class="ui-btn-container ui-btn-container-spacing"></div>`;
		if (!state.managed)
		{
			this.#button(actions, 'connect', () => this.#connect());
		}
		this.#button(actions, 'check', () => this.#check());
		this.#button(actions, 'restore', () => this.#confirm('restore'));
		if (state.managed)
		{
			this.#button(actions, 'rotate', () => this.#confirm('rotate'));
		}

		if (state.managed ? state.activated : this.#manualCredentialsReadable)
		{
			const action = state.enabled ? 'disable' : 'enable';
			this.#button(actions, action, () => {
				if (state.enabled)
				{
					this.#confirm('disable');
				}
				else
				{
					void this.#run(() => this.#api.setEnabled(true));
				}
			});
		}
		Dom.append(actions, this.#container);
	}

	#region(): HTMLElement
	{
		const state = this.#state;
		const region = Tag.render`<div role="status" aria-live="polite"></div>`;
		region.setAttribute('aria-label', this.#message('PANEL_ARIA'));
		const stateSuffix = { none: 'NONE', issued: 'ISSUED', confirmed: 'CONNECTED' }[state.keyState] ?? 'NONE';
		Dom.append(this.#text(this.#message(`STATE_${stateSuffix}`)), region);
		Dom.append(this.#text(this.#message(state.enabled ? 'STATE_ENABLED' : 'STATE_DISABLED')), region);
		Dom.append(this.#text(this.#domainText()), region);
		for (const [visible, suffix] of [
			[state.customServerSelected, 'CUSTOM_SERVER'],
			[state.localOverride, 'LOCAL_OVERRIDE'],
		])
		{
			if (visible)
			{
				Dom.append(this.#text(this.#message(`STATE_${suffix}`)), region);
			}
		}

		if (Number.isSafeInteger(state.previousUntil) && state.previousUntil > 0)
		{
			const date = DateTimeFormat.format(DateTimeFormat.getFormat('FORMAT_DATETIME'), state.previousUntil);
			Dom.append(this.#text(this.#message('STATE_PREVIOUS_UNTIL', { '#DATE#': date })), region);
		}

		const description = this.#description ?? (this.#needsServer() && !this.#selectedServer
			? describeError({ code: 'server_list_unavailable', data: {} })
			: null)
		;
		if (description)
		{
			Dom.append(this.#text(description.text), region);
			Dom.append(this.#text(description.step), region);
		}

		return region;
	}

	async #connect(): Promise<void>
	{
		await this.#run(() => this.#api.connect(this.#serviceUrl(), this.#languageId()), true);
	}

	#message(suffix: string, replacements: Object = {}): string
	{
		return Loc.getMessage(`JS_B24_DOCUMENTS_VO_${suffix}`, replacements);
	}

	#text(text: string): HTMLElement
	{
		const element = Tag.render`<div></div>`;
		element.textContent = text;

		return element;
	}

	#domainText(): string
	{
		return this.#message('STATE_DOMAIN', { '#DOMAIN#': this.#state.requestDomain });
	}

	#needsServer(): boolean
	{
		return !this.#state.hasStoredRegistration;
	}

	#serviceUrl(): string
	{
		return this.#needsServer() ? this.#selectedServer : '';
	}

	#languageId(): string
	{
		return Loc.hasMessage('LANGUAGE_ID') ? Loc.getMessage('LANGUAGE_ID') : 'en';
	}

	#serverSelector(): HTMLElement
	{
		const label = Tag.render`<label class="ui-form-row"></label>`;
		Dom.append(this.#text(Loc.getMessage('JS_B24_DOCUMENTS_CLIENT_REGISTRATION_SELECT_SERVER_LABEL')), label);
		const select = Tag.render`<select class="ui-ctl-element"></select>`;
		for (const server of this.#servers)
		{
			const option = Tag.render`<option></option>`;
			option.value = server.proxy;
			option.textContent = server.region ? `${server.proxy} (${server.region})` : server.proxy;
			Dom.append(option, select);
		}
		select.value = this.#selectedServer;
		select.disabled = this.#busy || this.#confirming || this.#stateUncertain;
		Event.bind(select, 'change', () => {
			this.#selectedServer = select.value;
		});
		Dom.append(select, label);

		return label;
	}

	#button(container: HTMLElement, action: string, onClick: Function): void
	{
		const registration = action === 'connect' || action === 'restore';
		const unavailable = registration && (this.#state.localOverride
			|| this.#state.customServerSelected || (this.#needsServer() && !this.#selectedServer))
		;
		const disabled = this.#busy || this.#confirming || unavailable || (this.#stateUncertain && action !== 'check');
		const highlighted = action === 'connect' || (action === 'restore' && this.#restoreRequired);
		const button = new Button({
			text: this.#message(`BTN_${action.toUpperCase()}`),
			color: highlighted ? ButtonColor.PRIMARY : ButtonColor.LIGHT_BORDER,
			tag: Button.Tag.BUTTON,
			onclick: () => {
				if (!disabled)
				{
					onClick();
				}
			},
		});
		button.setDisabled(disabled);
		const element = button.render();
		element.setAttribute('type', 'button');
		element.dataset.action = action;
		Dom.append(element, container);
	}

	#checkbox(content: HTMLElement, field: string, text: string): HTMLInputElement
	{
		const label = Tag.render`
			<label class="ui-ctl ui-ctl-checkbox">
				<input type="checkbox" class="ui-ctl-element">
			</label>
		`;
		const input = label.querySelector('input');
		input.dataset.field = field;
		const caption = Tag.render`<span class="ui-ctl-label-text"></span>`;
		caption.textContent = text;
		Dom.append(caption, label);
		Dom.append(label, content);

		return input;
	}

	#confirm(action: string): void
	{
		const content = this.#text(this.#message(`CONFIRM_${action.toUpperCase()}`));
		let compromised = null;
		let domain = null;
		const requestDomain = this.#state.requestDomain;
		const serviceUrl = this.#serviceUrl();
		if (action === 'restore')
		{
			Dom.append(this.#text(this.#domainText()), content);
			compromised = this.#checkbox(content, 'compromised', this.#message('RESTORE_COMPROMISED'));
			if (Type.isStringFilled(this.#state.domain) && this.#state.domain !== requestDomain)
			{
				domain = this.#checkbox(content, 'domain', this.#message('CONFIRM_DOMAIN', {
					'#REQUEST_DOMAIN#': requestDomain, '#DOMAIN#': this.#state.domain,
				}));
			}
		}
		this.#confirming = true;
		this.render();
		const dialog = MessageBox.create({
			message: content,
			buttons: MessageBoxButtons.OK_CANCEL,
			okCaption: this.#message(`BTN_${action.toUpperCase()}`),
			onOk: () => {
				if (domain && !domain.checked)
				{
					domain.focus();

					return false;
				}
				this.#confirming = false;
				const request = {
					restore: () => this.#api.restore(
						serviceUrl,
						this.#languageId(),
						compromised.checked,
						domain ? requestDomain : '',
					),
					rotate: () => this.#api.rotate(),
					disable: () => this.#api.setEnabled(false),
				}[action];
				void this.#run(request, action !== 'disable');

				return true;
			},
			popupOptions: {
				events: {
					onPopupClose: () => {
						this.#confirming = false;
						this.render();
					},
				},
			},
		});
		dialog.show();
	}

	async #check(): Promise<void>
	{
		if (this.#stateUncertain)
		{
			await this.#run(async () => ({ state: await this.#api.getState() }));

			return;
		}
		await this.#run(() => this.#api.check());
	}

	async #run(request: Function, checkAfter: boolean = false): Promise<void>
	{
		if (this.#busy)
		{
			return;
		}
		this.#busy = true;
		this.#description = null;
		this.render();
		try
		{
			this.#apply(await request());
			if (checkAfter)
			{
				this.#apply(await this.#api.check());
			}
			this.#restoreRequired = false;
			this.#stateUncertain = false;
		}
		catch (error)
		{
			this.#description = describeError(error);
			this.#restoreRequired = ['vibeoffice_restore_required', 'vibeoffice_unknown_key'].includes(error?.code);
			if (['vibeoffice_request_interrupted', 'vibeoffice_feature_change_failed'].includes(error?.code))
			{
				this.#stateUncertain = true;
				try
				{
					this.#state = await this.#api.getState();
					this.#stateUncertain = false;
				}
				catch
				{
					// Recovery stays blocked until a subsequent state read succeeds.
				}
			}
		}
		finally
		{
			this.#busy = false;
			this.render();
		}
	}

	#apply(result: {state: VibeofficeBoxState, probe?: Object}): void
	{
		this.#state = result.state;
		if (result.probe)
		{
			this.#description = describeProbe(result.probe);
		}
	}
}
