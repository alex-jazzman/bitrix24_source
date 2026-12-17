<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/duplicate-search-onboarding.bundle.js',
    'css' => './dist/duplicate-search-onboarding.bundle.css',
    'rel' => [
		'crm.integration.ui.banner-dispatcher',
		'crm.tour-manager',
		'main.core',
		'ui.tour',
	],
    'skip_core' => false,
];
