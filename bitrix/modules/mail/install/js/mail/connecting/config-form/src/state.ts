import { Type } from 'main.core';
import { inject, reactive, type InjectionKey } from 'ui.vue3';
import { mapSettingsConfigToState } from 'mail.connecting.settings-config';
import type { MappedSettingsConfig, RawSettingsConfig } from 'mail.connecting.settings-config';

import type { MailboxData } from './api';
import type {
	AvatarChange,
	FormState,
	GeneralSettingsPatch,
	GeneralSettingsSnapshot,
	InitialData,
	MailboxAvatarData,
	MailboxAvatarIntent,
	MailboxAvatarRefreshData,
	MailboxAvatarSaveSnapshot,
	MailboxAvatarSelection,
	MailboxAvatarSource,
	MailboxAvatarState,
	PermissionsState,
	ServiceState,
} from './types';

export const formStateKey: InjectionKey<FormState> = Symbol('mailbox-config-form-state');

export function useFormState(): FormState
{
	const state = inject(formStateKey, null);
	if (state === null)
	{
		throw new Error('Mailbox config form state was not provided.');
	}

	return state;
}

function normalizeService(service: ServiceState | null | undefined): ServiceState | null
{
	if (!service)
	{
		return null;
	}

	return {
		...service,
		smtp: service.smtp
			? {
				server: String(service.smtp.server ?? ''),
				port: service.smtp.port ?? '',
				login: Boolean(service.smtp.login),
				password: Boolean(service.smtp.password),
			}
			: undefined,
	};
}

function createPermissions(initialData: InitialData, mapped: MappedSettingsConfig): PermissionsState
{
	const rawPermissions = initialData.permissions;
	const sharedMailboxLimit = rawPermissions?.sharedMailboxLimit ?? null;

	return {
		canEditCrm: rawPermissions?.canEditCrm ?? false,
		canEditAccess: rawPermissions?.canEditAccess ?? false,
		canChangeOwner: rawPermissions?.canChangeOwner ?? false,
		canViewMailboxList: rawPermissions?.canViewMailboxList ?? false,
		isSmtpAvailable: rawPermissions?.isSmtpAvailable ?? false,
		isCrmAvailable: rawPermissions?.isCrmAvailable ?? mapped.crmAvailable,
		isCalendarAvailable: rawPermissions?.isCalendarAvailable ?? false,
		isAvatarAvailable: rawPermissions?.isAvatarAvailable ?? false,
		isProviderAvatarAvailable: rawPermissions?.isProviderAvatarAvailable ?? false,
		syncOldLimit: rawPermissions?.syncOldLimit ?? 90,
		sharedMailboxLimit,
		sharedMailboxLimitReached: rawPermissions?.sharedMailboxLimitReached ?? false,
		sharedMailboxesCount: rawPermissions?.sharedMailboxesCount ?? null,
	};
}

export function setSourceGeneration(state: FormState, data: Pick<MailboxData, 'sourceGenerationId'>): void
{
	const generationId = data.sourceGenerationId;
	const hasSourceGenerationId = Object.prototype.hasOwnProperty.call(data, 'sourceGenerationId')
		&& (Type.isNull(generationId) || (Type.isInteger(generationId) && generationId >= 0))
	;
	Object.assign(state, {
		hasSourceGenerationId,
		sourceGenerationId: hasSourceGenerationId ? generationId ?? null : null,
	});
}

export function getSourceGenerationPrecondition(state: FormState): { expectedSourceGenerationId?: number | null }
{
	return state.hasSourceGenerationId ? { expectedSourceGenerationId: state.sourceGenerationId } : {};
}

function toMailboxAvatarSource(value: unknown): MailboxAvatarSource
{
	return value === 'provider' ? 'provider' : 'manual';
}

export function createMailboxAvatarState(mailboxId: number | null = null): MailboxAvatarState
{
	return {
		mailboxId,
		confirmed: null,
		source: 'manual',
		intent: null,
		selection: null,
		loading: false,
		saving: false,
		needsRefresh: false,
		rejectedUploadId: null,
		preservedUploadId: null,
		error: '',
		imageErrorUrl: '',
		requestId: 0,
		resetKey: 0,
		refreshing: false,
		refreshRequestId: 0,
		refreshNotice: null,
		refreshError: '',
		providerPortraitRevision: 0,
		providerPortraitReadRevision: 0,
	};
}

