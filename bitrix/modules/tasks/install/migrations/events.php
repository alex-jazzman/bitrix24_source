<?php

$migration = \Bitrix\Main\UpdateSystem\Migration::getInstance();

// User fields must exist before events, agents, and steppers are registered.
if (
	$migration->context()->getDatabaseUpdateMode()
	=== \Bitrix\Main\UpdateSystem\Migration\DatabaseUpdateMode::ModuleInstall
)
{
	$userFieldErrors = tasks::installUserFields();
	if ($userFieldErrors !== [])
	{
		$result = new \Bitrix\Main\Result();
		foreach ($userFieldErrors as $userFieldError)
		{
			$result->addError(new \Bitrix\Main\Error($userFieldError));
		}

		return $result;
	}
}

$event = $migration->event();

// RegisterModuleDependences (5 args) -> registerCompatible
$event
	->registerCompatible('main', 'OnUserDelete', 'CTasks', 'OnUserDelete')
	->registerCompatible('main', 'OnBeforeUserDelete', 'CTasks', 'OnBeforeUserDelete')
	->registerCompatible('pull', 'OnGetDependentModule', 'CTasksPullSchema', 'OnGetDependentModule')
	->registerCompatible('intranet', 'OnPlannerInit', 'CTaskPlannerMaintance', 'OnPlannerInit')
	->registerCompatible('intranet', 'OnPlannerAction', 'CTaskPlannerMaintance', 'OnPlannerAction')
	->registerCompatible('rest', 'OnRestServiceBuildDescription', 'CTaskRestService', 'OnRestServiceBuildDescription')
	->registerCompatible('rest', 'onFindMethodDescription', '\\Bitrix\\Tasks\\Dispatcher', 'restRegister')
	->registerCompatible('forum', 'OnCommentTopicAdd', '\Bitrix\Tasks\Integration\Forum\Task\Topic', 'onBeforeAdd')
	->registerCompatible('forum', 'OnAfterCommentTopicAdd', '\Bitrix\Tasks\Integration\Forum\Task\Topic', 'onAfterAdd')
	->registerCompatible('forum', 'OnBeforeCommentDelete', '\Bitrix\Tasks\Integration\Forum\Task\Comment', 'onBeforeDelete')
	->registerCompatible('forum', 'OnCommentDelete', '\Bitrix\Tasks\Integration\Forum\Task\Comment', 'onAfterDelete')
	->registerCompatible('forum', 'OnBeforeCommentAdd', '\Bitrix\Tasks\Integration\Forum\Task\Comment', 'onBeforeAdd')
	->registerCompatible('forum', 'OnBeforeCommentUpdate', '\Bitrix\Tasks\Integration\Forum\Task\Comment', 'onBeforeUpdate')
	->registerCompatible('forum', 'OnAfterCommentAdd', '\Bitrix\Tasks\Integration\Forum\Task\Comment', 'onAfterAdd')
	->registerCompatible('forum', 'OnAfterCommentUpdate', '\Bitrix\Tasks\Integration\Forum\Task\Comment', 'onAfterUpdate')
	->registerCompatible('forum', 'OnModuleUnInstall', 'CTasksRarelyTools', 'onForumUninstall')
	->registerCompatible('webdav', 'OnModuleUnInstall', 'CTasksRarelyTools', 'onWebdavUninstall')
	->registerCompatible('intranet', 'OnModuleUnInstall', 'CTasksRarelyTools', 'onIntranetUninstall')
	->registerCompatible('timeman', 'OnAfterTMDayStart', 'CTaskPlannerMaintance', 'OnAfterTMDayStart')
	->registerCompatible('timeman', 'OnAfterTMEntryUpdate', 'CTaskTimerManager', 'onAfterTMEntryUpdate')
	->registerCompatible('tasks', 'OnBeforeTaskUpdate', 'CTaskTimerManager', 'onBeforeTaskUpdate')
	->registerCompatible('tasks', 'OnBeforeTaskDelete', 'CTaskTimerManager', 'onBeforeTaskDelete')
	->registerCompatible('socialnetwork', 'OnBeforeSocNetGroupDelete', 'CTasks', 'onBeforeSocNetGroupDelete')
	->registerCompatible('socialnetwork', 'OnSonetLogFavorites', '\\Bitrix\\Tasks\\Integration\\Socialnetwork\\Task', 'OnSonetLogFavorites')
	->registerCompatible('main', 'OnBeforeUserTypeAdd', 'CTasksRarelyTools', 'onBeforeUserTypeAdd')
	->registerCompatible('main', 'OnBeforeUserTypeUpdate', 'CTasksRarelyTools', 'onBeforeUserTypeUpdate')
	->registerCompatible('main', 'OnBeforeUserTypeDelete', 'CTasksRarelyTools', 'onBeforeUserTypeDelete')
	->registerCompatible('main', 'OnAfterUserTypeAdd', '\\Bitrix\\Tasks\\Util\\UserField', 'onAfterUserTypeAdd')
	->registerCompatible('main', 'OnAfterUserTypeUpdate', '\\Bitrix\\Tasks\\Util\\UserField', 'onAfterUserTypeUpdate')
	->registerCompatible('main', 'OnAfterUserTypeDelete', '\\Bitrix\\Tasks\\Util\\UserField', 'onAfterUserTypeDelete')
	->registerCompatible('disk', 'onBuildAdditionalConnectorList', '\Bitrix\Tasks\Integration\Disk', 'onBuildConnectorList')
