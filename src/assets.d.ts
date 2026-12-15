// 同梱フォント（.ttf）を import した時の型。Metro が数字（アセットの番号）にする
declare module '*.ttf' {
  const asset: number;
  export default asset;
}
