<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/compact.bundle.css',
	'js' => 'dist/compact.bundle.js',
	'rel' => [
		'main.core',
		'ui.avatar',
		'ui.design-tokens',
		'ui.icon-set.api.core',
		'ui.icon-set.outline',
		'ui.icon-set.solid',
		'ui.system.typography',
		'ui.tooltip',
	],
	'skip_core' => false,
];
