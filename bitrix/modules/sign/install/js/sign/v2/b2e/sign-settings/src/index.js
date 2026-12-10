import { Event, Loc, Tag, Text, Type } from 'main.core';
import { type BaseEvent, EventEmitter } from 'main.core.events';
import { FeatureStorage } from 'sign.feature-storage';
import {
	DocumentInitiated,
	type DocumentInitiatedType,
	DocumentMode,
	MemberRole,
	type MemberRoleType,
	ProviderCode,
	type ProviderCodeType,
} from 'sign.type';
import {
	type AddGroupDocumentsItem,
	Api,
	type HandOutCompanyContext,
	type LoadedDocumentData,
	type PreviewRequest,
	type PreviewResponse,
	type SetupMember,
} from 'sign.v2.api';
import type { ProviderSelectedEvent, CompanySelectedEvent } from 'sign.v2.b2e.company-selector';
import { DocumentSend } from 'sign.v2.b2e.document-send';
import { DocumentSetup } from 'sign.v2.b2e.document-setup';
import { Parties as CompanyParty, type PartiesData } from 'sign.v2.b2e.parties';
import { RegionalSettings } from 'sign.v2.b2e.regional-settings';
import {
	type CardItem,
	type PreselectedSignerEntity,
	UserParty,
	type UserPartyRecipientSelection,
} from 'sign.v2.b2e.user-party';
import { type DocumentDetails } from 'sign.v2.document-setup';
import { SectionType } from 'sign.v2.editor';
import { SignSettingsItemCounter } from 'sign.v2.helper';
import {
	decorateResultBeforeCompletion,
	preventConcurrentExecution,
	shouldContinueWithUnsupportedB2ePlaceholders,
	isTemplateMode,
	type SignOptions,
	type SignOptionsConfig,
	SignSettings,
} from 'sign.v2.sign-settings';
import { type Analytics } from 'sign.v2.analytics';
import type { Metadata } from 'ui.wizard';
import type { B2EFeatureConfig } from './type';
import { EntityType } from 'sign.type';
import { SignDropdown } from 'sign.v2.b2e.sign-dropdown';

import './style.css';

export type { B2EFeatureConfig };

type PendingBatchDocument = {
	item: AddGroupDocumentsItem,
	fileIds: string[],
	reservationToken: ?number,
	isCurrent: () => boolean,
	loading: boolean,
};

type SetupMembersResponse = {
	members: Array<SetupMember>,
	currentParty: number,
};

type PartiesDetails = {
	entityId: number,
	entityTypeId: number,
	part: number,
	presetId: number,
	role: string,
	uid: string
}

type PartiesPreviewData = {
	representative: PartiesData,
	company: PartiesData,
	validation: Array<PartiesData>,
	employees?: Array<{ entityType: string, entityId: number }>,
};

type RecipientPreparationParty = {
	setHandOutContext: (context: { documentIds: number[] }) => Promise<void>,
	getRecipientSelection: () => UserPartyRecipientSelection | null,
};

type PreviewTransport = {
	preview: (request: PreviewRequest) => Promise<PreviewResponse>,
};

type B2ESignSettingsDependencies = {
	api?: Api,
	userParty?: UserParty,
};

export function isHandOutEnabledForMode(documentMode: string): boolean
{
	return documentMode === DocumentMode.document && FeatureStorage.isHandOutWizardEnabled();
}

export function getHandOutDocumentContext(
	documentsGroup: Map<string, { id: number | string }>,
): { documentIds: number[] }
{
	return {
		documentIds: [...documentsGroup.values()]
			.map(({ id }) => Number(id))
			.filter((id) => Number.isInteger(id) && id > 0),
	};
}

export async function prepareHandOutRecipients(
	userParty: RecipientPreparationParty,
	documentsGroup: Map<string, { id: number | string }>,
	transport: PreviewTransport,
): Promise<{ selection: UserPartyRecipientSelection | null, preview: PreviewResponse | null }>
{
	const documentContext = getHandOutDocumentContext(documentsGroup);
	await userParty.setHandOutContext(documentContext);
	const selection = userParty.getRecipientSelection();
	if (selection?.enabled !== true)
	{
		return { selection, preview: null };
	}

	const preview = await transport.preview({ ...selection, ...documentContext });

	return { selection, preview };
}

type ProcessingSettings = {
	processingMethod: string,
	responsibleEntityType: ?string,
	responsibleEntityId: ?number,
	taskEnabled: boolean,
	taskDeadlineDays: ?number,
};

const createdTemplateUidSliderDataKey = 'signB2eDocumentActivityCreatedTemplateUid';

// requests in flight while the wizard catches up with a batch: kept under the per-host connection limit
const batchDocumentLoadLimit = 5;

function normalizeProcessingSettings(settings: Object): ProcessingSettings
{
	return {
		processingMethod: settings.processingMethod ?? 'sign',
		responsibleEntityType: settings.responsibleEntityType ?? null,
		responsibleEntityId: settings.responsibleEntityId ?? null,
		taskEnabled: settings.taskEnabled === true,
		taskDeadlineDays: settings.taskDeadlineDays ?? null,
	};
}

export class B2ESignSettings extends SignSettings
{
	#companyParty: CompanyParty;
	#regionalSettings: RegionalSettings;
	#userParty: UserParty;
	#api: Api;
	documentSetup: DocumentSetup;
	editedDocument: DocumentDetails | null;
	#maxDocumentCount: boolean;
	#needSkipEditorStep: boolean;
	#previewDocumentDropdown: SignDropdown | null = null;
	#preventPreviewReady: boolean = false;
	#waitingForPreviewAfterReplace: boolean = false;
	#previewDocumentUid: string | null = null;
	#fromRobot: boolean;
	#stageOrderEnabled: boolean = false;
	#placeholderWarningCancelled: boolean = false;
	#preselectedSigners: PreselectedSignerEntity[] = [];
	#groupCreation: Promise<{ groupId: number }> | null = null;
	#pendingBatchDocuments: Map<number, PendingBatchDocument> = new Map();
	#savedProcessingSettings: Map<string, ProcessingSettings> = new Map();

