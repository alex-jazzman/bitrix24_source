import { ajax as Ajax, Type } from 'main.core';
import { normalizeFirstLoadDiagnostic } from './first-load-diagnostic.ts';

const ENGINE_ERROR_ORIGINS = new Set(['server_open_error', 'result_signature_mismatch']);
const UUID_PATTERN = /^[a-fA-F0-9]{8}-(?:[a-fA-F0-9]{4}-){3}[a-fA-F0-9]{12}$/;
const MAX_INTEGER = 2_147_483_647;
const CODES = new Set([
	'api-js-load-failed', 'editor-create-failed', 'invalid-open-config', 'refresh-fetch-failed',
	'session-dead', 'recovery-failed', 'ds-error', 'save-refused', 'no-capacity',
	'reopened-unsaved-lost', 'reopened-unsaved-risk',
]);
const RECOVERY_CODES_WITHOUT_ENGINE = new Set([
	'refresh-fetch-failed', 'save-refused', 'no-capacity', 'recovery-failed',
	'editor-create-failed', 'api-js-load-failed', 'invalid-open-config', 'ds-error',
]);
const CREATE_STAGES = new Set([
	'api-create', 'ready', 'document-ready', 'refresh', 'validate-config', 'apply-config', 'unknown',
]);
const FINAL_REASONS = new Set([...CODES, 'app-ready-missing', 'timeout', 'unknown-error']);
const RISK_REASONS = new Set(['unknown', 'connection-loss', 'unconfirmed-changes']);
const RECOVERY_TRIGGERS = new Set([
	'engine-disconnect', 'session-refresh', 'hello-mismatch', 'ds-request', 'network-restored',
]);
const REOPEN_REASONS = new Set(['reopen', 'failover', 'rebalance']);
const EDITOR_KEY_PATTERN = /^[A-Za-z0-9_.-]{1,128}$/;
const REFRESH_OUTCOMES = new Set(['not-attempted', 'success', 'failed', 'session-dead', 'timeout']);
const REFRESH_CODES = new Set(['not_active', 'saving_in_progress', 'save_refused', 'no_capacity']);
const TRACE_ID_PATTERN = /^(?!0{32}$)[a-f0-9]{32}$/;
const SPAN_ID_PATTERN = /^(?!0{16}$)[a-f0-9]{16}$/;
const HELPER_VERSION_PATTERN = /^[0-9]{1,6}\.[0-9]{1,6}\.[0-9]{1,6}\+[a-f0-9]{64}$/;

function normalizeString(value, pattern)
{
	return Type.isString(value) && value.match(pattern)?.[0] === value ? value.toLowerCase() : null;
}

function normalizeRefreshDetails({
	responseCode, retryAfterPresent, lastHttpStatus, requestTraceId, requestSpanId,
	helperVersion, platformDocId, platformSessionId,
})
{
	if ([
		responseCode, retryAfterPresent, lastHttpStatus, requestTraceId, requestSpanId,
		helperVersion, platformDocId, platformSessionId,
	]
		.every((value) => value === undefined))
	{
		return {};
	}

	return {
		refresh_response_code: normalizeEnum(responseCode, REFRESH_CODES),
		refresh_retry_after_present: Type.isBoolean(retryAfterPresent) ? retryAfterPresent : null,
		refresh_last_http_status: normalizeInteger(lastHttpStatus, 100, 599),
		refresh_request_trace_id: normalizeString(requestTraceId, TRACE_ID_PATTERN),
		refresh_request_span_id: normalizeString(requestSpanId, SPAN_ID_PATTERN),
		helper_version: normalizeString(helperVersion, HELPER_VERSION_PATTERN),
		platform_doc_id: normalizeString(platformDocId, UUID_PATTERN),
		platform_session_id: normalizeString(platformSessionId, UUID_PATTERN),
	};
}

function normalizeInteger(value, min, max = MAX_INTEGER)
{
	return Number.isInteger(value) && value >= min && value <= max ? value : null;
}

