<?php
$event = \Bitrix\Main\UpdateSystem\Migration::getInstance()->event();

$event
	->registerCompatible('main', 'OnBeforeLangDelete', 'CRubric', 'OnBeforeLangDelete')
	->registerCompatible('main', 'OnUserDelete', 'CSubscription', 'OnUserDelete')
	->registerCompatible('main', 'OnUserLogout', 'CSubscription', 'OnUserLogout')
	->registerCompatible('main', 'OnGroupDelete', 'CPosting', 'OnGroupDelete')
	->registerCompatible('sender', 'OnConnectorList', 'Bitrix\Subscribe\SenderEventHandler', 'onConnectorListSubscriber')
	->registerCompatible('perfmon', 'OnGetTableSchema', 'subscribe', 'OnGetTableSchema')
;
