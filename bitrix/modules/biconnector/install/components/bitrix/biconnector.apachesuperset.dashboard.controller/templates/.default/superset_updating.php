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
	'main.core',
	'ui.design-tokens',
	'ui.a11y',
]);
?>

<div class="biconnector-link-superset-wrapper" data-testid="biconnector-dashboard-superset-updating">
	<div class="biconnector-link-superset-content">
		<div class="biconnector-link-superset-icon biconnector-link-superset-icon--updating"></div>
		<h2 class="biconnector-link-superset-title">
			<?= Loc::getMessage('BICONNECTOR_SUPERSET_DASHBOARD_CONTROLLER_SUPERSET_UPDATING_TITLE') ?>
		</h2>
		<div class="biconnector-link-superset-description">
			<?= Loc::getMessage('BICONNECTOR_SUPERSET_DASHBOARD_CONTROLLER_SUPERSET_UPDATING_DESCRIPTION') ?>
		</div>
	</div>
</div>

<script>
	BX.ready(() => {
		BX.UI.Accessibility.LiveAnnouncer.announce(
			<?= \Bitrix\Main\Web\Json::encode(
				(string)Loc::getMessage('BICONNECTOR_SUPERSET_DASHBOARD_CONTROLLER_SUPERSET_UPDATING_ANNOUNCE_ARIA'),
			) ?>,
		);

		const pollInterval = 30000;
		// The page is reloaded only once the update is over, a failed request just waits for the next poll.
		const poll = () => {
			BX.ajax.runAction('biconnector.superset.getUpdatingState')
				.then((response) => {
					if (response.data?.updating === false)
					{
						window.location.reload();

						return;
					}

					setTimeout(poll, pollInterval);
				})
				.catch(() => setTimeout(poll, pollInterval))
			;
		};

		setTimeout(poll, pollInterval);
	});
</script>
