import { App, installHostBridge, notifyHostReady } from '@seastar/liko';
import assetManifest from '@seastar/game-asset-manifest/virtual';
import { disposeRuntime, initializeRuntime } from '@seastar/seastar-runtime';
import { config, initialScenes, loadingBackground } from './config';
import './ui/base.css';

function cleanupRuntime(): void {
  window.removeEventListener('pagehide', onPageHide);
  void disposeRuntime().catch((error: unknown) => console.warn('Platform cleanup failed', error));
}

function onPageHide(event: PageTransitionEvent): void {
  if (!event.persisted) {
    cleanupRuntime();
  }
}

window.addEventListener('pagehide', onPageHide);
import.meta.hot?.dispose(cleanupRuntime);

export class Game {
  readonly app = new App();

  async init(): Promise<void> {
    void initializeRuntime().catch((error: unknown) => console.warn('Platform capabilities unavailable', error));
    if (import.meta.env.MODE === 'playtest') {
      installHostBridge(this.app);
    }
    await this.app.init(config);
    await this.app.load(assetManifest, { background: loadingBackground });
    for (const sceneId of initialScenes) {
      this.app.stage.show(sceneId);
    }
    notifyHostReady();
  }

  destroy(): void {
    cleanupRuntime();
    this.app.destroy();
  }
}

const game = new Game();
void game.init();
