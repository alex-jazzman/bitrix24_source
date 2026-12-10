import { FeatureManager, Feature } from 'im.v2.lib.feature';

import type { ImModelFile } from 'im.v2.model';

export const VideoNoteDownloadManager = {
	isForbiddenFor(file: ?ImModelFile): boolean
	{
		if (!file?.isVideoNote)
		{
			return false;
		}

		return !FeatureManager.isFeatureAvailable(Feature.isVideoNoteDownloadAvailable);
	},

	// The portal option empties `urlDownload`, the user type does not: a forbidden note still reaches
	// an extranet user with a working link. So this answers the link, never the policy - check both.
	hasUsableDownloadUrl(file: ?ImModelFile): boolean
	{
		return Boolean(file?.urlDownload);
	},
};
