import { Type } from 'main.core';
import { type DocumentInitiatedType, type MemberStatusType, MemberRole, type MemberRoleType } from 'sign.type';
import { post, type ErrorNotificationFilter } from './request';
import { TemplateApi } from './template/template-api';
import { TemplateFolderApi } from './template/template-folder-api';
import { SignersListApi } from './signers-list-api';
import { PlaceholderApi } from './document/placeholder-api';
import { MyDocumentsApi } from './document/my-documents-api';
import { SafeFolderApi } from './document/safe-folder-api';
import { ProcessApi } from './process/process-api';
import { HandOutApi } from './hand-out/hand-out-api';
import { WizardRecipientsApi } from './document/wizard-recipients-api.ts';
import { type WizardRecipientsApiContract } from './document/wizard-recipients-types.ts';
import type {
	AddGroupDocumentsResponse,
	B2eCompanyList,
	BlockData,
	Communication,
	LoadedBlock,
	LoadedDocumentData,
	LoadedMember,
	HcmLinkMultipleVacancyEmployeesLoadData,
	EmployeeSaveData, HcmLinkNotMappedUsersData,
	Restrictions,
	ModifyInviteMessageRequest,
	ModifyDocumentsInviteMessageRequest,
	ModifyInviteMessageResponse,
	ProcessingSettingsRequest,
	CountMember,
	SetupMember,
	ValidatePlaceholdersResult,
} from './type';

export * from './type';
export * from './template/type';
export { BulkActionType } from './document/my-documents-api';
export type {
	AvailableProcess,
	AvailableProcessListResponse,
	DocumentProcess,
	DocumentProcessResponse,
	ProcessDocument,
	ProcessDocumentsState,
	ProcessLaunchGroup,
	ProcessLaunchResponse,
	ProcessParticipant,
	ProcessRetryResponse,
	ProcessStartField,
	ProcessStartFieldsResponse,
	ProcessStartMember,
	ProcessStartParameters,
	RunningProcess,
	RunningProcessFilter,
	RunningProcessFilterState,
	RunningProcessGroupPage,
	RunningProcessPage,
	RunningProcessStatus,
} from './process/type';
export type {
	HandOutDeliveryMethod,
	HandOutDocumentResult,
	HandOutFailureReason,
	HandOutGetResponse,
	HandOutItemStatus,
	HandOutOperationResult,
	HandOutOperationStatus,
	HandOutPreviewVolumeResponse,
	HandOutRecipient,
	HandOutRecipientResult,
	HandOutRunResponse,
	HandOutSourceContext,
	HandOutWarning,
	HandOutWarningCode,
} from './hand-out/type';
export type {
	CompositionInput,
	ExcludedPreviewChip,
	HandOutCompanyContext,
	HandOutRunResult,
	PrepareHandOutOnlyRequest,
	PrepareHandOutOnlyResponse,
	PreviewChip,
	PreviewRequest,
	PreviewResponse,
	RunRequest,
	RunResponse,
	Selection,
	SigningRunResult,
	WizardRecipientsApiContract,
	WizardRecipientsError,
	WizardRecipientsRunState,
	WizardRecipientsWarning,
} from './document/wizard-recipients-types.ts';

// the decision dialog answers these errors itself, a notification on top of it would repeat the dialog
export const DocumentProcessingErrorCode = Object.freeze({
	reasonRequired: 'SIGN_B2E_PROCESSING_REASON_REQUIRED',
	decisionAlreadyMade: 'SIGN_B2E_PROCESSING_DECISION_ALREADY_MADE',
	decisionNotYet: 'SIGN_B2E_PROCESSING_DECISION_NOT_YET',
});

const isAnsweredByDecisionDialog: ErrorNotificationFilter = (error) => {
	const codes = Object.values(DocumentProcessingErrorCode);

	return error?.errors?.some(({ code }) => codes.includes(code)) === true;
};

