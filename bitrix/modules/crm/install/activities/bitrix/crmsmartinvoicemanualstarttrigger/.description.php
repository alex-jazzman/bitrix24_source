<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Bizproc\FieldType;
use Bitrix\Crm\Integration\BizProc\Trigger\TestRunDocument;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

if (!Loader::includeModule('crm'))
{
	return;
}

$documentType = \CCrmBizProcHelper::ResolveDocumentType(\CCrmOwnerType::SmartInvoice);

$arActivityDescription =
	(new ActivityDescription(
		Loc::getMessage('CRM_SMART_INVOICE_MANUAL_START_TRIGGER_NAME_MSG_V1') ?? '',
		Loc::getMessage('CRM_SMART_INVOICE_MANUAL_START_TRIGGER_DESCRIPTION_1') ?? '',
		[ActivityType::TRIGGER->value],
	))
		->setClass('CrmSmartInvoiceManualStartTrigger')
		->setGroups([
			ActivityGroup::STARTER->value,
			ActivityGroup::SALES_CRM->value,
			ActivityGroup::PAYMENT->value,
		])
		->setColorIndex(ActivityColorIndex::ORANGE->value)
		->setIcon(Outline::INVOICE->name)
		->setReturn([
			'ReturnDocument' => [
				'Name' => \CBPRuntime::getRuntime()->getDocumentService()->getDocumentTypeName($documentType),
				'Type' => FieldType::DOCUMENT,
				'Default' => $documentType,
			],
			'Initiator' => [
				'Name' => Loc::getMessage('CRM_SMART_INVOICE_MANUAL_START_TRIGGER_RETURN_INITIATOR') ?? '',
				'Type' => FieldType::USER,
				'Default' => null,
			],
			'EventDateTime' => [
				'Name' => Loc::getMessage('CRM_SMART_INVOICE_MANUAL_START_TRIGGER_RETURN_EVENT_DATE_TIME') ?? '',
				'Type' => FieldType::DATETIME,
				'Default' => null,
			],
		])
		->setAdditionalResult(['Return'])
		->set('TEST_RUN_DOCUMENT', TestRunDocument::getDeclaration(\CCrmOwnerType::SmartInvoice))
		->toArray()
;
