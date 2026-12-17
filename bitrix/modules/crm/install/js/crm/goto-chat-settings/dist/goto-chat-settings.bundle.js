/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_popup, ui_buttons, bizproc_a11y) {
	'use strict';

	const controls = new WeakMap();
	const SELECT_CLASS = ['bizproc-type-control', 'bizproc-type-control-select', 'bizproc-type-control-select-wide', '--rounded', 'crm-gotochat-select'].join(' ');
	function mountGoToChatSettings(root, data, popup) {
		unmountGoToChatSettings(root);
		const control = new ProviderControl(root, data);
		controls.set(root, control);
		popup?.subscribeOnce('onDestroy', () => {
			if (controls.get(root) === control) {
				unmountGoToChatSettings(root);
			}
		});
		bizproc_a11y.labelFormControls(root, {
			blockSelector: '.bizproc-automation-popup-settings',
			labelSelector: ':scope > .bizproc-automation-popup-settings-title',
			groupSelector: '[data-role="gotochat-provider"], [data-role="gotochat-line"]'
		});
	}
	function unmountGoToChatSettings(root) {
		controls.get(root)?.destroy();
		controls.delete(root);
	}
	function safeUrl(value) {
		if (!value || value.trim() === '') {
			return '';
		}
		try {
			const url = new URL(value, window.location.href);
			return ['http:', 'https:'].includes(url.protocol) ? value : '';
		} catch {
			return '';
		}
	}
	class ProviderControl {
		#root;
		#data;
		#slot;
		#button;
		#manage;
		#notice;
		#menu;
		#lineSlot;
		#lineButton;
		#lineMenu;
		#fields;
		#expressionInput;
		#expressionControl;
		constructor(root, data) {
			this.#root = root;
			this.#data = data;
			this.#expressionInput = root.querySelector('[data-provider-expression]');
			this.#expressionControl = this.#expressionInput?.closest('.bizproc-automation-popup-select') ?? this.#expressionInput;
			this.#fields = {
				senderType: this.#getField('senderType'),
				senderId: this.#getField('senderId'),
				from: this.#getField('from'),
				lineId: this.#getField('lineId')
			};
			this.#slot = root.querySelector('[data-role="gotochat-provider"]') ?? main_core.Tag.render`<div data-role="gotochat-provider"></div>`;
			if (!this.#slot.parentNode) {
				main_core.Dom.append(this.#slot, root);
			}
			this.#button = new ui_buttons.Button({
				baseClass: SELECT_CLASS,
				collapsedIcon: ui_buttons.ButtonIcon.LIST,
				props: {
					type: 'button',
					'aria-label': main_core.Loc.getMessage('CRM_GOTOCHAT_PROVIDER_ARIA_LABEL') ?? '',
					'aria-haspopup': 'menu',
					'aria-expanded': 'false'
				},
				dataset: {
					testid: 'crm-gotochat-provider'
				},
				onclick: () => {
					this.#menu.toggle();
					return false;
				}
			});
			this.#manage = new ui_buttons.Button({
				baseClass: 'bizproc-automation-popup-settings-button-right bizproc-automation-popup-settings-button',
				collapsedIcon: ui_buttons.ButtonIcon.SETTING,
				text: main_core.Loc.getMessage('CRM_GOTOCHAT_MANAGE_URL') ?? '',
				link: '#',
				props: {
					target: '_blank',
					rel: 'noopener noreferrer',
					'data-role': 'provider-manage-url'
				}
			});
			this.#notice = main_core.Tag.render`
			<div data-role="provider-notice" class="bizproc-automation-popup-settings-alert" role="status"></div>
		`;
			this.#notice.id = `crm-gotochat-notice-${main_core.Text.getRandom()}`;
			const select = main_core.Tag.render`
			<div class="bizproc-automation-popup-select bizproc-automation-popup-select-margin-down-s"></div>
		`;
			main_core.Dom.append(this.#button.getContainer(), select);
			if (this.#expressionControl) {
				main_core.Dom.append(this.#expressionControl, select);
			}
			main_core.Dom.append(this.#manage.getContainer(), select);
			main_core.Dom.append(select, this.#slot);
			main_core.Dom.append(this.#notice, this.#slot);
			this.#menu = new main_popup.Menu({
				bindElement: this.#button.getContainer(),
				items: this.#getMenuItems(),
				autoHide: true,
				closeByEsc: true,
				focusTrap: true,
				animation: false,
				subMenuOptions: {
					animation: false
				},
				events: {
					onShow: () => this.#button.getContainer().setAttribute('aria-expanded', 'true'),
					onClose: () => {
						this.#button.getContainer().setAttribute('aria-expanded', 'false');
						this.#button.getContainer().focus();
					}
				}
			});
			this.#button.getContainer().setAttribute('aria-controls', this.#menu.getId());
			main_core.Event.bind(this.#button.getContainer(), 'keydown', this.#handleKeyDown);
			main_core.Event.bind(this.#root, 'change', this.#handleExpressionChange);
			this.#renderSelection();
			this.#lineSlot = this.#getLineSlot();
			this.#lineButton = this.#createLineButton();
			this.#lineMenu = this.#createLineMenu();
			main_core.Dom.append(this.#lineButton.getContainer(), this.#lineSlot);
			this.#lineButton.getContainer().setAttribute('aria-controls', this.#lineMenu.getId());
			main_core.Event.bind(this.#lineButton.getContainer(), 'keydown', this.#handleLineKeyDown);
			this.#renderLineSelection();
		}
		destroy() {
			this.#menu.destroy();
			this.#lineMenu.destroy();
			main_core.Event.unbind(this.#button.getContainer(), 'keydown', this.#handleKeyDown);
			main_core.Event.unbind(this.#lineButton.getContainer(), 'keydown', this.#handleLineKeyDown);
			main_core.Event.unbind(this.#root, 'change', this.#handleExpressionChange);
			if (this.#expressionControl) {
				main_core.Dom.append(this.#expressionControl, this.#root);
			}
			main_core.Dom.clean(this.#slot);
			main_core.Dom.clean(this.#lineSlot);
		}
		#getLineSlot() {
			const slot = this.#root.querySelector('[data-role="gotochat-line"]') ?? main_core.Tag.render`<div data-role="gotochat-line"></div>`;
			if (!slot.parentNode) {
				main_core.Dom.append(slot, this.#root);
			}
			return slot;
		}
		#createLineButton() {
			return new ui_buttons.Button({
				baseClass: SELECT_CLASS,
				collapsedIcon: ui_buttons.ButtonIcon.LIST,
				props: {
					type: 'button',
					'aria-label': main_core.Loc.getMessage('CRM_GOTOCHAT_LINE_ARIA_LABEL') ?? '',
					'aria-haspopup': 'menu',
					'aria-expanded': 'false'
				},
				dataset: {
					testid: 'crm-gotochat-line'
				},
				onclick: () => {
					this.#lineMenu.toggle();
					return false;
				}
			});
		}
		#createLineMenu() {
			return new main_popup.Menu({
				bindElement: this.#lineButton.getContainer(),
				items: [this.#lineItem(main_core.Loc.getMessage('CRM_GOTOCHAT_FIRST_AVAILABLE_LINE') ?? '', ''), ...this.#data.lines.map(line => this.#lineItem(line.name, String(line.id)))],
				autoHide: true,
				closeByEsc: true,
				focusTrap: true,
				animation: false,
				events: {
					onShow: () => this.#lineButton.getContainer().setAttribute('aria-expanded', 'true'),
					onClose: () => {
						this.#lineButton.getContainer().setAttribute('aria-expanded', 'false');
						this.#lineButton.getContainer().focus();
					}
				}
			});
		}
		#lineItem(text, lineId) {
			return {
				text,
				onclick: () => {
					this.#fields.lineId.value = lineId;
					this.#renderLineSelection();
					this.#lineMenu.close();
				}
			};
		}
		#renderLineSelection() {
			const lineId = this.#fields.lineId.value;
			const line = this.#data.lines.find(item => String(item.id) === lineId);
			const label = lineId === '' ? main_core.Loc.getMessage('CRM_GOTOCHAT_FIRST_AVAILABLE_LINE') : line?.name ?? main_core.Loc.getMessage('CRM_GOTOCHAT_UNAVAILABLE_LINE', {
				'#LINE_ID#': lineId
			});
			this.#lineButton.setText(label ?? '');
			const accessibleLabels = [main_core.Loc.getMessage('CRM_GOTOCHAT_LINE_ARIA_LABEL') ?? ''];
			if (lineId !== '' && !line) {
				accessibleLabels.push(main_core.Loc.getMessage('CRM_GOTOCHAT_UNAVAILABLE_ARIA_LABEL', {
					'#LINE_ID#': String(lineId)
				}) ?? '');
			}
			this.#lineButton.getContainer().setAttribute('aria-label', accessibleLabels.join(' ').trim());
			const textContainer = this.#lineButton.getTextContainer();
			textContainer.id = `${this.#notice.id}-line-selection`;
			this.#lineButton.getContainer().setAttribute('aria-describedby', textContainer.id);
		}
		#handleLineKeyDown = event => {
			if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
				event.preventDefault();
				this.#lineMenu.show();
				if (event.key === 'ArrowUp') {
					this.#lineMenu.getNavigation().focusLast();
				} else {
					this.#lineMenu.getNavigation().focusFirst();
				}
			}
		};
		#getField(name) {
			const existing = this.#root.querySelector(`input[name="${name}"]`);
			if (existing) {
				return existing;
			}
			const field = main_core.Tag.render`<input type="hidden">`;
			field.name = name;
			field.value = this.#data[name];
			main_core.Dom.append(field, this.#root);
			return field;
		}
		#handleKeyDown = event => {
			if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
				event.preventDefault();
				this.#menu.show();
				if (event.key === 'ArrowUp') {
					this.#menu.getNavigation().focusLast();
				} else {
					this.#menu.getNavigation().focusFirst();
				}
			}
		};
		#getMenuItems() {
			const items = [this.#item(main_core.Loc.getMessage('CRM_GOTOCHAT_CRM_DEFAULT') ?? '', ':default:', ':default:', ''), this.#item(main_core.Loc.getMessage('CRM_GOTOCHAT_BITRIX24') ?? '', 'bitrix24', 'bitrix24', 'bitrix24')];
			for (const sender of this.#data.senders.filter(item => !item.isTemplatesBased)) {
				const fromItems = sender.fromList.map(from => this.#item(from.name, 'sms_provider', sender.id, String(from.id)));
				if (sender.id === 'rest') {
					items.push(...fromItems);
				} else if (fromItems.length > 1) {
					items.push({
						text: sender.name,
						items: fromItems
					});
				} else {
					items.push(this.#item(sender.name, 'sms_provider', sender.id, String(sender.fromList[0]?.id ?? '')));
				}
			}
			const marketUrl = safeUrl(this.#data.marketUrl);
			if (marketUrl) {
				items.push({
					delimiter: true
				}, {
					text: main_core.Loc.getMessage('CRM_GOTOCHAT_MARKETPLACE') ?? '',
					href: marketUrl,
					target: '_blank',
					attrs: {
						rel: 'noopener noreferrer'
					},
					onclick: () => this.#menu.close()
				});
			}
			return items;
		}
		#item(text, senderType, senderId, from) {
			return {
				text,
				onclick: () => {
					if (this.#expressionInput) {
						this.#expressionInput.value = '';
					}
					this.#fields.senderType.value = senderType;
					this.#fields.senderId.value = senderId;
					this.#fields.from.value = from;
					this.#renderSelection();
					this.#menu.close();
				}
			};
		}
		#handleExpressionChange = event => {
			if (!this.#expressionInput || event.target !== this.#expressionInput) {
				return;
			}
			this.#fields.senderType.value = 'sms_provider';
			this.#fields.senderId.value = this.#expressionInput.value;
			this.#fields.from.value = '';
			this.#renderSelection();
		};
		#getSelectionPresentation() {
			const senderType = this.#fields.senderType.value;
			const senderId = this.#fields.senderId.value;
			const fromId = this.#fields.from.value;
			if (senderId !== '' && this.#expressionInput?.value === senderId) {
				return {
					label: senderId,
					notice: ''
				};
			}
			const isDefault = senderType === ':default:' && senderId === ':default:';
			const isService = senderType === '' && senderId === '' || senderType === 'bitrix24' && senderId === 'bitrix24';
			if (isDefault || isService) {
				return {
					label: main_core.Loc.getMessage(isDefault ? 'CRM_GOTOCHAT_CRM_DEFAULT' : 'CRM_GOTOCHAT_BITRIX24') ?? '',
					notice: ''
				};
			}
			const sender = senderType === 'sms_provider' ? this.#data.senders.find(item => item.id === senderId && !item.isTemplatesBased) : null;
			if (sender) {
				return this.#getSenderPresentation(sender, fromId);
			}
			return {
				label: main_core.Loc.getMessage('CRM_GOTOCHAT_UNAVAILABLE_PROVIDER', {
					'#PROVIDER_ID#': senderId
				}) ?? '',
				notice: main_core.Loc.getMessage('CRM_GOTOCHAT_CANT_USE') ?? ''
			};
		}
		#getSenderPresentation(sender, fromId) {
			const from = sender.fromList.find(item => String(item.id) === fromId);
			const fromLabel = from?.name ?? main_core.Loc.getMessage('CRM_GOTOCHAT_UNAVAILABLE_FROM', {
				'#FROM#': fromId
			}) ?? '';
			let notice = '';
			if (!from) {
				notice = main_core.Loc.getMessage('CRM_GOTOCHAT_CANT_USE') ?? '';
			} else if (sender.isConfigurable && sender.isDemo) {
				notice = main_core.Loc.getMessage('CRM_GOTOCHAT_IS_DEMO') ?? '';
			} else if (!sender.canUse) {
				notice = main_core.Loc.getMessage('CRM_GOTOCHAT_CANT_USE') ?? '';
			}
			return {
				label: sender.id === 'rest' ? fromLabel : `${sender.name} (${fromLabel})`,
				notice,
				manageUrl: sender.manageUrl
			};
		}
		#renderSelection() {
			const {
				label,
				notice,
				manageUrl: unsafeManageUrl
			} = this.#getSelectionPresentation();
			this.#button.setText(label);
			const textContainer = this.#button.getTextContainer();
			textContainer.id = `${this.#notice.id}-selection`;
			const manageUrl = safeUrl(unsafeManageUrl);
			this.#manage.getContainer().hidden = manageUrl === '';
			main_core.Dom.style(this.#manage.getContainer(), 'display', manageUrl ? null : 'none');
			this.#manage.setLink(manageUrl || '#');
			this.#notice.textContent = notice;
			this.#notice.hidden = notice === '';
			main_core.Dom.style(this.#notice, 'display', notice ? null : 'none');
			const descriptions = [textContainer.id];
			if (notice) {
				descriptions.push(this.#notice.id);
			}
			this.#button.getContainer().setAttribute('aria-describedby', descriptions.join(' '));
		}
	}

	exports.mountGoToChatSettings = mountGoToChatSettings;
	exports.unmountGoToChatSettings = unmountGoToChatSettings;

})(this.BX.Crm = this.BX.Crm || {}, BX, BX.Main, BX.UI, BX.Bizproc.A11y);
//# sourceMappingURL=goto-chat-settings.bundle.js.map
