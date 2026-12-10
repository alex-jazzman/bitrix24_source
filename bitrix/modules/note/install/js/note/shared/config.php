<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/shared.bundle.js',
    'css' => './dist/shared.bundle.css',
    'rel' => [
		'main.core',
		'main.core.events',
		'note.client',
		'note.sidebar',
		'note.ui.document-list',
		'note.ui.mobile-bridge',
		'note.ui.notify',
		'ui.notification',
	],
    'skip_core' => false,
];
