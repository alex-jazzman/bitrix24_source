<?php

use Bitrix\UI\EntitySelector\Configuration;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

$extensions = Configuration::getExtensions();

return [
	'css' => 'dist/entity-selector.bundle.css',
	'js' => 'dist/entity-selector.bundle.js',
	'namespace' => 'BX.UI.EntitySelector',
	'rel' => [
		'main.core',
		'main.core.collections',
		'main.core.events',
		'main.loader',
		'main.popup',
		'ui.design-tokens',
		'ui.icon-set.api.core',
		'ui.icon-set.outline',
		'ui.icon-set.solid',
	],
	'post_rel' => $extensions,
	'settings' => [
		'extensions' => $extensions
	],
	'skip_core' => false,
];
