import { Loc, Tag } from 'main.core';
import { Layout } from 'ui.sidepanel.layout';
import { Button, ButtonColor } from 'ui.buttons';
import { Alert, AlertColor, AlertIcon } from 'ui.alerts';
import { PreviewDocument } from 'sign.v2.preview-document';
import type { RegionalSettingsOptions } from './types';

import './style.css';
import { BitrixVue, VueCreateAppResult } from 'ui.vue3';
import { RegionalSettingsApp } from './app';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { isOwnSliderCloseEvent } from './functions';
import { createPinia } from 'ui.vue3.pinia';
import { useRegionalSettingsStore } from './store';
import type { DocumentDetails } from 'sign.v2.document-setup';

export class RegionalSettings extends EventEmitter
{
	events = {
		onEditDocument: 'onEditDocument',
	};

	#app: VueCreateAppResult | null;
	#vueApp: Object | null;
	#options: RegionalSettingsOptions;
	#companyId: number | null;
	#container: HTMLElement;

	constructor(regionalSettingsOptions: RegionalSettingsOptions)
	{
		super();
		this.setEventNamespace('BX.Sign.V2.B2e.RegionalSettings');
		this.#options = regionalSettingsOptions;
		this.#container = this.getLayout();
	}

	getLayout(): HTMLElement
	{
		if (this.#container)
		{
			return this.#container;
		}

		this.#container = Tag.render`<div></div>`;

		this.#createApp(this.#container);

		if (BX.UI.Hint)
		{
			BX.UI.Hint.init(this.#container);
		}

		return this.#container;
	}

	#createApp(container: HTMLElement): void
	{
		const store = createPinia();
		this.#app = BitrixVue.createApp(RegionalSettingsApp, {
			templateMode: this.#options.templateMode,
			onPreviewDocument: (uid: string, title: string, isEditable: boolean) => {
				this.#openDocumentPreview(uid, title, isEditable);
			},
		});

		this.#app.use(store);
		useRegionalSettingsStore().init({
			documentTypeList: this.#options.regionDocumentTypes,
		});

		this.#vueApp = this.#app.mount(container);

		const onClose = (event: BaseEvent) => {
			if (!isOwnSliderCloseEvent(event, BX.SidePanel?.Instance, window, this.#container))
			{
				return;
			}

			EventEmitter.unsubscribe('SidePanel.Slider:onCloseByEsc', onClose);
			EventEmitter.unsubscribe('SidePanel.Slider:onClose', onClose);
			this.#app?.unmount();
		};
		EventEmitter.subscribe('SidePanel.Slider:onCloseByEsc', onClose);
		EventEmitter.subscribe('SidePanel.Slider:onClose', onClose);
	}

	#openDocumentPreview(uid: string, title: string, isEditable: boolean): void
	{
		const previewTitle = title || Loc.getMessage('SIGN_V2_B2E_REGIONAL_SETTINGS_DOCUMENT');

		// the slider gets its accessible name only from this option: Layout.createContent draws a visual header
		BX.SidePanel.Instance.open(this.#getPreviewSliderId(uid), {
			width: '100%',
			customLeftBoundary: 30,
			cacheable: false,
			title: previewTitle,
			// SidePanel passes the opened slider instance into contentCallback
			contentCallback: (previewSlider) => this.#createPreviewContent(
				uid,
				previewTitle,
				isEditable,
				previewSlider,
			),
		});
	}

