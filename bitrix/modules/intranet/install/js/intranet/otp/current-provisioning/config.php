<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/current-provisioning.bundle.js',
    'rel' => [
		'main.core',
		'main.core.events',
		'main.loader',
		'main.popup',
		'main.qrcode',
		'ui.design-tokens',
		'ui.design-tokens.air',
		'ui.icon-set.api.core',
		'ui.icon-set.outline',
	],
    'skip_core' => false,
];
