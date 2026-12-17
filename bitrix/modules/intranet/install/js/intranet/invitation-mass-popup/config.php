<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/invitation-mass-popup.bundle.js',
    'css' => './dist/invitation-mass-popup.bundle.css',
    'rel' => [
		'intranet.invitation-input',
		'intranet.invitation-restore-popup',
		'main.core',
		'main.core.events',
		'main.popup',
		'ui.a11y',
		'ui.buttons',
		'ui.system.typography',
	],
    'skip_core' => false,
];
