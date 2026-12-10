<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Enum;

/**
 * Why an HTML file of a document gets no frame. Deferred is the only one the client asks again for at once.
 */
enum HtmlFrameFailure: string
{
	case TooLarge = 'too_large';
	case NotHtml = 'not_html';
	case Unavailable = 'unavailable';
	case Deferred = 'deferred';
}
