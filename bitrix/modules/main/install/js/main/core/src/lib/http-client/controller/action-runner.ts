import Type from '../../type';
import { ControllerError, HttpClientError, HttpError, ParseError } from '../errors';
import { isRelayedResponse } from '../cross-tab-lock';
import { type HttpClient } from '../http-client';
import { withRetryCount } from '../retry';
import { processAssets, type AjaxAssets } from './assets';
import { getCsrfToken, getSiteId, setCsrfToken } from './csrf';
import { parseEnvelope } from './envelope';
import { bxAjaxHeaderName, csrfHeaderName, siteIdHeaderName } from './internal/portal-headers';
import { isSameOrigin } from './internal/same-origin';
import {
	type ActionOptions,
	type AjaxEnvelope,
	type AjaxNavigation,
	type ClientConfig,
	type ComponentActionMode,
	type ComponentActionOptions,
	type EffectiveRequestConfig,
	type HttpResponse,
	type QueryParams,
	type RequestConfig,
} from '../types';

const defaultControllerEndpoint = '/bitrix/services/main/ajax.php';

// the action name grammar of the backend resolver (main/lib/engine/Router.php + Resolver.php):
// an optional vendor prefix before ":" (the module id alphabet, see ModuleManager::isValidModule)
// and at least two dot-separated segments — the module id, then the controller path and the action
const actionNamePattern = /^(?:[\w.-]+:)?[\w-]+(?:\.[\w-]+)+$/;

// the component name grammar of the backend (CComponentEngine::checkComponentName):
// an optional namespace before ":" and dot-separated segments of the component name
const componentNamePattern = /^(?:[\w.-]+:)?[\w-]+(?:\.[\w-]+)*$/;

// the action of a component is a name of its controller, not a module path: no vendor, no module
const componentActionNamePattern = /^[\w.-]+$/;

const componentModes: ReadonlySet<ComponentActionMode> = new Set(['ajax', 'class']);

/**
 * What addresses a call on the controller endpoint: the query parameters the
 * router resolves the controller by and, for a component, the signed parameters
 * the component is built from. It is fixed once per call and every send of the
 * call, a re-send included, is addressed by the same target.
 */
type ActionTarget = {
	query: QueryParams;
	signedParameters: string | null;
};

function isValidAnalytics(analytics: Record<string, unknown>): boolean
{
	const requiredFields = ['event', 'tool', 'category'];
	const invalidRequired = requiredFields.find((field) => !Type.isStringFilled(analytics[field]));
	if (!Type.isUndefined(invalidRequired))
	{
		console.error(
			`main.core HttpClient: the "${invalidRequired}" property in the {analytics} object must be a non-empty string.`,
		);

		return false;
	}

	const additionalFields = ['p1', 'p2', 'p3', 'p4', 'p5'];
	const invalidAdditional = additionalFields.find((field) => {
		const value = analytics[field];

		return (
			!Type.isUndefined(value)
			&& (!Type.isString(value) || value.split('_').length > 2)
		);
	});
	if (!Type.isUndefined(invalidAdditional))
	{
		console.error(
			`main.core HttpClient: the "${invalidAdditional}" property in the {analytics} object`
			+ ' must be a string containing at most one underscore.',
		);

		return false;
	}

	return true;
}

/**
 * Turns the `analytics`/`analyticsLabel` options into the `st`/`analyticsLabel`
 * query parameters. Invalid `analytics` is reported to the console and skipped,
 * the request itself is never blocked.
 */
function buildAnalyticsParams(options: ActionOptions): QueryParams
{
	const params: QueryParams = {};
	const label = options.analyticsLabel;
	if (Type.isStringFilled(label) || Type.isPlainObject(label))
	{
		params.analyticsLabel = label;
	}

	if (Type.isUndefined(options.analytics))
	{
		return params;
	}

	if (!Type.isPlainObject(options.analytics))
	{
		console.error('main.core HttpClient: {analytics} must be an object and is skipped.');

		return params;
	}

	if (!Type.isUndefined(params.analyticsLabel))
	{
		delete params.analyticsLabel;
		console.error(
			'main.core HttpClient: only {analytics} or {analyticsLabel} should be used.'
			+ ' If both are present, {analyticsLabel} will be ignored.',
		);
	}

	if (isValidAnalytics(options.analytics))
	{
		params.st = options.analytics;
	}
	else
	{
		console.error('main.core HttpClient: {analytics} is invalid and is skipped.');
	}

	return params;
}

