import {Cache, Type, Dom, Text, Tag, Loc, Runtime} from 'main.core';
import {EventEmitter} from 'main.core.events';
import 'main.date';
import Input, {setTestId} from './input';
import {SaveButton, CloseButton} from 'ui.buttons';
import {Popup} from 'main.popup';

const FOCUSABLE_SELECTOR = 'input, select, textarea, button, a[href], [tabindex]:not([tabindex="-1"])';

export default class InputExtended extends Input
{
	constructor(objectId, data, options)
	{
		// the switcher is named by the title of the window, and the base class reads the option
		// while it builds the switcher — long before the window exists. Hence the id of the window
		// belongs to the control and stays the same across every reopening of the window
		const popupId = `disk-external-link-${Text.getRandom().toLowerCase()}`;
		super(objectId, data, {
			...options,
			// the window is opened by showPopup(), which builds the control without options, so the
			// names of its nodes are the ones the control gives them itself
			testId: {
				container: 'disk-external-link-settings',
				switcher: 'disk-external-link-settings-switcher',
				link: 'disk-external-link-settings-link',
				copy: 'disk-external-link-settings-copy',
				...options?.testId,
			},
			switcherLabelId: `popup-window-titlebar-text-${popupId}`,
		});
		this.popupId = popupId;
	}

	adjustData()
	{
		// the base method is the one that keeps aria-checked of the switch with the data;
		// the window only adds the state of its own on top
		super.adjustData();

		if (this.data.id !== null && this.data.isBoard)
		{
			this.getCanEditTextContainer().innerHTML = Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_ALLOW_EDITING_BOARD');
		}

		if (this.cache.get('popup'))
		{
			this.cache.get('popup').getPopupContainer().setAttribute('externalLinkIsSet', this.data.id === null ? 'N' : 'Y');
		}
	}

	getContainer()
	{
		return this.cache.remember('main', () => {
			const copyButton = Tag.render`<button type="button" class="disk-control-external-link-link-icon" aria-label="${Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_COPY')}"></button>`;
			setTestId(copyButton, this.options.testId?.copy);
			BX.clipboard.bindCopyClick(copyButton, {
				text: () => {
					return this.data.link;
				},
				// the confirmation balloon hides itself in a moment: it must not pull the focus off the button
				popup: { focusTrap: false },
			});
			this.showSettings = this.showSettings.bind(this);
			const container = Tag.render`
				<div class="disk-control-external-link-block${this.data.id !== null ? ' disk-control-external-link-block--active' : ''} disk-control-external-link-block--tunable">
					<div class="disk-control-external-link">
						<div class="disk-control-external-link-btn">
							${this.getSwitcher().getNode()}
						</div>
						<div class="disk-control-external-link-main">
							<div class="disk-control-external-link-link-box">
								${this.getLinkContainer()}
								${copyButton}
							</div>
							<div class="disk-control-external-link-subtitle">${this.getDeathTimeContainer()}${this.getPasswordSeparator()}${this.getPasswordContainer()}${this.getRightsSeparator()}${this.getRightsContainer()}</div>
							<div class="disk-control-external-link-text">${Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_IS_NOT_PUBLISHED')}</div>
							<div class="disk-control-external-link-skeleton"></div>
						</div>
						<button type="button" class="disk-public-link-config" data-testid="disk-external-link-settings-tune" aria-label="${Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_TUNE_LABEL')}" onclick="${this.showSettings}"></button>
					</div>
					<div class="disk-control-external-link-settings" data-testid="disk-external-link-settings-panel">
						${this.getDeathTimeSettingsContainer()}
						${this.getPasswordSettingsContainer()}
						${this.getEditSettingsContainer()}
					</div>
				</div>
			`;
			setTestId(container, this.options.testId?.container);

			return container;
		});
	}

	showSettings()
	{
		if (!this.canEditSettings())
		{
			return;
		}

		this.cache.set('settingsAreShown', 'Y');
		if (this.cache.get('popup'))
		{
			this.cache.get('popup').getPopupContainer().setAttribute('settingsAreShown', 'Y');
			// the window is already up, so the panel is unfolded by the gear — and the gear goes
			// out of the layout under the focus the moment the attribute above is set. The panel
			// it opened takes the focus over, or it would fall to the body.
			// The other caller unfolds the settings before the window is built, and there the
			// focus belongs to the trap of the window: the branch is left alone by that path.
			this.focusSettingsPanel();
		}
	}

