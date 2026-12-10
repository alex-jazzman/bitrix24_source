<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/network-sticker.bundle.js',
    'css' => './dist/network-sticker.bundle.css',
    'rel' => [
		'main.polyfill.core',
		'im.v2.component.message.base',
		'im.v2.component.message.elements',
		'im.v2.lib.parser',
	],
    'skip_core' => true,
];
