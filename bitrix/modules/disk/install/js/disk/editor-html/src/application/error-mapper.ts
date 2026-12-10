export type EditorRecoveryAction = 'retry' | 'recoverEditing' | 'openFresh' | 'reloadViewer' | 'close';

export type EditorRefusal = {
	action: EditorRecoveryAction,
	messageCode: string,
	keepDraft: true,
	preserve: <Draft>(draft: Draft) => Draft,
};

const RecoveryByCode: Record<string, EditorRecoveryAction> = {
	session_busy: 'retry',
	session_expired: 'openFresh',
	content_version_conflict: 'openFresh',
	'stale-version': 'openFresh',
	access_denied: 'close',
	file_locked: 'retry',
	document_recovery: 'recoverEditing',
	content_too_large: 'retry',
	inline_image_too_large: 'retry',
	format_restricted: 'reloadViewer',
	unsupported_format: 'reloadViewer',
	personal_quota_exceeded: 'close',
	historical_version_not_editable: 'reloadViewer',
	sdk_failure: 'retry',
	ai_save_error: 'retry',
	ai_lock_error: 'retry',
	ai_unavailable: 'retry',
	ai_reopen: 'openFresh',
};

const MessageByCode: Record<string, string> = {
	'stale-version': 'DISK_HTML_EDITOR_ERROR_CONTENT_VERSION_CONFLICT',
	ai_save_error: 'DISK_HTML_EDITOR_AI_SAVE_ERROR',
	ai_lock_error: 'DISK_HTML_EDITOR_AI_LOCK_ERROR',
	ai_unavailable: 'DISK_HTML_EDITOR_AI_UNAVAILABLE',
	ai_reopen: 'DISK_HTML_EDITOR_AI_UNAVAILABLE',
};

export function mapEditorError(code: string): EditorRefusal
{
	const normalizedCode = Object.hasOwn(RecoveryByCode, code) ? code : 'unexpected';

	return {
		action: RecoveryByCode[normalizedCode] ?? 'close',
		messageCode: MessageByCode[normalizedCode] ?? `DISK_HTML_EDITOR_ERROR_${normalizedCode.toUpperCase()}`,
		keepDraft: true,
		preserve: <Draft>(draft: Draft): Draft => draft,
	};
}
