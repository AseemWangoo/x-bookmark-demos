#!/usr/bin/env bash
# Rebuild the Blood HTML word/link extractor to browser WebAssembly with the pinned
# Blood v0.0.30 toolchain, verifying the toolchain checksum first.
# Usage: scripts/rebuild-wasm.sh [--check]
#   default : download (if needed), verify, build, copy result to public/htmlx.wasm
#   --check : same, but compare with the committed public/htmlx.wasm and fail on difference
set -euo pipefail

BLOOD_VERSION="0.0.30"
ASSET="blood-${BLOOD_VERSION}-linux-x86_64.tar.gz"
URL="https://github.com/anomalyco/blood/releases/download/v${BLOOD_VERSION}/${ASSET}"
SHA256="634709a5df3dcea0b6922ad6d48c426cfe92987f1457c4a13e678ab4915cf1ab"
EXPECTED_WASM_SHA256="9816805a3cb0f161f4de90f43fbfcb370256de7745673655f9dcf1e28dc6c811"

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
CACHE_DIR="${BLOOD_CACHE_DIR:-$APP_DIR/.blood-toolchain}"
MODE="${1:-build}"

case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) ;;
  *) echo "This script pins the Linux x86-64 Blood build; got $(uname -s)-$(uname -m)." >&2; exit 2 ;;
esac

command -v clang >/dev/null || { echo "clang (16+) is required: apt-get install clang" >&2; exit 2; }
command -v wasm-ld >/dev/null || { echo "wasm-ld is required: apt-get install lld" >&2; exit 2; }

mkdir -p "$CACHE_DIR"
if [ ! -f "$CACHE_DIR/$ASSET" ]; then
  curl -fsSL -o "$CACHE_DIR/$ASSET.part" "$URL"
  mv "$CACHE_DIR/$ASSET.part" "$CACHE_DIR/$ASSET"
fi
echo "$SHA256  $CACHE_DIR/$ASSET" | sha256sum -c -

BLOOD="$CACHE_DIR/blood-${BLOOD_VERSION}/blood"
if [ ! -x "$BLOOD" ]; then
  rm -rf "$CACHE_DIR/blood-${BLOOD_VERSION}"
  mkdir -p "$CACHE_DIR/blood-${BLOOD_VERSION}"
  tar -xzf "$CACHE_DIR/$ASSET" -C "$CACHE_DIR/blood-${BLOOD_VERSION}"
fi
"$BLOOD" --version

OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT
cp "$APP_DIR/blood/htmlx/package.blood" "$APP_DIR/blood/htmlx/lib.blood" "$OUT/"
(cd "$OUT" && "$BLOOD" build . --target wasm32-unknown-unknown --emit cdylib --release -o htmlx.wasm)
GOT="$(sha256sum "$OUT/htmlx.wasm" | cut -d' ' -f1)"
echo "rebuilt sha256 $GOT ($(wc -c < "$OUT/htmlx.wasm") bytes)"

if [ "$MODE" = "--check" ]; then
  HAVE="$(sha256sum "$APP_DIR/public/htmlx.wasm" | cut -d' ' -f1)"
  if [ "$GOT" != "$HAVE" ]; then
    echo "MISMATCH: committed $HAVE, rebuilt $GOT" >&2
    exit 1
  fi
  echo "committed public/htmlx.wasm matches the rebuild"
else
  mkdir -p "$APP_DIR/public"
  cp "$OUT/htmlx.wasm" "$APP_DIR/public/htmlx.wasm"
fi
if [ "$GOT" != "$EXPECTED_WASM_SHA256" ]; then
  echo "note: rebuilt sha256 differs from the planning-time value $EXPECTED_WASM_SHA256 (see PLAN.md)" >&2
fi