function normalizeEnum(value, allowed)
{
	return allowed.has(value) ? value : null;
}

function normalizeElapsed(value)
{
	return Number.isFinite(value) && value >= 0 && value <= MAX_INTEGER
		? Math.floor(value)
		: null;
}

export class EditorFailureReporter
{
	#documentSessionId;
	#reportAttemptId;
	#attemptIdSource;
	#loadAttemptId;
	#ajax;
	#diagnosticsEnabled;
	#refreshDetailsEnabled = true;
	#observed = false;
	#reported = new Set();
	#warningCount = 0;
	#errorCount = 0;
	#tail = Promise.resolve();

	constructor({
		documentSessionId,
		loadAttemptId,
		reportAttemptId,
		attemptIdSource,
		failureDiagnosticsVersion,
		ajax = Ajax,
	})
	{
		this.#documentSessionId = normalizeInteger(documentSessionId, 1);
		this.#reportAttemptId = UUID_PATTERN.test(reportAttemptId ?? '') ? reportAttemptId.toLowerCase() : null;
		this.#attemptIdSource = attemptIdSource;
		this.#loadAttemptId = UUID_PATTERN.test(loadAttemptId ?? '') ? loadAttemptId.toLowerCase() : null;
		this.#ajax = ajax;
		this.#diagnosticsEnabled = failureDiagnosticsVersion === 1;
	}

