<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

if (!class_exists(\Bitrix\Bizproc\Activity\Dto\Complex\Settings::class))
{
	return;
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Dto\Complex\BlockAvailability;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityNodeType;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Main\Localization\Loc;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

// older bizproc versions have no $relationAction in Settings constructor
$relationActionArgs = [];
if (property_exists(Bitrix\Bizproc\Activity\Dto\Complex\Settings::class, 'relationAction'))
{
	$relationActionArgs['relationAction'] = new Bitrix\Bizproc\Activity\Dto\Complex\NodeAction(
		activityCode: 'crmgetconversiondataactivity',
	);
}

// Filter is offered because the node publishes FilterReturnPropertiesMap; relations is declared
// because the node has a relationAction and stays subject to the complexNodeConnections
// runtime gate. Everything else stays on the default.
// Older bizproc versions have no BlockAvailability::legacyDefault().
$availableBlocksArgs = [];
if (method_exists(BlockAvailability::class, 'legacyDefault'))
{
	$availableBlocksArgs['availableBlocks'] = BlockAvailability::legacyDefault(filter: true, relations: true);
}

$arActivityDescription = (new ActivityDescription(
	name: Loc::GetMessage('CRM_COMPLEX_ACTIVITY_DEAL_NAME') ?? '',
	description: Loc::GetMessage('CRM_COMPLEX_ACTIVITY_DEAL_DESCRIPTION_1') ?? '',
	type: [
		ActivityType::NODE->value,
	],
))
	->setCategory([
		'ID' => 'crm',
		'OWN_ID' => 'crm',
		'OWN_NAME' => 'CRM',
	])
	->setClass('CrmDealComplexActivity')
	->setNodeType(ActivityNodeType::COMPLEX->value)
	->setExcluded(
		(bool)\Bitrix\Main\Config\Option::get('bizproc', 'complex_activity_excluded', 1), // temporary, remove when ready
	)
	->setIcon(Outline::HANDSHAKE->name)
	->setColorIndex(ActivityColorIndex::BLUE->value)
	->setGroups([
		ActivityGroup::SALES_CRM->value,
	])
	->setComplexActivitySettings(
		new Bitrix\Bizproc\Activity\Dto\Complex\Settings(
			...$relationActionArgs,
			...$availableBlocksArgs,
			actionDictionary: new Bitrix\Bizproc\Activity\Dto\Complex\NodeActionDictionary(
				new Bitrix\Bizproc\Activity\Dto\Complex\NodeAction(
					activityCode: 'createcrmdealdocumentactivity',
					customName: Loc::getMessage('CRM_COMPLEX_ACTIVITY_DEAL_DESCRIPTION_NODE_ACTION_CREATE_DEAL'),
					sort: 100,
				),
				new Bitrix\Bizproc\Activity\Dto\Complex\NodeAction(
					activityCode: 'crmcreatetodoactivity',
					sort: 125,
				),
				new Bitrix\Bizproc\Activity\Dto\Complex\NodeAction(
					activityCode: 'setfieldactivity',
					customName: Loc::getMessage('CRM_COMPLEX_ACTIVITY_DEAL_DESCRIPTION_NODE_ACTION_CHANGE_DEAL'),
					sort: 200,
				),
				new Bitrix\Bizproc\Activity\Dto\Complex\NodeAction(
					activityCode: 'crmchangeresponsibleactivity',
					sort: 300,
				),
				new Bitrix\Bizproc\Activity\Dto\Complex\NodeAction(
					activityCode: 'crmsetobserverfield',
					sort: 350,
				),
				new Bitrix\Bizproc\Activity\Dto\Complex\NodeAction(
					activityCode: 'crmchangestatusactivity',
					customName: Loc::getMessage('CRM_COMPLEX_ACTIVITY_DEAL_DESCRIPTION_NODE_ACTION_CHANGE_STATUS'),
					sort: 400,
				),
				new Bitrix\Bizproc\Activity\Dto\Complex\NodeAction(
					activityCode: 'crmchangedealcategoryactivity',
					customName: Loc::getMessage('CRM_COMPLEX_ACTIVITY_DEAL_DESCRIPTION_NODE_ACTION_CHANGE_CATEGORY'),
					sort: 500,
				),
				new Bitrix\Bizproc\Activity\Dto\Complex\NodeAction(
					activityCode: 'crmsetcontactfield',
					customName: Loc::getMessage('CRM_COMPLEX_ACTIVITY_DEAL_DESCRIPTION_NODE_ACTION_CHANGE_CONTACT'),
					sort: 600,
				),
				new Bitrix\Bizproc\Activity\Dto\Complex\NodeAction(
					activityCode: 'crmsetcompanyfield',
					customName: Loc::getMessage('CRM_COMPLEX_ACTIVITY_DEAL_DESCRIPTION_NODE_ACTION_CHANGE_COMPANY'),
					sort: 700,
				),
				new Bitrix\Bizproc\Activity\Dto\Complex\NodeAction(
					activityCode: 'crmchangerequisiteactivity',
					sort: 800,
				),
				new Bitrix\Bizproc\Activity\Dto\Complex\NodeAction(
					activityCode: 'crmcreaterequisiteactivity',
					sort: 850,
				),
				new Bitrix\Bizproc\Activity\Dto\Complex\NodeAction(
					activityCode: 'crmcopydealactivity',
					sort: 900,
				),
				new Bitrix\Bizproc\Activity\Dto\Complex\NodeAction(
					activityCode: 'crmconvertdocumentactivity',
					sort: 1000,
				),
				new Bitrix\Bizproc\Activity\Dto\Complex\NodeAction(
					activityCode: 'crmgenerateentitydocumentactivity',
					sort: 1050,
				),
				new Bitrix\Bizproc\Activity\Dto\Complex\NodeAction(
					activityCode: 'crmtimelinecommentadd',
					customName: Loc::getMessage('CRM_COMPLEX_ACTIVITY_DEAL_DESCRIPTION_NODE_ACTION_ADD_COMMENT'),
					sort: 1051,
				),
				new Bitrix\Bizproc\Activity\Dto\Complex\NodeAction(
					activityCode: 'crmaddproductrow',
					sort: 1100,
				),
				new Bitrix\Bizproc\Activity\Dto\Complex\NodeAction(
					activityCode: 'crmgetproductrowactivity',
					sort: 1150,
				),
				new Bitrix\Bizproc\Activity\Dto\Complex\NodeAction(
					activityCode: 'crmfindproductrowactivity',
					sort: 1160,
				),
				new Bitrix\Bizproc\Activity\Dto\Complex\NodeAction(
					activityCode: 'crmremoveproductrow',
					sort: 1200,
				),
				new Bitrix\Bizproc\Activity\Dto\Complex\NodeAction(
					activityCode: 'deletedocumentactivity',
					customName: Loc::getMessage('CRM_COMPLEX_ACTIVITY_DEAL_DESCRIPTION_NODE_ACTION_DELETE_DEAL'),
					sort: 1300,
				),
			),
		),
	)
	->setAdditionalResult(['FilterReturnPropertiesMap', 'RelationReturnPropertiesMap'])
	->set('PROPERTIES', ['BaseSettingsAction' => 'setfieldactivity'])
	->toArray()
;
