<?php

/** @var $this CBitrixComponentTemplate */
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
/** @var BaseComponent $component */

use Bitrix\Disk\Config\Feature\VibeofficeEarlyTransportRecoveryFlag;
use Bitrix\Disk\Internals\BaseComponent;
use Bitrix\Main\Config\Feature;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var array $arResult */
Extension::load([
	'ui.design-tokens',
	'ui.fonts.opensans',
	'disk',
	// Phase P2 helper bundle: it loads `api.js` itself by `openConfig.urls.api_js`
	// and exposes `BX.Disk.Editor.Vibeoffice`.
	'disk.editor-vibeoffice',
	// Serves the wrapper: the popup of the access and the rename of the object.
	'disk.document-header',
	// Realtime available-session counter. The limit is global per portal (shared
	// RestrictionManager / restriction log), so this engine-agnostic extension is reused
	// as-is: loading it subscribes to the pull tag and seeds DocumentEditSessionLimit.
	'disk.onlyoffice-session-restrictions',
	'main.loader',
	'pull.client',
	'ui.buttons',
	'ui.buttons.icons',
	'ui.icons.b24',
	'ui.notification',
	'popup',
	'ui.dialogs.messagebox',
	'disk.url-cleaner',
]);

$isSignPlaceholdersEnabled = ($arResult['SIGN_PLACEHOLDERS_ENABLED'] ?? false) === true;
if ($isSignPlaceholdersEnabled)
{
	Extension::load('sign.v2.b2e.placeholders-widget');
}

$containerId = 'editorForm' . $this->randString();
$openingNotice = (string)Loc::getMessage('DISK_FILE_EDITOR_VIBEOFFICE_OBJECT_LOCK_OPENING_NOTICE');
$viewOnlyByFormat = ($arResult['VO_OPEN_REFUSAL']['VIEW_ONLY_BY_FORMAT'] ?? false) === true;
$capacityFallback = ($arResult['VO_OPEN_REFUSAL']['CAPACITY_FALLBACK'] ?? false) === true;
$capacityRetry = $capacityFallback ? ($arResult['CAPACITY_RETRY_URL'] ?? null) : null;
if (!is_string($capacityRetry) || preg_match('#^/(?!/)[^\\\\\x00-\x20\x7F]*$#D', $capacityRetry) !== 1)
{
	$capacityRetry = null;
}
$showFormatViewOnlyNotice = $viewOnlyByFormat && empty($arResult['HEADER_COMPOSITION']['editRefusal']);

$GLOBALS['APPLICATION']->SetTitle($arResult['OBJECT']['NAME']);
?>
<div
	data-id="<?= $containerId ?>-wrapper"
	data-testid="disk-vibeoffice"
	data-document-session-id="<?= (int)$arResult['DOCUMENT_SESSION']['ID'] ?>"
