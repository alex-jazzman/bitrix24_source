import { Loc, Text, Type } from 'main.core';
import { DurationFormat } from 'main.date';
import { type VibeofficeError, type VibeofficeProbe } from '../types';

const PROBE_TIMEOUT_SECONDS = 10;

const ERROR_SUFFIXES = {
	vibeoffice_protocol_unsupported: 'PROTOCOL_UNSUPPORTED',
	vibeoffice_http_not_allowed: 'HTTP_NOT_ALLOWED',
	vibeoffice_restore_required: 'RESTORE_REQUIRED',
	vibeoffice_unknown_key: 'UNKNOWN_KEY',
	vibeoffice_confirm_incomplete: 'CONFIRM_INCOMPLETE',
	vibeoffice_domain_confirmation_required: 'DOMAIN_CONFIRMATION_REQUIRED',
	vibeoffice_platform_unavailable: 'PLATFORM_UNAVAILABLE',
	vibeoffice_documentproxy_unavailable: 'DOCUMENTPROXY_UNAVAILABLE',
	vibeoffice_request_interrupted: 'REQUEST_INTERRUPTED',
	vibeoffice_service_outdated: 'SERVICE_OUTDATED',
	tariff_restriction: 'TARIFF_RESTRICTION',
	domain_verification: 'DOMAIN_VERIFICATION',
	vibeoffice_box_only: 'BOX_ONLY',
	vibeoffice_custom_server_selected: 'CUSTOM_SERVER_SELECTED',
	vibeoffice_local_override: 'LOCAL_OVERRIDE',
	vibeoffice_quiet_required: 'QUIET_REQUIRED',
	vibeoffice_operation_in_progress: 'OPERATION_IN_PROGRESS',
	vibeoffice_not_connected: 'NOT_CONNECTED',
	vibeoffice_not_activated: 'NOT_ACTIVATED',
	vibeoffice_activation_failed: 'ACTIVATION_FAILED',
	vibeoffice_invalid_enabled: 'INVALID_ENABLED',
	access_denied: 'ACCESS_DENIED',
};

const PROBE_SUFFIXES = {
	egress_blocked: 'EGRESS_BLOCKED',
	dns: 'DNS',
	connect: 'CONNECT',
	tls: 'TLS',
	timeout: 'TIMEOUT',
	http_status: 'HTTP_STATUS',
	probe_unknown: 'PROBE_UNKNOWN',
};

function describe(prefix: string, replacements: Object = {}): {text: string, step: string}
{
	return {
		text: Loc.getMessage(prefix, replacements),
		step: Loc.getMessage(`${prefix}_STEP`, replacements),
	};
}

function safeCount(value): string
{
	if (!Number.isSafeInteger(value) || value < 0)
	{
		return '—';
	}

	const language = Loc.getMessage('LANGUAGE_ID');
	const locale = language === 'kz' ? 'kk-KZ' : language;
	try
	{
		return new Intl.NumberFormat(Type.isStringFilled(locale) ? locale : undefined).format(value);
	}
	catch
	{
		return new Intl.NumberFormat().format(value);
	}
}

function safeDomain(value): string
{
	return Type.isString(value) ? Text.encode(value) : '—';
}

export function describeError(error: VibeofficeError): {text: string, step: string}
{
	const suffix = Object.prototype.hasOwnProperty.call(ERROR_SUFFIXES, error?.code)
		? ERROR_SUFFIXES[error.code]
		: 'COMMON'
	;
	const data = error?.data ?? {};

	const replacements = {
		'#ACTIVE_SESSIONS#': safeCount(data.activeSessions),
		'#PENDING_DELIVERIES#': safeCount(data.pendingDeliveries),
		'#DOMAIN#': safeDomain(data.domain),
		'#REQUEST_DOMAIN#': safeDomain(data.requestDomain),
	};
	const description = describe(`JS_B24_DOCUMENTS_VO_ERR_${suffix}`, replacements);
	if (suffix === 'TARIFF_RESTRICTION')
	{
		description.step = Loc.getMessage('JS_B24_DOCUMENTS_VO_ERR_SERVICE_OUTDATED_STEP', replacements);
	}

	return description;
}

export function describeProbe(probe: VibeofficeProbe): {text: string, step: string}
{
	if (probe?.ok === true)
	{
		return describe('JS_B24_DOCUMENTS_VO_PROBE_OK');
	}

	let suffix = Object.prototype.hasOwnProperty.call(PROBE_SUFFIXES, probe?.reason)
		? PROBE_SUFFIXES[probe.reason]
		: 'PROBE_UNKNOWN'
	;
	if (probe?.reason === 'http_status' && probe.status === 401)
	{
		suffix = 'HTTP_STATUS_401';
	}

	const replacements = {
		'#STATUS#': Number.isInteger(probe?.status) && probe.status >= 100 && probe.status <= 599
			? String(probe.status)
			: '—',
	};
	if (suffix === 'TIMEOUT')
	{
		replacements['#TIMEOUT#'] = DurationFormat.createFromSeconds(PROBE_TIMEOUT_SECONDS).format({
			format: 's',
			style: 'long',
		});
	}

	return describe(`JS_B24_DOCUMENTS_VO_PROBE_${suffix}`, replacements);
}
