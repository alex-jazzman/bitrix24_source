<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\ModuleManager;

if (
	!\Bitrix\Main\Loader::includeModule('bizproc')
	|| version_compare(ModuleManager::getVersion('bizproc'), '26.0.0', '<')
	|| version_compare(ModuleManager::getVersion('ui'), '26.0.0', '<')
)
{
	return;
}

$showInCatalog = \Bitrix\Main\Config\Option::get('bizproc', 'bitrix_ai_day_plan_available', 'N') === 'Y';

$arActivityDescription = (new ActivityDescription(
	Loc::getMessage('BPCA1_DESCR_NAME3'),
	Loc::getMessage('BPCA1_DESCR_DESCR2'),
	[
		\Bitrix\Bizproc\Activity\Enum\ActivityType::NODE->value,
	],
))
	->setClass('CalendarGetInform')
	->setColorIndex(ActivityColorIndex::BLUE->value)
	->setGroups([\Bitrix\Bizproc\Activity\Enum\ActivityGroup::OTHER_OPERATIONS->value])
	->setIcon(\Bitrix\Ui\Public\Enum\IconSet\Outline::PLANNING_2->name)
	->setExcluded(!$showInCatalog)
	->setReturn(
		[
			'ResultJson' => [
				'NAME' => Loc::getMessage('BPCA1_DESCR_RESULT_JSON'),
				'TYPE' => 'string',
			],
			'ResultJsonAi' => [
				'NAME' => Loc::getMessage('BPCA1_DESCR_RESULT_JSON_AI'),
				'TYPE' => 'string',
			],
			'EventsCount' => [
				'NAME' => Loc::getMessage('BPCA1_DESCR_RESULT_EVENTS'),
				'TYPE' => 'string',
			],
			'EVENTS_TITLES_LIST' => [
				'NAME' => Loc::getMessage('BPCA1_DESCR_RESULT_TITLES_LIST'),
				'TYPE' => \Bitrix\Bizproc\FieldType::TEXT,
			],
			'EVENTS_TITLES_BB_LIST' => [
				'NAME' => Loc::getMessage('BPCA1_DESCR_RESULT_TITLES_BB_LIST'),
				'TYPE' => \Bitrix\Bizproc\FieldType::TEXT,
			],
			'EVENTS_DETAILS_BB_LIST' => [
				'NAME' => Loc::getMessage('BPCA1_DESCR_RESULT_DETAILS_BB_LIST'),
				'TYPE' => \Bitrix\Bizproc\FieldType::TEXT,
			],
			'EVENTS_BLOCK_ITEMS_JSON' => [
				'NAME' => Loc::getMessage('BPCA1_DESCR_RESULT_BLOCK_ITEMS_JSON'),
				'TYPE' => \Bitrix\Bizproc\FieldType::TEXT,
			],
			'EventsHaveOverlaps' => [
				'NAME' => Loc::getMessage('BPCA1_DESCR_RESULT_HAVE_OVERLAPS'),
				'TYPE' => \Bitrix\Bizproc\FieldType::BOOL,
			],
			'MeetingsTotalMinutes' => [
				'NAME' => Loc::getMessage('BPCA1_DESCR_RESULT_MEETINGS_TOTAL_MINUTES'),
				'TYPE' => \Bitrix\Bizproc\FieldType::INT,
			],
			'EventsTruncated' => [
				'NAME' => Loc::getMessage('BPCA1_DESCR_RESULT_TRUNCATED'),
				'TYPE' => \Bitrix\Bizproc\FieldType::BOOL,
			],
			'Succeeded' => [
				'NAME' => Loc::getMessage('BPCA1_DESCR_RESULT_SUCCEEDED'),
				'TYPE' => \Bitrix\Bizproc\FieldType::BOOL,
			],
		],
	)
	->toArray()
;
