/* eslint-disable */
declare global {
	namespace BX.Note {
		/**
		 * The only door of the module's frontend to the server. It takes the action name whole -
		 * no prefix is glued here - unwraps a successful answer down to `response.data` and rejects with a
		 * single error type, so no caller has to read `errors[0]` on its own.
		 */
		class AjaxControllerClient {
			run<Result = any>(action: string, data?: ActionPayload, options?: ActionOptions$1): Promise<Result>;
			buildActionUrl(action: string, rawParams?: ActionFields): string;
		}

		/**
		 * The single failure type of note.client. Every caller reads the refusal from here instead
		 * of digging into `errors[0]` itself: the whole list of codes is kept, because a refusal is not
		 * guaranteed to come first and matching only the first code loses it silently.
		 */
		class NoteRequestError extends Error {
			codes: string[];
			code: string;
			response: ServerAnswer | null;
			customData: Record<string, unknown> | null;
			isAccessDenied: boolean;
			isRequestFailure: boolean;
			constructor(message: string, codes?: string[], response?: ServerAnswer | null);
			static fromRejection(rejection: unknown): NoteRequestError;
		}

		const ACCESS_DENIED_CODE = "NOTE_ACCESS_DENIED";

		const LICENSE_BLOCKED_CODE = "NOTE_LICENSE_BLOCKED";

		const NETWORK_ERROR_CODE = "NETWORK_ERROR";

		const INVALID_RESPONSE_CODE = "NOTE_INVALID_RESPONSE";

		const PUBLIC_SCOPE_MISSING_CODE = "NOTE_PUBLIC_SCOPE_MISSING";

		const COMBAT_ACTION_IN_PUBLIC_CODE = "NOTE_COMBAT_ACTION_IN_PUBLIC";

		const PUBLIC_ACTION_IN_URL_CODE = "NOTE_PUBLIC_ACTION_IN_URL";

		const EXTERNAL_ACCESS_TREE_TOO_LARGE_CODE = "NOTE_EXTERNAL_ACCESS_TREE_TOO_LARGE";

		/**
		 * The client for the places that have nowhere to take it from outside - static APIs of `note.ui.*`
		 * and small consumers. Where the client is visible in the signature (the editor, the sidebar) it
		 * still comes from the caller: substituting it here is meant for one call at application start.
		 */
		function getNoteClient(): AjaxControllerClient;

		function setNoteClient(client: AjaxControllerClient): void;

		function getRefusalHandler(): RefusalHandler | null;

		function setRefusalHandler(handler: RefusalHandler | null): void;

		const REFUSAL_REJECT = "reject";

		/**
		 * The refusal surface of note.client, added for the public circuit and additive by design:
		 * with no handler set the client behaves exactly as it did before, so the main interface is not
		 * touched at all.
		 *
		 * The split of duties: the client publishes the refusal outwards in the form of `NoteRequestError`
		 * and owns the repetition of the interrupted request; the decision of what the refusal means - and
		 * which window to raise - belongs to the caller. The client knows nothing about windows.
		 *
		 * The handler is module-level and not per-instance on purpose: the panel builds a client of its own
		 * (`createSidebarFeature`), the editor takes the module one, and small consumers call
		 * `getNoteClient()`. A per-instance hook would leave the panel uncovered and would turn "one place
		 * of interception" into "one place per client".
		 */
		const REFUSAL_RETRY = "retry";

		/**
		 * Called once by the application start when the mount says the circuit is public. The
		 * combat circuit never calls it, and its actions are not public ones, so nothing is added to a
		 * single combat request.
		 *
		 * The argument is the base the router of the application is mounted on, and it is the one form of
		 * the address the client keeps: the token is read out of it instead of the base being assembled back
		 * from the token. The base is built by the server alone (the note.public component asks
		 * ExternalAccessProvider::publicBasePath() for it), so a directory of a site travels here by itself,
		 * and there is no second place where /pub/note/ is glued to a token.
		 */
		function setPublicScope(routerBase: mixed): void;

		function getPublicScopeToken(): string;

		function getPublicRouterBase(): string;

		function isPublicAction(action: mixed): boolean;

		/**
		 * Whether this browser is serving a visitor of a link. The token answers it and no second flag is
		 * kept beside it: the application sets the scope once at start and clears it on the way out, so a
		 * circuit that has a link is exactly a circuit that has a token.
		 */
		function isPublicCircuit(): boolean;

		/**
		 * A combat action of the module - one a visitor may not call at all.
		 *
		 * Naming them this way rather than listing them is what makes the ban structural: a service added
		 * tomorrow is refused by the prefix of its action without anybody remembering to add it anywhere.
		 */
		function isCombatModuleAction(action: mixed): boolean;

		/**
		 * The scope of a public request lives here and nowhere else.
		 *
		 * Every public action is refused without the token of the link: the server pre-filter
		 * (`ExternalAccessLink`) reads the scope from the `token` field of the request and answers
		 * `NOTE_EXTERNAL_ACCESS_DENIED` when it is missing. That refusal is indistinguishable from a dead
		 * link, so a service that forgot the token looks exactly like a visitor whose access was revoked -
		 * which is why the token is not a parameter of any call: the client adds it by the name of the
		 * action, and a new service cannot forget what it never passes.
		 *
		 * Module-level, like the refusal handler of the same extension and for the same reason: the panel
		 * builds a client of its own, the editor takes the one it is given, small consumers call
		 * `getNoteClient()`. A per-instance token would leave whichever client was built without it
		 * sending scope-less requests.
		 */
		const PUBLIC_ACTION_PREFIX = "note.external.";

		const PUBLIC_SCOPE_FIELD = "token";

		/**
		 * The tree of the link, read once for the whole visit.
		 *
		 * Three parts of the interface walk the same tree - the panel opens branches by it, the list of
		 * articles is flattened out of it, the breadcrumb of a document is traced through it - and the
		 * answer describes the whole base at once. Each of them used to keep a memory of its own, so one
		 * arrival of a visitor asked the server for the same tree three times.
		 *
		 * The memory therefore lives here, beside the scope of the link and for the same reason: the panel
		 * builds a client of its own, the editor takes the one it is given, the list of articles calls
		 * `getNoteClient()`. Kept per instance it would be a memory per client, which is what it already
		 * was.
		 *
		 * Staleness is no worse than in the combat circuit: a visitor's channel carries the revoke and
		 * nothing else, so no part of the interface learns of a new article until the page is reopened
		 * either way. A failed read is not kept - the next opening tries anew.
		 */
		function readPublicTree(client: ApiClient): Promise<Object[]>;

		/**
		 * Drops what was read. Called with the scope of the link: a tree belongs to the link it was read
		 * against, and a tree left behind would be handed to the next mount as if it were its own.
		 */
		function forgetPublicTree(): void;
	}
}

type ActionPayload = ActionFields | FormData;

type ActionFields = Record<string, unknown>;

type ActionOptions$1 = {
	navigation?: {
		page?: number;
		size?: number;
	};
	signal?: AbortSignal;
	onUploadProgress?: (loaded: number, total: number | null) => void;
};

type ServerAnswer = Record<string, unknown>;

/**
 * The action name comes along with the error: a handler that raises a window over a refusal has to
 * be able to leave its own confirming request out, otherwise the window re-opens itself over its own
 * answer.
 */
type RefusalHandler = (error: BX.Note.NoteRequestError, action: string) => Promise<RefusalVerdict> | RefusalVerdict;

type RefusalVerdict = 'retry' | 'reject';

type ApiClient = {
	run(action: string, data?: Object): Promise<mixed>;
};

export {};