const MAILBOX_AVATAR_REREAD_CODES = new Set(['MAIL_AVATAR_VERSION_CONFLICT', 'MAIL_AVATAR_PROVIDER_ACCOUNT_CHANGED']);

function clearMailboxAvatarRefreshResult(state: FormState): void
{
	Object.assign(state.avatar, { refreshNotice: null, refreshError: '' });
}

export function beginMailboxAvatarRead(state: FormState): number
{
	const requestId = state.avatar.requestId + 1;
	if (state.avatar.mailboxId !== state.mailboxId)
	{
		Object.assign(state, { avatar: createMailboxAvatarState(state.mailboxId) });
	}

	Object.assign(state.avatar, { requestId, loading: true, error: '' });
	// A reread asked for by a refused refresh keeps the refusal on screen until it has been announced.
	if (state.avatar.needsRefresh)
	{
		Object.assign(state.avatar, { refreshNotice: null });
	}
	else
	{
		clearMailboxAvatarRefreshResult(state);
	}

	return requestId;
}

export function invalidateMailboxAvatarRead(state: FormState): void
{
	Object.assign(state.avatar, { requestId: state.avatar.requestId + 1, loading: false });
}

export function acceptMailboxAvatarRead(state: FormState, requestId: number, data: MailboxAvatarData): boolean
{
	if (state.avatar.requestId !== requestId || data.mailboxId !== state.mailboxId
		|| state.avatar.mailboxId !== state.mailboxId)
	{
		return false;
	}

	Object.assign(state.avatar, {
		confirmed: { ...data },
		loading: false,
		needsRefresh: false,
		error: '',
		imageErrorUrl: '',
	});

	if (!state.avatar.intent)
	{
		Object.assign(state.avatar, { source: toMailboxAvatarSource(data.source) });
	}

	return true;
}

export function rejectMailboxAvatarRead(state: FormState, requestId: number, message: string): void
{
	if (state.avatar.requestId === requestId && state.avatar.mailboxId === state.mailboxId)
	{
		Object.assign(state.avatar, { loading: false, error: message });
	}
}

export function canEditMailboxAvatar(state: FormState): boolean
{
	return state.mode === 'edit'
		&& !state.avatar.needsRefresh
		&& state.avatar.mailboxId === state.mailboxId
		&& state.avatar.confirmed?.supported === true
		&& state.avatar.confirmed.canEdit === true
	;
}

export function setMailboxAvatarSelection(state: FormState, selection: MailboxAvatarSelection): void
{
	const confirmed = state.avatar.confirmed;
	// An edit made during a refresh would carry the revision the refresh is about to move.
	if (!confirmed || !canEditMailboxAvatar(state) || state.avatar.saving || state.avatar.refreshing
		|| selection.id === state.avatar.rejectedUploadId
		|| (state.loading && (!state.avatar.selection || state.avatar.selection.id !== selection.id)))
	{
		return;
	}

	const expectedRevision = state.avatar.intent?.expectedRevision ?? confirmed.revision;
	clearMailboxAvatarRefreshResult(state);
	Object.assign(state.avatar, {
		selection: { ...selection },
		rejectedUploadId: null,
		// A chosen file is the own image of the mailbox, whatever source the stored one had.
		source: 'manual',
		intent: {
			operation: 'replace',
			expectedRevision,
			uploadToken: selection.status === 'complete' ? selection.uploadToken : null,
		},
		imageErrorUrl: '',
	});
}

export function resetMailboxAvatarIntent(state: FormState): void
{
	Object.assign(state.avatar, {
		intent: null,
		selection: null,
		rejectedUploadId: null,
		imageErrorUrl: '',
		resetKey: state.avatar.resetKey + 1,
	});
}

function canChangeMailboxAvatarSource(state: FormState): boolean
{
	return canEditMailboxAvatar(state) && !state.loading && !state.avatar.loading && !state.avatar.error
		&& !state.avatar.refreshing;
}

export function deleteMailboxAvatar(state: FormState): void
{
	const confirmed = state.avatar.confirmed;
	if (!confirmed?.hasAvatar || !canChangeMailboxAvatarSource(state))
	{
		return;
	}

	const expectedRevision = state.avatar.intent?.expectedRevision ?? confirmed.revision;
	resetMailboxAvatarIntent(state);
	clearMailboxAvatarRefreshResult(state);
	// Nothing is left to follow the account once the image is gone, and cancelling brings the
	// saved source back.
	Object.assign(state.avatar, { source: 'manual', intent: { operation: 'delete', expectedRevision } });
}

