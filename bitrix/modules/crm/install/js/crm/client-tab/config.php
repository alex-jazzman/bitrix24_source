<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/client-tab.bundle.js',
    'css' => './dist/client-tab.bundle.css',
    'rel' => [
		'crm.autorun',
		'main.core',
		'main.core.events',
		'ui.buttons',
		'ui.dialogs.messagebox',
		'ui.entity-selector',
		'ui.notification',
	],
    'skip_core' => false,
];
