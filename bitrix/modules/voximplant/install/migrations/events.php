<?php

$event = \Bitrix\Main\UpdateSystem\Migration::getInstance()->event();

$event->registerCompatible('main', 'OnBeforeUserAdd', 'CVoxImplantEvent', 'OnBeforeUserAdd');
$event->registerCompatible('main', 'OnAfterUserAdd', 'CVoxImplantEvent', 'OnBeforeUserUpdate');
$event->registerCompatible('main', 'OnBeforeUserUpdate', 'CVoxImplantEvent', 'OnBeforeUserUpdate');
$event->registerCompatible('main', 'OnAfterUserUpdate', 'CVoxImplantEvent', 'OnAfterUserUpdate');
$event->registerCompatible('main', 'OnUserDelete', 'CVoxImplantEvent', 'OnUserDelete');

$event->registerCompatible('perfmon', 'OnGetTableSchema', 'CVoxImplantTableSchema', 'OnGetTableSchema');

$event->registerCompatible('crm', 'OnAfterExternalCrmLeadAdd', 'CVoxImplantCrmHelper', 'RegisterEntity');
$event->registerCompatible('crm', 'OnAfterExternalCrmContactAdd', 'CVoxImplantCrmHelper', 'RegisterEntity');
$event->registerCompatible('crm', 'OnCrmCallbackFormSubmitted', 'CVoxImplantCrmHelper', 'OnCrmCallbackFormSubmitted');

$event->register('crm', 'OnAfterCrmLeadUpdate', '\Bitrix\Voximplant\Integration\Crm\EventHandler', 'onAfterLeadUpdate');
$event->register('crm', 'OnAfterCrmContactUpdate', '\Bitrix\Voximplant\Integration\Crm\EventHandler', 'onAfterContactUpdate');
$event->register('crm', 'OnAfterCrmCompanyUpdate', '\Bitrix\Voximplant\Integration\Crm\EventHandler', 'onAfterCompanyUpdate');
$event->register('crm', 'OnAfterCrmDealUpdate', '\Bitrix\Voximplant\Integration\Crm\EventHandler', 'onAfterDealUpdate');

$event->registerCompatible('pull', 'OnGetDependentModule', 'CVoxImplantEvent', 'PullOnGetDependentModule');

$event->registerCompatible('rest', 'OnRestServiceBuildDescription', 'CVoxImplantRestService', 'OnRestServiceBuildDescription');
$event->registerCompatible('rest', 'OnRestAppInstall', '\Bitrix\Voximplant\Rest\Helper', 'onRestAppInstall');
$event->registerCompatible('rest', 'OnRestAppDelete', '\Bitrix\Voximplant\Rest\Helper', 'onRestAppDelete');

$event->registerCompatible('im', 'OnGetNotifySchema', 'CVoxImplantEvent', 'onGetNotifySchema');

$event->register('main', 'OnUserSetLastActivityDate', '\Bitrix\Voximplant\CallQueue', 'onUserSetLastActivityDate');

$event->register('timeman', 'OnAfterTMDayStart', '\Bitrix\Voximplant\CallQueue', 'onAfterTMDayStart');
$event->register('timeman', 'OnAfterTMDayContinue', '\Bitrix\Voximplant\CallQueue', 'onAfterTMDayContinue');

// telephony analytics, visualconstructor events
$event->register('report', 'onReportCategoryCollect', '\Bitrix\Voximplant\Integration\Report\EventHandler', 'onReportCategoriesCollect');
$event->register('report', 'onReportsCollect', '\Bitrix\Voximplant\Integration\Report\EventHandler', 'onReportHandlerCollect');
$event->register('report', 'onReportViewCollect', '\Bitrix\Voximplant\Integration\Report\EventHandler', 'onViewsCollect');
$event->register('report', 'onDefaultBoardsCollect', '\Bitrix\Voximplant\Integration\Report\EventHandler', 'onDefaultBoardsCollect');
$event->register('report', 'onAnalyticPageCollect', '\Bitrix\Voximplant\Integration\Report\EventHandler', 'onAnalyticPageCollect');
$event->register('report', 'onAnalyticPageBatchCollect', '\Bitrix\Voximplant\Integration\Report\EventHandler', 'onAnalyticPageBatchCollect');

$event->register('disk', 'onAfterDeleteFile', '\Bitrix\Voximplant\Integration\Disk\EventHandler', 'onAfterDeleteFile');

$event->register('main', 'OnFileDelete', '\Bitrix\Voximplant\Integration\Main\EventHandler', 'onFileDelete');