export class Api
{
	template: TemplateApi = new TemplateApi();
	templateFolder: TemplateFolderApi = new TemplateFolderApi();
	signersList: SignersListApi = new SignersListApi();
	placeholder: PlaceholderApi = new PlaceholderApi();
	myDocuments: MyDocumentsApi = new MyDocumentsApi();
	safeFolder: SafeFolderApi = new SafeFolderApi();
	process: ProcessApi = new ProcessApi();
	handOut: HandOutApi = new HandOutApi();
	wizardRecipients: WizardRecipientsApiContract = new WizardRecipientsApi();

	#post(
		endpoint: string,
		data: Object | null = null,
		notifyError: boolean = true,
		suppressErrorNotification: ?ErrorNotificationFilter = null,
	): Promise<Object>
	{
		return post(endpoint, data, notifyError, suppressErrorNotification);
	}

	register(
		blankId: string,
		scenarioType: string | null = null,
		asTemplate: boolean = false,
		chatId: number = 0,
		templateFolderId: number = 0,
		initiatedByType: ?DocumentInitiatedType = null,
	): Promise<{
		uid: string,
		templateUid: string | null,
		templateId: number | null,
		chatId: number,
	}>
	{
		return this.#post('sign.api_v1.document.register', { blankId, scenarioType, asTemplate, chatId, templateFolderId, initiatedByType });
	}

	upload(uid: string): Promise<[]>
	{
		return this.#post('sign.api_v1.document.upload', { uid });
	}

	getEditUrl(uid: string): Promise<{ editUrl: string, diskFileId: number }>
	{
		return this.#post('sign.api_v1.document.getEditUrl', { uid });
	}

	async validatePlaceholders(uid: string): Promise<ValidatePlaceholdersResult>
	{
		const result = await this.#post('sign.api_v1.document.validatePlaceholders', { uid }, false);
		if (!Type.isBoolean(result?.hasUnsupported))
		{
			throw result;
		}

		return result;
	}

	async getDocumentPlaceholderValidationStatus(uid: string): Promise<{ ready: boolean }>
	{
		const result = await this.#post(
			'sign.api_v1.document.getPlaceholderValidationStatus',
			{ uid },
			false,
		);

		return this.#normalizePlaceholderValidationStatus(result);
	}

	#normalizePlaceholderValidationStatus(result: mixed): { ready: boolean }
	{
		if (!Type.isBoolean(result?.ready))
		{
			throw result;
		}

		return result;
	}

	applyEditedFile(uid: string, diskFileId: number): Promise<{ blankId: number, hasPlaceholders: boolean }>
	{
		return this.#post('sign.api_v1.document.applyEditedFile', { uid, diskFileId });
	}

	discardEditedFile(uid: string, diskFileId: number): Promise<[]>
	{
		return this.#post('sign.api_v1.document.discardEditedFile', { uid, diskFileId });
	}

	getPages(uid: string): Promise<Array<{ url: string; }>>
	{
		return this.#post('sign.api_v1.document.pages.list', { uid }, false);
	}

	loadBlanks(
		page: number,
		scenario: string | null = null,
		countPerPage: number | null = null,
	): Promise<Array<{ title: string; id: number }>>
	{
		return this.#post('sign.api_v1.document.blank.list', { page, scenario, countPerPage });
	}

	createBlank(
		files: Array<string>,
		scenario: string | null = null,
		forTemplate: boolean = false,
		hasPlaceholders: boolean = false,
		autoDetectType: boolean = false,
		expectedHasPlaceholders: ?boolean = null,
	): Promise<{
		id: number,
		userAvatarUrl: null | string,
		userName: null | string,
		hasPlaceholders: boolean,
	}>
	{
		const data = { files, scenario, forTemplate, hasPlaceholders, autoDetectType };
		let suppressErrorNotification: ?ErrorNotificationFilter = null;
		if (!Type.isNil(expectedHasPlaceholders))
		{
			data.expectedHasPlaceholders = expectedHasPlaceholders;
			suppressErrorNotification = (error) => {
				const errors = error?.errors;
				const confirmationError = errors?.[0];

				return Type.isArray(errors)
					&& errors.length === 1
					&& confirmationError?.code === 'BLANK_TYPE_CONFIRMATION_REQUIRED'
					&& Type.isPlainObject(confirmationError.customData)
					&& Type.isBoolean(confirmationError.customData.hasPlaceholders)
				;
			};
		}

		return this.#post('sign.api_v1.document.blank.create', data, true, suppressErrorNotification);
	}

	saveBlank(documentUid: string, blocks: []): Promise<[]>
	{
		return this.#post('sign.api_v1.document.blank.block.save', { documentUid, blocks }, false);
	}

	loadBlocksData(documentUid: string, blocks: []): Promise<BlockData>
	{
		return this.#post('sign.api_v1.document.blank.block.loadData', { documentUid, blocks });
	}

	changeBlank(
		uid: string,
		blankId: number,
		copyBlocksFromPreviousBlank: boolean = false,
		autoDetectType: boolean = false,
	): Promise<{ uid: string; templateUid: string | null; }>
	{
		return this.#post(
			'sign.api_v1.document.changeBlank',
			{ uid, blankId, copyBlocksFromPreviousBlank, autoDetectType },
		);
	}

	changeDocumentLanguages(uid: string, lang: string): Promise
	{
		return this.#post('sign.api_v1.document.changeDocumentLanguages', { uid, lang });
	}

	changeRegionDocumentType(uid: string, type: string): Promise<{ status: string; data: []; errors: string[]; }>
	{
		return this.#post('sign.api_v1.document.modifyRegionDocumentType', { uid, type });
	}

	changeSenderDocumentType(uid: string, initiatedByType: string): Promise<
		{ status: string; data: []; errors: string[]; }>
	{
		return this.#post('sign.api_v1.document.modifyInitiatedByType', { uid, initiatedByType });
	}

	changeExternalId(
		uid: string,
		id: string,
		sourceType: ?string,
		hcmLinkSettingId: ?number,
	): Promise<{ status: string; data: []; errors: string[]; }>
	{
		return this.#post('sign.api_v1.document.modifyExternalId', { uid, id, sourceType, hcmLinkSettingId });
	}

	changeExternalDate(
		uid: string,
		externalDate: string,
		sourceType: ?string,
		hcmLinkSettingId: ?number,
	): Promise<{ status: string; data: []; errors: string[]; }>
	{
		return this.#post('sign.api_v1.document.modifyExternalDate', { uid, externalDate, sourceType, hcmLinkSettingId });
	}

	changeIntegrationId(uid: string, integrationId: number | null = null): Promise<{
		status: string;
		data: [];
		errors: string[];
	}>
	{
		return this.#post('sign.api_v1.document.modifyIntegrationId', { uid, integrationId });
	}

	loadDocument(uid: string): Promise<LoadedDocumentData>
	{
		return this.#post('sign.api_v1.document.load', { uid });
	}

	loadDocumentsByTemplateIds(templateIds: number[]): Promise<LoadedDocumentData[]>
	{
		return this.#post('sign.api_v1.document.loadByTemplateIds', { templateIds });
	}

	getDocumentPreviewUrl(uid: string): Promise<{url: string;}>
	{
		return this.#post('sign.api_v1.document.getDocumentPreviewUrl', { uid });
	}

	loadDocumentById(id: number): Promise<LoadedDocumentData>
	{
		return this.#post('sign.api_v1.document.loadById', { id });
	}

	configureDocument(uid: string): Promise<[]>
	{
		return this.#post('sign.api_v1.document.configure', { uid });
	}

	configureDocumentGroup(groupId: number): Promise<[]>
	{
		return this.#post('sign.api_v1.b2e.document.group.configure', { groupId });
	}

	loadBlocksByDocument(documentUid: string): Promise<Array<LoadedBlock>>
	{
		return this.#post('sign.api_v1.document.blank.block.loadByDocument', {
			documentUid,
		});
	}

	startSigning(uid: string): Promise<[]>
	{
		return this.#post('sign.api_v1.document.signing.start', { uid });
	}

	addMember(
		documentUid: string,
		entityType: string,
		entityId: number,
		party: number,
		presetId: number,
	): Promise<{ uid: string; }>
	{
		return this.#post('sign.api_v1.document.member.add', {
			documentUid,
			entityType,
			entityId,
			party,
			presetId,
		});
	}

	removeMember(uid: string): Promise<[]>
	{
		return this.#post('sign.api_v1.document.member.remove', { uid });
	}

	loadMembers(documentUid: string): Promise<Array<LoadedMember>>
	{
		return this.#post('sign.api_v1.document.member.load', { documentUid });
	}

	modifyCommunicationChannel(
		uid: string,
		channelType: string,
		channelValue: string,
	): Promise<[]>
	{
		return this.#post('sign.api_v1.document.member.modifyCommunicationChannel', {
			uid,
			channelType,
			channelValue,
		});
	}

	loadCommunications(uid: String): Promise<Array<Communication>>
	{
		return this.#post('sign.api_v1.document.member.loadCommunications', { uid });
	}

	modifyTitle(uid: string, title: string): Promise<{ blankTitle: string }>
	{
		return this.#post('sign.api_v1.document.modifyTitle', {
			uid,
			title,
		});
	}

	modifyInitiator(uid: string, initiator: string): Promise<[]>
	{
		return this.#post('sign.api_v1.document.modifyInitiator', {
			uid,
			initiator,
		});
	}

	modifyInviteMessage(uid: string, message: string | null): Promise<ModifyInviteMessageResponse>
	{
		const data: ModifyInviteMessageRequest = { uid, message };

		return this.#post('sign.api_v1.document.modifyInviteMessage', data);
	}

	modifyInviteMessageForDocuments(
		documentIds: Array<number>,
		message: string | null,
	): Promise<ModifyInviteMessageResponse>
	{
		const data: ModifyDocumentsInviteMessageRequest = { documentIds, message };

		return this.#post('sign.api_v1.b2e.document.group.modifyInviteMessage', data);
	}

	modifyLanguageId(uid: string, langId: string): Promise
	{
		return this.#post('sign.api_v1.document.modifyLangId', {
			uid,
			langId,
		});
	}

	modifyDateSignUntil(uid: string, timestamp: number): Promise<{ uid: string; dateSignUntil: string; }>
	{
		return this.#post('sign.api_v1.document.modifyDateSignUntil', {
			uid,
			dateSignUntilTs: timestamp,
		});
	}

	modifyReminderTypeForMemberRole(documentUid: string, memberRole: string, reminderType: string): Promise
	{
		return this.#post('sign.api_v1.b2e.member.reminder.set', {
			documentUid,
			memberRole,
			type: reminderType,
		});
	}

	sendReminder(documentUid: string, memberUids: string[]): Promise<{
		all?: number;
		sent?: number;
		skipped?: number;
		failed?: number;
		disabledUntilByMemberUid?: { [memberUid: string]: number };
	}>
	{
		return this.#post('sign.api_v1.b2e.member.reminder.send', {
			documentUid,
			memberUids,
		});
	}

	loadLanguages(): Promise
	{
		return this.#post('sign.api_v1.document.loadLanguage');
	}

	refreshEntityNumber(documentUid: string): Promise<[]>
	{
		return this.#post('sign.api_v1.document.refreshEntityNumber', {
			documentUid,
		});
	}

	changeDomain(): Promise
	{
		return this.#post('sign.api_v1.portal.changeDomain');
	}

	loadRestrictions(): Promise<Restrictions>
	{
		return this.#post('sign.api_v1.portal.hasRestrictions');
	}

	saveStamp(
		memberUid: String,
		fileId: string,
		notifyError: boolean = true,
	): Promise<{ id: number; srcUri: string; }>
	{
		return this.#post('sign.api_v1.document.member.saveStamp', {
			memberUid, fileId,
		}, notifyError);
	}

	setupB2eParties(
		documentUid: string,
		representativeId: number,
		members: Array<SetupMember>,
		excludeRejected: boolean = true,
	): Promise
	{
		return this.#post('sign.api_v1.document.member.setupB2eParties', {
			documentUid, representativeId, members, excludeRejected,
		});
	}

	/**
	 * Whether the chosen signing method may be used by the chosen representative. Asked on the step of
	 * the wizard where both are chosen, so that a refusal is shown while the person is on the screen;
	 * the action that stores the parties makes the same check on its own.
	 */
	checkRepresentativeSigningMethod(
		documentUid: string,
		representativeId: number,
		signingMethod: string,
		representativeEntityType: string,
	): Promise
	{
		return this.#post('sign.api_v1.document.member.checkRepresentativeSigningMethod', {
			documentUid, representativeId, signingMethod, representativeEntityType,
		});
	}

	syncB2eMembersWithDepartments(
		documentUid: string,
		currentParty: number,
		excludeRejected: boolean = true,
	): Promise<{ syncFinished: boolean }>
	{
		return this.#post('sign.api_v1.document.member.syncB2eMembersWithDepartments', {
			documentUid, currentParty, excludeRejected,
		});
	}

	getUniqUserCountForMembers(
		members: Array<CountMember>,
		excludeRejected: boolean = true,
	): Promise<{ count: number, totalCount: number, excludedCount: number }>
	{
		return this.#post('sign.api_v1.document.member.getUniqSignersCount', {
			members, excludeRejected,
		});
	}

	getUniqUserCountForDocument(
		documentUid: string,
		excludeRejected: boolean = true,
	): Promise<{ count: number }>
	{
		return this.#post('sign.api_v1.document.member.getUniqSignersCountForDocument', {
			documentUid, excludeRejected,
		});
	}

	getDepartmentsForDocument(
		documentUid: string,
		page: number,
		pageSize: number,
	): Promise<{ departments: [{ id: number, name: string }] }>
	{
		return this.#post('sign.api_v1.document.member.getDepartmentsForDocument', {
			documentUid, page, pageSize,
		});
	}

	getMembersForDocument(
		documentUid: string,
		page: number,
		pageSize: number,
		role: MemberRoleType = MemberRole.signer,
	): Promise<{ members: [{ memberId: number, userId: number, name: string, avatar: ?string, profileUrl: string }] }>
	{
		return this.#post('sign.api_v1.document.member.getMembersForDocument', {
			documentUid, role, page, pageSize,
		});
	}

	updateChannelTypeToB2eMembers(
		membersUids: Array<string>,
		channelType: string,
	): Promise
	{
		return this.#post('sign.api_v1.b2e.member.communication.updateMembersChannelType', {
			members: membersUids,
			channelType,
		});
	}

	loadB2eCompanyList(
		forDocumentInitiatedByType: string | null = null,
	): Promise<B2eCompanyList>
	{
		return this.#post('sign.api_v1.integration.crm.b2ecompany.list', { forDocumentInitiatedByType });
	}

	modifyB2eCompany(documentUid: string, companyUid: string, companyEntityId: number): Promise
	{
		return this.#post('sign.api_v1.document.modifyCompany', {
			documentUid, companyUid, companyEntityId,
		});
	}

	modifyB2eDocumentScheme(uid: string, scheme: string): Promise
	{
		return this.#post('sign.api_v1.document.modifyScheme', {
			uid, scheme,
		});
	}

	loadB2eAvaialbleSchemes(documentUid: string): Promise
	{
		return this.#post('sign.api_v1.b2e.scheme.load', {
			documentUid,
		});
	}

	deleteB2eCompany(id: string): Promise
	{
		return this.#post('sign.api_v1.integration.crm.b2ecompany.delete', {
			id,
		});
	}

	getLinkForSigning(memberId: number, notifyError: boolean = true): Promise<{
		uri: string,
		requireBrowser: boolean,
		mobileAllowed: boolean,
		employeeData: Object
	}>
	{
		return this.#post('sign.api_v1.b2e.member.link.getLinkForSigning', {
			memberId,
		}, notifyError);
	}

	memberLoadReadyForMessageStatus(memberIds: Array<number>): Promise
	{
		return this.#post('sign.api_v1.document.send.getMembersForResend', {
			memberIds,
		});
	}

	memberResendMessage(memberIds: Array<number>): Promise
	{
		return this.#post('sign.api_v1.document.send.resendMessage', {
			memberIds,
		});
	}

	getBlankById(id: number): Promise<{ id: number, title: string, scenario: string }>
	{
		return this.#post('sign.api_v1.document.blank.getById', { id });
	}

	getBlankDownloadUrlByDocument(documentId: number): string
	{
		return `/bitrix/services/main/ajax.php?action=sign.api_v1.document.blank.downloadByDocument&documentId=${documentId}`;
	}

	registerB2eCompany(
		providerCode: string,
		taxId: string,
		companyId: string,
		externalProviderId: ?string,
	): Promise<{ id: number }>
	{
		return this.#post('sign.api_v1.integration.crm.b2ecompany.register', {
			providerCode, taxId, companyId, externalProviderId,
		});
	}

	setDecisionToSesB2eAgreement(): Promise<{ decision: string }>
	{
		return this.#post('sign.api_v1.b2e.member.communication.setAgreementDecision', {});
	}

	createDocumentChat(chatType: number, documentId: number): Promise<{ chatId: number }>
	{
		return this.#post('sign.api_v1.integration.im.groupChat.createDocumentChat', {
			chatType, documentId,
		});
	}

	createDocumentChatByEntity(chatType: number, entityId: number): Promise<{ chatId: number }>
	{
		return this.#post('sign.api_v1.integration.im.groupChat.createDocumentChatByEntity', {
			chatType, entityId,
		});
	}

	getDocumentFillAndStartProgress(uid: string): Promise<{ completed: boolean, progress: Number }>
	{
		return this.#post('sign.api_v1.document.getFillAndStartProgress', { uid });
	}

	getDocumentGroupFillAndStartProgress(groupId: number): Promise<{ completed: boolean, progress: Number }>
	{
		return this.#post('sign.api_v1.b2e.document.group.getFillAndStartProgress', { groupId });
	}

	async getDocumentGroupPlaceholderValidationStatus(groupId: number): Promise<{ ready: boolean }>
	{
		const result = await this.#post(
			'sign.api_v1.b2e.document.group.getPlaceholderValidationStatus',
			{ groupId },
			false,
		);

		return this.#normalizePlaceholderValidationStatus(result);
	}

	async validateDocumentGroupPlaceholders(groupId: number): Promise<ValidatePlaceholdersResult>
	{
		const result = await this.#post(
			'sign.api_v1.b2e.document.group.validatePlaceholders',
			{ groupId },
			false,
		);
		if (!Type.isBoolean(result?.hasUnsupported))
		{
			throw result;
		}

		return result;
	}

	getMember(uid: string): Promise<{ id: number, uid: string, status: MemberStatusType }>
	{
		return this.#post('sign.api_v1.document.member.get', { uid });
	}

	createDocumentsGroup(): Promise<{ groupId: number }>
	{
		return this.#post('sign.api_v1.b2e.document.group.create');
	}

	/**
	 * Partial success is a regular answer: check `items[].success`, not the whole call.
	 * Automatic detection groups images into one document and determines each blank's mode on the server.
	 */
	addDocumentsToGroup(
		files: string[],
		groupId: number = 0,
		hasPlaceholders: boolean = false,
		initiatedByType: ?DocumentInitiatedType = null,
		autoDetectType: boolean = false,
	): Promise<AddGroupDocumentsResponse>
	{
		return this.#post(
			'sign.api_v1.b2e.document.group.addDocuments',
			{ files, groupId, hasPlaceholders, initiatedByType, autoDetectType },
		);
	}

	removeDocument(uid: string): Promise<Array>
	{
		return this.#post('sign.api_v1.document.remove', { uid });
	}

	annulMember(uid: string, annul: boolean): Promise<Object>
	{
		return this.#post('sign.api_v1.document.member.annul', { uid, annul });
	}

	annulMembersBatch(uids: string[], annul: boolean): Promise<{
		changed: number,
		unchanged: number,
		forbidden: number,
	}>
	{
		return this.#post('sign.api_v1.document.member.annulBatch', { uids, annul });
	}

	approveDocumentProcessing(documentUid: string): Promise<[]>
	{
		return this.#post(
			'sign.api_v1.b2e.document.processing.approve',
			{ uid: documentUid },
			true,
			isAnsweredByDecisionDialog,
		);
	}

	cancelDocumentProcessing(documentUid: string, reason: string): Promise<[]>
	{
		return this.#post(
			'sign.api_v1.b2e.document.processing.cancel',
			{ uid: documentUid, reason },
			true,
			isAnsweredByDecisionDialog,
		);
	}

	modifyProcessingSettings(documentUid: string, settings: ProcessingSettingsRequest): Promise<[]>
	{
		const {
			processingMethod,
			responsibleEntityType = null,
			responsibleEntityId = null,
			taskEnabled = false,
			taskDeadlineDays = null,
		} = settings;

		return this.#post('sign.api_v1.b2e.document.processing.modifySettings', {
			uid: documentUid,
			processingMethod,
			responsibleEntityType,
			responsibleEntityId,
			taskEnabled,
			taskDeadlineDays: taskDeadlineDays || null,
		});
	}

	attachGroupToDocument(documentUid: string, groupId: number): Promise<Array>
	{
		return this.#post('sign.api_v1.b2e.document.group.attach', { documentUid, groupId });
	}

	getDocumentListInGroup(groupId: string, notifyError: boolean = true): Promise
	{
		return this.#post('sign.api_v1.b2e.document.group.documentList', { groupId }, notifyError);
	}

	changeTemplateVisibility(templateId: number, visibility: string): Promise<Object>
	{
		return this.#post('sign.api_v1.b2e.document.template.changeVisibility', { templateId, visibility });
	}

	deleteTemplate(templateId: number): Promise<void>
	{
		return this.#post('sign.api_v1.b2e.document.template.delete', { templateId });
	}

	copyTemplate(templateId: number): Promise<void>
	{
		return this.#post('sign.api_v1.b2e.document.template.copy', { templateId });
	}

	checkCompanyHrIntegration(id: number): Promise<Array<{
		id: number,
		title: string,
		availableSettings: { documentType: [], externalId: [], date: [] },
	}>>
	{
		return this.#post('sign.api_v1.integration.humanresources.hcmLink.checkCompany', { id });
	}

	checkNotMappedMembersHrIntegration(
		documentUid: string,
	): Promise<HcmLinkNotMappedUsersData>
	{
		return this.#post('sign.api_v1.integration.humanresources.hcmLink.loadNotMappedMembers', { documentUid });
	}

	getMultipleVacancyMemberHrIntegration(documentUid: string): Promise<HcmLinkMultipleVacancyEmployeesLoadData>
	{
		return this.#post('sign.api_v1.integration.humanresources.hcmLink.loadMultipleVacancyEmployee', { documentUid });
	}

	saveEmployeesForSignProcess(data: EmployeeSaveData): Promise<[]>
	{
		return this.#post('sign.api_v1.integration.humanresources.hcmLink.saveSelectedEmployees', data);
	}

	changeEditorStepVisibility(isSkipEditStep: boolean): Promise<Array<{ isSkipEditStep: boolean }>>
	{
		return this.#post('sign.api_v1.b2e.wizardOptions.changeEditorStepVisibility', { isSkipEditStep });
	}

	changeHcmLinkDocumentType(uid: string, hcmLinkSettingId: number | null): Promise<[]>
	{
		return this.#post('sign.api_v1.document.modifyHcmLinkDocumentType', { uid, hcmLinkSettingId });
	}

	getManyDocumentFillAndStartProgress(ids: number[]): Promise<{ completed: boolean, progress: Number }>
	{
		return this.#post('sign.api_v1.document.getManyFillAndStartProgress', { ids });
	}

	checkNotMappedMembersHrIntegrationByDocuments(documentUids: string[]): Promise<HcmLinkNotMappedUsersData[]>
	{
		return this.#post('sign.api_v1.integration.humanresources.hcmLink.loadBulkNotMappedMembers', { documentUids });
	}

	loadBulkMultipleVacancyMemberHrIntegrations(
		documentUids: string[],
	): Promise<HcmLinkMultipleVacancyEmployeesLoadData[]>
	{
		return this.#post('sign.api_v1.integration.humanresources.hcmLink.loadBulkMultipleVacancyEmployee', { documentUids });
	}

	hasSignedDocuments(): Promise<{ hasSignedDocuments: boolean }>
	{
		return this.#post('sign.api_v1.b2e.onboarding.hasSignedDocuments', {});
	}

	hideOnboardingSigningBanner(): Promise<void>
	{
		return this.#post('sign.api_v1.b2e.onboarding.hideOnboardingSigningBanner', {});
	}
}
