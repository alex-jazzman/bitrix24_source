<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\ModuleManager;

return [
	// The ringtone is downloaded by its http path, and the native download deduplicates by that path.
	// Its cache key does not include the module version, so the version travels to JS through here and
	// ends up in the url - otherwise an updated ringtone would never reach a device holding the old copy.
	'MODULE_VERSION' => (string)ModuleManager::getVersion('callmobile'),
	// The workspace prefix is spelled out here rather than taken from Workspace::getPath(): descriptors
	// are not allowed to depend on the module class (callmobile/dev/deptrac/depfile.yaml, layer
	// JaNativeDescriptors), and every neighbouring extension of the calls layer spells the same prefix
	// inline as well. The path still travels through the descriptor rather than being written in JS so
	// that the address keeps a single origin together with the module version above.
	'RINGTONE_PATH' => '/bitrix/mobileapp/callmobile/extensions/call/calls/ringtone/audio/call_incoming.mp3',
];
