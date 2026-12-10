<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Import\Transformer\Landing;

/**
 * How {@see HtmlToMarkdown} treats markup of a file imported into an article rather than of a landing
 * block. A file has no landing files and bindings behind it: its pictures are decided by the policy, and a
 * link with no scheme points into a page the article will never have, so it keeps its label only.
 */
interface HtmlImportPolicy
{
	/**
	 * The markdown of a picture of the file, or an empty string to drop it.
	 *
	 * @param string $src The `src` of the picture as the file wrote it.
	 * @param string $alt The alt text, already escaped to stand between the brackets of an image.
	 */
	public function image(string $src, string $alt): string;
}