	/**
	 * Puts the focus on the first control the unfolded panel offers.
	 *
	 * The entry point is looked for and not named: the halves of the panel replace each other with
	 * the state of the link, and a control named here would sooner or later be the hidden one — the
	 * focus would then stay on the gear that has just left the layout and fall to the body.
	 */
	focusSettingsPanel()
	{
		const panel = this.getContainer().querySelector('.disk-control-external-link-settings');
		if (!panel)
		{
			return;
		}

		for (const control of panel.querySelectorAll(FOCUSABLE_SELECTOR))
		{
			// the state of the panel is carried by checkboxes hidden with `display: none`, and the
			// halves it hides go the same way: offsetParent tells all of them apart from the rest
			if (!control.disabled && control.offsetParent !== null)
			{
				control.focus();

				return;
			}
		}
	}

	hideSettings()
	{
		this.cache.set('settingsAreShown', 'N');
		if (this.cache.get('popup'))
		{
			this.cache.get('popup').getPopupContainer().setAttribute('settingsAreShown', 'N');
		}
	}

	getDeathTimeSettingsContainer()
	{
		return this.cache.remember('deathTimeSettings', () => {
			const deathTimeSettings = Tag.render`
			<div class="ui-form-line">
				<input type="checkbox" name="hasDeathTime">
				<div class="ui-form-row">
					<label class="ui-ctl ui-ctl-checkbox">
						<input type="checkbox" class="ui-ctl-element" name="enableDeathTime" data-testid="disk-external-link-settings-deathtime-checkbox">
						<div class="ui-ctl-label-text">${Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_DEATHTIME_LIMIT_CHECKBOX')}</div>
					</label>
				</div>
				<div class="ui-form-row-inline" name="deathTimeIsNotSaved">
					<div class="ui-form-content">
						<div class="ui-ctl ui-ctl-textbox ui-ctl-w25 ui-ctl-inline">
							<input type="number" min="1" name="deathTimeValue" class="ui-ctl-element" value="10" size="4" data-testid="disk-external-link-settings-deathtime-value" aria-label="${Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_DEATHTIME_VALUE_LABEL')}">
						</div>
						<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-inline ui-ctl-w50">
							<div class="ui-ctl-after ui-ctl-icon-angle"></div>
							<select class="ui-ctl-element" name="deathTimeMeasure" data-testid="disk-external-link-settings-deathtime-measure" aria-label="${Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_DEATHTIME_MEASURE_LABEL')}">
								<option value="60" selected>${Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_MINUTES')}</option>
								<option value="3600">${Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_HOURS')}</option>
								<option value="86400">${Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_DAYS')}</option>
							</select>
						</div>
					</div>
				</div>
				<div class="ui-form-row-inline" name="deathTimeIsSaved">
					<div class="ui-form-label">
						<div class="ui-ctl-label-text">${Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_DEATHTIME_LIMIT_PREPOSITION')}</div>
					</div>
					<div class="ui-form-content">
						<div class="ui-ctl ui-ctl-after-icon ui-ctl-no-border">
							<div class="ui-ctl-element" name="deathTimeParsed" data-testid="disk-external-link-settings-deathtime-parsed">14.10.2014 16:33</div>
							<button type="button" name="deathTimeButtonUnset" class="ui-ctl-after ui-ctl-icon-clear" data-testid="disk-external-link-settings-deathtime-unset" aria-label="${Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_DEATHTIME_UNSET_LABEL')}"></button>
						</div>
					</div>
				</div>
			</div>`;

			/*region bind settings form */
			const onDeathTimeHasChanged = () => {
				if (!(this.data['id'] > 0))
				{
					return;
				}

				if (deathTimeSettings.querySelector('input[name=enableDeathTime]').checked === true)
				{
					deathTimeSettings.querySelector('input[name=deathTimeValue]').disabled = false;
					deathTimeSettings.querySelector('[name=deathTimeMeasure]').disabled = false;
				}
				else
				{
					deathTimeSettings.querySelector('input[name=deathTimeValue]').disabled = true;
					deathTimeSettings.querySelector('input[name=deathTimeValue]').value = '10';
					deathTimeSettings.querySelector('[name=deathTimeMeasure]').disabled = true;
					deathTimeSettings.querySelector('[name=deathTimeMeasure]').value = '60';
				}
			};
			deathTimeSettings.querySelector('input[name=enableDeathTime]').addEventListener('click', () => {
				onDeathTimeHasChanged();
				deathTimeSettings.querySelector('input[name=enableDeathTime]').dataset.changed = 'Y';
				EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Change', {field: 'deathTime'});
			});
			deathTimeSettings.querySelector('button[name=deathTimeButtonUnset]').addEventListener('click', () => {
				deathTimeSettings.querySelector('input[name=hasDeathTime]').checked = false;
				deathTimeSettings.querySelector('input[name=enableDeathTime]').dataset.changed = 'Y';
				EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Change', {field: 'deathTime'});
			});

			const adjustSettings = () => {
				if (!(this.data['id'] > 0))
				{
					return;
				}

				deathTimeSettings.querySelector('input[name=enableDeathTime]').dataset.changed = 'N';
				if (this.data['hasDeathTime'])
				{
					deathTimeSettings.querySelector('input[name=hasDeathTime]').checked = true;
					deathTimeSettings.querySelector('div[name=deathTimeParsed]').innerHTML = BX.Main.Date.format(
						BX.Main.Date.convertBitrixFormat(Loc.getMessage('FORMAT_DATETIME').replace(':SS', '')),
						new Date(this.data.deathTimeTimestamp * 1000)
					);
					deathTimeSettings.querySelector('input[name=enableDeathTime]').checked = true;
				}
				else
				{
					deathTimeSettings.querySelector('input[name=hasDeathTime]').checked = false;
					deathTimeSettings.querySelector('input[name=enableDeathTime]').checked = false;
				}
				onDeathTimeHasChanged();
			};
			EventEmitter.subscribe(this, 'Disk:ExternalLink:DataSet', adjustSettings);
			adjustSettings();
			/*endregion*/

			return deathTimeSettings;
		});
	}

