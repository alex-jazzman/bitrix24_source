<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/invitation-restore-popup.bundle.js',
    'css' => './dist/invitation-restore-popup.bundle.css',
    'rel' => [
		'main.core',
		'main.popup',
		'ui.a11y',
		'ui.avatar',
		'ui.buttons',
		'ui.notification',
		'ui.system.typography',
	],
    'skip_core' => false,
];
