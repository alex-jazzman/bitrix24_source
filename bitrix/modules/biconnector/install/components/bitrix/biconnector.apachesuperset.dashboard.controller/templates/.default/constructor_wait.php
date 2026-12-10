<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\BIConnector\Integration\Superset\Integrator\ServiceLocation;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;

/**
 * @var array $arResult
 */

Extension::load([
	'ui.design-tokens',
	'ui.design-tokens.air',
	'biconnector.apache-superset-dashboard-skeleton',
]);

$logoFolder = '/bitrix/js/biconnector/apache-superset-dashboard-skeleton/images';
$logoRegion = $arResult['SERVICE_LOCATION'] === ServiceLocation::DATACENTER_LOCATION_REGION_EN ? 'en' : 'ru';
$portalLogo = "{$logoFolder}/portal-logo-{$logoRegion}.svg";
$biBuilderLogo = "{$logoFolder}/bibuilder-logo-{$logoRegion}.svg";

$hintMessages = [
	'title' => Loc::getMessage('BICONNECTOR_SUPERSET_DASHBOARD_CONTROLLER_CONSTRUCTOR_WAIT_TITLE'),
	'description' => Loc::getMessage('BICONNECTOR_SUPERSET_DASHBOARD_CONTROLLER_CONSTRUCTOR_WAIT_DESCRIPTION'),
];

?>
<div id="dashboard">
	<div class="dashboard-header">
		<div class="dashboard-header-title-section">
			<div class="dashboard-header-logo">
				<a style="height: 22px;" href="/bi/dashboard/"><img src="<?= $portalLogo ?>" alt=""></a>
				<img src="<?= $biBuilderLogo ?>" alt="">
			</div>
		</div>
	</div>
	<div class="biconnector-dashboard__loader"></div>
</div>

<script>
	BX.ready(() => {
		const container = document.querySelector('#dashboard .biconnector-dashboard__loader');
		BX.BIConnector.SkeletonRenderer.render(container);
		BX.Dom.append(
			BX.BIConnector.LoadingHint.create(<?= Json::encode($hintMessages) ?>),
			container.querySelector('.biconnector-dashboard__hint_container'),
		);
	});
</script>