>
	<?php if ($capacityFallback): ?>
		<div class="disk-fe-office-header" data-testid="disk-vibeoffice-capacity-fallback" role="status">
			<span><?= htmlspecialcharsbx((string)Loc::getMessage(
				$arResult['VO_OPEN_REFUSAL']['NOTICE_MESSAGE'] ?? 'DISK_FILE_EDITOR_VIBEOFFICE_NO_CAPACITY_EDIT_TITLE'
			)) ?></span>
			<?php if ($capacityRetry !== null): ?>
				<?php
				$retryLabel = htmlspecialcharsbx(
					(string)Loc::getMessage('DISK_FILE_EDITOR_VIBEOFFICE_NO_CAPACITY_RETRY'),
				);
				$retryPost = $arResult['CAPACITY_RETRY_POST'] ?? null;
				?>
				<?php if ($retryPost !== null): ?>
					<form method="post" action="<?= htmlspecialcharsbx($capacityRetry) ?>">
						<?php foreach ($retryPost as $name => $value): ?>
							<input type="hidden" name="<?= htmlspecialcharsbx($name) ?>"
								value="<?= htmlspecialcharsbx($value) ?>">
						<?php endforeach; ?>
						<button
							class="ui-btn ui-btn-xs ui-btn-link"
							type="submit"
							data-testid="disk-vibeoffice-open-again"
						>
							<?= $retryLabel ?>
						</button>
					</form>
				<?php else: ?>
					<a href="<?= htmlspecialcharsbx($capacityRetry) ?>" data-testid="disk-vibeoffice-open-again">
						<?= $retryLabel ?>
					</a>
				<?php endif; ?>
			<?php endif; ?>
		</div>
	<?php endif; ?>
	<?php if ($showFormatViewOnlyNotice): ?>
		<div class="disk-fe-office-header" data-testid="disk-vibeoffice-format-view-only-notice" role="status">
			<span class="disk-fe-office-header-mode-text">
				<?= Loc::getMessage('DISK_FILE_EDITOR_VIBEOFFICE_HEADER_MODE_VIEW') ?>
			</span>
			<span><?= Loc::getMessage('DISK_FILE_EDITOR_VIBEOFFICE_FORMAT_VIEW_ONLY_NOTICE') ?></span>
		</div>
	<?php endif; ?>
	<div data-id="<?= $containerId ?>" data-testid="disk-vibeoffice-editor" class="disk-fe-office-editor-box">
		<div id="<?= $containerId ?>-editor" data-id="<?= $containerId ?>-editor"></div>
	</div>
</div>

