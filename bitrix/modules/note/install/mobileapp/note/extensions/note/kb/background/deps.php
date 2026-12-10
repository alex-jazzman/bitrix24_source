<?php

return [
	'extensions' => [
		'helpers/component',
		'note:kb/url-guard',
	],
	// An empty list is not "no list given": the narrowing still works, and a shell missing from it is
	// opened under the version '1.0' forever. The shell is opened by name, never required, so the entry
	// is kept by hand.
	'components' => [
		'note:note.kb', // @keep
	],
];
