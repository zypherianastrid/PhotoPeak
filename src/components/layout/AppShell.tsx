import type { ReactNode } from "react";
import { TitleBar } from "./TitleBar";
import { Sidebar } from "./Sidebar";
import { ComponentShowcase } from "../../features/showcase/ComponentShowcase";
import { AlbumsView } from "../../features/gallery/AlbumsView";
import { FoldersView } from "../../features/gallery/FoldersView";
import { GalleryView } from "../../features/gallery/GalleryView";
import { SettingsView } from "../../features/settings/SettingsView";
import { CompareView } from "../../features/viewer/CompareView";
import { ViewerView } from "../../features/viewer/ViewerView";
import { EditorView } from "../../features/editor/EditorView";
import { useTranslation } from "../../i18n/useTranslation";
import { useEditorStore } from "../../stores/editorStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { useThemeStore } from "../../stores/themeStore";
import { useViewerStore } from "../../stores/viewerStore";
import styles from "./AppShell.module.css";

interface AppShellProps {
  children?: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { t } = useTranslation();
  const activeNav = useThemeStore((s) => s.activeNav);
  const activePhotoId = useViewerStore((s) => s.activePhotoId);
  const openViewer = useViewerStore((s) => s.openViewer);
  const editingPhotoId = useEditorStore((s) => s.editingPhotoId);
  const openEditor = useEditorStore((s) => s.openEditor);
  const comparePhotoIds = useSettingsStore((s) => s.comparePhotoIds);

  const isGalleryLayout =
    !children &&
    activePhotoId === null &&
    editingPhotoId === null &&
    comparePhotoIds === null &&
    (activeNav === "collection" ||
      activeNav === "favorites" ||
      activeNav === "folders" ||
      activeNav === "albums");

  return (
    <div className={styles.shell} data-testid="app-shell">
      <TitleBar />
      {editingPhotoId !== null && !children ? (
        <EditorView />
      ) : comparePhotoIds !== null && !children ? (
        <CompareView />
      ) : activePhotoId !== null && !children ? (
        <ViewerView onEnterEditor={(p) => openEditor(p.id)} />
      ) : (
        <div className={styles.body}>
          <Sidebar />
          <div
            className={`${styles.main} ${isGalleryLayout ? styles.mainGallery : ""}`}
            role="main"
          >
            {children ? (
              children
            ) : activeNav === "collection" ? (
              <GalleryView
                key="collection"
                title={t.nav.collection}
                onOpenPhoto={(p) => void openViewer(p.id)}
              />
            ) : activeNav === "favorites" ? (
              <GalleryView
                key="favorites"
                title={t.nav.favorites}
                favoritesMode
                onOpenPhoto={(p) => void openViewer(p.id)}
              />
            ) : activeNav === "folders" ? (
              <FoldersView key="folders" onOpenPhoto={(p) => void openViewer(p.id)} />
            ) : activeNav === "albums" ? (
              <AlbumsView key="albums" onOpenPhoto={(p) => void openViewer(p.id)} />
            ) : activeNav === "showcase" ? (
              <div key="showcase" className={styles.viewFade}>
                <ComponentShowcase />
              </div>
            ) : (
              <SettingsView key="settings" />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
