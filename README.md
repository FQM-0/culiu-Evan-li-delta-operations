# 三角洲行动 · 零号大坝（DELTA OPERATIONS）

> 仓库地址：https://github.com/FQM-0/culiu-Evan-li-delta-operations

## 项目简介

一款运行在浏览器里的战术搜刮撤离（Extraction）游戏。玩家在「阿萨拉战区 / 阿萨拉前哨」地图中搜刮物资、与敌人交火，成功撤离后战利品进入个人仓库并折算仓库估值；一旦阵亡则掉落本局收益，回到作战准备界面重新配装。

游戏为纯前端 Three.js 单页应用，含中文界面、哈夫币经济与干员动作演示，后端只做静态托管。

## 主要功能

- **战术撤离循环**：作战准备 → 进入阿萨拉战区 → 搜刮/交火 → 成功撤离结算，或阵亡丢失本局战利品
- **经济与仓库**：哈夫币（初始 1,000,000,000）与仓库估值面板，个人仓库 · 黑市
- **军械库**：M4A1 突击步枪等武器与配件配置，进入行动前调整装备
- **干员系统**：干员动作演示（站立 · STAND 等姿态），骨骼动画与第一人称手部模型
- **战场呈现**：Three.js 场景、HUD 准星与命中反馈、行动暂停/成功撤离/干员阵亡三种结算弹层
- **纯 SVG 图标**：界面图标以内联 SVG symbol 提供，无外部图片依赖

## 技术栈

| 层 | 技术 |
|---|---|
| 后端 | Python 3.13 + Flask 3.1（只做静态托管与 `/healthz`，`static_url_path=""` 让 `libs/` 相对路径直接生效） |
| 渲染 | Three.js（`static/libs/three.min.js`，非模块版本） |
| 前端逻辑 | 原生 JS 单文件 `script.js`（474 KB），无框架、无构建 |
| 样式 | `style.css`（80 KB） |
| 线上运行 | gunicorn（`gunicorn app:app`） |

## 项目架构

```
三角洲行动/
├── app.py                  Flask 入口：/ 与 /healthz
├── requirements.txt        flask / werkzeug / gunicorn（版本已锁定）
├── check.py                deploy-kit-v1 部署自检（12 项）
├── static/
│   ├── index.html          单页骨架：作战准备、军械库、仓库、结算弹层、干员演示
│   ├── style.css           全站样式（80 KB）
│   ├── script.js           游戏主逻辑（474 KB）
│   └── libs/
│       └── three.min.js    Three.js 运行时
└── data/                   运行时目录（自动创建，已被 .gitignore 忽略）
```

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `DATA_DIR` | 项目根目录下的 `data/` | 运行时目录；本项目不落库，保留该目录以统一部署约定 |

## 本地运行 / 部署

```bash
pip install -r requirements.txt

# 本地调试
flask --app app run --port 5000 --host 0.0.0.0

# 线上
gunicorn app:app
```

## 自检

```bash
python check.py
```

预期输出「全部 12 项通过，可以提交到 GitHub 了」。
