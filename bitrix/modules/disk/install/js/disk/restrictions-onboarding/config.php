<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/restrictions-onboarding.bundle.js',
    'css' => './dist/restrictions-onboarding.bundle.css',
    'rel' => [
		'main.core',
		'main.popup',
		'main.sidepanel',
		'ui.a11y',
		'ui.banner-dispatcher',
		'ui.buttons',
		'ui.design-tokens',
	],
    'skip_core' => false,
];