<script>
	<?='BX.message(' . \CUtil::PhpToJSObject(Loc::loadLanguageFile(__FILE__)) . ');'?>

	BX.Disk.UrlCleaner.cleanUrl(window.location, window.history, [
		/^analytics\[/i,
		/^immediate/i,
		/^disk_vo_open_budget$/,
		/^disk_vo_pull_retry$/,
	]);

	// Single initialization point. The platform builds & signs the config; the helper
	// (phase P2) feeds the proxied openConfig to `@vibeoffice/helper createEditor` as-is
	// and loads `api.js` itself by `openConfig.urls.api_js`.
	(() => {
		const recoveryNotice = BX.Disk.Editor.RecoveryNotice.mount({
			container: document.querySelector('[data-id="<?= $containerId ?>-wrapper"]'),
			context: <?= Json::encode($arResult['RECOVERY_NOTICE_CONTEXT'] ?? null) ?>,
			mode: 'loading',
			allowBootstrap: false,
			deferTransportNotice: true,
		});
		if (!recoveryNotice.blocked)
		{
		new BX.Disk.Editor.Vibeoffice({
			openConfig: <?= $arResult['OPEN_CONFIG'] ?>,
			diagnosticContext: <?= Json::encode($arResult['EDITOR_DIAGNOSTIC_CONTEXT'] ?? null) ?>,
			externalLinkMode: <?= Json::encode((bool)$arResult['EXTERNAL_LINK_MODE']) ?>,
			restartTarget: <?= Json::encode($arResult['RESTART_TARGET'] ?? null) ?>,
			earlyTransportReconciliation: <?= Json::encode(
				Feature::isEnabled(VibeofficeEarlyTransportRecoveryFlag::class, new Feature\Context()),
			) ?>,
			openingBudget: <?= Json::encode($arResult['OPENING_BUDGET'] ?? null) ?>,
			openingOperation: <?= Json::encode($arResult['OPENING_OPERATION'] ?? null) ?>,
			targetNode: document.querySelector('[data-id="<?= $containerId ?>"]'),
			editorNode: document.querySelector('[data-id="<?= $containerId ?>-editor"]'),
			element: document.querySelector('[data-id="<?= $containerId ?>-editor"]'),
			headerComposition: <?= Json::encode($arResult['HEADER_COMPOSITION'] ?? null) ?>,
			linkToView: '<?= \CUtil::JSEscape((string)$arResult['LINK_OPEN_NEW_WINDOW']) ?>',
			linkToDownload: '<?= \CUtil::JSEscape((string)$arResult['LINK_TO_DOWNLOAD']) ?>',
			<?php if (!$capacityFallback && !$viewOnlyByFormat && ($arResult['LINK_TO_EDIT'] ?? '') !== ''): ?>
			linkToEdit: '<?= \CUtil::JSEscape($arResult['LINK_TO_EDIT']) ?>',
			<?php endif ?>
			<?php if (is_array($arResult['SHORT_LINK'] ?? null)): ?>
			// The short public address the opening stays on; editing is posted to it.
			shortLink: <?= Json::encode([
				'url' => $arResult['SHORT_LINK']['URL'],
				'code' => $arResult['SHORT_LINK']['CODE'],
				'sessid' => bitrix_sessid(),
			]) ?>,
			<?php endif ?>
			// Existing Disk object pull channel (object_{id}); used only to receive the live
			// `contentUpdated` host notification for an already-open VIEW. Mirrors OnlyOffice.
			pullConfig: <?= Json::encode($arResult['PULL_CONFIG'] ?? null) ?>,
			publicChannel: '<?= \CUtil::JSEscape((string)($arResult['PUBLIC_CHANNEL'] ?? '')) ?>',
			documentSession: {
				id: <?= $arResult['DOCUMENT_SESSION']['ID'] ?>,
				hash: '<?= $arResult['DOCUMENT_SESSION']['HASH'] ?>',
				isStableView: <?= Json::encode($arResult['DOCUMENT_SESSION']['IS_STABLE_VIEW'] ?? false) ?>,
				contentVersionSnapshot: <?= Json::encode(
					array_key_exists('CONTENT_VERSION_SNAPSHOT', $arResult['DOCUMENT_SESSION'])
					&& is_int($arResult['DOCUMENT_SESSION']['CONTENT_VERSION_SNAPSHOT'])
					&& $arResult['DOCUMENT_SESSION']['CONTENT_VERSION_SNAPSHOT'] >= 0
						? $arResult['DOCUMENT_SESSION']['CONTENT_VERSION_SNAPSHOT']
						: null
				) ?>,
				isHistoricalVersion: <?= Json::encode(
					array_key_exists('IS_HISTORICAL_VERSION', $arResult['DOCUMENT_SESSION'])
					&& is_bool($arResult['DOCUMENT_SESSION']['IS_HISTORICAL_VERSION'])
						? $arResult['DOCUMENT_SESSION']['IS_HISTORICAL_VERSION']
						: null
				) ?>,
			},
			object: {
				id: <?= $arResult['OBJECT']['ID'] ?>,
				name: '<?= \CUtil::JSEscape($arResult['OBJECT']['NAME']) ?>',
				size: <?= (int)$arResult['OBJECT']['SIZE'] ?>,
				uniqueCode: '<?= \CUtil::JSEscape($arResult['FILE_UNIQUE_CODE']) ?>',
				docType: '<?= \CUtil::JSEscape($arResult['OBJECT']['DOC_TYPE']) ?>',
			},
			attachedObject: {
				id: <?= $arResult['ATTACHED_OBJECT']['ID'] ?: 'null' ?>,
			},
			currentUser: <?= $arResult['CURRENT_USER'] ?>,
			// P4 (version-history panel) is intentionally not implemented, so the helper's
			// history UI stays off. Flip to true only when the onRequestHistory* wiring lands.
			historyEnabled: false,
			initialNotice: <?= $arResult['INITIAL_NOTICE'] ? 'true' : 'false' ?>,
			texts: {
				openingNotice: '<?= \CUtil::JSEscape($openingNotice) ?>',
			},
		});
		}
	})();
</script>
<?php if ($isSignPlaceholdersEnabled): ?>
<script>
	new BX.Sign.V2.B2e.PlaceholdersWidget().show();
</script>
<?php endif; ?>
