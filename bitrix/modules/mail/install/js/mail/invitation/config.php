<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/invitation.bundle.js',
    'css' => './dist/invitation.bundle.css',
    'rel' => [
		'mail.sidepanelwrapper',
		'main.core',
		'main.core.events',
		'main.sidepanel',
		'ui.buttons',
		'ui.system.input',
		'ui.system.typography',
	],
    'skip_core' => false,
];
