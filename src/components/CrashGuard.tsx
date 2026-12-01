import { Component, createElement, type ComponentType, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Tap } from './Tap';
import { C, F, R } from '../theme';

/**
 * 改善11 もし止まっても「続きから」：どこかでエラーが出ても真っ白・落ちたままにせえへん。
 * 「最初の画面に戻る」でアプリを作り直す → 最初の画面に「さっきの続きから」（nd_resume、1.5秒ごとに保存）が出る。
 * エラーの中身は外に送らへん（プラポリどおり）。
 */
class CrashGuard extends Component<{ children: ReactNode }, { err: boolean; key: number }> {
  state = { err: false, key: 0 };
  static getDerivedStateFromError() {
    return { err: true };
  }
  componentDidCatch() {
    // 送らへん。開発中だけコンソールに出る
  }
  // ボタンを押した時などの中で出たエラーは上では拾えへんので、全体のエラーの受け口でも拾う（そのままやと本番はアプリが落ちる）
  componentDidMount() {
    const EU = (globalThis as { ErrorUtils?: { getGlobalHandler: () => (e: unknown, fatal?: boolean) => void; setGlobalHandler: (h: (e: unknown, fatal?: boolean) => void) => void } }).ErrorUtils;
    if (!EU) return;
    const prev = EU.getGlobalHandler();
    EU.setGlobalHandler((e, fatal) => {
      this.setState({ err: true });
      if (__DEV__) prev(e, fatal); // 開発中は赤い画面も出す
    });
  }
  render() {
    if (!this.state.err) return <View key={this.state.key} style={{ flex: 1 }}>{this.props.children}</View>;
    return (
      <View style={s.wrap}>
        <View style={s.card}>
          <Text style={s.title}>ごめん、止まってもうた</Text>
          <Text style={s.body}>点数と罰の数は残ってるで。最初の画面の「さっきの続きから」で戻れる</Text>
        </View>
        <Tap style={s.btn} onPress={() => this.setState((p) => ({ err: false, key: p.key + 1 }))} accessibilityRole="button">
          <Text style={s.btnText}>最初の画面に戻る</Text>
        </Tap>
        <Text style={s.note}>何が起きたかは外に送らへん（このスマホだけ）</Text>
      </View>
    );
  }
}

export function withCrashGuard<P extends object>(App: ComponentType<P>) {
  return function Guarded(props: P) {
    return (
      <CrashGuard>
        {createElement(App, props)}
      </CrashGuard>
    );
  };
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#141210', justifyContent: 'center', padding: 24, gap: 16 },
  card: { backgroundColor: C.cream, borderRadius: R.lg, padding: 24, gap: 12 },
  title: { fontFamily: F.display, fontSize: 26, color: C.ink, textAlign: 'center' },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '700', color: C.ink, textAlign: 'center' },
  btn: { backgroundColor: C.yuru, borderRadius: R.lg, paddingVertical: 18, alignItems: 'center' },
  btnText: { fontFamily: F.display, fontSize: 20, color: C.ink },
  note: { color: C.muted, fontSize: 13, fontWeight: '700', textAlign: 'center' },
});