	getPasswordSettingsContainer()
	{
		return this.cache.remember('passwordSettings', () => {
			const passwordSettings = Tag.render`
			<div class="ui-form-line">
				<input type="checkbox" name="hasPassword">
				<div class="ui-form-row">
					<label class="ui-ctl ui-ctl-checkbox">
						<input type="checkbox" class="ui-ctl-element" name="enablePassword" data-testid="disk-external-link-settings-password-checkbox">
						<div class="ui-ctl-label-text">${Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_PASSWORD_CHECKBOX')}</div>
					</label>
				</div>
				<div class="ui-form-row-inline" name="passwordIsNotSaved">
					<div class="ui-form-content">
						<div class="ui-ctl ui-ctl-textbox ui-ctl-after-icon">
							<input type="password" name="passwordValue" class="ui-ctl-element" placeholder="${Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_PASSWORD_PLACEHOLDER')}" autocomplete="new-password" data-testid="disk-external-link-settings-password-value" aria-label="${Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_PASSWORD_LABEL')}">
							<button type="button" class="ui-ctl-after ui-ctl-icon-angle disk-external-link-setting-popup-password-show" name="passwordTypeSwitcher" data-testid="disk-external-link-settings-password-show" aria-label="${Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_PASSWORD_SHOW_LABEL')}" aria-pressed="false"></button>
						</div>
					</div>
				</div>
				<div class="ui-form-row-inline" name="passwordIsSaved">
					<div class="ui-form-content">
						<div class="ui-ctl ui-ctl-disabled ui-ctl-after-icon">
							<input type="password" class="ui-ctl-element" disabled value="********" data-testid="disk-external-link-settings-password-saved" aria-label="${Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_PASSWORD_SAVED_LABEL')}">
							<button type="button" name="passwordButtonUnset" class="ui-ctl-after ui-ctl-icon-clear" data-testid="disk-external-link-settings-password-unset" aria-label="${Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_PASSWORD_UNSET_LABEL')}"></button>
						</div>
					</div>
				</div>
			</div>
			`;

			/*region bind settings form */
			const passwordValue = passwordSettings.querySelector('input[name=passwordValue]');
			const passwordTypeSwitcher = passwordSettings.querySelector('button[name=passwordTypeSwitcher]');

			// the field type is the only source of truth for the switcher state
			const syncPasswordTypeSwitcher = () => {
				passwordTypeSwitcher.setAttribute('aria-pressed', String(passwordValue.type === 'text'));
			};

			const onPasswordHasChanged = () => {
				if (!(this.data['id'] > 0))
				{
					return;
				}

				if (passwordSettings.querySelector('input[name=enablePassword]').checked === true)
				{
					passwordValue.disabled = false;
				}
				else
				{
					passwordValue.disabled = true;
					passwordValue.value = '';
					passwordValue.type = 'password';
					syncPasswordTypeSwitcher();
				}

				// the switcher has nothing to show while the field it belongs to is out of use
				passwordTypeSwitcher.disabled = passwordValue.disabled;
			};
			passwordSettings.querySelector('input[name=enablePassword]').addEventListener('click', () => {
				onPasswordHasChanged();
				passwordSettings.querySelector('input[name=enablePassword]').dataset.changed = 'Y';
				EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Change', {field: 'password'});
			});
			passwordSettings.querySelector('button[name=passwordButtonUnset]').addEventListener('click', () => {
				passwordSettings.querySelector('input[name=hasPassword]').checked = false;
				passwordSettings.querySelector('input[name=enablePassword]').dataset.changed = 'Y';
				passwordValue.value = '';
				passwordValue.type = 'password';
				syncPasswordTypeSwitcher();
				EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Change', {field: 'password'});
			});
			passwordTypeSwitcher.addEventListener('click', () => {
				passwordValue.type = (passwordValue.type === 'text' ? 'password' : 'text');
				syncPasswordTypeSwitcher();
			});

			const adjustSettings = () => {
				if (!(this.data['id'] > 0))
				{
					return;
				}
				passwordSettings.querySelector('input[name=enablePassword]').dataset.changed = 'N';
				passwordSettings.querySelector('input[name=hasPassword]').checked = this.data['hasPassword'] === true;
				passwordSettings.querySelector('input[name=enablePassword]').checked = this.data['hasPassword'] === true;
				onPasswordHasChanged();
			};
			EventEmitter.subscribe(this, 'Disk:ExternalLink:DataSet', adjustSettings);
			adjustSettings();
			/*endregion*/

			return passwordSettings;
		});
	}

