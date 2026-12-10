<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Bizproc\FieldType;
use Bitrix\Main\Config\Option;
use Bitrix\Main\Localization\Loc;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

$arActivityDescription = (new ActivityDescription(
	name: Loc::getMessage('BPGCIA_DESCR_NAME') ?? '',
	description: Loc::getMessage('BPGCIA_DESCR_DESCR') ?? '',
	type: [ActivityType::NODE->value],
))
	->setClass('GetCheckInsActivity')
	->setJsClass(ActivityDescription::DEFAULT_ACTIVITY_JS_CLASS)
	->setGroups([ActivityGroup::OTHER_OPERATIONS->value])
	->setColorIndex(ActivityColorIndex::BLUE->value)
	->setIcon(Outline::LOCATION->name)
	->setExcluded(Option::get('bizproc', 'bitrix_ai_day_plan_available', 'N') !== 'Y')
	->setReturn([
		'CheckInsCount' => [
			'NAME' => Loc::getMessage('BPGCIA_DESCR_RESULT_COUNT'),
			'TYPE' => FieldType::INT,
		],
		'CHECK_INS_DETAILS_BB_LIST' => [
			'NAME' => Loc::getMessage('BPGCIA_DESCR_RESULT_DETAILS_BB_LIST'),
			'TYPE' => FieldType::TEXT,
		],
		'CHECK_INS_BLOCK_ITEMS_JSON' => [
			'NAME' => Loc::getMessage('BPGCIA_DESCR_RESULT_BLOCK_ITEMS_JSON'),
			'TYPE' => FieldType::TEXT,
		],
		'CheckInsTruncated' => [
			'NAME' => Loc::getMessage('BPGCIA_DESCR_RESULT_TRUNCATED'),
			'TYPE' => FieldType::BOOL,
		],
		'Succeeded' => [
			'NAME' => Loc::getMessage('BPGCIA_DESCR_RESULT_SUCCEEDED'),
			'TYPE' => FieldType::BOOL,
		],
	])
	->toArray()
;
