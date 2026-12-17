<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/**
 * @var array $arResult
 */

use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web;

$this->setFrameMode(true);

if ($arResult['collaboration_balloon_menu_id'] !== false):
?>
	<script>
		BX.ready(() => {
			const menuId = <?= Web\Json::encode($arResult['collaboration_balloon_menu_id']) ?>;
			let root = document.getElementById('air-header-menu');
			const selector = `[data-top-menu-id="${CSS.escape(menuId)}"][data-item]`;
			let started = false;
			let observer;
			const start = () => {
				const anchor = [...(root?.querySelectorAll(selector) ?? [])].find((item) =>
					item.getClientRects().length > 0 && getComputedStyle(item).visibility !== 'hidden');
				if (started || !anchor)
				{
					return;
				}

				started = true;
				observer?.disconnect();
				BX.ajax.runAction('intranet.v2.CollaborationMenuBalloon.getDecision', {
					data: { onMessengerPage: /(?:^|\/)online(?:\/|$)/.test(location.pathname) ? 1 : 0 },
				}).then(({ data }) => {
					if (!['show', 'mark'].includes(data))
					{
						return;
					}

					return BX.loadExt('intranet.collaboration-menu-balloon').then(() => {
						new BX.Intranet.CollaborationMenuBalloon({ menuId, decision: data }).show();
					});
				}).catch(() => {});
			};
			const watchMenu = () => {
				start();
				if (started)
				{
					return;
				}

				observer = new MutationObserver(start);
				observer.observe(root, {
					childList: true,
					subtree: true,
					attributes: true,
					attributeFilter: ['class', 'style', 'hidden', 'data-top-menu-id'],
				});
				window.addEventListener('pagehide', () => observer.disconnect(), { once: true });
			};
			if (root)
			{
				watchMenu();
			}
			else
			{
				const headerObserver = new MutationObserver(() => {
					root = document.getElementById('air-header-menu');
					if (root)
					{
						headerObserver.disconnect();
						watchMenu();
					}
				});
				headerObserver.observe(document.body, { childList: true, subtree: true });
				setTimeout(() => headerObserver.disconnect(), 15_000);
				window.addEventListener('pagehide', () => headerObserver.disconnect(), { once: true });
			}
		});
	</script>
<?php endif;

if (isset($arResult['config']['notify']) && !empty($arResult['config']['notify']))
{
	Extension::load(['intranet.license-notify', 'ui.banner-dispatcher']);
	?>
	<script>
		BX.ready(() => {
			BX.message(<?= Web\Json::encode(Loc::loadLanguageFile(__FILE__)) ?>);
			const manager = new BX.Intranet.LicenseNotify(<?= \CUtil::PhpToJSObject($arResult['config']) ?>);
			manager.getProvider().show();
		});
	</script>
	<?php
}
?>
<?php if (!empty($arResult['AI_LIMITS_PERSONAL_URL'])): ?>
	<script>
		BX.ready(() => {
			if (BX.VibecodeconnectorAiLimitsWidgetQueued)
			{
				return;
			}
			BX.VibecodeconnectorAiLimitsWidgetQueued = true;

			BX.loadExt('ui.banner-dispatcher').then(({ BannerDispatcher }) => {
				BannerDispatcher.normal.toQueue((onDone) => {
					let limits;
					let released = false;
					const release = () => {
						if (released)
						{
							return;
						}
						released = true;
						try
						{
							limits?.destroy();
						}
						finally
						{
							onDone();
						}
					};

					BX.loadExt('vibecodeconnector.ai-limits').then(({ AiLimits }) => {
						limits = new AiLimits({
							personalUrl: <?= Web\Json::encode($arResult['AI_LIMITS_PERSONAL_URL']) ?>,
						});
						if (!limits.openPersonal(release))
						{
							release();
						}
					}).catch(release);
				}, { id: 'vibecodeconnector-ai-limits-personal' });
			}).catch(() => {});
		});
	</script>
<?php endif; ?>
<?php if (!empty($arResult['COWORK_ADMIN_LINK'])): ?>
	<script>
		BX.ready(() => {
			BX.loadExt('vibecodeconnector.cowork-admin')
				.then(({ openCoworkAdminByLink }) => openCoworkAdminByLink())
				.catch(() => {});
		});
	</script>
<?php endif; ?>
<?php if ($arResult['FEATURE']['PROMOTER'] !== '' || $arResult['FEATURE']['ID'] !== ''): ?>
	<script>
		BX.ready(() => {
			const paramsToRemove = [
				'feature_promoter',
				'feature_promoter_by_id',
			];
			if (window.history && window.history.replaceState)
			{
				const url = new URL(window.location.href);
				paramsToRemove.forEach(param => url.searchParams.delete(param));
				window.history.replaceState(null, '', url.toString());
			}

			let promoter;

			BX.loadExt(['ui.info-helper', 'ui.banner-dispatcher']).then(function() {
				<?php if ($arResult['FEATURE']['ID'] !== ''): ?>
					promoter = BX.UI.FeaturePromotersRegistry.getPromoter({featureId: '<?= \CUtil::JSEscape($arResult['FEATURE']['ID']) ?>'});
				<?php else: ?>
					promoter = BX.UI.FeaturePromotersRegistry.getPromoter({code: '<?= \CUtil::JSEscape($arResult['FEATURE']['PROMOTER']) ?>'});
				<?php endif; ?>
				BX.UI.BannerDispatcher.normal.toQueue((onDone) => {
					BX.Event.EventEmitter.subscribe('SidePanel.Slider:onCloseComplete', () => {
						onDone();
					});

					promoter.show();
				});
			});
		});
	</script>
<?php endif; ?>

<?php if ($arResult['ANNUAL_SUMMARY'] ?? false):
	Extension::load(['intranet.notify-banner.annual-summary', 'ui.banner-dispatcher']);
?>
	<script>
		BX.ready(() => {
			BX.UI.BannerDispatcher.high.toQueue((onDone) => {
				let done = false;
				const finish = () => {
					if (!done)
					{
						done = true;
						onDone();
					}
				};
				let annualSummary = null;
				try
				{
					const summary = <?= \Bitrix\Main\Web\Json::encode($arResult['ANNUAL_SUMMARY_CARDS'] ?? []) ?>;
					if (summary.length === 0)
					{
						finish();
						return;
					}

					annualSummary = new BX.Intranet.NotifyBanner.AnnualSummary(summary, {
						section: 'auto',
					});
					annualSummary.subscribe('onClose', finish);
					BX.Intranet.NotifyBanner.markAnnualSummaryOnShow(annualSummary);
					annualSummary.show();
				}
				catch (error)
				{
					console.error(error);
					try
					{
						annualSummary?.close();
					}
					finally
					{
						finish();
					}
				}
			});
		});
	</script>
<?php endif; ?>
