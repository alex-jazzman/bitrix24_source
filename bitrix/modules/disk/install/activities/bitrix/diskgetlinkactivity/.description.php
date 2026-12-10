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

// The file lives in /bitrix/activities/ and survives a rollback of the module: it can be executed on a
// portal whose bizproc or ui is older than this code. Everything it uses is checked, the case of the
// icon enum included.
if (
	!class_exists(ActivityDescription::class)
	|| !enum_exists(ActivityType::class)
	|| !enum_exists(ActivityGroup::class)
	|| !enum_exists(ActivityNodeType::class)
	|| !enum_exists(ActivityColorIndex::class)
	|| !enum_exists(Outline::class)
	|| Outline::tryFrom('o-link') === null
)
{
	return;
}

$arActivityDescription = (new ActivityDescription(
	name: Loc::getMessage('BPDGL_DESCR_NAME') ?? '',
	description: Loc::getMessage('BPDGL_DESCR_DESCRIPTION') ?? '',
	type: [ActivityType::NODE->value],
))
	->setClass('DiskGetLinkActivity')
	->setJsClass(ActivityDescription::DEFAULT_ACTIVITY_JS_CLASS)
	->setNodeType(ActivityNodeType::SIMPLE->value)
	->setGroups([ActivityGroup::OTHER_OPERATIONS->value])
	->setColorIndex(ActivityColorIndex::BLUE->value)
	->setIcon(Outline::LINK->name)
	->setReturn([
		'Link' => [
			'Name' => Loc::getMessage('BPDGL_DESCR_RETURN_LINK') ?? '',
			'Type' => FieldType::STRING,
		],
	])
	->setAdditionalResult(['Return'])
	->toArray()
;