function buildNavigationValue(navigation: AjaxNavigation | undefined): string | null
{
	if (!Type.isPlainObject(navigation))
	{
		return null;
	}

	const parts: string[] = [];
	if (navigation.page)
	{
		parts.push(`page-${navigation.page}`);
	}

	// eslint-disable-next-line unicorn/explicit-length-check -- page size is a number: NaN and 0 skip, -1 is kept
	if (navigation.size)
	{
		parts.push(`size-${navigation.size}`);
	}

	return parts.length > 0 ? parts.join('-') : null;
}

function assertActionName(name: unknown): asserts name is string
{
	if (!Type.isString(name) || !actionNamePattern.test(name))
	{
		// a malformed name never reaches the url: the call is rejected before the request is built
		throw new TypeError(`main.core HttpClient: invalid action name: "${String(name)}".`);
	}
}

/**
 * Validates a component call before any request is built and turns it into the
 * target of the call. A call the backend could never route — a malformed name,
 * an unknown mode, signed parameters outside the POST form data — is a
 * programmer error and rejects with a `TypeError`.
 */
function buildComponentTarget(component: unknown, action: unknown, options: ComponentActionOptions): ActionTarget
{
	if (!Type.isString(component) || !componentNamePattern.test(component))
	{
		throw new TypeError(`main.core HttpClient: invalid component name: "${String(component)}".`);
	}

	if (!Type.isString(action) || !componentActionNamePattern.test(action))
	{
		throw new TypeError(`main.core HttpClient: invalid component action name: "${String(action)}".`);
	}

	const { mode = 'ajax', signedParameters, method = 'POST', json } = options;
	if (!componentModes.has(mode))
	{
		throw new TypeError(`main.core HttpClient: invalid component action mode: "${String(mode)}".`);
	}

	const query: QueryParams = { c: component, action, mode };
	if (Type.isUndefined(signedParameters))
	{
		return { query, signedParameters: null };
	}

	if (!Type.isString(signedParameters))
	{
		throw new TypeError('main.core HttpClient: {signedParameters} must be a string.');
	}

	// the backend reads the signed parameters from `$_POST` only, which PHP fills for
	// a form-encoded POST alone: any other call would silently lose them on the server
	if (method.toUpperCase() !== 'POST' || !Type.isUndefined(json))
	{
		throw new TypeError(
			'main.core HttpClient: {signedParameters} travel in the POST form data'
			+ ' and can be sent only with the POST method and without a json payload.',
		);
	}

	return { query, signedParameters };
}

/**
 * The form body of a call: the `data` option as is or, for a component with
 * signed parameters, a copy of it with the parameters added — the caller's
 * object stays untouched, and every send of the call gets the same body however
 * many times it is rebuilt.
 */
function buildFormBody(target: ActionTarget, options: ActionOptions): Record<string, unknown> | FormData | undefined
{
	const { data } = options;
	const { signedParameters } = target;
	if (signedParameters === null)
	{
		return data;
	}

	if (data instanceof FormData)
	{
		const copy = new FormData();
		data.forEach((value, key) => copy.append(key, value));
		copy.set('signedParameters', signedParameters);

		return copy;
	}

	return { ...data, signedParameters };
}

/**
 * What a re-send of an action carries over from the send that asked for it: the
 * retries the operation has already spent, the moment the operation started, the
 * fresh token of a silent CSRF re-send and whether the call has left the
 * cross-tab lock for requests of its own.
 *
 * The retry loop of the transport lives inside one `#send`, so the re-send
 * would otherwise open budgets of its own — of attempts and of time — and the
 * two loops would multiply. Carrying both over makes the pair "attempt + its
 * CSRF re-send" cost exactly one unit of the budget, as the layer requires.
 */
type Resend = {
	// the token of the silent CSRF re-send, `null` while the call has not made one
	csrfToken: string | null;
	spentRetries: number;
	startedAt: number;
	// the waiting tab of the cross-tab lock sends its own requests, see `#needsOwnRequest`
	ownRequest: boolean;
};

type SpentBudget = Pick<Resend, 'spentRetries' | 'startedAt'>;

