<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Crm\Component\ConfigStatus\Seed;
use Bitrix\Crm\PhaseSemantics;
use Bitrix\Main\Config\Option;
use Bitrix\Main\Context;
use Bitrix\Main\Web\Uri;

if (!CModule::IncludeModule('crm'))
{
	ShowError(GetMessage('CRM_MODULE_NOT_INSTALLED'));
	return;
}

if (!CModule::IncludeModule('currency'))
{
	ShowError(GetMessage('CRM_MODULE_NOT_INSTALLED_CURRENCY'));
	return;
}
if (!CModule::IncludeModule('catalog'))
{
	ShowError(GetMessage('CRM_MODULE_NOT_INSTALLED_CATALOG'));
	return;
}
if (!CModule::IncludeModule('sale'))
{
	ShowError(GetMessage('CRM_MODULE_NOT_INSTALLED_SALE'));
	return;
}

$readStatuses = static function (array $filter): iterable {
	$list = \Bitrix\Crm\StatusTable::getList([
		'filter' => $filter,
		'order' => [
			'SORT' => 'ASC',
		],
	]);
	while ($status = $list->fetch())
	{
		yield $status;
	}
};

// Lazy tab load from ajax.php: renders a single entity without the surrounding page.
$renderEntityId = (string)($arParams['~RENDER_ENTITY_ID'] ?? '');
if ($renderEntityId !== '')
{
	$entityTypes = CCrmStatus::GetEntityTypes();
	$instanceId = (string)($arParams['~INSTANCE_ID'] ?? '');
	if (
		preg_match('/^[A-Za-z0-9_]{1,100}$/D', $instanceId) !== 1
		|| !isset($entityTypes[$renderEntityId])
		|| ($entityTypes[$renderEntityId]['IS_ENABLED'] ?? true) === false
		|| !CCrmStatus::CheckCreatePermission($renderEntityId)
	)
	{
		return;
	}

	$statuses = $readStatuses(['=ENTITY_ID' => $renderEntityId]);
	$entity = Seed::build([$renderEntityId => $entityTypes[$renderEntityId]], $statuses)['entities'][$renderEntityId];

	$arResult['CONFIG_STATUS_ENTITY'] = $entity;
	$arResult['ACTIVE_ENTITY_ID'] = $renderEntityId;
	$arResult['ACTIVE_TAB'] = 'status_tab_' . $renderEntityId;
	$arResult['ENTITY'] = $entity['hasSemantics'] ? [$renderEntityId => $entity['settings']] : [];
	foreach (Seed::toLegacyEntity($entity) as $key => $value)
	{
		if ($key !== 'ENTITY')
		{
			$arResult[$key][$renderEntityId] = $value;
		}
	}
	$arResult['RAND_STRING'] = $instanceId;

	$this->IncludeComponentTemplate('entity_ajax');

	return;
}

$statusEntityTypes = array_filter(
	CCrmStatus::GetEntityTypes(),
	static fn (array $entityType): bool =>
		($entityType['IS_ENABLED'] ?? true) !== false
		&& CCrmStatus::CheckCreatePermission((string)$entityType['ID']),
);
if ($statusEntityTypes === [])
{
	ShowError(GetMessage('CRM_PERMISSION_DENIED'));
	return;
}

if(!CAllCrmInvoice::installExternalEntities())
	return;
if (!CCrmQuote::LocalComponentCausedUpdater())
	return;

$availableStatusEntityIds = [];
foreach ($statusEntityTypes as $entityId => $entityType)
{
	$availableStatusEntityIds[$entityId] = true;
}

