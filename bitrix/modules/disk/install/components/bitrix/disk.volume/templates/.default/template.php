<?php
if(!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED!==true) die();
/** @var array $arParams */
/** @var array $arResult */
/** @global CMain $APPLICATION */
/** @global CUser $USER */
/** @global CDatabase $DB */
/** @var CBitrixComponentTemplate $this */
/** @var string $templateName */
/** @var string $templateFile */
/** @var string $templateFolder */
/** @var string $componentPath */
/** @var \Bitrix\Disk\Internals\BaseComponent $component */
/** @var \CDiskVolumeComponent $component */

use Bitrix\Disk\Internal\Ui\FilesTerminology;
use Bitrix\Main\Localization\Loc;
use Bitrix\UI\Buttons\AirButtonStyle;
use Bitrix\UI\Buttons\Button;
use Bitrix\UI\Buttons\Color;
use Bitrix\UI\Buttons\Size;

\Bitrix\Main\UI\Extension::load(["ui.buttons",]);

Loc::loadMessages(__FILE__);

include_once("head.php");

if (!empty($arResult['ERROR_MESSAGE']))
{
	return;
}


$filterIdsTrashCan = array();
$filterIdsStorage = array();

$workerInProcesTrashCan = false;
$workerInProcesUnnecessaryVersion = false;

if ($arResult['TrashCan']['FILE_COUNT'] > 0)
{
	foreach($arResult['TrashCan']['LIST'] as $row)
	{
		$filterIdsTrashCan[] = $row['ID'];
	}
	$workerInProcesTrashCan = ($arResult['TrashCan']['WORKER_COUNT_DROP_TRASHCAN'] > 0);
}
if ($arResult['Storage']['FILE_COUNT'] > 0)
{
	foreach($arResult['Storage']['LIST'] as $row)
	{
		$filterIdsStorage[] = $row['ID'];
	}
	$workerInProcesUnnecessaryVersion = ($arResult['Storage']['WORKER_COUNT_DROP_UNNECESSARY_VERSION'] > 0);
}