/**
 * Retries the finished send has spent, taken from the error it ended with. A
 * successful send reports the same number on `retryCount` of its response, so
 * both outcomes of one send are equally able to tell the budget they consumed.
 */
function spentRetriesOf(error: unknown): number
{
	return error instanceof HttpClientError ? error.retryCount : 0;
}

/**
 * Hands the request of a re-send what the send that asked for it has already
 * consumed, so the re-send continues that series instead of restarting
 * it: the attempts from the count it spent, the budget of time from its start.
 * Both fields are internal to the layer and never part of the public config.
 */
function carryOverSpentBudget(config: RequestConfig, resend: Resend | null): void
{
	if (resend === null)
	{
		return;
	}

	const internal = config as EffectiveRequestConfig;
	internal.startedAt = resend.startedAt;
	if (resend.spentRetries > 0)
	{
		internal.spentRetries = resend.spentRetries;
	}
}

/**
 * Sends the own request of a waiting tab past the cross-tab lock. The key is set
 * empty rather than dropped: unlike a missing one, an empty key opts out of an
 * instance default as well. The key alone is not enough, since a request
 * interceptor may give it back, so the transport is also told to skip the lock.
 */
function leaveCrossTabLock(config: RequestConfig, resend: Resend | null): void
{
	if (resend?.ownRequest)
	{
		config.crossTabLockKey = '';
		(config as EffectiveRequestConfig).skipCrossTabLock = true;
	}
}

/**
 * Finds a fresh CSRF token in the `invalid_csrf` controller error.
 * A missing `customData` (or a `customData` without a token) is not an error:
 * the client just skips the silent retry.
 */
function extractCsrfRetryToken(envelope: AjaxEnvelope<unknown>): string | null
{
	const csrfError = envelope.errors.find((error) => error?.code === 'invalid_csrf');
	if (Type.isUndefined(csrfError))
	{
		return null;
	}

	const { customData } = csrfError;
	if (!Type.isPlainObject(customData) || !Type.isStringFilled((customData as { csrf?: unknown }).csrf))
	{
		return null;
	}

	return (customData as { csrf: string }).csrf;
}

/**
 * The built-in asset pipeline: when a successful action response is marked
 * with the `X-Process-Assets` header, the css/js/settings assets listed in
 * `envelope.data.assets` are loaded before the consumer promise resolves.
 */
async function loadResponseAssets(response: HttpResponse): Promise<void>
{
	// the asset pipeline is a same-origin protocol: a cross-origin controllerEndpoint
	// (or the final url after a redirect) must never drive the loading of same-origin
	// scripts or the insertion of settings strings
	if (!isSameOrigin(response.raw?.url) || !response.headers.get('X-Process-Assets'))
	{
		return;
	}

	const envelopeData = parseEnvelope(response)?.data;
	if (Type.isPlainObject(envelopeData))
	{
		await processAssets((envelopeData as { assets?: AjaxAssets }).assets);
	}
}

/**
 * The Engine controllers action mechanics (`/bitrix/services/main/ajax.php`)
 * driven over the transport `HttpClient`: action url and query, CSRF/site
 * headers for same-origin requests, one silent CSRF retry, envelope parsing,
 * the built-in asset pipeline and the two-level error model (`ControllerError`
 * over transport errors). It is an internal detail of `HttpClient#action`; user
 * interceptors live on the transport level and are not touched here.
 *
 * The runner only decides when to add the portal headers; the security invariant
 * "the portal headers never cross the origin" is enforced by the transport itself
 * on the final url of every request (see `HttpClient`), so an interceptor rewrite
 * of the action url cannot smuggle them off-origin.
 */
export class ActionRunner
{
	#client: HttpClient;
	#endpoint: string;
	#sameOrigin: boolean;

	constructor(client: HttpClient, config: ClientConfig)
	{
		this.#client = client;
		// the action url is resolved against the current page, so the instance `baseUrl`
		// (which may point to another origin) never affects where an action is sent
		this.#endpoint = new URL(config.controllerEndpoint ?? defaultControllerEndpoint, window.location.href).toString();
		this.#sameOrigin = isSameOrigin(this.#endpoint);
	}

