<?php

use Bitrix\Main\Localization\Loc;
use Bitrix\Sign\Type\Member\Role;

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
 * The screen of the protocol: the document with its face and its age, the side of the company grouped by what
 * each of them was asked to do, and the employees folded into a row of faces. The whole list of the members is
 * a view of its own ({@see ../members/template.php}), and printing is answered by the printable view
 * ({@see ../print/template.php}) fetched into a frame nobody sees.
 */
$view = (require __DIR__ . '/../../include/protocol_view.php')($arResult);
$escape = $view['escape'];
$header = $view['header'];
$rows = $view['rows'];
$title = $view['title'];

$printUrl = (string)($arResult['PRINT_URL'] ?? '');
$membersUrl = (string)($arResult['MEMBERS_URL'] ?? '');
/**
 * Printing is offered only where there is a protocol to print: a refusal or a document over the row limit
 * prints the same notice on paper, and the reader finds that out only after the print dialog.
 */
$hasContent = $view['error'] === null && !$view['limitExceeded'];

[$companyRows, $employeeRows] = $view['splitBySide']($rows);
/**
 * The card of the company answers who signs on its behalf. The split is by role: the question is the role
 * spelled out for a reader who never saw the word "assignee". Nobody is asked to fill the document in or to
 * endorse it in this wave, so those two subsections have nothing to be drawn from and are not drawn.
 */
$companySubsections = [];
foreach ([
	Role::ASSIGNEE => Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_SUB_SIGN_FOR_COMPANY'),
] as $role => $label)
{
	$ofRole = array_values(array_filter(
		$companyRows,
		static fn(array $row): bool => ($row['role'] ?? null) === $role,
	));
	if ($ofRole !== [])
	{
		$companySubsections[] = ['label' => $label, 'rows' => $ofRole, 'withIcons' => $role === Role::ASSIGNEE];
	}
}
/**
 * The counter of the card of the employees comes from the header and not from the rows: the rows are one page
 * of the selection, and a document of more employees than a page holds would otherwise count only those who
 * fit. The representative is counted apart - he stands in the card of the company, and the faces below never
 * include him.
 */
$employeesTotal = (int)($header['signersTotal'] ?? 0);
$employeesSigned = (int)($header['signedCount'] ?? 0);
$docChip = $view['getDocumentStatusChip']($header);
$previewUrl = (string)($header['previewUrl'] ?? '');
$documentUid = (string)($header['documentUid'] ?? '');
$stoppedBy = is_array($header['stoppedBy'] ?? null) ? $header['stoppedBy'] : null;
/**
 * What the question mark answers depends on where the signing stands: who started it, who stopped it,
 * when it was finished. Without the facts it falls back to the general line about the protocol growing.
 */