	#createPreviewContent(
		uid: string,
		title: string,
		isEditable: boolean,
		previewSlider: Object,
	): Promise<HTMLElement>
	{
		const previewContainer = Tag.render`<div data-testid="sign-b2e-regional-settings-preview"></div>`;
		const previewDocument = new PreviewDocument({ documentId: uid, container: previewContainer });
		const sliderId = this.#getPreviewSliderId(uid);

		// the pages request does not depend on the top window extensions, so it starts before they are loaded
		const previewRendering = previewDocument.render().catch(async (error) => {
			console.error(error);
			await this.#renderPreviewError(previewContainer);
		});

		// createLayout + delayed render: if this slider was closed/replaced while pages were loading,
		// skip Layout.render so afterRender does not bind resize to a foreign top slider
		return Layout.createLayout({
			// the document is built in this realm, so the top window needs the preview styles only
			extensions: ['sign.v2.preview'],
			title,
			content: () => previewContainer,
			buttons: ({ closeButton }) => {
				closeButton.setDataSet({ testid: 'sign-b2e-regional-settings-preview-close-btn' });

				if (!isEditable)
				{
					return [closeButton];
				}

				return [
					new Button({
						text: Loc.getMessage('SIGN_V2_B2E_REGIONAL_SETTINGS_DOCUMENT_PREVIEW_EDIT'),
						color: ButtonColor.PRIMARY,
						dataset: { testid: 'sign-b2e-regional-settings-preview-edit-btn' },
						onclick: (editButton: Button) => {
							// the preview stays open until the edit url is ready, so a failure keeps the document visible
							editButton.setWaiting(true);
							this.emit(this.events.onEditDocument, {
								uid,
								editButton,
								closePreview: () => this.#closeDocumentPreview(uid),
							});
						},
					}),
					closeButton,
				];
			},
		}).then(async (layout) => {
			await previewRendering;

			if (!this.#isPreviewSliderAlive(previewSlider, sliderId))
			{
				return Tag.render`<div></div>`;
			}

			return layout.render();
		});
	}

	#closeDocumentPreview(uid: string): Promise<void>
	{
		const slider = BX.SidePanel.Instance.getSlider(this.#getPreviewSliderId(uid));

		return new Promise((resolve) => {
			// a slider that refuses to close never calls the callback, and the editor still has to open
			if (!slider || slider.close(true, resolve) === false)
			{
				resolve();
			}
		});
	}

	#getPreviewSliderId(uid: string): string
	{
		return `sign-b2e-regional-settings-preview-${uid}`;
	}

	#isPreviewSliderAlive(previewSlider: Object, sliderId: string): boolean
	{
		// reopen reuses the same URL/id with a new instance — only the original slider may finish this render
		return Boolean(
			previewSlider
			&& !previewSlider.isDestroyed?.()
			&& previewSlider.isOpen?.()
			&& BX.SidePanel.Instance.getSlider(sliderId) === previewSlider,
		);
	}

	async #renderPreviewError(container: HTMLElement): Promise<void>
	{
		// the alert is styled by the top window, which pays for these styles only when the preview fails
		await top.BX.Runtime.loadExtension('ui.alerts').catch((error) => console.error(error));

		const alert = new Alert({
			text: Loc.getMessage('SIGN_V2_B2E_REGIONAL_SETTINGS_DOCUMENT_PREVIEW_ERROR'),
			color: AlertColor.DANGER,
			icon: AlertIcon.DANGER,
		});

		// ui.alerts has no attribute option, so the mark is set on the rendered container
		alert.getContainer().dataset.testid = 'sign-b2e-regional-settings-preview-error';
		alert.renderTo(container);
	}

	async save(): void
	{
		if (!this.#vueApp.validate())
		{
			throw new Error('Validation error');
		}
		await useRegionalSettingsStore().save();
	}

	set companyId(id: number): void
	{
		this.#companyId = id;

		const store = useRegionalSettingsStore();
		store.companyId = this.#companyId;
	}

	set isIntegrationEnabled(isEnabled: boolean): void
	{
		const store = useRegionalSettingsStore();
		store.isIntegrationEnabled = isEnabled;
	}

	set isIntegrationVisible(isVisible: boolean): void
	{
		const store = useRegionalSettingsStore();
		store.isIntegrationVisible = isVisible;
	}

	set documentsGroup(documentGroup: Map<string, DocumentDetails>): void
	{
		useRegionalSettingsStore().updateDocumentsGroup(documentGroup);
	}

	reloadDocumentPreview(uid: string): void
	{
		useRegionalSettingsStore().reloadDocumentPreview(uid);
	}

	beginDocumentPreviewReload(uid: string): void
	{
		useRegionalSettingsStore().beginDocumentPreviewReload(uid);
	}

	getSelectedHcmLinkCompanyId(): number | null
	{
		const store = useRegionalSettingsStore();

		return store.hcmLinkCompanyId;
	}

	setLastSavedHcmLinkCompanyId(id: number | null): void
	{
		/* @todo */
		//this.#hcmLinkCompanySelector.setLastSavedId(id);
	}
}
