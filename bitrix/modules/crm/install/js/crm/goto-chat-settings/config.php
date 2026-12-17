<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/goto-chat-settings.bundle.js',
    'css' => './dist/goto-chat-settings.bundle.css',
    'rel' => [
		'bizproc.a11y',
		'main.core',
		'main.popup',
		'ui.buttons',
	],
    'skip_core' => false,
];
