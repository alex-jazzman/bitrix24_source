<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/focus-hint.bundle.js',
    'rel' => [
		'main.core',
		'ui.hint',
	],
    'skip_core' => false,
];
