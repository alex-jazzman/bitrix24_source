<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityNodeType;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Bizproc\FieldType;
use Bitrix\Main\Localization\Loc;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

$arActivityDescription = (new ActivityDescription(
	name: Loc::getMessage('BIZPROC_WRITE_DATA_ACTIVITY_NAME') ?? '',
	description: Loc::getMessage('BIZPROC_WRITE_DATA_ACTIVITY_DESCRIPTION_1') ?? '',
	type: [ ActivityType::NODE->value ],
))
	->setClass('WriteDataStorageActivity')
	->setNodeType(ActivityNodeType::SERVICE->value)
	->setCategory([
		'ID' => 'other',
		'OWN_ID' => 'storage',
		'OWN_NAME' => Loc::getMessage('BIZPROC_STORAGE_CATEGORY'),
	])
	->set('AI_DESCRIPTION', Loc::getMessage('BIZPROC_WRITE_DATA_ACTIVITY_DESCRIPTION'))
	->setGroups([ ActivityGroup::STORAGE->value ])
	->setColorIndex(ActivityColorIndex::CYAN->value)
	->setIcon(Outline::EDIT_L->name)
	->setSort(200)
	->setReturn([
		'ItemId' => [
			'NAME' => 'ItemId',
			'TYPE' => FieldType::INT,
		],
		'WriteSucceeded' => [
			'NAME' => 'WriteSucceeded',
			'TYPE' => FieldType::BOOL,
		],
		'WriteApplied' => [
			'NAME' => 'WriteApplied',
			'TYPE' => FieldType::BOOL,
		],
	])
	->setNodeFailureReporter()
	->toArray()
;
