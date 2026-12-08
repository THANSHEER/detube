# Installing DeTube on Safari (macOS)

Apple Safari extensions require an Xcode macOS app wrapper signed on your Mac, so prebuilt Safari binaries are not attached to GitHub Releases. You can build and install DeTube directly on your Mac for free in a few minutes.

---

## 1. Prerequisites

- **macOS 12 (Monterey)** or newer (Safari 15.4+)
- **Node.js `v22.0.0+`** — install via [nodejs.org](https://nodejs.org/) or Homebrew (`brew install node`)
- **Git** — included with Xcode Command Line Tools
- **Xcode 14.0+** — install free from the Mac App Store, then run:
  ```bash
  xcode-select --install
  ```

---

## 2. Clone and Enter the Repository

Open **Terminal** and run:

```bash
git clone https://github.com/THANSHEER/detube.git
cd detube
```

---

## 3. Install Dependencies & Build the Safari Extension

```bash
npm install
node scripts/build-css.js
TARGET_BROWSER=safari node node_modules/.bin/vite build
```

This creates the compiled Manifest V3 Safari bundle inside `dist-safari/`.

---

## 4. Export / Convert to a Native macOS App

Convert `dist-safari/` into a native macOS Xcode project using Apple's official converter:

```bash
xcrun safari-web-extension-converter dist-safari/ \
  --project-location ./safari-xcode \
  --app-name "DeTube" \
  --bundle-identifier io.github.thansheer.detube \
  --macos-only \
  --no-open
```

*(The `./safari-xcode` folder is already ignored by `.gitignore`, so it won't clutter your git status.)*

---

## 5. Build, Export & Install on Your Mac

Open the generated Xcode project:

```bash
open safari-xcode/DeTube/DeTube.xcodeproj
```

1. In Xcode's top toolbar, select the **DeTube (macOS)** scheme and **My Mac** as the destination.
2. Open the project in the left sidebar → select the **DeTube** target (and **DeTube Extension** target) → **Signing & Capabilities**:
   - Select your free **Personal Team** (your Apple ID signed into Xcode via `Xcode → Settings → Accounts`).
   - Xcode automatically signs the app locally for your Mac (no paid $99/yr Apple Developer account required).
3. Click **Run** (`⌘ R`) to build and launch **DeTube.app**.
   - **To keep DeTube installed permanently on your Mac** without opening Xcode again: in Xcode choose **Product → Show Build Folder in Finder** (or **Product → Archive**), and copy `DeTube.app` into `/Applications/`. Launch it once from `/Applications/` so macOS registers the Safari extension.

> [!NOTE]
> **If you skip Apple ID signing (unsigned local build):**
> Open **Safari → Settings (`⌘ ,`) → Advanced** → check **Show features for web developers**, then enable **Develop → Allow Unsigned Extensions** (Safari resets this option when Safari quits, whereas personal Apple ID signing keeps it enabled permanently).

---

## 6. Enable DeTube in Safari

1. In the **DeTube** app window, click **Quit and Open Safari Settings...** (or open **Safari → Settings → Extensions**).
2. Check the box next to **DeTube** to enable it.
3. Click **Always Allow on Every Website** (or allow access on `youtube.com` / `m.youtube.com`).
4. Open [youtube.com](https://www.youtube.com) and click the DeTube icon in Safari's toolbar!

---

## 7. Updating Later

Whenever a new version of DeTube is released:

```bash
cd detube
git pull
npm install
node scripts/build-css.js
TARGET_BROWSER=safari node node_modules/.bin/vite build
rm -rf safari-xcode
xcrun safari-web-extension-converter dist-safari/ \
  --project-location ./safari-xcode \
  --app-name "DeTube" \
  --bundle-identifier io.github.thansheer.detube \
  --macos-only \
  --no-open
open safari-xcode/DeTube/DeTube.xcodeproj
```

Rebuild (`⌘ R`) in Xcode and copy the updated `DeTube.app` to `/Applications/` if you keep a standalone copy there.
