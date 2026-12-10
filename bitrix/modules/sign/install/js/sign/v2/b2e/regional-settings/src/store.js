import { DateTimeFormat } from 'main.date';
import { defineStore } from 'ui.vue3.pinia';
import type { DocumentSettings } from './types';
import type { DocumentDetails } from 'sign.v2.document-setup';
import { Api } from 'sign.v2.api';

export type RegionalSettingsStoreState = {
	companyId: null | number,
	isIntegrationEnabled: boolean,
	isIntegrationVisible: boolean,
	hcmLinkCompanyId: null,
	hcmLinkAvailableSettings: {
		documentTypeList: Array<{ id: number, title: string }>,
		externalIdTypeList: Array<{ id: number, title: string }>,
		dateTypeList: Array<{ id: number, title: string }>,
	},
	documentTypeList: Array<{ code: string, description: string }>,
	documentSettingsMap: Map<string, DocumentSettings>,
	currentDocumentUid: string | null,
	documentsGroup: Map<string, DocumentDetails>,
	previewUrlList: Map<string, string>,
	previewUrlLoadQueue: Array<string>,
	previewUrlLoadWorkerCount: number,
	previewUrlLoadAttempts: Map<string, number>,
	previewUrlLoadGeneration: Map<string, number>,
	previewUrlLoading: Map<string, true>,
	previewUrlAwaitingPages: Map<string, true>,
};

export type RegionalSettingsStoreInitOptions = {
	documentTypeList: Array<{ id: string, title: string }>
}

// preview generation shares php-fpm workers with the signing service, so keep the pool small
const previewUrlLoadWorkerLimit = 2;
// A failed request is repeated, but only so many times: a document whose preview keeps failing must
// not send the queue round in circles for the rest of the session.
const previewUrlLoadAttemptLimit = 2;

function withPreviewCacheBust(url: string, blankId: ?number): string
{
	if (!url)
	{
		return '';
	}

	const version = typeof blankId === 'number' && blankId > 0 ? blankId : Date.now();
	const separator = url.includes('?') ? '&' : '?';

	return `${url}${separator}signPreview=${version}`;
}

export const DefaultDocumentSettings: DocumentSettings = {
	date: {
		sourceType: 'manual',
		value: new Date(),
		hcmLinkSettingId: null,
	},
	externalId: {
		sourceType: 'manual',
		value: null,
		hcmLinkSettingId: null,
	},
	hcmLinkDocumentTypeSettingId: null,
	documentType: null,
};

