<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/tax-form-cancel.bundle.js',
    'css' => './dist/tax-form-cancel.bundle.css',
    'rel' => [
		'main.core',
		'main.sidepanel',
	],
    'skip_core' => false,
];
