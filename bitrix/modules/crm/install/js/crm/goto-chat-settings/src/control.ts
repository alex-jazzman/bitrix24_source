import { Dom, Event, Loc, Tag, Text } from 'main.core';
import { Menu, type MenuItemOptions, type Popup } from 'main.popup';
import { Button, ButtonIcon } from 'ui.buttons';
import { labelFormControls } from 'bizproc.a11y';

export type Sender = {
	id: string;
	name: string;
	canUse: boolean;
	fromList: { id: string | number; name: string; isDefault?: boolean }[];
	isConfigurable?: boolean;
	isDemo?: boolean | null;
	isTemplatesBased?: boolean;
	manageUrl?: string | null;
};

export type GoToChatDialogData = {
	senderType: string;
	senderId: string;
	from: string;
	lineId: string;
	senders: Sender[];
	lines: { id: number; name: string }[];
	connectorCode: string;
	marketUrl?: string;
};

type ProviderSelection = Pick<GoToChatDialogData, 'senderType' | 'senderId' | 'from'>;
type ProviderPresentation = { label: string; notice: string; manageUrl?: string | null };

const controls = new WeakMap<HTMLElement, ProviderControl>();
const SELECT_CLASS = [
	'bizproc-type-control',
	'bizproc-type-control-select',
	'bizproc-type-control-select-wide',
	'--rounded',
	'crm-gotochat-select',
].join(' ');

export function mountGoToChatSettings(root: HTMLElement, data: GoToChatDialogData, popup?: Popup | null): void
{
	unmountGoToChatSettings(root);
	const control = new ProviderControl(root, data);
	controls.set(root, control);
	popup?.subscribeOnce('onDestroy', () => {
		if (controls.get(root) === control)
		{
			unmountGoToChatSettings(root);
		}
	});
	labelFormControls(root, {
		blockSelector: '.bizproc-automation-popup-settings',
		labelSelector: ':scope > .bizproc-automation-popup-settings-title',
		groupSelector: '[data-role="gotochat-provider"], [data-role="gotochat-line"]',
	});
}

export function unmountGoToChatSettings(root: HTMLElement): void
{
	controls.get(root)?.destroy();
	controls.delete(root);
}

function safeUrl(value?: string | null): string
{
	if (!value || value.trim() === '')
	{
		return '';
	}

	try
	{
		const url = new URL(value, window.location.href);

		return ['http:', 'https:'].includes(url.protocol) ? value : '';
	}
	catch
	{
		return '';
	}
}

class ProviderControl
{
	#root: HTMLElement;
	#data: GoToChatDialogData;
	#slot: HTMLElement;
	#button: Button;
	#manage: Button;
	#notice: HTMLElement;
	#menu: Menu;
	#lineSlot: HTMLElement;
	#lineButton: Button;
	#lineMenu: Menu;
	#fields: Record<keyof ProviderSelection | 'lineId', HTMLInputElement>;
	#expressionInput: HTMLInputElement | null;
	#expressionControl: HTMLElement | null;

