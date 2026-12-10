/**
 * Where new elements go: the storage and folder the calling folder.list instance shows,
 * plus the id of that instance. Every field is optional - a caller that knows nothing
 * about the target routes the widget to the storage root.
 */
export type DockedUploaderContext = {
	storageId?: number | null;
	folderId?: number | null;
	componentId?: string | null;
};

/**
 * Page that mounts the widget: the Disk folder page, which routes new elements to a folder,
 * or any other portal page, which only shows the queues that already exist. `disk` wins
 * whichever of the two mounts first.
 */
export type DockedUploaderSurface = 'disk' | 'portal';