$initiatorName = (string)($header['initiatorName'] ?? '');
$docStatusCode = (string)($header['status'] ?? '');
$statusTip = (string)Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_DOC_STATUS_HINT');
if ($docStatusCode === 'stopped' && $stoppedBy !== null)
{
	$stoppedUser = (string)($stoppedBy['userName'] ?? '');
	$stoppedAtHuman = $view['formatDateHuman']($stoppedBy['stoppedAt'] ?? null);
	$statusTip = $stoppedUser !== ''
		? (string)Loc::getMessage(
			'SIGN_B2E_PROTOCOL_PRINT_DOC_STATUS_TIP_STOPPED',
			['#NAME#' => $stoppedUser, '#DATE#' => $stoppedAtHuman],
		)
		: (string)Loc::getMessage(
			'SIGN_B2E_PROTOCOL_PRINT_DOC_STATUS_TIP_STOPPED_NO_NAME',
			['#DATE#' => $stoppedAtHuman],
		)
	;
}
elseif ($docStatusCode === 'done' && (string)($header['completedAt'] ?? '') !== '')
{
	$statusTip = (string)Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_DOC_STATUS_TIP_DONE', [
		'#DATE#' => $view['formatDateHuman']($header['completedAt']),
	]);
}
elseif ($docStatusCode === 'signing' && $initiatorName !== '' && (string)($header['signingSince'] ?? '') !== '')
{
	$statusTip = (string)Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_DOC_STATUS_TIP_SIGNING', [
		'#NAME#' => $initiatorName,
		'#DATE#' => $view['formatDateHuman']($header['signingSince']),
	]);
}
?>
<!doctype html>
<html lang="<?= $escape(LANGUAGE_ID) ?>">
<head>
	<meta charset="UTF-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<title><?= $escape($title) ?></title>
	<?php
	/**
	 * The page is served on its own and never reaches the portal epilog, so the design tokens and the system
	 * typography are asked for by hand. Every token below is used with a literal fallback: a portal whose
	 * token bundle moved must still show a readable protocol.
	 */
	?>
	<link rel="stylesheet" href="/bitrix/js/ui/design-tokens/dist/ui.design-tokens.css">
	<link rel="stylesheet" href="/bitrix/js/ui/design-tokens/air/dist/air-design-tokens.css">
	<link rel="stylesheet" href="/bitrix/js/ui/system/typography/dist/typography.bundle.css">
	<link rel="stylesheet" href="/bitrix/js/ui/system/chip/dist/chip.bundle.css">
	<link rel="stylesheet" href="/bitrix/js/ui/avatar/dist/avatar.bundle.css">
	<style>
		<?php $view['renderStyles'](); ?>

		body {
			<?php // the system stack the air shell of the portal writes on; the page is served on its own ?>
			font-family: var(--ui-font-family-system, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif);
			padding: 16px 24px 24px;
			background: var(--ui-color-bg-content-tertiary, #f0f2f5);
		}

		.sign-protocol__frame {
			max-width: 802px;
			margin: 0 auto;
		}

		.sign-protocol__title {
			margin: 8px 0 16px;
		}

		<?php
		/**
		 * The cards are told apart by the grey of the page around them, not by a shadow under them:
		 * a protocol of a document is read, and a shadow under every block of a read page is noise.
		 */
		?>
		.sign-protocol__card {
			margin: 0 0 16px;
			padding: 20px 24px;
			border-radius: 16px;
			background: var(--ui-color-bg-content-primary, #ffffff);
		}

		.sign-protocol__doc {
			display: flex;
			gap: 20px;
		}

		<?php
		/**
		 * The face of the document. A blank whose first page has not arrived keeps the very same face -
		 * a sheet of the same size, answering the same hover and the same click - and holds a page glyph
		 * instead of the scan: the reader loses the picture, not the way into the document.
		 */
		?>
		.sign-protocol__doc-preview {
			position: relative;
			display: flex;
			flex: 0 0 auto;
			align-items: center;
			justify-content: center;
			width: 104px;
			height: 132px;
			border: 1px solid var(--ui-color-divider-default, #dfe0e3);
			border-radius: 8px;
			background: var(--ui-color-bg-content-primary, #ffffff);
			color: var(--ui-color-base-4, #a8adb4);
			overflow: hidden;
			text-decoration: none;
		}

		.sign-protocol__doc-preview img {
			width: 100%;
			height: 100%;
			object-fit: cover;
			object-position: top;
		}

		/* the face of the document answers a hover with the promise of the whole document */
		.sign-protocol__doc-zoom {
			position: absolute;
			inset: 0;
			background: rgba(0, 0, 0, 0.05);
			opacity: 0;
			transition: opacity 0.15s ease;
		}

		<?php // the cheat-button of the lens: a rounded square in the corner over the darkened face ?>
		<?php // radius 4 at offset 4 inside the radius-8 face: the corners nest into each other exactly ?>
		.sign-protocol__doc-zoom-btn {
			position: absolute;
			right: 4px;
			bottom: 4px;
			display: flex;
			align-items: center;
			justify-content: center;
			width: 32px;
			height: 32px;
			border-radius: 4px;
			background: var(--ui-color-bg-state-click-default-overlay, rgba(0, 0, 0, 0.32));
			color: var(--ui-color-base-white-fixed, #ffffff);
		}

		@media (prefers-reduced-motion: reduce) {
			.sign-protocol__doc-zoom {
				transition: none;
			}
		}

		a.sign-protocol__doc-preview:hover .sign-protocol__doc-zoom,
		a.sign-protocol__doc-preview:focus-visible .sign-protocol__doc-zoom,
		button.sign-protocol__doc-preview:hover .sign-protocol__doc-zoom,
		button.sign-protocol__doc-preview:focus-visible .sign-protocol__doc-zoom {
			opacity: 1;
		}

		.sign-protocol__doc-info {
			display: flex;
			flex: 1;
			flex-direction: column;
			gap: 12px;
			min-width: 0;
		}

		.sign-protocol__doc-title {
			margin: 0;
			word-break: break-word;
		}

		.sign-protocol__doc-props {
			display: flex;
			flex-direction: column;
			gap: 7px;
			margin: 0;
		}

		.sign-protocol__doc-prop {
			display: flex;
			align-items: baseline;
			gap: 8px;
			min-width: 0;
		}

		.sign-protocol__doc-prop dt {
			flex: 0 0 auto;
			margin: 0;
			color: var(--ui-color-base-4, #a8adb4);
		}

		.sign-protocol__doc-prop dd {
			margin: 0;
			word-break: break-word;
		}

		.sign-protocol__status-line {
			display: inline-flex;
			align-items: center;
			gap: 6px;
		}

		.sign-protocol__hint {
			position: relative;
			display: inline-flex;
			align-items: center;
			justify-content: center;
			color: var(--ui-color-base-4, #a8adb4);
			cursor: help;
		}

		<?php
		/**
		 * The tooltip of the portal's ui.hint - the blue glass with the wave arrow - retold in CSS: the
		 * page is standalone and ships no popup JS. Colours and the arrow mask are the hint's own.
		 *
		 * The gap to the icon is the tooltip's own transparent border, and the background is clipped off
		 * it: the pointer can then travel from the icon onto the text without the hover ever breaking -
		 * 1.4.13 asks the hint to be readable under the cursor.
		 */
		?>
		.sign-protocol__tip {
			position: absolute;
			top: 100%;
			left: 50%;
			z-index: 60;
			width: max-content;
			max-width: 400px;
			<?php // the popup pads itself by 10 and the hint puts its content inside another 7 ?>
			padding: 17px;
			border-top: 11px solid transparent;
			<?php
			/**
			 * The painted box keeps the 18px corners of the popup. The background is clipped to the padding
			 * box, and the transparent border eats the vertical half of the top corners - so that pair is
			 * stretched by the width of the border and comes out round again.
			 */
			?>
			border-radius: 18px 18px 18px 18px / 29px 29px 18px 18px;
			background: var(--ui-color-accent-soft-element-blue, #0056bf);
			background-clip: padding-box;
			color: var(--ui-color-on-primary-alt, #ffffff);
			font-size: var(--ui-font-size-sm, 13px);
			font-weight: var(--ui-font-weight-regular, 400);
			line-height: 1.45;
			text-align: left;
			transform: translateX(-50%);
			opacity: 0;
			visibility: hidden;
			transition: opacity 0.15s ease;
		}

		<?php // the wave of ui.hint itself - its own file, 34 by 12, standing one pixel into the bubble ?>
		.sign-protocol__tip::before {
			content: '';
			position: absolute;
			top: -11px;
			left: 50%;
			width: 34px;
			height: 12px;
			background: var(--ui-color-accent-soft-element-blue, #0056bf);
			transform: translateX(-50%);
			-webkit-mask: url("/bitrix/js/ui/hint/images/hint-arrow.svg") center / contain no-repeat;
			mask: url("/bitrix/js/ui/hint/images/hint-arrow.svg") center / contain no-repeat;
		}

		.sign-protocol__hint:hover .sign-protocol__tip,
		.sign-protocol__hint:focus .sign-protocol__tip {
			opacity: 1;
			visibility: visible;
		}

		<?php // Esc dismisses the hint (1.4.13); leaving and coming back shows it again ?>
		.sign-protocol__hint[data-tip-off] .sign-protocol__tip {
			opacity: 0;
			visibility: hidden;
		}

		@media (prefers-reduced-motion: reduce) {
			.sign-protocol__tip {
				transition: none;
			}
		}

		.sign-protocol__section-head {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: 12px;
			margin: 0 0 4px;
		}

		.sign-protocol__section-title {
			margin: 0;
		}

		<?php // the ui-chip of the library: outline no accent, size S; all signed turns it tinted success ?>
		.sign-protocol__counter {
			display: inline-flex;
			align-items: center;
			gap: 4px;
			min-height: 24px;
			padding: 0 10px;
			border: 1px solid var(--ui-color-base-7, #edeef0);
			border-radius: var(--ui-border-radius-sm, 8px);
			background: var(--ui-color-bg-content-primary, #ffffff);
			color: var(--ui-color-base-3, #828b95);
			white-space: nowrap;
		}

		.sign-protocol__counter-num {
			color: var(--ui-color-base-1, #333333);
		}

		.sign-protocol__counter--done {
			border-color: var(--ui-color-design-tinted-success-bg, #caffe7);
			background: var(--ui-color-design-tinted-success-bg, #caffe7);
			color: var(--ui-color-design-tinted-success-content, #24b547);
		}

		.sign-protocol__counter--done .sign-protocol__counter-num {
			color: inherit;
		}

		.sign-protocol__sub-label {
			margin: 14px 0 8px;
			color: var(--ui-color-base-4, #a8adb4);
		}

		.sign-protocol__person {
			display: flex;
			align-items: center;
			gap: 12px;
			padding: 12px 16px;
			border: 1px solid var(--ui-color-divider-less, #edeef0);
			border-radius: 12px;
		}

		.sign-protocol__person + .sign-protocol__person {
			margin-top: 8px;
		}

		/* the face is the avatar of the library and is sized by it; the row only keeps it from shrinking */
		.sign-protocol__person-avatar {
			flex: none;
		}

		.sign-protocol__person-main {
			display: flex;
			flex: 1;
			flex-direction: column;
			gap: 3px;
			min-width: 0;
		}

		<?php
		/**
		 * The name and the pill of what the person did share one line whatever the name is: a name too long
		 * for the row ends in an ellipsis instead of pushing the pill onto a line of its own. The whole name
		 * is never lost - it is written in the title of the row and in the list of the members.
		 */
		?>
		.sign-protocol__person-line {
			display: flex;
			align-items: center;
			gap: 8px;
			min-width: 0;
		}

		.sign-protocol__person-name {
			overflow: hidden;
			min-width: 0;
			white-space: nowrap;
			text-overflow: ellipsis;
			word-break: break-word;
		}

		.sign-protocol__person-sub {
			overflow: hidden;
			color: var(--ui-color-base-4, #a8adb4);
			white-space: nowrap;
			text-overflow: ellipsis;
			word-break: break-word;
		}

		.sign-protocol__party-icons {
			display: flex;
			flex: 0 0 auto;
			align-items: center;
			gap: 6px;
		}

		.sign-protocol__party-plus {
			display: inline-flex;
			align-items: center;
			color: var(--ui-color-accent-main-primary, #0075ff);
		}

		<?php // the hairline of the mockup stands right before the chain of marks, pushed to their side ?>
		.sign-protocol__party-divider {
			flex: none;
			width: 1px;
			height: 28px;
			margin-left: auto;
			margin-right: 12px;
			background: var(--ui-color-divider-default, #dfe0e3);
		}

		<?php // a mark tells what it stands for by the same bubble the question mark of the status uses ?>
		.sign-protocol__party-icon {
			position: relative;
			display: inline-flex;
			align-items: center;
			justify-content: center;
			width: 30px;
			height: 30px;
			border-radius: 8px;
		}

		<?php
		/**
		 * The marks stand at the right edge of the row, so their bubble hangs by its right side: centred on
		 * the mark it would leave the sheet and give it a scrollbar of its own.
		 */
		?>
		.sign-protocol__tip--mark {
			left: auto;
			right: -22px;
			display: flex;
			flex-direction: column;
			gap: 2px;
			text-align: right;
			transform: none;
		}

		<?php // the wave stands clear of the rounded corner: over it the two shapes merge into a step ?>
		.sign-protocol__tip--mark::before {
			left: auto;
			right: 20px;
			transform: none;
		}

		.sign-protocol__tip-line {
			opacity: 0.75;
			font-size: var(--ui-font-size-xs, 12px);
		}

		.sign-protocol__party-icon:hover .sign-protocol__tip,
		.sign-protocol__party-icon:focus-visible .sign-protocol__tip {
			opacity: 1;
			visibility: visible;
		}

		.sign-protocol__party-icon--company {
			background: var(--ui-color-accent-soft-blue-2, #e5f4fd);
			color: var(--ui-color-accent-main-primary, #0075ff);
		}

		<?php // signing by Bitrix24 itself is marked in the green of the portal, not in a brand of somebody else ?>
		.sign-protocol__party-icon--provider {
			background: var(--ui-color-accent-soft-green-3, #e7fff5);
			color: var(--ui-color-accent-extra-grass, #24b547);
		}

		<?php // the brand blue of the Goskey mark itself (sign/v2/b2e/company-selector asset), not a theme token ?>
		.sign-protocol__party-icon--goskey {
			background: #0a2896;
			color: var(--ui-color-base-white-fixed, #ffffff);
		}

		.sign-protocol__party-icon--1c {
			background: #ffd54c;
			color: #d0021b;
		}

		.sign-protocol__facepile-arrow {
			display: inline-flex;
			margin-left: auto;
			color: var(--ui-color-base-4, #a8adb4);
		}

		.sign-protocol__facepile {
			display: flex;
			align-items: center;
			width: 100%;
			padding: 12px 16px;
			border: 1px solid var(--ui-color-divider-less, #edeef0);
			border-radius: 12px;
			background: transparent;
			cursor: pointer;
			text-align: left;
		}

		.sign-protocol__facepile:hover {
			background: var(--ui-color-bg-content-secondary, #f6fafb);
		}

		.sign-protocol__facepile:focus-visible {
			outline: 2px solid var(--ui-color-accent-main-primary, #0075ff);
			outline-offset: 1px;
		}

		<?php
		/**
		 * The faces of the row are avatars of the library and are sized by it. The row only overlaps them
		 * and cuts a ring of the card out of the one below - a shadow, so the size stays the size.
		 */
		?>
		.sign-protocol__face {
			flex: none;
			border-radius: 50%;
			box-shadow: 0 0 0 2px var(--ui-color-bg-content-primary, #ffffff);
		}

		.sign-protocol__face + .sign-protocol__face {
			margin-left: -6px;
		}

		.sign-protocol__face-more {
			display: inline-flex;
			align-items: center;
			justify-content: center;
			min-width: 32px;
			height: 32px;
			margin-left: 8px;
			padding: 0 8px;
			border-radius: 16px;
			background: var(--ui-color-accent-soft-blue-2, #e5f4fd);
			color: var(--ui-color-accent-extra-darkblue, #2067b0);
		}

		/**
		 * Both the printable view and the list of the members take a request, so the reader is told that
		 * something is happening: a click that answers in a second still looks like it did nothing.
		 */
		.sign-protocol__loader {
			position: fixed;
			inset: 0;
			display: flex;
			align-items: center;
			justify-content: center;
			background: rgba(255, 255, 255, 0.6);
			z-index: 100;
		}

		.sign-protocol__loader[hidden] {
			display: none;
		}

		.sign-protocol__spinner {
			width: 32px;
			height: 32px;
			border: 3px solid var(--ui-color-base-6, #dfe0e3);
			border-top-color: var(--ui-color-primary, #2fc6f6);
			border-radius: 50%;
			animation: sign-protocol-spin 0.8s linear infinite;
		}

		@media (prefers-reduced-motion: reduce) {
			.sign-protocol__spinner {
				animation-duration: 2s;
			}
		}

		@keyframes sign-protocol-spin {
			to {
				transform: rotate(360deg);
			}
		}

		.sign-protocol__card .sign-protocol__alert {
			margin: 16px 0 0;
		}

		/* the printable view lives here only to be sent to the printer, so it takes no room and is not read */
		.sign-protocol__print-frame {
			position: fixed;
			right: 0;
			bottom: 0;
			width: 0;
			height: 0;
			border: 0;
			visibility: hidden;
		}
	</style>
	<?php
	/**
	 * The viewer of the document. The overlay is dark by design in either theme, so its own colors are
	 * the fixed white over fixed translucent blacks - the tokens of the page underneath do not reach it.
	 * The loader stands above it (z-index 100): printing is started from here, and its spinner must be
	 * seen over the dark glass.
	 *
	 * The rules live in a sheet of their own: a page opened in a slider moves the viewer to the top
	 * document so the glass covers the whole screen, and this sheet is copied there along with it.
	 */
	?>
	<style data-sign-protocol-viewer-css>
		.sign-protocol__viewer {
			position: fixed;
			inset: 0;
			z-index: 90;
			display: flex;
			flex-direction: column;
		}

		.sign-protocol__viewer[hidden] {
			display: none;
		}

		<?php // the container is focused by script on open; the ring belongs to the keyboard, not to it ?>
		.sign-protocol__viewer:focus {
			outline: none;
		}

		<?php
		/**
		 * The UA rule for [hidden] loses to any author display, so every part of the viewer that is shown
		 * and hidden by the script restates it: without this, a book of one page keeps its arrows and an
		 * empty ribbon of thumbnails.
		 */
		?>
		.sign-protocol__viewer [hidden] {
			display: none !important;
		}

		<?php // the fade of the portal slider itself: through it the theme shows dark blue, as under a drawer ?>
		.sign-protocol__viewer-backdrop {
			position: absolute;
			inset: 0;
			background: rgba(0, 0, 0, 0.4);
		}

		.sign-protocol__viewer-top {
			position: relative;
			display: flex;
			justify-content: flex-end;
			gap: 8px;
			padding: 16px 20px;
		}

		<?php // square chips with rounded corners, after the mockup of the viewer ?>
		.sign-protocol__viewer-chip {
			display: inline-flex;
			align-items: center;
			justify-content: center;
			width: 40px;
			height: 40px;
			padding: 0;
			border: none;
			border-radius: 12px;
			background: rgba(255, 255, 255, 0.16);
			color: var(--ui-color-base-white-fixed, #ffffff);
			cursor: pointer;
		}

		.sign-protocol__viewer-chip:hover {
			background: rgba(255, 255, 255, 0.28);
		}

		.sign-protocol__viewer-chip:focus-visible,
		.sign-protocol__viewer-arrow:focus-visible,
		.sign-protocol__viewer-thumb:focus-visible {
			outline: 2px solid var(--ui-color-base-white-fixed, #ffffff);
			outline-offset: 1px;
		}

		.sign-protocol__viewer-stage {
			position: relative;
			display: flex;
			flex: 1;
			align-items: center;
			justify-content: center;
			min-height: 0;
			padding: 8px 76px;
		}

		.sign-protocol__viewer-page {
			position: relative;
			display: flex;
			height: 100%;
			max-width: 100%;
		}

		<?php // the sheet fills the height of the glass whatever the size it was rendered at ?>
		.sign-protocol__viewer-page img {
			height: 100%;
			width: auto;
			max-width: 100%;
			object-fit: contain;
			border-radius: 8px;
			background: var(--ui-color-base-white-fixed, #ffffff);
			box-shadow: 0 8px 40px rgba(0, 0, 0, 0.5);
		}

		.sign-protocol__viewer-none {
			display: flex;
			flex-direction: column;
			align-items: center;
			gap: 10px;
			color: var(--ui-color-base-white-fixed, #ffffff);
			opacity: 0.85;
		}

		<?php // the number lives on the sheet itself: it names the page it stands on ?>
		.sign-protocol__viewer-counter {
			position: absolute;
			right: 12px;
			bottom: 12px;
			padding: 4px 10px;
			border-radius: 14px;
			background: rgba(0, 0, 0, 0.62);
			color: var(--ui-color-base-white-fixed, #ffffff);
		}

		.sign-protocol__viewer-arrow {
			position: absolute;
			top: 50%;
			display: inline-flex;
			align-items: center;
			justify-content: center;
			width: 48px;
			height: 48px;
			padding: 0;
			border: none;
			border-radius: 50%;
			background: rgba(255, 255, 255, 0.16);
			color: var(--ui-color-base-white-fixed, #ffffff);
			transform: translateY(-50%);
			cursor: pointer;
		}

		.sign-protocol__viewer-arrow:hover {
			background: rgba(255, 255, 255, 0.28);
		}

		<?php // not :disabled - a button disabled under the keyboard drops the focus it holds ?>
		.sign-protocol__viewer-arrow[aria-disabled="true"] {
			opacity: 0.35;
			cursor: default;
		}

		.sign-protocol__viewer-arrow[aria-disabled="true"]:hover {
			background: rgba(255, 255, 255, 0.16);
		}

		<?php // the arrows live inside the sheet box and stand by its sides whatever the screen is ?>
		.sign-protocol__viewer-arrow--prev {
			left: -64px;
		}

		.sign-protocol__viewer-arrow--next {
			right: -64px;
		}

		.sign-protocol__viewer-thumbs {
			position: relative;
			display: flex;
			gap: 8px;
			padding: 12px 20px 20px;
			overflow-x: auto;
		}

		<?php
		/**
		 * Auto margins in place of `justify-content: safe center`: they center a short ribbon the same way,
		 * and a browser that drops `safe` (Safari) would otherwise clip the first pages of a long one.
		 */
		?>
		.sign-protocol__viewer-thumb:first-child {
			margin-left: auto;
		}

		.sign-protocol__viewer-thumb:last-child {
			margin-right: auto;
		}

		.sign-protocol__viewer-thumb {
			flex: none;
			width: 56px;
			height: 72px;
			padding: 0;
			border: 2px solid transparent;
			border-radius: 6px;
			background: var(--ui-color-base-white-fixed, #ffffff);
			overflow: hidden;
			opacity: 0.65;
			cursor: pointer;
		}

		.sign-protocol__viewer-thumb img {
			width: 100%;
			height: 100%;
			object-fit: cover;
			object-position: top;
		}

		.sign-protocol__viewer-thumb--current,
		.sign-protocol__viewer-thumb:hover {
			border-color: var(--ui-color-base-white-fixed, #ffffff);
			opacity: 1;
		}

		<?php // hosted in the top document the glass must stand above the slider of the portal ?>
		.sign-protocol__viewer--host {
			z-index: 10000;
		}

		<?php // the right bar of the air shell shines through the glass: the chips step aside from it ?>
		.sign-protocol__viewer--host .sign-protocol__viewer-top {
			padding-right: 88px;
		}

		@media print {
			.sign-protocol__viewer {
				display: none;
			}
		}

		@media screen and (max-width: 640px) {
			.sign-protocol__viewer-top {
				padding: 10px 12px;
			}

			.sign-protocol__viewer-stage {
				padding: 4px 52px;
			}

			<?php // a narrow screen clamps the sheet by width; sized by height it would strand the counter ?>
			.sign-protocol__viewer-page {
				height: auto;
				max-height: 100%;
			}

			.sign-protocol__viewer-page img {
				width: 100%;
				height: auto;
				max-height: 100%;
			}

			.sign-protocol__viewer-arrow {
				width: 40px;
				height: 40px;
			}

			<?php // a narrow screen has no air beside the sheet: the arrows step onto its edges ?>
			.sign-protocol__viewer-arrow--prev {
				left: 8px;
			}

			.sign-protocol__viewer-arrow--next {
				right: 8px;
			}

			.sign-protocol__viewer-thumb {
				width: 44px;
				height: 56px;
			}
		}
	</style>
	<style>
		<?php // the page behind the glass must not scroll along with the wheel over the viewer ?>
		body.sign-protocol--viewer-open {
			overflow: hidden;
		}

		/* printing this screen directly prints the cards as they stand, without the controls around them */
		@media print {
			body {
				padding: 0;
				background: var(--ui-color-bg-content-primary, #ffffff);
			}

			.sign-protocol__loader {
				display: none;
			}

			<?php // Ctrl+P over the open viewer prints the page behind it - whole, not clipped by the lock ?>
			body.sign-protocol--viewer-open {
				overflow: visible;
			}
		}

		@media screen and (max-width: 640px) {
			body {
				padding: 12px;
			}

			.sign-protocol__card {
				padding: 16px;
			}

			.sign-protocol__doc {
				flex-wrap: wrap;
			}

			.sign-protocol__tip {
				max-width: calc(100vw - 32px);
				left: auto;
				right: -10px;
				transform: none;
			}

			.sign-protocol__tip::before {
				left: auto;
				right: 8px;
				transform: none;
			}
		}
	</style>
</head>
<body class="sign-protocol">
	<div class="sign-protocol__loader" data-test-id="sign-protocol-loader" hidden>
		<span
			class="sign-protocol__spinner"
			role="status"
			aria-label="<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_LOADING')) ?>"
		></span>
	</div>

	<div class="sign-protocol__frame ui-text --md">
		<?php // the sheet is named once at the top; the ear of the slider stays a bare cross ?>
		<h1 class="sign-protocol__title ui-headline --md" data-test-id="sign-protocol-title">
			<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_SCREEN_TITLE')) ?>
		</h1>
		<?php if ($view['error'] !== null): ?>
			<div class="sign-protocol__card" data-test-id="sign-protocol-error">
				<?php $view['renderEmptyState'](
					match ($view['error']) {
						'ACCESS_DENIED' => 'lock',
						'DOCUMENT_NOT_FOUND' => 'search',
						default => 'doc',
					},
					Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_ERROR_' . $view['error']),
				); ?>
			</div>
		<?php else: ?>
			<div class="sign-protocol__card" data-test-id="sign-protocol-document-card">
				<div class="sign-protocol__doc">
					<?php
					/**
					 * The face of the first page, when the blank has one: clicking it opens the document in
					 * the viewer. A document without a face is headed by the icon and opens the viewer just
					 * the same - the actions of the sheet live there.
					 */
					?>
					<?php if ($previewUrl !== ''): ?>
						<a
							class="sign-protocol__doc-preview"
							href="<?= $escape($previewUrl) ?>"
							target="_blank"
							rel="noopener"
							aria-label="<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_PREVIEW_OPEN')) ?>"
							aria-haspopup="dialog"
							data-test-id="sign-protocol-document-preview"
						>
							<img src="<?= $escape($previewUrl) ?>" alt="" loading="lazy">
							<span class="sign-protocol__doc-zoom" title="<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_PREVIEW_OPEN')) ?>">
								<span class="sign-protocol__doc-zoom-btn">
									<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
										<circle cx="10.5" cy="10.5" r="6" stroke="currentColor" stroke-width="1.7"/>
										<path d="m15 15 5 5M8 10.5h5M10.5 8v5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
									</svg>
								</span>
							</span>
						</a>
					<?php else: ?>
						<?php // a document with no face still opens the viewer: printing lives there ?>
						<button
							class="sign-protocol__doc-preview"
							type="button"
							aria-label="<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_PREVIEW_OPEN')) ?>"
							aria-haspopup="dialog"
							data-test-id="sign-protocol-document-preview"
						>
							<?php // the glyph of ui.icon-set/outline/file.svg ?>
							<svg width="36" height="36" viewBox="0 0 24 24" fill="none" aria-hidden="true">
								<path d="M14.4998 11.2695H9.4998C9.1098 11.2695 8.7998 11.5795 8.7998 11.9695C8.7998 12.3595 9.1098 12.6695 9.4998 12.6695H14.4998C14.8898 12.6695 15.1998 12.3595 15.1998 11.9695C15.1998 11.5795 14.8898 11.2695 14.4998 11.2695Z" fill="currentColor"/>
								<path d="M9.4998 14.2695H13.2198C13.6098 14.2695 13.9198 14.5795 13.9198 14.9695C13.9198 15.3595 13.6098 15.6695 13.2198 15.6695H9.4998C9.1098 15.6695 8.7998 15.3595 8.7998 14.9695C8.7998 14.5795 9.1098 14.2695 9.4998 14.2695Z" fill="currentColor"/>
								<path fill-rule="evenodd" clip-rule="evenodd" d="M18.2998 8.01C18.1698 7.68 17.9698 7.39 17.7298 7.14L15.4098 4.78C15.1598 4.53 14.8798 4.34 14.5498 4.2C14.2298 4.07 13.9198 4.02 13.5398 4H8.13977C7.43977 4 6.77977 4.28 6.27977 4.78C5.77977 5.28 5.50977 5.95 5.50977 6.67V17.34C5.50977 18.05 5.77977 18.72 6.27977 19.23C6.76977 19.73 7.44977 20.01 8.13977 20.01H15.8798C16.5798 20.01 17.2398 19.73 17.7398 19.23C18.2398 18.73 18.5098 18.06 18.5098 17.34V9.04C18.5098 8.69 18.4398 8.34 18.3098 8.02L18.2998 8.01ZM16.7298 8.12C16.8003 8.19056 16.8475 8.27668 16.892 8.35777L16.9098 8.39H14.7798C14.5998 8.39 14.4198 8.32 14.2898 8.19C14.1598 8.06 14.0898 7.89 14.0898 7.71V5.55C14.1998 5.61 14.3098 5.67 14.3998 5.76L16.7298 8.12ZM16.7298 18.24C16.4998 18.48 16.1898 18.6 15.8598 18.6H8.11977C7.79977 18.6 7.47977 18.47 7.25977 18.24C7.01977 18 6.88977 17.68 6.88977 17.34V6.67C6.88977 6.33 7.01977 6 7.25977 5.77C7.48977 5.54 7.79977 5.41 8.11977 5.41H12.6798V7.72C12.6798 8.28 12.8998 8.8 13.2898 9.2C13.6798 9.59 14.2198 9.81 14.7698 9.81H17.0798V17.35C17.0798 17.69 16.9498 18.01 16.7098 18.25L16.7298 18.24Z" fill="currentColor"/>
							</svg>
							<span class="sign-protocol__doc-zoom" title="<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_PREVIEW_OPEN')) ?>">
								<span class="sign-protocol__doc-zoom-btn">
									<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
										<circle cx="10.5" cy="10.5" r="6" stroke="currentColor" stroke-width="1.7"/>
										<path d="m15 15 5 5M8 10.5h5M10.5 8v5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
									</svg>
								</span>
							</span>
						</button>
					<?php endif; ?>
					<div class="sign-protocol__doc-info">
						<h2
							class="sign-protocol__doc-title ui-headline --sm"
							data-test-id="sign-protocol-document-title"
						>
							<?= $escape($header['documentTitle'] ?? '') ?>
						</h2>
						<dl class="sign-protocol__doc-props">
							<div class="sign-protocol__doc-prop">
								<dt class="ui-text --2xs"><?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_COMPANY')) ?></dt>
								<dd class="ui-text --xs" data-test-id="sign-protocol-company">
									<?= $escape(($header['companyName'] ?? null) ?? $view['emptyValue']()) ?>
								</dd>
							</div>
							<div class="sign-protocol__doc-prop">
								<dt class="ui-text --2xs"><?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_DOCUMENT_NUMBER')) ?></dt>
								<dd class="ui-text --xs"><?= $escape((string)($header['documentNumber'] ?? '')) ?></dd>
							</div>
							<div class="sign-protocol__doc-prop">
								<dt class="ui-text --2xs"><?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_PROCESS_ID')) ?></dt>
								<dd class="ui-text --xs"><?= $escape((string)($header['processId'] ?? '')) ?></dd>
							</div>
							<?php if ((string)($header['completedAt'] ?? '') !== ''): ?>
								<div class="sign-protocol__doc-prop">
									<dt class="ui-text --2xs"><?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_COMPLETED_AT')) ?></dt>
									<dd class="ui-text --xs" data-test-id="sign-protocol-completed-at">
										<?= $escape($view['formatDateHuman']($header['completedAt'])) ?>
									</dd>
								</div>
							<?php endif; ?>
							<div class="sign-protocol__doc-prop">
								<dt class="ui-text --2xs"><?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_TIME_ZONE')) ?></dt>
								<dd class="ui-text --xs" data-test-id="sign-protocol-time-zone"><?= $escape($view['formatTimeZone']()) ?></dd>
							</div>
							<div class="sign-protocol__doc-prop">
								<dt class="ui-text --2xs"><?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_DOC_STATUS_LABEL')) ?></dt>
								<dd class="ui-text --xs">
									<span class="sign-protocol__status-line">
										<?php $view['renderChip'](
											(string)$docChip['label'],
											(string)$docChip['tint'],
											'--s',
											'sign-protocol-document-status',
										); ?>
										<?php // the question mark of the mockup - ui.icon-set/outline/question-l.svg ?>
										<span
											class="sign-protocol__hint"
											aria-label="<?= $escape($statusTip) ?>"
											tabindex="0"
											data-test-id="sign-protocol-status-hint"
										>
											<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
												<?php // the ring is the icon's own container in the mockup; the glyph inside is untouched question-l ?>
												<circle cx="12" cy="12" r="10.6" stroke="currentColor" stroke-width="1.8"/>
												<path transform="translate(12 12) scale(0.72) translate(-12 -12)" d="M9.68151 6.39592C9.1745 6.85324 8.90907 7.44094 8.82418 7.95028C8.76062 8.33162 8.39996 8.58924 8.01862 8.52568C7.63728 8.46212 7.37967 8.10147 7.44323 7.72013C7.57399 6.93553 7.97547 6.04938 8.74382 5.35634C9.52273 4.65376 10.6368 4.1875 12.117 4.1875C13.1252 4.1875 14.3956 4.45068 15.4344 5.19512C16.5066 5.96343 17.2802 7.21087 17.2802 9.03194C17.2801 10.9771 15.8433 12.2016 14.7256 13.1542L14.6513 13.2175C14.0637 13.7183 13.5489 14.1571 13.1676 14.637C12.7926 15.1089 12.5861 15.5742 12.5861 16.1121C12.5861 16.4987 12.2727 16.8121 11.8861 16.8121C11.4995 16.8121 11.1861 16.4987 11.1861 16.1121C11.1861 15.1653 11.5664 14.4018 12.0715 13.766C12.5395 13.177 13.1477 12.659 13.698 12.1904L13.779 12.1214C15.0031 11.078 15.8801 10.2527 15.8802 9.03193C15.8802 7.66472 15.3263 6.83994 14.619 6.33311C13.8784 5.8024 12.9171 5.5875 12.117 5.5875C10.9477 5.5875 10.178 5.94812 9.68151 6.39592Z" fill="currentColor"/>
												<path transform="translate(12 12) scale(0.72) translate(-12 -12)" d="M11 19C11 18.4477 11.4477 18 12 18C12.5523 18 13 18.4477 13 19C13 19.5523 12.5523 20 12 20C11.4477 20 11 19.5523 11 19Z" fill="currentColor"/>
											</svg>
											<?php // the tooltip of the portal's hint, told in CSS: this page ships no popup JS ?>
											<span class="sign-protocol__tip" role="tooltip" aria-hidden="true"><?= $escape($statusTip) ?></span>
										</span>
									</span>
								</dd>
							</div>
						</dl>
					</div>
				</div>
			</div>

			<?php if ($view['limitExceeded']): ?>
				<div class="sign-protocol__card" data-test-id="sign-protocol-limit-exceeded">
					<?php $view['renderEmptyState']('people', Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_LIMIT_EXCEEDED', [
						'#LIMIT#' => (string)($arResult['MAX_ROWS'] ?? 2000),
					])); ?>
				</div>
			<?php else: ?>
				<?php if (!$view['signatureDataAvailable']): ?>
					<div data-test-id="sign-protocol-signature-data-unavailable">
						<?php $view['renderWarning'](Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_SIGNATURE_DATA_UNAVAILABLE')); ?>
					</div>
				<?php endif; ?>

				<?php if ($companySubsections !== []): ?>
					<div class="sign-protocol__card" data-test-id="sign-protocol-company-side">
						<div class="sign-protocol__section-head">
							<h3 class="sign-protocol__section-title ui-headline --xs">
								<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_SIDE_COMPANY')) ?>
							</h3>
						</div>
						<?php foreach ($companySubsections as $subsection): ?>
							<div class="sign-protocol__sub-label ui-text --2xs"><?= $escape($subsection['label']) ?></div>
							<?php foreach ($subsection['rows'] as $row): ?>
								<?php $view['renderPersonRow']($row, $header, $subsection['withIcons']); ?>
							<?php endforeach; ?>
						<?php endforeach; ?>
					</div>
				<?php endif; ?>

				<?php if ($employeesTotal > 0 || $employeeRows !== []): ?>
					<div class="sign-protocol__card" data-test-id="sign-protocol-employees">
						<div class="sign-protocol__section-head">
							<h3 class="sign-protocol__section-title ui-headline --xs">
								<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_SIDE_EMPLOYEES')) ?>
							</h3>
							<?php $view['renderSectionCounter']($employeesSigned, $employeesTotal); ?>
						</div>
						<div class="sign-protocol__sub-label ui-text --2xs">
							<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_EMPLOYEES_HINT')) ?>
						</div>
						<?php $view['renderFacepile']($employeeRows, $employeesTotal, $membersUrl); ?>
					</div>
				<?php endif; ?>
			<?php endif; ?>

			<?php
			/**
			 * No footnote card on the screen: the chip of the document status already says the signing is
			 * still running. Paper keeps the footnote - a sheet read later must say on itself that it was
			 * printed mid-way.
			 */
			?>
		<?php endif; ?>
	</div>

	<?php if ($hasContent && ($previewUrl !== '' || $printUrl !== '')): ?>
		<?php
		/**
		 * The viewer of the document: the screen goes dark, the current page stands in the middle with the
		 * arrows at its sides and its number in its corner, the other pages wait below as thumbnails. The
		 * actions of the sheet - printing and saving - stand in its top corner: they are about the document,
		 * so they live where the document is looked at.
		 */
		?>
		<div
			class="sign-protocol__viewer"
			role="dialog"
			aria-modal="true"
			tabindex="-1"
			aria-label="<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_VIEWER_LABEL')) ?>"
			data-document-uid="<?= $escape($documentUid) ?>"
			data-sessid="<?= $escape(bitrix_sessid()) ?>"
			data-test-id="sign-protocol-viewer"
			hidden
		>
			<div class="sign-protocol__viewer-backdrop" data-test-id="sign-protocol-viewer-backdrop"></div>
			<div class="sign-protocol__viewer-top">
				<?php // a document that offers no printable view offers no chips of it either ?>
				<?php if ($printUrl !== ''): ?>
					<button
						class="sign-protocol__viewer-chip"
						type="button"
						data-print-url="<?= $escape($printUrl) ?>"
						title="<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_BUTTON')) ?>"
						aria-label="<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_BUTTON')) ?>"
						data-test-id="sign-protocol-print-button"
					>
						<svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
							<path
								d="M5 6.5V2.5h8v4M5 13H3.5v-5h11v5H13M5 10.5h8V16H5v-5.5Z"
								stroke="currentColor"
								stroke-width="1.4"
								stroke-linejoin="round"
							/>
						</svg>
					</button>
					<?php
					/**
					 * A reader who needs the protocol as a file gets the same printable view opened as a page
					 * of its own: it asks for the print dialog itself, and the dialog is what saves it as PDF.
					 * The sheet kept as a file is then the sheet that goes to the printer.
					 */
					?>
					<button
						class="sign-protocol__viewer-chip"
						type="button"
						data-print-url="<?= $escape($printUrl) ?>"
						title="<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_DOWNLOAD_BUTTON')) ?>"
						aria-label="<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_DOWNLOAD_BUTTON')) ?>"
						data-test-id="sign-protocol-download-button"
					>
						<svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
							<path
								d="M9 2.5v9m0 0 3.5-3.5M9 11.5 5.5 8"
								stroke="currentColor"
								stroke-width="1.4"
								stroke-linecap="round"
								stroke-linejoin="round"
							/>
							<path
								d="M3.5 13v1.5c0 .6.4 1 1 1h9c.6 0 1-.4 1-1V13"
								stroke="currentColor"
								stroke-width="1.4"
								stroke-linecap="round"
							/>
						</svg>
					</button>
				<?php endif; ?>
				<button
					class="sign-protocol__viewer-chip"
					type="button"
					title="<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_VIEWER_CLOSE')) ?>"
					aria-label="<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_VIEWER_CLOSE')) ?>"
					data-test-id="sign-protocol-viewer-close"
				>
					<svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
						<path d="m4.5 4.5 9 9m0-9-9 9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
					</svg>
				</button>
			</div>
			<div class="sign-protocol__viewer-stage">
				<div class="sign-protocol__viewer-page">
					<img
						<?php if ($previewUrl !== ''): ?>src="<?= $escape($previewUrl) ?>"<?php else: ?>hidden<?php endif; ?>
						alt="<?= $escape((string)Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_VIEWER_THUMB', ['#N#' => '1'])) ?>"
						data-test-id="sign-protocol-viewer-page"
					>
					<?php // the pages may simply not exist yet - the glass then says so instead of showing nothing ?>
					<div class="sign-protocol__viewer-none" data-test-id="sign-protocol-viewer-none" hidden>
						<?php // the glyph of ui.icon-set/outline/file.svg ?>
						<svg width="40" height="40" viewBox="0 0 24 24" fill="none" aria-hidden="true">
							<path d="M14.4998 11.2695H9.4998C9.1098 11.2695 8.7998 11.5795 8.7998 11.9695C8.7998 12.3595 9.1098 12.6695 9.4998 12.6695H14.4998C14.8898 12.6695 15.1998 12.3595 15.1998 11.9695C15.1998 11.5795 14.8898 11.2695 14.4998 11.2695Z" fill="currentColor"/>
							<path d="M9.4998 14.2695H13.2198C13.6098 14.2695 13.9198 14.5795 13.9198 14.9695C13.9198 15.3595 13.6098 15.6695 13.2198 15.6695H9.4998C9.1098 15.6695 8.7998 15.3595 8.7998 14.9695C8.7998 14.5795 9.1098 14.2695 9.4998 14.2695Z" fill="currentColor"/>
							<path fill-rule="evenodd" clip-rule="evenodd" d="M18.2998 8.01C18.1698 7.68 17.9698 7.39 17.7298 7.14L15.4098 4.78C15.1598 4.53 14.8798 4.34 14.5498 4.2C14.2298 4.07 13.9198 4.02 13.5398 4H8.13977C7.43977 4 6.77977 4.28 6.27977 4.78C5.77977 5.28 5.50977 5.95 5.50977 6.67V17.34C5.50977 18.05 5.77977 18.72 6.27977 19.23C6.76977 19.73 7.44977 20.01 8.13977 20.01H15.8798C16.5798 20.01 17.2398 19.73 17.7398 19.23C18.2398 18.73 18.5098 18.06 18.5098 17.34V9.04C18.5098 8.69 18.4398 8.34 18.3098 8.02L18.2998 8.01ZM16.7298 8.12C16.8003 8.19056 16.8475 8.27668 16.892 8.35777L16.9098 8.39H14.7798C14.5998 8.39 14.4198 8.32 14.2898 8.19C14.1598 8.06 14.0898 7.89 14.0898 7.71V5.55C14.1998 5.61 14.3098 5.67 14.3998 5.76L16.7298 8.12ZM16.7298 18.24C16.4998 18.48 16.1898 18.6 15.8598 18.6H8.11977C7.79977 18.6 7.47977 18.47 7.25977 18.24C7.01977 18 6.88977 17.68 6.88977 17.34V6.67C6.88977 6.33 7.01977 6 7.25977 5.77C7.48977 5.54 7.79977 5.41 8.11977 5.41H12.6798V7.72C12.6798 8.28 12.8998 8.8 13.2898 9.2C13.6798 9.59 14.2198 9.81 14.7698 9.81H17.0798V17.35C17.0798 17.69 16.9498 18.01 16.7098 18.25L16.7298 18.24Z" fill="currentColor"/>
						</svg>
						<span class="ui-text --sm"><?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_VIEWER_NO_PAGES')) ?></span>
					</div>
					<?php // the reader who cannot see the page turn is told the new number ?>
					<span
						class="sign-protocol__viewer-counter ui-text --xs"
						aria-live="polite"
						aria-atomic="true"
						data-test-id="sign-protocol-viewer-counter"
						hidden
					></span>
					<button
						class="sign-protocol__viewer-arrow sign-protocol__viewer-arrow--prev"
						type="button"
						aria-label="<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_VIEWER_PREV_PAGE')) ?>"
						data-test-id="sign-protocol-viewer-prev"
						hidden
					>
						<?php // the glyph of ui.icon-set/outline/arrow-left-l.svg ?>
						<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
							<path d="M10.4944 6.50483C10.7678 6.7782 10.7678 7.22141 10.4944 7.49478L6.69036 11.2988L18.9998 11.2988C19.3864 11.2988 19.6998 11.6122 19.6998 11.9988C19.6998 12.3854 19.3864 12.6988 18.9998 12.6988L6.68878 12.6988L10.4944 16.5045C10.7678 16.7778 10.7678 17.221 10.4944 17.4944C10.221 17.7678 9.77783 17.7678 9.50446 17.4944L4.50483 12.4948C4.36861 12.3586 4.30027 12.1802 4.29981 12.0016C4.29981 12.0008 4.2998 12 4.2998 11.9992C4.2998 11.7971 4.38551 11.6145 4.52256 11.4867L9.50446 6.50483C9.77783 6.23146 10.221 6.23146 10.4944 6.50483Z" fill="currentColor"/>
						</svg>
					</button>
					<button
						class="sign-protocol__viewer-arrow sign-protocol__viewer-arrow--next"
						type="button"
						aria-label="<?= $escape(Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_VIEWER_NEXT_PAGE')) ?>"
						data-test-id="sign-protocol-viewer-next"
						hidden
					>
						<?php // the glyph of ui.icon-set/outline/arrow-right-l.svg ?>
						<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
							<path d="M13.5056 6.50483C13.2322 6.7782 13.2322 7.22141 13.5056 7.49478L17.3106 11.2998L4.9998 11.2998C4.61321 11.2998 4.2998 11.6132 4.2998 11.9998C4.2998 12.3864 4.61321 12.6998 4.9998 12.6998L17.3102 12.6998L13.5056 16.5045C13.2322 16.7778 13.2322 17.221 13.5056 17.4944C13.779 17.7678 14.2222 17.7678 14.4955 17.4944L19.4952 12.4948C19.6319 12.358 19.7002 12.1788 19.7002 11.9996C19.7002 11.8204 19.6319 11.6412 19.4952 11.5045L14.4955 6.50483C14.2222 6.23146 13.779 6.23146 13.5056 6.50483Z" fill="currentColor"/>
						</svg>
					</button>
				</div>
			</div>
			<div class="sign-protocol__viewer-thumbs" data-test-id="sign-protocol-viewer-thumbs" hidden></div>
		</div>
	<?php endif; ?>

	<script>
		(function () {
			var loader = document.querySelector('[data-test-id="sign-protocol-loader"]');

			var showLoader = function () {
				if (loader)
				{
					loader.removeAttribute('hidden');
				}
			};
			var hideLoader = function () {
				if (loader)
				{
					loader.setAttribute('hidden', 'hidden');
				}
			};

			// a reader who returns to the page from the history must not find the loader still spinning
			window.addEventListener('pageshow', hideLoader);

			/**
			 * The whole list of the members is a page of its own, and it opens in a slider of its own: the
			 * reader keeps the protocol behind it. Where no slider is reachable the list opens as a page.
			 */
			var facepile = document.querySelector('[data-test-id="sign-protocol-facepile"]');
			if (facepile)
			{
				facepile.addEventListener('click', function () {
					var url = facepile.getAttribute('data-members-url');
					if (!url)
					{
						return;
					}

					try
					{
						var host = window.parent;
						var sidePanel = host && host !== window && host.BX ? host.BX.SidePanel : null;
						if (sidePanel && sidePanel.Instance)
						{
							/**
							 * No width: a slider that names none stretches from the left boundary of the
							 * slider under it to the edge of the window - the list of the members is wide,
							 * and the columns that still do not fit are scrolled inside it. The list of a
							 * living process changes, so it is not cached.
							 */
							sidePanel.Instance.open(url, { cacheable: false });

							return;
						}
					}
					catch (error)
					{
						// the slider is not reachable - the page is
					}

					window.open(url, '_blank');
				});
			}

			/** Esc turns the status tooltip off until the pointer or the focus leaves it (WCAG 1.4.13). */
			(function () {
				var hint = document.querySelector('[data-test-id="sign-protocol-status-hint"]');
				if (!hint)
				{
					return;
				}
				document.addEventListener('keydown', function (event) {
					if (event.key === 'Escape')
					{
						hint.setAttribute('data-tip-off', '');
					}
				});
				hint.addEventListener('mouseleave', function () {
					hint.removeAttribute('data-tip-off');
				});
				hint.addEventListener('blur', function () {
					hint.removeAttribute('data-tip-off');
				});
			})();

			var closeViewer = function () {};

			/**
			 * The viewer of the document. It opens on the click on the preview, shows one page in the middle
			 * and the rest as thumbnails below. The pages are asked for once by the uid of the document when
			 * the viewer first opens; until they arrive, the first page - already on the screen as the
			 * preview - is the whole book.
			 */
			(function () {
				var viewer = document.querySelector('[data-test-id="sign-protocol-viewer"]');
				var opener = document.querySelector('[data-test-id="sign-protocol-document-preview"]');
				if (!viewer || !opener)
				{
					return;
				}

				var pageImage = viewer.querySelector('[data-test-id="sign-protocol-viewer-page"]');
				var counter = viewer.querySelector('[data-test-id="sign-protocol-viewer-counter"]');
				var prevButton = viewer.querySelector('[data-test-id="sign-protocol-viewer-prev"]');
				var nextButton = viewer.querySelector('[data-test-id="sign-protocol-viewer-next"]');
				var thumbsBox = viewer.querySelector('[data-test-id="sign-protocol-viewer-thumbs"]');
				var closeButton = viewer.querySelector('[data-test-id="sign-protocol-viewer-close"]');
				var backdrop = viewer.querySelector('[data-test-id="sign-protocol-viewer-backdrop"]');
				var counterText = <?= json_encode(
					(string)Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_VIEWER_PAGE_OF'),
					JSON_UNESCAPED_UNICODE,
				) ?>;
				var thumbText = <?= json_encode(
					(string)Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_VIEWER_THUMB'),
					JSON_UNESCAPED_UNICODE,
				) ?>;

				var noneBox = viewer.querySelector('[data-test-id="sign-protocol-viewer-none"]');
				var startSrc = pageImage.getAttribute('src');
				var pages = startSrc ? [startSrc] : [];
				var current = 0;
				var asked = false;
				var lastFocus = null;
				// the pages come from an answer of the network: only an address may pass
				var isPageUrl = function (url) {
					return typeof url === 'string' && (url.charAt(0) === '/' || /^https?:\/\//i.test(url));
				};

				var render = function () {
					var any = pages.length > 0;
					var many = pages.length > 1;
					pageImage.hidden = !any;
					noneBox.hidden = any;
					if (!any)
					{
						counter.hidden = true;
						prevButton.hidden = true;
						nextButton.hidden = true;
						thumbsBox.hidden = true;

						return;
					}
					pageImage.src = pages[current];
					pageImage.alt = thumbText.replace('#N#', String(current + 1));
					counter.hidden = !many;
					counter.textContent = counterText
						.replace('#N#', String(current + 1))
						.replace('#TOTAL#', String(pages.length));
					prevButton.hidden = !many;
					nextButton.hidden = !many;
					// not .disabled: a button disabled under the keyboard drops the focus it holds
					prevButton.setAttribute('aria-disabled', current === 0 ? 'true' : 'false');
					nextButton.setAttribute('aria-disabled', current === pages.length - 1 ? 'true' : 'false');
					thumbsBox.hidden = !many;
					for (var i = 0; i < thumbsBox.children.length; i++)
					{
						var thumb = thumbsBox.children[i];
						thumb.classList.toggle('sign-protocol__viewer-thumb--current', i === current);
						thumb.setAttribute('aria-current', i === current ? 'true' : 'false');
					}
					var currentThumb = thumbsBox.children[current];
					if (currentThumb && typeof currentThumb.scrollIntoView === 'function')
					{
						currentThumb.scrollIntoView({ block: 'nearest', inline: 'nearest' });
					}
				};

				var showPage = function (index) {
					current = pages.length > 0 ? Math.min(Math.max(index, 0), pages.length - 1) : 0;
					render();
				};

				var buildThumbs = function () {
					thumbsBox.textContent = '';
					pages.forEach(function (url, index) {
						var thumb = document.createElement('button');
						thumb.type = 'button';
						thumb.className = 'sign-protocol__viewer-thumb';
						thumb.setAttribute('aria-label', thumbText.replace('#N#', String(index + 1)));
						var image = document.createElement('img');
						image.src = url;
						image.alt = '';
						image.loading = 'lazy';
						thumb.appendChild(image);
						thumb.addEventListener('click', function () {
							showPage(index);
						});
						thumbsBox.appendChild(thumb);
					});
				};

				var applyPages = function (list) {
					if (Array.isArray(list) && list.length > 0)
					{
						pages = list;
					}
					buildThumbs();
					showPage(current);
				};

				/**
				 * The whole book is asked for once - and asked again a few times while the source says it is
				 * still being made (ready=false). Failing all that, the page already on the screen stays alone.
				 */
				var attempts = 0;
				var requestPages = function () {
					attempts++;
					var body = new FormData();
					body.append('uid', viewer.getAttribute('data-document-uid'));
					body.append('sessid', viewer.getAttribute('data-sessid') || '');
					fetch('/bitrix/services/main/ajax.php?action=sign.api_v1.document.pages.list', {
						method: 'POST',
						body: body,
						credentials: 'same-origin',
					})
						.then(function (response) {
							return response.json();
						})
						.then(function (answer) {
							var data = answer && answer.data;
							var got = data && data.pages;
							applyPages((Array.isArray(got) ? got : [])
								.map(function (page) {
									return page && typeof page.url === 'string' ? page.url : '';
								})
								.filter(isPageUrl));
							if (data && data.ready === false && attempts < 5)
							{
								window.setTimeout(requestPages, 3000);
							}
						})
						.catch(function () {
							// the pages did not come - the preview already on the screen is the answer
						});
				};
				var askForPages = function () {
					if (asked)
					{
						return;
					}
					asked = true;

					if (viewer.getAttribute('data-document-uid'))
					{
						requestPages();
					}
				};

				/**
				 * A page in a slider is a strip of the screen, and a glass opened inside it would be a strip
				 * too. The open viewer therefore moves into the top document - the same origin, the whole
				 * screen - together with its own style sheet; the listeners ride along with the nodes. A page
				 * opened on its own keeps the viewer where it is.
				 */
				var hostDoc = null;
				try
				{
					if (window.parent && window.parent !== window && window.parent.document)
					{
						hostDoc = window.parent.document;
					}
				}
				catch (error)
				{
					hostDoc = null;
				}

				var handleKeys = function (event) {
					if (viewer.hidden)
					{
						return;
					}
					if (event.key === 'Escape')
					{
						// eaten before the slider of the portal closes on the same press
						event.preventDefault();
						event.stopPropagation();
						closeViewer();
					}
					else if (event.key === 'ArrowLeft')
					{
						showPage(current - 1);
					}
					else if (event.key === 'ArrowRight')
					{
						showPage(current + 1);
					}
				};

				var sliderEvents = ['SidePanel.Slider:onClose', 'SidePanel.Slider:onDestroy'];
				var hostSlider = null;
				var leaveSlider = function () {
					closeViewer();
					returnViewerFromHost();
				};

				var findHostSlider = function () {
					try
					{
						var host = window.parent;
						var sidePanel = host.BX && host.BX.SidePanel ? host.BX.SidePanel.Instance : null;

						return sidePanel && host.BX.addCustomEvent ? sidePanel.getSliderByWindow(window) : null;
					}
					catch (error)
					{
						return null;
					}
				};

				var moveViewerToHost = function () {
					if (!hostDoc || viewer.ownerDocument === hostDoc)
					{
						return;
					}
					try
					{
						var sheet = document.querySelector('style[data-sign-protocol-viewer-css]');
						if (sheet && !hostDoc.querySelector('style[data-sign-protocol-viewer-css]'))
						{
							hostDoc.head.appendChild(hostDoc.importNode(sheet, true));
						}
						hostDoc.body.appendChild(hostDoc.adoptNode(viewer));
						viewer.classList.add('sign-protocol__viewer--host');
						// capture: the keys must reach the glass before the slider under it reads them
						hostDoc.addEventListener('keydown', handleKeys, true);
						// a slider closed under the open glass must not leave the glass behind in the top document
						hostSlider = findHostSlider();
						if (hostSlider)
						{
							sliderEvents.forEach(function (eventName) {
								window.parent.BX.addCustomEvent(hostSlider, eventName, leaveSlider);
							});
						}
					}
					catch (error)
					{
						// the move failed midway - wherever the viewer stands now is where it opens
					}
				};

				/**
				 * The glass lives in the top document only while it is open: a closed one comes home together
				 * with its listeners, so opening it again - or opening the slider again - adds no second copy.
				 */
				var returnViewerFromHost = function () {
					if (!hostDoc)
					{
						return;
					}
					try
					{
						hostDoc.removeEventListener('keydown', handleKeys, true);
						if (hostSlider)
						{
							sliderEvents.forEach(function (eventName) {
								window.parent.BX.removeCustomEvent(hostSlider, eventName, leaveSlider);
							});
							hostSlider = null;
						}
						if (viewer.ownerDocument === hostDoc)
						{
							viewer.classList.remove('sign-protocol__viewer--host');
							document.body.appendChild(document.adoptNode(viewer));
						}
					}
					catch (error)
					{
						// the page is going away - the glass must not outlive it in the top document
						if (viewer.parentNode && viewer.ownerDocument === hostDoc)
						{
							viewer.parentNode.removeChild(viewer);
						}
					}
				};
				window.addEventListener('pagehide', leaveSlider);

				/**
				 * aria-modal promises the reader there is nothing behind the glass, so the page behind it is
				 * made inert for the keyboard too: without this, Tab walks the darkened page and the focus
				 * ring drowns under the backdrop. A browser without `inert` simply ignores the attribute.
				 */
				var frameBox = document.querySelector('.sign-protocol__frame');
				var openViewer = function () {
					lastFocus = document.activeElement;
					moveViewerToHost();
					viewer.hidden = false;
					document.body.classList.add('sign-protocol--viewer-open');
					if (frameBox)
					{
						frameBox.setAttribute('inert', '');
					}
					render();
					askForPages();
					// the dialog itself takes the focus: a button focused by script would wear the keyboard ring
					viewer.focus();
				};

				closeViewer = function () {
					if (viewer.hidden)
					{
						return;
					}
					viewer.hidden = true;
					document.body.classList.remove('sign-protocol--viewer-open');
					if (frameBox)
					{
						frameBox.removeAttribute('inert');
					}
					returnViewerFromHost();
					if (lastFocus && typeof lastFocus.focus === 'function')
					{
						lastFocus.focus();
					}
				};

				opener.addEventListener('click', function (event) {
					event.preventDefault();
					openViewer();
				});
				closeButton.addEventListener('click', function () {
					closeViewer();
				});
				backdrop.addEventListener('click', function () {
					closeViewer();
				});
				prevButton.addEventListener('click', function () {
					showPage(current - 1);
				});
				nextButton.addEventListener('click', function () {
					showPage(current + 1);
				});

				/** The keys work while the glass is up; Escape is eaten so the slider around stays open. */
				document.addEventListener('keydown', handleKeys);
			})();

			var button = document.querySelector('[data-test-id="sign-protocol-print-button"]');
			if (!button)
			{
				return;
			}

			var url = button.getAttribute('data-print-url');
			var frame = null;

			var openInNewWindow = function () {
				hideLoader();
				window.open(url, '_blank');
			};

			/**
			 * The fallbacks fire seconds after the click - outside the user gesture - and a popup blocker
			 * eats window.open there without a word. A visible line with a link is the honest answer: the
			 * click on the link is a gesture of its own.
			 */
			var printFallbackNote = function () {
				hideLoader();
				// the note stands on the page - the dark glass of the viewer would hide it
				closeViewer();
				if (document.querySelector('[data-test-id="sign-protocol-print-fallback"]'))
				{
					return;
				}

				var note = document.createElement('div');
				note.className = 'sign-protocol__card ui-text --xs';
				note.setAttribute('data-test-id', 'sign-protocol-print-fallback');
				note.appendChild(document.createTextNode(<?= json_encode(
					(string)Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_PRINT_FAILED'),
					JSON_UNESCAPED_UNICODE,
				) ?> + ' '));
				var link = document.createElement('a');
				link.href = url;
				link.target = '_blank';
				link.rel = 'noopener';
				link.textContent = <?= json_encode(
					(string)Loc::getMessage('SIGN_B2E_PROTOCOL_PRINT_BUTTON'),
					JSON_UNESCAPED_UNICODE,
				) ?>;
				note.appendChild(link);
				var frameBox = document.querySelector('.sign-protocol__frame');
				if (frameBox)
				{
					frameBox.insertBefore(note, frameBox.firstChild);
				}
			};

			var download = document.querySelector('[data-test-id="sign-protocol-download-button"]');
			if (download)
			{
				download.addEventListener('click', openInNewWindow);
			}

			var dropFrame = function () {
				if (frame && frame.parentNode)
				{
					frame.parentNode.removeChild(frame);
				}
				frame = null;
			};

			/**
			 * The whole protocol is fetched as a request of its own and printed from a frame nobody sees: the
			 * reader gets the print dialog over the page they are on. Fetching the whole document takes a
			 * moment, so the loader stands until the dialog is on the screen.
			 */
			var printWholeProtocol = function () {
				if (frame)
				{
					return;
				}

				showLoader();
				frame = document.createElement('iframe');
				frame.className = 'sign-protocol__print-frame';
				frame.setAttribute('aria-hidden', 'true');
				frame.onload = function () {
					var view = frame.contentWindow;
					if (!view)
					{
						dropFrame();
						printFallbackNote();

						return;
					}

					// the frame is dropped by the dialog closing, and by a timer where afterprint is not fired
					view.addEventListener('afterprint', dropFrame);
					try
					{
						view.focus();
						hideLoader();
						view.print();
						window.setTimeout(dropFrame, 2000);
					}
					catch (error)
					{
						dropFrame();
						printFallbackNote();
					}
				};
				frame.onerror = function () {
					dropFrame();
					printFallbackNote();
				};
				frame.src = url;
				document.body.appendChild(frame);
			};

			button.addEventListener('click', printWholeProtocol);
		})();
	</script>
</body>
</html>
