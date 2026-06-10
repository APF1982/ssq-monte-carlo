# 双色球蒙特卡洛模拟分析工具包

> SSQ Monte Carlo Toolkit — 基于历史数据的双色球群智推演与策略回测系统

## 🎯 这是什么

一套完整的双色球（福利彩票）数据分析工具包，包含：

- **MiroFish v5**：两阶段蒙特卡洛模拟，生成5注推荐号码
- **SkillOpt v2**：多策略 Rollout 回测系统，评估策略有效性
- **3456期历史数据**：2003年2月至今完整开奖记录

## ⚠️ 重要声明

**本工具仅供数据分析学习和蒙特卡洛模拟方法研究使用。**

- 彩票开奖是独立随机事件，任何系统都不能预测中奖号码
- 本工具不承诺任何中奖效果
- 理性购彩，量力而行

## 🚀 快速开始

### 环境要求

- Node.js 18+
- npm

### 安装依赖

```bash
npm install xlsx
```

### 生成今日推荐

```bash
node ssq-mirofish-v5.js
```

### 运行策略回测

```bash
node ssq-skillopt-v2.js
```

## 📁 文件结构

```
ssq-monte-carlo/
├── SKILL.md               # OpenClaw 技能文件
├── ssq-mirofish-v5.js    # MiroFish v5 主脚本
├── ssq-skillopt-v2.js     # SkillOpt v2 回测脚本
├── ssq-check-winning.js   # 中奖核对脚本
├── README.md              # 本文件
└── LICENSE                # MIT开源协议
```

## 📜 开源协议

MIT License — 可自由使用、修改、分发。

---

**记住**：彩票是公益事业，中奖是运气。这套工具的核心价值是学习蒙特卡洛模拟方法和数据分析思维。🎯