;

// registerEventHandler -> register
$event
	// mail
	->register('mail', 'onReplyReceivedTASKS_TASK', '\Bitrix\Tasks\Integration\Mail\Task', 'onReplyReceived')
	->register('mail', 'onForwardReceivedTASKS_TASK', '\Bitrix\Tasks\Integration\Mail\Task', 'onForwardReceived')
	// pull
	->register('pull', 'onGetMobileCounter', '\Bitrix\Tasks\Integration\Pull\Counter', 'onGetMobileCounter')
	->register('pull', 'onGetMobileCounterTypes', '\Bitrix\Tasks\Integration\Pull\Counter', 'onGetMobileCounterTypes')
	// recyclebin
	->register('recyclebin', 'OnModuleSurvey', '\Bitrix\Tasks\Integration\Recyclebin\Manager', 'OnModuleSurvey')
	->register('recyclebin', 'onAdditionalDataRequest', '\Bitrix\Tasks\Integration\Recyclebin\Manager', 'OnAdditionalDataRequest')
	// kanban
	->register('main', 'OnUserDelete', '\Bitrix\Tasks\Kanban\StagesTable', 'onUserDelete')
	->register('socialnetwork', 'onSocNetGroupDelete', '\Bitrix\Tasks\Kanban\StagesTable', 'onSocNetGroupDelete')
	->register('socialnetwork', 'onSocNetGroupDelete', '\Bitrix\Tasks\Kanban\ProjectsTable', 'onSocNetGroupDelete')
	->register('socialnetwork', 'onContentViewed', '\Bitrix\Tasks\Integration\Socialnetwork\ContentViewHandler', 'onContentViewed')
	->register('socialnetwork', 'onContentFinalizeView', '\Bitrix\Tasks\Integration\Socialnetwork\ContentViewHandler', 'onContentFinalizeView')
	->register('socialnetwork', 'onLogIndexGetContent', '\Bitrix\Tasks\Integration\Socialnetwork\Log', 'onIndexGetContent')
	->register('socialnetwork', 'onAfterLogFollowSet', '\Bitrix\Tasks\Integration\Socialnetwork\Log', 'onAfterLogFollowSet')
	// scrum
	->register('socialnetwork', 'onSocNetGroupDelete', 'Bitrix\Tasks\Scrum\Internal\EntityTable', 'onSocNetGroupDelete')
	->register('socialnetwork', 'OnAfterSocNetLogCommentAdd', '\Bitrix\Tasks\Integration\Socialnetwork\Log', 'onAfterSocNetLogCommentAdd')
	->register('tasks', 'OnTaskAdd', '\Bitrix\Tasks\Scrum\Service\TaskService', 'onAfterTaskAdd')
	->register('tasks', 'OnTaskUpdate', '\Bitrix\Tasks\Scrum\Service\TaskService', 'onAfterTaskUpdate')
	// socialnetwork, project counters
	->register('socialnetwork', 'onSocNetGroupAdd', '\Bitrix\Tasks\Integration\SocialNetwork\EventListener', 'onGroupAdd')
	->register('socialnetwork', 'onBeforeSocNetGroupUpdate', '\Bitrix\Tasks\Integration\SocialNetwork\EventListener', 'onBeforeGroupUpdate')
	->register('socialnetwork', 'onSocNetGroupUpdate', '\Bitrix\Tasks\Integration\SocialNetwork\EventListener', 'onGroupUpdate')
	->register('socialnetwork', 'onSocNetGroupDelete', '\Bitrix\Tasks\Integration\SocialNetwork\EventListener', 'onGroupDelete')
	->register('socialnetwork', 'OnSocNetFeaturesPermsUpdate', '\Bitrix\Tasks\Integration\SocialNetwork\EventListener', 'onGroupPermissionUpdate')
	->register('socialnetwork', 'OnSocNetUserToGroupAdd', '\Bitrix\Tasks\Integration\SocialNetwork\EventListener', 'onGroupUserAdd')
	->register('socialnetwork', 'OnSocNetUserToGroupUpdate', '\Bitrix\Tasks\Integration\SocialNetwork\EventListener', 'onGroupUserUpdate')
	->register('socialnetwork', 'OnSocNetUserToGroupDelete', '\Bitrix\Tasks\Integration\SocialNetwork\EventListener', 'onGroupUserDelete')
	// bitrix24
	->register('bitrix24', 'onFeedbackCollectorCheckCanRun', '\Bitrix\Tasks\Integration\Bitrix24\FeedbackCollector', 'onFeedbackCollectorCheckCanRun')
	// ai
	->register('ai', 'onContextGetMessages', '\Bitrix\Tasks\Integration\AI\EventHandler', 'onContextGetMessages')
	->register('ai', 'onTuningLoad', '\Bitrix\Tasks\Integration\AI\Settings', 'onTuningLoad')
	->register('ai', 'onQueueJobExecute', '\Bitrix\Tasks\Flow\Integration\AI\Copilot\RequestHandler', 'onQueueJobExecute')
	// flow
	->register('tasks', 'OnTaskAdd', '\Bitrix\Tasks\Flow\Internal\Event\FlowEventListener', 'OnTaskAdd')
	->register('tasks', 'OnTaskUpdate', '\Bitrix\Tasks\Flow\Internal\Event\FlowEventListener', 'onTaskUpdate')
	->register('tasks', 'OnTaskDelete', '\Bitrix\Tasks\Flow\Internal\Event\FlowEventListener', 'onTaskDelete')
	->register('socialnetwork', 'OnBeforeSocNetGroupDelete', '\Bitrix\Tasks\Flow\Internal\Event\FlowEventListener', 'OnBeforeSocNetGroupDelete')
	->register('main', 'OnAfterUserUpdate', '\Bitrix\Tasks\Flow\Internal\Event\FlowEventListener', 'onAfterUserUpdate')
	->register('main', 'OnAfterUserDelete', '\Bitrix\Tasks\Flow\Internal\Event\FlowEventListener', 'onAfterUserDelete')
	->register('humanresources', 'OnNodeDeleted', '\Bitrix\Tasks\Flow\Internal\Event\FlowEventListener', 'onAfterDepartmentDelete')
	->register('main', 'OnAfterUserUpdate', '\Bitrix\Tasks\V2\Internal\EventHandler\TemplatePermission', 'onAfterUserUpdate')
	->register('main', 'OnAfterUserDelete', '\Bitrix\Tasks\V2\Internal\EventHandler\TemplatePermission', 'onAfterUserDelete')
	->register('humanresources', 'OnNodeDeleted', '\Bitrix\Tasks\V2\Internal\EventHandler\TemplatePermission', 'onNodeDeleted')
	->register('socialnetwork', 'OnSocNetGroupDelete', '\Bitrix\Tasks\V2\Internal\EventHandler\TemplatePermission', 'onSocNetGroupDelete')
	->register('tasks', 'OnTaskAdd', '\Bitrix\Tasks\Flow\Integration\AI\Event\TaskEventListener', 'OnTaskAdd')
	->register('ai', 'onTuningLoad', '\Bitrix\Tasks\Flow\Integration\AI\FlowSettings', 'onTuningLoad')
	// baas
	->register('baas', 'onPackagePurchased', '\Bitrix\Tasks\Flow\Integration\AI\Control\AdviceService', 'onBoostActivated')
	// intranet
	->register('intranet', 'onInitSummaryProviders', '\Bitrix\Tasks\V2\Internal\Integration\Intranet\EventHandler\OnInitSummaryProviders\CreateProvider', 'handle')
	// disk
	->register('disk', 'onAfterDeleteAttachedObject', \Bitrix\Tasks\V2\Internal\EventDispatcher\EventDispatcher::class, 'dispatch')
	// onboarding
	->register('main', 'OnAfterUserAuthorize', '\Bitrix\Tasks\Onboarding\Event\EventDispatcher', 'OnUserInitialize')
	->register('main', 'OnAfterUserUpdate', '\Bitrix\Tasks\Onboarding\Event\EventDispatcher', 'OnAfterUserUpdate')
	->register('main', 'OnAfterUserDelete', '\Bitrix\Tasks\Onboarding\Event\EventDispatcher', 'OnAfterUserDelete')
	// access
	->register('main', 'OnAfterUserDelete', '\Bitrix\Tasks\V2\Internal\EventHandler\AccessRequest', 'OnAfterUserDelete')
	// im integration
	->register('im', 'OnAfterDeleteMessagesExternalChatTasksTask', \Bitrix\Tasks\V2\Internal\EventDispatcher\EventDispatcher::class, 'dispatch')
	->register('im', 'OnAfterReadMessagesExternalChatTasksTask', \Bitrix\Tasks\V2\Internal\EventDispatcher\EventDispatcher::class, 'dispatch')
	->register('im', 'OnAfterReadAllMessagesExternalChatTasksTask', \Bitrix\Tasks\V2\Internal\EventDispatcher\EventDispatcher::class, 'dispatch')
	->register('im', 'OnAfterSendMessageExternalChatTasksTask', \Bitrix\Tasks\V2\Internal\EventDispatcher\EventDispatcher::class, 'dispatch')
	->register('im', 'OnAfterMuteChatExternalChatTasksTask', \Bitrix\Tasks\V2\Internal\EventDispatcher\EventDispatcher::class, 'dispatch')
	->register('im', 'OnAfterReadAllChats', \Bitrix\Tasks\V2\Internal\EventDispatcher\EventDispatcher::class, 'dispatch')
	->register('im', 'OnAfterReadChatsByTypeBatchTasksTask', \Bitrix\Tasks\V2\Internal\EventDispatcher\EventDispatcher::class, 'dispatch')
	->register('im', 'OnAfterUsersAddExternalChatTasksTask', \Bitrix\Tasks\V2\Internal\EventDispatcher\EventDispatcher::class, 'dispatch')
	// bizproc
	->register('bizproc', 'onGetDocumentType', \Bitrix\Tasks\V2\Internal\EventDispatcher\EventDispatcher::class, 'dispatch')
	// chat integration
	->register('im', 'OnGetNotifySchema', 'CTasksNotifySchema', 'OnGetNotifySchema')
	->register('im', 'OnGetRatingContentOwner', 'CTaskNotifications', 'OnGetRatingContentOwner')
	->register('im', 'OnGetMessageRatingVote', 'CTaskNotifications', 'OnGetMessageRatingVote')
	->register('im', 'OnAnswerNotify', 'CTaskNotifications', 'OnAnswerNotify')
	->register('im', 'OnRegisterExternalChatTypes', '\Bitrix\Tasks\V2\Internal\Integration\Im\Chat', 'onRegisterType')
	->register('im', 'OnFilterUsersByAccessExternalChatTasksTask', '\Bitrix\Tasks\V2\Internal\Integration\Im\Chat', 'onFilterUsersByAccess')
	->register('im', 'OnAfterMessagesDelete', '\Bitrix\Tasks\V2\Internal\Integration\Im\EventHandler\MessageEventHandler', 'onAfterMessagesDelete')
	->register('im', 'OnBeforeUsersAddExternalChatTasksTask', '\Bitrix\Tasks\V2\Internal\Integration\Im\Chat', 'onBeforeUsersAddExternalChatTasksTask')
	// checklist item -> derived task link
	->register('tasks', 'OnTaskDelete', '\Bitrix\Tasks\V2\Internal\Service\CheckList\TaskLink\EventHandler\TaskDeleteListener', 'onTaskDelete')
	->register('tasks', 'OnTaskUpdate', '\Bitrix\Tasks\V2\Internal\Service\CheckList\TaskLink\EventHandler\TaskStatusListener', 'onTaskUpdate')
	->register('main', 'OnAfterSetOption', '\Bitrix\Tasks\V2\Internal\Service\CheckList\TaskLink\EventHandler\FeatureOptionListener', 'onAfterSetOption')
	// schedule of the "the deadline is near" trigger
	->register('tasks', 'OnTaskAdd', '\Bitrix\Tasks\V2\Internal\Integration\Bizproc\EventHandler\ExpiredSoonTriggerScheduleListener', 'onTaskAdd')
	->register('tasks', 'OnTaskDelete', '\Bitrix\Tasks\V2\Internal\Integration\Bizproc\EventHandler\ExpiredSoonTriggerScheduleListener', 'onTaskDelete')
	// rebuild of that schedule for the tasks a portal already has, after a template changed its trigger nodes
	->register('bizproc', 'OnWorkflowTemplateTriggersChanged', '\Bitrix\Tasks\V2\Internal\Integration\Bizproc\EventHandler\ExpiredSoonTriggerTemplateListener', 'onTriggersChanged')