export const useRegionalSettingsStore = defineStore('sign-b2e-regional-settings-store', {
	state: (): RegionalSettingsStoreState => ({
		currentDocumentUid: null,
		companyId: null,
		isIntegrationEnabled: false,
		isIntegrationVisible: true,
		documentTypeList: [],
		hcmLinkCompanyId: null,
		hcmLinkAvailableSettings: {
			documentTypeList: [],
			externalIdTypeList: [],
			dateTypeList: [],
		},
		documentSettingsMap: new Map(),
		documentsGroup: new Map(),
		previewUrlList: new Map(),
		previewUrlLoadQueue: [],
		previewUrlLoadWorkerCount: 0,
		previewUrlLoadAttempts: new Map(),
		previewUrlLoadGeneration: new Map(),
		previewUrlLoading: new Map(),
		previewUrlAwaitingPages: new Map(),
	}),
	getters: {
		currentDocumentSettings(state): DocumentSettings
		{
			if (!state.currentDocumentUid || !state.documentSettingsMap.has(state.currentDocumentUid))
			{
				return DefaultDocumentSettings;
			}

			return state.documentSettingsMap.get(state.currentDocumentUid);
		},
	},
	actions: {
		init(options: RegionalSettingsStoreInitOptions): void
		{
			this.documentTypeList = options.documentTypeList;
		},
		updateDocumentsGroup(documentsGroup: Map<string, DocumentDetails>): void
		{
			const documentsToDelete = [...this.documentsGroup.keys()].filter((key) => !documentsGroup.has(key));
			documentsToDelete.forEach((key): void => {
				this.documentsGroup.delete(key);
				this.documentSettingsMap.delete(key);
			});

			for (const [uid, documentDetail] of documentsGroup)
			{
				const documentDetailPrevious = this.documentsGroup.has(uid) ? this.documentsGroup.get(uid) : {};

				if (documentDetail.previewUrl === null)
				{
					this.invalidateDocumentPreview(uid);
				}

				this.documentsGroup.set(uid, {
					...documentDetailPrevious,
					...documentDetail,
				});
				if (this.documentSettingsMap.has(uid))
				{
					continue;
				}

				const settings = {
					date: {
						sourceType: documentDetail.externalDateCreateSourceType,
						hcmLinkSettingId: documentDetail.hcmLinkDateSettingId,
						value: documentDetail.externalDateCreate ? new Date(documentDetail.externalDateCreate) : new Date(),
					},
					externalId: {
						sourceType: documentDetail.externalIdSourceType,
						hcmLinkSettingId: documentDetail.hcmLinkExternalIdSettingId,
						value: documentDetail.externalId,
					},
					hcmLinkDocumentTypeSettingId: documentDetail.hcmLinkDocumentTypeSettingId,
					documentType: documentDetail.regionDocumentType,
				};

				this.documentSettingsMap.set(uid, settings);
				if (this.hcmLinkCompanyId === null)
				{
					this.modifyHcmLinkCompanyId(documentDetail.hcmLinkCompanyId);
				}
			}

			if (documentsToDelete.includes(this.currentDocumentUid))
			{
				this.currentDocumentUid = null;
			}

			const documentsToAdd = [...documentsGroup.keys()].filter((key) => !this.documentSettingsMap.has(key));
			documentsToAdd.forEach((key) => {
				this.documentSettingsMap.set(key, {
					...DefaultDocumentSettings,
					documentType: this.documentTypeList[0].code ?? null,
				});
			});

			if (this.currentDocumentUid === null)
			{
				this.currentDocumentUid = documentsToAdd[0] ?? null;
			}
		},
		modifyHcmLinkCompanyId(id: number | null): void
		{
			if (id === null)
			{
				for (const [uid, settings] of this.documentSettingsMap)
				{
					this.documentSettingsMap.set(uid, {
						...settings,
						date: {
							...settings.date,
							sourceType: 'manual',
							hcmLinkSettingId: null,
						},
						externalId: {
							...settings.externalId,
							sourceType: 'manual',
							hcmLinkSettingId: null,
						},
						hcmLinkDocumentTypeSettingId: null,
					});
				}
			}
			this.hcmLinkCompanyId = id;
		},
		modifyAvailableHcmLinkSettings(settings: RegionalSettingsStoreState['hcmLinkAvailableSettings']): void
		{
			this.hcmLinkAvailableSettings = settings;
			const documentUids = [...this.documentSettingsMap.keys()];

			documentUids.forEach((uid: string) => {
				if (!this.documentSettingsMap.has(uid))
				{
					return;
				}

				const stored = this.documentSettingsMap.get(uid);
				if (!this.documentsGroup.has(uid))
				{
					return;
				}

				const documentDetails = this.documentsGroup.get(uid);

				if (documentDetails.hcmLinkCompanyId === this.hcmLinkCompanyId)
				{
					return;
				}

				this.documentSettingsMap.set(uid, {
					...stored,
					date: {
						...stored.date,
						hcmLinkSettingId: settings?.dateTypeList[0]?.id ?? null,
					},
					externalId: {
						...stored.externalId,
						hcmLinkSettingId: settings?.externalIdTypeList[0]?.id ?? null,
					},
					hcmLinkDocumentTypeSettingId: null,
				});
			});
		},
		modifyCurrentDocumentSettings(settings: Partial<DocumentSettings>): void
		{
			if (!this.currentDocumentUid)
			{
				return;
			}

			const storedSettings = this.documentSettingsMap.get(this.currentDocumentUid);
			this.documentSettingsMap.set(this.currentDocumentUid, {
				...storedSettings,
				...settings,
			});
		},
		invalidateDocumentPreview(uid: string): void
		{
			if (!uid)
			{
				return;
			}

			// Keep the last URL for display: the loader covers the thumbnail until the new one arrives.
			this.previewUrlLoading.set(uid, true);
			this.previewUrlLoadQueue = this.previewUrlLoadQueue.filter((queuedUid) => queuedUid !== uid);
			this.previewUrlLoadAttempts.delete(uid);
			this.previewUrlLoadGeneration.set(
				uid,
				(this.previewUrlLoadGeneration.get(uid) ?? 0) + 1,
			);
		},
		beginDocumentPreviewReload(uid: string): void
		{
			if (!uid)
			{
				return;
			}

			// Pages and the mini-preview share the same blank rebuild: hold the loader until pages
			// finish and reloadDocumentPreview runs, even if an early URL fetch returns sooner.
			this.previewUrlAwaitingPages.set(uid, true);
			this.previewUrlLoading.set(uid, true);
		},
		reloadDocumentPreview(uid: string): void
		{
			if (!uid || !this.documentsGroup.has(uid))
			{
				return;
			}

			this.previewUrlAwaitingPages.delete(uid);
			this.invalidateDocumentPreview(uid);
			this.requestDocumentPreviewUrls([uid]);
		},
		requestDocumentPreviewUrls(uidList: Array<string>): void
		{
			for (const uid of uidList)
			{
				const hasReadyUrl = Boolean(this.previewUrlList.get(uid));
				const isLoading = this.previewUrlLoading.has(uid);
				if (
					this.previewUrlLoadQueue.includes(uid)
					|| (this.previewUrlLoadAttempts.get(uid) ?? 0) >= previewUrlLoadAttemptLimit
					|| (hasReadyUrl && !isLoading)
				)
				{
					continue;
				}

				this.previewUrlLoadQueue.push(uid);
			}

			while (
				this.previewUrlLoadWorkerCount < previewUrlLoadWorkerLimit
				&& this.previewUrlLoadWorkerCount < this.previewUrlLoadQueue.length
			)
			{
				this.previewUrlLoadWorkerCount++;
				void this.loadNextDocumentPreviewUrl();
			}
		},
		async loadNextDocumentPreviewUrl(): Promise<void>
		{
			const uid = this.previewUrlLoadQueue.shift();
			if (uid === undefined)
			{
				this.previewUrlLoadWorkerCount--;

				return;
			}

			if (this.documentsGroup.has(uid))
			{
				await this.loadDocumentPreviewUrl(uid);
			}

			await this.loadNextDocumentPreviewUrl();
		},
		async loadDocumentPreviewUrl(uid: string): Promise<void>
		{
			const hasReadyUrl = Boolean(this.previewUrlList.get(uid));
			const isLoading = this.previewUrlLoading.has(uid);
			if (hasReadyUrl && !isLoading)
			{
				return;
			}

			const generation = this.previewUrlLoadGeneration.get(uid) ?? 0;
			this.previewUrlLoading.set(uid, true);
			this.previewUrlLoadAttempts.set(uid, (this.previewUrlLoadAttempts.get(uid) ?? 0) + 1);

			try
			{
				const data = await new Api().getDocumentPreviewUrl(uid);
				if ((this.previewUrlLoadGeneration.get(uid) ?? 0) !== generation)
				{
					return;
				}

				this.previewUrlList.set(uid, withPreviewCacheBust(data?.url ?? '', this.documentsGroup.get(uid)?.blankId));
				if (!this.previewUrlAwaitingPages.has(uid))
				{
					this.previewUrlLoading.delete(uid);
				}
			}
			catch
			{
				if ((this.previewUrlLoadGeneration.get(uid) ?? 0) !== generation)
				{
					return;
				}

				// otherwise it would never be asked for again and the document would stay without
				// a preview until the page is reloaded. The attempt limit ends the line.
				if ((this.previewUrlLoadAttempts.get(uid) ?? 0) < previewUrlLoadAttemptLimit)
				{
					this.previewUrlLoadQueue.push(uid);
				}
				else if (!this.previewUrlAwaitingPages.has(uid))
				{
					this.previewUrlLoading.delete(uid);
				}
			}
		},
		setDocumentSettings(uid: string, settings: DocumentSettings): void
		{
			if (!uid)
			{
				return;
			}

			if (!this.documentSettingsMap.has(uid))
			{
				return;
			}

			const storedSettings = this.documentSettingsMap.get(uid);
			this.documentSettingsMap.set(uid, {
				...storedSettings,
				...settings,
			});
		},
		async save(): Promise<void>
		{
			const api = new Api();

			const documentUids = [...this.documentSettingsMap.keys()];
			let hasError = false;
			let firstError = null;

			await Promise.all(documentUids.map(async (uid: string) => {
				try
				{
					await api.changeIntegrationId(uid, this.hcmLinkCompanyId);

					const { documentType, externalId, date, hcmLinkDocumentTypeSettingId } = this.documentSettingsMap.get(uid);
					let dateValue = date.value;
					if (date.value)
					{
						dateValue = DateTimeFormat.format(DateTimeFormat.getFormat('SHORT_DATE_FORMAT'), date.value);
					}

					await api.changeRegionDocumentType(uid, documentType);

					if (this.isIntegrationVisible)
					{
						await api.changeHcmLinkDocumentType(uid, hcmLinkDocumentTypeSettingId);
						await api.changeExternalDate(uid, dateValue, date.sourceType, date.hcmLinkSettingId);
						await api.changeExternalId(uid, externalId.value, externalId.sourceType, externalId.hcmLinkSettingId);
					}
				}
				catch (error)
				{
					if (!hasError)
					{
						hasError = true;
						firstError = error;
					}
				}
			}));

			if (hasError)
			{
				throw firstError;
			}
		},
	},
});
