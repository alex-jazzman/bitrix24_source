/* eslint-disable */
/**
 * Structural view of a legacy folder.list instance. Each instance registers itself
 * globally as BX.Disk['FolderListClass_' + componentId] (template.php) and exposes its
 * live storage/folder context plus the grid wrapper it drives.
 */
type FolderListInstance = {
	getDockedUploaderContext?: () => {
		storageId?: number;
		folderId?: number;
		componentId?: string;
	};
	commonGrid?: {
		reload?: (url?: string) => unknown;
	};
};

declare namespace BX.Disk.DockedUploaderInternal.Feature {
	const MountSingleton: MountSingletonManager;

	/**
	 * Guarantees exactly one docked-uploader widget per document (ADR document-level
	 * singleton invariant). The extension bundle loads once, so a single module-level
	 * instance is the guard: `ensure()` creates the body container and runs the mount
	 * callback once; every later call - from another folder.list instance, including
	 * sliders - is a no-op that just returns the existing container.
	 *
	 * It also owns the live registry of folder.list instances (page + sliders). Rather
	 * than bookkeeping registrations, it reads the live instances straight from the
	 * BX.Disk registry on demand: an instance reports its current folder through
	 * getDockedUploaderContext(), and a closed slider drops out of the registry on its
	 * own, so grid-refresh (P2.T5) always targets exactly the instances showing a folder.
	 */
	class MountSingletonManager {
		ensure(mount: (container: HTMLElement) => void): HTMLElement;
		isMounted(): boolean;
		getContainer(): HTMLElement | null;
		getInstancesShowingFolder(folderId: number): FolderListInstance[];
	}
}