	constructor(root: HTMLElement, data: GoToChatDialogData)
	{
		this.#root = root;
		this.#data = data;
		this.#expressionInput = root.querySelector<HTMLInputElement>('[data-provider-expression]');
		this.#expressionControl = this.#expressionInput?.closest<HTMLElement>('.bizproc-automation-popup-select')
			?? this.#expressionInput;
		this.#fields = {
			senderType: this.#getField('senderType'),
			senderId: this.#getField('senderId'),
			from: this.#getField('from'),
			lineId: this.#getField('lineId'),
		};
		this.#slot = root.querySelector('[data-role="gotochat-provider"]')
			?? Tag.render`<div data-role="gotochat-provider"></div>`;
		if (!this.#slot.parentNode)
		{
			Dom.append(this.#slot, root);
		}
		this.#button = new Button({
			baseClass: SELECT_CLASS,
			collapsedIcon: ButtonIcon.LIST,
			props: {
				type: 'button',
				'aria-label': Loc.getMessage('CRM_GOTOCHAT_PROVIDER_ARIA_LABEL') ?? '',
				'aria-haspopup': 'menu',
				'aria-expanded': 'false',
			},
			dataset: { testid: 'crm-gotochat-provider' },
			onclick: () => {
				this.#menu.toggle();

				return false;
			},
		});
		this.#manage = new Button({
			baseClass: 'bizproc-automation-popup-settings-button-right bizproc-automation-popup-settings-button',
			collapsedIcon: ButtonIcon.SETTING,
			text: Loc.getMessage('CRM_GOTOCHAT_MANAGE_URL') ?? '',
			link: '#',
			props: { target: '_blank', rel: 'noopener noreferrer', 'data-role': 'provider-manage-url' },
		});
		this.#notice = Tag.render`
			<div data-role="provider-notice" class="bizproc-automation-popup-settings-alert" role="status"></div>
		`;
		this.#notice.id = `crm-gotochat-notice-${Text.getRandom()}`;
		const select = Tag.render`
			<div class="bizproc-automation-popup-select bizproc-automation-popup-select-margin-down-s"></div>
		`;
		Dom.append(this.#button.getContainer(), select);
		if (this.#expressionControl)
		{
			Dom.append(this.#expressionControl, select);
		}
		Dom.append(this.#manage.getContainer(), select);
		Dom.append(select, this.#slot);
		Dom.append(this.#notice, this.#slot);
		this.#menu = new Menu({
			bindElement: this.#button.getContainer(),
			items: this.#getMenuItems(),
			autoHide: true,
			closeByEsc: true,
			focusTrap: true,
			animation: false,
			subMenuOptions: { animation: false },
			events: {
				onShow: () => this.#button.getContainer().setAttribute('aria-expanded', 'true'),
				onClose: () => {
					this.#button.getContainer().setAttribute('aria-expanded', 'false');
					this.#button.getContainer().focus();
				},
			},
		});
		this.#button.getContainer().setAttribute('aria-controls', this.#menu.getId());
		Event.bind(this.#button.getContainer(), 'keydown', this.#handleKeyDown);
		Event.bind(this.#root, 'change', this.#handleExpressionChange);
		this.#renderSelection();
		this.#lineSlot = this.#getLineSlot();
		this.#lineButton = this.#createLineButton();
		this.#lineMenu = this.#createLineMenu();
		Dom.append(this.#lineButton.getContainer(), this.#lineSlot);
		this.#lineButton.getContainer().setAttribute('aria-controls', this.#lineMenu.getId());
		Event.bind(this.#lineButton.getContainer(), 'keydown', this.#handleLineKeyDown);
		this.#renderLineSelection();
	}

	destroy(): void
	{
		this.#menu.destroy();
		this.#lineMenu.destroy();
		Event.unbind(this.#button.getContainer(), 'keydown', this.#handleKeyDown);
		Event.unbind(this.#lineButton.getContainer(), 'keydown', this.#handleLineKeyDown);
		Event.unbind(this.#root, 'change', this.#handleExpressionChange);
		if (this.#expressionControl)
		{
			Dom.append(this.#expressionControl, this.#root);
		}
		Dom.clean(this.#slot);
		Dom.clean(this.#lineSlot);
	}

	#getLineSlot(): HTMLElement
	{
		const slot = this.#root.querySelector<HTMLElement>('[data-role="gotochat-line"]')
			?? (Tag.render`<div data-role="gotochat-line"></div>` as HTMLElement);
		if (!slot.parentNode)
		{
			Dom.append(slot, this.#root);
		}

		return slot;
	}

	#createLineButton(): Button
	{
		return new Button({
			baseClass: SELECT_CLASS,
			collapsedIcon: ButtonIcon.LIST,
			props: {
				type: 'button',
				'aria-label': Loc.getMessage('CRM_GOTOCHAT_LINE_ARIA_LABEL') ?? '',
				'aria-haspopup': 'menu',
				'aria-expanded': 'false',
			},
			dataset: { testid: 'crm-gotochat-line' },
			onclick: () => {
				this.#lineMenu.toggle();

				return false;
			},
		});
	}

	#createLineMenu(): Menu
	{
		return new Menu({
			bindElement: this.#lineButton.getContainer(),
			items: [
				this.#lineItem(Loc.getMessage('CRM_GOTOCHAT_FIRST_AVAILABLE_LINE') ?? '', ''),
				...this.#data.lines.map((line) => this.#lineItem(line.name, String(line.id))),
			],
			autoHide: true,
			closeByEsc: true,
			focusTrap: true,
			animation: false,
			events: {
				onShow: () => this.#lineButton.getContainer().setAttribute('aria-expanded', 'true'),
				onClose: () => {
					this.#lineButton.getContainer().setAttribute('aria-expanded', 'false');
					this.#lineButton.getContainer().focus();
				},
			},
		});
	}

	#lineItem(text: string, lineId: string): MenuItemOptions
	{
		return {
			text,
			onclick: () => {
				this.#fields.lineId.value = lineId;
				this.#renderLineSelection();
				this.#lineMenu.close();
			},
		};
	}

	#renderLineSelection(): void
	{
		const lineId = this.#fields.lineId.value;
		const line = this.#data.lines.find((item) => String(item.id) === lineId);
		const label = lineId === ''
			? Loc.getMessage('CRM_GOTOCHAT_FIRST_AVAILABLE_LINE')
			: line?.name ?? Loc.getMessage('CRM_GOTOCHAT_UNAVAILABLE_LINE', { '#LINE_ID#': lineId });
		this.#lineButton.setText(label ?? '');
		const accessibleLabels = [Loc.getMessage('CRM_GOTOCHAT_LINE_ARIA_LABEL') ?? ''];
		if (lineId !== '' && !line)
		{
			accessibleLabels.push(
				Loc.getMessage('CRM_GOTOCHAT_UNAVAILABLE_ARIA_LABEL', { '#LINE_ID#': String(lineId) }) ?? '',
			);
		}
		this.#lineButton.getContainer().setAttribute('aria-label', accessibleLabels.join(' ').trim());
		const textContainer = this.#lineButton.getTextContainer();
		textContainer.id = `${this.#notice.id}-line-selection`;
		this.#lineButton.getContainer().setAttribute('aria-describedby', textContainer.id);
	}

	#handleLineKeyDown = (event: KeyboardEvent): void => {
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp')
		{
			event.preventDefault();
			this.#lineMenu.show();
			if (event.key === 'ArrowUp')
			{
				this.#lineMenu.getNavigation().focusLast();
			}
			else
			{
				this.#lineMenu.getNavigation().focusFirst();
			}
		}
	};

	#getField(name: keyof ProviderSelection | 'lineId'): HTMLInputElement
	{
		const existing = this.#root.querySelector<HTMLInputElement>(`input[name="${name}"]`);
		if (existing)
		{
			return existing;
		}

		const field = Tag.render`<input type="hidden">` as HTMLInputElement;
		field.name = name;
		field.value = this.#data[name];
		Dom.append(field, this.#root);

		return field;
	}

	#handleKeyDown = (event: KeyboardEvent): void => {
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp')
		{
			event.preventDefault();
			this.#menu.show();
			if (event.key === 'ArrowUp')
			{
				this.#menu.getNavigation().focusLast();
			}
			else
			{
				this.#menu.getNavigation().focusFirst();
			}
		}
	};

	#getMenuItems(): MenuItemOptions[]
	{
		const items = [
			this.#item(Loc.getMessage('CRM_GOTOCHAT_CRM_DEFAULT') ?? '', ':default:', ':default:', ''),
			this.#item(Loc.getMessage('CRM_GOTOCHAT_BITRIX24') ?? '', 'bitrix24', 'bitrix24', 'bitrix24'),
		];
		for (const sender of this.#data.senders.filter((item) => !item.isTemplatesBased))
		{
			const fromItems = sender.fromList.map((from) => this.#item(from.name, 'sms_provider', sender.id, String(from.id)));
			if (sender.id === 'rest')
			{
				items.push(...fromItems);
			}
			else if (fromItems.length > 1)
			{
				items.push({ text: sender.name, items: fromItems });
			}
			else
			{
				items.push(this.#item(sender.name, 'sms_provider', sender.id, String(sender.fromList[0]?.id ?? '')));
			}
		}

		const marketUrl = safeUrl(this.#data.marketUrl);
		if (marketUrl)
		{
			items.push({ delimiter: true }, {
				text: Loc.getMessage('CRM_GOTOCHAT_MARKETPLACE') ?? '',
				href: marketUrl,
				target: '_blank',
				attrs: { rel: 'noopener noreferrer' },
				onclick: () => this.#menu.close(),
			});
		}

		return items;
	}

	#item(text: string, senderType: string, senderId: string, from: string): MenuItemOptions
	{
		return {
			text,
			onclick: () => {
				if (this.#expressionInput)
				{
					this.#expressionInput.value = '';
				}
				this.#fields.senderType.value = senderType;
				this.#fields.senderId.value = senderId;
				this.#fields.from.value = from;
				this.#renderSelection();
				this.#menu.close();
			},
		};
	}

	#handleExpressionChange = (event: globalThis.Event): void => {
		if (!this.#expressionInput || event.target !== this.#expressionInput)
		{
			return;
		}

		this.#fields.senderType.value = 'sms_provider';
		this.#fields.senderId.value = this.#expressionInput.value;
		this.#fields.from.value = '';
		this.#renderSelection();
	};

	#getSelectionPresentation(): ProviderPresentation
	{
		const senderType = this.#fields.senderType.value;
		const senderId = this.#fields.senderId.value;
		const fromId = this.#fields.from.value;
		if (senderId !== '' && this.#expressionInput?.value === senderId)
		{
			return { label: senderId, notice: '' };
		}
		const isDefault = senderType === ':default:' && senderId === ':default:';
		const isService = (senderType === '' && senderId === '')
			|| (senderType === 'bitrix24' && senderId === 'bitrix24');
		if (isDefault || isService)
		{
			return {
				label: Loc.getMessage(isDefault ? 'CRM_GOTOCHAT_CRM_DEFAULT' : 'CRM_GOTOCHAT_BITRIX24') ?? '',
				notice: '',
			};
		}

		const sender = senderType === 'sms_provider'
			? this.#data.senders.find((item) => item.id === senderId && !item.isTemplatesBased)
			: null;
		if (sender)
		{
			return this.#getSenderPresentation(sender, fromId);
		}

		return {
			label: Loc.getMessage('CRM_GOTOCHAT_UNAVAILABLE_PROVIDER', { '#PROVIDER_ID#': senderId }) ?? '',
			notice: Loc.getMessage('CRM_GOTOCHAT_CANT_USE') ?? '',
		};
	}

	#getSenderPresentation(sender: Sender, fromId: string): ProviderPresentation
	{
		const from = sender.fromList.find((item) => String(item.id) === fromId);
		const fromLabel = from?.name
			?? Loc.getMessage('CRM_GOTOCHAT_UNAVAILABLE_FROM', { '#FROM#': fromId }) ?? '';
		let notice = '';
		if (!from)
		{
			notice = Loc.getMessage('CRM_GOTOCHAT_CANT_USE') ?? '';
		}
		else if (sender.isConfigurable && sender.isDemo)
		{
			notice = Loc.getMessage('CRM_GOTOCHAT_IS_DEMO') ?? '';
		}
		else if (!sender.canUse)
		{
			notice = Loc.getMessage('CRM_GOTOCHAT_CANT_USE') ?? '';
		}

		return {
			label: sender.id === 'rest' ? fromLabel : `${sender.name} (${fromLabel})`,
			notice,
			manageUrl: sender.manageUrl,
		};
	}

	#renderSelection(): void
	{
		const { label, notice, manageUrl: unsafeManageUrl } = this.#getSelectionPresentation();
		this.#button.setText(label);
		const textContainer = this.#button.getTextContainer();
		textContainer.id = `${this.#notice.id}-selection`;
		const manageUrl = safeUrl(unsafeManageUrl);
		this.#manage.getContainer().hidden = manageUrl === '';
		Dom.style(this.#manage.getContainer(), 'display', manageUrl ? null : 'none');
		this.#manage.setLink(manageUrl || '#');
		this.#notice.textContent = notice;
		this.#notice.hidden = notice === '';
		Dom.style(this.#notice, 'display', notice ? null : 'none');
		const descriptions = [textContainer.id];
		if (notice)
		{
			descriptions.push(this.#notice.id);
		}
		this.#button.getContainer().setAttribute('aria-describedby', descriptions.join(' '));
	}
}