export function selectProviderAvatar(state: FormState, account: string): void
{
	const confirmed = state.avatar.confirmed;
	if (!confirmed || !canChangeMailboxAvatarSource(state))
	{
		return;
	}

	const expectedRevision = state.avatar.intent?.expectedRevision ?? confirmed.revision;
	resetMailboxAvatarIntent(state);
	clearMailboxAvatarRefreshResult(state);
	Object.assign(state.avatar, {
		source: 'provider',
		intent: { operation: 'provider', expectedRevision, expectedAccount: account },
	});
}

export function selectManualAvatarSource(state: FormState): void
{
	const confirmed = state.avatar.confirmed;
	if (!confirmed || !canChangeMailboxAvatarSource(state))
	{
		return;
	}

	// A stored provider image stays in place and only stops following the account.
	const detachesStoredImage = confirmed.hasAvatar && confirmed.source === 'provider';
	const expectedRevision = state.avatar.intent?.expectedRevision ?? confirmed.revision;
	resetMailboxAvatarIntent(state);
	clearMailboxAvatarRefreshResult(state);
	Object.assign(state.avatar, {
		source: 'manual',
		intent: detachesStoredImage ? { operation: 'detach', expectedRevision } : null,
	});
}

export function isMailboxAvatarSaveBlocked(state: FormState): boolean
{
	// A save that carries no avatar change stays available whatever shape the avatar is in.
	if (!state.avatar.intent)
	{
		return false;
	}

	return !canEditMailboxAvatar(state)
		|| state.avatar.loading
		|| Boolean(state.avatar.error)
		|| (state.avatar.intent.operation === 'replace'
			&& (state.avatar.selection?.status !== 'complete' || !state.avatar.intent.uploadToken))
		|| (state.avatar.intent.operation === 'provider' && !state.avatar.intent.expectedAccount)
	;
}

function toAvatarChange(intent: MailboxAvatarIntent): AvatarChange
{
	switch (intent.operation)
	{
		case 'delete':
			return { operation: 'delete', expectedRevision: intent.expectedRevision };
		case 'detach':
			return { operation: 'detach', expectedRevision: intent.expectedRevision };
		case 'provider':
			return {
				operation: 'provider',
				expectedRevision: intent.expectedRevision,
				expectedAccount: intent.expectedAccount,
			};
		default:
			return {
				operation: 'replace',
				expectedRevision: intent.expectedRevision,
				uploadToken: String(intent.uploadToken),
			};
	}
}

export function createMailboxAvatarSaveSnapshot(state: FormState): MailboxAvatarSaveSnapshot | null
{
	const intent = state.avatar.intent;
	if (!intent || !state.mailboxId)
	{
		return null;
	}

	if (isMailboxAvatarSaveBlocked(state))
	{
		throw new Error('Mailbox avatar is not ready to save.');
	}

	return {
		mailboxId: state.mailboxId,
		requestId: state.avatar.requestId,
		resetKey: state.avatar.resetKey,
		selectionId: state.avatar.selection?.id ?? null,
		change: toAvatarChange(intent),
	};
}

export function isMailboxAvatarSaveCurrent(state: FormState, snapshot: MailboxAvatarSaveSnapshot): boolean
{
	return state.mailboxId === snapshot.mailboxId
		&& state.avatar.mailboxId === snapshot.mailboxId
		&& state.avatar.requestId === snapshot.requestId
	;
}

function matchesMailboxAvatarIntent(state: FormState, snapshot: MailboxAvatarSaveSnapshot): boolean
{
	const intent = state.avatar.intent;
	const change = snapshot.change;

	return state.avatar.resetKey === snapshot.resetKey
		&& (state.avatar.selection?.id ?? null) === snapshot.selectionId
		&& intent?.operation === change.operation
		&& intent.expectedRevision === change.expectedRevision
		&& (change.operation !== 'replace'
			|| (intent.operation === 'replace' && intent.uploadToken === change.uploadToken))
	;
}

