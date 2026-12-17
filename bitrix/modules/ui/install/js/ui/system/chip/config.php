<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/chip.bundle.css',
	'js' => 'dist/chip.bundle.js',
	'namespace' => 'BX.UI.System.Chip',
	'rel' => [
		'main.core',
		'ui.icon-set.api.core',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
	],
	'skip_core' => false,
];
