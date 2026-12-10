<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/messenger-confirm.bundle.js',
    'rel' => [
		'main.core',
		'pull.client',
	],
    'skip_core' => false,
];
