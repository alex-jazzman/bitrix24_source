<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/annual-summary.bundle.js',
    'css' => './dist/annual-summary.bundle.css',
    'rel' => [
		'clipboard',
		'landing.pageobject',
		'landing.screenshoter',
		'main.core',
		'main.date',
		'main.loader',
		'main.popup',
		'ui.a11y',
		'ui.analytics',
		'ui.buttons',
		'ui.fonts.montserrat',
		'ui.icon-set.api.core',
		'ui.icon-set.outline',
		'ui.notification',
	],
    'skip_core' => false,
];