	/**
	 * Calls an Engine controller action and resolves with the whole envelope
	 * (`{status, data, errors}`) when its status is `success`.
	 */
	async run<T = unknown>(name: string, options: ActionOptions = {}): Promise<AjaxEnvelope<T>>
	{
		assertActionName(name);

		return this.#send<T>({ query: { action: name }, signedParameters: null }, options, null);
	}

	/**
	 * Calls an action of a component controller (the `c`/`mode` routing of the
	 * Engine) and resolves with the whole envelope when its status is `success`.
	 * The call goes through the same pipeline as `run`: portal headers, the CSRF
	 * re-send, the asset pipeline, retries and the cross-tab lock.
	 */
	async runComponent<T = unknown>(
		component: string,
		action: string,
		options: ComponentActionOptions = {},
	): Promise<AjaxEnvelope<T>>
	{
		const target = buildComponentTarget(component, action, options);

		return this.#send<T>(target, options, null);
	}

	async #send<T>(target: ActionTarget, options: ActionOptions, resend: Resend | null): Promise<AjaxEnvelope<T>>
	{
		// the operation starts with the first send and a re-send continues it: both
		// budgets of the policy — of attempts and of time — are measured from here
		const startedAt = resend === null ? Date.now() : resend.startedAt;
		// a response relayed from another tab reports no retries of this one, so a re-send
		// that ended up waiting keeps the count the call has already spent instead of zero
		const spentBefore = resend?.spentRetries ?? 0;
		const config = this.#buildRequestConfig(target, options, resend);

		// eslint-disable-next-line init-declarations -- assigned in try; the catch always leaves
		let response: HttpResponse;
		try
		{
			response = await this.#client.request(config);
		}
		catch (error)
		{
			const errorResponse = error instanceof HttpError ? error.response : null;
			const errorEnvelope = errorResponse === null ? null : parseEnvelope<T>(errorResponse);
			if (errorResponse === null || errorEnvelope === null)
			{
				// NetworkError, TimeoutError, the caller's AbortError, ParseError
				// or an HTTP error without an envelope in the body, passed through as is
				throw error;
			}

			// an envelope inside a non-2xx body (e.g. 401 from the Authentication prefilter)
			return this.#resolveEnvelope<T>(
				errorEnvelope,
				errorResponse,
				target,
				options,
				resend,
				{ spentRetries: Math.max(spentRetriesOf(error), spentBefore), startedAt },
			);
		}

		const envelope = parseEnvelope<T>(response);
		if (envelope === null)
		{
			// the transport series is already over here, so the error of the action path
			// carries the counter the loop published on the response it succeeded with
			throw withRetryCount(
				new ParseError({ url: response.raw?.url, responseType: 'json' }),
				response.retryCount,
			);
		}

