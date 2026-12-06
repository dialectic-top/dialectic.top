#!/usr/bin/env bash
# 免 sudo 安装 Playwright Chromium 的系统库（WSL / 无 root 环境）。
# 下载 .deb 解包到 ~/.local/share/pw-deps，运行期经 LD_LIBRARY_PATH 引用
# （package.json 的 e2e 脚本已内置该路径）。CI（GitHub ubuntu runner）自带依赖，无需此脚本。
set -euo pipefail

DEPS_DIR="$HOME/.local/share/pw-deps"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

cd "$WORK"
apt-get download libnspr4 libnss3 libasound2t64
for f in *.deb; do dpkg -x "$f" root; done
mkdir -p "$DEPS_DIR"
cp -r root/* "$DEPS_DIR"/

echo "browser deps installed to $DEPS_DIR"