	getEditSettingsContainer()
	{
		return this.cache.remember('editSettings', () => {
			const editSettings = Tag.render`
			<div class="ui-form-line">
				<div class="ui-form-row">
					<label class="ui-ctl ui-ctl-checkbox">
						<input type="checkbox" class="ui-ctl-element" name="canEditDocument" data-testid="disk-external-link-settings-edit-checkbox">
						${this.getCanEditTextContainer()}
					</label>
				</div>
			</div>
			`;
			/*region bind settings form */
			const canEditDocument = editSettings.querySelector('input[name=canEditDocument]');
			canEditDocument.addEventListener('click', () => {
				canEditDocument.dataset.changed = 'Y';
				EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Change', {field: 'canEditDocument'});
			});
			const adjustSettings = () => {
				canEditDocument.checked = (this.data['canEditDocument'] === true);
				canEditDocument.dataset.changed = 'N';
				if (this.data['availableEdit'] !== true)
				{
					editSettings.style.display = 'none';
					canEditDocument.disable = true;
				}
				else
				{
					editSettings.style.display = '';
					delete editSettings.style.display;
					delete canEditDocument.disable;
				}
			};
			EventEmitter.subscribe(this, 'Disk:ExternalLink:DataSet', adjustSettings);
			adjustSettings();
			/*endregion*/

			return editSettings;
		})
	}