export function acceptMailboxAvatarSave(
	state: FormState,
	snapshot: MailboxAvatarSaveSnapshot,
	data: MailboxAvatarData | undefined,
): boolean
{
	if (!isMailboxAvatarSaveCurrent(state, snapshot) || !data || data.mailboxId !== snapshot.mailboxId
		|| !Type.isInteger(data.revision) || data.revision <= snapshot.change.expectedRevision)
	{
		return false;
	}

	if (matchesMailboxAvatarIntent(state, snapshot))
	{
		resetMailboxAvatarIntent(state);
	}

	invalidateMailboxAvatarRead(state);
	Object.assign(state.avatar, { confirmed: { ...data }, needsRefresh: false, error: '', imageErrorUrl: '' });

	if (!state.avatar.intent)
	{
		Object.assign(state.avatar, { source: toMailboxAvatarSource(data.source) });
	}

	return true;
}

export function requireMailboxAvatarRefresh(state: FormState): void
{
	resetMailboxAvatarIntent(state);
	invalidateMailboxAvatarRead(state);
	Object.assign(state.avatar, { needsRefresh: true });
}

export function canRefreshMailboxAvatar(state: FormState): boolean
{
	const avatar = state.avatar;

	return canEditMailboxAvatar(state)
		&& state.permissions.isProviderAvatarAvailable
		&& avatar.confirmed?.hasAvatar === true
		&& avatar.confirmed.source === 'provider'
		&& !avatar.intent
		&& !avatar.selection
		&& !avatar.saving
		&& !avatar.loading
		&& !avatar.refreshing
		&& !state.loading
	;
}

export function beginMailboxAvatarRefresh(state: FormState): number
{
	const refreshRequestId = state.avatar.refreshRequestId + 1;
	Object.assign(state.avatar, { refreshRequestId, refreshing: true });
	clearMailboxAvatarRefreshResult(state);

	return refreshRequestId;
}

function isMailboxAvatarRefreshCurrent(state: FormState, requestId: number): boolean
{
	return state.avatar.refreshRequestId === requestId && state.avatar.mailboxId === state.mailboxId;
}

export function acceptMailboxAvatarRefresh(
	state: FormState,
	requestId: number,
	data: MailboxAvatarRefreshData,
): boolean
{
	if (!isMailboxAvatarRefreshCurrent(state, requestId) || data.mailboxId !== state.mailboxId)
	{
		return false;
	}

	const { refresh, ...confirmed } = data;
	// A read still on its way was asked before the refresh stored its answer and may bring an older revision.
	invalidateMailboxAvatarRead(state);
	Object.assign(state.avatar, {
		confirmed,
		refreshing: false,
		refreshNotice: refresh,
		providerPortraitRevision: state.avatar.providerPortraitRevision + (refresh === 'unchanged' ? 0 : 1),
		needsRefresh: false,
		error: '',
		imageErrorUrl: '',
	});

	if (!state.avatar.intent)
	{
		Object.assign(state.avatar, { source: toMailboxAvatarSource(data.source) });
	}

	return true;
}

// A refresh stored a copy newer than the account portrait the form read, until the profile is read again.
export function isMailboxAvatarProviderPortraitOutdated(avatar: MailboxAvatarState): boolean
{
	return avatar.providerPortraitRevision !== avatar.providerPortraitReadRevision;
}

// Only a profile asked after the last refresh that outdated the portrait is as current as the stored copy.
export function resetMailboxAvatarProviderPortrait(state: FormState, portraitRevision: number): void
{
	Object.assign(state.avatar, {
		providerPortraitReadRevision: Math.max(state.avatar.providerPortraitReadRevision, portraitRevision),
	});
}

export function rejectMailboxAvatarRefresh(state: FormState, requestId: number, code: string, message: string): void
{
	if (!isMailboxAvatarRefreshCurrent(state, requestId))
	{
		return;
	}

	if (MAILBOX_AVATAR_REREAD_CODES.has(code))
	{
		requireMailboxAvatarRefresh(state);
	}

	Object.assign(state.avatar, { refreshing: false, refreshError: message });
}

export function rejectMailboxAvatarUpload(
	state: FormState,
	snapshot: MailboxAvatarSaveSnapshot,
	message: string,
): void
{
	if (!isMailboxAvatarSaveCurrent(state, snapshot) || !matchesMailboxAvatarIntent(state, snapshot)
		|| snapshot.change.operation !== 'replace' || !state.avatar.selection)
	{
		return;
	}

	Object.assign(state.avatar, {
		rejectedUploadId: state.avatar.selection.id,
		intent: { ...snapshot.change, uploadToken: null },
		selection: { ...state.avatar.selection, status: 'error', uploadToken: null, previewUrl: '', error: message },
	});
}

