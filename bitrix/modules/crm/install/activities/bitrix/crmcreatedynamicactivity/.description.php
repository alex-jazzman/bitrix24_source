<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Main\Localization\Loc;

$arActivityDescription = [
	'NAME' => Loc::getMessage('CRM_CDA_NAME_1'),
	'DESCRIPTION' => Loc::getMessage('CRM_CDA_DESC_2'),
	'TYPE' => [
		ActivityType::ACTIVITY->value,
		ActivityType::ROBOT->value,
		ActivityType::NODE_ACTION->value,
	],
	'CLASS' => 'CrmCreateDynamicActivity',
	'JSCLASS' => 'BizProcActivity',
	'CATEGORY' => [
		'ID' => 'document',
		'OWN_ID' => 'crm',
		'OWN_NAME' => 'CRM',
	],
	'PRESETS' => [
		[
			'ID' => 'dynamic',
			'NAME' => Loc::getMessage('CRM_CDA_NAME'),
			'DESCRIPTION' => Loc::getMessage('CRM_CDA_ROBOT_DESCRIPTION_DIGITAL_WORKPLACE'),
			'PROPERTIES' => [
				'OnlyDynamicEntities' => 'Y',
			],
		],
		[
			'ID' => 'dynamicCrm',
			'TYPE' => ActivityType::NODE_ACTION->value,
			'PROPERTIES' => [
				'OnlyDynamicEntities' => 'Y',
				'DynamicTypeScope' => 'crm',
			],
		],
		[
			'ID' => 'dynamicAutomatedSolution',
			'TYPE' => ActivityType::NODE_ACTION->value,
			'PROPERTIES' => [
				'OnlyDynamicEntities' => 'Y',
				'DynamicTypeScope' => 'automatedSolution',
			],
		],
	],
	'FILTER' => [
		'INCLUDE' => [
			['crm'],
			['lists'],
		],
	],
	'RETURN' => [
		'ItemId' => [
			'NAME' => Loc::getMessage('CRM_CDA_RETURN_ITEM_ID_1'),
			'TYPE' => 'int',
		],
		'ItemIdentifier' => [
			'NAME' => Loc::getMessage('CRM_CDA_RETURN_ITEM_IDENTIFIER'),
			'TYPE' => 'crm',
		],
		'ErrorMessage' => [
			'NAME' => Loc::getMessage('CRM_CDA_RETURN_ERROR_MESSAGE'),
			'TYPE' => 'string',
		],
	],
	'ROBOT_SETTINGS' => [
		'CATEGORY' => 'employee',
		'GROUP' => ['other', 'digitalWorkplace'],
		'TITLE_GROUP' => [
			'other' => Loc::getMessage('CRM_CDA_NAME_1'),
			'digitalWorkplace' => Loc::getMessage('CRM_CDA_NAME'),
		],
		'DESCRIPTION_GROUP' => [
			'other' => Loc::getMessage('CRM_CDA_DESC_2'),
			'digitalWorkplace' => Loc::getMessage('CRM_CDA_ROBOT_DESCRIPTION_DIGITAL_WORKPLACE'),
		],
		'SORT' => 3100,
	],
	'NODE_ACTION_SETTINGS' => [
		'CREATES_DOCUMENT' => true,
	],
];

$arActivityDescription['SIDE_EFFECT'] = [
	'targets' => [],
	'safeValues' => [],
	'defaultMode' => 'skip',
];
