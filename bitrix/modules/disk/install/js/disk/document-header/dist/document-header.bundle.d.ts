/* eslint-disable */
declare global {
	namespace BX.Disk {
		type MountContext = {
			documentSessionHash?: string;
			unifiedLinkSignature?: string;
			shortLinkCode?: string;
			adapter: EditorAdapter;
			boostContainerId: string;
			logoUrl: string;
			editUrl: string;
			editForm?: Record<string, string>;
			presentationAdapter?: PresentationAdapter;
			editModeAdapter?: EditModeAdapter;
			fileChatAdapter?: FileChatAdapter;
			sessionBoost: SessionBoostContext | null;
			shouldShowPromoImmediately: boolean;
			shouldRenderNameAsPageHeading?: boolean;
			composition?: unknown;
		};

		interface EditorAdapter {
			subscribeToSaveStatus(listener: (status: SaveStatus) => void): () => void;
			retrySave(): Promise<void>;
			canRetrySave(): boolean;
		}

		type SaveStatus = {
			state: SaveState;
			errorMessage?: string;
			isReasonVisible?: boolean;
		};

		/**
		 * `autosave` is a claim about the mode the object is opened in rather than about a write of its own:
		 * the editor states that it saves by itself and reports no outcome. Everything else is an outcome.
		 */
		type SaveState = 'neutral' | 'autosave' | 'saving' | 'saved' | 'failed';

		/**
		 * The presentation mode as the shell of the page owns it: the node which goes full-screen, the
		 * button of the exit, the cancel key and the announcements all belong to the page, and the header
		 * only asks. The adapter is optional: a shell which gives none carries no presentation element.
		 */
		interface PresentationAdapter {
			enter(): void;
			exit(): void;
			/**
			 * The header subscribes once on mount; the returned function unsubscribes. The listeners are told
			 * in the order they subscribed, and the page counts on it: a shell subscribing before the header
			 * is mounted has the page ready by the time the header takes the focus back.
			 */
			subscribeToState(listener: (isActive: boolean) => void): () => void;
			isActive(): boolean;
		}

		/**
		 * Editing in place, as a page which edits the object itself owns it: the header asks to enter or to
		 * leave the mode and draws what the page reports. The adapter is optional: without it the transition
		 * to editing leads away to the editor, the way it always did.
		 */
		interface EditModeAdapter {
			enter(): void;
			exit(): void;
			getState(): EditModeState;
			subscribeToState(listener: (state: EditModeState) => void): () => void;
		}

		type EditModeState = {
			isActive: boolean;
			isBusy: boolean;
			canEdit: boolean;
			refusal: EditRefusalModel | null;
			downloadUrl: string | null;
		};

		interface FileChatAdapter {
			run(): Promise<void>;
			isExpanded?(): boolean;
			subscribeToState?(listener: (isExpanded: boolean) => void): () => void;
		}

		/** Legacy promotional fields retained for compatibility. */
		type SessionBoostContext = {
			shouldShowWidgetInstantly: boolean;
			widgetViewOption: UserOptionAddress;
		};

		/** Legacy address retained for compatibility with existing header payloads. */
		type UserOptionAddress = {
			category: string;
			name: string;
		};

		type RenameResult = {
			success: true;
			name: string;
			editorSynchronized: boolean;
		} | {
			success: false;
			refusal: RenameRefusalValue;
			message: string;
		};

		type RenameRefusalValue = typeof RenameRefusal[keyof typeof RenameRefusal];

		type HeaderElementValue = typeof HeaderElement[keyof typeof HeaderElement];

		type PresenceActions = {
			enter: string;
			heartbeat: string;
			leave: string;
		};

		/** The part of the presence configuration of the server the header itself reads. */
		type PresenceConfig = {
			enabled: boolean;
			moduleId: string;
			command: string;
			scope: string;
			pullConfig: Record<string, unknown>;
			presenceContext: string;
			heartbeatInterval: number;
			confirmationInterval: number;
			confirmationTtl: number;
			confirmationCommand: string;
			confirmationChannel: Record<string, unknown> | null;
			actions: PresenceActions;
		};

		type HeaderServiceResult<TData> = {
			success: true;
			data: TData;
		} | {
			success: false;
			error: HeaderServiceError;
		};

		/** Code comes from the server as is; the two codes below are the ones the service adds itself. */
		type HeaderServiceError = {
			code: string;
			message: string;
		};

		type CompositionModel = {
			elements: HeaderElementValue[];
			objectType: ObjectType;
			mode: CompositionMode;
			object: CompositionObject;
			urls: CompositionUrls;
			access: CompositionAccess;
			editors: EditorItem[];
			/** `null` while nothing of the portal itself stands in the way of editing. */
			editRefusal?: EditRefusalModel | null;
			fileChat?: {
				fileId: number;
			} | null;
		};

		type ObjectType = 'document' | 'board';

		type CompositionMode = 'view' | 'edit';

		type CompositionObject = {
			id: number;
			name: string;
			uniqueCode: string;
			extension: string;
		};

		type CompositionUrls = {
			unifiedLink: string;
			/** Empty when the opening hands out no downloading at all. */
			download: string;
		};

		type CompositionAccess = {
			controlType: string;
		};

		type EditorItem = {
			code: string;
			name: string;
			isDefault: boolean;
		};

		/** The starting roster of the opening: the composition confirmed by the server and its revision. */
		type PresenceRoster = {
			revision: number;
			participants: PresenceParticipant[];
		};

		/**
		 * Everyone who has the document open. A participant is described by exactly what the server tells
		 * about them - a name and an avatar - and nothing is derived on the client: seeing the list gives no
		 * rights either on the object or on the profiles.
		 */
		type PresenceParticipant = {
			id: number;
			name: string;
			avatar: string;
			isGuest: boolean;
			isConfirming: boolean;
		};

		type RenameDto = {
			name: string;
			editorSynchronized: boolean;
		};

		/** The description of one concrete opening. */
		type CompositionDto = {
			elements: string[];
			objectType: string;
			mode: string;
			object: {
				/** `null` for an opening which offers the object none: a public one, a version, an attachment,
					and the minimal header of a page whose description was refused. */
				id: number | null;
				name: string;
				/** `null` for the same openings, for the same reason. */
				uniqueCode: string | null;
				extension: string;
			};
			urls: {
				unifiedLink: string;
				download: string;
			};
			access: {
				controlType: string;
			};
			editors: EditorDto[];
			presence: {
				enabled: boolean;
			};
			boost: {
				containerRequired: boolean;
			};
			/** Why the portal itself keeps the opening from editing; `null` or absent when nothing does. */
			fileChat?: {
				fileId: number;
			} | null;
			editRefusal?: {
				code: string;
				message: string;
			} | null;
		};

		type EditorDto = {
			code: string;
			name: string;
			isDefault: boolean;
		};

		/**
		 * Wire shapes of the `disk.api.documentHeader` controller: what leaves the header and what the
		 * server answers with. The client model of the composition lives in `model/composition/types`.
		 */
		type CompositionRequest = {
			documentSessionHash: string;
			/** The proof of holding the unified link, under the name the server reads it by. */
			_uls?: string;
			/** The code of the short public address the opening stays on; the server resolves it again. */
			shortLinkCode?: string;
		};

		type ParticipantDto = {
			id: number;
			name: string;
			avatar: string;
			isGuest: boolean;
			isConfirming: boolean;
		};

		/** The starting roster of the opening. */
		type PresenceDto = {
			revision: number;
			participants: ParticipantDto[];
		};

		type PresenceRequest = {
			documentSessionHash: string;
			_uls?: string;
		};

		type RenameRequest = {
			documentSessionHash: string;
			newName: string;
		};

		type ShowBoostRequest = {
			containerId: string;
			sessionBoost: SessionBoostContext | null;
			isCancelled: () => boolean;
		};

		/**
		 * The gate of the restrictions of editing: the tariff and the limit of simultaneous sessions. It knows
		 * on its own whether a scenario of the restriction is due and which one, so the header only asks it and
		 * points at the control the scenario binds itself to.
		 */
		type PromoGate = {
			shouldShow: () => boolean;
			show: (target: HTMLElement | null, needOverlay: boolean) => void;
		};

		type StartEditRequest = {
			/** Empty for the button itself: it continues the current opening in editing mode. */
			editorCode: string;
			/** Address of the transition; it is built by the server for this very opening. */
			editUrl: string;
			/**
			 * Fields the transition is posted with instead of being navigated to: an opening by a short public
			 * address keeps the mode out of its address and asks for editing by a form sent to that address.
			 */
			editForm?: Record<string, string>;
			/** Absent for an opening which carries no header of its own; only the analytics reads it. */
			composition: CompositionModel | null;
			/** The scenario of the restriction binds itself to the pressed control. */
			trigger: HTMLElement | null;
			/**
			 * Asked once the gate has been waited for: the wait can outlive the surface which asked for the
			 * transition, and a page nobody is on any more is neither left nor shown a scenario. Absent for a
			 * surface which lives as long as the page it is on.
			 */
			isStillWanted?: () => boolean;
		};

		/**
		 * How the ask ended. A refusal is the scenario of the restriction shown instead of the editor, and
		 * it answers the person on its own; nothing at all happened only under `unavailable`, and the answer
		 * to that outcome belongs to whoever asked.
		 */
		type StartEditOutcome = 'opened' | 'refused' | 'unavailable';

		type WidthAdaptation = {
			level: HeaderWidthLevelValue;
			showButtonCaptions: boolean;
			/** The caption of the primary action; its icon and its accessible name stay at every width. */
			showEditCaption: boolean;
			/** The word of the portal mark; the mark itself and its accessible name stay at every width. */
			showLogoName: boolean;
		};

		type HeaderWidthLevelValue = typeof HeaderWidthLevel[keyof typeof HeaderWidthLevel];

		type CompositionState = {
			composition: CompositionModel | null;
		};

		/**
		 * Why the portal keeps a viewing from turning into editing: a restricted format or an exhausted
		 * personal quota. The words come from the server together with the code the transports read.
		 */
		type EditRefusalModel = {
			code: string;
			message: string;
		};

		type PresenceState = {
			participants: PresenceParticipant[];
			revision: number;
			isAvailable: boolean;
			scope: string;
			heardAt: Record<number, number>;
			selfId: number;
			selfHeardAt: number;
			confirmationTtl: number;
			checkedAt: number;
			sentEchoes: Record<string, number>;
		};

		/**
		 * What one opening tells its neighbours: the scope it belongs to, who confirms themselves and the token
		 * of this very message - and nothing else, no name, no avatar, no revision. Such a message only postpones
		 * the hiding of someone the server has already published.
		 *
		 * The token is minted for one message and never reused. Nothing about a neighbour can be proved by it -
		 * the channel carries every message to everyone - but an opening recognizes its own message by it, and
		 * the identifier of the sender, which anybody may write anything into, proves nothing at all.
		 */
		type PresenceConfirmation = {
			scope: string;
			participantId: number;
			echo: string;
		};

		/**
		 * Parts of the design system no first render of the header needs. Each of them serves an action of the
		 * person - the menu of the editors, the list of the present, the field of the name - and arrives with
		 * the extension of its own only when such an action is taken, so the opening of an object no longer
		 * carries them.
		 *
		 * A refusal is answered with `null`: the control which asked stays where it is, and the next attempt
		 * asks again. Nothing already rendered is replaced here, so no focus moves because of a load.
		 */
		/** A component of the design system, as `<component :is>` takes it. */
		type DeferredComponent = Record<string, unknown>;

		/** The helpdesk of the portal, of which only the showing of a slider is needed here. */
		type InfoHelper = {
			show: (sliderCode: string) => void;
		};

		type DeferredInput = {
			component: DeferredComponent;
			size: string;
			design: string;
		};

		type DeferredPopover = {
			component: DeferredComponent;
			position: string;
			alignment: string;
		};

		type PullClientClass = {
			new (options: {
				skipStorageInit: boolean;
			}): PullClientInstance;
			CloseReasons: Record<string, unknown>;
		};

		/**
		 * The transport of the live channel of the roster: the heaviest thing the header could bring along,
		 * and it serves one element alone, so an opening whose composition carries no presence neither loads
		 * it nor runs the initialization declared next to it. A refusal is answered with `null`, and the next
		 * beat asks for the transport again.
		 */
		/**
		 * Written by hand instead of taken from `pull.client`: the extension is not a static dependency any
		 * more, and its own declaration describes a surface the client does not have - no `stop`, no
		 * `skipStorageInit` - so a binding to it would refuse this code rather than guard it.
		 */
		type PullClientInstance = {
			start: (config: unknown) => Promise<unknown>;
			stop: (reason: unknown, description?: string) => void;
			isConnected: () => boolean;
			subscribe: (handler: unknown) => unknown;
			sendMessageToChannels: (channels: string[], moduleId: string, command: string, params: unknown) => Promise<unknown>;
		};

		/**
		 * The header of an opened document or board. The shell of the page gives it a container and the
		 * context of the opening; everything specific to the editor arrives through the adapter, and nothing
		 * outside the composition is ever drawn.
		 *
		 * The application of the header arrives with an extension of its own after the page has started, so
		 * the editor of the page is initialized without waiting for Vue; the facade checks the context at
		 * once and hands it over to the application as soon as the extension is there.
		 */
		class DocumentHeader {
			constructor(container: HTMLElement, context: MountContext);
			unmount(): void;
			/**
			 * Renaming of the object from outside the header - the editor of the object may rename it on its
			 * own side, and the object follows. A rename asked before the application arrived waits for it.
			 */
			rename(newName: string): Promise<RenameResult>;
		}

		/**
		 * Why the rename did not happen. `InvalidName` belongs next to the input - it is about the entered
		 * value; everything else is about the attempt and is reported away from the field.
		 */
		const RenameRefusal: Readonly<{
			readonly InvalidName: 'invalidName';
			readonly Refused: 'refused';
		}>;

		/**
		 * Elements the header may consist of. Declaration order is the left-to-right render order,
		 * the same order the server keeps in the `elements` list of the composition.
		 */
		const HeaderElement: Readonly<{
			readonly Logo: 'logo';
			readonly Name: 'name';
			readonly ContentWarning: 'contentWarning';
			readonly Rename: 'rename';
			readonly SaveStatus: 'saveStatus';
			readonly Boost: 'boost';
			readonly Edit: 'edit';
			readonly Presence: 'presence';
			readonly BitrixGpt: 'bitrixGpt';
			readonly Access: 'access';
			readonly CopyLink: 'copyLink';
			readonly Download: 'download';
			readonly Presentation: 'presentation';
		}>;

		/** Fields the switch to editing is posted with; absent for an opening which navigates to the address. */
		const EditFormInjectionKey = "diskDocumentHeaderEditForm";

		/** The page which edits the object in place; absent for a page which leads away to an editor. */
		const EditModeAdapterInjectionKey = "diskDocumentHeaderEditModeAdapter";

		const EditorAdapterInjectionKey = "diskDocumentHeaderEditorAdapter";

		const EditUrlInjectionKey = "diskDocumentHeaderEditUrl";

		const FileChatAdapterInjectionKey = "diskDocumentHeaderFileChatAdapter";

		/** The header stands on a page of its own, so the name of the object is the heading of that page. */
		const NameAsPageHeadingInjectionKey = "diskDocumentHeaderNameAsPageHeading";

		/** The shell of the page which owns the presentation mode; absent for a shell which has none. */
		const PresentationAdapterInjectionKey = "diskDocumentHeaderPresentationAdapter";

		/**
		 * Keys the wrapper of the application puts the context of the opening under. Everything here belongs
		 * to the concrete opening and not to the composition, so the components take it by injection instead
		 * of carrying it through props of the components which do not use it.
		 */
		const SaveStatusInjectionKey = "diskDocumentHeaderSaveStatus";

		const ShowPromoImmediatelyInjectionKey = "diskDocumentHeaderShowPromoImmediately";

		/**
		 * The registration of the opening in the roster. The shell of the page serves these actions, and the
		 * server sends their names in the same configuration - the header only compares them with what it
		 * expects, exactly as it does with the name of the pull command.
		 */
		const PresenceActionContract: Readonly<{
			readonly enter: 'presenceEnter';
			readonly heartbeat: 'presenceHeartbeat';
			readonly leave: 'presenceLeave';
		}>;

		/**
		 * The live channel of the roster. The server sends the name of the command in the presence
		 * configuration of the opening; the header keeps the expected value here and compares the two, so the
		 * name is never written down a second time.
		 */
		const PresencePullContract: Readonly<{
			readonly moduleId: 'disk';
			readonly command: 'documentPresence';
		}>;

		/**
		 * The live channel of the roster under the name the pages have always used. The channel itself lives
		 * in the extension of the application of the header and keeps its roster in the store of the header,
		 * so it is created only once that extension has arrived; a stop before that cancels the start.
		 */
		class PresenceChannel {
			constructor(componentName: string, pullClient?: unknown);
			/**
			 * @returns whether the live channel is open; a channel stopped or refused before it arrived is not.
			 */
			start(config: PresenceConfig): Promise<boolean>;
			stop(): void;
		}

		const documentHeaderService: DocumentHeaderService;

		/** Codes the service produces itself; every other code comes from the controller as is. */
		const HeaderServiceErrorCode: Readonly<{
			readonly Unexpected: 'UNEXPECTED';
			readonly InvalidResponse: 'INVALID_RESPONSE';
		}>;

		/**
		 * The composition description from the server to the client model. The header renders exactly the
		 * composition it was given: an unknown element is dropped, a missing one is never added back.
		 *
		 * `presence` and `boost` nodes of the answer are not read on purpose - they repeat the presence of
		 * the matching elements in `elements`, and that is what the components ask about.
		 *
		 * @returns `null` when the answer cannot describe an opening at all - such a composition is refused
		 *          instead of being rendered half-way.
		 */
		function mapCompositionDtoToModel(response: unknown): CompositionModel | null;

		/**
		 * The starting roster to the client model. A participant without a name cannot be shown at all and
		 * is dropped.
		 *
		 * @returns `null` when the answer describes no roster - a refused roster and an empty one are
		 *          different things, and only the first one hides the block.
		 */
		function mapPresenceDtoToModel(response: unknown): PresenceRoster | null;

		/**
		 * @returns `null` when the answer carries no stored name - the caller has nothing to apply then.
		 */
		function mapRenameDto(response: unknown): RenameDto | null;

		/**
		 * Copying of the object address. The address does not depend on the state of the public access and
		 * copying never turns that access on - the header hands over exactly the link it was given.
		 */
		function copyLink(url: string): Promise<boolean>;

		/** @deprecated Document session boost details are available in My Plan. */
		function showBoost(_request: ShowBoostRequest): Promise<void>;

		/**
		 * The scenario of the restriction shown right after the object is opened. Whether it is due at all is
		 * decided before the page is built - the header receives the sign with the context of the opening and
		 * only anchors the scenario to the control of the transition to editing.
		 */
		function showPromo(anchor: HTMLElement | null): Promise<void>;

		/**
		 * The gate is loaded on demand. A refused load leaves the object open: the limit is kept by the server
		 * as well, so the editor answers with the scenario of the restriction itself instead of the promo.
		 * A caller holding a person waiting hands a limit of its own; without it the load is awaited for as
		 * long as it takes, because a scenario shown late is still a scenario shown.
		 */
		function loadPromoGate(analytics?: Partial<BX.UI.Analytics.AnalyticsOptions> | null, limitMs?: number | null): Promise<PromoGate | null>;

		/**
		 * The access of the opening as the composition describes it. An opening whose sharing the tariff of
		 * the portal closed answers with the slider of that restriction and opens no popup - the previous
		 * shells of both editors kept the button and answered the same way.
		 */
		function openAccess(composition: CompositionModel): Promise<void>;

		/**
		 * The header does not own the access popup: it loads `disk.sharing-access-popup` on demand and tells
		 * it whether a chat has to leave the editor surface for a separate browser tab.
		 */
		function openAccessPopup(objectId: number, uniqueCode: string, openChatInNewTab?: boolean): Promise<void>;

		/**
		 * The page is about to be left for the editor of the same object. The session of the current opening
		 * continues there, so the shell of the page is told before the transition: the lifetime of the session
		 * belongs to the shell, and closing it on the way out would take the editing down with it.
		 */
		const BeforeStartEditEvent = "Disk.DocumentHeader:onBeforeStartEdit";

		/**
		 * The code of the opening itself. The item under it does not move the object to a concrete engine:
		 * the server picks the engine again, exactly as it did when the object was opened.
		 */
		const ServerChosenEditor = "onlyoffice";

		/**
		 * The transition to editing. Tariff restrictions and the limit of simultaneous sessions are checked
		 * by the existing gate before anything is opened: it decides whether the editor opens at all or the
		 * scenario of the restriction is shown instead. Another editor of the menu is opened by the package
		 * which owns that transition today, with the rules of the chosen service.
		 */
		function startEdit(request: StartEditRequest): Promise<StartEditOutcome>;

		/**
		 * The presentation mode of a page over the full-screen mode of the browser. The shell of the page
		 * owns it and builds its adapter around the node which goes full-screen.
		 *
		 * The mode is turned on at once, without waiting for the browser: a refused request, or a browser
		 * without the mode at all, still leaves the mode on - only the full screen of the window is missing.
		 */
		class FullscreenPresentation implements PresentationAdapter {
			constructor(container: HTMLElement);
			enter(): void;
			exit(): void;
			isActive(): boolean;
			subscribeToState(listener: StateListener): () => void;
			destroy(): void;
		}

		/** Captions fit while the container is wider than this; 960 is the narrow layout of the mockups. */
		const CaptionsFitWidth = 960;

		/**
		 * Adaptation of the header to the width it actually got. The header lives on a full page and inside
		 * a slider alike, so the only honest measure is its own container - never the window.
		 *
		 * Captions of the buttons go first and everything else only after them: the header gives up
		 * information in that order and never lets a horizontal scrollbar appear instead.
		 *
		 * What it never gives up is a control. Down to 320px the words next to the icons go - the caption of
		 * the transition to editing and the name of the portal mark - while every button stays where it is and
		 * keeps the name it is addressed by.
		 */
		const HeaderWidthLevel: Readonly<{
			readonly Full: 'full';
			readonly IconsOnly: 'iconsOnly';
			readonly Essential: 'essential';
		}>;

		/** Below this width the words standing next to the icons have to go as well. */
		const IconWordsFitWidth = 640;

		/**
		 * Reports the adaptation of the container at once and then on every change of the level. Returns the
		 * function which stops the observation.
		 */
		function observeContainerWidth(container: HTMLElement, listener: (adaptation: WidthAdaptation) => void): () => void;

		function resolveAdaptation(containerWidth: number): WidthAdaptation;

		/**
		 * Codes the header decides on by itself, before a request is made at all. The codes the controller
		 * answers with, and the ones the service adds to them, belong to the service - `HeaderServiceErrorCode`.
		 */
		const HeaderErrorCode: Readonly<{
			readonly NoDocumentSession: 'NO_DOCUMENT_SESSION';
		}>;

		/**
		 * The confirmation an opening sends to its neighbours in the channel of the confirmations. The name of
		 * the command travels in the presence configuration as well, and the header compares the two exactly as
		 * it does with the name of the roster command.
		 */
		const PresenceConfirmationContract: Readonly<{
			readonly moduleId: 'disk';
			readonly command: 'documentPresenceConfirm';
		}>;

		/**
		 * A confirmation is a message of a browser, and the header says so when it subscribes: a message of the
		 * channel of the confirmations then has no path to the one the roster of the server arrives by. The value
		 * repeats `PullClient.SubscriptionType.Client`, written here because the transport is loaded on demand.
		 */
		const PresenceConfirmationSubscriptionType = "client";

		/**
		 * The face of a participant weighs about 64 KB with the extension under it and belongs to the
		 * roster alone, so an opening which draws no roster does not carry it.
		 */
		function loadAvatar(): Promise<DeferredComponent | null>;

		/**
		 * The helpdesk is not a part of the design system, but it is asked for the same way and for the same
		 * reason: it weighs about 160 KB with everything it brings along, and an opening which never runs
		 * into a restriction never needs it. The pages of both office editors load it themselves; the page of
		 * the board does not, and there this is the only way it arrives at all.
		 */
		function loadInfoHelper(): Promise<InfoHelper | null>;

		function loadInput(): Promise<DeferredInput | null>;

		function loadMenu(): Promise<DeferredComponent | null>;

		/** The bubble of the list needs the place it is put in, and that is described by the same extension. */
		function loadPopover(): Promise<DeferredPopover | null>;

		function loadPullClient(): Promise<PullClientClass | null>;

		/**
		 * The extension belongs to the object, not to the name a person edits: the header shows and the field
		 * carries the name without it, while the model and the server keep the name with it. Both sides of
		 * that rule live here alone - split between the header and the rename, it let the extension be
		 * appended twice.
		 */
		/** The name as the header shows it and the field opens with. */
		function toEditableName(storedName: string, extension: string): string;

		/** The name as the model keeps it. An object without an extension stores the edited name as it is. */
		function toStoredName(editedName: string, extension: string): string;
	}
}

type StateListener = (isActive: boolean) => void;

/**
 * The `disk.api.documentHeader` controller. A refusal is returned to the caller instead of being
 * thrown: a header that cannot be described must not take the opened object down with it.
 */
declare class DocumentHeaderService {
	getComposition(documentSessionHash: string, unifiedLinkSignature?: string, shortLinkCode?: string): Promise<BX.Disk.HeaderServiceResult<BX.Disk.CompositionModel>>;
	getPresence(documentSessionHash: string, unifiedLinkSignature?: string): Promise<BX.Disk.HeaderServiceResult<BX.Disk.PresenceRoster>>;
	rename(documentSessionHash: string, newName: string): Promise<BX.Disk.HeaderServiceResult<BX.Disk.RenameDto>>;
	/**
	 * The renaming of an opening which holds no session of a document: the object is renamed by its unified
	 * link, as the Disk renames it, so the rights of the link count as well as the rights on the object.
	 *
	 * @param newName the whole name, the extension included
	 */
	renameByUnifiedLink(uniqueCode: string, newName: string): Promise<BX.Disk.HeaderServiceResult<BX.Disk.RenameDto>>;
}

export {};
