import { Page } from './components/page';
import { Loader } from './components/loader';
import { StateScreen } from './components/state-screen';
import { EventList, MEMBER_REMOVE_REQUESTED_EVENT, Status } from './types';
import { Api } from 'humanresources.hcmlink.api';
import { Toolbar } from './components/toolbar';

import { Loc, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import { LiveAnnouncer } from 'ui.a11y';

import './styles/mapper.css';

export const HumanresourcesHcmlinkMapper = {
	name: 'HumanresourcesHcmlinkMapper',

	props: {
		companyId: {
			required: true,
			type: Number,
		},
		mode: {
			required: true,
			type: String,
		},
		userIdCollection: {
			required: true,
			type: Array,
		},
		toolbarContainer: {
			required: true,
			type: String,
		},
		api: {
			required: true,
			type: Api,
		},
		documentUid: {
			required: false,
			type: String,
			default: '',
		},
		// Excluded participants whose legal data is already filled in. The set is read in sign and comes
		// here as a parameter: null means the window was not told and shows the mark to nobody.
		filledLegalDataUserIds: {
			required: false,
			type: Array,
			default: null,
		},
		removeFromSigningLabel: {
			required: false,
			type: String,
			default: '',
		},
	},

	components: {
		Page,
		Loader,
		StateScreen,
		Toolbar,
	},

	data(): Object
	{
		return {
			loading: false,
			isHideInfoAlert: true,
			pageCount: 0,
			mappingEntityCollection: [],
			userMappingSet: {},
			isJobResolved: false,
			isDone: false,
			countAllPersonsForMap: 0,
			countMappedPersons: 0,
			countUnmappedPersons: 0,
			isReadyToolbar: false,
			mappedUserIds: [],
			excludedUserIds: [],
			matchedUserIds: [],
			canManageExclusions: false,
			searchName: null,
			searchActive: false,
			lastJobFinishedAt: null,
		};
	},

	created(): void
	{
		this.jobId = null;
		this.updateJobStatusInterval = null;
		this.forceSyncPointer = this.forceSync.bind(this); // for correct sub/unsub
		this.pullUnsubscrubeCallback = null; // BX.PULL unsubscribe function

		this.createUpdateEmployeeListJob();

		EventEmitter.subscribe(EventList.HR_DATA_MAPPER_FORCE_SYNC, this.forceSyncPointer);
	},

	computed: {
		isJobPending(): boolean {
			return !this.isJobResolved && !this.isDone;
		},
		isMappingReady(): boolean {
			return this.isJobResolved && !this.isDone;
		},
		isMappingDone(): boolean {
			return this.isJobResolved && this.isDone;
		},
		isSearchEmpty(): boolean {
			return this.mappingEntityCollection.length === 0 && Boolean(this.searchName);
		},
		completedStatus(): string
		{
			return this.mode === 'direct' ? Status.done : Status.salaryDone;
		},
		documentPreparation(): Object
		{
			return {
				excludedUserIds: this.excludedUserIds,
				matchedUserIds: this.matchedUserIds,
				canManageExclusions: this.canManageExclusions,
				filledLegalDataUserIds: this.filledLegalDataUserIds,
				documentUid: this.documentUid,
				removeFromSigningLabel: this.removeFromSigningLabel,
			};
		},
	},

	watch: {
		pageCount(): void
		{
			this.loadConfig();
		},
		isMappingReady(value): void
		{
			if (value)
			{
				this.footerDisplay(true);
			}
		},
		isMappingDone(value): void
		{
			if (value)
			{
				this.footerDisplay(false);
				this.$Bitrix.eventEmitter.emit(EventList.HR_DATA_MAPPER_DONE);
			}
		},
		isSearchEmpty(value): void
		{
			this.footerDisplay(!value);
		},
	},

	mounted(): void
	{
		this.countAllPersonsForMap = this.userIdCollection.length;
		this.$nextTick(() => {
			this.isReadyToolbar = true;
		});
	},

	unmounted(): void
	{
		this.clearJobListeners();
		EventEmitter.unsubscribe(EventList.HR_DATA_MAPPER_FORCE_SYNC, this.forceSyncPointer);
	},

	methods: {
		// <editor-fold desc="External functions. Called by Mapper">
		prepareNextUsers(): void
		{
			this.$Bitrix.eventEmitter.emit(EventList.HR_DATA_MAPPER_DATA_WAS_SAVED);
			this.searchName = null;
			this.userMappingSet = {};
			this.pageCount++;
		},
		getUserMappingSet(): Set
		{
			return this.userMappingSet;
		},
		// </editor-fold>
		onCreateLink(options): void
		{
			this.userMappingSet[options.userId] = options;
		},
		onRemoveLink(options): void
		{
			if (this.userMappingSet[options.userId] !== undefined)
			{
				delete this.userMappingSet[options.userId];
			}
		},
		onCloseAlert(): void
		{
			this.api.closeInfoAlert();
		},
		/**
		 * The exclusion holds for every future document of the company, so the warning comes first and the
		 * contract is called only after the user agreed. Matching is never lost here: the action does not
		 * reach a matched participant at all.
		 */
		async onExcludeUser(userId: number): Promise<void>
		{
			if (!await this.confirmExclusion())
			{
				return;
			}

			try
			{
				const { excludedUserIds } = await this.api.addExclusions(
					{ companyId: this.companyId, userIds: [userId] },
					true,
				);

				this.excludedUserIds = [...new Set([...this.excludedUserIds, ...excludedUserIds])];

				// The only sign of success is the state the row is redrawn in, and a redrawn row is silent.
				LiveAnnouncer.announce(Loc.getMessage('HCMLINK_MAPPER_EXCLUDED_STATUS'));
			}
			catch (error)
			{
				// The transport has already named the reason; the row keeps the state it had. The reason is
				// shown in a balloon, and a balloon says nothing to a screen reader.
				LiveAnnouncer.announce(error?.errors?.[0]?.message ?? error?.message ?? '', 'assertive');
			}
		},
		confirmExclusion(): Promise<boolean>
		{
			return new Promise((resolve) => {
				MessageBox.create({
					title: Loc.getMessage('HCMLINK_EXCLUSION_CONFIRM_TITLE'),
					message: Loc.getMessage('HCMLINK_MAPPER_EXCLUDE_WARNING'),
					buttons: MessageBoxButtons.OK_CANCEL,
					popupOptions: {
						closeByEsc: true,
						// A question closed without an answer means the same as a refusal: the promise has to
						// settle anyway, or the attempt hangs on an await nobody will resolve.
						events: {
							onPopupClose: () => resolve(false),
						},
					},
					// The answer is given before the box is closed: closing it settles the promise too, and
					// a promise already settled with the refusal would swallow the agreement.
					onOk: (box: MessageBox) => {
						resolve(true);
						box.close();
					},
					onCancel: (box: MessageBox) => {
						resolve(false);
						box.close();
					},
				}).show();
			});
		},
		// Removal belongs to the document, not to the integration, so the window only asks for it: the
		// side of sign that opened the window rewrites the composition of participants itself.
		onRemoveFromSigning(userId: number): void
		{
			EventEmitter.emit(MEMBER_REMOVE_REQUESTED_EVENT, {
				userId,
				companyId: this.companyId,
				documentUid: this.documentUid,
			});
		},
		onCompleteMapping(): void
		{
			this.api.createCompleteMappingEmployeeListJob({
				companyId: this.companyId,
			});
		},
		onSearchPersonName(query): void
		{
			if (!this.isDone && query !== this.searchName)
			{
				this.searchName = query || null;
				this.userMappingSet = {};
				this.searchActive = Boolean(query);
				this.loadConfig();
			}
		},
		/**
		 * On abort sync from state screen
		 *
		 * @returns {Promise<void>}
		 */
		async onAbortSync(): Promise<void>
		{
			this.loading = true;
			const jobData = await this.api.getLastJob({ companyId: this.companyId });
			await this.syncJobDone(jobData);
		},
		async loadConfig(): Promise<void>
		{
			this.loading = true;

			const {
				items,
				countMappedPersons,
				countUnmappedPersons,
				isHideInfoAlert,
				mappedUserIds,
				excludedUserIds,
				matchedUserIds,
				canManageExclusions,
			} = await this.api.loadMapperConfig({
				companyId: this.companyId,
				userIds: this.userIdCollection,
				mode: this.mode,
				searchName: this.searchName,
			});

			this.isHideInfoAlert = isHideInfoAlert;
			this.countUnmappedPersons = countUnmappedPersons;
			this.countMappedPersons = countMappedPersons;
			this.mappingEntityCollection = Type.isArray(items) ? items : [];
			this.mappedUserIds = mappedUserIds;

			// The mode "from 1C" does not answer these keys at all, and must not start to.
			this.excludedUserIds = Type.isArray(excludedUserIds) ? excludedUserIds : [];
			this.matchedUserIds = Type.isArray(matchedUserIds) ? matchedUserIds : [];
			this.canManageExclusions = canManageExclusions === true;

			this.isDone = this.mappingEntityCollection.length === 0 && !this.searchName;

			this.loading = false;
		},
		async forceSync(): void
		{
			this.$Bitrix.eventEmitter.emit(EventList.HR_DATA_MAPPER_CLEAR_SEARCH_INPUT);
			this.searchName = null;
			this.footerDisplay(false);
			this.isJobResolved = false;
			this.isDone = false;

			await this.api.cancelJob({ jobId: this.jobId, companyId: this.companyId });
			this.createUpdateEmployeeListJob(true);
		},
		async syncJobDone(jobData: Object)
		{
			this.clearJobListeners();
			this.lastJobFinishedAt = jobData.finishedAt ? new Date(jobData.finishedAt) : null;
			await this.loadConfig();
			this.isJobResolved = true;
		},
		async createUpdateEmployeeListJob(isForced = false): Promise<void>
		{
			this.footerDisplay(false);
			this.isJobResolved = false;

			const data = await this.api.createUpdateEmployeeListJob({
				companyId: this.companyId,
				isForced,
			});
			this.jobId = data.jobId;

			if (data.status === 3)
			{
				// if we got a job with status 'DONE', load data immediately
				await this.syncJobDone(data);

				return;
			}
			this.clearJobListeners();

			this.updateJobStatusInterval = setInterval(this.updateJobStatus.bind(this), 30000);

			if (BX.PULL)
			{
				this.pullUnsubscrubeCallback = BX.PULL.subscribe({
					type: BX.PullClient.SubscriptionType.Server,
					moduleId: 'humanresources',
					command: 'external_employee_list_updated',
					callback: async function(params: { jobId: number, status: string }): Promise<void> {
						if ((params.jobId === this.jobId))
						{
							await this.processJobStatus(params);
						}
					}.bind(this),
				});
				BX.PULL.extendWatch('humanresources_person_mapping');
			}
		},
		async updateJobStatus(): Promise<void>
		{
			const { params } = await this.api.getJobStatus({ jobId: this.jobId });

			await this.processJobStatus(params);
		},
		footerDisplay(show: boolean): void
		{
			EventEmitter.emit(EventList.HR_DATA_MAPPER_FOOTER_DISPLAY, show);
		},
		async processJobStatus(params)
		{
			if (params.status === 3)
			{
				// load data if job is complete
				await this.syncJobDone(params);
			}
			else if (params.status === 5 || params.status === 4)
			{
				// make a new job if last job was canceled or expired
				this.clearJobListeners();
				this.jobId = null;
				this.createUpdateEmployeeListJob();
			}
		},
		clearJobListeners()
		{
			clearInterval(this.updateJobStatusInterval);
			if (this.pullUnsubscrubeCallback)
			{
				this.pullUnsubscrubeCallback();
			}
			this.pullUnsubscrubeCallback = null;
		},
	},

	template: `
		<Teleport v-if="isReadyToolbar" :to="toolbarContainer">
			<Toolbar
				:showCounters="isJobResolved"
				:countAllPersonsForMap=countAllPersonsForMap
				:countMappedPersons=countMappedPersons
				:countUnmappedPersons=countUnmappedPersons
				:excludedCount=excludedUserIds.length
				:lastJobFinishedAt=lastJobFinishedAt
				:mode=mode
			/>
		</Teleport>
		<template v-if="isJobPending">
			<StateScreen
				:status="loading ? 'loading' : 'pending'"
				:mode=mode
				@abortSync="onAbortSync"
			></StateScreen>
		</template>
		<template v-if="isMappingReady">
			<Loader v-if="loading"></Loader>
			<Page
				:dataLoading=loading
				:collection=mappingEntityCollection
				:mappedUserIds=mappedUserIds
				:documentPreparation=documentPreparation
				:searchActive=searchActive
				:config="{ mode, isHideInfoAlert, companyId }"
				@createLink="onCreateLink"
				@removeLink="onRemoveLink"
				@closeAlert="onCloseAlert"
				@search="onSearchPersonName"
				@excludeUser="onExcludeUser"
				@removeFromSigning="onRemoveFromSigning"
			></Page>
		</template>
		<template v-if="isMappingDone">
			<StateScreen
				:status=completedStatus
				:mode=mode
				@completeMapping='onCompleteMapping'
			></StateScreen>
		</template>
	`,
};
