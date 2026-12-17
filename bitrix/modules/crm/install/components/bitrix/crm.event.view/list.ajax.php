<?php

define('STOP_STATISTICS', true);
define('BX_SECURITY_SHOW_MESSAGE', true);
define('NO_KEEP_STATISTIC', 'Y');
define('NO_AGENT_STATISTIC','Y');
define('NO_AGENT_CHECK', true);
define('DisableEventsCheck', true);

require_once($_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/main/include/prolog_before.php');
global $DB, $APPLICATION;

$action = is_string($_REQUEST['ACTION'] ?? null) ? $_REQUEST['ACTION'] : '';
if (str_starts_with($action, 'BULK_DELETE_'))
{
	$APPLICATION->RestartBuffer();
	header('Content-Type: application/json; charset=' . LANG_CHARSET);
	try
	{
		$response = CModule::IncludeModule('crm')
			? (new \Bitrix\Crm\Service\EventHistory\BulkDelete\Endpoint())->handle($action, $_POST)
			: ['errors' => [['code' => 'ACCESS_DENIED']]];
	}
	catch (\Throwable)
	{
		$response = ['errors' => [['code' => 'OPERATION_FAILED']]];
	}
	echo \Bitrix\Main\Web\Json::encode($response);
	require_once($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_after.php');
	die();
}

if(!function_exists('__CrmEventViewEndResponse'))
{
	function __CrmEventViewEndResponse($result)
	{
		$GLOBALS['APPLICATION']->RestartBuffer();
		Header('Content-Type: application/x-javascript; charset='.LANG_CHARSET);
		if(!empty($result))
		{
			echo CUtil::PhpToJSObject($result);
		}
		require_once($_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/main/include/epilog_after.php');
		die();
	}
}

if (!CModule::IncludeModule('crm'))
{
	__CrmEventViewEndResponse(array('ERROR' => 'Could not include crm module.'));
}

$userPerms = CCrmPerms::GetCurrentUserPermissions();
if(!CCrmPerms::IsAuthorized())
{
	__CrmEventViewEndResponse(array('ERROR' => 'Access denied.'));
}

$action = isset($_REQUEST['ACTION']) ? $_REQUEST['ACTION'] : '';
if ($action === 'GET_ROW_COUNT')
{
	\Bitrix\Main\Localization\Loc::loadMessages(__FILE__);

	if(!CCrmPerms::IsAccessEnabled($userPerms))
	{
		__CrmEventViewEndResponse(array('ERROR' => 'Access denied.'));
	}

	$params = isset($_REQUEST['PARAMS']) && is_array($_REQUEST['PARAMS']) ? $_REQUEST['PARAMS'] : array();
	$gridID = isset($params['GRID_ID']) ? $params['GRID_ID'] : '';
	if(!($gridID !== ''
		&& isset($_SESSION['CRM_GRID_DATA'])
		&& isset($_SESSION['CRM_GRID_DATA'][$gridID])
		&& is_array($_SESSION['CRM_GRID_DATA'][$gridID])))
	{
		__CrmEventViewEndResponse(array('DATA' => array('TEXT' => '')));
	}

	$gridData = $_SESSION['CRM_GRID_DATA'][$gridID];
	$filter = isset($gridData['FILTER']) && is_array($gridData['FILTER']) ? $gridData['FILTER'] : array();

	// The counter of the list is the one after the cut of the events about the fields closed to the reader,
	// cut by the pipeline of the record the way the page is.
	$historyGuard = new \Bitrix\Crm\V2\Internal\Service\SystemField\LegacyHistoryGuard();
	$historyReaderId = (int)$userPerms->GetUserID();
	$historyEntityTypeNames = $filter['ENTITY_TYPE'] ?? $filter['@ENTITY_TYPE'] ?? [];
	$isHistoryCut = $historyGuard->mayCloseAnything(
		array_map(
			static fn ($name): int => CCrmOwnerType::ResolveID((string)$name),
			is_array($historyEntityTypeNames) ? $historyEntityTypeNames : [$historyEntityTypeNames]
		),
		$historyReaderId
	);
	$result = $isHistoryCut
		? $historyGuard->countVisibleEvents($filter, $historyGuard->categoryIdOf($filter), $historyReaderId)
		: CCrmEvent::GetListEx(array(), $filter, array(), false, array(), array())
	;

	$text = '';
	if(is_numeric($result))
	{
		$text = GetMessage('CRM_EVENT_VIEW_ROW_COUNT', array('#ROW_COUNT#' => $result));
		if($text === '')
		{
			$text = $result;
		}
	}
	__CrmEventViewEndResponse(array('DATA' => array('TEXT' => $text)));
}
