<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/scheduled-message.bundle.js',
    'css' => './dist/scheduled-message.bundle.css',
    'rel' => [
		'main.polyfill.core',
		'im.v2.application.core',
		'im.v2.const',
		'im.v2.lib.logger',
		'im.v2.lib.rest',
		'im.v2.lib.uuid',
	],
    'skip_core' => true,
];
