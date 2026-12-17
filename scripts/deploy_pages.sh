#!/bin/sh
# KbizLab 강의·수강생 자료실 → Cloudflare Pages 배포 (직접 업로드 방식)
#
#   sh scripts/deploy_pages.sh
#
# 원칙 (2026-12-17 대표님 지시 "잠가 버려")
#   - 라이브에는 **잠금 화면과 그 자산만** 올린다.
#   - 강의 자료 파일(*.md)·ZIP·01~04 폴더는 **배포 산출물에 넣지 않는다.**
#     Pages에는 서버 인증이 없어 index만 잠그면 직링크로 그대로 받아지기 때문이다.
#   - 개발용 파일(README.md, scripts/, tests/, *.py)도 올리지 않는다.
#
# 전제
#   - Cloudflare Pages 프로젝트: kbizlab-lecture-kit (https://kbizlab-lecture-kit.pages.dev)
#   - 배포 토큰: /workspace/.config/cloudflare/pages-deploy.token (Pages 편집 권한만)
#   - 계정 ID : 6b5f152d5f5ab6c119b86a34b67f2fe2
#   - node 20 : /workspace/.local/node20/bin
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
STAGE=/workspace/work/_deploy_lecture_kit
TOKEN_FILE=/workspace/.config/cloudflare/pages-deploy.token
ACCOUNT=6b5f152d5f5ab6c119b86a34b67f2fe2
PROJECT=kbizlab-lecture-kit

export PATH=/workspace/.local/node20/bin:$PATH
CLOUDFLARE_API_TOKEN=$(cat "$TOKEN_FILE")
export CLOUDFLARE_API_TOKEN
export CLOUDFLARE_ACCOUNT_ID=$ACCOUNT

cd "$ROOT"

rm -rf "$STAGE"
mkdir -p "$STAGE/js" "$STAGE/assets"
cp index.html 404.html robots.txt _headers "$STAGE"/
cp js/gate.js "$STAGE/js/"
for f in favicon-48.png favicon-32.png favicon-16.png apple-touch-icon.png kbizlab-logo.png; do
  [ -f "assets/$f" ] && cp "assets/$f" "$STAGE/assets/"
done

# 안전장치 — 자료 파일이 섞여 들어가면 배포를 멈춘다.
LEAK=$(find "$STAGE" -type f \( -name '*.md' -o -name '*.zip' -o -name '*.py' -o -name '*.docx' -o -name '*.pdf' \) | head -5 || true)
if [ -n "$LEAK" ]; then
  echo "✗ 배포 중단 — 자료 파일이 산출물에 들어갔습니다: $LEAK" >&2
  exit 1
fi
for d in 01-* 02-* 03-* 04-*; do
  if [ -d "$STAGE/$d" ]; then echo "✗ 배포 중단 — 자료 폴더가 포함됨: $d" >&2; exit 1; fi
done

npx --yes wrangler@3.114.17 pages deploy "$STAGE" --project-name "$PROJECT" --branch main --commit-dirty=true