$queryParameters = Context::getCurrent()->getRequest()->getQueryList()->getValues();
if (!array_key_exists('ACTIVE_TAB', $queryParameters))
{
	$arResult['ACTIVE_ENTITY_ID'] = array_key_first($availableStatusEntityIds);
	$arResult['ACTIVE_TAB'] = 'status_tab_' . $arResult['ACTIVE_ENTITY_ID'];
}
else
{
	$activeTab = is_string($queryParameters['ACTIVE_TAB']) ? trim($queryParameters['ACTIVE_TAB']) : '';
	if (preg_match('/^status_tab_([a-z_0-9]+)$/iD', $activeTab, $matches) === 1)
	{
		$activeEntityId = strtoupper($matches[1]);
	}

	if (!isset($activeEntityId, $availableStatusEntityIds[$activeEntityId]))
	{
		$messages = \Bitrix\Crm\Service\Container::getInstance()->getLocalization()->loadMessages();
		ShowError((string)($messages['CRM_TYPE_CATEGORY_NOT_FOUND_ERROR'] ?? 'CRM category was not found.'));

		return;
	}

	$arResult['ACTIVE_ENTITY_ID'] = $activeEntityId;
	$arResult['ACTIVE_TAB'] = 'status_tab_' . $activeEntityId;
}

