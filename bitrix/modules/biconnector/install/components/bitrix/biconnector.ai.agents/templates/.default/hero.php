<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/**
 * The header art: the zephyr by the dashboard and the 3D plate icons of the design system graphic library.
 * Every layer is a separate image; the extension moves the layers after the pointer and lets them drift
 * while the pointer is over the header.
 *
 * @var string $templateFolder
 */

$heroFolder = $templateFolder . '/images/hero/';

/*
 * Layers in paint order. Motion is [depth, duration, delay, shift, tilt, kind]:
 * depth is the parallax distance in px, shift and tilt are the drift amplitude, kind picks the drift path.
 * A layer holds one or more images; 'transform' places the layer, 'clip' rounds the dashboard corners.
 * The plate icons take the centres of the floating icons they replace and keep their motion.
 */
$heroMotionDefault = [4, 17, 0, 4, 0, 'hero'];
$heroLayers = [
	[
		'motion' => [24, 7.3, 0.2, 9, 3.2, 'card'],
		'images' => [['tiles/ai.webp', 472.614, 38.752, 58, 58]],
	],
	// Stars on the left of the art, between the title and the dashboard.
	['transform' => 'translate(178 92)', 'motion' => [6, 15, 1.2, 4, 0, 'hero'], 'images' => [['star-1811.svg', 0, 0, 16, 16]]],
	['transform' => 'translate(196 22)', 'motion' => [3, 19, 3.1, 3, 0, 'hero'], 'images' => [['star-1814.svg', 0, 0, 11, 11]]],
	['transform' => 'translate(262 132)', 'motion' => [5, 13, 2.2, 4, 0, 'hero'], 'images' => [['star-1815.svg', 0, 0, 11, 11]]],
	['transform' => 'translate(122 148)', 'motion' => [4, 18, 0.6, 3, 0, 'hero'], 'images' => [['star-1812.svg', 0, 0, 11, 11]]],
	['transform' => 'translate(240.114 60.752)', 'images' => [['star-1811.svg', 0, 0, 16, 16]]],
	['transform' => 'translate(578.114 163.752)', 'motion' => [4, 16, 2.4, 4, 0, 'hero'], 'images' => [['star-1812.svg', 0, 0, 16, 16]]],
	['transform' => 'translate(542.114 65.752)', 'motion' => [4, 14, 1.1, 4, 0, 'hero'], 'images' => [['star-1813.svg', 0, 0, 16, 16]]],
	['transform' => 'translate(532.114 108.752)', 'motion' => [4, 18, 3.6, 3, 0, 'hero'], 'images' => [['star-1814.svg', 0, 0, 11, 11]]],
	['transform' => 'translate(204.114 169.752)', 'motion' => [4, 15, 0.9, 4, 0, 'hero'], 'images' => [['star-1815.svg', 0, 0, 11, 11]]],
	['motion' => [0, 0, 0, 0, 0, ''], 'images' => [['glow.svg', 0, 0, 612, 215]]],
	[
		'transform' => 'matrix(1 0 0 1 290.114 17.752)',
		'clip' => true,
		'images' => [['dashboard.svg', 0, 0, 180, 103]],
	],
	[
		'transform' => 'matrix(-1 0 0 1 486.844 68.752)',
		'motion' => [14, 7, 0, 5, 0.6, 'hero'],
		'images' => [['zephyr.webp', 0, 0, 113.208, 119.611]],
	],
	[
		// The search plate of the library, recoloured to the blue of the other plates.
		'motion' => [20, 6.3, 1.4, 8, -2.6, 'card'],
		'images' => [['tiles/search.webp', 266, 88, 60, 60]],
	],
	[
		'motion' => [26, 8.1, 2.6, 10, 3, 'card'],
		'images' => [['tiles/graph.webp', 332, 124, 48, 48]],
	],
	[
		'motion' => [18, 5.8, 0.9, 7, -3.4, 'hero'],
		'images' => [['tiles/timeline.webp', 482.895, 102.372, 62, 62]],
	],
	['transform' => 'translate(338.114 163.752)', 'motion' => [4, 17, 1.7, 4, 0, 'hero'], 'images' => [['star-1823.svg', 0, 0, 24, 24]]],
];
$heroClipId = 'biconnector-ai-agents-hero-clip';

?>
<svg
	class="biconnector-ai-agents__art"
	width="612"
	height="215"
	viewBox="0 0 611.959 214.688"
	aria-hidden="true"
	focusable="false"
	data-role="hero-art"
	data-testid="ai-agents-hero-art"
>
	<defs>
		<clipPath id="<?= $heroClipId ?>"><rect width="180" height="103" rx="9"/></clipPath>
	</defs>
	<?php foreach ($heroLayers as $layer): ?>
		<?php
		[$depth, $duration, $delay, $shift, $tilt, $kind] = $layer['motion'] ?? $heroMotionDefault;
		$parallaxStyle = '--biconnector-ai-agents-depth: ' . $depth . 'px;';
		$driftStyle = sprintf(
			'--biconnector-ai-agents-shift: %spx; --biconnector-ai-agents-tilt: %sdeg;'
			. ' --biconnector-ai-agents-duration: %ss; --biconnector-ai-agents-delay: %ss;',
			$shift,
			$tilt,
			$duration,
			$delay,
		);
		$driftClass = 'biconnector-ai-agents__art-drift' . ($kind !== '' && $shift > 0 ? ' --' . $kind : '');
		$transform = $layer['transform'] ?? '';
		?>
		<g class="biconnector-ai-agents__art-parallax" style="<?= $parallaxStyle ?>">
			<g class="<?= $driftClass ?>" style="<?= $driftStyle ?>" data-role="hero-drift">
				<g<?= $transform !== '' ? ' transform="' . $transform . '"' : '' ?>>
					<?php if (!empty($layer['clip'])): ?><g clip-path="url(#<?= $heroClipId ?>)"><?php endif; ?>
					<?php foreach ($layer['images'] as [$file, $x, $y, $width, $height]): ?>
						<image
							href="<?= htmlspecialcharsbx($heroFolder . $file) ?>"
							x="<?= $x ?>"
							y="<?= $y ?>"
							width="<?= $width ?>"
							height="<?= $height ?>"
							preserveAspectRatio="<?= !empty($layer['clip']) ? 'none' : 'xMidYMid slice' ?>"
						/>
					<?php endforeach; ?>
					<?php if (!empty($layer['clip'])): ?></g><?php endif; ?>
				</g>
			</g>
		</g>
	<?php endforeach; ?>
</svg>
