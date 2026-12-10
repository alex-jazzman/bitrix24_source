import { Extension } from 'main.core';
import { Api } from 'sign.v2.api';
import type { LoadedDocumentData, PreviewResponse, TemplateCreatedDocument } from 'sign.v2.api';
import { BitrixVue, VueCreateAppResult } from 'ui.vue3';
import { UserPartyApp } from './app';
import {
	UserParty,
	type PreselectedSignerEntity,
	type UserPartyRecipientSelection,
} from 'sign.v2.b2e.user-party';
import { useDocumentTemplateFillingStore } from 'sign.v2.b2e.sign-settings-templates';

import './style.css';

type DocumentTemplateUserPartyOptions = {
	handOutEnabled?: boolean,
	templateIds?: number[],
};

type DocumentTemplateUserPartyDependencies = {
	api?: Api,
	userParty?: UserParty,
	region?: string,
	signersLimitCount?: number | null,
	getCreatedDocuments?: () => TemplateCreatedDocument[],
	createApp?: (component: Object, options: Object) => VueCreateAppResult,
};

export class DocumentTemplateUserParty
{
	#app: VueCreateAppResult | null;
	#vueApp: Object | null;
	#container: HTMLElement;
	#userParty: UserParty;
	#store: Object;
	#api: Api;
	#handOutEnabled: boolean = false;
	#templateIds: number[] = [];
	#dependencies: DocumentTemplateUserPartyDependencies;

	constructor(
		store: ?Object = null,
		preselectedSigners: ?Array<PreselectedSignerEntity> = null,
		options: DocumentTemplateUserPartyOptions = {},
		dependencies: DocumentTemplateUserPartyDependencies = {},
	)
	{
		this.#dependencies = dependencies;
		const b2eSignersLimitCount = dependencies.signersLimitCount ?? this.#getB2eSignersCountLimit();
		const region = dependencies.region ?? this.#getRegion();

		this.#store = store;
		this.#handOutEnabled = options.handOutEnabled === true;
		this.#templateIds = [...(options.templateIds ?? [])];
		this.#userParty = dependencies.userParty ?? new UserParty({
			mode: 'edit',
			b2eSignersLimitCount,
			region,
			preselectedSigners,
			handOutEnabled: this.#handOutEnabled,
		});
		this.#api = dependencies.api ?? new Api();

		if (this.#handOutEnabled && this.#templateIds.length > 0)
		{
			void this.#userParty.setHandOutContext({ templateIds: this.#templateIds });
		}
	}

	#createApp(container: HTMLElement): void
	{
		const createApp = this.#dependencies.createApp ?? BitrixVue.createApp;
		this.#app = createApp(UserPartyApp, {
			userParty: this.#userParty,
			region: this.#getRegion(),
		});
		this.#app.use(this.#store);
		this.#vueApp = this.#app.mount(container);
	}

	async syncMembers(): Promise<void>
	{
		const storeDocuments = this.#getCreatedDocuments();
		const ids = storeDocuments.map((value: TemplateCreatedDocument) => value.document.id);
		const selection = this.getRecipientSelection();
		const signers = selection?.signers ?? this.#userParty.getEntities();
		if (selection?.enabled === true && signers.length === 0)
		{
			return;
		}

		const {
			shouldCheckDepartmentsSync,
			documents,
		} = await this.#api.template.setupSigners(
			ids,
			signers,
			this.#userParty.isRejectExcludedEnabled(),
		);

		this.#updatePartiesCountInStore(documents); // can rid of this if make syncDepartmentForSigners method
		if (shouldCheckDepartmentsSync)
		{
			await this.#waitForDepartmentSync();
		}
	}

	#updatePartiesCountInStore(documents: LoadedDocumentData[]): void
	{
		this.#getCreatedDocuments()
			.forEach((templateCreatedDocument: TemplateCreatedDocument) => {
				const storeDocument = templateCreatedDocument.document;
				const id = storeDocument.id;
				const document = documents.find(
					(value: LoadedDocumentData) => value.id === id,
				);
				if (!document)
				{
					throw new Error('Created document not found in update parties documents');
				}

				storeDocument.parties = document.parties;
			});
	}

	async #waitForDepartmentSync(): Promise<void>
	{
		const createdDocuments = this.#getCreatedDocuments();

		const syncMemberPromises = createdDocuments.map(
			(value: TemplateCreatedDocument) => this.#syncMembersWithDepartments(value.document.uid, value.document.parties),
		);

		await Promise.all(syncMemberPromises);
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

	getLayout(): HTMLElement
	{
		if (this.#container)
		{
			return this.#container;
		}

		this.#container = BX.Tag.render`<div></div>`;
		this.#createApp(this.#container);

		return this.#container;
	}

	validate(): boolean
	{
		if (!this.#userParty.validate())
		{
			return false;
		}

		const limit = this.#getB2eSignersCountLimit();
		if (limit > 0 && this.#userParty.getUniqueUsersCount() > limit)
		{
			top.BX.UI.InfoHelper.show('limit_office_e_signature');

			return false;
		}

		return true;
	}

	async setCreatedDocumentIds(documentIds: number[]): Promise<void>
	{
		if (!this.#handOutEnabled)
		{
			return;
		}

		await this.#userParty.setHandOutContext({ documentIds: [...documentIds] });
	}

	getRecipientSelection(): ?UserPartyRecipientSelection
	{
		return this.#handOutEnabled ? this.#userParty.getRecipientSelection() : null;
	}

	getRecipientPreview(): ?PreviewResponse
	{
		return this.#handOutEnabled ? this.#userParty.getRecipientPreview() : null;
	}

	#getCreatedDocuments(): TemplateCreatedDocument[]
	{
		return this.#dependencies.getCreatedDocuments?.()
			?? useDocumentTemplateFillingStore().createdDocuments
		;
	}

	#getB2eSignersCountLimit(): number | null
	{
		return Extension.getSettings('sign.v2.b2e.document-template-user-party').get('signersLimitCount');
	}

	#getRegion(): string
	{
		return Extension.getSettings('sign.v2.b2e.document-template-user-party').get('region');
	}

	unmount(): void
	{
		this.closeCounterGuide();
		this.#userParty.destroy();
		this.#app?.unmount();
	}

	closeCounterGuide(): void
	{
		this.#userParty.closeCounterGuide();
	}

	isRejectExcludedEnabled(): boolean
	{
		return this.#userParty.isRejectExcludedEnabled();
	}
}
