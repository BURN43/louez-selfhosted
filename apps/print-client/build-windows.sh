#!/usr/bin/env bash
# Builds Louez-Druck.exe for Windows (x86_64) on x86_64 Linux, with its licences and
# checksums. Installs nothing: the tools, pinned here, go into the folder it is given.
#   ./build-windows.sh <work folder>     →  <work folder>/out
# Needs curl, xz and a C compiler for the host.
set -euo pipefail

RUST=1.101.0
RUSTUP=1.29.4
RUSTUP_SHA=dd881cd289f588cae10e098b675fe77e2dc66cba7246a2ef2381f33a0f363c13
ZIG=0.17.1
ZIG_SHA=3581863e3cbcfd0fce0efc682ce7e9e93da96668a977791d356a26d2a7e9b17a
ZIGBUILD=0.25.1
ZIGBUILD_SHA=58b40e7992d49d967f0f024577d608524ef10dc125ea6edc5aa9ab5828c80ecd
TARGET=x86_64-pc-windows-gnu

source=$(cd "$(dirname "$0")" && pwd -P)
mkdir -p "${1:?Usage: build-windows.sh <work folder>}"
work=$(cd "$1" && pwd -P)
export CARGO_HOME=$work/cargo RUSTUP_HOME=$work/rustup CARGO_TARGET_DIR=$work/target
export ZIG_GLOBAL_CACHE_DIR=$work/zig-cache ZIG_LOCAL_CACHE_DIR=$work/zig-cache
export XDG_CACHE_HOME=$work/cache RUSTUP_TOOLCHAIN=$RUST
export PATH=$CARGO_HOME/bin:$work/tools:$work/tools/zig-x86_64-linux-$ZIG:$PATH
mkdir -p "$work/tools" "$work/out"

fetch() { # url, sha256, file
  curl -fsSL --retry 3 -o "$3" "$1"
  echo "$2  $3" | sha256sum -c --quiet -
}
if [ ! -e "$work/tools/ready" ]; then
  cd "$work/tools"
  fetch "https://static.rust-lang.org/rustup/archive/$RUSTUP/x86_64-unknown-linux-gnu/rustup-init" $RUSTUP_SHA rustup-init
  fetch "https://ziglang.org/download/$ZIG/zig-x86_64-linux-$ZIG.tar.xz" $ZIG_SHA zig.tar.xz
  fetch "https://github.com/rust-cross/cargo-zigbuild/releases/download/v$ZIGBUILD/cargo-zigbuild-x86_64-unknown-linux-gnu.tar.xz" $ZIGBUILD_SHA zigbuild.tar.xz
  chmod +x rustup-init
  ./rustup-init -y --quiet --no-modify-path --profile minimal --default-toolchain $RUST --target $TARGET
  tar -xf zig.tar.xz
  tar -xf zigbuild.tar.xz
  ln -sf "$(find . -name cargo-zigbuild -type f | head -1)" cargo-zigbuild
  touch ready
fi

cd "$source"
cargo test --locked

# No folder of this computer ends up in the program.
RUSTFLAGS="-C target-feature=+crt-static --remap-path-prefix=$work=/build --remap-path-prefix=$source=/source" \
  CFLAGS_x86_64_pc_windows_gnu="-ffile-prefix-map=$work=/build" \
  cargo zigbuild --locked --release --target $TARGET
cp "$CARGO_TARGET_DIR/$TARGET/release/Louez-Druck.exe" "$work/out/"
# The linker writes the time of the build into the header, the only bytes that would
# differ from one build to the next: a fixed date, 2027-01-02, instead.
header=$(od -An -tu4 -j60 -N4 "$work/out/Louez-Druck.exe")
printf '\x00\x3e\x38\x6b' | dd of="$work/out/Louez-Druck.exe" bs=1 seek=$((header + 8)) conv=notrunc status=none

# The licences of what is inside, as in .github/workflows/print-client.yml, and those
# of Rust's library and the Windows runtime, which are built in as well.
rm -rf "$work/vendor"
cargo vendor --locked "$work/vendor" >/dev/null
cd "$work/vendor"
find . -maxdepth 2 -type f \( -iname 'LICEN[CS]E*' -o -iname 'COPYING*' -o -iname 'NOTICE*' \) | LC_ALL=C sort |
  while read -r file; do
    printf '\n\n===== %s =====\n\n' "${file#./}"
    cat "$file"
  done >"$work/out/Lizenzen.txt"
{
  printf '\n\n===== The Rust Standard Library %s =====\n\n' "$RUST"
  sed 's/<[^>]*>//g' "$(rustc --print sysroot)/share/doc/rust/COPYRIGHT-library.html"
  printf '\n\n===== mingw-w64 runtime =====\n\n'
  cat "$work/tools/zig-x86_64-linux-$ZIG/lib/libc/mingw/COPYING"
} >>"$work/out/Lizenzen.txt"

cd "$work/out"
sha256sum Louez-Druck.exe Lizenzen.txt | tee SHA256SUMS
