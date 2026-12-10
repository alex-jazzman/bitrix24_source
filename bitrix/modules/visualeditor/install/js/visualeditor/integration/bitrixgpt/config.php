<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/bitrixgpt.bundle.js',
    'css' => './dist/bitrixgpt.bundle.css',
    'rel' => [
		'im.public',
		'im.v2.application.core',
		'im.v2.const',
		'main.core',
		'main.core.events',
		'ui.page-context',
	],
    'skip_core' => false,
];
