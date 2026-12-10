<?php

use Bitrix\Main\UpdateSystem\Migration;
use Bitrix\Note\Infrastructure\Connector\Mobile;
use Bitrix\Note\Internal\Integration\Ai\Settings;
use Bitrix\Note\Internal\Integration\Bizproc\EventHandler\GetDocumentTypes;
use Bitrix\Note\Internal\Integration\Bizproc\EventHandler\OnDocumentLifecycle;
use Bitrix\Note\Internal\Integration\Disk\ConnectorListEventHandler;
use Bitrix\Note\Internal\Integration\Im\AccessRequestConfirmHandler;
use Bitrix\Note\Internal\Integration\Im\NotifySchemaHandler;
use Bitrix\Note\Internal\Integration\Intranet\EventHandler\InitSummaryProviders;
use Bitrix\Note\Internal\Integration\Main\UserDeleteHandler;
use Bitrix\Note\Internal\Integration\Pull\PullSchema;
use Bitrix\Note\Workspace;

$event = Migration::getInstance()->event();

$event
	->register('pull', 'onGetDependentModule', '\\' . PullSchema::class, 'onGetDependentModule')
	->register('mobile', 'onMobileMenuStructureBuilt', '\\' . Mobile::class, 'onMobileMenuStructureBuilt')
	// Without this handler the mobile app never looks into /bitrix/mobileapp/note, so the shell of the
	// knowledge base has no component to open and its version is built as '1.0'.
	->register('mobileapp', 'onJNComponentWorkspaceGet', Workspace::class, 'getPath')
	// Without this handler note notifications fall into im's generic group (no mail/push, no per-type toggle).
	->register('im', 'OnGetNotifySchema', NotifySchemaHandler::class, 'onGetNotifySchema')
	->register('im', 'OnBeforeConfirmNotify', AccessRequestConfirmHandler::class, 'onBeforeConfirmNotify')
	->register('main', 'OnUserDelete', UserDeleteHandler::class, 'onUserDelete')
	// Without this handler Disk has no owner entity for a document, so an attachment can neither be
	// created against it nor answer who may read it.
	->register('disk', 'onBuildAdditionalConnectorList', ConnectorListEventHandler::class, 'onBuildAdditionalConnectorList')
	// Note's numbers for the annual summary: without this subscription the intranet agent never
	// collects our provider and the summary rows are simply never written.
	->register('intranet', 'onInitSummaryProviders', InitSummaryProviders::class, 'onInitSummaryProviders')
	// Without this handler the AI settings have no note switch, so an administrator cannot take AI out
	// of the knowledge base without turning AI off for the whole portal.
	->register('ai', 'onTuningLoad', Settings::class, 'onTuningLoad')
	// Without this handler the knowledge base document type is missing from the "document type" field
	// control — the single consumer of the event. Triggers and actions do not depend on it.
	->register('bizproc', 'onGetDocumentType', GetDocumentTypes::class, 'onGetDocumentType')
	// Self-subscription instead of calls from the write paths: the module listens to its own published
	// event and decides there whether a document event has to raise a process.
	->register('note', 'onDocumentLifecycle', OnDocumentLifecycle::class, 'onDocumentLifecycle')
;