;

// RegisterModuleDependences with sort/path (6+ args) and foreign owner ("main"):
// new API cannot express sort/path or a foreign toModule, so keep the original
// calls, guarded by the migration mode (install registers, uninstall unregisters).
$mode = $migration->context()->getDatabaseUpdateMode();

if ($mode === \Bitrix\Main\UpdateSystem\Migration\DatabaseUpdateMode::ModuleInstall)
{
	RegisterModuleDependences('search', 'OnReindex', 'tasks', 'CTasks', 'OnSearchReindex', 200);
	RegisterModuleDependences('search', 'BeforeIndex', 'tasks', 'CTasksTools', 'FixForumCommentURL', 200);
	RegisterModuleDependences('main', 'OnAfterRegisterModule', 'main', 'tasks', 'InstallUserFields', 100, '/modules/tasks/install/index.php'); // check webdav UF
}
elseif ($mode === \Bitrix\Main\UpdateSystem\Migration\DatabaseUpdateMode::ModuleUninstall)
{
	UnRegisterModuleDependences('search', 'OnReindex', 'tasks', 'CTasks', 'OnSearchReindex');
	UnRegisterModuleDependences('search', 'BeforeIndex', 'tasks', 'CTasksTools', 'FixForumCommentURL');
	UnRegisterModuleDependences('main', 'OnAfterRegisterModule', 'main', 'tasks', 'InstallUserFields', '/modules/tasks/install/index.php'); // check webdav UF
}