?>
<div id="bx-disk-volume-main-block" class="disk-volume-wrap <? if ($arResult['QUEUE_RUNNING']): ?>disk-volume-running<? endif; ?>">
<?

	if($arResult['DISK_EMPTY'])
	{
		?>
		<div id="bx-disk-volume-starter" class="disk-volume-container">
			<div class="disk-volume-left-block">
				<h1 class="disk-volume-main-title"><?= Loc::getMessage('DISK_VOLUME_START_TITLE')?></h1>
				<div id="disk-volume-description" class="disk-volume-text">
					<div class="disk-volume-item"><?= Loc::getMessage('DISK_VOLUME_START_FILES_NONE'); ?></div>
					<div class="disk-volume-item"><?= FilesTerminology::getMessage('DISK_VOLUME_START_COMMENT_EXPERT'); ?></div>
				</div>
			</div>
			<div class="disk-volume-right-block">
				<div class="disk-volume-logo-main" aria-hidden="true"></div>
			</div>
		</div>
		<?
	}
	elseif(!$arResult['DATA_COLLECTED'] || $arResult['QUEUE_RUNNING'])
	{
		?>
		<div id="bx-disk-volume-starter" class="disk-volume-container">
			<div class="disk-volume-left-block">
				<h1 class="disk-volume-main-title"><?= Loc::getMessage('DISK_VOLUME_START_TITLE')?></h1>
				<div id="disk-volume-description" class="disk-volume-text">
					<div class="disk-volume-item"><?= Loc::getMessage('DISK_VOLUME_START_COMMENT'); ?></div>
					<div class="disk-volume-item"><?= FilesTerminology::getMessage('DISK_VOLUME_START_COMMENT_EXPERT'); ?></div>
				</div>
			</div>
			<div class="disk-volume-right-block">
				<div class="disk-volume-logo-main" aria-hidden="true"></div>
			</div>
		</div>
		<div id="bx-disk-volume-buttons" class="disk-volume-button-container --with-top-border --center">
			<?=
				(new Button([
					'text' => Loc::getMessage("DISK_VOLUME_MEASURE_DATA"),
					'className' => 'disk-volume-button-margin-top',
					'air' => true,
					'style' => AirButtonStyle::FILLED,
					'color' => Color::PRIMARY,
					'size' => Size::LARGE,
				]))
					->addAttribute('id', 'bx-disk-volume-link-measure')
					->render(false)
			?>
		</div>

		<div id="bx-disk-volume-process" class="disk-volume-container disk-volume-wrap-state">
			<h1 id="bx-disk-volume-process-title" class="disk-volume-title" tabindex="-1"><?= Loc::getMessage('DISK_VOLUME_MEASURE_TITLE')?></h1>
			<div id="bx-disk-volume-loader" class="disk-volume-loader">
				<div class="disk-volume-loader-logo" aria-hidden="true"></div>
				<svg class="disk-volume-circular" viewBox="25 25 50 50" aria-hidden="true" focusable="false">
					<circle class="disk-volume-path" cx="50" cy="50" r="20" fill="none" stroke-miterlimit="10"/>
				</svg>
			</div>
			<div id="bx-disk-volume-loader-progress-bar" class="disk-volume-loader-progress-bar"
				role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"
				aria-label="<?= htmlspecialcharsbx(Loc::getMessage('DISK_VOLUME_MEASURE_PROGRESS_ARIA_LABEL')) ?>">
				<div class="disk-volume-loader-progress-bar-number" aria-hidden="true">0%</div>
				<div class="disk-volume-loader-progress-bar-line">
					<div class="disk-volume-loader-progress-bar-line-active"></div>
				</div>
			</div>
			<div class="disk-volume-info" >
				<?= Loc::getMessage("DISK_VOLUME_MEASURE_PROCESS"); ?>
				<button type="button" id="bx-disk-volume-process-cancel" class="disk-volume-cancel-link" >
					<?= Loc::getMessage('DISK_VOLUME_CANCEL') ?>
				</button>
			</div>
		</div>
		<?
	}
	else
	{
		if ($arResult["ADMIN_MODE"])
		{
			?>
			<div class="disk-volume-header-container">
				<div class="disk-volume-header-icon disk-volume-header-icon-default-disk"></div>
				<div class="disk-volume-header-block">
					<div class="disk-volume-header-title"><?= Loc::getMessage("DISK_VOLUME_DISK_B24") ?></div>
					<div id="bx-disk-volume-total-disk-size" class="disk-volume-header-amount-info">
						<? if ($arResult['TOTAL_FILE_SIZE'] > 0): ?>
							<?= Loc::getMessage("DISK_VOLUME_DISK_TOTAL_USEAGE", array('#FILE_SIZE#' => $arResult['TOTAL_FILE_SIZE_FORMAT'])) ?>
						<? endif; ?>
					</div>
					<div id="bx-disk-volume-total-disk-count" class="disk-volume-header-amount-info">
						<? if ($arResult['TOTAL_FILE_COUNT'] > 0): ?>
							<?= Loc::getMessage("DISK_VOLUME_DISK_TOTAL_COUNT", array('#FILE_COUNT#' => $arResult['TOTAL_FILE_COUNT'])) ?>
						<? endif; ?>
					</div>
				</div>
			</div>
			<?
		}
		else
		{
			?>
			<div class="disk-volume-header-container">
				<div class="disk-volume-header-block">
					<div class="disk-volume-header-title"><?= $arResult['Storage']['TITLE']; ?></div>
					<div id="bx-disk-volume-total-disk-size" class="disk-volume-header-amount-info">
						<? if ($arResult['TOTAL_FILE_SIZE'] > 0): ?>
							<?= Loc::getMessage("DISK_VOLUME_DISK_TOTAL_USEAGE", array('#FILE_SIZE#' => $arResult['TOTAL_FILE_SIZE_FORMAT'])) ?>
						<? endif; ?>
					</div>
					<div id="bx-disk-volume-total-disk-count" class="disk-volume-header-amount-info">
						<? if ($arResult['TOTAL_FILE_COUNT'] > 0): ?>
							<?= Loc::getMessage("DISK_VOLUME_DISK_TOTAL_COUNT", array('#FILE_COUNT#' => $arResult['TOTAL_FILE_COUNT'])) ?>
						<? endif; ?>
					</div>
				</div>
			</div>
			<?
		}

		if ($arResult["ADMIN_MODE"])
		{
			$plotIndicatorId = 'MODULES';
		}
		else
		{
			$plotIndicatorId = \Bitrix\Disk\Volume\FileType::getIndicatorId();
		}

		if (count($arResult[$plotIndicatorId]['LIST']) > 0)
		{
			?>
			<div
				class="bx-disk-interface-percent-diagram"
				role="img"
				aria-labelledby="bx-disk-volume-usage-legend-title"
			>
			<?
			if ($arResult['ONLY_DISK_MODE'])
			{
				$sizeField = 'DISK_SIZE';
			}
			else
			{
				$sizeField = 'FILE_SIZE';
			}
			$pp = 0;
			$tt = 0;
			$legend = array();
			foreach ($arResult[$plotIndicatorId]['LIST'] as $inx => $row)
			{
				if ($row[$sizeField] <= 0)
				{
					continue;
				}
				$step = $component->paletteStep($arResult['ADMIN_MODE'] ? $row['INDICATOR'] : $row['TYPE_FILE']);
				$width = ($row['PERCENT'] > .1 ? $row['PERCENT'].'' : '0');
				$percent = ($row['PERCENT'] < .1 ? '&lt; 0.1%' : $row['PERCENT'].'%');
				$title = $row['TITLE']." ".$row["{$sizeField}_FORMAT"]." ({$percent})";
				$alt = $row["{$sizeField}_FORMAT"]." ({$percent})";

				$pp += $row['PERCENT'];
				$tt += $row[$sizeField];

				$legend["$inx"] = array(
					'step' => $step,
					'title' => $row['TITLE'],
					'alt' => $alt,
				);
				?>
				<div
					class="bx-disk-interface-percent-part --c<?= $step ?>"
					style="flex:<?= $width ?>;"
					title="<?= $title ?>"
					aria-hidden="true"
				></div>
				<?
			}
			if (isset($arResult[$plotIndicatorId]['OTHER']))
			{
				$row = $arResult[$plotIndicatorId]['OTHER'];
				$step = $component->paletteStep('other', true);
				$width = ($row['PERCENT'] > .1 ? $row['PERCENT'].'' : '0');
				$percent = ($row['PERCENT'] < .1 ? '&lt; 0.1%' : $row['PERCENT'].'%');
				$title = $row['TITLE']." ".$row['DISK_SIZE_FORMAT']." ({$percent})";
				$alt = $row['DISK_SIZE_FORMAT']." ({$percent})";
				if ($arResult['ONLY_DISK_MODE'])
				{
					$pp += $row['PERCENT'];
					$tt += $row['DISK_SIZE'];
				}
				else
				{
					$pp += $row['PERCENT'];
					$tt += $row['FILE_SIZE'];
				}
				?>
				<div
					class="bx-disk-interface-percent-part --c<?= $step ?>"
					style="flex:<?= $width ?>;"
					title="<?= $title ?>"
					aria-hidden="true"
				></div>
				<?
				$legend['other'] = array(
					'step' => $step,
					'title' => $row['TITLE'],
					'alt' => $alt,
				);
			}
			?>
			</div>
			<!--<?
				echo "\n". $pp;
				echo "\n". $tt;
				echo "\n". \Cfile::FormatSize($tt);
			?>-->
			<div class="bx-disk-interface-percent-legend">
				<div id="bx-disk-volume-usage-legend-title" class="bx-disk-interface-percent-legend-title">
					<?= Loc::getMessage('DISK_VOLUME_DISK_USAGE'); ?>
				</div>
				<ul
					class="bx-disk-interface-percent-legend-list"
					role="list"
					aria-labelledby="bx-disk-volume-usage-legend-title"
				>
				<?
				foreach ($legend as $row)
				{
					?>
					<li class="bx-disk-interface-percent-legend-part">
						<span
							class="bx-disk-interface-percent-legend-part-circle --c<?= $row['step'] ?>"
							aria-hidden="true"
						></span>
						<span class="bx-disk-interface-percent-legend-part-text"><?= $row['title'] ?></span>
						<span class="disk-volume-visually-hidden"><?= ' ' . $row['alt'] ?></span>
					</li>
					<?
				}
				?>
				</ul>
			</div>
			<?
		}


		if ($arResult['DROP_TOTAL_COUNT'] > 0)
		{
			?>
			<h1 class="disk-volume-title"><?= Loc::getMessage('DISK_VOLUME_MAY_DROP_TITLE') ?></h1>
			<div class="disk-volume-space-amount">
				<span id="bx-disk-volume-drop-size-digit"><?= $arResult['DROP_TOTAL_SIZE_DIGIT'] ?></span>
				<span id="bx-disk-volume-drop-size-units" class="disk-volume-space-amount-item"><?= $arResult['DROP_TOTAL_SIZE_UNITS'] ?></span>
			</div>
			<? if($arResult['DROP_TOTAL_SIZE'] == 0): ?>
				<div class="disc-volume-file-count">(<?= Loc::getMessage('DISK_VOLUME_COUNT', array('#FILE_COUNT#' => $arResult['DROP_TOTAL_COUNT']))?>)</div>
			<? endif; ?>
			<div class="disc-volume-notice"><?= Loc::getMessage("DISK_VOLUME_MAY_DROP"); ?></div>
			<div class="disk-volume-button-container --center">
				<div id="disc-volume-space-selector" class="disc-volume-space-entity-container">
					<? if ($arResult['DROP_UNNECESSARY_VERSION_COUNT'] > 0): ?>
						<div id="disc-volume-space-unnecessaryVersion" data-checked="N" data-type="unnecessaryVersion" class="disc-volume-space-entity-block <?
										if ($workerInProcesUnnecessaryVersion): ?>disc-volume-space-entity-block-inprocess<? endif ?>"
							role="checkbox" tabindex="0" aria-checked="false"
							<? if ($workerInProcesUnnecessaryVersion): ?>aria-disabled="true"<? endif ?>
							aria-labelledby="disc-volume-space-unnecessaryVersion-title"
							aria-describedby="bx-disk-volume-total-unnecessary-format disc-volume-space-unnecessaryVersion-note">
							<div class="disc-volume-space-entity-checkbox" aria-hidden="true"></div>
							<div class="disc-volume-space-entity-inprocess" aria-hidden="true">
								<svg class="disc-volume-circular" viewBox="25 25 50 50" focusable="false">
									<circle class="disc-volume-circular-path" cx="50" cy="50" r="20"  stroke-miterlimit="10"></circle>
									<circle class="disc-volume-circular-inner-path" cx="50" cy="50" r="20"  stroke-miterlimit="10" ></circle>
								</svg>
							</div>
							<div class="disc-volume-space-entity-image disc-volume-space-entity-image-shredder"
								aria-hidden="true"></div>
							<div class="disc-volume-space-entity-inner">
								<div id="disc-volume-space-unnecessaryVersion-title" class="disc-volume-space-text"><?= Loc::getMessage('DISK_VOLUME_MAY_DROP_UNNECESSARY_VERSION') ?></div>
								<div id="bx-disk-volume-total-unnecessary-format" class="disc-volume-space-text-grey">
									<?= $arResult['DROP_UNNECESSARY_VERSION_FORMAT'] ?>
									<? if($arResult['DROP_UNNECESSARY_VERSION'] == 0): ?>
										(<?= Loc::getMessage('DISK_VOLUME_COUNT', array('#FILE_COUNT#' => $arResult['DROP_UNNECESSARY_VERSION_COUNT']))?>)
									<? endif; ?>
								</div>
								<div class="disc-volume-notice-small disk-volume-hint" data-hint="unnecessary_version"><span id="disc-volume-space-unnecessaryVersion-note"><?= Loc::getMessage('DISK_VOLUME_MAY_DROP_UNNECESSARY_VERSION_NOTE') ?></span></div>
							</div>
						</div>
					<? endif ?>

					<? if ($arResult['DROP_TRASHCAN_COUNT'] > 0): ?>
						<div id="disc-volume-space-trashCan" data-checked="N" data-type="trashcan" class="disc-volume-space-entity-block <?
									if ($workerInProcesTrashCan): ?>disc-volume-space-entity-block-inprocess<? endif ?>"
							role="checkbox" tabindex="0" aria-checked="false"
							<? if ($workerInProcesTrashCan): ?>aria-disabled="true"<? endif ?>
							aria-labelledby="disc-volume-space-trashCan-title"
							aria-describedby="bx-disk-volume-total-trashcan-format disc-volume-space-trashCan-note">
							<div class="disc-volume-space-entity-checkbox" aria-hidden="true"></div>
							<div class="disc-volume-space-entity-inprocess" aria-hidden="true">
								<svg class="disc-volume-circular" viewBox="25 25 50 50" focusable="false">
									<circle class="disc-volume-circular-path" cx="50" cy="50" r="20"  stroke-miterlimit="10"/>
									<circle class="disc-volume-circular-inner-path" cx="50" cy="50" r="20"  stroke-miterlimit="10"/>
								</svg>
							</div>
							<div class="disc-volume-space-entity-image disc-volume-space-entity-image-basket"
								aria-hidden="true"></div>
							<div class="disc-volume-space-entity-inner">
								<div id="disc-volume-space-trashCan-title" class="disc-volume-space-text"><?= Loc::getMessage('DISK_VOLUME_MAY_DROP_TRASHCAN') ?></div>
								<div  id="bx-disk-volume-total-trashcan-format" class="disc-volume-space-text-grey">
									<?= $arResult['DROP_TRASHCAN_FORMAT'] ?>
									<? if($arResult['DROP_TRASHCAN'] == 0): ?>
										(<?= Loc::getMessage('DISK_VOLUME_COUNT', array('#FILE_COUNT#' => $arResult['DROP_TRASHCAN_COUNT']))?>)
									<? endif; ?>
								</div>
								<div class="disc-volume-notice-small disk-volume-hint" data-hint="dropped_trashcan"><span id="disc-volume-space-trashCan-note"><?= Loc::getMessage('DISK_VOLUME_MAY_DROP_TRASHCAN_NOTE') ?></span></div>
							</div>
						</div>
					<? endif ?>
				</div>

				<div class="disk-volume-button-container">
					<?=
					(new Button([
						'text' => Loc::getMessage("DISK_VOLUME_RUN_CLEANER"),
						'air' => true,
						'style' => AirButtonStyle::FILLED,
						'color' => Color::PRIMARY,
						'size' => Size::LARGE,
					]))
						->addAttribute('id', 'bx-disk-volume-link-run-cleaner')
						->addClass('disc-volume-button')
						->setDisabled(true)
						->render(false)
					;
					?>
				</div>

				<div id="bx-disk-volume-space-live" class="disc-volume-notice-small"
					aria-live="polite" aria-atomic="true">
					<span id="bx-disk-volume-space" style="height:0;display:none">
						<span id="bx-disk-volume-space-amount" class="disk-volume-space-amount-small"></span>
						<?= Loc::getMessage('DISK_VOLUME_AVAILABLE_SPACE'); ?>
					</span>
				</div>
			</div>
			<?
		}
		else
		{
			?>
			<h1 class="disk-volume-title"><?= Loc::getMessage('DISK_VOLUME_MAY_DROP_TITLE') ?></h1>
			<div class="disk-volume-space-amount">
				<?= $arResult['DROP_TOTAL_SIZE_DIGIT'] ?>
				<span class="disk-volume-space-amount-item"><?= $arResult['DROP_TOTAL_SIZE_UNITS'] ?></span>
			</div>
			<div class="disc-volume-notice"><?= Loc::getMessage("DISK_VOLUME_CANNT_DROP"); ?></div>
			<div class="disk-volume-button-container --center">
				<?=
				(new Button([
					'text' => Loc::getMessage("DISK_VOLUME_MEASURE_DATA_REPEAT"),
					'tag' => 'a',
					'link' => $component->getActionUrl(array('reload' => 'Y', 'action' => $component::ACTION_DEFAULT)),
					'air' => true,
					'style' => AirButtonStyle::OUTLINE,
					'color' => Color::LIGHT_BORDER,
					'size' => Size::LARGE,
				]))
					->addClass('disk-volume-reload-link')
					->render(false);
				?>
			</div>
			<?
		}
	}

