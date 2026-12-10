import { ajax, Event, Type, Uri } from 'main.core';
import {
	COMBAT_ACTION_IN_PUBLIC_CODE,
	NoteRequestError,
	PUBLIC_ACTION_IN_URL_CODE,
	PUBLIC_SCOPE_MISSING_CODE,
} from './request-error';
import { getRefusalHandler, REFUSAL_RETRY } from './refusal';
import {
	getPublicScopeToken,
	isCombatModuleAction,
	isPublicAction,
	isPublicCircuit,
	PUBLIC_SCOPE_FIELD,
} from './public-scope';

const AJAX_ENDPOINT = '/bitrix/services/main/ajax.php';

function createAbortError(): DOMException
{
	return new DOMException('Request aborted', 'AbortError');
}

export type ActionFields = Record<string, unknown>;

// What a request carries: the flat fields of an action or a body built by the caller. Uploading a
// file is the second kind - a FormData holds its parts in an internal list and has no enumerable
// properties at all, so anything that reads it as an object reads an empty object.
export type ActionPayload = ActionFields | FormData;

function isBody(data: ActionPayload): boolean
{
	return !Type.isUndefined(globalThis.FormData) && data instanceof FormData;
}

// Paging goes as an option, not as data: the core fills PageNavigation from the `nav` parameter,
// which only the `navigation` option adds, and it has no place inside `data`.
export type ActionOptions = {
	navigation?: { page?: number, size?: number },
	// Cancellation of a request already on the wire: the core hands the XHR out through
	// `onrequeststart`, and that is the only place it can be aborted from. An upload the reader
	// walked away from stops instead of holding the connection to its end.
	signal?: AbortSignal,
	// Progress of sending the body; the total is null while the browser cannot tell the length.
	onUploadProgress?: (loaded: number, total: number | null) => void,
};

/**
 * The form body of the core carries strings only, and two kinds of value do not survive the trip.
 *
 * A boolean is written into the body as the word `true` or `false`, and the parameter binder hands
 * that word to PHP without a cast: any non-empty string is true there, so a `false` asks the server
 * for exactly the opposite of what the caller meant. A key whose value is null or undefined is
 * dropped from the body on the way out, silently.
 *
 * Both are decided here, once, for every action of the module: a boolean travels as `1` or `0`, and
 * a null-like value is removed on purpose, so that "the field is not sent" stays a deliberate value
 * of a protocol and is visible in the code instead of happening somewhere in the core.
 */
function normalizeFields(data: ActionFields): ActionFields
{
	const fields: ActionFields = {};

	Object.entries(data).forEach(([name, value]: [string, unknown]): void => {
		if (Type.isNil(value))
		{
			return;
		}

		fields[name] = normalizeValue(value);
	});

	return fields;
}

function normalizeValue(value: unknown): unknown
{
	if (Type.isBoolean(value))
	{
		return value ? '1' : '0';
	}

	if (Type.isArray(value))
	{
		// A null inside a list is dropped as well: the core leaves an empty slot behind it, and an
		// empty slot is not a value the server can read.
		return value
			.filter((item: unknown): boolean => !Type.isNil(item))
			.map((item: unknown): unknown => normalizeValue(item))
		;
	}

	if (Type.isPlainObject(value))
	{
		return normalizeFields(value as ActionFields);
	}

	return value;
}

/**
 * The only door of the module's frontend to the server. It takes the action name whole -
 * no prefix is glued here - unwraps a successful answer down to `response.data` and rejects with a
 * single error type, so no caller has to read `errors[0]` on its own.
 */
export class AjaxControllerClient
{
	run<Result = any>(action: string, data: ActionPayload = {}, options: ActionOptions = {}): Promise<Result>
	{
		let fields = null;
		try
		{
			fields = this.#withPublicScope(action, data);
		}
		catch (error)
		{
			// A rejection, not a throw: `run` answers with a promise everywhere else, and a caller
			// that never sees a synchronous failure would swallow this one on the way.
			return Promise.reject(NoteRequestError.fromRejection(error));
		}

		// No refusal handler means the combat circuit: the request goes the way it always went, down
		// to the very same promise chain. The public circuit is the only one that installs a handler.
		if (getRefusalHandler() === null)
		{
			return this.#send(action, fields, options);
		}

		return this.#sendWithRefusalHandling(action, fields, options);
	}

