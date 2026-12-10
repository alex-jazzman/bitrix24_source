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
use Bitrix\Bizproc\Integration\HumanResources\Structure\HumanResourcesStructureGateway;
use Bitrix\Bizproc\Integration\HumanResources\Structure\StructureBranch;
use Bitrix\Bizproc\Public\Feature\Node\GetUserNodeFlag;
use Bitrix\Main\Config\Feature;
use Bitrix\Main\Localization\Loc;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

$arActivityDescription = (new ActivityDescription(
	name: Loc::getMessage('BPGUN_DESCR_NAME') ?? '',
	description: Loc::getMessage('BPGUN_DESCR_DESCR') ?? '',
	type: [ActivityType::NODE->value],
))
	->setClass('GetUserNode')
	->setNodeType(ActivityNodeType::SIMPLE->value)
	->setExcluded(
		!Feature::isEnabled(GetUserNodeFlag::class)
		|| !(new HumanResourcesStructureGateway())->isAvailable(StructureBranch::Department)
	)
	->setJsClass(ActivityDescription::DEFAULT_ACTIVITY_JS_CLASS)
	->setGroups([ActivityGroup::HR->value])
	->setColorIndex(ActivityColorIndex::ORANGE->value)
	->setIcon(Outline::PERSON_SEARCH->name)
	->setReturn([
		'GetUser' => [
			'NAME' => Loc::getMessage('BPGUN_DESCR_RU') ?? '',
			'TYPE' => FieldType::USER,
			'MULTIPLE' => true,
		],
		'GetUserChain' => [
			'NAME' => Loc::getMessage('BPGUN_DESCR_CHAIN') ?? '',
			'TYPE' => FieldType::STRING,
			'MULTIPLE' => true,
		],
	])
	->toArray()
;
