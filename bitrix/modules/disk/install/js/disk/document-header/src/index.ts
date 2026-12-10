export { DocumentHeader } from './application/document-header';
export type { MountContext } from './application/document-header';
export { HeaderElement } from './const/element';
export type { HeaderElementValue } from './const/element';
export {
	EditFormInjectionKey,
	EditModeAdapterInjectionKey,
	EditorAdapterInjectionKey,
	EditUrlInjectionKey,
	FileChatAdapterInjectionKey,
	NameAsPageHeadingInjectionKey,
	PresentationAdapterInjectionKey,
	SaveStatusInjectionKey,
	ShowPromoImmediatelyInjectionKey,
} from './const/injection';
export { PresenceActionContract, PresencePullContract } from './const/presence';
export type { PresenceActions, PresenceConfig } from './const/presence';
export { PresenceChannel } from './application/presence-channel';
export { RenameRefusal } from './const/rename';
export type { RenameRefusalValue, RenameResult } from './const/rename';
export type {
	EditModeAdapter,
	EditModeState,
	EditorAdapter,
	FileChatAdapter,
	PresentationAdapter,
	SaveState,
	SaveStatus,
} from './const/adapter';
export { documentHeaderService, HeaderServiceErrorCode } from './infrastructure/service/document-header/document-header';
export {
	mapCompositionDtoToModel,
	mapPresenceDtoToModel,
	mapRenameDto,
} from './infrastructure/service/document-header/mappers';
export type {
	CompositionDto,
	CompositionRequest,
	EditorDto,
	HeaderServiceError,
	HeaderServiceResult,
	ParticipantDto,
	PresenceDto,
	PresenceRequest,
	RenameDto,
	RenameRequest,
} from './infrastructure/service/document-header/types';
export { copyLink } from './feature/copy-link/copy-link';
export { showBoost } from './feature/show-boost/show-boost';
export type {
	SessionBoostContext,
	ShowBoostRequest,
	UserOptionAddress,
} from './feature/show-boost/show-boost';
export { showPromo } from './feature/show-promo/show-promo';
export { loadPromoGate } from './feature/promo-gate/promo-gate';
export type { PromoGate } from './feature/promo-gate/promo-gate';
export { openAccess, openAccessPopup } from './feature/open-access-popup/open-access-popup';
export { BeforeStartEditEvent, ServerChosenEditor, startEdit } from './feature/start-edit/start-edit';
export type { StartEditOutcome, StartEditRequest } from './feature/start-edit/start-edit';
export { FullscreenPresentation } from './feature/presentation/presentation';
export {
	CaptionsFitWidth,
	HeaderWidthLevel,
	IconWordsFitWidth,
	observeContainerWidth,
	resolveAdaptation,
} from './lib/container-width/container-width';
export type { HeaderWidthLevelValue, WidthAdaptation } from './lib/container-width/container-width';
export type {
	CompositionAccess,
	CompositionMode,
	CompositionModel,
	CompositionObject,
	CompositionState,
	CompositionUrls,
	EditorItem,
	EditRefusal as EditRefusalModel,
	ObjectType,
} from './model/composition/types';
export type {
	PresenceParticipant,
	PresenceRoster,
	PresenceState,
} from './model/presence/types';

// for disk.document-header.internal.header
export { HeaderErrorCode } from './const/error';
export { PresenceConfirmationContract, PresenceConfirmationSubscriptionType } from './const/presence';
export type { PresenceConfirmation } from './const/presence';
export {
	loadAvatar,
	loadInfoHelper,
	loadInput,
	loadMenu,
	loadPopover,
} from './lib/deferred-ui/deferred-ui';
export type {
	DeferredComponent,
	DeferredInput,
	DeferredPopover,
	InfoHelper,
} from './lib/deferred-ui/deferred-ui';
export { loadPullClient } from './lib/deferred-pull/deferred-pull';
export { toEditableName, toStoredName } from './lib/editable-name/editable-name';
export type { PullClientClass, PullClientInstance } from './lib/deferred-pull/deferred-pull';
