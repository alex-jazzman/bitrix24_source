<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/exclusions.bundle.js',
    'rel' => [
		'humanresources.hcmlink.api',
		'main.core',
		'main.core.events',
		'ui.dialogs.messagebox',
		'ui.entity-selector',
		'ui.notification',
	],
    'skip_core' => false,
];
