import { ping } from '@ohos.net.ping';
import { BusinessError } from '@ohos.base';
import native from 'libneighborprobe.so';

@Entry
@Component
struct Index {
  @State targetIp: string = '192.168.1.1';
  @State pingResult: string = '尚未测试';
  @State macResult: string = '尚未测试';
  @State running: boolean = false;

  async doPing() {
    this.running = true;
    this.pingResult = '测试中...';
    try {
      const r: ping.PingResponse = await ping.ping(this.targetIp, {
        count: 3,
        interval: 1000,
        timeout: 3000
      });
      this.pingResult =
        '目标: ' + this.targetIp + '\n' +
        '丢包率: ' + r.packetLoss + '%\n' +
        '平均时延: ' + r.avgTime + ' ms\n' +
        '最小/最大: ' + r.minTime + ' / ' + r.maxTime + ' ms';
    } catch (e) {
      const err = e as BusinessError;
      this.pingResult = '失败 code=' + err.code + ' msg=' + err.message;
    }
    this.running = false;
  }

  doMac() {
    this.running = true;
    this.macResult = '读取中...';
    try {
      const result: string = native.readNeighborTable();
      this.macResult = result;
    } catch (e) {
      const err = e as BusinessError;
      this.macResult = 'NAPI 调用异常 code=' + err.code + ' msg=' + err.message;
    }
    this.running = false;
  }

  build() {
    Column() {
      Text('超级 PING · 鸿蒙能力验证')
        .fontSize(22)
        .fontWeight(FontWeight.Bold)
        .margin({ bottom: 24 })

      Text('测试 1：ICMP Ping')
        .fontSize(16)
        .fontWeight(FontWeight.Medium)
        .margin({ bottom: 8 })

      TextInput({ text: this.targetIp })
        .onChange((v: string) => { this.targetIp = v })
        .width('100%')
        .margin({ bottom: 12 })

      Button('测试 Ping')
        .onClick(() => this.doPing())
        .enabled(!this.running)
        .width('100%')
        .margin({ bottom: 8 })

      Text(this.pingResult)
        .fontSize(13)
        .fontFamily('monospace')
        .width('100%')
        .margin({ bottom: 24 })

      Text('测试 2：邻居表 MAC')
        .fontSize(16)
        .fontWeight(FontWeight.Medium)
        .margin({ bottom: 8 })

      Button('读取邻居表')
        .onClick(() => this.doMac())
        .enabled(!this.running)
        .width('100%')
        .margin({ bottom: 8 })

      Scroll() {
        Text(this.macResult)
          .fontSize(11)
          .fontFamily('monospace')
          .width('100%')
      }
      .height(320)
      .width('100%')
    }
    .padding(20)
    .width('100%')
    .height('100%')
  }
}
