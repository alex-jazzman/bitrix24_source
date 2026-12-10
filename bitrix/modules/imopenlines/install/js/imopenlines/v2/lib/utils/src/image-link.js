const allowedExtensions = ['jpg', 'jpeg', 'png', 'gif', 'webp'];
const defaultExtension = 'jpg';

// Repeats the message parser check (ParserImage.decodeLink): an absolute http(s) link without
// spaces, allowed extension right before the query string or at the very end of the link.
// A non-string link fails the first test — RegExp casts its argument — so no type guard is needed.
const absoluteLinkRegex = /^https?:\/\/\S+$/i;
const imageLinkRegex = new RegExp(`\\.(${allowedExtensions.join('|')})(\\?|$)`, 'i');
const fileNameExtensionRegex = /\.([^\s.]+)$/;

// The parser drops such links whatever their extension is.
const rejectedLinkParts = ['/docs/pub/', 'logout=yes'];

const getExtension = (fileName: ?string): string => {
	const match = fileNameExtensionRegex.exec(fileName);
	const extension = match ? match[1].toLowerCase() : '';

	return allowedExtensions.includes(extension) ? extension : defaultExtension;
};

const isRejectedByParser = (link: string): boolean => {
	const lowerCaseLink = link.toLowerCase();

	return rejectedLinkParts.some((part) => lowerCaseLink.includes(part));
};

/**
 * Returns an image link the messenger renders as an image when the link is sent as message text.
 */
export const buildSendableImageLink = (link: string, fileName: ?string): string => {
	if (!absoluteLinkRegex.test(link) || isRejectedByParser(link) || imageLinkRegex.test(link))
	{
		return link;
	}

	const [linkWithoutFragment] = link.split('#');

	return `${linkWithoutFragment}#img.${getExtension(fileName)}`;
};
