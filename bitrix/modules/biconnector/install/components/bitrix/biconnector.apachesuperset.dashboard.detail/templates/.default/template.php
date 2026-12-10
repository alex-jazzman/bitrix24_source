<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/**
 * @var array $arResult
 * @var CMain $APPLICATION
 * @var string $templateFolder
 */

use Bitrix\BIConnector\Manager;
use Bitrix\BIConnector\Services\ApacheSuperset;
use Bitrix\Main\Context;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;
use Bitrix\BIConnector\Integration\Superset\Integrator\ServiceLocation;

Loader::includeModule('biconnector');
Loader::includeModule('ui');
$isImModuleInstalled = Loader::includeModule('im');

CJSCore::Init(['spotlight']);

Extension::load([
	'biconnector.apache-superset-analytics',
	'biconnector.apache-superset-dashboard-skeleton',
	'ui.lottie',
]);

$analyticSource = Context::getCurrent()->getRequest()->get('openFrom') ?? 'direct';

$analyticScope = Context::getCurrent()->getRequest()->get('scope');

if (!empty($arResult['ERROR_MESSAGES']))
{
	$APPLICATION->IncludeComponent(
		'bitrix:ui.info.error',
		'',
		[
			'TITLE' => $arResult['ERROR_MESSAGES'][0],
		]
	);

	?>
		<script>
			BX.ready(() => {
				BX.BIConnector.ApacheSupersetAnalytics.sendAnalytics('view', 'report_view', {
					c_element: '<?= CUtil::JSEscape($analyticSource) ?>',
					status: 'error',
				});
			});
		</script>
	<?php

	return;
}

Extension::load([
	'biconnector.apache-superset-embedded-loader',
	'biconnector.apache-superset-dashboard-manager',
	'biconnector.apache-superset-dashboard-selector',
	'biconnector.apache-superset-feedback-form',
	'biconnector.dashboard-export-master',
	'biconnector.error-message',
	'biconnector.share-popup',
	'biconnector.aha-moment',
	'biconnector.ai-digest-setup',
	'ui.entity-selector',
	'ui.feedback.form',
	'ui.icons',
	'ui.notification',
	'ui.icon-set.actions',
	'ui.hint',
	'loc',
	'sidepanel',
	'main.date',
	'main.core',
	'ui.buttons',
	'im.v2.lib.opener',
	'im.v2.application.quick-access',
	'aiassistant.marta',
]);

// Ready render branch only: on the startup and error screens the key is absent, so the
// announcement bundle never reaches those pages and never spends the single show.
$bitrixGptAnnouncement = $arResult['BITRIXGPT_BI_ANNOUNCEMENT'] ?? [];
$canShowBitrixGptAnnouncement = ($bitrixGptAnnouncement['canShow'] ?? false) === true;

if ($canShowBitrixGptAnnouncement)
{
	Extension::load('biconnector.bitrixgpt-bi-announce');
}

// Ready render branch only: the sign says that the feature is on. The popup extension is loaded by the
// client on click, and the catalogue of the operations comes with it, so the page carries neither.
$mcpBiConnection = ($arResult['MCP_BI_CONNECTION'] ?? false) === true;

$dashboardTitle = htmlspecialcharsbx($arResult['DASHBOARD_TITLE']);
$APPLICATION->SetTitle($dashboardTitle);

$supersetServiceLocation = $arResult['SUPERSET_SERVICE_LOCATION'];
if ($supersetServiceLocation === ServiceLocation::DATACENTER_LOCATION_REGION_EN)
{
	$portalLogo = $templateFolder . '/images/portal-logo-en.svg';
	$biBuilderLogo = $templateFolder . '/images/bibuilder-logo-en.svg';
}
else
{
	$portalLogo = $templateFolder . '/images/portal-logo-ru.svg';
	$biBuilderLogo = $templateFolder . '/images/bibuilder-logo-ru.svg';
}

$limitManager = \Bitrix\BIConnector\LimitManager::getInstance();
$limitManager->setService(Manager::getInstance()->createService(ApacheSuperset::getServiceId()));

if ($limitManager->isLimitByLicence() && !$limitManager->checkLimitWarning())
{
	$APPLICATION->IncludeComponent('bitrix:biconnector.limit.lock', '', [
		'SUPERSET_LIMIT' => 'Y',
	]);
}

