<?php if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true): ?>
	<?php die(); ?>
<?php endif; ?>

<?php
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;
use Bitrix\Main\Localization\Loc;
use Bitrix\ImConnector\Connector;

/** @var array $arParams */
/** @var array $arResult */
/** @global \CMain $APPLICATION */
/** @global \CUser $USER */
/** @global \CDatabase $DB */
/** @var \CBitrixComponentTemplate $this */
/** @var string $templateName */
/** @var string $templateFile */
/** @var string $templateFolder */
/** @var string $componentPath */
/** @var \CBitrixComponent $component */

Loc::loadMessages(__FILE__);

if ($arParams['INDIVIDUAL_USE'] !== 'Y')
{
	$this->addExternalCss('/bitrix/components/bitrix/imconnector.settings/templates/.default/style.css');
	$this->addExternalJs('/bitrix/components/bitrix/imconnector.settings/templates/.default/script.js');
	Extension::load('ui.buttons');
	Extension::load('ui.hint');
	Extension::load('ui.alerts');
	Connector::initIconCss();
}

$placeholder = ' placeholder="' . Loc::getMessage('IMCONNECTOR_COMPONENT_SETTINGS_PLACEHOLDER') . '"';
$iconCode = Connector::getIconByConnector($arResult['CONNECTOR']);
$isConnected = $arResult['STATUS'] === true && empty($arResult['NEEDS_FINALIZE']);
?>

<script>
	window.YANDEXTRAVEL_OAUTH_TRUSTED_ORIGINS = <?= Json::encode($arResult['OAUTH_TRUSTED_ORIGINS'] ?? []) ?>;
	window.YANDEXTRAVEL_OAUTH_MESSAGES = <?= Json::encode([
		'failed' => Loc::getMessage('IMCONNECTOR_COMPONENT_YANDEXTRAVEL_AUTHORIZATION_FAILED'),
		'account_already_bound' => Loc::getMessage('IMCONNECTOR_COMPONENT_YANDEXTRAVEL_ACCOUNT_BUSY_REAUTHORIZE'),
	]) ?>;
</script>

	<form action="<?= $arResult['URL']['DELETE']; ?>" method="post" id="form_delete_<?= $arResult['CONNECTOR']; ?>">
		<input type="hidden" name="<?= $arResult['CONNECTOR']; ?>_form" value="true">
		<input type="hidden" name="<?= $arResult['CONNECTOR']; ?>_del" value="Y">
		<?= bitrix_sessid_post(); ?>
	</form>

	<?php
	// Finalizing (the portal test-connect and the inbound webhook subscription) rewrites the state of the
	// line, so it is reached only through this form: a POST carrying the session id, which a page on
	// another site cannot forge. The OAuth popup submits this form after successful authorization.
	?>
	<form action="<?= $arResult['URL']['SIMPLE_FORM_EDIT']; ?>" method="post" id="yandextravel_finalize_form">
		<input type="hidden" name="<?= $arResult['CONNECTOR']; ?>_form" value="true">
		<input type="hidden" name="<?= $arResult['CONNECTOR']; ?>_save" value="Y">
		<?= bitrix_sessid_post(); ?>
	</form>

