<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Localization\Loc;

/** @var array $workflow */

// the server puts the observers into the card in Air with the flag on only: without them there is no block at all
if (!isset($workflow['observers']))
{
	return;
}

Loc::loadMessages(dirname(__DIR__) . '/template.php');

$airObserversMessages = [];
foreach ([
	'BPWFI_SLIDER_OBSERVERS_TITLE',
	'BPWFI_SLIDER_OBSERVERS_EMPTY',
	'BPWFI_SLIDER_OBSERVERS_ADD',
	'BPWFI_SLIDER_OBSERVERS_REMOVE_ARIA',
	'BPWFI_SLIDER_OBSERVERS_ADDED_ARIA',
	'BPWFI_SLIDER_OBSERVERS_REMOVED_ARIA',
	'BPWFI_SLIDER_OBSERVERS_ERROR_ACCESS_DENIED',
	'BPWFI_SLIDER_OBSERVERS_ERROR_USER_NOT_FOUND',
	'BPWFI_SLIDER_OBSERVERS_ERROR_WORKFLOW_NOT_FOUND',
	'BPWFI_SLIDER_OBSERVERS_ERROR_LIMIT_EXCEEDED',
	'BPWFI_SLIDER_OBSERVERS_ERROR_COMMON',
] as $airObserversCode)
{
	$airObserversMessages[$airObserversCode] = (string)Loc::getMessage($airObserversCode);
}
?>
			<div class="bp-workflow-info__section">
				<div class="bp-workflow-info__tabs-inner" data-role="bp-air-observers"></div>
			</div>
			<script>
				BX.message({
<?php foreach ($airObserversMessages as $airObserversCode => $airObserversMessage): ?>
					<?= $airObserversCode ?>: '<?= CUtil::JSEscape($airObserversMessage) ?>',
<?php endforeach; ?>
				});
			</script>
