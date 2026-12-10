<?php

use Bitrix\Main\Localization\Loc;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

if (!headers_sent())
{
	header('Content-Type: text/html; charset=UTF-8');
	header('X-Robots-Tag: noindex');
	// personal data of every member: no intermediate cache, no framing, no content type guessing
	header('Cache-Control: no-store, no-cache, must-revalidate, private');
	header('X-Frame-Options: SAMEORIGIN');
	header('X-Content-Type-Options: nosniff');
}

/**
 * The paper of the protocol: the whole document as one flow the browser breaks into sheets, with the members
 * compressed into rows of a table and no faces on them. The view exists to be printed and nothing else - the
 * screen fetches it into a frame and prints it, and a reader who opens the address directly gets the print
 * dialog just the same.
 */
$view = (require __DIR__ . '/../../include/protocol_view.php')($arResult);
$escape = $view['escape'];
$title = $view['title'];
$rows = is_array($arResult['ROWS'] ?? null) ? $arResult['ROWS'] : [];
$hasContent = $view['error'] === null && !$view['limitExceeded'];
?>
<!doctype html>
<html lang="<?= $escape(LANGUAGE_ID) ?>">
<head>
	<meta charset="UTF-8">
	<title><?= $escape($title) ?></title>
	<?php
	/**
	 * The page is served on its own and never reaches the portal epilog, so the design tokens and the system
	 * typography are asked for by hand. Every token below is used with a literal fallback: a portal whose
	 * token bundle moved must still print a readable protocol.
	 */
	?>
	<link rel="stylesheet" href="/bitrix/js/ui/design-tokens/dist/ui.design-tokens.css">
	<link rel="stylesheet" href="/bitrix/js/ui/design-tokens/air/dist/air-design-tokens.css">
	<link rel="stylesheet" href="/bitrix/js/ui/system/typography/dist/typography.bundle.css">
	<link rel="stylesheet" href="/bitrix/js/ui/system/chip/dist/chip.bundle.css">
	<style>
		@page {
			size: A4 portrait;
			margin: 12mm;
		}

		<?php $view['renderStyles'](); ?>

		body {
			<?php // the same system stack the screen writes on: one protocol, one hand ?>
			font-family: var(--ui-font-family-system, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif);
			padding: 0;
			background: var(--ui-color-bg-content-primary, #ffffff);
		}

		<?php
		/**
		 * A sheet pays for every millimetre, so the members are laid out as rows of a table instead of blocks
		 * one under another: the same markup, two columns - who acted and what stands behind the act. The
		 * number of fields differs from member to member (only a representative has a procuration), so the
		 * fields share one cell instead of becoming columns that would drift.
		 */
		?>
		.sign-protocol__members {
			display: table;
			width: 100%;
		}

		.sign-protocol__member {
			display: table-row;
			border-bottom: none;
		}

		.sign-protocol__member-head,
		.sign-protocol__member-body {
			display: table-cell;
			padding: 6px 0;
			border-bottom: 1px solid var(--ui-color-divider-less, #edeef0);
			vertical-align: top;
		}

		.sign-protocol__member-head {
			width: 38%;
			padding-right: 12px;
		}

		.sign-protocol__member-badge {
			/* the badge stands under the name of the member and keeps the width of its own text */
			margin: 2px 0 0;
		}

		<?php // the sheet is narrower than the screen, so the fields of a member stand one under another ?>
		.sign-protocol__fields {
			display: block;
		}

		.sign-protocol__field {
			padding: 1px 0;
		}

		<?php // a cell of a table lays no flow out, so what follows the fields keeps its own gap ?>
		.sign-protocol__member-note {
			margin-top: 6px;
		}

		.sign-protocol__section-title {
			margin: 0 0 8px;
		}

		.sign-protocol__meta {
			gap: 8px 24px;
			margin: 0 0 12px;
			padding: 12px 0;
		}

		.sign-protocol__company {
			margin: 0 0 12px;
			padding: 8px 10px;
			background: none;
		}

		.sign-protocol__side-title {
			margin: 4px 0 0;
		}

		.sign-protocol__footnote {
			padding: 12px 0 0;
		}

		<?php
		/**
		 * The sheets are broken by the browser and not by this markup: only the browser measures the rows it
		 * lays out, and the paper and the scale are chosen in the print dialog after the page is built. What
		 * the markup does say is what must not be torn - a row of a member ({@see protocol_view.php}) and a
		 * title of a side left alone at the bottom of the paper.
		 */
		?>
		.sign-protocol__side-title {
			break-after: avoid;
			page-break-after: avoid;
		}
	</style>
</head>
<body class="sign-protocol">
	<?php
	/**
	 * The sheet carries no heading of its own: the printed page is named by the browser in the header of the
	 * paper, and the screen this view is fetched by is headed by the panel it stands in.
	 */
	?>
	<div class="sign-protocol__page ui-text --xs" data-test-id="sign-protocol-page">
		<?php if ($view['error'] !== null): ?>
			<div class="sign-protocol__notice" data-test-id="sign-protocol-error">
				<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_ERROR_' . $view['error'])) ?>
			</div>
		<?php else: ?>
			<?php $view['renderHead'](); ?>

			<?php if ($view['limitExceeded']): ?>
				<div class="sign-protocol__notice" data-test-id="sign-protocol-limit-exceeded">
					<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_LIMIT_EXCEEDED', [
						'#LIMIT#' => (string)($arResult['MAX_ROWS'] ?? 2000),
					])) ?>
				</div>
			<?php else: ?>
				<?php if (!$view['signatureDataAvailable']): ?>
					<div class="sign-protocol__notice" data-test-id="sign-protocol-signature-data-unavailable">
						<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_SIGNATURE_DATA_UNAVAILABLE')) ?>
					</div>
				<?php endif; ?>

				<h2 class="sign-protocol__section-title ui-headline --sm">
					<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_MEMBERS_TITLE')) ?>
				</h2>

				<?php [$companyRows, $employeeRows] = $view['splitBySide']($rows); ?>

				<?php if ($companyRows !== []): ?>
					<div class="sign-protocol__company" data-test-id="sign-protocol-company-side">
						<div class="sign-protocol__side-title ui-text --3xs --uppercase">
							<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_SIDE_COMPANY')) ?>
						</div>
						<div class="sign-protocol__members">
							<?php foreach ($companyRows as $row): ?>
								<?php $view['renderMember']($row, false); ?>
							<?php endforeach; ?>
						</div>
					</div>
				<?php endif; ?>

				<div data-test-id="sign-protocol-employees">
					<?php if ($companyRows !== [] && $employeeRows !== []): ?>
						<div class="sign-protocol__side-title ui-text --3xs --uppercase">
							<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_SIDE_EMPLOYEES')) ?>
						</div>
					<?php endif; ?>
					<div class="sign-protocol__members">
						<?php foreach ($employeeRows as $row): ?>
							<?php $view['renderMember']($row, false); ?>
						<?php endforeach; ?>
					</div>
				</div>
			<?php endif; ?>

			<?php if (!$view['isFinal'] && $hasContent): ?>
				<?php $view['renderFootnote'](); ?>
			<?php endif; ?>
		<?php endif; ?>
	</div>

	<script>
		/**
		 * Inside the frame of the screen the printing is started by the screen, which also knows when the
		 * dialog is closed and drops the frame. Opened on its own, this page has nobody to ask for it.
		 */
		if (window.parent === window)
		{
			window.addEventListener('load', function () {
				window.print();
			});
		}
	</script>
</body>
</html>
