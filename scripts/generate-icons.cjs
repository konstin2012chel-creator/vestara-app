const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const pngToIco = require('png-to-ico');

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'assets', 'vestara-icon.svg');
const build = path.join(root, 'build');
const icons = path.join(build, 'icons');

async function main() {
  fs.mkdirSync(build, { recursive: true });
  fs.mkdirSync(icons, { recursive: true });
  const svg = fs.readFileSync(source);
  const png512 = path.join(build, 'icon.png');
  await sharp(svg).resize(512, 512).png().toFile(png512);
  await sharp(svg).resize(256, 256).png().toFile(path.join(build, 'icon-256.png'));
  await fs.promises.writeFile(path.join(build, 'icon.ico'), await pngToIco(png512));
  for (const size of [16, 32, 48, 64, 128, 256, 512]) {
    await sharp(svg).resize(size, size).png().toFile(path.join(icons, size + 'x' + size + '.png'));
  }
  // Capacitor's Android project is generated during CI; replace legacy and adaptive launcher art.
  const androidRes = path.join(root, 'android', 'app', 'src', 'main', 'res');
  if (fs.existsSync(androidRes)) {
    const densities = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
    for (const [density, size] of Object.entries(densities)) {
      const dir = path.join(androidRes, 'mipmap-' + density);
      fs.mkdirSync(dir, { recursive: true });
      for (const name of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
        await sharp(svg).resize(size, size).png().toFile(path.join(dir, name));
      }
    }
    const adaptive = path.join(androidRes, 'mipmap-anydpi-v26');
    fs.mkdirSync(adaptive, { recursive: true });
    fs.writeFileSync(path.join(adaptive, 'ic_launcher.xml'),
      '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/ic_launcher_background"/><foreground android:drawable="@mipmap/ic_launcher_foreground"/></adaptive-icon>\n');
    fs.writeFileSync(path.join(adaptive, 'ic_launcher_round.xml'),
      '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/ic_launcher_background"/><foreground android:drawable="@mipmap/ic_launcher_foreground"/></adaptive-icon>\n');
    const colors = path.join(androidRes, 'values');
    fs.mkdirSync(colors, { recursive: true });
    fs.writeFileSync(path.join(colors, 'ic_launcher_background.xml'),
      '<?xml version="1.0" encoding="utf-8"?>\n<resources><color name="ic_launcher_background">#101014</color></resources>\n');
  }
  console.log('VESTARA installer icons generated.');
}

main().catch(error => { console.error(error); process.exit(1); });
