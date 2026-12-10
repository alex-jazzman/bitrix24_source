<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/reactions.bundle.js',
    'css' => './dist/reactions.bundle.css',
    'rel' => [
		'main.core',
		'main.popup',
		'ui.reaction.item',
	],
    'skip_core' => false,
];
