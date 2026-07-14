# Bluetooth Integration Notes

本轮只交付协议层、Mock 适配器和 UI 骨架，不直接 import 或调用真实蓝牙 SDK，避免 Web/Vite 构建失败。

## 真机插件

真机接入建议使用 `@capacitor-community/bluetooth-le`。

需要的 Android 权限：

- `BLUETOOTH_SCAN`
- `BLUETOOTH_CONNECT`

Android 12+ 必须在运行时申请这些权限；只写入 `AndroidManifest.xml` 不够。

## GATT 设计

建议使用一组应用自定义 UUID：

- `serviceUUID`: `7d2f6b10-71b4-4f7a-9f8f-0b3d4b84a001`
- `characteristicUUID`: `7d2f6b11-71b4-4f7a-9f8f-0b3d4b84a001`

特征值使用 write + notify：

- 房主扫描并连接对手设备。
- 双方通过 notify 接收 `bluetoothProtocol.ts` 的帧。
- 每条消息使用 JSON 序列化，前置字节长度，并用 `\u0001` 分隔连续帧。

## 接入步骤

1. 保留 `BluetoothAdapter` 接口不变。
2. 新增真实适配器类，例如 `CapacitorBluetoothAdapter`。
3. 在真实类里完成权限申请、扫描、连接、订阅 notify、write characteristic。
4. UI 层继续依赖接口注入，不直接依赖插件。