?>
</div>

<script>
	BX(function () {

		var drop = {trashcan: false, unnecessaryVersion: false},
			startMeasureButton = BX('bx-disk-volume-link-measure'),
			buttonRunCleaner = BX('bx-disk-volume-link-run-cleaner'),
			spaceLabel = BX('bx-disk-volume-space'),
			spaceAmountLabel = BX('bx-disk-volume-space-amount'),
			spaceSelectorUnnecessaryVersion = BX('disc-volume-space-unnecessaryVersion'),
			spaceSelectorTrashCan = BX('disc-volume-space-trashCan');

		BX.bind(startMeasureButton, 'click', BX.proxy(BX.Disk.measureManager.repeatMeasure, BX.Disk.measureManager));

		BX.bind(BX('bx-disk-volume-process-cancel'), 'click', function(e)
		{
			BX.Disk.measureManager.stopQueue();

			BX.removeClass(buttonRunCleaner, 'ui-btn-wait');
			BX.removeClass(startMeasureButton, 'ui-btn-wait');

			BX.Disk.showActionModal({
				text: BX.message('DISK_VOLUME_PERFORMING_CANCEL_MEASURE'),
				showLoaderIcon: true,
				autoHide: false
			});

			BX.Disk.measureManager.callAction({
				action: '<?= $component::ACTION_PURIFY ?>',
				queueStop: 'Y',
				doNotShowModalAlert: true,
				//doNotFollowRedirect: true,
				after: function(){
					BX.Disk.measureManager.progressBarHide();

					BX.removeClass(buttonRunCleaner, 'ui-btn-wait');
					BX.removeClass(startMeasureButton, 'ui-btn-wait');
					startMeasureButton.disabled = false;

					BX.addClass(spaceSelectorUnnecessaryVersion, 'disc-volume-space-entity-block-inprocess');
					BX.addClass(spaceSelectorTrashCan, 'disc-volume-space-entity-block-inprocess');

					var w = BX.PopupWindowManager.getCurrentPopup();
					if (w) {
						w.close();
						w.destroy();
					}
				}
			});

			return BX.PreventDefault(e);
		});



		BX.Disk.measureManager.amount.DROP_TRASHCAN_FORMAT = '<?= $arResult['DROP_TRASHCAN_FORMAT'] ?>';
		BX.Disk.measureManager.amount.DROP_UNNECESSARY_VERSION_FORMAT = '<?= $arResult['DROP_UNNECESSARY_VERSION_FORMAT'] ?>';
		BX.Disk.measureManager.amount.DROP_TOTAL_SIZE_FORMAT = '<?= $arResult['DROP_TOTAL_SIZE_FORMAT'] ?>';


		function toggleSpaceBlock(block)
		{
			var inProcess = BX.hasClass(block, 'disc-volume-space-entity-block-inprocess');
			if(inProcess)
			{
				return;
			}

			var checked = (BX.data(block, 'checked') === 'Y');
			var type = BX.data(block, 'type');
			if(checked)
			{
				drop[type] = false;
				BX.data(block, 'checked', 'N');
				block.setAttribute('aria-checked', 'false');
				BX.removeClass(block, 'disc-volume-space-entity-checkbox-active');
			}
			else
			{
				drop[type] = true;
				BX.data(block, 'checked', 'Y');
				block.setAttribute('aria-checked', 'true');
				BX.addClass(block, 'disc-volume-space-entity-checkbox-active');
			}
			if(drop.unnecessaryVersion || drop.trashcan)
			{
				BX.Dom.removeClass(buttonRunCleaner, 'ui-btn-disabled');
				BX.Dom.attr(buttonRunCleaner, 'disabled', null);
			}
			else
			{
				BX.Dom.addClass(buttonRunCleaner, 'ui-btn-disabled');
				BX.Dom.attr(buttonRunCleaner, 'disabled', true);
			}

			if(drop.unnecessaryVersion || drop.trashcan)
			{
				if(drop.unnecessaryVersion && drop.trashcan)
				{
					spaceAmountLabel.innerHTML = BX.Disk.measureManager.amount.DROP_TOTAL_SIZE_FORMAT;
				}
				else if(drop.unnecessaryVersion)
				{
					spaceAmountLabel.innerHTML = BX.Disk.measureManager.amount.DROP_UNNECESSARY_VERSION_FORMAT;
				}
				else if(drop.trashcan)
				{
					spaceAmountLabel.innerHTML = BX.Disk.measureManager.amount.DROP_TRASHCAN_FORMAT;
				}
				if(spaceLabel.style.display !== "block")
				{
					spaceLabel.style.height = 0;
					spaceLabel.style.opacity = 0;
					spaceLabel.style.display = "block";

					setTimeout(function (){
						spaceLabel.style.opacity = 1;
						spaceLabel.style.height = spaceLabel.scrollHeight + "px";
					}, 10);
				}
			}
			else
			{
				spaceLabel.style.opacity = 0;
				spaceLabel.style.height = 0;

				setTimeout( function(){
					spaceLabel.style.display = "none";
				}, 10);
			}
		}

		function setSpaceBlockInProcess(block, inProcess)
		{
			if (!block)
			{
				return;
			}

			if (inProcess)
			{
				BX.addClass(block, 'disc-volume-space-entity-block-inprocess');
				block.setAttribute('aria-disabled', 'true');
			}
			else
			{
				BX.removeClass(block, 'disc-volume-space-entity-block-inprocess');
				block.removeAttribute('aria-disabled');
			}
		}

		BX.bindDelegate(
			BX('disc-volume-space-selector'),
			'click',
			{className: 'disc-volume-space-entity-block'},
			function()
			{
				toggleSpaceBlock(this);
			}
		);

		// the cards are checkboxes built of divs, so the keys a checkbox answers to are handled here
		BX.bind(BX('disc-volume-space-selector'), 'keydown', function(e)
		{
			if (!BX.hasClass(e.target, 'disc-volume-space-entity-block'))
			{
				return;
			}
			if ((e.key === ' ' || e.key === 'Spacebar' || e.key === 'Enter') && !e.repeat)
			{
				e.preventDefault();
				toggleSpaceBlock(e.target);
			}
		});

		BX.bind(buttonRunCleaner, 'click', function()
		{
			if(drop.unnecessaryVersion || drop.trashcan)
			{
				var param = {};
				if(drop.unnecessaryVersion)
				{
					param.deleteUnnecessaryVersion = 'Y';
					param.metric = BX.Disk.measureManager.getMetricMark('GLOBAL_UNNECESSARY_CLEAN');
				}

				<? if(count($filterIdsTrashCan) > 0): ?>param.filterIdsTrashCan = [<?= implode(',', $filterIdsTrashCan); ?>];<? endif ?>
				if(drop.trashcan)
				{
					param.emptyTrashcan = 'Y';
					param.metric1 = BX.Disk.measureManager.getMetricMark('GLOBAL_TRASHCAN_CLEAN');
				}

				<? if(count($filterIdsStorage) > 0): ?>param.filterIdsStorage = [<?= implode(',', $filterIdsStorage); ?>];<? endif ?>
				<? if($arResult['STORAGE_ID'] > 0): ?>param.storageId = '<?= $arResult['STORAGE_ID'] ?>';<? endif ?>

				BX.addClass(startMeasureButton, 'ui-btn-wait');
				BX.addClass(buttonRunCleaner, 'ui-btn-wait');
				buttonRunCleaner.disabled = true;
				buttonRunCleaner.setAttribute('aria-busy', 'true');

				BX.Disk.measureManager.callAction(BX.merge(
					{
						'action': '<?= $component::ACTION_SETUP_CLEANER_JOB ?>',
						'after': function () {
							buttonRunCleaner.disabled = false;
							buttonRunCleaner.removeAttribute('aria-busy');
							buttonRunCleaner.focus();
							BX.removeClass(startMeasureButton, 'ui-btn-wait');
							BX.removeClass(buttonRunCleaner, 'ui-btn-wait');
							if (param.deleteUnnecessaryVersion === 'Y')
							{
								setSpaceBlockInProcess(spaceSelectorUnnecessaryVersion, true);
							}
							if (param.emptyTrashcan === 'Y')
							{
								setSpaceBlockInProcess(spaceSelectorTrashCan, true);
							}
						}
					},
					param
				));
			}
		});


		BX.addCustomEvent(window, "OnDiskVolumeStepperFinished", function(){
			var blockInProcess = BX.findChildrenByClassName(BX('bx-disk-volume-main-block'), 'disc-volume-space-entity-block-inprocess');
			for (var i in blockInProcess)
			{
				setSpaceBlockInProcess(blockInProcess[i], false);
			}
		});

	});
</script>
