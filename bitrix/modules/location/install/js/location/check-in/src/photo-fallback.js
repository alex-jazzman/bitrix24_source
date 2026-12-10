import { getOfficePhoto } from './avatar-helper';

const OFFICE_PHOTO_SELECTOR = 'img[data-ci-photo="office"]';
const FAILED_CANDIDATE_SELECTOR = `${OFFICE_PHOTO_SELECTOR}[src]:not([data-src])`;

/**
 * @param {HTMLImageElement} image
 */
function replaceWithPlaceholder(image)
{
	if (!image.parentNode || image.hasAttribute('data-src'))
	{
		return;
	}

	const size = Number(image.getAttribute('width')) || image.width;
	const template = document.createElement('template');
	template.innerHTML = getOfficePhoto(null, image.getAttribute('alt') ?? '', size);
	image.replaceWith(template.content);
}

/**
 * @param {Node} node
 * @param {Set<HTMLImageElement>} candidates
 */
function collectCandidates(node, candidates)
{
	if (node.nodeType !== Node.ELEMENT_NODE)
	{
		return;
	}

	if (node.matches(FAILED_CANDIDATE_SELECTOR))
	{
		candidates.add(node);
	}

	node.querySelectorAll(FAILED_CANDIDATE_SELECTOR).forEach((image) => candidates.add(image));
}

/**
 * @param {MutationRecord[]} records
 */
function replaceFailedPhotos(records)
{
	const candidates = new Set();
	records.forEach((record) => {
		if (record.type === 'attributes')
		{
			collectCandidates(record.target, candidates);

			return;
		}

		record.addedNodes.forEach((node) => collectCandidates(node, candidates));
	});

	candidates.forEach((image) => {
		if (image.complete && image.naturalWidth === 0)
		{
			replaceWithPlaceholder(image);
		}
	});
}

/**
 * @param {HTMLElement|Document} container
 * @returns {function(): void}
 */
export function attachPhotoFallback(container)
{
	if (!container)
	{
		return () => {};
	}

	const onError = (event) => {
		const image = event.target;
		if (image instanceof HTMLImageElement && image.matches(FAILED_CANDIDATE_SELECTOR))
		{
			replaceWithPlaceholder(image);
		}
	};

	const observer = new MutationObserver(replaceFailedPhotos);

	// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
	container.addEventListener('error', onError, true);
	observer.observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });

	return () => {
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
		container.removeEventListener('error', onError, true);
		observer.disconnect();
	};
}
