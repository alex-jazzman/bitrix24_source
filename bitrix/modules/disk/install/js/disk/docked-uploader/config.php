<?php

use Bitrix\Main\DI\ServiceLocator;
use Bitrix\Main\Engine\CurrentUser;
use Bitrix\Main\Loader;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// Whether this visit has queues waiting to come back, so the facade knows whether to warm
// the widget graph up front instead of on the first gesture. Computed here rather than in
// the component: the extension config runs only when the extension is actually loaded (the
// folder page, feature flag on) and its result is cached for the request. An anonymous
// visitor or an unavailable module has nothing to restore by definition.
$hasRestorableQueues = false;
if (Loader::includeModule('disk'))
{
	$userId = (int)CurrentUser::get()->getId();
	if ($userId > 0)
	{
		$hasRestorableQueues = ServiceLocator::getInstance()
			->get('disk.dockedUpload.queueRestoreProvider')
			->hasRestorableQueues($userId)
		;
	}
}

return [
	'js' => './dist/docked-uploader.bundle.js',
	'rel' => [
		'disk.docked-uploader.internal.lib.directory-walk',
		'main.core',
	],
	'skip_core' => false,
	'settings' => [
		'hasRestorableQueues' => $hasRestorableQueues,
	],
];