$isBitrixGptChatAvailable = $arResult['BITRIX_GPT_CHAT']['IS_AVAILABLE'];
$bitrixGptName = $arResult['BITRIX_GPT_CHAT']['NAME'];

?>

<style>
	.dashboard-header {
		--forward-icon: url("<?= $templateFolder . '/images/forward.svg' ?>");
		--more-icon: url("<?= $templateFolder . '/images/more.svg' ?>");
	}

	.icon-forward i {
		background-image: var(--forward-icon, var(--ui-icon-service-bg-image)) !important;
	}

	.icon-more i {
		background-image: var(--more-icon, var(--ui-icon-service-bg-image)) !important;
	}
</style>

<div id="dashboard">
	<a class="dashboard-skip-to-report" href="#">
		<?= htmlspecialcharsbx(Loc::getMessage('SUPERSET_DASHBOARD_DETAIL_SKIP_TO_REPORT_ARIA')) ?>
	</a>
	<h1 class="dashboard-visually-hidden"><?= $dashboardTitle ?></h1>
	<header class="dashboard-header">
		<div class="dashboard-header-title-section">
			<div class="dashboard-header-logo">
				<a
					style="height: 22px; cursor: pointer;"
					href="/bi/dashboard/"
					aria-label="<?= htmlspecialcharsbx(Loc::getMessage('SUPERSET_DASHBOARD_DETAIL_HEADER_LOGO_ARIA')) ?>"
				><img src="<?= $portalLogo ?>" alt=""></a>
				<img src="<?= $biBuilderLogo ?>" alt="">
			</div>
			<button
				type="button"
				id="dashboard-selector"
				class="dashboard-header-selector-container"
				aria-haspopup="dialog"
			>
				<span
					class="dashboard-header-selector-text"
					id="dashboard-selector-text"
					title="<?= $dashboardTitle ?>"
				><?= $dashboardTitle ?></span>
				<span class="ui-icon-set --chevron-down dashboard-header-selector-icon" aria-hidden="true"></span>
			</button>
		</div>
		<div class="dashboard-header-buttons">
			<button id="info-btn" aria-haspopup="dialog" class="ui-btn --air ui-btn-md --style-outline ui-btn-no-caps dashboard-header-buttons-info">
				<div class="ui-icon-set --o-info-circle" aria-hidden="true"></div>
				<?= Loc::getMessage('SUPERSET_DASHBOARD_DETAIL_HEADER_INFO') ?>
			</button>
			<button id="share-btn" aria-haspopup="menu" class="ui-btn --air ui-btn-md --style-outline ui-btn-no-caps ui-btn-dropdown dashboard-header-buttons-share" data-compact-hint="<?= htmlspecialcharsbx(Loc::getMessage('SUPERSET_DASHBOARD_DETAIL_HEADER_SHARE_LINK')) ?>">
				<div class="ui-icon-set --o-share" aria-hidden="true"></div>
				<?= Loc::getMessage('SUPERSET_DASHBOARD_DETAIL_HEADER_SHARE_LINK_MSGVER_1') ?>
			</button>
			<?php if ($isBitrixGptChatAvailable): ?>
				<button
					type="button"
					data-bitrixgpt-trigger
					class="dashboard-header-buttons-gpt"
					title="<?= htmlspecialcharsbx($bitrixGptName) ?>"
					aria-label="<?= htmlspecialcharsbx($bitrixGptName) ?>"
				>
					<span class="aiassistant-marta__avatar-wrapper --bitrixgpt">
						<span class="aiassistant-marta__avatar"></span>
					</span>
				</button>
			<?php endif; ?>
			<?php if ($mcpBiConnection): ?>
				<?php /* Whoever may not connect learns it from the popup: the refusal of the server is told by its own screen. */ ?>
				<button
					type="button"
					class="ui-btn --air ui-btn-md --style-outline ui-btn-no-caps dashboard-header-buttons-connect-agent"
					aria-haspopup="dialog"
					data-testid="biconnector-report-header-connect-agent"
				>
					<div class="ui-icon-set --o-ai-robot" aria-hidden="true"></div>
					<?= Loc::getMessage('SUPERSET_DASHBOARD_DETAIL_HEADER_CONNECT_AGENT') ?>
				</button>
			<?php endif; ?>
			<button
				type="button"
				id="more-btn"
				class="dashboard-header-buttons-more"
				aria-haspopup="menu"
				aria-label="<?= htmlspecialcharsbx(Loc::getMessage('SUPERSET_DASHBOARD_DETAIL_HEADER_MORE_ARIA')) ?>"
			>
				<span class="ui-icon-set --more-l" aria-hidden="true"></span>
			</button>
		</div>
	</header>
	<main class="dashboard-iframe" tabindex="-1"></main>
