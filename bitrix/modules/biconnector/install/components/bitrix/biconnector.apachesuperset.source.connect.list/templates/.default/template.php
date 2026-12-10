<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use \Bitrix\Main\Localization\Loc;
use \Bitrix\Main\Loader;

/**
 * @var CMain $APPLICATION
 * @var array $arResult
 */

$APPLICATION->SetTitle(Loc::getMessage('BICONNECTOR_SUPERSET_SOURCE_CONNECT_LIST_TITLE_MSGVER_1'));
\Bitrix\UI\Toolbar\Facade\Toolbar::deleteFavoriteStar();

\Bitrix\Main\UI\Extension::load([
	'ui.icons',
	'biconnector.apache-superset-analytics',
]);

/** @var \Bitrix\BIConnector\Superset\ExternalSource\Source[] $sourceList */
$sourceList = $arResult['SOURCE_LIST'];

?>

<div class="biconnector-superset-source-list">
	<?php
		foreach (array_values($sourceList) as $index => $source):
			$titleId = "biconnector-source-{$index}-title";
			$buttonId = "biconnector-source-{$index}-button";
			$connectedId = "biconnector-source-{$index}-connected";
			$unavailableId = "biconnector-source-{$index}-unavailable";
	?>
	<div class="biconnector-superset-source-list-card">
		<div class="biconnector-superset-source-list-card__content">
			<div class="biconnector-superset-source-list-card__icon">

				<?php
				$sourceCode = mb_strtolower($source->getCode());
				$image = htmlspecialcharsbx($source->getLogo() ?? "images/{$sourceCode}.svg");
				?>
				<div
					style="background: url('<?=$image?>'); width: 120px; height: 120px"
					class="biconnector-superset-source-list-card__icon_image"
					aria-hidden="true"
				></div>
			</div>
			<div class="biconnector-superset-source-list-card__desc">
				<h2
					class="biconnector-superset-source-list-card__desc-title"
					id="<?= $titleId ?>"
					title="<?= htmlspecialcharsbx($source->getTitle()) ?>"
				><?= htmlspecialcharsbx($source->getTitle()) ?></h2>
				<div class="biconnector-superset-source-list-card__desc-text"><?= htmlspecialcharsbx($source->getDescription()) ?></div>
			</div>
		</div>

		<?php
			if (!$source->isAvailable()):
		?>
		<div class="biconnector-superset-source-list-card__second-connect">
			<span hidden id="<?= $unavailableId ?>"><?=
				Loc::getMessage('BICONNECTOR_SUPERSET_SOURCE_CONNECT_LIST_UNAVAILABLE_TARIFF_ARIA')
			?></span>
			<button
				type="button"
				id="<?= $buttonId ?>"
				aria-labelledby="<?= $buttonId ?> <?= $titleId ?>"
				aria-describedby="<?= $unavailableId ?>"
				onclick="<?= $source->getOnClickConnectButtonScript() ?>"
				class="biconnector-superset-source-list-card__second-connect-button ui-btn-icon-lock ui-btn ui-btn-light-border ui-btn-base-light  ui-btn-no-caps ui-btn-round ui-btn-sm"
			>
				<span class="biconnector-superset-source-list-card__second-connect-button-text">
					<?= Loc::getMessage('BICONNECTOR_SUPERSET_SOURCE_CONNECT_LIST_ADD_CONNECTION_BUTTON_MSGVER_1') ?>
				</span>
			</button>
		</div>
		<?php
			elseif ($source->isConnected()):
		?>
		<div class="biconnector-superset-source-list-card__second-connect">
			<div class="biconnector-superset-source-list-card__second-connect-check-wrapper">
				<i
					class="biconnector-superset-source-list-card__second-connect-check ui-icon-set --circle-check"
					aria-hidden="true"
				></i>
			</div>
			<span hidden id="<?= $connectedId ?>"><?=
				Loc::getMessage('BICONNECTOR_SUPERSET_SOURCE_CONNECT_LIST_CONNECTED_ARIA')
			?></span>
			<button
				type="button"
				id="<?= $buttonId ?>"
				aria-labelledby="<?= $buttonId ?> <?= $titleId ?>"
				aria-describedby="<?= $connectedId ?>"
				onclick="<?= $source->getOnClickConnectButtonScript() ?>"
				class="biconnector-superset-source-list-card__second-connect-button ui-btn-icon-add ui-btn ui-btn-light-border ui-btn-no-caps ui-btn-round ui-btn-sm"
			>
				<span class="biconnector-superset-source-list-card__second-connect-button-text">
					<?= Loc::getMessage('BICONNECTOR_SUPERSET_SOURCE_CONNECT_LIST_ADD_CONNECTION_BUTTON_MSGVER_1') ?>
				</span>
			</button>
		</div>
		<?php
			else:
		?>
			<div class="biconnector-superset-source-list-card__first-connect">
				<button
					type="button"
					id="<?= $buttonId ?>"
					aria-labelledby="<?= $buttonId ?> <?= $titleId ?>"
					onclick="<?= $source->getOnClickConnectButtonScript() ?>"
					class="biconnector-superset-source-list-card__first-connect-button ui-btn ui-btn-sm ui-btn-success ui-btn-round ui-btn-no-caps"
				>
					<?= Loc::getMessage('BICONNECTOR_SUPERSET_SOURCE_CONNECT_LIST_ADD_FIRST_CONNECTION_BUTTON') ?>
				</button>
			</div>
		<?php
			endif;
		?>
	</div>
	<?php
		endforeach;
	?>
</div>

<script>
	BX.ready(() => {
		BX.BIConnector.SourceConnectList.Instance = new BX.BIConnector.SourceConnectList();
		BX.BIConnector.TrackingAnalyticsHandler.init();
	});
</script>
