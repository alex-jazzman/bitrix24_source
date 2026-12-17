<?php
$agent = \Bitrix\Main\UpdateSystem\Migration::getInstance()->agent();

// First run is at 03:00 the next day (server time).
$firstRun = mktime(3, 0, 0, (int)date('m'), (int)date('j') + 1, (int)date('Y'));
$execDelay = $firstRun - time();

$agent->add('CSubscription::CleanUp();', 86400, true, $execDelay);
