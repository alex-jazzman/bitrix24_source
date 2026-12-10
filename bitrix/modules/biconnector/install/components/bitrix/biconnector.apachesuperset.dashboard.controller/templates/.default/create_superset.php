<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Localization\Loc;

/**
* @var array $arResult
*/

\Bitrix\Main\UI\Extension::load([
	'ui.buttons',
	'ui.a11y',
]);

?>

<div class="biconnector-create-superset-wrapper">
	<div class="biconnector-create-superset-content">
		<div class="biconnector-create-superset-error-svg"></div>
		<h2 class="biconnector-create-superset-title">
			<?= Loc::getMessage('BICONNECTOR_SUPERSET_DASHBOARD_CONTROLLER_CREATE_SUPERSET_TITLE_MSGVER_1') ?>
		</h2>
	</div>
</div>

<script>
	BX.ready(() => {
		BX.UI.Accessibility.LiveAnnouncer.announce(
			<?= \Bitrix\Main\Web\Json::encode(
				(string)Loc::getMessage('BICONNECTOR_SUPERSET_DASHBOARD_CONTROLLER_CREATE_SUPERSET_ANNOUNCE_ARIA'),
			) ?>,
		);

		BX.PULL && BX.PULL.extendWatch('superset_dashboard', true);
		BX.Event.EventEmitter.subscribe('onPullEvent-biconnector', (event) => {
			const [eventName] = event.data;
			if (eventName === 'onSupersetStatusUpdated')
			{
				location.reload();
			}
		});
	});
</script>