<?php if (empty($arResult['PAGE'])): ?>
	<div class="imconnector-field-container">
		<?php if ($isConnected): ?>
			<div class="imconnector-field-section imconnector-field-section-social">
				<div class="imconnector-field-box">
					<div class="connector-icon ui-icon ui-icon-service-<?= $iconCode; ?>"><i></i></div>
				</div>
				<div class="imconnector-field-box">
					<div class="imconnector-field-main-subtitle">
						<?= Loc::getMessage('IMCONNECTOR_COMPONENT_YANDEXTRAVEL_CONNECTED'); ?>
					</div>
					<div class="imconnector-field-box-content">
						<?= Loc::getMessage('IMCONNECTOR_COMPONENT_YANDEXTRAVEL_CHANGE_ANY_TIME_MSGVER_1'); ?>
					</div>
					<div class="ui-btn-container">
						<a href="<?= $arResult['URL']['SIMPLE_FORM']; ?>" class="ui-btn ui-btn-primary show-preloader-button">
							<?= Loc::getMessage('IMCONNECTOR_COMPONENT_SETTINGS_CHANGE_SETTING'); ?>
						</a>
						<button class="ui-btn ui-btn-light-border"
								onclick="popupShow(<?= CUtil::PhpToJSObject($arResult['CONNECTOR']); ?>)">
							<?= Loc::getMessage('IMCONNECTOR_COMPONENT_SETTINGS_DISABLE'); ?>
						</button>
					</div>
				</div>
			</div>
		<?php elseif ($arResult['ACTIVE_STATUS'] === true): ?>
			<div class="imconnector-field-section imconnector-field-section-social">
				<div class="imconnector-field-box">
					<div class="connector-icon ui-icon ui-icon-service-<?= $iconCode; ?>"><i></i></div>
				</div>
				<div class="imconnector-field-box">
					<div class="imconnector-field-main-subtitle">
						<?= $arResult['NAME']; ?>
					</div>
					<div class="imconnector-field-box-content">
						<?= Loc::getMessage('IMCONNECTOR_COMPONENT_SETTINGS_SETTING_IS_NOT_COMPLETED'); ?>
					</div>
					<div class="ui-btn-container">
						<a href="<?= $arResult['URL']['SIMPLE_FORM']; ?>" class="ui-btn ui-btn-primary show-preloader-button">
							<?= Loc::getMessage('IMCONNECTOR_COMPONENT_SETTINGS_CONTINUE_WITH_THE_SETUP'); ?>
						</a>
						<button class="ui-btn ui-btn-light-border"
								onclick="popupShow(<?= CUtil::PhpToJSObject($arResult['CONNECTOR']); ?>)">
							<?= Loc::getMessage('IMCONNECTOR_COMPONENT_SETTINGS_DISABLE'); ?>
						</button>
					</div>
				</div>
			</div>
		<?php else: ?>
			<div class="imconnector-field-section imconnector-field-section-social imconnector-field-section-info">
				<div class="imconnector-field-box">
					<div class="connector-icon ui-icon ui-icon-service-<?= $iconCode; ?>"><i></i></div>
				</div>
				<div class="imconnector-field-box" data-role="more-info">
					<div class="imconnector-field-main-subtitle imconnector-field-section-main-subtitle">
						<?= Loc::getMessage('IMCONNECTOR_COMPONENT_YANDEXTRAVEL_INDEX_TITLE'); ?>
					</div>
					<div class="imconnector-field-box-content">
						<div class="imconnector-field-box-content-text-light">
							<?= Loc::getMessage('IMCONNECTOR_COMPONENT_YANDEXTRAVEL_INDEX_SUBTITLE_MSGVER_1'); ?>
						</div>

						<ul class="imconnector-field-box-content-text-items">
							<li class="imconnector-field-box-content-text-item"><?= Loc::getMessage('IMCONNECTOR_COMPONENT_YANDEXTRAVEL_INDEX_LIST_ITEM_1'); ?></li>
							<li class="imconnector-field-box-content-text-item"><?= Loc::getMessage('IMCONNECTOR_COMPONENT_YANDEXTRAVEL_INDEX_LIST_ITEM_2'); ?></li>
							<li class="imconnector-field-box-content-text-item"><?= Loc::getMessage('IMCONNECTOR_COMPONENT_YANDEXTRAVEL_INDEX_LIST_ITEM_3'); ?></li>
						</ul>

						<div class="imconnector-field-box-content-btn">
							<form action="<?= $arResult['URL']['SIMPLE_FORM']; ?>" method="post">
								<?php if ($arResult['CAN_USE_CONNECTION'] === true): ?>
									<input type="hidden" name="<?= $arResult['CONNECTOR']; ?>_form" value="true">
									<?= bitrix_sessid_post(); ?>
									<button class="ui-btn ui-btn-lg ui-btn-success ui-btn-round"
											type="submit"
											name="<?= $arResult['CONNECTOR']; ?>_active"
											value="<?= Loc::getMessage('IMCONNECTOR_COMPONENT_SETTINGS_TO_CONNECT'); ?>">
										<?= Loc::getMessage('IMCONNECTOR_COMPONENT_SETTINGS_TO_CONNECT'); ?>
									</button>
								<?php else: ?>
									<button class="ui-btn ui-btn-lg ui-btn-success ui-btn-round"
											onclick="BX.UI.InfoHelper.show('<?= $arResult['INFO_HELPER_LIMIT']; ?>'); return false;">
										<?= Loc::getMessage('IMCONNECTOR_COMPONENT_SETTINGS_TO_CONNECT'); ?>
									</button>
								<?php endif; ?>
							</form>
						</div>
					</div>
				</div>
			</div>
		<?php endif; ?>
	</div>

	<?php include 'messages.php'; ?>

	<?php if ($isConnected): ?>
		<?php include 'info.php'; ?>
	<?php elseif (empty($arResult['ACTIVE_STATUS'])): ?>
		<div class="imconnector-field-container">
			<div class="imconnector-field-section">
				<?php include 'connection-help.php'; ?>
			</div>
		</div>
	<?php endif; ?>
