<?php
define('NO_KEEP_STATISTIC', 'Y');
define('NO_AGENT_STATISTIC','Y');
define('NO_AGENT_CHECK', true);
define('DisableEventsCheck', true);

require_once($_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/main/include/prolog_before.php');

use Bitrix\Crm;
use Bitrix\Crm\Component\EntityDetails\ClientContacts;
use Bitrix\Crm\Service\ClientRecentCategoryResolver;
use Bitrix\Crm\Service\Container;
use Bitrix\Crm\Integration\Analytics\KanbanCreateOrigin;
use Bitrix\Crm\Tracking;
use Bitrix\Location;
use Bitrix\Main;
use Bitrix\Main\DI\ServiceLocator;

if (!CModule::IncludeModule('crm'))
{
	return;
}
/*
 * ONLY 'POST' METHOD SUPPORTED
 * SUPPORTED ACTIONS:
 * 'SAVE'
 * 'GET_FORMATTED_SUM'
 */
global $DB, $APPLICATION;
\Bitrix\Main\Localization\Loc::loadMessages(__FILE__);
Container::getInstance()->getLocalization()->loadMessages();

if(!function_exists('__CrmLeadDetailsEndJsonResponse'))
{
	function __CrmLeadDetailsEndJsonResponse($result)
	{
		$GLOBALS['APPLICATION']->RestartBuffer();
		Header('Content-Type: application/x-javascript; charset='.LANG_CHARSET);
		if(!empty($result))
		{
			echo Main\Web\Json::encode(
				ClientContacts\ContactsWindow::keepClientInfoTypes(
					\Bitrix\Crm\Component\Utils\JsonCompatibleConverter::convert((array)$result),
					(array)$result,
				)
			);
		}
		if(!defined('PUBLIC_AJAX_MODE'))
		{
			define('PUBLIC_AJAX_MODE', true);
		}
		require_once($_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/main/include/epilog_after.php');
		die();
	}
}

if (!CCrmSecurityHelper::IsAuthorized() || !check_bitrix_sessid() || $_SERVER['REQUEST_METHOD'] != 'POST')
{
	return;
}

$APPLICATION->RestartBuffer();
Header('Content-Type: application/x-javascript; charset='.LANG_CHARSET);

$currentUserID = CCrmSecurityHelper::GetCurrentUserID();
$currentUserPermissions =  CCrmPerms::GetCurrentUserPermissions();

$action = isset($_POST['ACTION']) ? $_POST['ACTION'] : '';
if($action === '' && isset($_POST['MODE']))
{
	$action = $_POST['MODE'];
}
if($action === '')
{
	__CrmLeadDetailsEndJsonResponse(array('ERROR'=>'ACTION IS NOT DEFINED!'));
}
if($action === 'GET_FORMATTED_SUM')
{
	$sum = isset($_POST['SUM']) ? $_POST['SUM'] : 0.0;
	$currencyID = isset($_POST['CURRENCY_ID']) ? $_POST['CURRENCY_ID'] : '';
	if($currencyID === '')
	{
		$currencyID = \CCrmCurrency::GetBaseCurrencyID();
	}

	__CrmLeadDetailsEndJsonResponse(
		array(
			'FORMATTED_SUM' => \CCrmCurrency::MoneyToString($sum, $currencyID, '#'),
			'FORMATTED_SUM_WITH_CURRENCY' => \CCrmCurrency::MoneyToString($sum, $currencyID, '')
		)
	);
}
elseif($action === 'SAVE')
{
	$ID = isset($_POST['ACTION_ENTITY_ID']) ? max((int)$_POST['ACTION_ENTITY_ID'], 0) : 0;

	$params = (isset($_POST['PARAMS']) && is_array($_POST['PARAMS']) ? $_POST['PARAMS'] : []);
	$viewMode = ($params['VIEW_MODE'] ?? null);
	$analytics = ($_POST['ANALYTICS'] ?? []);

	if(($ID > 0 && !\CCrmLead::CheckUpdatePermission($ID, $currentUserPermissions))
		|| ($ID === 0 && !\CCrmLead::CheckCreatePermission($currentUserPermissions))
	)
	{
		__CrmLeadDetailsEndJsonResponse(['ERROR'=> \Bitrix\Main\Localization\Loc::getMessage('CRM_TYPE_ITEM_PERMISSIONS_UPDATE_DENIED')]);
	}

	$diskQuotaRestriction = \Bitrix\Crm\Restriction\RestrictionManager::getDiskQuotaRestriction();
	if (!$diskQuotaRestriction->hasPermission())
	{
		__CrmLeadDetailsEndJsonResponse([
			'ERROR' => $diskQuotaRestriction->getErrorMessage(),
			'RESTRICTION' => true,
			'RESTRICTION_ACTION' => $diskQuotaRestriction->prepareInfoHelperScript()
		]);
	}

	$sourceEntityID =  isset($params['LEAD_ID']) ? (int)$params['LEAD_ID'] : 0;

	$enableRequiredUserFieldCheck = !isset($_POST['ENABLE_REQUIRED_USER_FIELD_CHECK'])
		|| mb_strtoupper($_POST['ENABLE_REQUIRED_USER_FIELD_CHECK']) === 'Y';

	$isNew = $ID === 0;
	$isCopyMode = $isNew && $sourceEntityID > 0;

	if (
		$sourceEntityID > 0
		&& !Container::getInstance()->getUserPermissions()->item()->canRead(\CCrmOwnerType::Lead, $sourceEntityID)
	)
	{
		__CrmLeadDetailsEndJsonResponse(['ERROR' => \Bitrix\Main\Localization\Loc::getMessage('CRM_COMMON_ERROR_ACCESS_DENIED')]);
	}

	//TODO: Implement external mode
	$isExternal = false;

	$previousFields = null;
	if (!$isNew)
	{
		$previousFields = \CCrmLead::GetListEx(
			array(),
			array('=ID' => $ID, 'CHECK_PERMISSIONS' => 'N'),
			false,
			false,
			array('*', 'UF_*')
		)->Fetch();
	}

	$fields = array();
	$fieldsInfo = \CCrmLead::GetFieldsInfo();
	$userType = new \CCrmUserType($GLOBALS['USER_FIELD_MANAGER'], \CCrmLead::GetUserFieldEntityID());
	$userType->PrepareFieldsInfo($fieldsInfo);
	\CCrmFieldMulti::PrepareFieldsInfo($fieldsInfo);

	$sourceFields = array();
	if($sourceEntityID > 0)
	{
		$dbResult = \CCrmLead::GetListEx(
			array(),
			array('=ID' => $sourceEntityID, 'CHECK_PERMISSIONS' => 'N'),
			false,
			false,
			array('*', 'UF_*')
		);
		$sourceFields = $dbResult->Fetch();
		if(!is_array($sourceFields))
		{
			$sourceFields = array();
		}

		$sourceFields['FM'] = array();
		$multiFieldDbResult = \CCrmFieldMulti::GetList(
			array('ID' => 'asc'),
			array(
				'ENTITY_ID' => CCrmOwnerType::LeadName,
				'ELEMENT_ID' => $sourceEntityID
			)
		);

		while($multiField = $multiFieldDbResult->Fetch())
		{
			$typeID = $multiField['TYPE_ID'];
			if(!isset($sourceFields['FM'][$typeID]))
			{
				$sourceFields['FM'][$typeID] = array();
			}
			$sourceFields['FM'][$typeID][$multiField['ID']] = array(
				'VALUE' => $multiField['VALUE'],
				'VALUE_TYPE' => $multiField['VALUE_TYPE']
			);
		}

		$sourceFields['ORIGINATOR_ID'] = '';
		$sourceFields['ORIGIN_ID'] = '';
	}

	Crm\Service\EditorAdapter::fillParentFieldFromContextEnrichedData($_POST);
	foreach (array_keys($fieldsInfo) as $fieldName)
	{
		if (
			isset($_POST[$fieldName])
			&& \CCrmFieldMulti::IsSupportedType($fieldName)
			&& is_array($_POST[$fieldName])
		)
		{
			if (!isset($fields['FM']))
			{
				$fields['FM'] = array();
			}

			$fields['FM'][$fieldName] = $_POST[$fieldName];
		}
		elseif(isset($_POST[$fieldName]))
		{
			$fields[$fieldName] = $_POST[$fieldName];
		}
	}
	\CCrmUserType::NormalizeMoneyFieldsForSave($fields, $fieldsInfo);
	/** @global $USER_FIELD_MANAGER CUserTypeManager */
	global $USER_FIELD_MANAGER;
	$USER_FIELD_MANAGER->EditFormAddFields(\CCrmLead::USER_FIELD_ENTITY_ID, $fields, [
		'FORM' => $fields,
		'FILES' => [],
	]);

	if(isset($_POST['OBSERVER_IDS']))
	{
		$fields['OBSERVER_IDS'] = is_array($_POST['OBSERVER_IDS']) ? $_POST['OBSERVER_IDS'] : array();
		if ($ID > 0 && $previousFields && !array_key_exists('OBSERVER_IDS', $previousFields))
		{
			$previousFields['OBSERVER_IDS'] = Crm\Observer\ObserverManager::getEntityObserverIDs(
				CCrmOwnerType::Lead,
				$ID
			);
		}
	}

	//region Check params
	$fieldCheckOptions = array();
	if(isset($_POST['TARGET_STATUS_ID']))
	{
		$fieldCheckOptions['STATUS_ID'] = $_POST['TARGET_STATUS_ID'];
	}
	//endregion

	//region ADDRESS
	if(Main\Loader::includeModule('location') && isset($_POST['ADDRESS']))
	{
		$addressJson = (string)$_POST['ADDRESS'];
		if ($addressJson !== '')
		{
			$locationAddress = Location\Entity\Address::fromJson(
				Crm\EntityAddress::prepareJsonValue($addressJson)
			);
			if ($locationAddress)
			{
				$fields['ADDRESS_LOC_ADDR'] = $locationAddress;
				unset($fields['ADDRESS']);
			}
		}
		elseif (!$isNew)
		{
			$fields['ADDRESS_DELETE'] = 'Y';
		}
	}
	//endregion

	//region CLIENT
	$clientData = null;
	if(isset($_POST['CLIENT_DATA']) && $_POST['CLIENT_DATA'] !== '')
	{
		try
		{
			$clientData = Main\Web\Json::decode($_POST['CLIENT_DATA']);
		}
		catch (Main\SystemException $e)
		{
		}
	}

	if(!is_array($clientData))
	{
		$clientData = array();
	}

	$createdEntities = [];
	$updateEntityInfos = [];
	$categoryParams = CCrmComponentHelper::getEntityClientFieldCategoryParams(CCrmOwnerType::Lead);
	$clientRecentCategory = ServiceLocator::getInstance()
		->get(ClientRecentCategoryResolver::class)
		->resolve(CCrmOwnerType::Lead)
	;

	$companyID = 0;
	$companyEntity = new \CCrmCompany(false);
	if(isset($clientData['COMPANY_DATA']) && is_array($clientData['COMPANY_DATA']))
	{
		$companyData = $clientData['COMPANY_DATA'];
		if(!empty($companyData))
		{
			$companyItem = $companyData[0];
			$companyID = isset($companyItem['id']) ? (int)$companyItem['id'] : 0;
			// unlikely situation but check in case of mismatch
			if (
				isset($companyItem['categoryId'])
				&& (int)$companyItem['categoryId'] !== $categoryParams[CCrmOwnerType::Company]['categoryId']
			)
			{
				__CrmLeadDetailsEndJsonResponse(['ERROR' => 'INVALID CLIENT COMPANY CATEGORY ID!']);
			}

			if($companyID <= 0)
			{
				$companyID = \Bitrix\Crm\Component\EntityDetails\BaseComponent::createEntity(
					\CCrmOwnerType::Company,
					$companyItem,
					array(
						'userPermissions' => $currentUserPermissions,
						'startWorkFlows' => true
					)
				);

				if($companyID > 0)
				{
					$createdEntities[\CCrmOwnerType::Company] = array($companyID);
				}
			}
			elseif(
				$companyItem['title']
				|| (isset($companyItem['multifields']) && is_array($companyItem['multifields']))
				|| (isset($companyItem['requisites']) && is_array($companyItem['requisites']))
			)
			{
				if(!isset($updateEntityInfos[CCrmOwnerType::Company]))
				{
					$updateEntityInfos[CCrmOwnerType::Company] = array();
				}
				$updateEntityInfos[CCrmOwnerType::Company][$companyID] = $companyItem;
			}
		}
		$fields['COMPANY_ID'] = $companyID;
		if($fields['COMPANY_ID'] > 0)
		{
			Crm\Controller\Entity::addLastRecentlyUsedItems(
				$clientRecentCategory,
				'company',
				[
					[
						'ENTITY_TYPE_ID' => CCrmOwnerType::Company,
						'ENTITY_ID' => $fields['COMPANY_ID'],
						'CATEGORY_ID' => $categoryParams[CCrmOwnerType::Company]['categoryId'],
					]
				]
			);
		}
	}

	$contactIDs = null;
	$bindContactIDs = null;
	$createdContactIDsByIndex = [];
	$contactEntity = new \CCrmContact(false);
	if(isset($clientData['CONTACT_DATA']) && is_array($clientData['CONTACT_DATA']))
	{
		$contactIDs = array();
		$contactData = $clientData['CONTACT_DATA'];
		foreach($contactData as $contactIndex => $contactItem)
		{
			if(!is_array($contactItem))
			{
				continue;
			}

			$contactID = isset($contactItem['id']) ? (int)$contactItem['id'] : 0;
			// unlikely situation but check in case of mismatch
			if (
				isset($contactItem['categoryId'])
				&& (int)$contactItem['categoryId'] !== $categoryParams[CCrmOwnerType::Contact]['categoryId']
			)
			{
				__CrmLeadDetailsEndJsonResponse(['ERROR' => 'INVALID CLIENT CONTACT CATEGORY ID!']);
			}

			if($contactID <= 0)
			{
				$contactID = \Bitrix\Crm\Component\EntityDetails\BaseComponent::createEntity(
					\CCrmOwnerType::Contact,
					$contactItem,
					array(
						'userPermissions' => $currentUserPermissions,
						'startWorkFlows' => true
					)
				);

				if($contactID > 0)
				{
					if(!is_array($bindContactIDs))
					{
						$bindContactIDs = array();
					}
					$bindContactIDs[] = $contactID;

					if(!isset($createdEntities[CCrmOwnerType::Contact]))
					{
						$createdEntities[CCrmOwnerType::Contact] = array();
					}
					$createdEntities[CCrmOwnerType::Contact][] = $contactID;
					$createdContactIDsByIndex[$contactIndex] = $contactID;
				}
			}
			elseif(
				$contactItem['title']
				|| (isset($contactItem['multifields']) && is_array($contactItem['multifields']))
				|| (isset($contactItem['requisites']) && is_array($contactItem['requisites']))
			)
			{
				if(!isset($updateEntityInfos[CCrmOwnerType::Contact]))
				{
					$updateEntityInfos[CCrmOwnerType::Contact] = array();
				}
				$updateEntityInfos[CCrmOwnerType::Contact][$contactID] = $contactItem;
			}

			if($contactID > 0)
			{
				$contactIDs[] = $contactID;
			}
		}

		if(!empty($contactIDs))
		{
			$contactIDs = array_unique($contactIDs);
		}

		$fields['CONTACT_IDS'] = $contactIDs;
		if(!empty($fields['CONTACT_IDS']))
		{
			$contactBindings = [];
			foreach($fields['CONTACT_IDS'] as $contactID)
			{
				$contactBindings[] = [
					'ENTITY_TYPE_ID' => CCrmOwnerType::Contact,
					'ENTITY_ID' => $contactID,
					'CATEGORY_ID' => $categoryParams[CCrmOwnerType::Contact]['categoryId'],
				];
			}
			Crm\Controller\Entity::addLastRecentlyUsedItems(
				$clientRecentCategory,
				'contact',
				$contactBindings
			);
		}
	}

	// the block in the mode of the window sends its explicit changes: the bindings it does not show are kept
	$contactChanges = ClientContacts\ContactChangeSet::tryFromClientData($clientData);
	if (
		$contactChanges !== null
		&& ClientContacts\ContactChangesResolver::isAccepted(CCrmOwnerType::Lead, $ID)
	)
	{
		unset($fields['CONTACT_IDS']);
		$fields['CONTACT_BINDINGS'] = (new ClientContacts\ContactChangesResolver())->resolve(
			new Crm\ItemIdentifier(CCrmOwnerType::Lead, $ID),
			$contactChanges->withCreated($createdContactIDsByIndex),
		);
	}
	//endregion

	//region PRODUCT ROWS
	$enableProductRows = false;
	$originalProductRows = !$isNew ? \CCrmLead::LoadProductRows($ID) : array();

	$productRows = array();
	$productRowSettings = array();
	if(isset($_POST['LEAD_PRODUCT_DATA'])
		&& !(isset($_POST['SKIP_PRODUCT_DATA']) && strcasecmp($_POST['SKIP_PRODUCT_DATA'], 'Y') === 0)
	)
	{
		try
		{
			$productRows = \Bitrix\Main\Web\Json::decode($_POST['LEAD_PRODUCT_DATA']);
		}
		catch (\Bitrix\Main\ArgumentException $e)
		{
			$productRows = [];
		}
		if(!is_array($productRows))
		{
			$productRows = array();
		}

		$enableProductRows = true;
		if(!$isNew
			&& !$isCopyMode
			&& \CCrmProductRow::AreEquals($productRows, $originalProductRows)
		)
		{
			$enableProductRows = false;
		}
	}

	if($enableProductRows)
	{
		$isManualOpportunity = array_key_exists('IS_MANUAL_OPPORTUNITY', $fields) ? $fields['IS_MANUAL_OPPORTUNITY'] : $previousFields['IS_MANUAL_OPPORTUNITY'];
		if(!empty($productRows))
		{
			if($isCopyMode)
			{
				for($index = 0, $qty = count($productRows); $index < $qty; $index++)
				{
					unset($productRows[$index]['ID']);
				}
			}

			$calculationParams = $fields;
			if(!isset($calculationParams['CURRENCY_ID']))
			{
				if(is_array($previousFields) && isset($previousFields['CURRENCY_ID']))
				{
					$calculationParams['CURRENCY_ID'] = $previousFields['CURRENCY_ID'];
				}
				elseif(isset($sourceFields['CURRENCY_ID']))
				{
					$calculationParams['CURRENCY_ID'] = $sourceFields['CURRENCY_ID'];
				}
				else
				{
					$calculationParams['CURRENCY_ID'] = CCrmCurrency::GetBaseCurrencyID();
				}
			}

			$totals = \CCrmProductRow::CalculateTotalInfo('L', 0, false, $calculationParams, $productRows);
			if ($isManualOpportunity !='Y')
			{
				$fields['OPPORTUNITY'] = isset($totals['OPPORTUNITY']) ? $totals['OPPORTUNITY'] : 0.0;
			}
			$fields['TAX_VALUE'] = isset($totals['TAX_VALUE']) ? $totals['TAX_VALUE'] : 0.0;
		}
		else
		{
			$fields['TAX_VALUE'] = 0.0;
			if(!isset($fields['OPPORTUNITY']) && ($isNew || !empty($originalProductRows)) && $isManualOpportunity !='Y')
			{
				$fields['OPPORTUNITY'] = 0.0;
			}
		}

		if(isset($_POST['LEAD_PRODUCT_DATA_SETTINGS']) && $_POST['LEAD_PRODUCT_DATA_SETTINGS'] !== '')
		{
			try
			{
				$settings = \Bitrix\Main\Web\Json::decode($_POST['LEAD_PRODUCT_DATA_SETTINGS']);
			}
			catch (\Bitrix\Main\ArgumentException $e)
			{
				$settings = [];
			}
			if(is_array($settings))
			{
				$productRowSettings['ENABLE_DISCOUNT'] = isset($settings['ENABLE_DISCOUNT'])
					? $settings['ENABLE_DISCOUNT'] === 'Y' : false;
				$productRowSettings['ENABLE_TAX'] = isset($settings['ENABLE_TAX'])
					? $settings['ENABLE_TAX'] === 'Y' : false;
			}
		}
	}

	//endregion

	$enableReload = false;
	$checkExceptions = null;
	$errorMessage = '';

	if(!empty($fields) || $enableProductRows || !empty($updateEntityInfos))
	{
		if(!empty($fields))
		{
			if($isCopyMode)
			{
				$copyRule = (new \Bitrix\Crm\V2\Internal\Service\SystemField\LegacySurfaceGuard())->copyRule(
					\Bitrix\Crm\V2\Public\EntityType::lead(),
					null,
					null,
					(int)$currentUserID,
				);
				$fields = $copyRule->withoutSubstitutes($fields);

				if(!isset($fields['ASSIGNED_BY_ID']))
				{
					$fields['ASSIGNED_BY_ID'] = $currentUserID;
				}

				\Bitrix\Crm\Entity\EntityEditor::prepareForCopy($fields, $userType);
				$formFields = $fields;
				$merger = new \Bitrix\Crm\Merger\LeadMerger($currentUserID, false);
				//Merge with disabling of multiple user fields (SKIP_MULTIPLE_USER_FIELDS = TRUE)
				//and keeping "No" of boolean user fields chosen in the copy form (PRESERVE_TARGET_BOOLEAN_FALSE = TRUE)
				$merger->mergeFields(
					$sourceFields,
					$fields,
					true,
					array(
						'SKIP_MULTIPLE_USER_FIELDS' => true,
						'PRESERVE_TARGET_BOOLEAN_FALSE' => true,
					)
				);
				$fields = $copyRule->applyTo($fields, $formFields, $sourceFields);
			}

			Tracking\UI\Details::appendEntityFieldValue($fields, $_POST);

			if ($enableProductRows)
			{
				$fields[\Bitrix\Crm\Item::FIELD_NAME_PRODUCTS] = $productRows;
			}

			$entity = new \CCrmLead(!CCrmPerms::IsAdmin());
			$eventId = $_POST['EVENT_ID'] ?? null;

			if($isNew)
			{
				/*
				if(!isset($fields['TITLE']) || $fields['TITLE'] === '')
				{
					if((isset($fields['NAME']) && $fields['NAME'] !== '')
						|| (isset($fields['LAST_NAME']) && $fields['LAST_NAME'] !== ''))
					{
						$fields['TITLE'] = CCrmLead::PrepareFormattedName(
							array(
								'HONORIFIC' => isset($fields['HONORIFIC']) ? $fields['HONORIFIC'] : '',
								'NAME' => isset($fields['NAME']) ? $fields['NAME'] : '',
								'SECOND_NAME' => isset($fields['SECOND_NAME']) ? $fields['SECOND_NAME'] : '',
								'LAST_NAME' => isset($fields['LAST_NAME']) ? $fields['LAST_NAME'] : ''
							)
						);
					}
				}
				*/

				if(!isset($fields['SOURCE_ID']))
				{
					$fields['SOURCE_ID'] = \CCrmStatus::GetFirstStatusID('SOURCE');
				}

				if(!isset($fields['OPENED']))
				{
					$fields['OPENED'] = \Bitrix\Crm\Settings\LeadSettings::getCurrent()->getOpenedFlag() ? 'Y' : 'N';
				}

				if(!isset($fields['CURRENCY_ID']))
				{
					$fields['CURRENCY_ID'] = CCrmCurrency::GetBaseCurrencyID();
				}

				$fields['EXCH_RATE'] = CCrmCurrency::GetExchangeRate($fields['CURRENCY_ID']);

				$options = [
					'REGISTER_SONET_EVENT' => true,
					'FIELD_CHECK_OPTIONS' => $fieldCheckOptions,
					'ITEM_OPTIONS' => [
						'VIEW_MODE' => $viewMode,
						'STATUS_ID' => $fields['STATUS_ID'],
					],
					'ANALYTICS' => $analytics,
					'eventId' => $eventId,
				];
				$originViewMode = is_string($viewMode)
					? $viewMode
					: \Bitrix\Crm\Kanban\ViewMode::MODE_STAGES
				;
				if (KanbanCreateOrigin::verifyForSave(
					$_POST['KANBAN_CREATE_ORIGIN'] ?? null,
					$currentUserID,
					\CCrmOwnerType::Lead,
					0,
					KanbanCreateOrigin::resolveColumnForSave(
						$originViewMode,
						(string)($fields['STATUS_ID'] ?? ''),
						$params,
					),
					$isNew,
					$isCopyMode,
					!empty($params['CONVERSION_SOURCE']) || !empty($_POST['CONVERSION_SOURCE']),
					$originViewMode,
				))
				{
					$options['ITEM_OPTIONS']['KANBAN_CREATE_ORIGIN'] = true;
				}

				if(!$enableRequiredUserFieldCheck)
				{
					$options['DISABLE_REQUIRED_USER_FIELD_CHECK'] = true;
				}

				$ID = $entity->Add($fields, true, $options ?? []);
				if($ID <= 0)
				{
					$checkExceptions = $entity->GetCheckExceptions();
					$errorMessage = $entity->LAST_ERROR;
				}
			}
			else
			{
				if(isset($fields['OPPORTUNITY']) || isset($fields['CURRENCY_ID']))
				{
					if(!isset($fields['OPPORTUNITY']))
					{
						if(is_array($previousFields) && isset($previousFields['OPPORTUNITY']))
						{
							$fields['OPPORTUNITY'] = $previousFields['OPPORTUNITY'];
						}
						elseif(isset($sourceFields['OPPORTUNITY']))
						{
							$fields['OPPORTUNITY'] = $sourceFields['OPPORTUNITY'];
						}
					}

					if(!isset($fields['CURRENCY_ID']))
					{
						if(is_array($previousFields) && isset($previousFields['CURRENCY_ID']))
						{
							$fields['CURRENCY_ID'] = $previousFields['CURRENCY_ID'];
						}
						elseif(isset($sourceFields['CURRENCY_ID']))
						{
							$fields['CURRENCY_ID'] = $sourceFields['CURRENCY_ID'];
						}
						else
						{
							$fields['CURRENCY_ID'] = CCrmCurrency::GetBaseCurrencyID();
						}
					}

					$fields['EXCH_RATE'] = CCrmCurrency::GetExchangeRate($fields['CURRENCY_ID']);
				}

				$notChangeStatus = ($_POST['NOT_CHANGE_STATUS'] ?? 'N');
				if ($notChangeStatus === 'Y' && CCrmLead::IsStatusFinished($fields['STATUS_ID']))
				{
					unset($fields['STATUS_ID']);
				}

				$options = [
					'REGISTER_SONET_EVENT' => true,
					'FIELD_CHECK_OPTIONS' => $fieldCheckOptions,
					'eventId' => $eventId,
				];
				if(!$enableRequiredUserFieldCheck)
				{
					$options['DISABLE_REQUIRED_USER_FIELD_CHECK'] = true;
				}
				if(!$entity->Update($ID, $fields, true, true, $options))
				{
					$checkExceptions = $entity->GetCheckExceptions();
					$errorMessage = $entity->LAST_ERROR;
				}

				//HACK: Handling of Customer type change
				if(isset($fields['IS_RETURN_CUSTOMER']))
				{
					$enableReload = true;
				}
			}
		}

		if(!empty($checkExceptions) || $errorMessage)
		{
			//Deletion early created entities
			foreach($createdEntities as $entityTypeID => $entityIDs)
			{
				foreach($entityIDs as $entityID)
				{
					\Bitrix\Crm\Component\EntityDetails\BaseComponent::deleteEntity($entityTypeID, $entityID);
				}
			}

			$responseData = array();
			if(!empty($checkExceptions))
			{
				$checkErrors = array();
				foreach($checkExceptions as $exception)
				{
					if($exception instanceof \CAdminException)
					{
						foreach($exception->GetMessages() as $message)
						{
							$checkErrors[$message['id']] = $message['text'];
						}
					}
				}
				$responseData['CHECK_ERRORS'] = $checkErrors;
			}

			if($errorMessage !== '')
			{
				$responseData['ERROR'] = $errorMessage;
			}
			__CrmLeadDetailsEndJsonResponse($responseData);
		}

		if(!empty($productRowSettings))
		{
			if(!$isNew)
			{
				$productRowSettings = array_merge(
					\CCrmProductRow::LoadSettings('L', $ID),
					$productRowSettings
				);
			}
			\CCrmProductRow::SaveSettings('L', $ID, $productRowSettings);
		}

		$runActualFields = $fields;
		$runPreviousFields = $previousFields;
		if (!$isNew && is_array($runPreviousFields))
		{
			// The source before the write and the one the write sets: the triggers compare them as a changed field.
			Tracking\UI\Details::appendSourceComparison(
				\CCrmOwnerType::Lead,
				(int)$ID,
				$_POST,
				$runActualFields,
				$runPreviousFields
			);
		}

		Tracking\UI\Details::saveEntityData(
			\CCrmOwnerType::Lead,
			$ID,
			$_POST,
			$isNew
		);

		$editorSettings = new \Bitrix\Crm\Settings\EntityEditSettings(
			isset($_POST['EDITOR_CONFIG_ID']) ? $_POST['EDITOR_CONFIG_ID'] : 'lead_details'
		);
		if($editorSettings->isClientCompanyEnabled() &&
			$editorSettings->isClientContactEnabled() &&
			$companyID > 0 &&
			is_array($bindContactIDs) &&
			!empty($bindContactIDs)
		)
		{
			\Bitrix\Crm\Binding\ContactCompanyTable::bindContactIDs($companyID, $bindContactIDs);
		}

		if(!empty($updateEntityInfos))
		{
			foreach($updateEntityInfos as $entityTypeID => $entityInfos)
			{
				foreach($entityInfos as $entityID => $entityInfo)
				{
					\Bitrix\Crm\Component\EntityDetails\BaseComponent::updateEntity(
						$entityTypeID,
						$entityID,
						$entityInfo,
						array(
							'userPermissions' => $currentUserPermissions,
							'startWorkFlows' => true
						)
					);
				}
			}
		}

		$starter = new Crm\Integration\BizProc\Starter\CrmStarter(
			new Crm\Integration\BizProc\Starter\Dto\DocumentDto(
				\CCrmOwnerType::Lead,
				(int)$ID
			)
		);
		$bpParameters = $_POST['bizproc_parameters'] ?? null;
		$starterData = new Crm\Integration\BizProc\Starter\Dto\RunDataDto(
			actualFields: $runActualFields,
			previousFields: $runPreviousFields,
			userId: \Bitrix\Crm\Service\Container::getInstance()->getContext()->getUserId(),
			parameters: is_array($bpParameters) || is_string($bpParameters) ? $bpParameters : null,
			isManual: true,
		);
		if ($isNew)
		{
			$starter->runOnDocumentAdd($starterData);
		}
		elseif (is_array($previousFields))
		{
			$starter->runOnDocumentUpdate($starterData);
		}
	}

	CBitrixComponent::includeComponentClass('bitrix:crm.lead.details');
	$component = new CCrmLeadDetailsComponent();
	$component->initializeParams($params);
	$component->setEntityID($ID);
	$component->initializeData();

	$result = $component->getEntityEditorData();

	if($isNew)
	{
		$result['EVENT_PARAMS'] = array(
			'entityInfo' => \CCrmEntitySelectorHelper::PrepareEntityInfo(
				CCrmOwnerType::LeadName,
				$ID,
				array(
					'ENTITY_EDITOR_FORMAT' => true,
					'NAME_TEMPLATE' =>
						isset($params['NAME_TEMPLATE'])
							? $params['NAME_TEMPLATE']
							: \Bitrix\Crm\Format\PersonNameFormatter::getFormat()
				)
			)
		);
	}

	if($isNew || $enableReload)
	{
		$result['REDIRECT_URL'] = \CCrmOwnerType::GetDetailsUrl(
			\CCrmOwnerType::Lead,
			$ID,
			false,
			array('ENABLE_SLIDER' => true)
		);
	}

	__CrmLeadDetailsEndJsonResponse($result);
}
elseif($action === 'LOAD')
{
	$ID = isset($_POST['ACTION_ENTITY_ID']) ? max((int)$_POST['ACTION_ENTITY_ID'], 0) : 0;
	$params = isset($_POST['PARAMS']) && is_array($_POST['PARAMS']) ? $_POST['PARAMS'] : [];

	if ($ID <=0)
	{
		__CrmLeadDetailsEndJsonResponse(['ERROR'=>'ENTITY ID IS NOT FOUND!']);
	}
	if (!\CCrmLead::CheckReadPermission($ID, $currentUserPermissions))
	{
		__CrmLeadDetailsEndJsonResponse(['ERROR'=> \Bitrix\Main\Localization\Loc::getMessage('CRM_COMMON_ERROR_ACCESS_DENIED')]);
	}

	CBitrixComponent::includeComponentClass('bitrix:crm.lead.details');
	$component = new CCrmLeadDetailsComponent();
	$component->initializeParams($params);
	$component->setEntityID($ID);
	$component->initializeData();

	$result = $component->getEntityEditorData();

	__CrmLeadDetailsEndJsonResponse($result);
}
elseif($action === 'DELETE')
{
	$ID = isset($_POST['ACTION_ENTITY_ID']) ? max((int)$_POST['ACTION_ENTITY_ID'], 0) : 0;
	if($ID <= 0)
	{
		__CrmLeadDetailsEndJsonResponse(array('ERROR' => GetMessage('CRM_LEAD_NOT_FOUND')));
	}

	if(!\CCrmLead::CheckDeletePermission($ID, $currentUserPermissions))
	{
		__CrmLeadDetailsEndJsonResponse(['ERROR'=> \Bitrix\Main\Localization\Loc::getMessage('CRM_COMMON_ERROR_ACCESS_DENIED')]);
	}

	$bizProc = new CCrmBizProc('LEAD');
	if (!$bizProc->Delete($ID))
	{
		__CrmLeadDetailsEndJsonResponse(array('ERROR' => $bizProc->LAST_ERROR));
	}

	$entity = new \CCrmLead(false);
	if (!$entity->Delete($ID, [
		'PROCESS_BIZPROC' => false,
		'ANALYTICS' => [
			'c_section' => Crm\Integration\Analytics\Dictionary::SECTION_LEAD,
			'c_sub_section' => Crm\Integration\Analytics\Dictionary::SUB_SECTION_DETAILS,
		],
	]))
	{
		/** @var CApplicationException $ex */
		$ex = $APPLICATION->GetException();
		__CrmLeadDetailsEndJsonResponse(
			array(
				'ERROR' => ($ex instanceof CApplicationException) ? $ex->GetString() : GetMessage('CRM_LEAD_DELETION_ERROR')
			)
		);
	}
	__CrmLeadDetailsEndJsonResponse(array('ENTITY_ID' => $ID));
}
elseif($action === 'EXCLUDE')
{
	$ID = isset($_POST['ACTION_ENTITY_ID']) ? max((int)$_POST['ACTION_ENTITY_ID'], 0) : 0;
	if($ID <= 0)
	{
		__CrmLeadDetailsEndJsonResponse(array('ERROR' => GetMessage('CRM_LEAD_NOT_FOUND')));
	}

	if(!(\Bitrix\Crm\Exclusion\Access::current()->canWrite()))
	{
		__CrmLeadDetailsEndJsonResponse(['ERROR'=> \Bitrix\Main\Localization\Loc::getMessage('CRM_COMMON_ERROR_ACCESS_DENIED')]);
	}

	if (!Container::getInstance()->getUserPermissions()->item()->canRead(CCrmOwnerType::Lead, $ID))
	{
		__CrmLeadDetailsEndJsonResponse(['ERROR'=> \Bitrix\Main\Localization\Loc::getMessage('CRM_COMMON_ERROR_ACCESS_DENIED')]);
	}

	\Bitrix\Crm\Exclusion\Store::addFromEntity(CCrmOwnerType::Lead, $ID);

	if(\CCrmLead::CheckDeletePermission($ID, $currentUserPermissions))
	{
		$bizProc = new CCrmBizProc('LEAD');
		if (!$bizProc->Delete($ID))
		{
			__CrmLeadDetailsEndJsonResponse(array('ERROR' => $bizProc->LAST_ERROR));
		}

		$entity = new \CCrmLead(false);
		if (!$entity->Delete($ID, array('PROCESS_BIZPROC' => false)))
		{
			/** @var CApplicationException $ex */
			$ex = $APPLICATION->GetException();
			__CrmLeadDetailsEndJsonResponse(
				array(
					'ERROR' => ($ex instanceof CApplicationException) ? $ex->GetString() : GetMessage('CRM_TYPE_ITEM_PERMISSIONS_UPDATE_DENIED')
				)
			);
		}
	}
	__CrmLeadDetailsEndJsonResponse(array('ENTITY_ID' => $ID));
}
elseif($action === 'PREPARE_EDITOR_HTML')
{
	$ID = isset($_POST['ACTION_ENTITY_ID']) ? max((int)$_POST['ACTION_ENTITY_ID'], 0) : 0;
	$guid = isset($_POST['GUID']) ? $_POST['GUID'] : "lead_{$ID}_custom_editor";
	$configID = isset($_POST['CONFIG_ID']) ? $_POST['CONFIG_ID'] : '';
	$forceDefaultConfig = !isset($_POST['FORCE_DEFAULT_CONFIG']) || mb_strtoupper($_POST['FORCE_DEFAULT_CONFIG']) === 'Y';
	$params = isset($_POST['PARAMS']) && is_array($_POST['PARAMS']) ? $_POST['PARAMS'] : array();
	$context = isset($_POST['CONTEXT']) && is_array($_POST['CONTEXT']) ? $_POST['CONTEXT'] : array();
	$fieldNames = isset($_POST['FIELDS']) && is_array($_POST['FIELDS']) ? $_POST['FIELDS'] : array();
	$title = isset($_POST['TITLE']) ? $_POST['TITLE'] : '';

	if (!\CCrmLead::CheckReadPermission($ID))
	{
		__CrmLeadDetailsEndJsonResponse(['ERROR' => 'Access denied.']);
	}
	if($ID > 0 && !\CCrmLead::Exists($ID))
	{
		__CrmLeadDetailsEndJsonResponse(['ERROR' => Main\Localization\Loc::getMessage('CRM_LEAD_NOT_FOUND')]);
	}

	$enableConfigScopeToggle = !isset($_POST['ENABLE_CONFIG_SCOPE_TOGGLE'])
		|| mb_strtoupper($_POST['ENABLE_CONFIG_SCOPE_TOGGLE']) === 'Y';
	$enableConfigurationUpdate = !isset($_POST['ENABLE_CONFIGURATION_UPDATE'])
		|| mb_strtoupper($_POST['ENABLE_CONFIGURATION_UPDATE']) === 'Y';
	$enableFieldsContextMenu = !isset($_POST['ENABLE_FIELDS_CONTEXT_MENU'])
		|| mb_strtoupper($_POST['ENABLE_FIELDS_CONTEXT_MENU']) === 'Y';
	$isEmbedded = isset($_POST['IS_EMBEDDED']) && mb_strtoupper($_POST['IS_EMBEDDED']) === 'Y';
	$enableRequiredUserFieldCheck = !isset($_POST['ENABLE_REQUIRED_USER_FIELD_CHECK'])
		|| mb_strtoupper($_POST['ENABLE_REQUIRED_USER_FIELD_CHECK']) === 'Y';
	$enableSearchHistory = !isset($_POST['ENABLE_SEARCH_HISTORY'])
		|| mb_strtoupper($_POST['ENABLE_SEARCH_HISTORY']) === 'Y';
	$enableCommunicationControls = !isset($_POST['ENABLE_COMMUNICATION_CONTROLS'])
		|| mb_strtoupper($_POST['ENABLE_COMMUNICATION_CONTROLS']) === 'Y';

	$enableAvailableFieldsInjection = isset($_POST['ENABLE_AVAILABLE_FIELDS_INJECTION'])
		&& mb_strtoupper($_POST['ENABLE_AVAILABLE_FIELDS_INJECTION']) === 'Y';
	$enableExternalLayoutResolvers = isset($_POST['ENABLE_EXTERNAL_LAYOUT_RESOLVERS'])
		&& mb_strtoupper($_POST['ENABLE_EXTERNAL_LAYOUT_RESOLVERS']) === 'Y';

	$enableConfigVariability = !isset($_POST['ENABLE_CONFIG_VARIABILITY'])
		|| mb_strtoupper($_POST['ENABLE_CONFIG_VARIABILITY']) === 'Y';

	$isReadOnly = isset($_POST['READ_ONLY']) && mb_strtoupper($_POST['READ_ONLY']) === 'Y';
	$showEmptyFields = isset($_POST['SHOW_EMPTY_FIELDS']) && mb_strtoupper($_POST['SHOW_EMPTY_FIELDS']) === 'Y';
	$initialMode = isset($_POST['INITIAL_MODE']) ? $_POST['INITIAL_MODE'] : '';

	CBitrixComponent::includeComponentClass('bitrix:crm.lead.details');
	$component = new CCrmLeadDetailsComponent();

	if(!isset($params['NAME_TEMPLATE']))
	{
		$params['NAME_TEMPLATE'] = CSite::GetNameFormat(false);
	}
	$component->initializeParams($params);
	$component->enableConfigVariability($enableConfigVariability);
	$component->enableSearchHistory($enableSearchHistory);

	$component->setEntityID($ID);
	$component->initializeData();
	$entityControllers = $component->prepareEntityControllers();
	$hostColumnId = $_POST['HOST_COLUMN_FOR_QUICK_EDITOR_ID'] ?? null;
	$originViewMode = $context['PARAMS']['VIEW_MODE'] ?? \Bitrix\Crm\Kanban\ViewMode::MODE_STAGES;
	if (
		$ID === 0
		&& $isEmbedded
		&& empty($params['LEAD_ID'])
		&& empty($params['CONVERSION_SOURCE'])
		&& is_string($hostColumnId)
		&& $hostColumnId !== ''
		&& ($context['STATUS_ID'] ?? null) === $hostColumnId
		&& is_string($originViewMode)
		&& KanbanCreateOrigin::isValidColumn(\CCrmOwnerType::Lead, 0, $hostColumnId, $originViewMode)
	)
	{
		$origin = KanbanCreateOrigin::issue($currentUserID, \CCrmOwnerType::Lead, 0, $hostColumnId, $originViewMode);
		if ($origin !== null)
		{
			$context['PARAMS']['VIEW_MODE'] = $originViewMode;
			$context['PARAMS']['KANBAN_CREATE_COLUMN_ID'] = $hostColumnId;
			$entityControllers = KanbanCreateOrigin::appendLegacyEditorController(
				$entityControllers,
				is_array($_POST['POST_FORM_ANALYTICS_DATA']['data'] ?? null)
					? $_POST['POST_FORM_ANALYTICS_DATA']['data']
					: [],
				$origin,
			);
		}
	}

	$context['SKIP_PRODUCT_DATA'] = 'Y';
	if(!isset($context['PARAMS']))
	{
		$context['PARAMS'] = array();
	}
	$context['PARAMS'] = array_merge($params, $context['PARAMS']);

	if(empty($fieldNames))
	{
		$component->prepareFieldInfos();
		$entityConfig = $component->prepareConfiguration();
	}
	else
	{
		$fieldMap = array_fill_keys($fieldNames, true);
		$fieldInfos = $component->prepareFieldInfos();
		$entityConfigElements = array();
		foreach ($fieldInfos as $fieldInfo)
		{
			if(isset($fieldMap[$fieldInfo['name']]))
			{
				$entityConfigElements[] = array('name' => $fieldInfo['name']);
			}
		}

		$sectionConfig = array(
			'name' => 'main',
			'type' => 'section',
			'elements' => $entityConfigElements,
			'data' => array('isChangeable' => true, 'isRemovable' => false),
		);

		if($title !== '')
		{
			$sectionConfig['title'] = $title;
		}
		else
		{
			$sectionConfig['data']['enableTitle'] = false;
		}

		$entityConfig = array($sectionConfig);
	}

	$scope = isset($_POST['SCOPE']) && is_string($_POST['SCOPE'])
		? mb_strtoupper($_POST['SCOPE'])
		: \Bitrix\Crm\Entity\EntityEditorConfigScope::UNDEFINED;
	if(!\Bitrix\Crm\Entity\EntityEditorConfigScope::isDefined($scope))
	{
		$scope = \Bitrix\Crm\Entity\EntityEditorConfigScope::UNDEFINED;
	}

	$scopePrefix = '';
	if(isset($_POST['FORCE_DEFAULT_SCOPE']) && mb_strtoupper($_POST['FORCE_DEFAULT_SCOPE']) === 'Y')
	{
		$scopePrefix = $component->getDefaultConfigID();
	}

	$optionPrefix = '';
	if(isset($_POST['FORCE_DEFAULT_OPTIONS']) && mb_strtoupper($_POST['FORCE_DEFAULT_OPTIONS']) === 'Y')
	{
		$optionPrefix = $component->getDefaultConfigID();
	}
	$component->initializeData();

	$GLOBALS['APPLICATION']->RestartBuffer();
	Header('Content-Type: text/html; charset='.LANG_CHARSET);
	$APPLICATION->ShowAjaxHead();
	$APPLICATION->IncludeComponent(
		'bitrix:crm.entity.editor',
		'',
		array(
			'GUID' => $guid,
			'CONFIG_ID' => $configID !== '' ? $configID : $component->getDefaultConfigID(),
			'SCOPE' => $scope,
			'SCOPE_PREFIX' => $scopePrefix,
			'OPTION_PREFIX' => $optionPrefix,
			'FORCE_DEFAULT_CONFIG' => $forceDefaultConfig,
			'ENTITY_CONFIG' => $entityConfig,
			'ENTITY_FIELDS' => $component->prepareFieldInfos(),
			'ENTITY_DATA' => $component->prepareEntityData(),
			'ENABLE_CONFIG_SCOPE_TOGGLE' => $enableConfigScopeToggle,
			'ENABLE_CONFIGURATION_UPDATE' => $enableConfigurationUpdate,
			'ENABLE_REQUIRED_FIELDS_INJECTION' => false,
			'ENABLE_AVAILABLE_FIELDS_INJECTION' => $enableAvailableFieldsInjection,
			'ENABLE_EXTERNAL_LAYOUT_RESOLVERS' => $enableExternalLayoutResolvers,
			'ENABLE_COMMUNICATION_CONTROLS' => $enableCommunicationControls,
			'ENABLE_SECTION_EDIT' => false,
			'ENABLE_SECTION_CREATION' => false,
			'ENABLE_USER_FIELD_CREATION' => false,
			'ENABLE_MODE_TOGGLE' => false,
			'ENABLE_VISIBILITY_POLICY' => false,
			'ENABLE_TOOL_PANEL' => false,
			'ENABLE_BOTTOM_PANEL' => false,
			'ENABLE_PAGE_TITLE_CONTROLS' => false,
			'ENABLE_FIELDS_CONTEXT_MENU' => $enableFieldsContextMenu,
			'ENABLE_REQUIRED_USER_FIELD_CHECK' => $enableRequiredUserFieldCheck,
			'USER_FIELD_ENTITY_ID' => \CCrmLead::GetUserFieldEntityID(),
			'SERVICE_URL' => '/bitrix/components/bitrix/crm.lead.details/ajax.php?'.bitrix_sessid_get(),
			'CONTEXT_ID' => \CCrmOwnerType::LeadName.'_'.$ID,
			'ENTITY_TYPE_ID' => \CCrmOwnerType::Lead,
			'ENTITY_ID' => $ID,
			'READ_ONLY' => $isReadOnly,
			'INITIAL_MODE' => $initialMode !== '' ? $initialMode : 'edit',
			'SHOW_EMPTY_FIELDS' => $showEmptyFields,
			'IS_EMBEDDED' =>$isEmbedded,
			'CONTEXT' => $context,
			'MODULE_ID' => 'crm',
			'ENTITY_CONTROLLERS' => $entityControllers,
			'COMPONENT_AJAX_DATA' => [
				'POST_FORM_ANALYTICS' => $_POST['POST_FORM_ANALYTICS_DATA']['data'] ?? [],
			],
			'ANALYTICS_CONFIG' => isset($_POST['ANALYTICS_CONFIG']) && is_array($_POST['ANALYTICS_CONFIG']) ? $_POST['ANALYTICS_CONFIG'] : null,
			'HOST_COLUMN_FOR_QUICK_EDITOR_ID' => $_POST['HOST_COLUMN_FOR_QUICK_EDITOR_ID'] ?? null,
		)
	);

	if(!defined('PUBLIC_AJAX_MODE'))
	{
		define('PUBLIC_AJAX_MODE', true);
	}
	require_once($_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/main/include/epilog_after.php');
	die();
}
elseif ($action === 'DETACH_OPEN_LINE')
{
	$entityId = (int)($_POST['ACTION_ENTITY_ID'] ?? 0);

	if ($entityId <= 0)
	{
		__CrmLeadDetailsEndJsonResponse(['ERROR' => GetMessage('CRM_LEAD_NOT_FOUND')]);
	}

	$factory = \Bitrix\Crm\Service\Container::getInstance()->getFactory(CCrmOwnerType::Lead);
	$item = $factory->getItem($entityId, [\Bitrix\Crm\Item::FIELD_NAME_FM]);

	if (!$item)
	{
		__CrmCompanyDetailsEndJsonResonse(['ERROR' => GetMessage('CRM_LEAD_NOT_FOUND')]);
	}

	$multiField = $item->getFm();
	foreach ($multiField as $field)
	{
		if (
			$field->getTypeId() === \Bitrix\Crm\Multifield\Type\Link::ID
			&& $field->getValueType() === \Bitrix\Crm\Multifield\Type\Link::VALUE_TYPE_USER
			&& $field->getId()
		)
		{
			$multiField->removeById($field->getId());
		}
	}

	$item->setFm($multiField);

	$updateOperation = $factory
		->getUpdateOperation($item)
		->disableAllChecks()
		->disableAutomation()
		->disableBizProc()
		->enableCheckAccess();
	$result = $updateOperation->launch();

	__CrmLeadDetailsEndJsonResponse([
		'IS_SUCCESS' => $result->isSuccess(),
		'ERROR' => implode(', ', $result->getErrorMessages())
	]);
}