</div>

<?php if ($isImModuleInstalled): ?>
<script>
	<?= CIMMessenger::GetV2TemplateJS(['DESKTOP' => false]) ?>
</script>
<?php endif; ?>

<script>
	BX.message(<?= Json::encode(Loc::loadLanguageFile(__FILE__)) ?>);
	BX.message(<?= Json::encode(Loc::loadLanguageFile($_SERVER['DOCUMENT_ROOT'] . $templateFolder . '/startup.php')) ?>);
	BX.ready(() => {

		<?php if ($arResult['CAN_SEND_STARTUP_METRIC']): ?>
		BX.BIConnector.ApacheSupersetAnalytics.sendAnalytics('infrastructure', 'start', {
			c_element: 'system',
			status: 'success',
		});
		BX.ajax.runAction('biconnector.superset.onStartupMetricSend');
		<?php endif; ?>

		const detail = BX.BIConnector.ApacheSuperset.Dashboard.Detail.create(
			<?= Json::encode([
				'appNodeId' => 'dashboard',
				'canExport' => $arResult['CAN_EXPORT'],
				'canEdit' => $arResult['CAN_EDIT'],
				'canShare' => $arResult['CAN_SHARE'],
				'shareData' => $arResult['SHARE_DATA'],
				'isShareBanned' => $arResult['IS_SHARE_BANNED'],
				'analyticSource' => $analyticSource,
				'analyticScope' => $analyticScope,
				'digestSetup' => $arResult['DIGEST_SETUP'] ?? null,
				'chartAnalysis' => $arResult['CHART_ANALYSIS'] ?? null,
				'dashboardEmbeddedParams' => [
					'guestToken' => $arResult['GUEST_TOKEN'],
					'uuid' => $arResult['DASHBOARD_UUID'],
					'id' => $arResult['DASHBOARD_ID'],
					'title' => $dashboardTitle,
					'nativeFilters' => $arResult['NATIVE_FILTERS'],
					'urlParams' => $arResult['URL_PARAMS'],
					'editUrl' => $arResult['DASHBOARD_EDIT_URL'],
					'supersetDomain' => $arResult['SUPERSET_DOMAIN'],
					'type' => $arResult['DASHBOARD_TYPE'],
					'appId' => $arResult['DASHBOARD_APP_ID'],
					'isUseExternalDatasets' => $arResult['IS_USE_EXTERNAL_DATASETS'],
					'filters' => $arResult['FILTERS'],
				],
				'embeddedDebugMode' => $arResult['EMBEDDED_DEBUG_MODE'],
				'infoAhaMoment' => $arResult['INFO_AHA_MOMENT'],
				'mcpBiConnection' => $mcpBiConnection,
				'dashboardOnboarding' => $arResult['DASHBOARD_ONBOARDING'],
			]) ?>
		);

		new BX.BIConnector.SupersetDashboardSelector(<?= Json::encode([
			'containerId' => 'dashboard-selector',
			'textNodeId' => 'dashboard-selector-text',
			'dashboardId' => $arResult['DASHBOARD_ID'],
			'marketCollectionUrl' => $arResult['MARKET_COLLECTION_URL'],
			'isMarketInstalled' => Loader::includeModule('market'),
			'dashboardUrlParams' => $arResult['URL_PARAMS'],
		]) ?>);

		<?php if ($canShowBitrixGptAnnouncement): ?>
		BX.BIConnector.BitrixGptBiAnnounce.init({
			...<?= Json::encode($bitrixGptAnnouncement) ?>,
			isEmbedReady: () => detail.isEmbedReady(),
			isHintShown: () => detail.isInfoHintShown(),
		});
		<?php endif; ?>
	});
</script>