<?php else: ?>
	<div class="imconnector-field-container">
		<div class="imconnector-field-section imconnector-field-section-social">
			<div class="imconnector-field-box">
				<div class="connector-icon ui-icon ui-icon-service-<?= $iconCode; ?>"><i></i></div>
			</div>
			<div class="imconnector-field-box">
				<?php if (!$isConnected || empty($arResult['INFO_CONNECTION'])): ?>
					<div class="imconnector-field-main-subtitle">
						<?= Loc::getMessage('IMCONNECTOR_COMPONENT_YANDEXTRAVEL_CONNECT_TITLE_MSGVER_1'); ?>
					</div>
					<div class="imconnector-field-box-content">
						<?= Loc::getMessage('IMCONNECTOR_COMPONENT_YANDEXTRAVEL_CONNECT_STEP_NEW', [
							'#LINK_START#' => '<a class="imconnector-field-box-link" onclick="top.BX.Helper.show(\'redirect=detail&code=' . $arResult['HELPDESK_CODE'] . '\');">',
							'#LINK_END#' => '</a>',
						]); ?>
					</div>
				<?php else: ?>
					<div class="imconnector-field-main-subtitle">
						<?= Loc::getMessage('IMCONNECTOR_COMPONENT_YANDEXTRAVEL_CONNECTED'); ?>
					</div>
					<div class="imconnector-field-box-content">
						<?= Loc::getMessage('IMCONNECTOR_COMPONENT_YANDEXTRAVEL_FINAL_FORM_DESCRIPTION_MSGVER_1'); ?>
					</div>
				<?php endif; ?>
			</div>
		</div>

		<?php include 'messages.php'; ?>

		<?php if (!empty($arResult['DUPLICATE_OWNER'])): ?>
			<div class="imconnector-field-container">
				<div class="imconnector-field-section">
					<div class="ui-alert ui-alert-warning ui-alert-icon-warning">
						<span class="ui-alert-message"><?= !empty($arResult['DUPLICATE_LINES'])
							? Loc::getMessage('IMCONNECTOR_COMPONENT_YANDEXTRAVEL_ACCOUNT_ON_OTHER_LINE', [
								'#LINES#' => htmlspecialcharsbx(implode(', ', (array)$arResult['DUPLICATE_LINES'])),
							])
							: Loc::getMessage('IMCONNECTOR_COMPONENT_YANDEXTRAVEL_ACCOUNT_ON_HIDDEN_LINE')
						; ?></span>
					</div>
					<?php
					// The move takes the account off the other line, so it is offered only while there is a
					// line the user may act on. Nothing left to name means nothing they may free either, and
					// the button would only come back with a refusal.
					?>
					<?php if (!empty($arResult['DUPLICATE_LINES'])): ?>
						<form action="<?= $arResult['URL']['SIMPLE_FORM_EDIT']; ?>" method="post" style="margin-top: 12px;">
							<input type="hidden" name="<?= $arResult['CONNECTOR']; ?>_form" value="true">
							<?= bitrix_sessid_post(); ?>
							<button class="ui-btn ui-btn-primary"
									type="submit"
									name="<?= $arResult['CONNECTOR']; ?>_switch"
									value="Y">
								<?= Loc::getMessage('IMCONNECTOR_COMPONENT_YANDEXTRAVEL_SWITCH_BUTTON'); ?>
							</button>
						</form>
					<?php endif; ?>
				</div>
			</div>
		<?php endif; ?>

		<?php
		// One line == one Yandex account. Connecting is just OAuth: after authorization the component
		// finalizes automatically (testConnect + inbound webhook subscription). Any failure is shown
		// via messages.php above; the same button re-authorizes (e.g. with another account).
		?>
		<div class="imconnector-field-container">
			<div class="imconnector-field-section">
				<div class="imconnector-field-main-title">
					<?= Loc::getMessage('IMCONNECTOR_COMPONENT_YANDEXTRAVEL_AUTHORIZATION') ?>
				</div>
				<div class="imconnector-field-box">
					<div class="imconnector-field-box-content">
						<?= Loc::getMessage('IMCONNECTOR_COMPONENT_YANDEXTRAVEL_LOG_IN_OAUTH') ?>
					</div>
				</div>
				<?php if (!empty($arResult['FORM']['authorization_url'])): ?>
					<div class="imconnector-field-social-connector">
						<div class="connector-icon ui-icon ui-icon-service-<?= $iconCode ?> imconnector-field-social-connector-icon"><i></i></div>
						<div class="ui-btn ui-btn-light-border"
							onclick="return openYandextravelOAuthPopup('<?= htmlspecialcharsbx(CUtil::JSEscape($arResult['FORM']['authorization_url'])) ?>');">
							<?= Loc::getMessage('IMCONNECTOR_COMPONENT_YANDEXTRAVEL_OAUTH_BUTTON') ?>
						</div>
					</div>
				<?php endif; ?>
			</div>
		</div>

		<?php if ($isConnected && !empty($arResult['INFO_CONNECTION'])): ?>
			<?php include 'info.php'; ?>
		<?php endif; ?>
	</div>
<?php endif; ?>
