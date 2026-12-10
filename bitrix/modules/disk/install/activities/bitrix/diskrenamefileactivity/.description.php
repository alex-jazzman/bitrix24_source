<?php

declare(strict_types=1);

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityNodeType;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Bizproc\FieldType;
use Bitrix\Main\Localization\Loc;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// The file outlives a rollback of the modules it uses: it stays in /bitrix/activities even when bizproc
// or ui on the portal are older than this code, so everything it takes from them is checked first.
if (
	!class_exists(ActivityDescription::class)
	|| !enum_exists(ActivityType::class)
	|| !enum_exists(ActivityGroup::class)
	|| !enum_exists(ActivityNodeType::class)
	|| !enum_exists(ActivityColorIndex::class)
	|| !enum_exists(Outline::class)
	|| ActivityGroup::tryFrom('other_operations') === null
	|| Outline::tryFrom('o-document-update') === null
)
{
	return;
}

$arActivityDescription =
	(new ActivityDescription(
		Loc::getMessage('DISK_RENAME_FILE_ACTIVITY_DESCRIPTION_NAME') ?? '',
		Loc::getMessage('DISK_RENAME_FILE_ACTIVITY_DESCRIPTION_TEXT') ?? '',
		[ActivityType::NODE->value],
	))
		->setClass('DiskRenameFileActivity')
		->setJsClass(ActivityDescription::DEFAULT_ACTIVITY_JS_CLASS)
		->setNodeType(ActivityNodeType::SIMPLE->value)
		->setGroups([ActivityGroup::OTHER_OPERATIONS->value])
		->setColorIndex(ActivityColorIndex::BLUE->value)
		->setIcon(Outline::DOCUMENT_UPDATE->name)
		->setReturn([
			'ObjectId' => [
				'NAME' => Loc::getMessage('DISK_RENAME_FILE_ACTIVITY_DESCRIPTION_RETURN_OBJECT_ID') ?? '',
				'TYPE' => FieldType::INT,
			],
			'Name' => [
				'NAME' => Loc::getMessage('DISK_RENAME_FILE_ACTIVITY_DESCRIPTION_RETURN_NAME') ?? '',
				'TYPE' => FieldType::STRING,
			],
			'DetailUrl' => [
				'NAME' => Loc::getMessage('DISK_RENAME_FILE_ACTIVITY_DESCRIPTION_RETURN_DETAIL_URL') ?? '',
				'TYPE' => FieldType::STRING,
			],
		])
		->toArray()
;
