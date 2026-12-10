import { ajax as Ajax, Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { DashboardParametersSelector } from 'biconnector.dashboard-parameters-selector';
import { ApacheSupersetAnalytics } from 'biconnector.apache-superset-analytics';
import { LiveAnnouncer } from 'ui.a11y';
import { AhaMoment } from 'biconnector.aha-moment';
import { resolveErrorHtml } from 'biconnector.error-message';
import { type ShareSettingState } from 'biconnector.share-setting';
import { AirButtonStyle, Button, ButtonManager, ButtonSize, ButtonState } from 'ui.buttons';
import { Dialog } from 'ui.entity-selector';
import { MenuManager, Popup } from 'main.popup';
import {
	TitleField,
	DescriptionField,
	GroupsField,
	ParametersField,
	CoverField,
	GalleryField,
} from './fields';
import { ShareSettingField } from './fields/share-setting-field';

const DESCRIPTION_TITLE_ID = 'dashboard-edit-description-title';
const SAVE_REASON_ID = 'dashboard-edit-save-reason';

type DefaultValues = {
	title: string,
	description: string,
	coverImageId: ?number,
	coverImageSrc: string,
	galleryImageIds: number[],
	galleryImages: Object[],
	groups: number[],
	scopes: string[],
	params: string[],
};

type AttachAhaMoment = {
	canShow: boolean,
	id?: string,
	showDelaySeconds?: number,
};

type Props = {
	nodeId: string,
	componentName: string,
	signedParameters: string,
	dashboardId: number,
	emptyCoverIconPath: string,
	defaultValues: DefaultValues,
	paramList: Object,
	requiredParamList: Object,
	groupIds: number[],
	activeUrlParamsSelector: boolean,
	isAllowedClearGroups: boolean,
	isEditMode: boolean,
	attachAhaMoment: ?AttachAhaMoment,
	shareSetting: ?ShareSettingState,
};

export class SupersetDashboardEditManager
{
	#props: Props;
	#node: HTMLElement;
	#paramsSelector: ?DashboardParametersSelector;
	#saveButton: ?Button;
	#saveReasonNode: ?HTMLElement = null;
	#isSaving: boolean = false;
	#isSaveUnavailable: boolean = false;
	#attachedExternalId: ?number = null;
	#attachedPublished: ?boolean = null;
	#snapshotTitle: ?string = null;
	#attachedCardNode: ?HTMLElement = null;
	#detachButton: ?Button = null;
	#attachAhaMomentShown: boolean = false;
	#titleField: TitleField;
	#descriptionField: DescriptionField;
	#groupsField: GroupsField;
	#parametersField: ParametersField;
	#coverField: CoverField;
	#galleryField: GalleryField;

	constructor(props: Props)
	{
		this.#props = props;
		this.#node = document.querySelector(`#${this.#props.nodeId}`);
		this.#paramsSelector = null;
		this.#saveButton = null;
		this.#titleField = new TitleField(this.#props?.defaultValues?.title ?? '');
		this.#descriptionField = new DescriptionField(this.#props?.defaultValues?.description ?? '');
		this.#groupsField = new GroupsField(this.#props?.defaultValues ?? {});
		this.#parametersField = new ParametersField(this.#props?.defaultValues ?? {});
		this.#coverField = new CoverField(
			{
				...(this.#props?.defaultValues ?? {}),
				emptyIconPath: this.#props?.emptyCoverIconPath ?? '',
			},
			this.#props?.dashboardId ?? 0,
		);
		this.#galleryField = new GalleryField(
			this.#props?.defaultValues ?? {},
			this.#props?.dashboardId ?? 0,
		);

		if (!Type.isDomNode(this.#node))
		{
			return;
		}

		this.#render();
		this.#saveButton = ButtonManager.createFromNode(document.querySelector('#dashboard-button-save'));
		this.#saveButton?.getContainer().setAttribute('data-testid', 'biconnector-dashboard-edit-save-button');
		this.#bindUnavailableSave();
		this.#setSaveUnavailable(true);
		this.#describeSaveReason(this.#isGroupMissing(this.#paramsSelector?.getValues()));

		EventEmitter.subscribe('BIConnector.DashboardParamsSelector:initCompleted', this.#onParamSelectorInit.bind(this));
		EventEmitter.subscribe('BIConnector.DashboardParamsSelector:onChange', this.#onSelectorChange.bind(this));
	}

	#render(): void
	{
		const mainSection = this.#getMainSection();
		Dom.append(mainSection, this.#node);

		this.#titleField.bind(this.#node);
		this.#coverField.bind(this.#node);

		this.#paramsSelector = new DashboardParametersSelector({
			groups: new Set(this.#groupsField.getDefaultValue()),
			scopes: new Set(this.#parametersField.getDefaultScopes()),
			params: new Set(this.#parametersField.getDefaultParams()),
			paramList: this.#props.paramList,
			requiredParamList: this.#props.requiredParamList,
			activeUrlParamsSelector: this.#props.activeUrlParamsSelector,
			isAllowedClearGroups: this.#props.isAllowedClearGroups,
			isNewDashboard: !this.#props.isEditMode,
		});
		const parametersContainer = mainSection.querySelector('[data-role="dashboard-main-parameters"]');
		if (Type.isDomNode(parametersContainer))
		{
			Dom.append(this.#paramsSelector.getLayout(), parametersContainer);
		}

		Dom.append(this.#getDescriptionSection(), this.#node);
		this.#descriptionField.bind(this.#node, DESCRIPTION_TITLE_ID);

		Dom.append(this.#getGallerySection(), this.#node);
		this.#galleryField.bind(this.#node);

		if (this.#props.isEditMode && this.#props.shareSetting)
		{
			const shareSettingField = new ShareSettingField(this.#props.dashboardId, this.#props.shareSetting);
			Dom.append(shareSettingField.render(), this.#node);
		}
	}

	#getTopBlock(): HTMLElement
	{
		return Tag.render`
			<div class="dashboard-edit-top-block">
				<div class="dashboard-edit-top-block-text">
					${Loc.getMessage('DASHBOARD_EDIT_TOP_BLOCK')}
				</div>
			</div>
		`;
	}

	onMoreButtonClick(): void
	{
		const button = document.querySelector('.dashboard-edit-more-btn');
		if (!button)
		{
			return;
		}

		const menuId = 'dashboard-edit-more-menu';
		const openedMenu = MenuManager.getMenuById(menuId);
		if (openedMenu)
		{
			openedMenu.close();

			return;
		}

		const angleOffset = Math.round((button.offsetWidth / 2) + Popup.getOption('angleMinTop'));

		const setExpanded = (expanded: boolean) => {
			button.setAttribute('aria-expanded', expanded ? 'true' : 'false');
		};

		const menu = MenuManager.create({
			id: menuId,
			// The menu is named as the button that opens it.
			ariaLabel: Loc.getMessage('DASHBOARD_EDIT_MORE_BUTTON_ARIA'),
			closeByEsc: true,
			focusTrap: { initialFocus: 'container' },
			cacheable: false,
			angle: { offset: angleOffset },
			autoHide: true,
			bindElement: button,
			items: [
				{
					text: Loc.getMessage('DASHBOARD_EDIT_ATTACH_MENU_ITEM'),
					dataset: {
						testid: 'biconnector-dashboard-edit-attach-menu-item',
					},
					onclick: () => {
						menu.close();
						this.#openAttachPopup();
					},
				},
			],
			events: {
				onShow: () => setExpanded(true),
				onClose: () => setExpanded(false),
				onDestroy: () => setExpanded(false),
			},
		});

		menu.show();
	}

	#openAttachPopup(): void
	{
		let selectedItem = null;
		let attached = false;

		const returnFocus = () => {
			if (!attached)
			{
				this.#focusMoreButton();
			}
		};

		const attachButton = new Button({
			text: Loc.getMessage('DASHBOARD_EDIT_ATTACH_CONFIRM'),
			dataset: {
				testid: 'biconnector-dashboard-edit-attach-confirm',
			},
			useAirDesign: true,
			style: AirButtonStyle.FILLED,
			size: ButtonSize.LARGE,
			onclick: () => {
				attached = Boolean(selectedItem);
				this.#handleAttachConfirm(selectedItem, dialog);
			},
		});
		attachButton.setDisabled(true);

		const cancelButton = new Button({
			text: Loc.getMessage('DASHBOARD_EDIT_ATTACH_CANCEL'),
			useAirDesign: true,
			style: AirButtonStyle.PLAIN,
			size: ButtonSize.LARGE,
			onclick: () => {
				dialog.hide();
				dialog.destroy();
				returnFocus();
			},
		});

		const buttonsContainer = Tag.render`
			<div class="dashboard-attach-popup-buttons"></div>
		`;
		Dom.append(attachButton.getContainer(), buttonsContainer);
		Dom.append(cancelButton.getContainer(), buttonsContainer);

		const closeButton = this.#renderAttachCloseButton();

		const titleId = `dashboard-attach-popup-title-${Text.getRandom(8)}`;
		const headerContent = Tag.render`
			<div class="dashboard-attach-popup-header">
				<div class="dashboard-attach-popup-header-text">
					<div class="dashboard-attach-popup-header-title" id="${titleId}">
						${Loc.getMessage('DASHBOARD_EDIT_ATTACH_DIALOG_TITLE')}
					</div>
					<div class="dashboard-attach-popup-header-subtitle">
						${Loc.getMessage('DASHBOARD_EDIT_ATTACH_DIALOG_SUBTITLE')}
					</div>
				</div>
				${closeButton}
			</div>
		`;

		Event.bind(closeButton, 'click', () => {
			dialog.hide();
			dialog.destroy();
			returnFocus();
		});

		const dialog = new Dialog({
			id: 'biconnector-attach-superset-dashboard',
			multiple: false,
			hideOnSelect: false,
			hideOnDeselect: false,
			enableSearch: true,
			showAvatars: true,
			compactView: false,
			dynamicLoad: true,
			width: 512,
			height: 470,
			entities: [
				{
					id: 'biconnector-superset-unlinked-dashboard',
					dynamicLoad: true,
				},
			],
			recentTabOptions: {
				stub: true,
				stubOptions: {
					title: Loc.getMessage('DASHBOARD_EDIT_ATTACH_EMPTY_TITLE'),
				},
			},
			header: headerContent,
			headerOptions: {
				containerClass: 'dashboard-attach-popup-header-container',
			},
			footer: buttonsContainer,
			footerOptions: {
				containerClass: 'dashboard-attach-popup-footer-container',
			},
			popupOptions: {
				overlay: true,
				autoHide: false,
				animation: 'fading-slide',
				className: 'dashboard-attach-popup biconnector-dashboard-attach-dialog',
				ariaLabelledBy: titleId,
			},
			events: {
				// Esc only hides the dialog; the focus would otherwise drop to the body when no focus trap restores it.
				onHide: returnFocus,
				'Item:onSelect': (event) => {
					selectedItem = event.getData().item;
					attachButton.setDisabled(false);
				},
				'Item:onDeselect': () => {
					selectedItem = null;
					attachButton.setDisabled(true);
				},
			},
		});

		dialog.show();
	}

	#renderAttachCloseButton(): HTMLElement
	{
		return Tag.render`
			<button
				type="button"
				class="dashboard-attach-popup-close"
				aria-label="${Text.encode(Loc.getMessage('DASHBOARD_EDIT_ATTACH_CLOSE_ARIA') ?? '')}"
			>
				<span class="ui-icon-set --cross-l" aria-hidden="true"></span>
			</button>
		`;
	}

	#handleAttachConfirm(selectedItem: ?Object, dialog: Dialog): void
	{
		if (!selectedItem)
		{
			return;
		}

		const customData = selectedItem.getCustomData();
		const externalId = Number(customData.get('externalId'));
		const published = Boolean(customData.get('published'));
		const title = String(customData.get('title') ?? '');

		dialog.hide();
		dialog.destroy();

		if (this.#attachedExternalId === null)
		{
			this.#snapshotTitle = this.#titleField.getValue();
		}

		this.#attachedExternalId = externalId;
		this.#attachedPublished = published;
		this.#titleField.setValue(title);
		this.#titleField.setHintVisible(true);
		this.#renderAttachedCard(title);
		this.#detachButton?.getContainer().focus();
		LiveAnnouncer.announce(
			Loc.getMessage('DASHBOARD_EDIT_ATTACHED_ANNOUNCE_ARIA', { '#TITLE#': title }) ?? '',
		);
		this.#showAttachAhaMoment();
	}

	#renderAttachedCard(title: string): void
	{
		this.#removeAttachedCard();

		const container = this.#node;
		if (!Type.isDomNode(container))
		{
			return;
		}

		this.#detachButton = new Button({
			text: Loc.getMessage('DASHBOARD_EDIT_ATTACHED_CARD_DETACH'),
			useAirDesign: true,
			style: AirButtonStyle.OUTLINE,
			size: ButtonSize.MEDIUM,
			onclick: () => this.#detachDashboard(),
		});

		this.#attachedCardNode = Tag.render`
			<div class="dashboard-edit-attached-card" data-testid="biconnector-dashboard-edit-attached-card">
				<div class="dashboard-edit-attached-card-text">
					<div class="dashboard-edit-attached-card-title">${Loc.getMessage('DASHBOARD_EDIT_ATTACHED_CARD_TITLE')}</div>
					<div
						class="dashboard-edit-attached-card-subtitle"
						data-testid="biconnector-dashboard-edit-attached-card-title"
					>${Text.encode(title ?? '')}</div>
				</div>
			</div>
		`;
		Dom.append(this.#detachButton.getContainer(), this.#attachedCardNode);
		Dom.prepend(this.#attachedCardNode, container);
	}

	#removeAttachedCard(): void
	{
		if (this.#attachedCardNode)
		{
			Dom.remove(this.#attachedCardNode);
			this.#attachedCardNode = null;
			this.#detachButton = null;
		}
	}

	#showAttachAhaMoment(): void
	{
		if (this.#attachAhaMomentShown)
		{
			return;
		}

		const options = this.#props.attachAhaMoment;
		if (!Type.isPlainObject(options) || options.canShow !== true)
		{
			return;
		}

		const bindElement = this.#attachedCardNode?.querySelector('.dashboard-edit-attached-card-subtitle');
		if (!Type.isDomNode(bindElement))
		{
			return;
		}

		this.#attachAhaMomentShown = true;

		const ahaMoment = new AhaMoment({
			...options,
			compact: true,
			title: Loc.getMessage('DASHBOARD_EDIT_AHA_TITLE'),
			description: Loc.getMessage('DASHBOARD_EDIT_AHA_TEXT'),
			bindElement,
			popupAlignment: 'start',
		});

		ahaMoment.show();
	}

	#detachDashboard(): void
	{
		if (this.#snapshotTitle !== null)
		{
			this.#titleField.setValue(this.#snapshotTitle);
			this.#snapshotTitle = null;
		}

		this.#attachedExternalId = null;
		this.#attachedPublished = null;
		this.#titleField.setHintVisible(false);
		this.#removeAttachedCard();
		document.querySelector('.dashboard-edit-more-btn')?.focus();
	}

	#focusMoreButton(): void
	{
		document.querySelector('.dashboard-edit-more-btn')?.focus({ preventScroll: true });
	}

	#getDescriptionSection(): HTMLElement
	{
		return Tag.render`
			<div class="ui-entity-editor-section-edit dashboard-edit-section dashboard-edit-description-section">
				<div class="ui-entity-editor-section-header">
					<div class="ui-entity-editor-header-title">
						<div class="ui-entity-editor-header-title-text dashboard-edit-section-title">
							<span
								class="ui-icon-set --o-info-circle dashboard-edit-section-title-icon"
								aria-hidden="true"
							></span>
							<span id="${DESCRIPTION_TITLE_ID}">
								${Loc.getMessage('DASHBOARD_EDIT_DESCRIPTION_SECTION_TITLE') ?? ''}
							</span>
						</div>
					</div>
				</div>
				<div class="ui-entity-editor-section-content">
					<div class="dashboard-edit-description-alert">
						${Loc.getMessage('DASHBOARD_EDIT_DESCRIPTION_SECTION_HINT') ?? ''}
					</div>
					<div class="ui-entity-editor-content-block">
						${this.#descriptionField.render()}
					</div>
				</div>
			</div>
		`;
	}

	#getMainSection(): HTMLElement
	{
		return Tag.render`
			<div class="ui-entity-editor-section-edit dashboard-edit-section dashboard-edit-main-section">
				<div class="ui-entity-editor-section-header">
					<div class="ui-entity-editor-header-title">
						<div class="ui-entity-editor-header-title-text dashboard-edit-section-title">
							<span
								class="ui-icon-set --o-file dashboard-edit-section-title-icon"
								aria-hidden="true"
							></span>
							<span>${Loc.getMessage('DASHBOARD_EDIT_MAIN_SECTION_TITLE') ?? ''}</span>
						</div>
					</div>
				</div>
				<div class="ui-entity-editor-section-content">
					<div class="ui-entity-editor-content-block dashboard-edit-main-top-block">
						${this.#getTopBlock()}
					</div>
					<div class="ui-entity-editor-content-block">
						${this.#titleField.render()}
					</div>
					<div class="ui-entity-editor-content-block" data-role="dashboard-main-parameters"></div>
					<div class="ui-entity-editor-content-block">
						${this.#coverField.render()}
					</div>
				</div>
			</div>
		`;
	}

	#getGallerySection(): HTMLElement
	{
		return Tag.render`
			<div class="ui-entity-editor-section-edit dashboard-edit-section dashboard-edit-gallery-section">
				<div class="ui-entity-editor-section-header">
					<div class="ui-entity-editor-header-title">
						<div class="ui-entity-editor-header-title-text dashboard-edit-section-title">
							<span
								class="ui-icon-set --o-image dashboard-edit-section-title-icon"
								aria-hidden="true"
							></span>
							<span>${Loc.getMessage('DASHBOARD_EDIT_GALLERY_SECTION_TITLE') ?? ''}</span>
						</div>
					</div>
				</div>
				<div class="ui-entity-editor-section-content">
					<div class="dashboard-edit-gallery-alert">
						${Loc.getMessage('DASHBOARD_EDIT_GALLERY_SECTION_HINT') ?? ''}
					</div>
					<div class="ui-entity-editor-content-block">
						${this.#galleryField.render()}
					</div>
				</div>
			</div>
		`;
	}

	#onParamSelectorInit(): void
	{
		this.#updateSaveButtonState();
	}

	#onSelectorChange(): void
	{
		this.#updateSaveButtonState();
	}

	#updateSaveButtonState(): void
	{
		if (!this.#saveButton || this.#isSaving)
		{
			return;
		}

		const isDisabled = this.#isGroupMissing(this.#paramsSelector?.getValues());
		this.#setSaveUnavailable(isDisabled);
		this.#describeSaveReason(isDisabled);
	}

	/**
	 * The unavailable save keeps the look of a disabled button but stays in Tab, so its reason can be heard:
	 * `aria-disabled` instead of the native disabled.
	 */
	#setSaveUnavailable(isUnavailable: boolean): void
	{
		const saveButtonNode = this.#saveButton?.getContainer();
		if (!Type.isDomNode(saveButtonNode))
		{
			return;
		}

		this.#isSaveUnavailable = isUnavailable;
		this.#saveButton.setState(isUnavailable ? ButtonState.DISABLED : null);
		Dom.attr(saveButtonNode, 'aria-disabled', isUnavailable ? 'true' : null);
	}

	/**
	 * A click on the unavailable save (a mouse, Enter or Space) reaches neither the save of the form
	 * nor the button panel, which would put the button into waiting.
	 */
	#bindUnavailableSave(): void
	{
		const saveButtonNode = this.#saveButton?.getContainer();
		if (!Type.isDomNode(saveButtonNode))
		{
			return;
		}

		Event.bind(saveButtonNode, 'click', (event: MouseEvent) => {
			if (this.#isSaveUnavailable)
			{
				event.preventDefault();
				event.stopImmediatePropagation();
			}
		}, { capture: true });
	}

	#isGroupMissing(selectorData: ?Object): boolean
	{
		const hasGroups = this.#groupsField.hasValue(selectorData);

		return !hasGroups && (!this.#props.isEditMode || !this.#props.isAllowedClearGroups);
	}

	/**
	 * Why the save is unavailable is the description of the button and of the groups.
	 */
	#describeSaveReason(isGroupMissing: boolean): void
	{
		const saveButtonNode = this.#saveButton?.getContainer();
		if (!Type.isDomNode(saveButtonNode))
		{
			return;
		}

		if (!isGroupMissing)
		{
			saveButtonNode.removeAttribute('aria-describedby');
			this.#paramsSelector?.setGroupsDescription(null);

			return;
		}

		if (!this.#saveReasonNode)
		{
			const reason = Loc.getMessage('DASHBOARD_EDIT_SAVE_NEED_GROUP_ARIA') ?? '';
			this.#saveReasonNode = Tag.render`<span id="${SAVE_REASON_ID}" hidden>${Text.encode(reason)}</span>`;
			Dom.insertAfter(this.#saveReasonNode, saveButtonNode);
		}

		Dom.attr(saveButtonNode, 'aria-describedby', SAVE_REASON_ID);
		this.#paramsSelector?.setGroupsDescription(SAVE_REASON_ID);
	}

	/**
	 * The button stays focusable while the form is saved: a native disabled would drop the focus to the body.
	 */
	#setSaving(isSaving: boolean): void
	{
		this.#isSaving = isSaving;
		this.#saveButton.setState(isSaving ? ButtonState.WAITING : null);
		Dom.attr(this.#saveButton.getContainer(), 'aria-disabled', isSaving ? 'true' : null);
	}

	#onSaveFailed(errorHtml: string): void
	{
		BX.UI.Notification.Center.notify({ content: errorHtml });
		this.#setSaving(false);
		this.#updateSaveButtonState();
		this.#saveButton.getContainer().focus();
	}

	// noinspection JSUnusedGlobalSymbols
	onClickSave(): void
	{
		if (!this.#saveButton || this.#isSaving || this.#isSaveUnavailable)
		{
			return;
		}

		const selectorData = this.#paramsSelector?.getValues() ?? {
			groups: new Set(),
			scopes: new Set(),
			params: new Set(),
		};

		if (this.#galleryField.hasPendingUploads())
		{
			BX.UI.Notification.Center.notify({
				content: Text.encode(Loc.getMessage('DASHBOARD_EDIT_GALLERY_UPLOAD_IN_PROGRESS') ?? ''),
			});
			setTimeout(() => {
				const saveButtonContainer = this.#saveButton.getContainer();
				Dom.removeClass(saveButtonContainer, ButtonState.WAITING);
			}, 0);

			return;
		}

		const currentTitle = this.#titleField.getValue();
		const currentDescription = this.#descriptionField.getValue();
		const currentGroups = this.#groupsField.getValue(selectorData);
		const currentGalleryIds = this.#galleryField.getValue();

		const saveData = {
			title: currentTitle,
			description: currentDescription,
			coverImage: {
				id: this.#coverField.getValue(),
				tempFileId: this.#coverField.getTempFileId(),
			},
			galleryImage: {
				ids: currentGalleryIds,
				tempFileIds: this.#galleryField.getTempFileIds(),
			},
			groups: currentGroups,
			...this.#parametersField.getValue(selectorData),
		};

		if (this.#attachedExternalId !== null)
		{
			saveData.externalId = this.#attachedExternalId;
			saveData.externalPublished = this.#attachedPublished;
		}

		this.#setSaving(true);

		Ajax.runComponentAction(
			this.#props.componentName,
			'save',
			{
				mode: 'class',
				signedParameters: this.#props.signedParameters,
				data: {
					data: saveData,
				},
			},
		)
			.then((response) => {
				const dashboard = response?.data?.dashboard;
				if (!dashboard)
				{
					this.#onSaveFailed(Text.encode(Loc.getMessage('DASHBOARD_EDIT_SAVE_RESPONSE_ERROR') ?? ''));

					return;
				}

				if (!this.#props.isEditMode)
				{
					ApacheSupersetAnalytics.sendAnalytics('new', 'report_new', {
						type: 'custom',
						c_element: 'new_button',
					});
					window.open(dashboard.detailUrl, '_blank')?.focus();
				}
				else
				{
					this.#sendEditAnalytics(
						currentTitle,
						currentDescription,
						currentGroups,
						currentGalleryIds,
					);
				}

				parent.BX.Event.EventEmitter.emit('BIConnector.CreateForm:onDashboardCreated', {
					dashboard,
				});
				parent.BX.Event.EventEmitter.emit('BIConnector.CreateForm:onDashboardSaved', {
					dashboard,
					isEditMode: this.#props.isEditMode,
				});
				BX.SidePanel.Instance.getTopSlider().close();
			})
			.catch((response) => {
				this.#onSaveFailed(resolveErrorHtml(response, Loc.getMessage('DASHBOARD_EDIT_SAVE_ERROR')));
			})
		;
	}

	#sendEditAnalytics(
		currentTitle: string,
		currentDescription: string,
		currentGroups: number[],
		currentGalleryIds: number[],
	): void
	{
		const defaults = this.#props.defaultValues ?? {};
		const analyticsBase = {
			type: 'custom',
			c_element: 'edit_card_report',
		};

		if (currentTitle !== (defaults.title ?? ''))
		{
			ApacheSupersetAnalytics.sendAnalytics('edit', 'change_name', {
				...analyticsBase,
				status: 'success',
			});
		}

		const defaultGroups = (defaults.groups ?? []).map(Number).sort().join(',');
		const newGroups = currentGroups.map(Number).sort().join(',');
		if (newGroups !== defaultGroups)
		{
			ApacheSupersetAnalytics.sendAnalytics('edit', 'change_group', {
				...analyticsBase,
				status: 'success',
			});
		}

		if (currentDescription !== (defaults.description ?? ''))
		{
			ApacheSupersetAnalytics.sendAnalytics('edit', 'change_description', {
				...analyticsBase,
				status: 'success',
			});
		}

		const defaultGalleryIds = (defaults.galleryImageIds ?? []).map(Number).sort().join(',');
		const newGalleryIds = currentGalleryIds.map(Number).sort().join(',');
		if (newGalleryIds !== defaultGalleryIds)
		{
			ApacheSupersetAnalytics.sendAnalytics('edit', 'change_files', {
				...analyticsBase,
				status: 'success',
			});
		}
	}
}