	/**
	 * The scope of a public request is added here by the name of the action, so no call site carries
	 * it and no new service can forget it. The token of the caller is left alone - the password
	 * window knows its own link before the application does.
	 */
	#withPublicScope(action: string, data: ActionPayload): ActionPayload
	{
		if (!isPublicAction(action))
		{
			this.#assertNotCombatInPublic(action);

			return data;
		}

		// A body is written into, not rebuilt: its parts are files as well as fields, and copying it
		// field by field is exactly what this client used to do to every FormData it was given.
		if (isBody(data))
		{
			return this.#withPublicScopeInBody(action, data as FormData);
		}

		const fields = Type.isPlainObject(data) ? data : {};
		if (Type.isStringFilled(fields[PUBLIC_SCOPE_FIELD]))
		{
			return fields;
		}

		const token = getPublicScopeToken();
		if (!Type.isStringFilled(token))
		{
			throw new NoteRequestError(
				`The public action ${action} is called with no scope of a link.`,
				[PUBLIC_SCOPE_MISSING_CODE],
			);
		}

		return { ...fields, [PUBLIC_SCOPE_FIELD]: token };
	}

	/**
	 * The public circuit may call the public actions of the module and nothing else.
	 *
	 * Kept here rather than at the call sites on purpose: a branch per service says what a visitor
	 * is meant to call, and the ban has to say what he CAN call. Every request of the module goes
	 * through this one door, so a combat action reaching it is a defect of ours - it is refused
	 * before it leaves the browser instead of being sent for the server to answer with "log in".
	 */
	#assertNotCombatInPublic(action: string): void
	{
		if (!isPublicCircuit() || !isCombatModuleAction(action))
		{
			return;
		}

		throw new NoteRequestError(
			`The combat action ${action} is called from the public circuit.`,
			[COMBAT_ACTION_IN_PUBLIC_CODE],
		);
	}

	/**
	 * A public action never gets an address of its own. Its scope is the token of the link, and a
	 * token in a query string is carried into the browser history, into the log of the web server and
	 * into the referer of the next request - the very leak the whole circuit is built around. A
	 * scenario that does need an address for a visitor has to be given a one-time key, not the secret
	 * of the link, and that is a decision to be made rather than to be arrived at by accident.
	 */
	#assertPublicActionHasNoUrl(action: string): void
	{
		if (!isPublicAction(action))
		{
			return;
		}

		throw new NoteRequestError(
			`The public action ${action} is asked for an address instead of a request.`,
			[PUBLIC_ACTION_IN_URL_CODE],
		);
	}

	#withPublicScopeInBody(action: string, body: FormData): FormData
	{
		if (Type.isStringFilled(body.get(PUBLIC_SCOPE_FIELD)))
		{
			return body;
		}

		const token = getPublicScopeToken();
		if (!Type.isStringFilled(token))
		{
			throw new NoteRequestError(
				`The public action ${action} is called with no scope of a link.`,
				[PUBLIC_SCOPE_MISSING_CODE],
			);
		}

		body.set(PUBLIC_SCOPE_FIELD, token);

		return body;
	}

