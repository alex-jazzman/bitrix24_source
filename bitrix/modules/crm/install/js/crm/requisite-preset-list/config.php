<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/requisite-preset-list.bundle.js',
    'css' => './dist/requisite-preset-list.bundle.css',
    'rel' => [
		'main.core',
		'main.sidepanel',
		'ui.buttons',
		'ui.notification',
		'ui.stepprocessing',
		'ui.system.alert',
		'ui.system.dialog',
	],
    'skip_core' => false,
];