export function getMailboxAvatarUrl(state: FormState): string
{
	if (state.avatar.mailboxId !== state.mailboxId || state.avatar.intent?.operation === 'delete')
	{
		return '';
	}

	const previewUrl = state.avatar.selection?.status === 'error' ? '' : state.avatar.selection?.previewUrl;
	const url = previewUrl || state.avatar.confirmed?.url || '';

	return url === state.avatar.imageErrorUrl ? '' : url;
}

export function createGeneralSettingsSnapshot(state: FormState): GeneralSettingsSnapshot
{
	const crm = state.crmSettings;

	return {
		mailboxName: state.mailbox.name,
		link: state.mailbox.link,
		senderName: state.mailbox.senderName,
		useSenderName: state.mailbox.useSenderName,
		iCalAccess: state.calendarSettings.enabled && state.calendarSettings.autoAddEvents,
		shareAccess: [...new Set(state.access.sharedWith)].sort(),
		crmOptions: {
			enabled: crm.enabled,
			config: {
				crm_sync_days: crm.sync.enabled ? Number.parseInt(crm.sync.periodValue, 10) || 0 : null,
				crm_new_entity_in: crm.incoming.enabled ? crm.incoming.createAction : '',
				crm_new_entity_out: crm.outgoing.enabled ? crm.outgoing.createAction : '',
				crm_lead_source: crm.source,
				crm_lead_resp: crm.responsibleQueue.map((item) => Number(item.id)),
				crm_new_lead_for: crm.leadCreationAddresses.split(/[\n,]/).map((item) => item.trim()).filter(Boolean),
				crm_public: crm.assignKnownClientEmails,
				crm_vcf: crm.vcf,
			},
		},
	};
}

export function setGeneralSettingsBaseline(
	state: FormState,
	snapshot: GeneralSettingsSnapshot = createGeneralSettingsSnapshot(state),
): void
{
	const generalSettingsBaseline: GeneralSettingsSnapshot = {
		...snapshot,
		shareAccess: [...snapshot.shareAccess],
		crmOptions: {
			...snapshot.crmOptions,
			config: {
				...snapshot.crmOptions.config,
				crm_lead_resp: [...snapshot.crmOptions.config.crm_lead_resp],
				crm_new_lead_for: [...snapshot.crmOptions.config.crm_new_lead_for],
			},
		},
	};
	Object.assign(state, { generalSettingsBaseline });
}

function getChangedFields<T extends object>(current: T, baseline: T): Partial<T>
{
	const patch: Partial<T> = {};
	for (const key of Object.keys(current) as Array<keyof T>)
	{
		const value = current[key];
		const previousValue = baseline[key];
		const unchanged = Type.isArray(value) && Type.isArray(previousValue)
			? value.length === previousValue.length && value.every((item, index) => item === previousValue[index])
			: value === previousValue
		;
		if (!unchanged)
		{
			patch[key] = value;
		}
	}

	return patch;
}

export function buildGeneralSettingsPatch(
	state: FormState,
	snapshot: GeneralSettingsSnapshot = createGeneralSettingsSnapshot(state),
): GeneralSettingsPatch
{
	const baseline = state.generalSettingsBaseline;
	if (!baseline)
	{
		throw new Error('Saved mailbox settings are required to build a patch.');
	}

	const { crmOptions, ...generalSettings } = snapshot;
	const { crmOptions: savedCrmOptions, ...savedGeneralSettings } = baseline;
	const patch: GeneralSettingsPatch = getChangedFields(generalSettings, savedGeneralSettings);
	if (!state.permissions.canEditAccess)
	{
		delete patch.shareAccess;
	}

	if (!state.permissions.isCalendarAvailable)
	{
		delete patch.iCalAccess;
	}

	if (state.permissions.canEditCrm && state.permissions.isCrmAvailable)
	{
		const config = getChangedFields(crmOptions.config, savedCrmOptions.config);
		if (crmOptions.enabled !== savedCrmOptions.enabled)
		{
			patch.crmOptions = { enabled: crmOptions.enabled };
		}

		if (Object.keys(config).length > 0)
		{
			patch.crmOptions = { ...patch.crmOptions, config };
		}
	}

	return patch;
}

