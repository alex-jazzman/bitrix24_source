import { ajax as Ajax, Dom, Event, Loc, Tag, Text, Type, Reflection } from 'main.core';
import { Popup } from 'main.popup';
import { LiveAnnouncer, VisuallyHidden } from 'ui.a11y';
import { Button, ButtonColor, ButtonManager, ButtonState } from 'ui.buttons';
import { Dialog } from 'ui.entity-selector';
import { Slider as ImportSlider } from 'biconnector.dataset-import-v2';
import { resolveErrorHtml } from 'biconnector.error-message';

type SettingField = {
	name: string,
	type: string,
	code: string,
	placeholder: string,
}

type Props = {
	sourceFields: {
		id: number,
		title: string,
		type: string,
		code: string | null,
		active: boolean,
		isSupportMapping: boolean | null,
	},
	fieldsConfig: { [key: string]: SettingField[] },
	supportedDatabases: { code: string; name: string; isSupportMapping: boolean }[],
	closeAfterCreate: boolean,
	canManage: boolean,
	creatorRoles: string[] | null,
	permissionsUrl: string,
}

const SOURCE_CONNECT_LIST_URL = 'biconnector.apachesuperset.source.connect.list';
const CHECK_STATUS_ID = 'connection-check-status';
const SAVE_ERROR_ID = 'connection-save-error';

class ExternalConnectionForm
{
	#node: HTMLElement;
	#props: Props;
	#checkConnectButton: Button;
	#connectionStatusNode: HTMLElement;
	#checkPromise: ?Promise = null;
	#checkedValues: ?string = null;
	#announceCheckSuccess: boolean = false;
	#isSaving: boolean = false;
	#isCheckFailed: boolean = false;
	#saveErrorNode: HTMLElement;

	constructor(props: Props)
	{
		this.#props = props;
		this.#initForm();
	}