if($_SERVER['REQUEST_METHOD'] == 'POST' && check_bitrix_sessid() &&
	isset($_POST['ACTION']) && $_POST['ACTION'] == 'save')
{
	$statusList = array_key_exists('LIST', $_POST) ? $_POST['LIST'] : [];
	if (!is_array($statusList) || array_diff_key($statusList, $availableStatusEntityIds))
	{
		ShowError(GetMessage('CRM_PERMISSION_DENIED'));
		return;
	}

	$activeTab = (string)($_POST['ACTIVE_TAB'] ?? '');
	$getRedirectUrl = static function (?string $error = null) use ($APPLICATION, $activeTab, $queryParameters): string {
		$params = ['ACTIVE_TAB' => $activeTab];
		if (
			($queryParameters['IFRAME'] ?? null) === 'Y'
			&& ($queryParameters['IFRAME_TYPE'] ?? null) === 'SIDE_SLIDER'
		)
		{
			$params['IFRAME'] = 'Y';
			$params['IFRAME_TYPE'] = 'SIDE_SLIDER';
		}
		if ($error !== null)
		{
			$params['ERROR'] = $error;
		}

		return (string)(new Uri($APPLICATION->GetCurPage()))->addParams($params);
	};

	foreach ($statusList as $entityId => $arFields)
	{
		$hasSemantics = isset($statusEntityTypes[$entityId]['SEMANTIC_INFO'])
			&& is_array($statusEntityTypes[$entityId]['SEMANTIC_INFO']);
		if (!$hasSemantics || !is_array($arFields))
		{
			continue;
		}

		foreach ($arFields as $arField)
		{
			if (
				is_array($arField)
				&& array_key_exists('DESCRIPTION', $arField)
				&& $arField['DESCRIPTION'] !== null
			)
			{
				if (!is_string($arField['DESCRIPTION']))
				{
					$error = CCrmStatus::DESCRIPTION_INVALID_TYPE_ERROR;
				}
				elseif (strlen($arField['DESCRIPTION']) > CCrmStatus::DESCRIPTION_MAX_LENGTH)
				{
					$error = GetMessage(
						'CRM_STATUS_ERR_DESCRIPTION_MAX_LENGTH_EXCEEDED',
						['#MAX_LENGTH#' => (string)CCrmStatus::DESCRIPTION_MAX_LENGTH],
					);
				}
				else
				{
					continue;
				}

				LocalRedirect($getRedirectUrl($error));
			}
		}
	}

	$arAdd = array();
	$arUpdate = array();
	$arDelete = array();

	foreach ($statusList as $entityId => $arFields)
	{
		$arAdd = [];
		$arUpdate = [];
		$iPrevSort = 0;
		$CCrmStatus = false;
		$hasSemantics = isset($statusEntityTypes[$entityId]['SEMANTIC_INFO'])
			&& is_array($statusEntityTypes[$entityId]['SEMANTIC_INFO']);

		/* Here we can define our own class to process own status type (if we need).
		 * It may be inherited from CCrmStatus.
		 * For example see CCrmStatusInvoice.
		 */
		$events = GetModuleEvents("crm", "OnBeforeCrmStatusCreate");
		while ($arEvent = $events->Fetch())
		{
			$CCrmStatus = ExecuteModuleEventEx($arEvent, array($entityId));
			if ($CCrmStatus)
			{
				break;
			}
		}

		if (!$CCrmStatus)
		{
			$CCrmStatus = new CCrmStatus($entityId);
		}

		$error = '';
		if(array_key_exists('REMOVE', $arFields) && is_array($arFields['REMOVE']))
		{
			if(mb_strpos($fieldId, 'n') === 0)
			{
				continue;
			}
			$listField = array();
			foreach($arFields['REMOVE'] as $fieldId => $field)
			{
				$arCurrentData = $CCrmStatus->GetStatusById((int)$fieldId);
				if ($arCurrentData['SYSTEM'] === 'N')
				{
					$result = $CCrmStatus->Delete($fieldId);
					if(!$result)
					{
						$listField[] = '"'.$arCurrentData['NAME'].'"';
					}
				}
				else
				{
					$arUpdate['NAME'] = trim($arCurrentData['NAME_INIT']);
					$CCrmStatus->Update($fieldId, $arUpdate);
				}
			}
			if(!empty($listField))
			{
				$langString = '';
				if(count($listField) > 1)
					$langString = '_MANY';

				$stringListField = implode(', ', $listField);
				$error = GetMessage('CRM_MODULE_ERROR_REMOVE_FIELD'.$langString,
					array('#field#' => $stringListField));
			}
		}

		if(!empty($error))
		{
			LocalRedirect($getRedirectUrl($error));
		}

		$existedStatuses = \Bitrix\Crm\StatusTable::getStatusesByEntityId($entityId);
		foreach($arFields as $id => $arField)
		{
			if (mb_strpos($id, 'n') === 0)
			{
				continue;
			}
			$semantics = $arField['SEMANTICS'] ?? '';
			$status = $arField['STATUS_ID'] ?? '';
			$sort = $arField['SORT'] ?? 0;
			// update final statues sort first:
			if (
				($semantics === PhaseSemantics::SUCCESS || $semantics === PhaseSemantics::FAILURE)
				&& ($existedStatuses[$status]['SORT'] ?? 0) < $sort
			)
			{
				$CCrmStatus->Update($id, [
					'SORT' => $sort
				]);
			}
		}

		foreach($arFields as $id => $arField)
		{
			$arField['SORT'] = (int)($arField['SORT'] ?? 0);
			if ($arField['SORT'] <= $iPrevSort)
			{
				$arField['SORT'] = $iPrevSort + 10;
			}

			$iPrevSort = $arField['SORT'];

			if (mb_strpos($id, 'n') === 0)
			{
				if (trim($arField['VALUE']) === "")
				{
					continue;
				}
				$arAdd['NAME'] = trim($arField['VALUE']);
				$arAdd['SORT'] = $arField['SORT'] ?? 0;
				$arAdd['COLOR'] = $arField['COLOR'] ?? '';
				if ($hasSemantics)
				{
					$arAdd['DESCRIPTION'] = $arField['DESCRIPTION'] ?? '';
				}
				else
				{
					unset($arAdd['DESCRIPTION']);
				}
				$arAdd['SEMANTICS'] = $arField['SEMANTICS'] ?? '';
				$arAdd['STATUS_ID'] = $arField['STATUS_ID'] ?? null;
				$arAdd['CATEGORY_ID'] = $arField['CATEGORY_ID'] ?? null;

				$id = $CCrmStatus->Add($arAdd);
				if (!$id)
				{
					LocalRedirect($getRedirectUrl($CCrmStatus->GetLastError()));
				}
				$arCurrentData = $CCrmStatus->GetStatusById($id);
				if(is_array($arCurrentData) && isset($arCurrentData['STATUS_ID']))
				{
					$arField['STATUS_ID'] = $arCurrentData['STATUS_ID'];
				}
				else
				{
					$field["STATUS_ID"] = $id;
				}
			}
			else
			{
				$id = (int) $id;
				$arCurrentData = $CCrmStatus->GetStatusById($id);
				$color = $arField['COLOR'] ?? '';
				$description = $hasSemantics ? ($arField['DESCRIPTION'] ?? '') : '';
				if(!$arCurrentData)
				{
					continue;
				}
				if(
					trim($arField['VALUE']) != $arCurrentData['NAME']
					|| intval($arField['SORT']) != $arCurrentData['SORT']
					|| $color !== $arCurrentData['COLOR']
					|| ($hasSemantics && $description !== (string)($arCurrentData['DESCRIPTION'] ?? ''))
				)
				{
					$arUpdate['NAME'] = trim($arField['VALUE']);
					$arUpdate['SORT'] = $arField['SORT'];
					$arUpdate['COLOR'] = $color;
					if ($hasSemantics)
					{
						$arUpdate['DESCRIPTION'] = $description;
					}
					else
					{
						unset($arUpdate['DESCRIPTION']);
					}

					if (!$CCrmStatus->Update($id, $arUpdate))
					{
						LocalRedirect($getRedirectUrl($CCrmStatus->GetLastError()));
					}
				}
			}
		}
	}

	LocalRedirect($getRedirectUrl());
}