	/**
	 * The repetition of an interrupted request belongs to the client: the caller gets either
	 * the data it asked for or a refusal, and never a "try again yourself". Exactly one repetition -
	 * a second refusal of the same request means the handler could not help, and looping on it would
	 * hammer the server behind a window the visitor is looking at.
	 */
	async #sendWithRefusalHandling<Result>(
		action: string,
		data: ActionPayload,
		options: ActionOptions,
	): Promise<Result>
	{
		try
		{
			return await this.#send(action, data, options);
		}
		catch (rejection)
		{
			// `#send` rejects with this type already; the pass through `fromRejection` is what makes
			// it visible to the compiler and costs nothing - an error of ours is returned as is.
			const error = NoteRequestError.fromRejection(rejection);
			const handler = getRefusalHandler();
			if (handler === null)
			{
				throw error;
			}

			let verdict = null;
			try
			{
				verdict = await handler(error, action);
			}
			catch
			{
				// A handler that fell over does not turn into a failure of its own: the caller must
				// still see the refusal that started all this.
				throw error;
			}

			if (verdict !== REFUSAL_RETRY)
			{
				throw error;
			}

			return this.#send(action, data, options);
		}
	}

	#send<Result>(action: string, data: ActionPayload, options: ActionOptions): Promise<Result>
	{
		// A body goes to the core as it was built. The normalization below reads its argument as an
		// object of fields, and a FormData answers such a reading with nothing: the request used to
		// leave the browser empty and the server answered that it could not find the parameters the
		// caller had put into the body.
		const config: {
			data: ActionPayload,
			navigation?: { page?: number, size?: number },
			onrequeststart?: (xhr: XMLHttpRequest) => void,
			onprogressupload?: (event: ProgressEvent) => void,
		} = {
			data: isBody(data) ? data : normalizeFields(data as ActionFields),
		};
		if (Type.isPlainObject(options.navigation))
		{
			config.navigation = options.navigation;
		}

		const onUploadProgress = options.onUploadProgress;
		if (Type.isFunction(onUploadProgress))
		{
			config.onprogressupload = (event: ProgressEvent): void => {
				onUploadProgress(event.loaded, event.lengthComputable ? event.total : null);
			};
		}

		const signal = options.signal ?? null;
		if (signal?.aborted)
		{
			return Promise.reject(NoteRequestError.fromRejection(createAbortError()));
		}

		let request: XMLHttpRequest | null = null;
		const abortRequest = (): void => {
			request?.abort();
		};
		if (signal)
		{
			config.onrequeststart = (xhr: XMLHttpRequest): void => {
				request = xhr;
				if (signal.aborted)
				{
					xhr.abort();
				}
			};
			Event.bind(signal, 'abort', abortRequest, { once: true });
		}

		// The core answers with its own legacy promise, and that promise catches whatever its handlers
		// throw: it writes the error and a stack trace into the console and only then rejects the next
		// link of the chain (BX.Promise.execute). Our own conversion of a refusal is a throw like any
		// other, so an expected answer - "the password is required" - was leaving a trace in the console
		// of a visitor who did nothing wrong. Adopting the answer into a native promise takes our
		// handlers off the legacy chain: the core sees only resolve and reject, and neither ever throws.
		return Promise.resolve(ajax.runAction(action, config))
			.then((response: { data: Result }): Result => response.data)
			.catch((rejection: unknown): never => {
				throw NoteRequestError.fromRejection(signal?.aborted ? createAbortError() : rejection);
			})
			.finally((): void => {
				if (signal)
				{
					Event.unbind(signal, 'abort', abortRequest);
				}

				request = null;
			})
		;
	}

	// For the places that need an address rather than a request - the archive download goes to the
	// browser, not through XHR.
	buildActionUrl(action: string, rawParams: ActionFields = {}): string
	{
		this.#assertPublicActionHasNoUrl(action);

		const uri = new Uri(AJAX_ENDPOINT);
		uri.setQueryParam('action', action);

		// Only the ban on a combat action in the public circuit is left to check here: a public action
		// has already been refused above, so no scope is ever added to an address.
		const params = this.#withPublicScope(action, rawParams);

		if (Type.isPlainObject(params))
		{
			// The same booleans and the same dropped nulls as in a request of this action: an address
			// the browser follows on its own reaches the very same parameter binder.
			// Uri keeps the value as it was given, so the escaping is ours: an unescaped space or
			// ampersand in a token would split the address into another parameter.
			Object.entries(normalizeFields(params)).forEach(([name, value]: [string, unknown]): void => {
				uri.setQueryParam(name, encodeURIComponent(String(value)));
			});
		}

		return uri.toString();
	}
}