		// the response carries the retries the send spent, so a send that retried a
		// transport failure and then got an `invalid_csrf` envelope over HTTP 200
		// hands the re-send what is left of the budget instead of a fresh one
		return this.#resolveEnvelope<T>(
			envelope,
			response,
			target,
			options,
			resend,
			{ spentRetries: Math.max(response.retryCount, spentBefore), startedAt },
		);
	}

	async #resolveEnvelope<T>(
		envelope: AjaxEnvelope<T>,
		response: HttpResponse,
		target: ActionTarget,
		options: ActionOptions,
		resend: Resend | null,
		spent: SpentBudget,
	): Promise<AjaxEnvelope<T>>
	{
		const csrfToken = resend?.csrfToken ?? null;
		const ownRequest = resend?.ownRequest ?? false;
		const csrfRetried = csrfToken !== null;
		// a fresh token is trusted only from a same-origin response: a cross-origin
		// controllerEndpoint (or the final url after a redirect) must never be able to
		// write an arbitrary `bitrix_sessid` into the shared page-wide CSRF state
		if (!csrfRetried && isSameOrigin(response.raw?.url))
		{
			const freshToken = extractCsrfRetryToken(envelope);
			if (freshToken !== null)
			{
				setCsrfToken(freshToken);

				// exactly one silent retry, rebuilt from the original options. It carries
				// the retries this send already spent and the start of the operation, so
				// the pair costs one unit of the retry budget instead of opening a second
				// one — of attempts and of time alike
				return this.#send<T>(target, options, { ...spent, csrfToken: freshToken, ownRequest });
			}
		}

		if (!ownRequest && this.#needsOwnRequest(envelope, response))
		{
			// the call leaves the lock once and for all: every further send of it, the
			// CSRF re-send included, is a request of this tab answered by the server
			return this.#send<T>(target, options, { ...spent, csrfToken, ownRequest: true });
		}

		// a non-2xx envelope is a controller error even when its own status claims success
		if (envelope.status !== 'success' || !response.ok)
		{
			throw withRetryCount(new ControllerError({ envelope, httpStatus: response.status }), spent.spentRetries);
		}

		try
		{
			await loadResponseAssets(response);
		}
		catch (error)
		{
			// the asset pipeline runs after the send succeeded and knows nothing about
			// the series that delivered the response, so the counter is published here
			throw withRetryCount(error, spent.spentRetries);
		}

		return envelope;
	}

	/**
	 * A waiting tab of the cross-tab lock settles with a response rebuilt out of a
	 * channel message, and two decisions of this runner may rest on a real exchange
	 * only: the token of the silent CSRF re-send and the asset pipeline. When the
	 * relayed response calls for one of them, the tab repeats the request itself,
	 * outside the lock, and its own response decides exactly as it does for the
	 * leader. The message itself decides nothing: its token is never used and the
	 * assets it lists are never loaded. A foreign endpoint is left alone, since its
	 * real response would not drive either decision anyway.
	 */
	#needsOwnRequest(envelope: AjaxEnvelope<unknown>, response: HttpResponse): boolean
	{
		if (!this.#sameOrigin || !isRelayedResponse(response))
		{
			return false;
		}

		// the leader recovers from this envelope with a silent re-send of its own
		if (extractCsrfRetryToken(envelope) !== null)
		{
			return true;
		}

		// the leader resolves only after the assets have run in its own document
		return envelope.status === 'success' && response.ok && Boolean(response.headers.get('X-Process-Assets'));
	}

	#buildRequestConfig(target: ActionTarget, options: ActionOptions, resend: Resend | null): RequestConfig
	{
		const query: QueryParams = {
			...options.query,
			...buildAnalyticsParams(options),
		};

		const navigation = buildNavigationValue(options.navigation);
		if (navigation !== null)
		{
			query.nav = navigation;
		}

		// the routing parameters go last: a same-named key of `options.query` never readdresses the call
		Object.assign(query, target.query);

		const headers = new Headers(options.headers);
		if (this.#sameOrigin)
		{
			const siteId = getSiteId();
			if (siteId !== null)
			{
				headers.set(siteIdHeaderName, siteId);
			}

			// the CSRF token travels in the header only and never crosses the origin
			headers.set(bxAjaxHeaderName, 'true');
			const csrfToken = resend?.csrfToken ?? getCsrfToken();
			if (csrfToken !== null)
			{
				headers.set(csrfHeaderName, csrfToken);
			}
		}

		const config: RequestConfig = {
			// the action url is built from the controller endpoint, `baseUrl` is ignored
			url: this.#endpoint,
			method: options.method ?? 'POST',
			query,
			headers,
			// a same-origin Engine endpoint redirected to an external url would otherwise
			// carry the portal headers to the redirect target; `error` fails the request
			// instead of following it (the transport enforces the same rule for any
			// request that carries a portal header, this keeps it explicit and covers
			// the header-less action as well)
			redirect: 'error',
		};

		const body = buildFormBody(target, options);
		if (!Type.isUndefined(body))
		{
			config.body = body;
		}

		if (!Type.isUndefined(options.json))
		{
			config.json = options.json;
		}

		if (!Type.isUndefined(options.timeout))
		{
			config.timeout = options.timeout;
		}

		if (!Type.isUndefined(options.signal))
		{
			config.signal = options.signal;
		}

		if (!Type.isUndefined(options.retry))
		{
			config.retry = options.retry;
		}

		// the cross-tab options are relayed field by field like the ones above: the
		// action path builds its config from scratch and anything not listed here is
		// silently lost, and this path is the main consumer of the lock
		if (!Type.isUndefined(options.crossTabLockKey))
		{
			config.crossTabLockKey = options.crossTabLockKey;
		}

		if (!Type.isUndefined(options.crossTabLockTimeout))
		{
			config.crossTabLockTimeout = options.crossTabLockTimeout;
		}

		leaveCrossTabLock(config, resend);
		carryOverSpentBudget(config, resend);

		return config;
	}
}