$statuses = $readStatuses([]);

$arResult['CONFIG_STATUS_SEED'] = Seed::build($statusEntityTypes, $statuses);
$arResult['HEADERS'] = [];
$arResult['ENTITY'] = [];
foreach ($arResult['CONFIG_STATUS_SEED']['entityOrder'] as $entityId)
{
	$entity = $arResult['CONFIG_STATUS_SEED']['entities'][$entityId];
	$arResult['HEADERS'][$entityId] = $entity['title'];
	if ($entity['hasSemantics'])
	{
		$arResult['ENTITY'][$entityId] = $entity['settings'];
	}
}

// Small dictionaries are rendered whole; larger ones carry only the active entity and load the rest on demand.
$eagerWeightLimit = (int)Option::get('crm', 'config_status_eager_weight_limit', 2500);
$renderedEntityIds = Seed::weight($arResult['CONFIG_STATUS_SEED']) <= $eagerWeightLimit
	? $arResult['CONFIG_STATUS_SEED']['entityOrder']
	: [$arResult['ACTIVE_ENTITY_ID']];
foreach ($renderedEntityIds as $entityId)
{
	$entityData = Seed::toLegacyEntity($arResult['CONFIG_STATUS_SEED']['entities'][$entityId]);
	foreach ($entityData as $key => $value)
	{
		if ($key !== 'ENTITY')
		{
			$arResult[$key][$entityId] = $value;
		}
	}
}
$arResult['CONFIG_STATUS_SEED']['entities'] = array_intersect_key(
	$arResult['CONFIG_STATUS_SEED']['entities'],
	array_flip($renderedEntityIds),
);

$arResult['NEED_FOR_FIX_STATUSES'] = false;
if(CCrmPerms::IsAdmin() && COption::GetOptionString('crm', '~CRM_FIX_STATUSES', 'N') === 'Y')
{
	$arResult['NEED_FOR_FIX_STATUSES'] = true;
}

$arResult['RAND_STRING'] = $this->randString();

CUtil::InitJSCore();
$arResult['ENABLE_CONTROL_PANEL'] = isset($arParams['ENABLE_CONTROL_PANEL']) ? $arParams['ENABLE_CONTROL_PANEL'] : true;
$this->IncludeComponentTemplate();
$APPLICATION->AddChainItem(GetMessage('CRM_FIELDS_ENTITY_LIST'), $arResult['~ENTITY_LIST_URL'] ?? null);