	#isReadOnly(): boolean
	{
		return Boolean(this.#props.sourceFields?.id) && !this.#props.canManage;
	}

	#initForm()
	{
		this.#node = document.querySelector('#connection-form');
		if (!this.#isReadOnly())
		{
			const hintNode = Tag.render`
				<div class="hint-wrapper"></div>
			`;
			Dom.append(hintNode, this.#node);
			this.#initHint();
		}

		const creatorRolesNotice = this.#renderCreatorRolesNotice();
		if (creatorRolesNotice)
		{
			Dom.append(creatorRolesNotice, this.#node);
		}

		const fieldsNode = Tag.render`
			<div class="fields-wrapper"></div>
		`;
		Dom.append(fieldsNode, this.#node);
		this.#initFields();

		if (this.#isReadOnly())
		{
			return;
		}

		const buttonBlock = Tag.render`
			<div class="db-connection-button-block">
				<div class="db-connection-button"></div>
				<div class="db-connection-status" id="${CHECK_STATUS_ID}"></div>
			</div>
		`;
		Dom.append(buttonBlock, this.#node);

		this.#saveErrorNode = new VisuallyHidden();
		this.#saveErrorNode.id = SAVE_ERROR_ID;
		Dom.append(this.#saveErrorNode, this.#node);

		this.#initCheckConnectButton();
		this.#initConnectionStatusBlock();
	}

	/**
	 * Names the roles that will manage the new connection; no notice without them.
	 */
	#renderCreatorRolesNotice(): ?HTMLElement
	{
		const roles = this.#props.creatorRoles;
		if (this.#props.sourceFields?.id || !Type.isArrayFilled(roles))
		{
			return null;
		}

		const roleNames = roles
			.map((name) => Loc.getMessage('EXTERNAL_CONNECTION_CREATOR_ROLES_NOTICE_ROLE_NAME', { '#ROLE_NAME#': name }))
			.join(', ')
		;
		const code = roles.length > 1
			? 'EXTERNAL_CONNECTION_CREATOR_ROLES_NOTICE_MANY'
			: 'EXTERNAL_CONNECTION_CREATOR_ROLES_NOTICE_ONE'
		;
		const text = Loc.getMessage(code, { '#ROLES#': roleNames });

		return Tag.render`
			<div class="db-connection-hint">${Text.encode(text)}</div>
		`;
	}

	#initHint()
	{
		const node = this.#node.querySelector('.hint-wrapper');

		const articleCodes = {
			'1c': '23508958',
			rest: '24486426',
		};

		const articleCode = articleCodes[this.#props.sourceFields?.type] ?? articleCodes['1c'];

		const hint = Tag.render`
			<div class="db-connection-hint">
				${Loc.getMessage('EXTERNAL_CONNECTION_HINT', {
					'[link]': `<a class="ui-link" href="#" data-help-code="${articleCode}">`,
					'[/link]': '</a>',
				})}
			</div>
		`;
		hint.querySelectorAll('[data-help-code]').forEach((link: HTMLElement) => {
			Event.bind(link, 'click', (event: MouseEvent) => {
				event.preventDefault();
				top.BX.Helper.show(`redirect=detail&code=${link.dataset.helpCode}`);
			});
		});
		Dom.append(hint, node);
	}

	#initFields()
	{
		const fieldsNode = this.#node.querySelector('.fields-wrapper');
		const sourceFields = this.#props.sourceFields ?? {};
		const typeName = sourceFields.code
			? this.#props.supportedDatabases.find((db) => db.code === sourceFields.code)?.name
			: this.#props.supportedDatabases[0]?.name
		;
		const fields = Tag.render`
			<div class="form-fields">
				<div class="ui-form-row">
					<div class="ui-form-label">
						<div class="ui-ctl-label-text" id="connection-type-label">
							${Loc.getMessage('EXTERNAL_CONNECTION_FIELD_TYPE')}
						</div>
					</div>
					<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-w100">
						<div class="ui-ctl-after ui-ctl-icon-angle" aria-hidden="true"></div>
						<button
							type="button"
							class="ui-ctl-element"
							id="connection-type-button"
							aria-haspopup="dialog"
							aria-expanded="false"
							aria-labelledby="connection-type-label connection-type-button"
						>${Text.encode(typeName)}</button>
						<input 
							type="hidden" 
							id="connection-type-code"
							data-code="code"
							value="${sourceFields.code
									? this.#props.supportedDatabases.find((db) => db.code === sourceFields.code)?.code
									: this.#props.supportedDatabases[0]?.code
								}">
					</div>
				</div>
				<div class="ui-form-row">
					<div class="ui-form-label">
						<div class="ui-ctl-label-text" id="connection-field-title-label">
							${Loc.getMessage('EXTERNAL_CONNECTION_FIELD_NAME')}
						</div>
					</div>
					<div class="ui-form-content">
						<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">
							<input 
								type="text" 
								class="ui-ctl-element" 
								aria-labelledby="connection-field-title-label"
								placeholder="${Loc.getMessage('EXTERNAL_CONNECTION_FIELD_NAME_PLACEHOLDER')}" 
								data-code="title"
								value="${sourceFields.title ?? ''}"
								${this.#isReadOnly() ? 'disabled' : ''}
							>
						</div>
					</div>
				</div>
			</div>
		`;
		Dom.append(fields, fieldsNode);

		const button = document.getElementById('connection-type-button');
		const dialog = new Dialog({
			targetNode: button,
			width: 465,
			height: 400,
			autoHide: true,
			multiple: false,
			showAvatars: false,
			compactView: true,
			dropdownMode: true,
			enableSearch: true,
			items: this.#props.supportedDatabases.map((database) => ({
				id: database.code,
				entityId: 'biconnector-external-connection',
				title: database.name,
				tabs: 'connections',
				customData: {
					isSupportMapping: database.isSupportMapping ?? false,
				},
			})),
			events: {
				'Item:onSelect': (event) => {
					const item = event.getData().item;
					const selectedDatabaseCode = item.getId();
					const selectedDatabaseName = item.getTitle();
					const isSupportMapping = item.getCustomData().get('isSupportMapping');

					button.textContent = Text.encode(selectedDatabaseName);
					this.#onChangeType({ target: { value: selectedDatabaseCode, isSupportMapping } });
					// The form is redrawn together with the button, so the dialog cannot return the focus to it.
					this.#focusTypeButton();
				},
				onShow: () => {
					Dom.attr(button, 'aria-expanded', 'true');
				},
				onHide: () => {
					Dom.attr(button, 'aria-expanded', 'false');
					const activeElement = document.activeElement;
					if (
						!activeElement
						|| activeElement === document.body
						|| dialog.getPopup().getPopupContainer().contains(activeElement)
					)
					{
						this.#focusTypeButton();
					}
				},
			},
			entities: [{
				id: 'biconnector-external-connection',
			}],
			tabs: [
				{
					id: 'connections',
					showInList: true,
				},
			],
		});

		if (sourceFields.id)
		{
			// The type of a stored connection opens no list: a collapsed state would promise one
			Dom.attr(button, {
				'aria-disabled': 'true',
				'aria-haspopup': null,
				'aria-expanded': null,
			});
		}
		else
		{
			Event.bind(button, 'click', () => {
				dialog.show();
			});
		}

		// the parameters of the connection are not sent to a user of the source
		if (this.#isReadOnly())
		{
			return;
		}

		const fieldConfig = this.#props.fieldsConfig;
		const connectionType = sourceFields.code ?? this.#props.supportedDatabases[0].code;
		fieldConfig[connectionType].forEach((field: SettingField) => {
			let fieldType = field.type;
			if (field.code === 'password')
			{
				fieldType = 'password';
			}
			const labelId = `connection-field-${String(field.code).replaceAll(/[^\w-]/g, '_')}-label`;
			const fieldNode = Tag.render`
				<div class="ui-form-row">
					<div class="ui-form-label">
						<div class="ui-ctl-label-text" id="${labelId}">${Text.encode(field.name)}</div>
					</div>
					<div class="ui-form-content">
						<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">
							<input 
								type="${fieldType}" 
								class="ui-ctl-element" 
								aria-labelledby="${labelId}"
								aria-required="true"
								data-code="${field.code}"
								placeholder="${field.placeholder}" 
								value="${sourceFields[field.code] ?? ''}"
							>
						</div>
					</div>
				</div>
			`;
			Dom.append(fieldNode, fields);
			Event.bind(fieldNode, 'input', () => this.#clearConnectionStatus());
		});
	}

	#onChangeType(event)
	{
		const value = event.target.value;
		const isSupportMapping = event.target.isSupportMapping;

		const connector = this.#props.supportedDatabases.find((database) => database.code === value);
		this.#props.sourceFields.code = value;
		this.#props.sourceFields.type = connector.type ?? null;
		this.#props.sourceFields.isSupportMapping = isSupportMapping;
		Dom.clean(this.#node.querySelector('.hint-wrapper'));
		this.#initHint();
		Dom.clean(this.#node.querySelector('.fields-wrapper'));
		this.#initFields();
		this.#clearConnectionStatus();
	}

	#focusTypeButton()
	{
		this.#node.querySelector('#connection-type-button')?.focus({ preventScroll: true });
	}

	#initCheckConnectButton()
	{
		const connectButton = new Button({
			text: Loc.getMessage('EXTERNAL_CONNECTION_CHECK_BUTTON'),
			color: ButtonColor.PRIMARY,
			onclick: (button: Button, event: BaseEvent) => {
				event.preventDefault();
				this.#onCheckConnectClick({ announceSuccess: true })
					.catch(() => {});
			},
			noCaps: true,
		});
		connectButton.renderTo(this.#node.querySelector('.db-connection-button'));
		this.#checkConnectButton = connectButton;
	}

	#initConnectionStatusBlock()
	{
		this.#connectionStatusNode = this.#node.querySelector('.db-connection-status');
	}

	#clearConnectionStatus()
	{
		Dom.clean(this.#connectionStatusNode);
		this.#clearCheckFailed();
		this.#clearSaveError();
	}

	#getConfigFields(): HTMLInputElement[]
	{
		return [...this.#node.querySelectorAll('input[data-code][aria-required="true"]')];
	}

	#getSaveButtonNode(): ?HTMLElement
	{
		return document.querySelector('#connection-button-save');
	}

	#markCheckFailed()
	{
		this.#isCheckFailed = true;
		this.#getConfigFields().forEach((field: HTMLInputElement) => {
			if (field.value.trim() === '')
			{
				Dom.attr(field, { 'aria-invalid': 'true', 'aria-describedby': CHECK_STATUS_ID });
			}
		});
		Dom.attr(this.#checkConnectButton.getContainer(), 'aria-describedby', CHECK_STATUS_ID);
		this.#describeSaveButton();
	}

	#clearCheckFailed()
	{
		this.#isCheckFailed = false;
		this.#getConfigFields().forEach((field: HTMLInputElement) => {
			Dom.attr(field, { 'aria-invalid': null, 'aria-describedby': null });
		});
		Dom.attr(this.#checkConnectButton?.getContainer(), 'aria-describedby', null);
		this.#describeSaveButton();
	}

	#showSaveError(errorHtml: string)
	{
		const text = Tag.render`<div>${errorHtml}</div>`.textContent.replaceAll(/\s+/g, ' ').trim();
		this.#saveErrorNode.textContent = text;
		this.#describeSaveButton();
	}

	#clearSaveError()
	{
		this.#saveErrorNode.textContent = '';
		this.#describeSaveButton();
	}

	#describeSaveButton()
	{
		const ids = [];
		if (this.#isCheckFailed)
		{
			ids.push(CHECK_STATUS_ID);
		}

		if (this.#saveErrorNode.textContent !== '')
		{
			ids.push(SAVE_ERROR_ID);
		}
		Dom.attr(this.#getSaveButtonNode(), 'aria-describedby', ids.length > 0 ? ids.join(' ') : null);
	}

	#updateConnectionStatus(succedeed: boolean, errorHtml: string)
	{
		Dom.clean(this.#connectionStatusNode);
		let status = null;
		if (succedeed)
		{
			status = Tag.render`
				<div class="db-connection-success">
					<div class="ui-icon-set --check" aria-hidden="true" style="--ui-icon-set__icon-size: 18px; --ui-icon-set__icon-color: var(--ui-color-palette-green-50);"></div>
					${Loc.getMessage('EXTERNAL_CONNECTION_CHECK_SUCCESS')}
				</div>
			`;
		}
		else
		{
			status = Tag.render`
				<div class="db-connection-error">
					<div class="ui-icon-set --warning" aria-hidden="true" style="--ui-icon-set__icon-size: 18px; --ui-icon-set__icon-color: var(--ui-color-palette-red-60);"></div>
					${errorHtml.replaceAll(/\s+/g, ' ')}
				</div>
			`;
		}
		Dom.append(status, this.#connectionStatusNode);

		return status;
	}

	#setButtonWaiting(button: Button, waiting: boolean)
	{
		button.setState(waiting ? ButtonState.WAITING : null);
		Dom.attr(button.getContainer(), 'aria-disabled', waiting ? 'true' : null);
	}

	#getConnectionValues(): Object
	{
		const result = {};
		this.#node.querySelectorAll('[data-code]').forEach((field) => {
			result[field.getAttribute('data-code')] = field.value;
		});

		const type = this.#props?.sourceFields?.type ?? this.#props.supportedDatabases[0]?.type ?? null;
		if (type)
		{
			result.type = type;
		}

		return result;
	}

	#onCheckConnectClick(
		{ announceSuccess, values = this.#getConnectionValues() }: { announceSuccess: boolean, values?: Object },
	): Promise
	{
		const serializedValues = JSON.stringify(values);
		if (this.#checkPromise)
		{
			if (this.#checkedValues === serializedValues)
			{
				// Saving joins the running check: only its error is announced.
				this.#announceCheckSuccess = this.#announceCheckSuccess && announceSuccess;

				return this.#checkPromise;
			}

			// The fields were changed during the running check: the current values are checked again after it.
			return this.#checkPromise
				.catch(() => {})
				.then(() => this.#onCheckConnectClick({ announceSuccess, values }))
			;
		}

		this.#setButtonWaiting(this.#checkConnectButton, true);
		this.#checkedValues = serializedValues;
		this.#announceCheckSuccess = announceSuccess;

		const requestValues = { ...values };
		if (this.#props.sourceFields?.id)
		{
			requestValues.id = this.#props.sourceFields.id;
		}

		this.#checkPromise = new Promise((resolve, reject) => {
			Ajax.runAction('biconnector.externalsource.source.checkConnectionByData', {
				data: {
					data: requestValues,
				},
			})
				.then((response) => {
					this.#updateConnectionStatus(true);
					this.#clearCheckFailed();
					this.#setButtonWaiting(this.#checkConnectButton, false);
					this.#checkPromise = null;
					this.#checkedValues = null;
					if (this.#announceCheckSuccess)
					{
						LiveAnnouncer.announce(Loc.getMessage('EXTERNAL_CONNECTION_CHECK_SUCCESS'));
					}

					resolve(response);
				})
				.catch((response) => {
					const status = this.#updateConnectionStatus(
						false,
						resolveErrorHtml(response, Loc.getMessage('EXTERNAL_CONNECTION_CHECK_FAILED_MSGVER_1')),
					);
					this.#markCheckFailed();
					this.#setButtonWaiting(this.#checkConnectButton, false);
					this.#checkPromise = null;
					this.#checkedValues = null;
					LiveAnnouncer.announce(status.textContent.replaceAll(/\s+/g, ' ').trim());

					reject();
				})
			;
		});

		return this.#checkPromise;
	}

	onClickSave()
	{
		if (this.#isSaving)
		{
			return;
		}

		this.#isSaving = true;
		this.#clearSaveError();
		const saveButton = ButtonManager.createFromNode(document.querySelector('#connection-button-save'));
		this.#setButtonWaiting(saveButton, true);
		const checkValues = this.#getConnectionValues();
		const connectionValues = { ...checkValues };
		if (this.#props.sourceFields.id)
		{
			connectionValues.id = this.#props.sourceFields.id;
		}

		const onSaveFailed = () => {
			this.#setButtonWaiting(saveButton, false);
			this.#isSaving = false;
			BX.SidePanel.Instance.postMessage(window, 'BIConnector:ExternalConnection:onConnectionCreationError');
		};

		this.#onCheckConnectClick({ announceSuccess: false, values: checkValues })
			.then(
				() => {
					return Ajax.runAction('biconnector.externalsource.source.save', {
						data: {
							data: connectionValues,
						},
					})
						.then((response) => {
							BX.SidePanel.Instance.postMessage(window, 'BIConnector:ExternalConnection:onConnectionSave', {
								connection: response.data.connection,
							});
							const isVisibleToAdminsOnly = Type.isArray(response.data.grantedRoles)
								&& response.data.grantedRoles.length === 0
							;
							if (this.#props.closeAfterCreate)
							{
								if (isVisibleToAdminsOnly)
								{
									this.#notifyVisibleToAdminsOnly();
								}
								this.#closeSlider();
							}
							else
							{
								this.#showSaveSuccessPopup(response.data.connection, isVisibleToAdminsOnly);
								this.#setButtonWaiting(saveButton, false);
								this.#isSaving = false;
							}
						})
						.catch((response) => {
							const errorHtml = resolveErrorHtml(response, Loc.getMessage('EXTERNAL_CONNECTION_SAVE_ERROR'));
							BX.UI.Notification.Center.notify({
								content: errorHtml,
							});
							this.#showSaveError(errorHtml);
							onSaveFailed();
						});
				},
				onSaveFailed,
			);
	}

	/**
	 * Shown once, when the connection is created with no role to manage it: only the administrators see it.
	 * The slider of the form closes right after, so the notice goes to the top window.
	 */
	#notifyVisibleToAdminsOnly(): void
	{
		const topBX = window.top.BX ?? BX;
		topBX.UI.Notification.Center.notify({
			content: Text.encode(Loc.getMessage('EXTERNAL_CONNECTION_VISIBLE_TO_ADMINS_ONLY')),
			autoHideDelay: 15000,
			actions: [{
				title: Loc.getMessage('EXTERNAL_CONNECTION_ACCESS_CONFIGURE'),
				events: {
					click: (event, balloon) => {
						balloon.close();
						topBX.SidePanel.Instance.open(this.#props.permissionsUrl, { cacheable: false });
					},
				},
			}],
		});
	}

	#showSaveSuccessPopup(
		connection: { id: any, name: string, type: string, isSupportMapping: boolean },
		isVisibleToAdminsOnly: boolean = false,
	)
	{
		let popup: ?Popup = null;

		// show for new or active sources
		const showCreateDatasetButton = !(Object.hasOwn(this.#props.sourceFields, 'id'))
			|| this.#props.sourceFields.active
		;
		const createDatasetButton = showCreateDatasetButton ? Tag.render`
			<button type="button" class="ui-btn ui-btn-md ui-btn-primary">
				${Loc.getMessage('EXTERNAL_CONNECTION_CREATE_DATASET_MSGVER_1')}
			</button>
		` : false;

		const closeButton = Tag.render`
			<button type="button" class="ui-btn ui-btn-md ui-btn-light-border">
				${Loc.getMessage('EXTERNAL_CONNECTION_CLOSE')}
			</button>
		`;

		Dom.attr(createDatasetButton || closeButton, 'data-autofocus', true);

		const onPopupClose = () => {
			this.#closeSlider();
		};

		const sourceType = this.#props.sourceFields.type ?? this.#props.supportedDatabases[0].code;

		Event.bind(createDatasetButton, 'click', () => {
			// The window, the form and the list of the sources close before the import opens: its opener is gone.
			const returnTarget = this.#findReturnTarget();
			popup?.close();
			ImportSlider.open(
				sourceType,
				0,
				{
					connectionId: connection.id,
					connectionType: connection.type,
					connectionIsSupportMapping: connection.isSupportMapping ?? false,
				},
				{},
				{ onCloseComplete: () => returnTarget },
			);
		});

		Event.bind(closeButton, 'click', () => {
			popup?.close();
		});

		const isEditMode = Boolean(this.#props.sourceFields.id);
		const popupMessageCode = isEditMode ? 'EXTERNAL_CONNECTION_EDIT_SUCCESS' : 'EXTERNAL_CONNECTION_SAVE_SUCCESS';
		const popupText = Loc.getMessage(
			popupMessageCode,
			{ '#CONNECTION_TITLE#': Text.encode(this.#getConnectionValues().title) },
		);

		const adminsOnlyNotice = isVisibleToAdminsOnly ? Tag.render`
			<div class="biconnector-save-progress-popup__description">
				${Text.encode(Loc.getMessage('EXTERNAL_CONNECTION_VISIBLE_TO_ADMINS_ONLY'))}
			</div>
		` : '';
		const configureAccessButton = isVisibleToAdminsOnly ? Tag.render`
			<button type="button" class="ui-btn ui-btn-md ui-btn-light-border">
				${Loc.getMessage('EXTERNAL_CONNECTION_ACCESS_CONFIGURE')}
			</button>
		` : false;
		Event.bind(configureAccessButton, 'click', () => {
			onPopupClose();
			BX.SidePanel.Instance.open(this.#props.permissionsUrl, { cacheable: false });
		});

		const popupContent = Tag.render`
			<div class="biconnector-popup--full-height">
				<div class="biconnector-save-progress-popup">
					<div class="biconnector-save-progress-popup__content">
						<div class="biconnector-save-progress-popup__success-logo" aria-hidden="true"></div>
						<div class="biconnector-save-progress-popup__texts">
							<h3
								id="biconnector-connection-saved-title"
								class="biconnector-save-progress-popup__header"
							>${popupText}</h3>
							${adminsOnlyNotice}
						</div>
						<div class="biconnector-save-progress-popup__buttons">
							${configureAccessButton}
							${createDatasetButton}
							${closeButton}
						</div>
					</div>
				</div>
			</div>
		`;

		popup = new Popup({
			content: popupContent,
			className: 'biconnector-connection-saved-popup',
			ariaLabelledBy: 'biconnector-connection-saved-title',
			closeByEsc: true,
			focusTrap: {
				initialFocus: '[data-autofocus]',
				isolateOutside: true,
			},
			autoHide: true,
			events: {
				onPopupClose,
				onPopupDestroy: onPopupClose,
			},
			fixed: true,
			width: 500,
			minHeight: 299,
			closeIcon: true,
			noAllPaddings: true,
			overlay: true,
		});

		// Esc belongs to the window while it is open: the slider must not close by itself.
		Event.bind(popup.getPopupContainer(), 'keydown', (event: KeyboardEvent) => {
			if (event.key === 'Escape')
			{
				event.stopPropagation();
			}
		});

		popup.show();
	}

	/**
	 * The element focused in the page that stays once the form and the list of the sources it was opened from
	 * have closed, as «Create» of the list of connections.
	 */
	#findReturnTarget(): ?HTMLElement
	{
		try
		{
			const manager = BX.SidePanel.Instance;
			let slider = manager.getPreviousSlider(manager.getSliderByWindow(window));
			while (slider && slider.getUrl().includes(SOURCE_CONNECT_LIST_URL))
			{
				slider = manager.getPreviousSlider(slider);
			}

			const remainingWindow = slider ? slider.getFrameWindow() : window.top;
			const active = remainingWindow?.document.activeElement;
			const isOwnElement = Type.isDomNode(active)
				&& active !== remainingWindow.document.body
				&& active.tagName !== 'IFRAME';

			return isOwnElement ? active : null;
		}
		catch
		{
			return null;
		}
	}

	#closeSlider()
	{
		BX.SidePanel.Instance.postMessage(window, 'BIConnector:ExternalConnection:onConnectionSliderClose');
		BX.SidePanel.Instance.getTopSlider().close();
	}
}

Reflection.namespace('BX.BIConnector').ExternalConnectionForm = ExternalConnectionForm;
