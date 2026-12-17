<?php

define('STOP_STATISTICS', true);
define('BX_SECURITY_SHOW_MESSAGE', true);
define('NO_KEEP_STATISTIC', 'Y');
define('NO_AGENT_STATISTIC','Y');
define('NO_AGENT_CHECK', true);
define('DisableEventsCheck', true);

$action = isset($_REQUEST['ACTION']) ? $_REQUEST['ACTION'] : '';
if ($action === 'RENDER_ENTITY')
{
	define('PUBLIC_AJAX_MODE', true);
	define('NOT_CHECK_FILE_PERMISSIONS', true);
}

require_once($_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/main/include/prolog_before.php');
global $DB, $APPLICATION;
if(!function_exists('__CrmConfigStatusEndResponse'))
{
	function __CrmConfigStatusEndResponse($result)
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

if (!function_exists('__CrmConfigStatusEndHttpResponse'))
{
	function __CrmConfigStatusEndHttpResponse(int $status, ?array $payload = null): never
	{
		$GLOBALS['APPLICATION']->RestartBuffer();
		http_response_code($status);
		if ($payload !== null)
		{
			Header('Content-Type: application/json; charset=' . LANG_CHARSET);
			echo \Bitrix\Main\Web\Json::encode($payload);
		}
		require_once($_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/main/include/epilog_after.php');
		die();
	}
}

if (!CModule::IncludeModule('crm'))
{
	if ($action === 'RENDER_ENTITY')
	{
		__CrmConfigStatusEndHttpResponse(500);
	}
	__CrmConfigStatusEndResponse(array('ERROR' => 'Could not include crm module.'));
}

if ($action === 'RENDER_ENTITY')
{
	if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST')
	{
		__CrmConfigStatusEndHttpResponse(400);
	}
	if (!CCrmPerms::IsAuthorized())
	{
		__CrmConfigStatusEndHttpResponse(401);
	}
	if (!check_bitrix_sessid())
	{
		__CrmConfigStatusEndHttpResponse(403);
	}

	$entityId = $_POST['ENTITY_ID'] ?? null;
	$instanceId = $_POST['INSTANCE_ID'] ?? null;
	if (
		!is_string($entityId)
		|| !is_string($instanceId)
		|| preg_match('/^[A-Za-z0-9_]{1,100}$/D', $instanceId) !== 1
	)
	{
		__CrmConfigStatusEndHttpResponse(400);
	}

	$entityTypes = CCrmStatus::GetEntityTypes();
	if (
		!isset($entityTypes[$entityId])
		|| ($entityTypes[$entityId]['IS_ENABLED'] ?? true) === false
		|| !CCrmStatus::CheckCreatePermission($entityId)
	)
	{
		__CrmConfigStatusEndHttpResponse(403);
	}

	try
	{
		ob_start();
		$result = $APPLICATION->IncludeComponent(
			'bitrix:crm.config.status',
			'',
			[
				'RENDER_ENTITY_ID' => $entityId,
				'INSTANCE_ID' => $instanceId,
			],
			null,
			['HIDE_ICONS' => 'Y'],
			true,
		);
		$html = (string)ob_get_clean();
		$entity = $result['CONFIG_STATUS_ENTITY'] ?? null;
		if (!is_array($entity))
		{
			__CrmConfigStatusEndHttpResponse(500);
		}

		__CrmConfigStatusEndHttpResponse(200, ['entityId' => $entityId, 'html' => $html, 'entity' => $entity]);
	}
	catch (Throwable)
	{
		if (ob_get_level() > 0)
		{
			ob_end_clean();
		}
		__CrmConfigStatusEndHttpResponse(500);
	}
}

$userPerms = CCrmPerms::GetCurrentUserPermissions();
if(!CCrmPerms::IsAuthorized())
{
	__CrmConfigStatusEndResponse(array('ERROR' => 'Access denied.'));
}

if ($action === 'FIX_STATUSES')
{
	if(COption::GetOptionString('crm', '~CRM_FIX_STATUSES', 'N') !== 'Y')
	{
		__CrmConfigStatusEndResponse(array('COMPLETED' => 'Y'));
	}

	$dbRes = $DB->Query(
		"SELECT ENTITY_ID, STATUS_ID FROM b_crm_status WHERE SYSTEM = 'N' GROUP BY ENTITY_ID, STATUS_ID HAVING COUNT(*) > 1"
	);

	$items = array();
	while($arRes = $dbRes->Fetch())
	{
		$items[] = $arRes;
	}

	foreach($items as $item)
	{
		$entityID = isset($item['ENTITY_ID']) ? $item['ENTITY_ID'] : '';
		$statusID = isset($item['STATUS_ID']) ? (int)$item['STATUS_ID'] : 0;

		if($entityID === '' || $statusID <= 0)
		{
			continue;
		}

		$dbRes = $DB->Query(
			"SELECT ID, SORT, NAME, SYSTEM FROM b_crm_status WHERE ENTITY_ID = '{$entityID}' AND STATUS_ID = '{$statusID}'"
		);

		$entity = new CCrmStatus($entityID);
		$isFirst = true;
		while($arRes = $dbRes->Fetch())
		{
			if($isFirst)
			{
				$isFirst = false;
				continue;
			}

			$itemID = (int)$arRes['ID'];
			$error = $entity->Update(
				$itemID,
				array(
					'STATUS_ID' => $entity->getUniqueRandomStatusId(),
					'SORT' => isset($arRes['SORT']) ? (int)$arRes['SORT'] : 10,
					'SYSTEM' => isset($arRes['SYSTEM']) ? $arRes['SYSTEM'] : 'N',
					'NAME' => isset($arRes['NAME']) ? $arRes['NAME'] : ''
				),
				array('ENABLE_STATUS_ID' => true)
			);
		}
	}
	COption::RemoveOption('crm', '~CRM_FIX_STATUSES');
	__CrmConfigStatusEndResponse(array('COMPLETED' => 'Y'));
}
elseif ($action === 'CHECK_ENTITY_EXISTENCE')
{
	$CCrmStatus = new CCrmStatus($_REQUEST['ENTITY_ID']);

	$status = $CCrmStatus->GetStatusById($_REQUEST['FIELD_ID']);

	if ($CCrmStatus->existsEntityWithStatus($status['STATUS_ID']))
	{
		if($_REQUEST['ENTITY_ID'] == 'STATUS')
		{
			$title = GetMessage('CRM_STATUS_DELETION_ALERT_TITLE_DEAL_STATUS');
			$message = GetMessage('CRM_STATUS_DELETION_ALERT_STATUS_MSGVER_1');
		}
		elseif($_REQUEST['ENTITY_ID'] == 'INVOICE_STATUS')
		{
			$title = GetMessage('CRM_STATUS_DELETION_ALERT_TITLE_DEAL_STATUS');
			$message = GetMessage('CRM_STATUS_DELETION_ALERT_INVOICE_STATUS_MSGVER_1');
		}
		elseif($_REQUEST['ENTITY_ID'] == 'QUOTE_STATUS')
		{
			$title = GetMessage('CRM_STATUS_DELETION_ALERT_TITLE_DEAL_STATUS');
			$message = GetMessage('CRM_STATUS_DELETION_ALERT_QUOTE_STATUS_MSGVER_1');
		}
		elseif(mb_strpos($_REQUEST['ENTITY_ID'], 'DEAL_STAGE') === 0)
		{
			$title = GetMessage('CRM_STATUS_DELETION_ALERT_TITLE_DEAL_STATUS');
			$message = GetMessage('CRM_STATUS_DELETION_ALERT_DEAL_STATUS');
		}

		$response = ['ERROR' => $message, 'TITLE' => $title];
	}
	else
	{
		$response = ['ERROR' => ''];
	}

	__CrmConfigStatusEndResponse($response);
}
elseif($action === 'GET_COLOR')
{
	$color = $_REQUEST['COLOR'];
	$r = ord(pack("H*", mb_substr($color, 1, 2)));
	$g = ord(pack("H*", mb_substr($color, 3, 2)));
	$b = ord(pack("H*", mb_substr($color, 5, 2)));
	$y = 0.21 * $r + 0.72 * $g + 0.07 * $b;

	if ($y < 145)
	{
		$iconClass = 'light-icon';
		$blockClass = 'transaction-stage-phase-dark';
		$colorValue =  '#FFFFFF';
	}
	else
	{
		$iconClass = 'dark-icon';
		$blockClass = '';
		$colorValue = '#545C69';
	}

	__CrmConfigStatusEndResponse(
		array('COMPLETED' => 'Y', 'ICON_CLASS' => $iconClass, 'COLOR' => $colorValue, 'BLOCK_CLASS' => $blockClass)
	);
}
?>