	async report({
		failureSource, outcome, retryCount, code, stage, attempt, engineCode, httpStatus,
		elapsedMs, finalReason, refreshOutcome, engineErrorOrigin, loadAttemptId, riskReason, recoveryTrigger, reopenReason,
		previousEditorKey, editorKey, unsavedChanges, disconnected, offline, diagnostics,
		...refreshDetails
	})
	{
		if (!this.#hasValidIdentity())
		{
			return;
		}

		if (code === 'cancelled' || finalReason === 'cancelled' || refreshOutcome === 'cancelled')
		{
			return;
		}

		if (failureSource === 'recovery' && engineCode !== null && engineCode !== undefined
			&& normalizeInteger(engineCode, -2_147_483_648) === null)
		{
			return;
		}

		if (outcome === 'data-loss' && code === 'reopened-unsaved-lost' && finalReason === code)
		{
			outcome = 'data-loss-risk';
			code = 'reopened-unsaved-risk';
			finalReason = code;
			riskReason = 'unknown';
			unsavedChanges = undefined;
			disconnected = undefined;
			offline = undefined;
		}

		const transport = normalizeRefreshDetails(refreshDetails);
		const hasTransport = Object.keys(transport).length > 0;
		const payload = {
			document_session_id: this.#documentSessionId,
			report_attempt_id: this.#reportAttemptId,
			attempt_id_source: this.#attemptIdSource,
			load_attempt_id: this.#loadAttemptId,
			diagnostic_completeness: 'partial',
			failure_source: failureSource,
			outcome,
			retry_count: normalizeInteger(retryCount, 0),
			code: normalizeEnum(code, CODES),
			stage: failureSource === 'create' ? normalizeEnum(stage, CREATE_STAGES) : stage,
			attempt: normalizeInteger(attempt, 1),
			engineCode: normalizeInteger(engineCode, -2_147_483_648),
			httpStatus: normalizeInteger(httpStatus, 100, 599),
			elapsed_ms: normalizeElapsed(elapsedMs),
			finalReason: normalizeEnum(finalReason, FINAL_REASONS),
			refreshOutcome: normalizeEnum(refreshOutcome, REFRESH_OUTCOMES),
			...(outcome === 'data-loss-risk' ? {
				risk_reason: normalizeEnum(riskReason, RISK_REASONS) ?? 'unknown',
				recovery_trigger: normalizeEnum(recoveryTrigger, RECOVERY_TRIGGERS),
				reopen_reason: normalizeEnum(reopenReason, REOPEN_REASONS),
				previous_editor_key: typeof previousEditorKey === 'string' && EDITOR_KEY_PATTERN.test(previousEditorKey)
					? previousEditorKey : null,
				editor_key: typeof editorKey === 'string' && EDITOR_KEY_PATTERN.test(editorKey) ? editorKey : null,
				unsaved_changes: typeof unsavedChanges === 'boolean' ? unsavedChanges : null,
				disconnected: typeof disconnected === 'boolean' ? disconnected : null,
				offline: typeof offline === 'boolean' ? offline : null,
			} : {}),
		};

		if (failureSource === 'create' && outcome === 'failed' && payload.code === 'ds-error' && engineCode === -85)
		{
			const origin = normalizeEnum(engineErrorOrigin, ENGINE_ERROR_ORIGINS);
			if (origin !== null)
			{
				payload.engineErrorOrigin = origin;
			}
			if (typeof loadAttemptId === 'string' && UUID_PATTERN.test(loadAttemptId))
			{
				payload.load_attempt_id = loadAttemptId.toLowerCase();
				payload.report_attempt_id = payload.load_attempt_id;
				payload.attempt_id_source = 'platform';
			}
		}

		const observed = outcome === 'observed';
		const firstLoad = this.#diagnosticsEnabled && failureSource === 'create'
			? normalizeFirstLoadDiagnostic(diagnostics) : null;
		if (observed)
		{
			if (this.#observed || firstLoad === null || firstLoad.documentReadyReached
				|| !((firstLoad.trigger === 'first_failure' && firstLoad.initialFailure !== null)
					|| (firstLoad.trigger === 'no_signal' && firstLoad.appReadyReached))
				|| payload.stage === null || payload.attempt === null || payload.elapsed_ms === null)
			{
				return;
			}
			Object.assign(payload, {
				diagnostic_completeness: 'partial',
				retry_count: null,
				code: null,
				finalReason: null,
				refreshOutcome: null,
				engineCode: null,
				httpStatus: null,
			});
		}
		const normalizedPayload = observed ? payload : this.#normalizeCombination(payload);
		if (normalizedPayload === null)
		{
			return;
		}

		if (firstLoad !== null && (observed
			|| (outcome === 'failed' && firstLoad.trigger === 'terminal')
			|| (outcome === 'recovered' && firstLoad.trigger === 'recovered')))
		{
			const extended = { ...normalizedPayload, ...transport, diagnostics: firstLoad };
			if (new TextEncoder().encode(JSON.stringify(extended)).length <= 4096)
			{
				normalizedPayload.diagnostics = firstLoad;
			}
		}

		if (observed && !normalizedPayload.diagnostics)
		{
			return;
		}

		const warning = normalizedPayload.outcome !== 'failed';
		if (!observed && (warning ? this.#warningCount : this.#errorCount) >= 10)
		{
			return;
		}

		const key = JSON.stringify([
			normalizedPayload.document_session_id, normalizedPayload.report_attempt_id,
			normalizedPayload.outcome, normalizedPayload.failure_source, normalizedPayload.stage,
			normalizedPayload.code, normalizedPayload.finalReason,
			normalizedPayload.engineCode, normalizedPayload.httpStatus, normalizedPayload.engineErrorOrigin,
			transport.refresh_response_code, transport.refresh_retry_after_present, transport.refresh_last_http_status,
			normalizedPayload.risk_reason, normalizedPayload.recovery_trigger, normalizedPayload.reopen_reason,
			normalizedPayload.previous_editor_key, normalizedPayload.editor_key,
			normalizedPayload.unsaved_changes, normalizedPayload.disconnected, normalizedPayload.offline,
		]);
		if (this.#reported.has(key))
		{
			return;
		}

		this.#reported.add(key);
		if (observed)
		{
			this.#observed = true;
		}
		else if (warning)
		{
			this.#warningCount += 1;
		}
		else
		{
			this.#errorCount += 1;
		}

		this.#tail = this.#tail.then(async () => {
			const outgoing = { ...normalizedPayload };
			if (!this.#diagnosticsEnabled)
			{
				delete outgoing.diagnostics;
				if (observed)
				{
					return;
				}
			}

			for (;;)
			{
				try
				{
					await this.#send(this.#refreshDetailsEnabled ? { ...outgoing, ...transport } : { ...outgoing });

					return;
				}
				catch (error)
				{
					const errors = error?.errors;
					const code = Array.isArray(errors) && errors.length === 1 ? errors[0]?.code : null;
					if (code === 'editor_failure_invalid_payload' && outgoing.engineErrorOrigin !== undefined)
					{
						delete outgoing.engineErrorOrigin;

						continue;
					}
					if (code === 'editor_failure_invalid_payload' && hasTransport && this.#refreshDetailsEnabled)
					{
						this.#refreshDetailsEnabled = false;

						continue;
					}

					if (!outgoing.diagnostics
						|| !['editor_failure_invalid_payload', 'editor_failure_diagnostics_unsupported'].includes(code))
					{
						return;
					}
					this.#diagnosticsEnabled = false;
					if (observed)
					{
						return;
					}
					delete outgoing.diagnostics;
				}
			}
		});

		await this.#tail;
	}

	#send(payload)
	{
		return this.#ajax.runAction('disk.vibeoffice.reportEditorFailure', { json: payload, timeout: 5 });
	}

	#hasValidIdentity()
	{
		if (this.#documentSessionId === null || this.#reportAttemptId === null)
		{
			return false;
		}

		return this.#attemptIdSource === 'portal'
			? this.#loadAttemptId === null
			: this.#attemptIdSource === 'platform' && this.#loadAttemptId === this.#reportAttemptId;
	}

	#normalizeCombination(payload)
	{
		const { failure_source: source, outcome } = payload;
		if (!['failed', 'recovered', 'data-loss-risk'].includes(outcome))
		{
			return null;
		}

		let classified = false;
		let normalized = { ...payload };
		switch (source)
		{
			case 'create':
			{
				if (outcome === 'data-loss-risk')
				{
					return null;
				}

				classified = payload.code !== null && payload.stage !== null
					&& payload.finalReason !== null && payload.refreshOutcome !== null;
				break;
			}

			case 'runtime':
			{
				if (outcome !== 'failed' || payload.code !== 'ds-error'
					|| payload.stage !== 'runtime' || payload.finalReason !== 'ds-error'
					|| payload.engineCode === -18)
				{
					return null;
				}

				normalized = {
					...payload,
					retry_count: null,
					attempt: null,
					elapsed_ms: null,
					refreshOutcome: null,
				};
				classified = true;
				break;
			}

			case 'recovery':
			{
				if (payload.stage !== 'recovery' || !this.#isValidRecovery(payload))
				{
					return null;
				}

				normalized = {
					...payload,
					attempt: null,
					elapsed_ms: null,
					refreshOutcome: null,
				};
				classified = payload.code !== null && payload.finalReason !== null;
				break;
			}

			default:
			{
				return null;
			}
		}

		return {
			...normalized,
			diagnostic_completeness: classified && (outcome !== 'recovered' || normalized.retry_count !== null)
				? 'full'
				: 'partial',
		};
	}

	#isValidRecovery({ outcome, code, finalReason, engineCode, ...risk })
	{
		if (outcome === 'data-loss-risk')
		{
			const evidence = (risk.risk_reason === 'unconfirmed-changes' && risk.unsaved_changes === true)
				|| (risk.risk_reason === 'connection-loss' && risk.unsaved_changes === false
					&& (risk.disconnected === true || risk.offline === true))
				|| (risk.risk_reason === 'unknown' && risk.unsaved_changes === null
					&& risk.disconnected === null && risk.offline === null);

			return code === 'reopened-unsaved-risk' && finalReason === code && evidence;
		}

		return code === finalReason && (engineCode === -18
				|| (code === 'ds-error' && engineCode !== null)
				|| (engineCode === null && RECOVERY_CODES_WITHOUT_ENGINE.has(code)));
	}
}