	saveSettings()
	{
		if (!(this.data.id > 0) || !this.canEditSettings())
		{
			return;
		}

		const settings = this.getContainer();
		/*region DeathTime */
		if (settings.querySelector('input[name=enableDeathTime]').dataset.changed === 'Y')
		{
			const deathTimer = parseInt(settings.querySelector('input[name=deathTimeValue]').value)
				* parseInt(settings.querySelector('[name=deathTimeMeasure]').value);
			const enableDeathTime = (settings.querySelector('input[name=enableDeathTime]').checked === true && deathTimer > 0);
			if (enableDeathTime === true)
			{
				EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Save', () => {});
				const deathTimeTimestamp = Math.floor(Date.now() / 1000) + deathTimer;
				this.getBackend()
					.setDeathTime(this.data.id, deathTimeTimestamp)
					.then(({data: {externalLink: {hasDeathTime, deathTimeTimestamp, deathTime}}}) => {
						this.setData({
							hasDeathTime: hasDeathTime,
							deathTimeTimestamp: deathTimeTimestamp,
							deathTime: deathTime,
						});
					})
					.finally(() => {
						EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Saved', () => {});
					});
			}
			else if (enableDeathTime !== this.data.hasDeathTime)
			{
				EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Save', () => {});
				this.getBackend()
					.revokeDeathTime(this.data['id'])
					.then(() => {
						this.setData({
							hasDeathTime: false,
							deathTimeTimestamp: null,
							deathTime: null,
						});
					})
					.finally(() => {
						EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Saved', () => {});
					});
			}
		}
		/*endregion*/
		/*region Password*/
		if (settings.querySelector('input[name=enablePassword]').dataset.changed === 'Y')
		{
			const passwordValue = settings.querySelector('input[name=passwordValue]').value.trim();
			const enablePassword = (settings.querySelector('input[name=enablePassword]').checked === true && passwordValue.length > 0);
			if (enablePassword === true)
			{
				EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Save', () => {});
				this.getBackend()
					.setPassword(this.data['id'], passwordValue)
					.then(() => {
						this.setData({ hasPassword: true });
					})
					.finally(() => {
						EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Saved', () => {});
					});
			}
			else if (enablePassword !== this.data.hasPassword)
			{
				EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Save', () => {});
				this.getBackend()
					.revokePassword(this.data['id'])
					.then(() => {
						this.setData({ hasPassword: false });
					})
					.finally(() => {
						EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Saved', () => {});
					});
			}
		}
		/*endregion*/
		/*region editing rights */
		const canEditDocumentNode =settings.querySelector('input[name=canEditDocument]');
		if (canEditDocumentNode
			&& canEditDocumentNode.dataset.changed === 'Y'
			&& canEditDocumentNode.checked !== this.data.canEditDocument)
		{
			if (canEditDocumentNode.checked)
			{
				EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Save', () => {});
				this.getBackend()
					.allowEditDocument(this.data['id'])
					.then(() => {
						this.setData({ canEditDocument: true });
					})
					.finally(() => {
						EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Saved', () => {});
					});
			}
			else
			{
				EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Save', () => {});
				this.getBackend()
					.disallowEditDocument(this.data['id'])
					.then(() => {
						this.setData({ canEditDocument: false });
					})
					.finally(() => {
						EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Saved', () => {});
					});
			}
		}
		/*endregion*/
	}

	getPopup()
	{
		return this.cache.remember('popup', () => {
			const popupSave = new SaveButton({
				dataset: {testid: 'disk-external-link-settings-save'},
				onclick: () => {
					this.saveSettings();
				}
			});
			// the window opens with nothing to save: the button says so to the screen reader too.
			// The option of the constructor cannot: ui.buttons resets the state of the button after
			// the base class has applied it, and the button never finds its way back to the enabled look
			popupSave.setDisabled(true);
			popupSave.saveCounter = 0;
			EventEmitter.subscribe(this, 'Disk:ExternalLink:Settings:Save', () => {
				this.cache.get('popup').getPopupContainer().setAttribute('externalLinkIsWaiting', 'Y');
				popupSave.saveCounter++;
				popupSave.setWaiting();
			});
			EventEmitter.subscribe(this, 'Disk:ExternalLink:Settings:Saved', () => {
				popupSave.saveCounter--;
				if (popupSave.saveCounter <= 0)
				{
					this.cache.get('popup').getPopupContainer().setAttribute('externalLinkIsWaiting', 'N');
					popupSave.setDisabled(true);
				}
			});
			EventEmitter.subscribe(this, 'Disk:ExternalLink:Settings:Change', () => {
				popupSave.setDisabled(false);
			});
			EventEmitter.subscribe(this, 'Disk:ExternalLink:DataSet', () => {
				popupSave.setDisabled(true);
			});

			const popup = new Popup({
				id: this.popupId,
				className: 'disk-external-link-popup',
				titleBar: Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_TITLE'),
				content: this.getContainer(),
				autoHide: true,
				closeIcon: true,
				closeByEsc: true,
				overlay: true,
				focusTrap: true,
				cacheable: false,
				minWidth: 410,
				events: {
					onClose: () => {
						this.cache.delete('popup');
					}
				},
				buttons: [
					popupSave,
					new CloseButton({
						dataset: {testid: 'disk-external-link-settings-close'},
						events: {
							click: function () {
								popup.close();
							}
						}
					})
				]
			});
			popup.getPopupContainer().setAttribute('data-testid', 'disk-external-link-settings-window');
			popup.getPopupContainer().setAttribute('externalLinkIsSet', this.data.id > 0 ? 'Y' : 'N');
			popup.getPopupContainer().setAttribute('settingsAreShown', this.cache.get('settingsAreShown') === 'Y' ? 'Y' : 'N');
			return popup;
		});
	}

	show()
	{
		this.getPopup().show();
	}
}
