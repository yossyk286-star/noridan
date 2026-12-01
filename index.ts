import { registerRootComponent } from 'expo';

import App from './App';
import { withCrashGuard } from './src/components/CrashGuard';

// 改善11 どこかでエラーが出ても「最初の画面に戻る」を出す（続きからで戻れる）
registerRootComponent(withCrashGuard(App));
