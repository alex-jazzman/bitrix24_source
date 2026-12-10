<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/favorites.bundle.js',
    'css' => './dist/favorites.bundle.css',
    'rel' => [
		'main.core',
		'main.popup',
		'ui.a11y',
		'ui.banner-dispatcher',
		'ui.buttons',
		'ui.design-tokens',
		'ui.notification',
	],
    'skip_core' => false,
];
