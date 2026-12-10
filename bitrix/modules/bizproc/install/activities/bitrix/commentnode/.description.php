<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Dto\NodeSettings;
use Bitrix\Bizproc\Activity\Dto\NodeSettingsParam;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityNodeType;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Main\Localization\Loc;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

$arActivityDescription = (new ActivityDescription(
	name: Loc::getMessage('BPCOMMENT_DESCR_NAME') ?? '',
	description: Loc::getMessage('BPCOMMENT_DESCR_DESCR') ?? '',
	type: [ ActivityType::NODE->value ],
))
	->setClass('CommentNode')
	->setGroups([ ActivityGroup::WORKFLOW->value ])
	->setColorIndex(ActivityColorIndex::GREY->value)
	->setIcon(Outline::MESSAGE->name)
	->setNodeType(ActivityNodeType::COMMENT->value)
	->setNodeSettings(
		new NodeSettings(
			360,
			56,
			null,
			new NodeSettingsParam('commentText', ''),
			new NodeSettingsParam('commentColorName', 'green'),
		),
	)
	->toArray()
;
