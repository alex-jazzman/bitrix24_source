<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/chat-selector-create-chat.bundle.js',
    'rel' => [
		'disk.compact-chat-creation',
		'main.core',
		'ui.entity-selector',
	],
    'skip_core' => false,
];
