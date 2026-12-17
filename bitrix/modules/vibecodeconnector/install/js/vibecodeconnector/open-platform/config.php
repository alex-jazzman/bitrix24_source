<?php

use Bitrix\Main\Loader;
use Bitrix\Vibecodeconnector\Public\Provider\VibecodeUrlProvider;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/open-platform.bundle.js',
	'rel' => [
		'main.core',
	],
	'skip_core' => false,
	'settings' => [
		'platformUrl' => Loader::includeModule('vibecodeconnector')
			? (new VibecodeUrlProvider())->getDashboardUrl()
			: '',
	],
];
