<?php

use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/**
 * @var array $arResult
 * @var CMain $APPLICATION
 */

/**
 * The whole list of the members of the document, opened from the row of faces of the screen. The screen
 * answers who takes part, the list answers with what: the role, the provider, the kind of the signature with
 * the certificate behind it, the procuration of the representative and the moment of every action.
 *
 * The table is the grid of the portal, so unlike the two other views this one is a page of the portal: the
 * grid prints its assets through the head of the page, and the head is built around this template by the
 * wrapper of the side panel ({@see ../../print.php}). What stands in a cell is said apart
 * ({@see ../../include/protocol_members_grid.php}), so the cells can be read without the chrome of the portal.
 */
$view = (require __DIR__ . '/../../include/protocol_view.php')($arResult);
$escape = $view['escape'];
$header = $view['header'];
$rows = $view['rows'];

$title = (string)Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_MEMBERS_VIEW_TITLE');
$membersTotal = (int)($header['membersTotal'] ?? count($rows));
$page = max(1, (int)($arResult['PAGE'] ?? 1));
$totalPages = max(1, (int)($arResult['TOTAL_PAGES'] ?? 1));
$pageUrlTemplate = (string)($arResult['PAGE_URL_TEMPLATE'] ?? '');
$makePageUrl = static fn(int $number): string => str_replace('#PAGE#', (string)$number, $pageUrlTemplate);
/**
 * Numbers of the pages shown next to the current one. A document of two thousand members has forty pages,
 * and forty numbers in a row are not read - the ends and the neighbourhood of the current page are.
 */
$listPageNumbers = static function (int $current, int $total): array
{
	$numbers = array_unique(array_filter(
		[1, $current - 1, $current, $current + 1, $total],
		static fn(int $number): bool => $number >= 1 && $number <= $total,
	));
	sort($numbers);

	return array_values($numbers);
};

$APPLICATION->SetTitle($title);
/**
 * The assets the cells are made of: the chip of a status, the avatar of a member, the typography and the
 * tokens the two are painted by. The grid brings its own.
 */
Extension::load([
	'ui.fonts.opensans',
	'ui.design-tokens',
	'ui.design-tokens.air',
	'ui.system.typography',
	'ui.system.chip',
	'ui.avatar',
]);

/**
 * The statistics by state of the head: those who are through with the document, those still awaited and
 * those whose part of it went wrong. A state the document does not have is not named - a document nobody
 * refused is not told that nobody needs attention - and the counters are read rather than pressed: nothing
 * behind the page answers a filter, and a control that does nothing is worse than no control at all.
 */
$states = [];
foreach ([
	'stateDoneCount' => ['SIGN_B2E_PROTOCOL_PRINT_MEMBERS_STATE_DONE', 'success'],
	'stateAwaitingCount' => ['SIGN_B2E_PROTOCOL_PRINT_MEMBERS_STATE_AWAITING', 'na'],
	'stateAttentionCount' => ['SIGN_B2E_PROTOCOL_PRINT_MEMBERS_STATE_ATTENTION', 'alert'],
] as $key => [$phrase, $tint])
{
	$count = (int)($header[$key] ?? 0);
	if ($count > 0)
	{
		$states[] = [
			'text' => (string)Loc::getMessage($phrase, ['#N#' => (string)$count]),
			'tint' => $tint,
		];
	}
}

