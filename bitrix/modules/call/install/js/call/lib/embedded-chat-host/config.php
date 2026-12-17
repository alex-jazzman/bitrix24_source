<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/embedded-chat-host.bundle.js',
    'css' => './dist/embedded-chat-host.bundle.css',
    'rel' => [
		'main.polyfill.core',
	],
    'skip_core' => true,
];
