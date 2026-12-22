// 放到：entry/src/main/cpp/types/libneighborprobe/index.d.ets
// 这样 ArkTS 侧 import native from 'libneighborprobe.so' 才有类型

declare namespace neighborprobe {
  function readNeighborTable(): string;
}

export default neighborprobe;
