<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/short-qr-auth.bundle.css',
	'js' => 'dist/short-qr-auth.bundle.js',
	'rel' => [
		'main.core',
		'main.loader',
		'main.qrcode',
		'pull.client',
		'ui.buttons',
	],
	'skip_core' => false,
];
