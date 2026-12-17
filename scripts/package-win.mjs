import { packager } from '@electron/packager'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pkg = require(path.join(root, 'package.json'))
const electronVersion = require(path.join(root, 'node_modules', 'electron', 'package.json')).version

const distDir = path.join(root, 'dist')
if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  throw new Error('dist 不存在，请先执行 npm run build')
}

// 只用 dist、Electron 主进程和图标打一个干净的应用包
const staging = path.join(root, 'node_modules', '.cache', 'tikit-win-stage')
fs.rmSync(staging, { recursive: true, force: true })
fs.mkdirSync(path.join(staging, 'electron', 'assets'), { recursive: true })
fs.cpSync(distDir, path.join(staging, 'dist'), { recursive: true })
fs.copyFileSync(path.join(root, 'electron', 'main.cjs'), path.join(staging, 'electron', 'main.cjs'))
fs.copyFileSync(path.join(root, 'electron', 'preload.cjs'), path.join(staging, 'electron', 'preload.cjs'))
fs.copyFileSync(
  path.join(root, 'electron', 'assets', 'icon.ico'),
  path.join(staging, 'electron', 'assets', 'icon.ico'),
)
fs.writeFileSync(
  path.join(staging, 'package.json'),
  JSON.stringify(
    {
      name: 'tikit',
      productName: '题Kit',
      version: pkg.version,
      private: true,
      main: 'electron/main.cjs',
    },
    null,
    2,
  ),
)

const outDir = path.join(root, 'release')
const appPaths = await packager({
  dir: staging,
  name: '题Kit',
  executableName: '题Kit',
  platform: 'win32',
  arch: 'x64',
  out: outDir,
  overwrite: true,
  asar: true,
  icon: path.join(root, 'electron', 'assets', 'icon.ico'),
  appVersion: pkg.version,
  electronVersion,
  prune: false,
  win32metadata: {
    CompanyName: '题Kit',
    FileDescription: '题Kit · 把复习题变成题库',
    ProductName: '题Kit',
    OriginalFilename: '题Kit.exe',
    InternalName: '题Kit',
  },
})

fs.rmSync(staging, { recursive: true, force: true })
console.log(`Windows 绿色版已生成：\n${appPaths.join('\n')}`)
