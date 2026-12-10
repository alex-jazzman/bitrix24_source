<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// Supports named one by one, with an early return: on a portal whose kernel is older than this code the
// description must declare nothing instead of dying on a missing class.
if (
	!class_exists(\Bitrix\Bizproc\Activity\ActivityDescription::class)
	|| !enum_exists('\Bitrix\Bizproc\Activity\Enum\ActivityType')
	|| \Bitrix\Bizproc\Activity\Enum\ActivityType::tryFrom('node_action') === null
	|| !method_exists(\Bitrix\Bizproc\Activity\ActivityDescription::class, 'setNodeActionSettings')
	|| !class_exists(\Bitrix\Bizproc\Activity\BaseActivity::class)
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
		(string)Loc::getMessage('NOTE_UPDATE_DOCUMENT_ACTIVITY_NAME'),
		(string)Loc::getMessage('NOTE_UPDATE_DOCUMENT_ACTIVITY_DESCR'),
		// Only a node action: neither an action group nor an action area is declared, because a
		// classified action becomes part of the global catalog and would then be offered inside any node
		// that switched that catalog on.
		[ActivityType::NODE_ACTION->value],
	))
		->setClass('NoteUpdateDocumentActivity')
		->setJsClass(ActivityDescription::DEFAULT_ACTIVITY_JS_CLASS)
		->setReturn([
			'ErrorMessage' => [
				'NAME' => (string)Loc::getMessage('NOTE_UPDATE_DOCUMENT_ACTIVITY_ERROR_MESSAGE'),
				'TYPE' => 'string',
			],
		])
		// The flag shows the document field itself, hides the values section until a document is picked,
		// and makes the document required on the server.
		->setNodeActionSettings([
			'HANDLES_DOCUMENT' => true,
		])
		->setExcluded(!Loader::includeModule('note'))
		->toArray()
;

$arActivityDescription['SIDE_EFFECT'] = [
	'targets' => [],
	'safeValues' => [],
	'defaultMode' => 'skip',
];
