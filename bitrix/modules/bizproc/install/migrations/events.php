<?php

$event = \Bitrix\Main\UpdateSystem\Migration::getInstance()->event();

$event
	->registerCompatible('iblock', 'OnAfterIBlockElementDelete', 'CBPVirtualDocument', 'OnAfterIBlockElementDelete')
	->registerCompatible('main', 'OnAdminInformerInsertItems', 'CBPAllTaskService', 'OnAdminInformerInsertItems')
	->registerCompatible('rest', 'OnRestServiceBuildDescription', '\Bitrix\Bizproc\RestService', 'onRestServiceBuildDescription')
	->registerCompatible('rest', 'OnRestAppDelete', '\Bitrix\Bizproc\RestService', 'onRestAppDelete')
	->registerCompatible('rest', 'OnRestAppUpdate', '\Bitrix\Bizproc\RestService', 'onRestAppUpdate')
	->registerCompatible('timeman', 'OnAfterTMDayStart', 'CBPDocument', 'onAfterTMDayStart')
	->registerCompatible('im', 'OnGetNotifySchema', \Bitrix\Bizproc\Integration\NotifySchema::class, 'onGetNotifySchema')
	->register('rest', 'OnRestApplicationConfigurationImport', '\Bitrix\Bizproc\Integration\Rest\AppConfiguration', 'onEventImportController')
	->register('rest', 'OnRestApplicationConfigurationExport', '\Bitrix\Bizproc\Integration\Rest\AppConfiguration', 'onEventExportController')
	->register('rest', 'OnRestApplicationConfigurationClear', '\Bitrix\Bizproc\Integration\Rest\AppConfiguration', 'onEventClearController')
	->register('rest', 'OnRestApplicationConfigurationEntity', '\Bitrix\Bizproc\Integration\Rest\AppConfiguration', 'getEntityList')
	->register('forum', 'OnAfterCommentAdd', \Bitrix\Bizproc\Integration\CommentListener::class, 'onAfterCommentAdd')
	->register('forum', 'OnCommentDelete', \Bitrix\Bizproc\Integration\CommentListener::class, 'onCommentDelete')
	->register('socialnetwork', 'onContentViewed', \Bitrix\Bizproc\Integration\CommentListener::class, 'onSocnetContentViewed')
	->register('im', 'OnRegisterExternalChatTypes', \Bitrix\Bizproc\Integration\Im\Chat::class, 'onRegisterType')
	->register('im', 'OnFilterUsersByAccessExternalChatBizprocWorkflow', \Bitrix\Bizproc\Integration\Im\Chat::class, 'onFilterUsersByAccess')
	->register('im', 'OnBeforeUsersAddExternalChatBizprocWorkflow', \Bitrix\Bizproc\Integration\Im\Chat::class, 'onBeforeUsersAdd')
	->register(
		'im',
		'OnAfterSendMessageExternalChatBizprocWorkflow',
		\Bitrix\Bizproc\Integration\Im\EventHandler\CommentEventHandler::class,
		'onAfterSendMessage',
	)
	->register(
		'im',
		'OnAfterDeleteMessagesExternalChatBizprocWorkflow',
		\Bitrix\Bizproc\Integration\Im\EventHandler\CommentEventHandler::class,
		'onAfterDeleteMessages',
	)
	->register(
		'im',
		'OnAfterReadMessagesExternalChatBizprocWorkflow',
		\Bitrix\Bizproc\Integration\Im\EventHandler\CommentEventHandler::class,
		'onAfterReadMessages',
	)
	->register(
		'im',
		'OnAfterReadAllMessagesExternalChatBizprocWorkflow',
		\Bitrix\Bizproc\Integration\Im\EventHandler\CommentEventHandler::class,
		'onAfterReadAllMessages',
	)
	->register(
		'im',
		'OnAfterReadAllChats',
		\Bitrix\Bizproc\Integration\Im\EventHandler\CommentEventHandler::class,
		'onAfterReadAllChats',
	)
	->register(
		'im',
		'OnAfterReadChatsByTypeBatchBizprocWorkflow',
		\Bitrix\Bizproc\Integration\Im\EventHandler\CommentEventHandler::class,
		'onAfterReadChatsByTypeBatch',
	)
	->register('intranet', 'onSettingsProvidersCollect', '\Bitrix\Bizproc\Integration\Intranet\EventHandler', 'onSettingsProvidersCollect')
	->register('crm', 'DealCategoryOnBeforeDelete', '\Bitrix\Bizproc\Integration\Crm\CategoryEventListener', 'dealCategoryOnBeforeDelete')
	->register('crm', 'ItemCategoryOnBeforeDelete', '\Bitrix\Bizproc\Integration\Crm\CategoryEventListener', 'itemCategoryOnBeforeDelete')
	->register('ai', 'onContextGetMessages', '\Bitrix\Bizproc\Internal\Integration\AI\Event\EventHandler', 'onContextGetMessages')
	->register('intranet', 'onAddAbsence', '\Bitrix\Bizproc\Integration\Intranet\EventHandler', 'onAddAbsence')
	->register('intranet', 'onAfterUserFire', '\Bitrix\Bizproc\Integration\Intranet\EventHandler', 'onAfterUserFire')
	->register('aiassistant', 'AiAssistantAgentActivity::onCollectCustomContext', \Bitrix\Bizproc\Public\Integration\AiAssistant\EventHandler\AiAssistantAgentActivity::class, 'onCollectCustomContext')
	->register('humanresources', 'OnAiReportsEnabled', '\Bitrix\Bizproc\Integration\HumanResources\EventHandler', 'onAiReportsEnabled')
	->registerCompatible(
		'socialnetwork',
		'OnSocNetGroupDelete',
		\Bitrix\Bizproc\Internal\Integration\Tasks\DocumentFieldTypes\DeletedProjectAccessSnapshotEventHandler::class,
		'onSocNetGroupDelete',
	)
	->register(
		'bizproc',
		'onAfterWorkflowTemplateDelete',
		\Bitrix\Bizproc\Internal\Service\LastValues\EventHandler::class,
		'onAfterWorkflowTemplateDelete',
	)
	->register(
		'bizproc',
		'onAfterWorkflowTemplateDelete',
		\Bitrix\Bizproc\Internal\Service\TestRun\SavedRunEventHandler::class,
		'onAfterWorkflowTemplateDelete',
	)
	// Ownership of the workflows of a managed system AI agent copy: the barrier of OnCreateWorkflow runs before
	// the workflow is initialized, the two events that end a workflow release its ownership row.
	->registerCompatible(
		'bizproc',
		'OnCreateWorkflow',
		\Bitrix\Bizproc\Internal\AiAgent\Lifecycle\EventHandler\WorkflowLifecycleEventHandler::class,
		'onCreateWorkflow',
	)
	->registerCompatible(
		'bizproc',
		'OnWorkflowComplete',
		\Bitrix\Bizproc\Internal\AiAgent\Lifecycle\EventHandler\WorkflowLifecycleEventHandler::class,
		'onWorkflowComplete',
	)
	->register(
		'bizproc',
		'onAfterWorkflowKill',
		\Bitrix\Bizproc\Internal\AiAgent\Lifecycle\EventHandler\WorkflowLifecycleEventHandler::class,
		'onAfterWorkflowKill',
	)
	->register(
		'bizproc',
		'onAfterWorkflowTemplateDelete',
		\Bitrix\Bizproc\Internal\Service\StartStat\EventHandler::class,
		'onAfterWorkflowTemplateDelete',
	)
	->register(
		'bizproc',
		'onAfterWorkflowTemplateDelete',
		\Bitrix\Bizproc\Internal\Service\AutomationStat\EventHandler::class,
		'onAfterWorkflowTemplateDelete',
	)
	->register(
		'intranet',
		'onInitSummaryProviders',
		\Bitrix\Bizproc\Internal\Integration\Intranet\EventHandler\InitSummaryProviders::class,
		'onInitSummaryProviders',
	)
	// The only way into the automatic approval: a created task. A task that reaches somebody later, by a
	// delegation or a substitution, is left to that person, so no event of theirs is listened to.
	->registerCompatible(
		'bizproc',
		'OnTaskAdd',
		\Bitrix\Bizproc\Internal\Service\Approval\TaskListener::class,
		'onTaskAdd',
	)
	// The fate of a job of the queue of the module ai: how a run interrupted on an AI condition comes
	// back to life. Both events carry the hash the engine gave out, and a failure - a refusal of the
	// service or a job that outlived its time - is the same "no verdict" as an unreadable answer.
	->register(
		'ai',
		'onQueueJobExecute',
		\Bitrix\Bizproc\Internal\Service\Approval\Ai\QueueCallbackListener::class,
		'onQueueJobExecute',
	)
	->register(
		'ai',
		'onQueueJobFail',
		\Bitrix\Bizproc\Internal\Service\Approval\Ai\QueueCallbackListener::class,
		'onQueueJobFail',
	)
	// The life of the composition and of the requests for access to a launched AI agent copy: the removal
	// of the agent clears both tables of it, and a person gone from the portal leaves neither a membership
	// nor a request waiting for a decider. The subscription of the module to the dismissal stays where it
	// was - this handler is a second one on the same event.
	->register(
		'bizproc',
		'onAfterWorkflowTemplateDelete',
		\Bitrix\Bizproc\Internal\AiAgent\Access\EventHandler\AccessLifecycleEventHandler::class,
		'onAfterWorkflowTemplateDelete',
	)
	->register(
		'intranet',
		'onAfterUserFire',
		\Bitrix\Bizproc\Internal\AiAgent\Access\EventHandler\AccessLifecycleEventHandler::class,
		'onAfterUserFire',
	)
	->registerCompatible(
		'main',
		'OnUserDelete',
		\Bitrix\Bizproc\Internal\AiAgent\Access\EventHandler\AccessLifecycleEventHandler::class,
		'onUserDelete',
	)
	// The decision of the owner taken by the buttons of the notification; the messenger calls the handlers
	// of a confirmation only while the notification carries a tag.
	->registerCompatible(
		'im',
		'OnBeforeConfirmNotify',
		\Bitrix\Bizproc\Internal\AiAgent\Access\EventHandler\AccessRequestConfirmHandler::class,
		'onBeforeConfirmNotify',
	)
	->registerCompatible(
		'im',
		'OnAfterConfirmNotify',
		\Bitrix\Bizproc\Internal\AiAgent\Access\EventHandler\AccessRequestConfirmHandler::class,
		'onAfterConfirmNotify',
	)
	// Installing, removing and updating a module drop the directory of the trigger codes of the start points. The
	// cloud sends none of these events: there the list of the modules in the key of the record and its lifetime do.
	->registerCompatible(
		'main',
		'OnAfterRegisterModule',
		\Bitrix\Bizproc\Internal\Service\StartPoint\EventHandler::class,
		'onModuleChanged',
	)
	->registerCompatible(
		'main',
		'OnAfterUnRegisterModule',
		\Bitrix\Bizproc\Internal\Service\StartPoint\EventHandler::class,
		'onModuleChanged',
	)
	->registerCompatible(
		'main',
		'OnModuleUpdate',
		\Bitrix\Bizproc\Internal\Service\StartPoint\EventHandler::class,
		'onModuleChanged',
	)
;
