#!/bin/bash
cd /workspace/verify/debs
PKGS="libnss3 libnspr4 libdbus-1-3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libdrm2 libxkbcommon0 libasound2 libatspi2.0-0 libx11-6 libx11-xcb1 libxcb1 libxcb-dri3-0 libxcb-present0 libxcb-sync1 libxcb-shm0 libxcb-render0 libxcb-randr0 libxcb-xfixes0 libxcb-shape0 libxext6 libxrender1 libxkbfile1 libglib2.0-0 libpango-1.0-0 libpangocairo-1.0-0 libpangoft2-1.0-0 libcairo2 libfontconfig1 libfreetype6 libexpat1 libuuid1 libgcrypt20 libgpg-error0 liblz4-1 libzstd1 libpng16-16 libjpeg62-turbo libwebp7 libwayland-client0 libwayland-server0 libegl1 libgl1 libglx0 libxcb-glx0 libxcb-keysyms1 libxcb-image0 libxcb-util1 libxcursor1 libxi6 libxtst6 libxss1 libgtk-3-0 libpangoxft-1.0-0 libxft2 libxinerama1"
apt-get -c /workspace/verify/apt.conf download $PKGS > /workspace/verify/deb-download.log 2>&1
echo "download exit=$? debs=$(ls *.deb 2>/dev/null | wc -l)"
for d in *.deb; do dpkg-deb -x "$d" /workspace/verify/chrome-root 2>/dev/null; done
echo "extracted so files: $(find /workspace/verify/chrome-root -name '*.so*' | wc -l)"
