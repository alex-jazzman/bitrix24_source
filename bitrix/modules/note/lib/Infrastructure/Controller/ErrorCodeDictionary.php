<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Controller;

/**
 * Wire-level codes the controller layer puts on a refusal. The client tells a refusal apart from a
 * request failure by the value of the code, so the strings are normative and must not be renamed.
 * Constants live here only: neither a filter nor a controller keeps a literal of its own.
 */
final class ErrorCodeDictionary
{
	// ACL refusal. Same value as the one DocumentController already answers with.
	public const ACCESS_DENIED = 'NOTE_ACCESS_DENIED';

	// Tariff or tool gate: LicenseService::isAccessBlocked().
	public const LICENSE_BLOCKED = 'NOTE_LICENSE_BLOCKED';

	public const EXTERNAL_ACCESS_FORBIDDEN = 'NOTE_EXTERNAL_ACCESS_FORBIDDEN';
	public const EXTERNAL_ACCESS_INVALID_EXPIRES = 'NOTE_EXTERNAL_ACCESS_INVALID_EXPIRES';
	// The refusal of the public circuit deliberately glues six different reasons together, so that
	// the answer does not tell "there was no link" from "the link was closed". This is a different
	// meaning from the refusal of an employee by a right or a tariff, hence a separate name.
	public const EXTERNAL_ACCESS_DENIED = 'NOTE_EXTERNAL_ACCESS_DENIED';
	public const EXTERNAL_ACCESS_PASSWORD_REQUIRED = 'NOTE_EXTERNAL_ACCESS_PASSWORD_REQUIRED';
	public const EXTERNAL_ACCESS_NOT_FOUND = 'NOTE_EXTERNAL_ACCESS_NOT_FOUND';
	// The knowledge base behind the link holds more documents than one tree may carry.
	public const EXTERNAL_ACCESS_TREE_TOO_LARGE = 'NOTE_EXTERNAL_ACCESS_TREE_TOO_LARGE';

	// Import of a file into an article: why the file could not be turned into markdown.
	public const ARTICLE_IMPORT_UNSUPPORTED = 'NOTE_ARTICLE_IMPORT_UNSUPPORTED';
	public const ARTICLE_IMPORT_TOO_LARGE = 'NOTE_ARTICLE_IMPORT_TOO_LARGE';
	public const ARTICLE_IMPORT_RESULT_TOO_LARGE = 'NOTE_ARTICLE_IMPORT_RESULT_TOO_LARGE';
	public const ARTICLE_IMPORT_DAMAGED = 'NOTE_ARTICLE_IMPORT_DAMAGED';
	public const ARTICLE_IMPORT_PASSWORD = 'NOTE_ARTICLE_IMPORT_PASSWORD';
	public const ARTICLE_IMPORT_EMPTY = 'NOTE_ARTICLE_IMPORT_EMPTY';
	// The same user is already converting another file.
	public const ARTICLE_IMPORT_BUSY = 'NOTE_ARTICLE_IMPORT_BUSY';
	public const ARTICLE_IMPORT_UNAVAILABLE = 'NOTE_ARTICLE_IMPORT_UNAVAILABLE';
	public const ARTICLE_IMPORT_FAILED = 'NOTE_ARTICLE_IMPORT_FAILED';
	// The user converted too many files this minute.
	public const ARTICLE_IMPORT_RATE_LIMIT = 'NOTE_ARTICLE_IMPORT_RATE_LIMIT';
	// The file picked on Disk is not one the user may download.
	public const ARTICLE_IMPORT_DISK_ACCESS_DENIED = 'NOTE_ARTICLE_IMPORT_DISK_ACCESS_DENIED';

	// Interactive block: the codes the tab of the editor tells apart; the refusal by a right is ACCESS_DENIED above.
	public const INTERACTIVE_BLOCK_DOCUMENT_UNAVAILABLE = 'DOCUMENT_UNAVAILABLE';
	public const INTERACTIVE_BLOCK_AI_UNAVAILABLE = 'AI_UNAVAILABLE';
	public const INTERACTIVE_BLOCK_INVALID_PROMPT = 'INVALID_PROMPT';
	public const INTERACTIVE_BLOCK_LAUNCH_FAILED = 'LAUNCH_FAILED';
	public const INTERACTIVE_BLOCK_INVALID_TOKEN = 'INVALID_TOKEN';
	// The chat got more members than the user and the bot: the tab closes its link to the block.
	public const INTERACTIVE_BLOCK_CHAT_NOT_PRIVATE = 'CHAT_NOT_PRIVATE';
	public const INTERACTIVE_BLOCK_NOT_BOT_FILE = 'NOT_BOT_FILE';
	public const INTERACTIVE_BLOCK_FILE_NOT_FOUND = 'FILE_NOT_FOUND';
	public const INTERACTIVE_BLOCK_NOT_HTML = 'NOT_HTML';
	public const INTERACTIVE_BLOCK_TOO_LARGE = 'TOO_LARGE';
	public const INTERACTIVE_BLOCK_EXTERNAL_RESOURCE = 'EXTERNAL_RESOURCE';
	// The copy could not be saved or linked to the article; nothing of it is left.
	public const INTERACTIVE_BLOCK_SAVE_FAILED = 'SAVE_FAILED';
	// The same answer is being taken into the article by another request: the tab repeats the call.
	public const INTERACTIVE_BLOCK_BUSY = 'NOTE_INTERACTIVE_BLOCK_BUSY';
	public const INTERACTIVE_BLOCK_FAILED = 'NOTE_INTERACTIVE_BLOCK_FAILED';
	// The user asked for too many blocks this minute.
	public const INTERACTIVE_BLOCK_RATE_LIMIT = 'NOTE_INTERACTIVE_BLOCK_RATE_LIMIT';
}