export function acceptGeneralSettingsPatch(state: FormState, patch: GeneralSettingsPatch): void
{
	const baseline = state.generalSettingsBaseline;
	if (!baseline)
	{
		throw new Error('Saved mailbox settings are required to accept a patch.');
	}

	setGeneralSettingsBaseline(state, {
		...baseline,
		...patch,
		crmOptions: {
			...baseline.crmOptions,
			...patch.crmOptions,
			config: { ...baseline.crmOptions.config, ...patch.crmOptions?.config },
		},
	});
}

function createConnectionState(service: ServiceState | null): FormState['connection']
{
	return {
		email: '',
		server: service?.server ?? '',
		port: service?.port !== undefined && service?.port !== null ? Number(service.port) || null : null,
		ssl: service?.encryption !== 'N',
		login: '',
		password: '',
		isOAuth: Boolean(service?.oauth),
		oauthUid: null,
		oauthUser: null,
		userPrincipalName: null,
		oauthEmailNeedsConfirmation: false,
		oauthEmailCheckStatus: 'idle',
	};
}

export function createFormState(initialData: InitialData = {}): FormState
{
	const rawConfig: RawSettingsConfig = initialData.settingsConfig ?? {};
	const mapped: MappedSettingsConfig = mapSettingsConfigToState(rawConfig);
	const service = normalizeService(initialData.service);

	const connectionRequest = initialData.connectionRequest ?? null;
	const connectionRequestId = initialData.connectionRequestId
		?? (connectionRequest ? Number(connectionRequest.requestId) || null : null);
	const requesterId = connectionRequest ? Number(connectionRequest.requesterId) || null : null;

	return reactive<FormState>({
		mode: initialData.mode ?? 'create',
		mailboxId: initialData.mailboxId ?? null,
		connectionRequestId,
		lastMailCheck: null,
		providerRestriction: null,

		settingsConfig: rawConfig,
		settingsOptions: {
			mailSync: mapped.mailSyncOptions,
			crmSync: mapped.crmSyncOptions,
			crmEntity: mapped.crmEntityOptions,
			crmSource: mapped.crmSourceOptions,
		},

		connection: createConnectionState(service),

		smtp: {
			enabled: true,
			server: service?.smtp?.server ?? '',
			port: service?.smtp?.port !== undefined && service?.smtp?.port !== null
				? Number(service.smtp.port) || null
				: null,
			ssl: true,
			login: '',
			password: '',
			useLimit: false,
			limit: 250,
			uploadOutgoing: Boolean(service?.upload_outgoing),
		},

		mailbox: {
			name: '',
			link: service?.link ?? '',
			senderName: '',
			useSenderName: false,
			messageMaxAge: Number(mapped.messageMaxAge) || 7,
		},

		avatar: createMailboxAvatarState(initialData.mailboxId ?? null),

		crmSettings: {
			enabled: mapped.crmEnabled,
			sync: {
				enabled: mapped.crmSyncEnabled,
				periodValue: mapped.crmSyncPeriod,
			},
			assignKnownClientEmails: mapped.crmAssignKnownClientEmails,
			vcf: mapped.crmVcf,
			incoming: {
				enabled: mapped.crmIncomingCreate,
				createAction: mapped.crmIncomingEntity,
			},
			outgoing: {
				enabled: mapped.crmOutgoingCreate,
				createAction: mapped.crmOutgoingEntity,
			},
			source: mapped.crmSource,
			leadCreationAddresses: '',
			responsibleQueue: [],
		},

		calendarSettings: {
			enabled: false,
			autoAddEvents: mapped.calendarAutoAddEvents,
		},

		access: {
			sharedWith: requesterId ? [`U${requesterId}`] : [],
			ownerId: requesterId,
		},

		service,

		paths: {
			messageList: initialData.paths?.messageList ?? '',
			home: initialData.paths?.home ?? '',
			configDirs: initialData.paths?.configDirs ?? '/mail/config/dirs',
		},

		changedDirs: false,
		migrationActive: false,
		sourceGenerationId: null,
		hasSourceGenerationId: false,
		generalSettingsBaseline: null,

		permissions: createPermissions(initialData, mapped),

		loading: false,
		isDataReady: initialData.mode !== 'edit',
		errors: {
			generalItems: [],
		},
		fieldSyncFlags: {
			loginManual: false,
			nameManual: false,
			smtpLoginManual: false,
			smtpPasswordManual: false,
		},
	});
}