	constructor(
		containerId: string,
		signOptions: SignOptions,
		dependencies: B2ESignSettingsDependencies = {},
	)
	{
		super(containerId, signOptions, {
			next: {
				className: 'ui-btn-success',
			},
			complete: { className: 'ui-btn-success' },
			swapButtons: true,
		});
		const {
			b2eFeatureConfig,
			blankSelectorConfig,
			documentSendConfig,
			userPartyConfig,
		} = this.#prepareConfig(signOptions);
		this.#fromRobot = Boolean(signOptions.fromRobot);
		this.#stageOrderEnabled = b2eFeatureConfig.stageOrderEnabled === true;

		this.documentSetup = new DocumentSetup(
			blankSelectorConfig,
			() => this.groupId ?? 0,
			(isCurrent) => this.#ensureDocumentsGroupId(isCurrent),
		);
		this.documentSend = new DocumentSend(documentSendConfig);
		this.#companyParty = new CompanyParty({
			...blankSelectorConfig,
			documentInitiatedType: signOptions.initiatedByType,
			documentMode: signOptions.documentMode,
		}, b2eFeatureConfig.hcmLinkAvailable);
		this.#companyParty.setProcessingMethods(b2eFeatureConfig.representativeProcessingMethods ?? []);
		this.#regionalSettings = new RegionalSettings({
			templateMode: this.isTemplateMode(),
			regionDocumentTypes: blankSelectorConfig.regionDocumentTypes,
		});

		this.#regionalSettings.isIntegrationVisible = !(this.isTemplateMode()
			&& signOptions.initiatedByType === DocumentInitiated.employee);

		this.#api = dependencies.api ?? new Api();
		this.#maxDocumentCount = signOptions.b2eDocumentLimitCount;

		this.#userParty = dependencies.userParty ?? new UserParty({
			mode: 'edit',
			...userPartyConfig,
			handOutEnabled: isHandOutEnabledForMode(signOptions.documentMode),
		});

		if (!this.isEditMode() && !this.isTemplateMode())
		{
			this.#preselectedSigners = this.#getPreselectedSigners(
				signOptions.signersListId ?? 0,
			);
		}

		this.subscribeOnEvents();
		this.#needSkipEditorStep = documentSendConfig.needSkipEditorStep;

		this.editor.setIsB2eDocumentSectionDisabled(!this.documentSetup.isRuRegion());
		this.editor.setSectionVisibilityByType(SectionType.HcmLinkIntegration, false);

		this.#companyParty.subscribe('onCompanySelect', (event: CompanySelectedEvent) => {
			this.documentSend.setProvider(event.data.provider);
			this.#regionalSettings.isIntegrationEnabled = this.#isIntegrationEnabled(event.data?.provider?.code);
		});
		this.#companyParty.subscribe('onProviderSelect', (event: ProviderSelectedEvent) => {
			this.documentSend.setProvider(event.data.provider);
			this.#regionalSettings.isIntegrationEnabled = this.#isIntegrationEnabled(event.data?.provider?.code);
		});
		this.#createPreviewDocumentDropdown();
	}

	#getPreselectedSigners(signersListId: number): PreselectedSignerEntity[]
	{
		if (signersListId <= 0)
		{
			return [];
		}

		return [{ entityType: EntityType.SIGNERS_LIST, entityId: String(signersListId) }];
	}

	#prepareConfig(signOptions: SignOptions): SignOptionsConfig
	{
		const {
			config,
			documentMode,
			fromRobot,
			fromTemplateFolder,
			b2eDocumentLimitCount,
			templateFolderId,
			isOpenedAsFolder,
			initiatedByType,
			type,
		} = signOptions;

		const { blankSelectorConfig, documentSendConfig } = config;
		blankSelectorConfig.documentMode = documentMode;
		blankSelectorConfig.isOpenedFromRobot = fromRobot;
		blankSelectorConfig.b2eDocumentLimitCount = b2eDocumentLimitCount;
		blankSelectorConfig.isOpenedFromTemplateFolder = fromTemplateFolder;
		blankSelectorConfig.templateFolderId = templateFolderId;
		blankSelectorConfig.isOpenedAsFolder = isOpenedAsFolder;
		blankSelectorConfig.initiatedByType = initiatedByType;
		blankSelectorConfig.type = type;
		blankSelectorConfig.batchUploadEnabled = FeatureStorage.isMultiDocumentLoadingEnabled()
			&& FeatureStorage.isGroupSendingEnabled()
			&& !isTemplateMode(documentMode)
		;

		documentSendConfig.documentMode = documentMode;
		documentSendConfig.initiatedByType = initiatedByType;
		documentSendConfig.isOpenedFromRobot = fromRobot;
		documentSendConfig.templateFolderId = templateFolderId;

		return config;
	}

	subscribeOnEvents(): void
	{
		super.subscribeOnEvents();
		this.#subscribeOnDocumentUploadEvents();
		this.#subscribeOnDocumentWorkflowEvents();
		this.#subscribeOnEditorEvents();
	}

	#subscribeOnDocumentUploadEvents(): void
	{
		this.documentSend.subscribe('changeTitle', ({ data }) => {
			const title = data?.title;
			if (!title)
			{
				return;
			}

			const uid = data?.uid;
			if (!uid)
			{
				return;
			}

			const encodedTitle = Text.encode(title);

			this.documentSetup.setDocumentTitle(encodedTitle);

			if (this.documentsGroup.has(uid) === false)
			{
				return;
			}

			const documentDetails = this.documentsGroup.get(uid);
			documentDetails.title = encodedTitle;
			this.documentsGroup.set(uid, documentDetails);

			this.documentSetup.updateDocumentBlock(documentDetails.id, title);
			this.#updateRegionalSettingsDocumentsGroup();

			if (!this.isGroupDocuments())
			{
				return;
			}

			this.addInDocumentsGroupUids(documentDetails.uid);
			const selectedItemUid = this.#previewDocumentDropdown.getSelectedId();
			this.#setPreviewDocumentDropdownItems();
			if (!selectedItemUid)
			{
				return;
			}

			this.#previewDocumentDropdown.setItemSelected(selectedItemUid);
		});
		this.documentSend.subscribe('memberRemovedFromSigning', (event: BaseEvent) => {
			void this.#onMemberRemovedFromSigning(Number(event.getData()?.userId));
		});
		this.documentSend.subscribe('disableBack', () => {
			this.wizard.toggleBtnActiveState('back', true);
		});
		this.documentSend.subscribe('enableBack', () => {
			this.wizard.toggleBtnActiveState('back', false);
		});
		this.documentSetup.subscribe('addDocument', async () => {
			try
			{
				await this.setDocumentsGroup();
			}
			finally
			{
				this.documentSetup.emit('addDocumentCompleted');
			}
		});
		this.documentSetup.subscribe('batchDocumentsAdded', (event) => {
			void this.#onBatchDocumentsAdded(event);
		});
		this.documentSetup.subscribe('batchDocumentRetryRequested', (event) => {
			const pending = this.#pendingBatchDocuments.get(event.getData().documentId);
			if (pending && !pending.loading && pending.isCurrent())
			{
				void this.#applyBatchDocuments([pending]);
			}
		});
		this.documentSetup.subscribe('batchUploadDestroyed', () => {
			const abandoned = [...this.#pendingBatchDocuments.values()];
			this.#pendingBatchDocuments.clear();
			void this.#discardBatchDocuments(abandoned);
			this.#enableNextWhenPreviewReady();
		});
		this.documentSetup.subscribe('batchAddMoreRequested', () => {
			// synchronous chain from the popup button click: the file dialog needs the user gesture
			this.documentSetup.blankSelector.browseBatchFiles();
		});
	}

	#subscribeOnDocumentWorkflowEvents(): void
	{
		this.documentSetup.subscribe('changeDocumentTitle', this.#onChangeDocumentTitle.bind(this));
		this.documentSetup.subscribe('deleteDocument', ({ data }) => {
			this.#deleteDocument(data);
		});
		this.documentSetup.subscribe('editDocument', ({ data }) => {
			this.#editDocumentData(data.uid);
		});
		this.documentSetup.subscribe('replaceDocumentStart', this.#onReplaceDocumentStart.bind(this));
		this.documentSetup.subscribe('replaceDocumentFinish', this.#onReplaceDocumentFinish.bind(this));
		this.documentSetup.subscribe('replaceDocument', this.#onReplaceDocument.bind(this));
		this.documentSetup.subscribe('replaceDocumentApplied', ({ data }) => {
			const documentData = this.documentsGroup.get(data.documentData.uid);
			if (documentData)
			{
				documentData.previewUrl = null;
				documentData.urls = null;
			}
			this.hasPreviewUrls = false;
			this.resetPreview();
			this.disablePreviewReady();
		});
		this.documentSend.subscribe('enableComplete', () => {
			this.wizard.toggleBtnActiveState('complete', false);
		});
		this.documentSend.subscribe('disableComplete', () => {
			this.wizard.toggleBtnActiveState('complete', true);
		});
		this.documentSend.subscribe('compositionChanged', () => {
			void this.#returnToEmployeesAfterCompositionChange();
		});
		this.documentSetup.subscribe('documentsLimitExceeded', () => {
			this.documentSetup.setAvailabilityDocumentSection(false);
		});
		this.documentSetup.subscribe('documentsLimitNotExceeded', () => {
			this.documentSetup.setAvailabilityDocumentSection(true);
		});
		this.documentSetup.subscribe('clearFiles', this.#onDocumentSetupClearFiles.bind(this));
		this.documentSend.subscribe(
			this.documentSend.events.onTemplateComplete,
			(event: BaseEvent<{ templateId: number, templateUid: string }>) => {
				const { templateId, templateUid } = event.getData();
				if (this.#fromRobot && Type.isStringFilled(templateUid))
				{
					BX.SidePanel.Instance
						.getSliderByWindow(window)
						?.getData()
						.set(createdTemplateUidSliderDataKey, templateUid)
					;
				}

				if (this.isTemplateMode() && !this.isEditMode())
				{
					this.getAnalytics().send({
						event: 'turn_on_off_template',
						type: 'auto',
						c_element: 'on',
						p5: `templateId_${templateId}`,
					});
					this.getAnalytics().send({
						event: 'click_save_template',
						c_element: 'create_button',
						p5: `templateId_${templateId}`,
						status: 'success',
					});
				}
			},
		);
		this.editor.subscribe('save', ({ data }) => {
			const uid = data.uid;

			if (this.documentsGroup.has(uid) === false)
			{
				return;
			}

			this.#previewDocumentDropdown.selectItem(uid);
		});
	}

	#subscribeOnEditorEvents(): void
	{
		const showBlockEditorHandler = async ({ data }) => {
			const { uid } = data;
			if (!uid || !this.documentsGroup.has(uid))
			{
				return;
			}

			const documentData = this.documentsGroup.get(uid);

			this.documentSetup.ready = false;
			this.#preventPreviewReady = true;
			this.disablePreviewReady();
			try
			{
				if (this.isGroupDocuments())
				{
					if (!documentData.urls)
					{
						await this.getPagesUrls(documentData, true);
					}

					this.editor.setUrls([], 0);
					this.editor.setUrls(documentData.urls, documentData.urls.length);
					await this.editor.waitForPagesUrls();
				}
				else if (this.pagesLoadingPromise)
				{
					await this.pagesLoadingPromise;
				}
			}
			finally
			{
				this.#preventPreviewReady = false;
				this.documentSetup.ready = true;
				this.enablePreviewReady();
			}

			this.editor.documentData = documentData;
			const editorPromise = this.editor.show();
			await this.editor.renderDocument();
			await editorPromise;
		};

		const showPlaceholderEditorHandler = async ({ data }) => {
			const { uid, editButton, closePreview } = data;
			if (!uid || !this.documentsGroup.has(uid))
			{
				editButton?.setWaiting(false);

				return;
			}

			const documentData = this.documentsGroup.get(uid);
			await this.documentSetup.openOnlineEditor(documentData, { editButton, closePreview });
		};
		this.documentSetup.subscribe('editorLock', () => {
			this.wizard.toggleBtnActiveState('back', true);
			this.wizard.toggleBtnActiveState('next', true);
			this.wizard.toggleBtnActiveState('complete', true);
		});
		this.documentSetup.subscribe('editorUnlock', () => {
			const pending = this.documentSetup.isEditorFlowPending;
			this.wizard.toggleBtnActiveState('back', false);
			this.wizard.toggleBtnActiveState('next', pending);
			this.wizard.toggleBtnActiveState('complete', pending);
			if (!pending && this.hasPreviewUrls)
			{
				this.enablePreviewReady();
			}
		});
		this.documentSetup.subscribe('showBlockEditor', showBlockEditorHandler);
		this.documentSend.subscribe('showPlaceholderEditor', showPlaceholderEditorHandler);
		this.#regionalSettings.subscribe(
			this.#regionalSettings.events.onEditDocument,
			showPlaceholderEditorHandler,
		);
	}

	#onReplaceDocument(event: BaseEvent): void
	{
		const data = event.getData();
		data.previewPromise = this.#refreshReplacedDocument(data.documentData);
	}

	async #refreshReplacedDocument(documentData: DocumentDetails): Promise<void>
	{
		if (!documentData)
		{
			return;
		}

		if (this.documentsGroup.has(documentData.uid))
		{
			this.documentsGroup.set(documentData.uid, documentData);
		}
		await this.#syncHandOutContext();

		if (this.editedDocument?.uid === documentData.uid)
		{
			this.editedDocument = documentData;
		}

		this.documentSend.setDocumentsBlock(this.documentsGroup);
		this.#regionalSettings.beginDocumentPreviewReload(documentData.uid);
		this.#updateRegionalSettingsDocumentsGroup();

		if (this.isGroupDocuments())
		{
			this.#previewDocumentDropdown.setItemSelected(documentData.uid);
		}

		this.#waitingForPreviewAfterReplace = true;
		try
		{
			// The replaced document keeps the same uid, so prepared pages may still belong to the previous file.
			await this.renderPages(documentData, false, false);
			await this.pagesLoadingPromise;
		}
		finally
		{
			this.#waitingForPreviewAfterReplace = false;
			// Mini-preview is store-backed and races with page generation: reload only after pages settle.
			this.#regionalSettings.reloadDocumentPreview(documentData.uid);
		}
	}

	#blockNextWhilePreviewLoading(): void
	{
		if (!this.#waitingForPreviewAfterReplace || !this.pagesLoadingPromise)
		{
			return;
		}

		this.wizard.toggleBtnActiveState('next', true);
		const pagesLoadingPromise = this.pagesLoadingPromise;
		pagesLoadingPromise.finally(() => {
			if (pagesLoadingPromise === this.pagesLoadingPromise && !this.documentSetup.isEditorFlowPending)
			{
				this.wizard.toggleBtnActiveState('next', false);
			}
		}).catch(() => {});
	}

	#enableNextWhenPreviewReady(): void
	{
		if (this.documentSetup.isEditorFlowPending || this.#pendingBatchDocuments.size > 0)
		{
			this.wizard.toggleBtnActiveState('next', true);

			return;
		}

		if (!this.pagesLoadingPromise)
		{
			this.wizard.toggleBtnActiveState('next', false);

			return;
		}

		this.wizard.toggleBtnActiveState('next', true);
		const pagesLoadingPromise = this.pagesLoadingPromise;
		// a refusal of the pages must return the button to work too, so the unblocking hangs on
		// finally; the catch only keeps that refusal from surfacing as unhandled
		pagesLoadingPromise.finally(() => {
			if (pagesLoadingPromise === this.pagesLoadingPromise
				&& !this.documentSetup.isEditorFlowPending && this.#pendingBatchDocuments.size === 0)
			{
				this.wizard.toggleBtnActiveState('next', false);
			}
		}).catch(() => {});
	}

	#onReplaceDocumentStart(): void
	{
		this.wizard.toggleBtnActiveState('next', true);
	}

	#onReplaceDocumentFinish(event: BaseEvent<{ isSuccess: boolean }>): void
	{
		const data = event?.getData?.() ?? event?.data ?? {};
		if (data.isSuccess === true)
		{
			this.enablePreviewReady();
			this.#enableNextWhenPreviewReady();

			return;
		}

		this.wizard.toggleBtnActiveState('next', data.stateUnavailable === true);
	}

	#onDocumentSetupClearFiles(): void
	{
		if (this.documentSetup.isEditorFlowPending)
		{
			return;
		}

		if (this.documentsGroup.size > 0 && this.#pendingBatchDocuments.size === 0)
		{
			this.wizard.toggleBtnActiveState('next', false);
		}
	}

	#onChangeDocumentTitle(event: BaseEvent<{ uid: string, title: string, blankTitle?: string }>): void
	{
		const data = event?.getData?.() ?? event?.data ?? {};
		const title = data?.title;
		if (!title)
		{
			return;
		}

		const uid = data?.uid;
		if (!uid)
		{
			return;
		}

		if (!this.documentsGroup.has(uid))
		{
			return;
		}

		const documentDetails = this.documentsGroup.get(uid);
		documentDetails.title = Text.encode(title);
		this.documentsGroup.set(uid, documentDetails);

		this.#updateRegionalSettingsDocumentsGroup();

		if (!this.isGroupDocuments())
		{
			return;
		}

		const selectedItemUid = this.#previewDocumentDropdown.getSelectedId();
		this.#setPreviewDocumentDropdownItems();
		if (!selectedItemUid)
		{
			return;
		}

		this.#previewDocumentDropdown.setItemSelected(selectedItemUid);
	}

	async #editDocumentData(uid: string): Promise<void>
	{
		if (this.documentsGroup.has(uid) === false)
		{
			return;
		}

		if (!this.documentSetup.editMode)
		{
			this.#disableDocumentSectionIfLimitReached();
			this.#resetDocument();

			return;
		}

		if (this.editedDocument && this.isGroupDocuments())
		{
			this.#setPreviewDocumentDropdownItems();
		}

		this.editedDocument = this.documentsGroup.get(uid);
		this.documentSetup.setAvailabilityDocumentSection(true);
		this.#scrollToDown();
		this.documentSetup.setDocumentTitle(this.editedDocument.title);

		if (this.isGroupDocuments() === false)
		{
			return;
		}

		await this.renderPages(this.editedDocument, true, false);
		this.#previewDocumentDropdown.setItemSelected(uid);
	}

	enablePreviewReady(): void
	{
		if (this.#preventPreviewReady || this.documentSetup.isEditorFlowPending)
		{
			return;
		}

		super.enablePreviewReady();
	}

	async renderPages(
		documentData: DocumentDetails,
		preparedPages: boolean = false,
		isSelectBlank: boolean = true,
	): Promise<void>
	{
		// Reset until the new pages finish loading, otherwise #processSetupData() re-enables "next"
		// on the stale flag and the user can advance past a still-loading document.
		this.hasPreviewUrls = false;
		if (this.#previewDocumentUid !== null)
		{
			this.documentSetup.invalidateDocumentPages(this.#previewDocumentUid);
		}
		this.#previewDocumentUid = documentData.uid;
		this.documentSetup.invalidateDocumentPages(documentData.uid);
		await super.renderPages(documentData, preparedPages, isSelectBlank);
	}

	getLayoutTemplate(header: HTMLElement, wizard: HTMLElement, preview: HTMLElement): HTMLElement
	{
		const previewDocumentDropdown = this.#previewDocumentDropdown.getLayout();
		this.#togglePreviewDocumentDropdown();

		return Tag.render`
			<div class="sign-settings__scope sign-settings --b2e">
				<div class="sign-settings__sidebar">
					${header}
					${wizard}
				</div>
				<div class="sing-settings-preview-block">
					${previewDocumentDropdown}
					${preview}
				</div>
			</div>
		`;
	}

	#createPreviewDocumentDropdown(): void
	{
		this.#previewDocumentDropdown = new SignDropdown({
			tabs: [{ id: 'sign-preview-document-dropdown', title: ' ' }],
			entities: [],
			className: 'sign-preview-document-dropdown',
			withCaption: true,
			isEnableSearch: false,
			width: 444,
		});

		this.#togglePreviewDocumentDropdown();

		this.#previewDocumentDropdown.subscribe(
			'onSelect',
			(item: BaseEvent) => {
				const uidFromEvent = item.data?.item?.id;

				if (uidFromEvent === null)
				{
					return;
				}

				if (this.documentsGroup.has(uidFromEvent) === false)
				{
					return;
				}
				const documentDetails = this.documentsGroup.get(uidFromEvent);
				this.#resetDocument();
				this.documentSetup.setDocumentTitle(documentDetails.title);

				this.renderPages(documentDetails, true, false);
			},
		);
	}

	#setPreviewDocumentDropdownItems(): void
	{
		const selectedUid = this.documentSetup?.setupData?.uid;

		if (selectedUid === null)
		{
			return;
		}

		this.#previewDocumentDropdown.removeItems();
		this.documentsGroupUids.forEach((uid) => {
			if (this.documentsGroup.has(uid) === false)
			{
				return;
			}

			const documentDetails = this.documentsGroup.get(uid);
			this.#previewDocumentDropdown.addItem({
				id: documentDetails.uid,
				title: documentDetails.title,
				entityId: 'b2e-document-detail',
				tabs: 'sign-preview-document-dropdown',
				deselectable: false,
			});
		});

		this.#previewDocumentDropdown.setItemSelected(selectedUid);
	}

	async setDocumentsGroup(): Promise<void>
	{
		if (this.documentSetup.blankIsNotSelected || !this.documentSetup.validate())
		{
			return;
		}

		this.wizard.toggleBtnActiveState('next', true);
		try
		{
			const documentData = await this.setupDocument();
			this.documentsGroup.set(documentData.uid, documentData);
			this.addInDocumentsGroupUids(documentData.uid);

			this.documentSetup.blankSelector.disableSelectedBlank(documentData.blankId);

			await this.#attachGroupToDocument(documentData);

			if (this.editedDocument)
			{
				let uid = documentData.uid;
				if (
					(this.documentSetup.blankIsNotSelected || documentData.blankId === this.editedDocument.blankId)
					&& !this.documentSetup.isFileAdded
				)
				{
					uid = this.editedDocument.uid;
				}
				await this.#handleEditedDocument(documentData).then(() => {
					this.#previewDocumentDropdown.selectItem(uid);
				}).catch(() => {});
			}
			else
			{
				this.documentSetup.renderDocumentBlock(documentData);
				if (this.isGroupDocuments())
				{
					this.#setPreviewDocumentDropdownItems();
				}

				this.#togglePreviewDocumentDropdown();
			}

			this.documentSetup.blankSelector.clearFiles({ removeFromServer: false });
		}
		catch
		{
			this.documentSetup.cancelEditorFlow();
		}

		this.#scrollToTop();
		this.documentSetup.documentCounters?.update(this.documentsGroup.size);
		await this.#syncHandOutContext();
		this.#resetDocument();
		this.#enableNextWhenPreviewReady();
	}

	addInDocumentsGroupUids(uid: string): void
	{
		if (!this.documentsGroupUids.includes(uid))
		{
			this.documentsGroupUids.push(uid);
		}
	}

	async #handleEditedDocument(documentData): Promise<void>
	{
		if (
			(this.documentSetup.blankIsNotSelected || documentData.blankId === this.editedDocument.blankId)
			&& !this.documentSetup.isFileAdded
		)
		{
			await this.#saveUpdatedDocumentData(this.editedDocument.uid);
			if (this.isGroupDocuments())
			{
				await this.#setPreviewDocumentDropdownItems();
			}

			return;
		}

		this.deleteFromDocumentsGroupUids(documentData.uid);
		this.replaceInDocumentsGroupUids(this.editedDocument.uid, documentData.uid);
		this.documentSetup.replaceDocumentBlock(this.editedDocument, documentData);
		await this.#deleteDocument(this.editedDocument);
		await this.#attachGroupToDocument(documentData);

		this.editor.setUrls([]);
	}

	replaceInDocumentsGroupUids(oldUid: string, newUid: string): void
	{
		const index = this.documentsGroupUids.indexOf(oldUid);
		if (index !== -1)
		{
			this.documentsGroupUids.splice(index, 1, newUid);
		}
	}

	deleteFromDocumentsGroupUids(uid: string)
	{
		const index = this.documentsGroupUids.indexOf(uid);

		if (index === -1)
		{
			return;
		}

		this.documentsGroupUids.splice(index, 1);
	}

	#removeDocumentElement(documentId): void
	{
		const deletedElement = this.documentSetup.layout.querySelector(`[data-id="document-id-${documentId}"]`);
		deletedElement?.remove();
	}

	async #ensureDocumentsGroupId(isCurrent: () => boolean = () => true): Promise<number>
	{
		if (this.groupId > 0)
		{
			return this.groupId;
		}

		this.#groupCreation ??= this.#api.createDocumentsGroup().finally(() => {
			this.#groupCreation = null;
		});
		const { groupId } = await this.#groupCreation;
		if (isCurrent())
		{
			this.groupId = groupId;
		}

		return groupId;
	}

	async #attachGroupToDocument(documentData): Promise<void>
	{
		if (this.isTemplateMode())
		{
			return;
		}

		await this.#ensureDocumentsGroupId();

		try
		{
			const targetDocument = this.documentsGroup.get(documentData.uid);

			if (targetDocument && !targetDocument.groupId)
			{
				await this.#api.attachGroupToDocument(documentData.uid, this.groupId);
				targetDocument.groupId = this.groupId;
			}
		}
		catch (error)
		{
			console.error(error);
		}
	}

	async #saveUpdatedDocumentData(uid: string): Promise<void>
	{
		const updatedDocumentData = await this.documentSetup.updateDocumentData(this.editedDocument);
		this.documentSetup.updateDocumentBlock(this.editedDocument.id);

		if (uid)
		{
			this.documentsGroup.set(this.editedDocument.uid, updatedDocumentData);
			this.addInDocumentsGroupUids(this.editedDocument.uid);
			this.documentSend.setDocumentsBlock(this.documentsGroup);
			this.#updateRegionalSettingsDocumentsGroup();
			await this.#syncHandOutContext();
		}
	}

	#hasDocumentPlaceholders(documentDetails: DocumentDetails): boolean
	{
		if (Type.isBoolean(documentDetails.hasPlaceholders))
		{
			return documentDetails.hasPlaceholders;
		}

		// the flag is not stored on every document, so the blank it is built from answers instead
		const { blankId } = documentDetails;
		if (!Type.isNumber(blankId))
		{
			return false;
		}

		return this.documentSetup.blankSelector.getBlank(blankId)?.getLayout().dataset.hasPlaceholders === 'true';
	}

	#updateRegionalSettingsDocumentsGroup(): void
	{
		const documentsGroup = new Map();
		for (const [uid, documentDetails] of this.documentsGroup)
		{
			documentsGroup.set(uid, {
				...documentDetails,
				hasPlaceholders: this.#hasDocumentPlaceholders(documentDetails),
			});
		}

		this.#regionalSettings.documentsGroup = documentsGroup;
	}

	#togglePreviewDocumentDropdown(): void
	{
		if (this.isGroupDocuments())
		{
			this.#previewDocumentDropdown.show();

			return;
		}

		this.#previewDocumentDropdown.hide();
	}

	async #deleteDocument(data: { blankId: number, deletedButton: HTMLElement, id: number, uid: string }): Promise<void>
	{
		const { id, uid, blankId, deleteButton } = data;
		this.documentSetup.ready = false;

		if (this.documentsGroup.has(uid) === false)
		{
			return;
		}

		try
		{
			await this.#api.removeDocument(uid);
			this.documentSetup.ready = true;

			if (this.isFirstDocumentSelected(uid))
			{
				this.resetPreview();
				this.hasPreviewUrls = false;
			}
			this.#removeDocumentElement(id);
			this.documentSend.deleteDocument(uid);
			this.documentsGroup.delete(uid);
			await this.#syncHandOutContext();
			this.deleteFromDocumentsGroupUids(uid);
			this.documentSetup.blankSelector.enableSelectedBlank(blankId);
			this.documentSetup.deleteDocumentFromList(blankId);
			this.documentSetup.documentCounters?.update(this.documentsGroup.size);

			if (this.documentsGroup.size === 0)
			{
				this.wizard.toggleBtnActiveState('next', true);
			}
			else
			{
				this.documentSetup.setupData = this.getFirstDocumentDataFromGroup();
			}

			if (this.documentsGroup.size === 0)
			{
				return;
			}

			const lastDocumentDetails = [...this.documentsGroup.values()].pop();
			await this.renderPages(lastDocumentDetails, false, false);

			if (this.isGroupDocuments())
			{
				this.#setPreviewDocumentDropdownItems();
			}

			this.#togglePreviewDocumentDropdown();

			this.#resetDocument();
		}
		catch
		{
			this.documentSetup.toggleDeleteBtnLoadingState(deleteButton);
			this.documentSetup.ready = true;
		}
	}

	async #setupParties(): Promise<Array<PartiesDetails>>
	{
		const { representative } = this.#companyParty.getParties();
		const { members, signerParty } = this.#makeSetupMembers();

		const documentUids = [...this.documentsGroup.keys()];
		for (const documentUid of documentUids)
		{
			// eslint-disable-next-line no-await-in-loop
			await this.#api.setupB2eParties(
				documentUid,
				representative.entityId,
				members,
				this.#userParty.isRejectExcludedEnabled(),
			);
		}
		const uid = this.#documentUid;
		const membersData = await this.#api.loadMembers(uid);
		if (!Type.isArrayFilled(membersData))
		{
			throw new Error('Members are empty');
		}

		const syncMemberPromises = documentUids.map((uid) => this.#syncMembersWithDepartments(uid, signerParty));
		await Promise.all(syncMemberPromises);

		return membersData.map((memberData) => {
			return {
				presetId: memberData?.presetId,
				part: memberData?.party,
				uid: memberData?.uid,
				entityTypeId: memberData?.entityTypeId ?? null,
				entityId: memberData?.entityId ?? null,
				role: memberData?.role ?? null,
			};
		});
	}

	/**
	 * Stored before the members of the template are set up: the server builds them by the method.
	 */
	async #saveProcessingSettings(): Promise<void>
	{
		if (!this.isTemplateMode())
		{
			return;
		}

		const { processingMethod, responsible } = this.#companyParty.getParties();
		const settings = normalizeProcessingSettings({
			processingMethod,
			responsibleEntityType: responsible.entityType,
			responsibleEntityId: responsible.entityId,
			taskEnabled: responsible.taskEnabled,
			taskDeadlineDays: responsible.taskDeadlineDays,
		});

		const changedUids = [...this.documentsGroup.keys()].filter((uid: string): boolean => {
			const storedSettings = this.#getStoredProcessingSettings(uid);

			return Object.keys(settings).some((key: string): boolean => settings[key] !== storedSettings[key]);
		});

		await Promise.all(
			changedUids.map((uid: string) => this.#api.modifyProcessingSettings(uid, settings)),
		);
		changedUids.forEach((uid: string) => this.#savedProcessingSettings.set(uid, settings));
	}

	#getStoredProcessingSettings(uid: string): ProcessingSettings
	{
		return this.#savedProcessingSettings.get(uid)
			?? normalizeProcessingSettings(this.documentsGroup.get(uid) ?? {})
		;
	}

	#isTemplateModeForCompany(): boolean
	{
		const isInitiatedByCompany = this.documentSetup.setupData.initiatedByType === DocumentInitiated.company;

		return isTemplateMode(this.documentMode) && isInitiatedByCompany;
	}

	async #syncMembersWithDepartments(uid: string, signerParty: number): Promise<void>
	{
		let syncFinished = false;
		while (!syncFinished)
		{
			// eslint-disable-next-line no-await-in-loop
			const response = await this.#api.syncB2eMembersWithDepartments(
				uid,
				signerParty,
				this.#userParty.isRejectExcludedEnabled(),
			);
			syncFinished = response.syncFinished;
			// eslint-disable-next-line no-await-in-loop
			await this.#sleep(1000);
		}
	}

	#sleep(ms: Number): Promise
	{
		return new Promise((resolve) => {
			setTimeout(resolve, ms);
		});
	}

	get #documentUid(): string
	{
		return this.documentSetup.setupData.uid;
	}

	get #isDocumentInitiatedByEmployee(): DocumentInitiatedType
	{
		return this.documentSetup.setupData.initiatedByType === DocumentInitiated.employee;
	}

	#getAssignee(currentParty: number, companyId: number): SetupMember
	{
		const { representative } = this.#companyParty.getParties();

		let type = EntityType.COMPANY;
		if (representative.entityType !== EntityType.USER)
		{
			type = representative.entityType;
		}

		return {
			entityType: type,
			entityId: companyId,
			party: currentParty,
			role: MemberRole.assignee,
			signingMethod: representative.signingMethod,
		};
	}

	#getSigner(currentParty: number, entity: CardItem): SetupMember
	{
		return {
			entityType: entity.entityType,
			entityId: entity.entityId,
			party: currentParty,
			role: MemberRole.signer,
		};
	}

	#makeSetupMembers(): SetupMembersResponse
	{
		const { company, validation } = this.#companyParty.getParties();

		const userPartyEntities = this.#userParty.getEntities();

		let currentParty = this.#isDocumentInitiatedByEmployee ? 2 : 1;

		const members = validation.map((item): SetupMember => {
			const result = { ...item, party: currentParty };
			currentParty++;

			return result;
		});

		members.push(this.#getAssignee(currentParty, company.entityId));

		let signerParty = currentParty;
		if (this.isDocumentMode())
		{
			signerParty = this.#isDocumentInitiatedByEmployee ? 1 : currentParty + 1;
			const signers = userPartyEntities.map((entity) => this.#getSigner(signerParty, entity));
			members.push(...signers);
		}

		return { members, signerParty };
	}

	#getHandOutCompanyContext(): HandOutCompanyContext
	{
		const { company, representative } = this.#companyParty.getParties();
		const { members } = this.#makeSetupMembers();
		const assignee = members.find((member) => member.role === MemberRole.assignee);
		if (!Number.isInteger(company?.entityId) || company.entityId <= 0
			|| !Number.isInteger(representative?.entityId) || representative.entityId <= 0
			|| ![EntityType.USER, EntityType.STRUCTURE_NODE_ROLE].includes(representative.entityType)
			|| !Number.isInteger(assignee?.party) || assignee.party <= 0)
		{
			throw new Error('Invalid hand-out company context');
		}

		return {
			companyId: company.entityId,
			representativeId: representative.entityId,
			representativeType: representative.entityType,
			party: assignee.party,
		};
	}

	#parseMembers(loadedMembers: SetupMember[]): { [MemberRoleType]: number[]; }
	{
		return loadedMembers.reduce((acc, member) => {
			const { entityType, entityId } = member;
			if (entityType !== EntityType.USER && entityType !== EntityType.STRUCTURE_NODE_ROLE)
			{
				return acc;
			}

			const role = `${member.role}s`;

			return {
				...acc,
				[role]: [
					...acc[role] ?? [],
					entityId,
				],
			};
		}, {});
	}

	async applyDocumentData(uid: string): Promise<boolean>
	{
		const setupData = await this.setupDocument(uid, true);
		if (!setupData)
		{
			return false;
		}

		if (setupData.groupId)
		{
			const documentsGroupData = await this.#api.getDocumentListInGroup(setupData.groupId);
			const documents = documentsGroupData.length > 0 ? documentsGroupData : [setupData];
			const iterator = documents[Symbol.iterator]();
			const applyNextDocument = async (): Promise<void> => {
				const next = iterator.next();
				if (next.done)
				{
					return undefined;
				}

				const item = next.value;
				this.addInDocumentsGroupUids(item.uid);

				const blocks = await this.#api.loadBlocksByDocument(item.uid);
				const updatedItem = { ...item, blocks };
				this.documentsGroup.set(item.uid, updatedItem);
				this.documentSetup.renderDocumentBlock(updatedItem);
				this.documentSetup.blankSelector.disableSelectedBlank(updatedItem.blankId);

				return applyNextDocument();
			};
			await applyNextDocument();
			this.groupId = setupData.groupId;
			this.documentSetup.documentCounters?.update(this.documentsGroup.size);
			this.#resetDocument();
		}
		else
		{
			this.documentsGroup.set(setupData.uid, setupData);
			this.addInDocumentsGroupUids(setupData.uid);
			if (this.isTemplateMode())
			{
				this.documentSetup.renderDocumentBlock(setupData);
			}
		}

		const firstDocument = this.getFirstDocumentDataFromGroup();
		const {
			entityId,
			representativeId,
			companyUid,
			companyEntityId,
			hcmLinkCompanyId,
			processingMethod,
			responsibleEntityType,
			responsibleEntityId,
			taskEnabled,
			taskDeadlineDays,
		} = firstDocument;
		this.documentSend.documentData = this.documentsGroup;
		this.documentSend.restoreSavedLanguage();

		this.#disableDocumentSectionIfLimitReached();

		if (this.isSingleDocument())
		{
			this.editor.documentData = firstDocument;
		}

		const members = await this.#api.loadMembers(uid);

		this.documentSend.hydrateReminderTypesFromMembers(members);

		if (representativeId)
		{
			const memberEntityType = this.#getMemberEntityTypeByRole(members, MemberRole.assignee);
			const assignee = members.find(
				(member: SetupMember): boolean => member.role === MemberRole.assignee,
			);
			this.#companyParty.loadRepresentative(
				representativeId,
				memberEntityType,
				assignee?.signingMethod,
			);
		}

		this.#companyParty.loadProcessingSettings({
			processingMethod,
			responsibleEntityType,
			responsibleEntityId,
			taskEnabled,
			taskDeadlineDays,
		});

		const parsedMembers = this.#parseMembers(members);
		const { signers = [], assignees = [] } = parsedMembers;

		this.#companyParty.setEntityId(entityId);
		if (companyUid)
		{
			this.#regionalSettings.setLastSavedHcmLinkCompanyId(hcmLinkCompanyId);
			this.#companyParty.loadCompany(
				companyUid,
				// workaround (assignee member) for old drafts/templates
				companyEntityId ?? assignees[0] ?? null,
			);
		}

		await this.#userParty.load(signers);
		await this.#syncHandOutContext();

		this.#companyParty.loadValidator(members);

		return true;
	}

	#getMemberEntityTypeByRole(members: SetupMember[], role: MemberRole): string
	{
		const member: SetupMember = members.find(
			(setupMemberItem: SetupMember) => setupMemberItem.role === role,
		);

		return member?.entityType === EntityType.STRUCTURE_NODE_ROLE ? EntityType.STRUCTURE_NODE_ROLE : EntityType.USER;
	}

	async applyTemplateData(templateUid: string): Promise<boolean>
	{
		super.applyTemplateData(templateUid);

		this.documentSetup.setupData.templateUid = templateUid;
		this.documentSend.setExistingTemplate();

		return true;
	}

	#getSetupStep(signSettings: B2ESignSettings, documentUid?: string): Metadata[string]
	{
		return {
			get content(): HTMLElement
			{
				const layout = signSettings.documentSetup.layout;
				SignSettingsItemCounter.numerate(layout);

				return layout;
			},
			title: Loc.getMessage('SIGN_SETTINGS_B2B_LOAD_DOCUMENT'),
			beforeCompletion: async () => {
				if (this.#pendingBatchDocuments.size > 0)
				{
					return false;
				}

				const blankIsSelected = this.documentSetup.blankSelector.selectedBlankId !== 0;
				if (blankIsSelected || this.documentSetup.isFileAdded)
				{
					const isValid = this.documentSetup.validate();
					if (!isValid)
					{
						return false;
					}
				}

				const hadStagedFiles = blankIsSelected || this.documentSetup.isFileAdded;
				const setupData = await this.setupDocument();
				if (!setupData)
				{
					if (this.documentsGroup.size === 0 || hadStagedFiles)
					{
						return false;
					}
					this.documentSetup.setupData = this.getFirstDocumentDataFromGroup();

					return true;
				}

				await this.#setDocumentInGroup(setupData).then(() => {
					if (this.isGroupDocuments())
					{
						this.#setPreviewDocumentDropdownItems();
					}

					this.#togglePreviewDocumentDropdown();
				}).catch(() => {});
				if (this.editedDocument)
				{
					let uid = setupData.uid;
					if (
						(this.documentSetup.blankIsNotSelected || setupData.blankId === this.editedDocument.blankId)
						&& !this.documentSetup.isFileAdded
					)
					{
						uid = this.editedDocument.uid;
					}

					await this.#handleEditedDocument(setupData).then(() => {
						this.#previewDocumentDropdown.selectItem(uid);
					}).catch(() => {});
				}

				this.#resetDocument();
				this.#processSetupData();
				this.#disableDocumentSectionIfLimitReached();

				return true;
			},
		};
	}

	#getCompanyStep(signSettings: B2ESignSettings): Metadata[string]
	{
		const titleLocCode = this.isTemplateMode()
			? 'SIGN_SETTINGS_B2E_ROUTES'
			: 'SIGN_SETTINGS_B2E_COMPANY'
		;

		return {
			get content(): HTMLElement
			{
				const layout = signSettings.#companyParty.getLayout();
				const isTemplateModeForCompany = signSettings.#isTemplateModeForCompany();

				if (signSettings.isTemplateMode())
				{
					signSettings.#companyParty.setEditorAvailability(isTemplateModeForCompany);
				}

				if (!signSettings.isTemplateMode() || isTemplateModeForCompany)
				{
					signSettings.#companyParty.setEditorVisibility(!signSettings.#isStageOrderEnabled());
				}
				SignSettingsItemCounter.numerate(layout);

				if (!signSettings.isEditMode())
				{
					if (!signSettings.#companyParty.isRepresentativeSelected())
					{
						signSettings.#companyParty.loadFirstRepresentative();
					}

					if (!signSettings.#companyParty.isProviderSelected())
					{
						signSettings.#companyParty.loadFirstCompany();
					}
				}

				signSettings.#blockNextWhilePreviewLoading();

				return layout;
			},
			title: Loc.getMessage(titleLocCode),
			beforeCompletion: async () => {
				const { initiatedByType } = this.documentSetup.setupData;
				try
				{
					for (const [uid] of this.documentsGroup)
					{
						// eslint-disable-next-line no-await-in-loop
						await this.#companyParty.save(uid);
					}
					await this.#saveProcessingSettings();
					// After the company is stored, so that the document already knows the provider the
					// answer depends on, and before the step is left, so that the person who may not sign
					// as the head is corrected on the screen where he was chosen.
					await this.#companyParty.validateRepresentativeSigningMethod(this.#documentUid);
					this.#regionalSettings.companyId = this.#companyParty.getSelectedCompanyId();
					this.#updateRegionalSettingsDocumentsGroup();

					this.editor.setSenderType(initiatedByType);

					this.#setSecondPartySectionVisibility();

					if (this.isTemplateMode())
					{
						this.#executeDocumentSendActions();
						this.#regionalSettings.isIntegrationVisible = !this.#isInitiatedByEmployee();

						if (!this.#isRegionalSettingsStepEnabled())
						{
							await this.#executeTemplateSetupPartyActions();
						}
					}
				}
				catch (e)
				{
					console.warn(e);

					return false;
				}

				return true;
			},
		};
	}

	#getRegionalSettingsStep(signSettings: B2ESignSettings, documentUid: string): Metadata[string]
	{
		return {
			get content(): HTMLElement
			{
				return signSettings.#regionalSettings.getLayout();
			},
			title: Loc.getMessage('SIGN_SETTINGS_B2E_REGIONAL_SETTINGS_SHORT'),
			beforeCompletion: async () => {
				try
				{
					await this.#regionalSettings.save();
				}
				catch
				{
					return false;
				}

				this.documentSetup.setupData.hcmLinkCompanyId = this.#regionalSettings.getSelectedHcmLinkCompanyId();
				this.documentSend.hcmLinkEnabled = this.documentSetup.setupData.hcmLinkCompanyId > 0;

				await this.#setHcmLinkIntegrationSectionVisibility();

				if (this.isTemplateMode())
				{
					await this.#executeTemplateSetupPartyActions();
				}

				return true;
			},
		};
	}

	#getEmployeeStep(signSettings: B2ESignSettings): Metadata[string]
	{
		return {
			get content(): HTMLElement
			{
				const layout = signSettings.#userParty.getLayout();
				void signSettings.#syncHandOutContext();
				SignSettingsItemCounter.numerate(layout);

				return layout;
			},
			title: Loc.getMessage('SIGN_SETTINGS_B2E_EMPLOYEES'),
			events: {
				onBeforeRenderStep: () => {
					signSettings.#userParty.loadPreselectedSigners(
						signSettings.#preselectedSigners,
					);
				},
			},
			beforeCompletion: async () => {
				try
				{
					await this.#syncHandOutContext();
					const isValid = this.#userParty.validate();
					if (!isValid)
					{
						return isValid;
					}

					const recipientPreparation = await prepareHandOutRecipients(
						this.#userParty,
						this.documentsGroup,
						this.#api.wizardRecipients,
					);
					if (recipientPreparation.selection?.enabled === true
						&& recipientPreparation.preview?.canContinue !== true)
					{
						return false;
					}
					const isHandOutOnly = recipientPreparation.selection?.enabled === true
						&& recipientPreparation.preview?.signerCount === 0
						&& recipientPreparation.preview.handOutCount > 0
					;
					if (isHandOutOnly)
					{
						const response = await this.#api.wizardRecipients.prepareHandOutOnly({
							...recipientPreparation.selection,
							documentIds: [...this.documentsGroup.values()].map((document) => document.id),
							companyContext: this.#getHandOutCompanyContext(),
						});
						if (response?.prepared !== true)
						{
							throw new Error('Hand-out preparation failed');
						}
					}
					this.editor.entityData = isHandOutOnly ? [] : await this.#setupParties();
					this.documentSend.setRecipientComposition(recipientPreparation.selection);

					const { uid, isTemplate, entityId, hasPlaceholders } = this.documentSetup.setupData;
					const blocks = await this.documentSetup.loadBlocks(uid);

					this.#executeDocumentSendActions();

					const editorData = { isTemplate, uid, blocks, entityId, hasPlaceholders };
					await this.#executeEditorActions(editorData);

					return true;
				}
				catch (e)
				{
					console.error(e);

					return false;
				}
			},
		};
	}

	async #executeDocumentSendActions(): Promise<void>
	{
		const partiesData = this.#getPartiesDataForPreview();
		Object.assign(partiesData, { employees: this.#getSelectedEmployees() });
		this.documentSend.documentData = this.documentsGroup;
		this.documentSend.resetUserPartyPopup();
		this.documentSend.setPartiesData(partiesData);
	}

	#getPartiesDataForPreview(): PartiesPreviewData
	{
		const { representative, company, validation } = this.#companyParty.getParties();
		const partiesData = { representative, company, validation };
		if (!this.#isStageOrderEnabled())
		{
			return partiesData;
		}

		return {
			...partiesData,
			validation: partiesData.validation.filter((item): boolean => item.role !== MemberRole.editor),
		};
	}

	#isStageOrderEnabled(): boolean
	{
		return this.#stageOrderEnabled === true
			&& this.documentSetup.setupData?.initiatedByType === DocumentInitiated.company
		;
	}

	/**
	 * @return {Array<{entityType: string, entityId: number}>} the sources the signers are picked by -
	 *     a user of his own, a department, a signers list or another document
	 */
	#getSelectedEmployees(): Array<{ entityType: string, entityId: number }>
	{
		return this.#userParty.getEntities().map((entity: CardItem) => {
			return {
				entityType: entity.entityType,
				entityId: entity.entityId,
			};
		});
	}

	async #syncHandOutContext(): Promise<void>
	{
		await this.#userParty.setHandOutContext(getHandOutDocumentContext(this.documentsGroup));
	}

	async #returnToEmployeesAfterCompositionChange(): Promise<void>
	{
		try
		{
			await this.#syncHandOutContext();
			await this.#userParty.refreshRecipientPreview();
			this.documentSend.setRecipientComposition(this.#userParty.getRecipientSelection());
		}
		catch (error)
		{
			console.error(error);
		}
		finally
		{
			this.wizard.moveOnStep(this.#isRegionalSettingsStepEnabled() ? 3 : 2);
		}
	}

	/**
	 * The member is already out of the document: the window of the preparation asked for it and the
	 * banner rewrote the composition on the server. Here the wizard catches up with that.
	 *
	 * A signer picked by name leaves the selection too, so a second pass of the step of the employees
	 * does not put him back. A signer that came from a department, a signers list or another document
	 * stays in the selection: the wizard stores the source, the server expands it, and the next pass
	 * of the step brings him back - a known limitation of the action.
	 */
	async #onMemberRemovedFromSigning(userId: number): Promise<void>
	{
		if (!Number.isInteger(userId) || userId <= 0)
		{
			return;
		}

		this.#userParty.removeUser(userId);
		await this.#syncHandOutContext();

		// The list of the send step is built out of what the server answers, so it drops the member
		// however he was picked.
		await this.documentSend.refreshEmployees(this.#getSelectedEmployees());
	}

	async #executeEditorActions(editorData: {
		isTemplate: boolean,
		uid: string,
		blocks: Array,
		entityId: number,
		hasPlaceholders: boolean
	}): Promise<void>
	{
		if (this.isTemplateCreateMode())
		{
			this.editor.setAnalytics(this.getAnalytics());
		}
		this.wizard.toggleBtnLoadingState('next', false);
		if (this.isSingleDocument())
		{
			this.editor.documentData = editorData;
			if (!editorData.hasPlaceholders)
			{
				await this.editor.renderDocument();
				if (!this.#needSkipEditorStep || this.isTemplateMode())
				{
					await this.editor.show();
				}
			}
		}
	}

	#getSendStep(signSettings: B2ESignSettings): Metadata[string]
	{
		const titleLocCode = this.isTemplateMode()
			? 'SIGN_SETTINGS_SEND_DOCUMENT_CREATE'
			: 'SIGN_SETTINGS_SEND_DOCUMENT'
		;

		return {
			get content(): HTMLElement
			{
				const layout = signSettings.documentSend.getLayout();
				SignSettingsItemCounter.numerate(layout);
				signSettings.documentSend.refreshDateSignUntilBlocker();

				return layout;
			},
			title: Loc.getMessage(titleLocCode),
			beforeCompletion: preventConcurrentExecution(async () => {
				this.#placeholderWarningCancelled = false;
				let cancelled = false;
				let resolveCancellation = () => {};
				const cancellation = new Promise((resolve) => {
					resolveCancellation = resolve;
				});
				const currentSidePanel = BX.SidePanel.Instance.getTopSlider();
				const onSliderClose = () => {
					cancelled = true;
					this.#placeholderWarningCancelled = true;
					this.documentSend.cancelWizardOperation();
					resolveCancellation();
				};

				const preventRepeatedCompletion = (event: MouseEvent) => {
					if (
						Type.isElementNode(event.target)
						&& event.target.closest('.sign-wizard__footer_button.ui-btn-wait')
					)
					{
						event.preventDefault();
						event.stopImmediatePropagation();
					}
				};

				if (currentSidePanel)
				{
					EventEmitter.subscribe(currentSidePanel, 'SidePanel.Slider:onCloseStart', onSliderClose);
				}

				Event.bind(document, 'click', preventRepeatedCompletion, { capture: true });

				try
				{
					const groupId = Type.isNumber(this.groupId) && this.groupId > 0
						? this.groupId
						: null
					;
					const shouldContinue = await this.#validatePlaceholdersBeforeSend(
						groupId,
						() => cancelled,
						cancellation,
					);

					if (cancelled)
					{
						return false;
					}

					if (!shouldContinue)
					{
						this.#placeholderWarningCancelled = true;

						return false;
					}

					return await this.documentSend.sendForSign();
				}
				finally
				{
					Event.unbind(document, 'click', preventRepeatedCompletion, { capture: true });

					if (currentSidePanel)
					{
						EventEmitter.unsubscribe(
							currentSidePanel,
							'SidePanel.Slider:onCloseStart',
							onSliderClose,
						);
					}
				}
			}),
		};
	}

	async #validatePlaceholdersBeforeSend(
		groupId: ?number,
		isCancelled: () => boolean,
		cancellation: Promise<void>,
	): Promise<boolean>
	{
		return shouldContinueWithUnsupportedB2ePlaceholders(
			this.#api,
			groupId,
			[...this.documentsGroup.values()],
			{ isCancelled, cancellation },
		);
	}

	getStepsMetadata(signSettings: this, documentUid: ?string, templateUid?: string): Metadata
	{
		this.#sendAnalyticsOnStart(documentUid);
		const steps = {
			setup: this.#getSetupStep(signSettings, documentUid),
			company: this.#getCompanyStep(signSettings),
		};

		if (this.#isRegionalSettingsStepEnabled())
		{
			steps.regionalSettings = this.#getRegionalSettingsStep(signSettings, documentUid);
		}

		if (this.isDocumentMode())
		{
			steps.employees = this.#getEmployeeStep(signSettings);
		}

		steps.send = this.#getSendStep(signSettings);

		this.#decorateStepsBeforeCompletionWithAnalytics(steps, documentUid);

		return steps;
	}

	#isRegionalSettingsStepEnabled(): boolean
	{
		return this.documentSetup.isRuRegion();
	}

	async init(uid: ?string, templateUid: string)
	{
		await super.init(uid, templateUid);
		if (Type.isStringFilled(uid) && !this.isTemplateMode())
		{
			this.documentSend.prepareProgressOverlay();
		}
		this.#setPreviewDocumentDropdownItems();

		if (this.isEditMode())
		{
			this.documentSetup.setDocumentTitle(this.documentSetup.setupData.title);
			this.documentSetup.enableDocumentInputs();
		}
	}

	onComplete(showNotification: boolean = true): void
	{
		if (this.isTemplateMode())
		{
			return;
		}
		super.onComplete(showNotification);
	}

	isTemplateCreateMode(): boolean
	{
		return isTemplateMode(this.documentMode) && !this.isEditMode();
	}

	#setSecondPartySectionVisibility(): void
	{
		const selectedProvider = this.#companyParty.getSelectedProvider();
		const isNotSesRuProvider = selectedProvider.code !== ProviderCode.sesRu;

		const isSecondPartySectionVisible = isNotSesRuProvider
			|| (isTemplateMode(this.documentMode) && this.#isInitiatedByEmployee())
		;

		this.editor.setSectionVisibilityByType(
			SectionType.SecondParty,
			isSecondPartySectionVisible,
		);
	}

	async #setHcmLinkIntegrationSectionVisibility(): Promise<void>
	{
		const isInitiatedByCompany = this.documentSetup.setupData.initiatedByType === DocumentInitiated.company;

		if (this.#isInitiatedByEmployee() && this.documentSetup.isRuRegion())
		{
			await this.#api.changeIntegrationId(this.documentSetup.setupData.uid, null);
		}

		const isHcmLinkIntegrationSectionVisible = this.documentSetup.setupData.hcmLinkCompanyId > 0
			&& isInitiatedByCompany
		;

		this.editor.setSectionVisibilityByType(
			SectionType.HcmLinkIntegration,
			isHcmLinkIntegrationSectionVisible,
		);
	}

	#isInitiatedByEmployee(): boolean
	{
		return this.documentSetup.setupData.initiatedByType === DocumentInitiated.employee;
	}

	#decorateStepsBeforeCompletionWithAnalytics(steps: Metadata, documentUid?: string): void
	{
		const analytics = this.getAnalytics();

		const setupStep = steps.setup;
		if (Type.isPlainObject(setupStep))
		{
			setupStep.beforeCompletion = decorateResultBeforeCompletion(
				setupStep.beforeCompletion,
				() => this.#sendAnalyticsOnSetupStep(analytics, documentUid),
				() => this.#sendAnalyticsOnSetupError(analytics),
			);
		}

		const companyStep = steps.company;
		if (Type.isPlainObject(companyStep))
		{
			companyStep.beforeCompletion = decorateResultBeforeCompletion(
				companyStep.beforeCompletion,
				() => this.#sendAnalyticsOnCompanyStepSuccess(analytics),
				() => this.#sendAnalyticsOnCompanyStepError(analytics),
			);
		}

		const sendStep = steps.send;
		if (Type.isPlainObject(sendStep))
		{
			sendStep.beforeCompletion = decorateResultBeforeCompletion(
				sendStep.beforeCompletion,
				() => this.#sendAnalyticsOnSendStepSuccess(analytics, this.documentSetup.setupData.uid),
				() => (this.#placeholderWarningCancelled
					? undefined
					: this.#sendAnalyticsOnSendStepError(analytics, this.documentSetup.setupData.uid)),
			);
		}
	}

	#sendAnalyticsOnSetupStep(analytics: Analytics, documentUid?: string): void
	{
		if (this.isTemplateCreateMode())
		{
			analytics.send({ event: 'proceed_step_document', c_element: 'create_button', status: 'success' });
			analytics.send({
				event: 'turn_on_off_template',
				type: 'auto',
				c_element: 'off',
				p5: `templateId_${this.documentSetup.setupData.templateId}`,
			});
		}
	}

	#sendAnalyticsOnSetupError(analytics: Analytics): void
	{
		if (this.isTemplateCreateMode())
		{
			analytics.send({ event: 'proceed_step_document', status: 'error', c_element: 'create_button' });
		}
	}

	#sendAnalyticsOnCompanyStepSuccess(analytics: Analytics): void
	{
		if (this.isTemplateCreateMode())
		{
			analytics.send({ event: 'proceed_step_route', status: 'success', c_element: 'create_button' });
		}
	}

	#sendAnalyticsOnCompanyStepError(analytics: Analytics): void
	{
		if (this.isTemplateCreateMode())
		{
			analytics.send({ event: 'proceed_step_route', status: 'error', c_element: 'create_button' });
		}
	}

	async #sendAnalyticsOnSendStepSuccess(analytics: Analytics, documentUid: string): void
	{
		if (this.isDocumentMode())
		{
			analytics.sendWithProviderTypeAndDocId({
				event: 'sent_document_to_sign',
				c_element: 'create_button',
				status: 'success',
			}, documentUid);
		}
	}

	async #sendAnalyticsOnSendStepError(analytics: Analytics, documentUid: string): void
	{
		if (this.isTemplateCreateMode())
		{
			this.getAnalytics().send({
				event: 'click_save_template',
				status: 'error',
				c_element: 'create_button',
			});
		}

		if (this.isDocumentMode())
		{
			analytics.sendWithProviderTypeAndDocId({
				event: 'sent_document_to_sign',
				c_element: 'create_button',
				status: 'error',
			}, documentUid);
		}
	}

	#sendAnalyticsOnStart(documentUid?: string): void
	{
		const analytics = this.getAnalytics();
		if (this.isTemplateCreateMode())
		{
			analytics.send({ event: 'open_wizard', c_element: 'create_button' });
		}
		else if (this.isDocumentMode())
		{
			const context = { event: 'click_create_document', c_element: 'create_button' };
			if (this.isEditMode() && Type.isStringFilled(documentUid))
			{
				analytics.sendWithDocId(context, documentUid);
			}
			else
			{
				analytics.send(context);
			}
		}
	}

	async #processSetupData(): Promise<void>
	{
		const setupData = this.getDocumentSetupData();
		this.#companyParty.setInitiatedByType(setupData.initiatedByType);
		this.#companyParty.setEntityId(setupData.entityId);
		if (this.isTemplateMode())
		{
			this.#companyParty.reloadCompanyProviders();
		}
		this.editedDocument = null;

		if (this.hasPreviewUrls && !this.documentSetup.isEditorFlowPending)
		{
			this.wizard.toggleBtnActiveState('next', false);
		}
	}

	async #onBatchDocumentsAdded(event: BaseEvent): Promise<void>
	{
		const {
			groupId,
			items = [],
			reservationToken = null,
			isCurrent,
			resolveGroup = null,
		} = event.getData() ?? {};
		if (!isCurrent())
		{
			resolveGroup?.(false);

			return;
		}

		const groupAccepted = this.#adoptBatchGroupId(groupId);
		resolveGroup?.(groupAccepted);
		if (!groupAccepted)
		{
			// the documents of the commit stay out of the wizard: the rows of their files say so
			// instead of showing them as uploaded, and the places they held go back to the limit
			this.documentSetup.failBatchDocuments(
				items.filter((item) => item.success === true).map((item) => String(item.fileId)),
			);
			this.documentSetup.releaseBatchReservation(reservationToken);

			return;
		}

		const documents: Map<number, PendingBatchDocument> = new Map();
		items.filter((item) => item.success === true && Type.isNumber(item.documentId) && item.documentId > 0)
			.forEach((item) => {
				if (!documents.has(item.documentId))
				{
					documents.set(item.documentId, {
						item, fileIds: [], reservationToken, isCurrent, loading: false,
					});
				}
				documents.get(item.documentId).fileIds.push(String(item.fileId));
			})
		;
		documents.forEach((pending, documentId) => this.#pendingBatchDocuments.set(documentId, pending));
		await this.#applyBatchDocuments([...documents.values()]);
	}

	async #applyBatchDocuments(documents: PendingBatchDocument[]): Promise<void>
	{
		if (documents.length === 0)
		{
			return;
		}

		this.wizard.toggleBtnActiveState('next', true);
		for (const pending of documents)
		{
			pending.loading = true;
		}

		this.documentSetup.startBatchAdoption();
		try
		{
			await this.#adoptBatchDocuments(documents);
		}
		finally
		{
			// every exit of the adoption passes here, the early ones by the check of actuality
			// included: otherwise the step stays blocked with nothing left to unblock it
			this.#enableNextWhenPreviewReady();
			// last, so that a window closed during the adoption takes the documents left over
			// off the group with a settled map and a released step behind it
			this.documentSetup.finishBatchAdoption();
		}
	}

	async #adoptBatchDocuments(documents: PendingBatchDocument[]): Promise<void>
	{
		const loadings = this.#loadBatchDocuments(documents.map(({ item }) => item.uid));
		let firstDocument = null;
		for (const [index, pending] of documents.entries())
		{
			// eslint-disable-next-line no-await-in-loop
			const documentData = await loadings[index];
			if (!pending.isCurrent())
			{
				return;
			}

			const { item, fileIds, reservationToken } = pending;
			pending.loading = false;
			if (documentData === null)
			{
				this.documentSetup.failBatchDocuments(fileIds);
				continue;
			}

			try
			{
				// eslint-disable-next-line no-await-in-loop
				const named = await this.documentSetup.applyCombinedImageDocumentTitle(documentData, fileIds.length);
				if (!pending.isCurrent())
				{
					return;
				}
				const documentDetails = {
					...named,
					groupId: this.groupId,
					hasPlaceholders: Type.isBoolean(named.hasPlaceholders)
						? named.hasPlaceholders
						: item.hasPlaceholders === true,
				};
				this.documentSetup.renderDocumentBlock(documentDetails);
				this.documentsGroup.set(item.uid, documentDetails);
				this.addInDocumentsGroupUids(item.uid);
				this.documentSetup.blankSelector.disableSelectedBlank(documentDetails.blankId);
				this.documentSetup.recoverBatchDocument(item.documentId);
				this.documentSetup.documentCounters?.update(this.documentsGroup.size);
				this.documentSetup.releaseBatchReservation(reservationToken, 1);
				firstDocument ??= documentDetails;
				// the map keeps the documents the wizard has not taken yet, so the entry goes last:
				// anything above may throw, and the document is then still not taken
				this.#pendingBatchDocuments.delete(item.documentId);
			}
			catch
			{
				// a half-applied document is not in the wizard and must not look like it is: the row
				// of the file reports the failure and offers a repeat, while the document itself
				// stays pending until the wizard either takes it or takes it off the group
				this.documentsGroup.delete(item.uid);
				this.deleteFromDocumentsGroupUids(item.uid);
				this.documentSetup.failBatchDocuments(fileIds);
			}
		}

		this.documentSend.setDocumentsBlock(this.documentsGroup);
		this.#updateRegionalSettingsDocumentsGroup();
		this.#disableDocumentSectionIfLimitReached();
		if (firstDocument !== null)
		{
			this.documentSetup.setupData = firstDocument;
			await this.renderPages(firstDocument, true, false).catch(() => null);
			if (!documents[0].isCurrent())
			{
				return;
			}

			if (this.isGroupDocuments())
			{
				this.#setPreviewDocumentDropdownItems();
			}
			this.#togglePreviewDocumentDropdown();
		}
	}

	/**
	 * Takes the documents that never made it into the wizard off the group on the server.
	 *
	 * The wizard does not know about such a document, but the group does: configuring and the
	 * progress of the sending walk the server composition of the group, so a document hidden from
	 * the user would either be sent along with the rest or hold the completion of the process for
	 * good. One repeat covers a removal that failed on the way.
	 *
	 * The step does not wait for this, but the limit does: a document leaves the group only once
	 * its removal comes back, so its place stays held until then and is given back one by one as
	 * the cleanup goes on. Otherwise the next selection passes the count of free places here and
	 * is refused by the server, which still counts the documents being removed.
	 */
	async #discardBatchDocuments(documents: PendingBatchDocument[]): Promise<void>
	{
		const discarded = documents.filter(({ item }) => Type.isStringFilled(item?.uid));
		if (discarded.length === 0)
		{
			return;
		}

		this.documentSetup.holdDiscardedDocuments(discarded.length);
		let heldCount = discarded.length;
		try
		{
			for (const { item } of discarded)
			{
				// eslint-disable-next-line no-await-in-loop
				await this.#removeDiscardedDocument(item.uid);
				heldCount--;
				this.documentSetup.releaseDiscardedDocuments(1);
			}
		}
		finally
		{
			this.documentSetup.releaseDiscardedDocuments(heldCount);
		}
	}

	async #removeDiscardedDocument(uid: string): Promise<void>
	{
		try
		{
			await this.#api.removeDocument(uid);

			return;
		}
		catch
		{
			// a single repeat, right away
		}

		try
		{
			await this.#api.removeDocument(uid);
		}
		catch
		{
			// The document stays in the group of the server. Nothing else here can take it out,
			// and hiding the failure would be worse: the row of the file reports it, and the
			// document itself shows up in the process the next time the group is read.
		}
	}

	/**
	 * A group other than the current one means the documents of the answer belong elsewhere: taking
	 * them into this wizard would leave them out of the sending, so they are refused instead.
	 */
	#adoptBatchGroupId(groupId: number): boolean
	{
		if (!Type.isNumber(groupId) || groupId <= 0)
		{
			return true;
		}

		if (Type.isNumber(this.groupId) && this.groupId > 0 && this.groupId !== groupId)
		{
			window.top.BX.UI.Notification.Center.notify({
				content: Loc.getMessage('SIGN_V2_B2E_SIGN_SETTINGS_BATCH_GROUP_MISMATCH'),
			});

			return false;
		}

		this.groupId = groupId;

		return true;
	}

	/**
	 * Loads the documents of a batch with a limited number of requests in flight: request N waits
	 * for request N - batchDocumentLoadLimit. A failed load resolves to null and never rejects,
	 * so the caller applies the results by index without losing the rest of the batch.
	 */
	#loadBatchDocuments(uids: string[]): Array<Promise<LoadedDocumentData | null>>
	{
		const loadings: Array<Promise<LoadedDocumentData | null>> = [];
		uids.forEach((uid: string, index: number) => {
			const slot = index < batchDocumentLoadLimit
				? Promise.resolve()
				: loadings[index - batchDocumentLoadLimit]
			;
			loadings.push(slot.then(() => this.#loadBatchDocument(uid)));
		});

		return loadings;
	}

	/**
	 * One repeat covers a load that failed on the way; after that the document is reported as
	 * failed instead of being dropped from the batch without a trace.
	 */
	async #loadBatchDocument(uid: string): Promise<LoadedDocumentData | null>
	{
		try
		{
			return await this.#api.loadDocument(uid);
		}
		catch
		{
			// a single repeat, right away: the wizard is waiting for the document
		}

		try
		{
			return await this.#api.loadDocument(uid);
		}
		catch
		{
			return null;
		}
	}

	async #setDocumentInGroup(setupData: DocumentDetails): Promise<void>
	{
		if (this.documentSetup.blankIsNotSelected)
		{
			return;
		}

		if (!FeatureStorage.isGroupSendingEnabled())
		{
			this.setSingleDocument(setupData);

			return;
		}

		if (this.isTemplateMode())
		{
			this.setSingleDocument(setupData);
			this.documentSetup.renderDocumentBlock(setupData);

			return;
		}

		this.documentsGroup.set(setupData.uid, setupData);
		this.addInDocumentsGroupUids(setupData.uid);
		this.documentSetup.blankSelector.disableSelectedBlank(setupData.blankId);

		if (!setupData.groupId && !this.editedDocument)
		{
			await this.#attachGroupToDocument(setupData);
		}

		if (!this.isTemplateMode())
		{
			this.documentSetup.documentCounters?.update(this.documentsGroup.size);
		}

		if (!this.editedDocument)
		{
			this.documentSetup.renderDocumentBlock(setupData);
		}
	}

	#scrollToTop(): void
	{
		window.scrollTo({
			top: 0,
			behavior: 'smooth',
		});
	}

	#scrollToDown(): void
	{
		window.scrollTo({
			top: document.body.scrollHeight,
			behavior: 'smooth',
		});
	}

	#resetDocument(): void
	{
		if (this.isTemplateMode() || !FeatureStorage.isGroupSendingEnabled())
		{
			return;
		}

		this.documentSetup.resetDocument();

		this.editedDocument = null;
	}

	#disableDocumentSectionIfLimitReached(): void
	{
		if (this.documentsGroup.size >= this.#maxDocumentCount)
		{
			this.documentSetup.setAvailabilityDocumentSection(false);
		}
	}

	#isIntegrationEnabled(code: ProviderCodeType): boolean
	{
		return code && code !== ProviderCode.sesRu;
	}

	async #executeTemplateSetupPartyActions(): Promise<void>
	{
		const { uid } = this.documentSetup.setupData;
		const isB2eDocumentSectionDisabled = !this.documentSetup.isRuRegion() || this.#isInitiatedByEmployee();
		this.editor.setIsB2eDocumentSectionDisabled(isB2eDocumentSectionDisabled);
		this.editor.entityData = await this.#setupParties();
		const { isTemplate, entityId, hasPlaceholders } = this.documentSetup.setupData;
		const blocks = await this.documentSetup.loadBlocks(uid);

		const editorData = { isTemplate, uid, blocks, entityId, hasPlaceholders };
		this.#executeEditorActions(editorData);
	}
}
