<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/yandex-cabinet-link.bundle.js',
	'css' => './dist/yandex-cabinet-link.bundle.css',
	'rel' => [
		'main.polyfill.core',
	],
	'skip_core' => true,
];
