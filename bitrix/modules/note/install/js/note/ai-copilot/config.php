<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// Loaded on demand by note.editor on the first call of AI, so it is absent from every `rel` on
// purpose: listed statically it would pull the AI shell into the start bundle of each document.
// The shell itself is loaded at runtime for the same reason and must never appear below:
// nothing from ai belongs in this list.

return [
	'js' => './dist/ai-copilot.bundle.js',
	'rel' => [
		'main.core',
	],
	'skip_core' => false,
];
