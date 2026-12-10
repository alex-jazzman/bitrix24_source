<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Bizproc\FieldType;
use Bitrix\Main\Localization\Loc;

if (!class_exists(ActivityDescription::class) || !enum_exists(ActivityType::class))
{
	return;
}

// A service child of a complex node built by the rule converter, like the IfElseActivity of its check: not a node
// type, or the unified panel would complete it as a base node, and hidden from every catalog.
$arActivityDescription = (new ActivityDescription(
	name: Loc::getMessage('BPNLA_DESCR_NAME') ?? '',
	description: Loc::getMessage('BPNLA_DESCR_DESCR') ?? '',
	type: [ActivityType::ACTIVITY->value],
))
	->setClass('NodeLoopActivity')
	->setExcluded(true)
	->setReturn([
		'Iteration' => [
			'NAME' => Loc::getMessage('BPNLA_DESCR_RETURN_ITERATION') ?? '',
			'TYPE' => FieldType::INT,
		],
		'StartedAt' => [
			'NAME' => Loc::getMessage('BPNLA_DESCR_RETURN_STARTED_AT') ?? '',
			'TYPE' => FieldType::DATETIME,
		],
		'LastIterationAt' => [
			'NAME' => Loc::getMessage('BPNLA_DESCR_RETURN_LAST_ITERATION_AT') ?? '',
			'TYPE' => FieldType::DATETIME,
		],
	])
	->toArray()
;
