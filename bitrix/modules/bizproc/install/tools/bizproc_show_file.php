<?php
define("NOT_CHECK_PERMISSIONS", true);
define("EXTRANET_NO_REDIRECT", true);
define("STOP_STATISTICS", true);
define("NO_KEEP_STATISTIC", "Y");
define("NO_AGENT_STATISTIC","Y");
define("DisableEventsCheck", true);
define('BX_SECURITY_SESSION_READONLY', true);

require_once($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/services/quickway.php');
require_once($_SERVER["DOCUMENT_ROOT"] . '/bitrix/modules/main/include/prolog_before.php');

/**
 * @global CUser $USER
 */

use Bitrix\Bizproc\Public\Service\File\ShowFileAccessService;

if(!CModule::IncludeModule("bizproc"))
	die();

$verdict = (new ShowFileAccessService())->resolve($_REQUEST, $USER->IsAuthorized());
if (!$verdict->isAllowed())
{
	die($verdict->error);
}

set_time_limit(0);

$options = ['cache_time' => 0];
if ($verdict->forceDownload)
{
	$options['force_download'] = true;
}

CFile::ViewByUser($verdict->file, $options);
\Bitrix\Main\Application::getInstance()->end();