$buildGrid = (require __DIR__ . '/../../include/protocol_members_grid.php')($view);
$grid = $buildGrid($rows);
?>
<style>
	<?php
	/**
	 * The sheet of this view only: the two other views serve themselves whole and reset the box model of
	 * the page they are, while here the page is the portal's and the table on it is laid out by the box
	 * model of the grid. The padding of the sheet comes with that: the portal leaves the work area of a
	 * page carrying a grid without padding, so here the sheet pads itself and there the body is padded.
	 */
	?>
	.sign-protocol {
		padding: var(--ui-space-inset-md, 16px) var(--ui-space-inset-md, 16px) var(--ui-space-inset-lg, 20px);
	}

	.sign-protocol__title {
		margin: 0 0 16px;
	}

	.sign-protocol__states {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin: 0 0 16px;
	}

	.sign-protocol__member-cell {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.sign-protocol__person-avatar {
		flex: none;
	}

	.sign-protocol__member-cell-main {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.sign-protocol__cell-sub {
		color: var(--ui-color-base-4, #a8adb4);
	}

	.sign-protocol__provider-chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 4px 10px;
		border: 1px solid var(--ui-color-divider-default, #dfe0e3);
		border-radius: 16px;
		white-space: nowrap;
	}

	<?php // signing by Bitrix24 itself is marked in the green of the portal, not in a brand of somebody else ?>
	.sign-protocol__provider-dot {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 16px;
		height: 16px;
		border-radius: 50%;
		background: var(--ui-color-accent-soft-green-3, #e7fff5);
		color: var(--ui-color-accent-extra-grass, #24b547);
	}

	<?php // the brand blue of the Goskey mark (company-selector asset), not a theme token ?>
	.sign-protocol__provider-dot--goskey {
		background: #0a2896;
		color: var(--ui-color-base-white-fixed, #ffffff);
	}

	.sign-protocol__pagination {
		display: flex;
		align-items: center;
		gap: 4px;
		margin: 16px 0 0;
	}

	.sign-protocol__page-number,
	.sign-protocol__page-link {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 28px;
		height: 28px;
		padding: 0 8px;
		border-radius: 6px;
		color: var(--ui-color-base-2, #525c69);
		text-decoration: none;
	}

	.sign-protocol__page-number:hover,
	.sign-protocol__page-link:hover {
		background: var(--ui-color-bg-content-secondary, #f5f7f8);
	}

	.sign-protocol__page-number--current {
		background: var(--ui-color-accent-main-primary, #0075ff);
		color: var(--ui-color-base-white-fixed, #ffffff);
		font-weight: var(--ui-font-weight-medium, 500);
	}

	.sign-protocol__page-gap {
		padding: 0 2px;
		color: var(--ui-color-base-4, #a8adb4);
	}

	.sign-protocol__members-note {
		margin: 12px 0 0;
		color: var(--ui-color-base-4, #a8adb4);
	}

	.sign-protocol__warning {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		margin: 0 0 16px;
		padding: 12px 16px;
		border-radius: var(--ui-border-radius-lg, 12px);
		background: var(--ui-color-accent-soft-orange-2, #fff4d6);
		color: var(--ui-color-base-1, #333333);
	}

	.sign-protocol__warning svg {
		flex: none;
		margin-top: 1px;
		color: var(--ui-color-accent-main-warning, #faa72c);
	}

	.sign-protocol__empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
		padding: 48px 24px;
		text-align: center;
	}

	.sign-protocol__empty-icon {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 56px;
		height: 56px;
		border-radius: 50%;
		background: var(--ui-color-bg-content-secondary, #f6fafb);
		color: var(--ui-color-base-3, #828b95);
	}

	.sign-protocol__empty-text {
		max-width: 440px;
		margin: 0;
		color: var(--ui-color-base-1, #333333);
	}
</style>

<div class="sign-protocol">
	<h1 class="sign-protocol__title ui-headline --md" data-test-id="sign-protocol-members-title">
		<?= $escape($title) ?>
	</h1>

	<?php if ($view['error'] !== null): ?>
		<div data-test-id="sign-protocol-error">
			<?php $view['renderEmptyState'](
				match ($view['error']) {
					'ACCESS_DENIED' => 'lock',
					'DOCUMENT_NOT_FOUND' => 'search',
					default => 'doc',
				},
				Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_ERROR_' . $view['error']),
			); ?>
		</div>
	<?php elseif ($rows === []): ?>
		<?php $view['renderEmptyState']('people', Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_MEMBERS_EMPTY')); ?>
	<?php else: ?>
		<?php if (!$view['signatureDataAvailable']): ?>
			<div data-test-id="sign-protocol-signature-data-unavailable">
				<?php $view['renderWarning'](Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_SIGNATURE_DATA_UNAVAILABLE')); ?>
			</div>
		<?php endif; ?>

		<?php if ($states !== []): ?>
			<div class="sign-protocol__states" data-test-id="sign-protocol-members-states">
				<?php foreach ($states as $state): ?>
					<?php $view['renderChip']($state['text'], $state['tint'], '--sm'); ?>
				<?php endforeach; ?>
			</div>
		<?php endif; ?>

		<?php
		$APPLICATION->IncludeComponent(
			'bitrix:main.ui.grid',
			'',
			[
				'GRID_ID' => 'SIGN_B2E_PROTOCOL_MEMBERS',
				'COLUMNS' => $grid['columns'],
				'ROWS' => $grid['rows'],
				/**
				 * Nothing is done to a member from here: the list is read. So the rows carry no ticks, and
				 * the grid is asked for neither the counter of a selection nor a panel of actions over it.
				 */
				'SHOW_ROW_CHECKBOXES' => false,
				'SHOW_SELECTED_COUNTER' => false,
				'SHOW_ACTION_PANEL' => false,
				'SHOW_TOTAL_COUNTER' => true,
				'TOTAL_ROWS_COUNT' => $membersTotal,
				'SHOW_NAVIGATION_PANEL' => true,
				// the pages of the list are walked by the addresses of the view, under the table
				'SHOW_PAGINATION' => false,
				'SHOW_MORE_BUTTON' => false,
				'ALLOW_COLUMNS_SORT' => true,
				'ALLOW_COLUMNS_RESIZE' => true,
				'ALLOW_HORIZONTAL_SCROLL' => true,
				'ALLOW_SORT' => false,
				'ALLOW_PIN_HEADER' => true,
				'ALLOW_ROWS_SORT' => false,
				// there is nothing on the page the grid could reload itself for: no filter and no sorting
				'AJAX_MODE' => 'N',
				'HANDLE_RESPONSE_ERRORS' => true,
				'ENABLE_COLLAPSIBLE_ROWS' => false,
			],
		);
		?>

		<?php if ($totalPages > 1 && $pageUrlTemplate !== ''): ?>
			<nav class="sign-protocol__pagination" data-test-id="sign-protocol-pagination">
				<?php if ($page > 1): ?>
					<a
						class="sign-protocol__page-link"
						href="<?= $escape($makePageUrl($page - 1)) ?>"
						data-test-id="sign-protocol-page-prev"
					>
						<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_PAGE_PREV')) ?>
					</a>
				<?php endif; ?>

				<?php $previousNumber = 0; ?>
				<?php foreach ($listPageNumbers($page, $totalPages) as $number): ?>
					<?php if ($previousNumber > 0 && $number > $previousNumber + 1): ?>
						<span class="sign-protocol__page-gap">…</span>
					<?php endif; ?>
					<?php if ($number === $page): ?>
						<span class="sign-protocol__page-number sign-protocol__page-number--current">
							<?= $escape((string)$number) ?>
						</span>
					<?php else: ?>
						<a class="sign-protocol__page-number" href="<?= $escape($makePageUrl($number)) ?>">
							<?= $escape((string)$number) ?>
						</a>
					<?php endif; ?>
					<?php $previousNumber = $number; ?>
				<?php endforeach; ?>

				<?php if ($page < $totalPages): ?>
					<a
						class="sign-protocol__page-link"
						href="<?= $escape($makePageUrl($page + 1)) ?>"
						data-test-id="sign-protocol-page-next"
					>
						<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_PAGE_NEXT')) ?>
					</a>
				<?php endif; ?>
			</nav>
		<?php endif; ?>

		<?php if ($grid['hasRequisitesOfToday']): ?>
			<div class="sign-protocol__members-note ui-text --2xs" data-test-id="sign-protocol-requisites-note">
				<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_MEMBERS_REQUISITES_TODAY_NOTE')) ?>
			</div>
		<?php endif; ?>
	<?php endif; ?>
</div>
