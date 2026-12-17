<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/aha-moment-notify.bundle.js',
    'css' => './dist/aha-moment-notify.bundle.css',
    'rel' => [
		'im.v2.lib.promo',
		'main.core',
		'main.popup',
		'spotlight',
	],
    'skip_core' => false,
];
