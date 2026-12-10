<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// Supports named one by one, with an early return: on an older kernel the description must declare
// nothing rather than die on a missing class or enum.
if (
	!class_exists(\Bitrix\Bizproc\Activity\ActivityDescription::class)
	|| !class_exists(\Bitrix\Bizproc\Activity\BaseActivity::class)
	|| !enum_exists('\Bitrix\Bizproc\Activity\Enum\ActivityType')
	|| \Bitrix\Bizproc\Activity\Enum\ActivityType::tryFrom('node_action') === null
	|| !method_exists(\Bitrix\Bizproc\Activity\ActivityDescription::class, 'setNodeActionSettings')
	|| !class_exists(\Bitrix\Bizproc\FieldType::class)
	|| !trait_exists(\Bitrix\Bizproc\Activity\Mixins\TargetDocumentResolverTrait::class)
)
{
	return;
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;

$arActivityDescription =
	(new ActivityDescription(
		(string)Loc::getMessage('NOTE_SUBSCRIBE_USER_ACTIVITY_NAME'),
		(string)Loc::getMessage('NOTE_SUBSCRIBE_USER_ACTIVITY_DESCR'),
		// Only a node action: classifying it would make it part of the global action catalog and it
		// would start being offered inside any node that switched that catalog on.
		[ActivityType::NODE_ACTION->value],
	))
		->setClass('NoteSubscribeUserActivity')
		->setJsClass(ActivityDescription::DEFAULT_ACTIVITY_JS_CLASS)
		// The flag shows the document field itself, hides the settings until a document is picked, and
		// makes the document required on the server.
		->setNodeActionSettings([
			'HANDLES_DOCUMENT' => true,
		])
		->setExcluded(!Loader::includeModule('note'))
		->toArray()
;
