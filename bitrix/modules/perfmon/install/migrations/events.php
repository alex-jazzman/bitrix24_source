<?php
$event = \Bitrix\Main\UpdateSystem\Migration::getInstance()->event();

$event
	->registerCompatible('perfmon', 'OnGetTableSchema', 'perfmon', 'OnGetTableSchema')
;
